import crypto from "crypto";
import type {
  ActiveMembership,
  PaymentMethod,
  PaymentOrder,
  PaymentTransaction,
  StudySpaceDatabase,
  UserRole,
} from "@/types";
import { appendAuditLog } from "@/lib/db";
import { allocateReceiptNumberInDb } from "./receipt-sequence";
import { getTenantExtensionMeta, setTenantExtensionMeta } from "./tenant-meta";
import { dispatchStudentNotification } from "./notifications";
import { formatPaise, paiseToRupees, rupeesToPaise } from "../money";

function addDaysIso(startIso: string, days: number): string {
  const base = new Date(`${startIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return startIso;
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export interface SettlePaymentOrderResult {
  ok: boolean;
  statusCode: number;
  error?: string;
  idempotentReplay?: boolean;
  order?: PaymentOrder;
  payment?: PaymentTransaction;
}

/**
 * Atomically settles a PaymentOrder inside `db`:
 * - Enforces idempotency via both `order.status === "PAID"` and `db.payments` refId match
 * - Updates dues or extends/creates membership on RENEWAL
 * - Increments coupon usage counter when applicable
 * - Writes receipt sequence, PaymentTransaction, immutable AuditLog, and Payment Receipt Notification
 */
export async function settlePaymentOrderInDb(params: {
  db: StudySpaceDatabase;
  tenantId: string;
  order: PaymentOrder;
  gatewayRef: string;
  method?: PaymentMethod;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  notes?: string;
}): Promise<SettlePaymentOrderResult> {
  const { db, tenantId, order, gatewayRef, actorId, actorName, actorRole } = params;

  const existingByRef = (db.payments || []).find(
    (p) => p.tenantId === tenantId && p.refId === gatewayRef
  );
  if (order.status === "PAID" || existingByRef) {
    return {
      ok: true,
      statusCode: 200,
      idempotentReplay: true,
      order,
      payment:
        existingByRef ||
        (db.payments || []).find((p) => p.id === order.paymentId),
    };
  }

  const student = db.students.find(
    (s) => s.id === order.studentId && (s.tenantId || "tenant-apex") === tenantId
  );
  if (!student) {
    return { ok: false, statusCode: 404, error: "Student not found for payment order." };
  }

  const tenant = (db.tenants || []).find((t) => t.id === tenantId);
  const prefix = tenant?.receiptPrefix || tenant?.code || "LIB";
  const receiptNo = allocateReceiptNumberInDb(
    db,
    prefix,
    new Date().getFullYear(),
    tenantId
  );
  const nowIso = new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);
  const paidPaise = order.amountPaise;

  let nextDuePaise = 0;
  let planName = student.activeMembership?.planName || "Online Payment";
  const seatCode = student.activeMembership?.seatCode || "FLEX";

  if (order.kind === "RENEWAL") {
    const plan = (db.plans || []).find(
      (p) => p.id === order.planId && (!p.tenantId || p.tenantId === tenantId)
    );
    const durationDays = plan?.durationDays ?? 30;
    const prevM = student.activeMembership;
    const anchorStart =
      prevM && prevM.endDate && prevM.endDate >= todayIso
        ? addDaysIso(prevM.endDate, 1)
        : todayIso;
    const nextEnd = addDaysIso(anchorStart, Math.max(1, durationDays) - 1);
    planName = plan?.name || prevM?.planName || "Renewal Plan";

    const updatedM: ActiveMembership = prevM
      ? {
          ...prevM,
          planId: plan?.id || prevM.planId,
          planName,
          startDate: prevM.startDate || todayIso,
          endDate: nextEnd,
          fee: paiseToRupees(order.baseFeePaise),
          feePaise: order.baseFeePaise,
          paidAmount: paiseToRupees((prevM.paidAmountPaise ?? 0) + paidPaise),
          paidAmountPaise: (prevM.paidAmountPaise ?? 0) + paidPaise,
          balanceDue: 0,
          balanceDuePaise: 0,
          status: "ACTIVE",
        }
      : {
          id: `mem-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
          studentId: student.id,
          planId: plan?.id || "plan-monthly",
          planName,
          seatId: "",
          seatCode: "FLEX",
          shiftId: order.shiftId || "",
          shiftName: "All Day",
          startDate: todayIso,
          endDate: nextEnd,
          fee: paiseToRupees(order.baseFeePaise),
          feePaise: order.baseFeePaise,
          paidAmount: paiseToRupees(paidPaise),
          paidAmountPaise: paidPaise,
          balanceDue: 0,
          balanceDuePaise: 0,
          status: "ACTIVE",
        };

    student.activeMembership = updatedM;
    student.status = "ACTIVE";
  } else {
    // DUES or ADMISSION
    const prevDuePaise =
      student.activeMembership?.balanceDuePaise ??
      rupeesToPaise(student.activeMembership?.balanceDue || 0);
    nextDuePaise = Math.max(0, prevDuePaise - paidPaise);

    if (student.activeMembership) {
      const prevPaid = student.activeMembership.paidAmountPaise ?? 0;
      student.activeMembership.paidAmountPaise = prevPaid + paidPaise;
      student.activeMembership.paidAmount = paiseToRupees(prevPaid + paidPaise);
      student.activeMembership.balanceDuePaise = nextDuePaise;
      student.activeMembership.balanceDue = paiseToRupees(nextDuePaise);
      if (student.activeMembership.status === "PENDING") {
        student.activeMembership.status = "ACTIVE";
        student.status = "ACTIVE";
      }
      if (order.kind === "ADMISSION" && student.activeMembership.seatId) {
        const sIdx = (db.seats || []).findIndex((st) => st.id === student.activeMembership!.seatId);
        if (sIdx !== -1) {
          db.seats[sIdx] = {
            ...db.seats[sIdx],
            status: "OCCUPIED",
            currentStudentId: student.id,
            currentStudentName: student.fullName,
            currentStudentPhone: student.phone,
            currentShiftId: student.activeMembership.shiftId,
            expiryDate: student.activeMembership.endDate,
          };
        }
        setTenantExtensionMeta(db, tenantId, (prev) => ({
          ...prev,
          seatHolds: (prev.seatHolds || []).filter(
            (h) =>
              !(
                h.seatId === student.activeMembership!.seatId &&
                h.shiftId === student.activeMembership!.shiftId
              )
          ),
        }));
      }
    }
  }

  // Increment coupon usedCount if a coupon was applied
  if (order.couponCode) {
    const ext = getTenantExtensionMeta(db, tenantId);
    if (ext.coupons && ext.coupons.length > 0) {
      setTenantExtensionMeta(db, tenantId, (prev) => ({
        ...prev,
        coupons: (prev.coupons || []).map((c) =>
          c.code.toUpperCase() === order.couponCode!.toUpperCase()
            ? { ...c, usedCount: c.usedCount + 1 }
            : c
        ),
      }));
    }
  }

  const payment: PaymentTransaction = {
    id: `pay-gw-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
    tenantId,
    receiptNo,
    studentId: student.id,
    studentName: student.fullName,
    studentPhone: student.phone,
    amount: paiseToRupees(paidPaise),
    amountPaise: paidPaise,
    balanceRemaining: paiseToRupees(nextDuePaise),
    balanceRemainingPaise: nextDuePaise,
    method: params.method || "UPI",
    transactionType: order.kind === "RENEWAL" ? "RENEWAL" : "DUES",
    refId: gatewayRef,
    date: nowIso,
    planName,
    seatCode,
    notes:
      params.notes ||
      `Online ${order.kind.toLowerCase()} via ${order.gatewayProvider} (${gatewayRef})`,
  };

  db.payments = [payment, ...(db.payments || [])];

  order.status = "PAID";
  order.paidAt = nowIso;
  order.receiptNo = receiptNo;
  order.paymentId = payment.id;
  order.updatedAt = nowIso;

  appendAuditLog(db, {
    tenantId,
    actorId,
    actorName,
    actorRole,
    action: "STUDENT_ONLINE_PAYMENT",
    entityType: "PAYMENT",
    entityId: payment.id,
    details: `${order.kind} payment ${formatPaise(paidPaise)} settled via ${order.gatewayProvider} (Receipt ${receiptNo})`,
  });

  await dispatchStudentNotification({
    db,
    tenantId,
    student,
    event: "PAYMENT_RECEIPT",
    template: "PAYMENT_RECEIPT",
    title: `Receipt ${receiptNo}`,
    fields: {
      amount: formatPaise(paidPaise),
      receiptNo,
    },
    isServiceEvent: true,
    bypassQuietHours: true,
  });

  return {
    ok: true,
    statusCode: 200,
    order,
    payment,
  };
}
