import { NextResponse } from "next/server";
import crypto from "crypto";
import {
  appendAuditLog,
  getDatabase,
  getTenantDatabase,
  saveDatabase,
  extractIdempotencyKey,
  findIdempotencyRecord,
  upsertIdempotencyRecord,
} from "@/lib/db";
import { getFastPostgresIdempotentResponse } from "@/lib/db/idempotency";
import { isPostgresConfigured } from "@/lib/db/adapter";
import { getPrismaClient, withPrismaRetry } from "@/lib/db/prisma-tenant";
import { rupeesToPaise, paiseToRupees, formatPaise } from "@/lib/money";
import { allocateReceiptNumberInDb } from "@/lib/domain/receipt-sequence";
import { validateSeatShiftAvailability } from "@/lib/domain/shift-collision";
import { computePlanAdmissionCharge } from "@/lib/domain/billing-rules";
import { getCommunicationAutomationConfig } from "@/lib/domain/communication";
import { dispatchStudentNotification } from "@/lib/domain/notifications";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  authorizeRequest,
  assertTenantIsolation,
  contextHasPermission,
} from "@/lib/auth";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import {
  ensureFullDayShiftForTenant,
  getTenantSubscriptionState,
  isShiftsEnabled,
} from "@/lib/domain/tenant-meta";
import type {
  PaymentTransaction,
  PaymentMethod,
  PaymentTransactionType,
  PastMembership,
  ActiveMembership,
} from "@/types";

function getIstTodayDate(): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

export async function GET(request?: Request) {
  try {
    const auth = await authorizeRequest(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }
    const context = auth.context;
    const url = request ? new URL(request.url) : null;
    const rawLimit = url?.searchParams.get("limit");
    const rawOffset = url?.searchParams.get("offset");
    const hasPagination = rawLimit !== null || rawOffset !== null;
    const limit = Math.min(500, Math.max(1, Number(rawLimit || "200") || 200));
    const offset = Math.max(0, Number(rawOffset || "0") || 0);

    // Direct bounded SQL query when Postgres is active and pagination is requested
    if (
      hasPagination &&
      !process.env.VITEST &&
      process.env.NODE_ENV !== "test" &&
      isPostgresConfigured()
    ) {
      const prisma = getPrismaClient();
      const [rows, totalCount] = await Promise.all([
        withPrismaRetry(() =>
          prisma.payment.findMany({
            where: { tenantId: context.tenantId },
            orderBy: { recordedAt: "desc" },
            take: limit,
            skip: offset,
          })
        ),
        withPrismaRetry(() =>
          prisma.payment.count({ where: { tenantId: context.tenantId } })
        ),
      ]);
      const payments: PaymentTransaction[] = rows.map((row) => ({
        id: row.id,
        tenantId: row.tenantId,
        receiptNo: row.receiptNo,
        studentId: row.studentId,
        studentName: row.studentName,
        studentPhone: row.studentPhone,
        amount: paiseToRupees(row.amountPaise),
        amountPaise: row.amountPaise,
        balanceRemaining: paiseToRupees(row.balanceRemainingPaise),
        balanceRemainingPaise: row.balanceRemainingPaise,
        method: row.method,
        transactionType: row.transactionType as PaymentTransactionType,
        ...(row.originalPaymentId ? { originalPaymentId: row.originalPaymentId } : {}),
        ...(row.idempotencyKey ? { idempotencyKey: row.idempotencyKey } : {}),
        ...(row.refId ? { refId: row.refId } : {}),
        date:
          row.recordedAt instanceof Date
            ? row.recordedAt.toISOString()
            : String(row.recordedAt),
        ...(row.notes ? { notes: row.notes } : {}),
        planName: row.planName,
        seatCode: row.seatCode,
      }));
      return NextResponse.json({
        success: true,
        tenantId: context.tenantId,
        payments,
        pagination: {
          totalCount,
          limit,
          offset,
          hasMore: offset + payments.length < totalCount,
        },
      });
    }

    const db = await getTenantDatabase(context.tenantId, { readonly: true });
    const allPayments = db.payments || [];
    const effectiveLimit = hasPagination ? limit : Math.min(allPayments.length, 1000);
    const payments = allPayments.slice(offset, offset + effectiveLimit);
    return NextResponse.json({
      success: true,
      tenantId: context.tenantId,
      payments,
      pagination: {
        totalCount: allPayments.length,
        limit: effectiveLimit,
        offset,
        hasMore: offset + payments.length < allPayments.length,
      },
    });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to fetch payments",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    try {
      const auth = await authorizeRequest(request, "PAYMENT_COLLECT");
      if (!auth.authorized) {
        return NextResponse.json(
          { success: false, error: auth.error },
          { status: auth.status }
        );
      }
      const context = auth.context;

      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body !== "object") {
        return NextResponse.json(
          { success: false, error: "Invalid JSON request body" },
          { status: 400 }
        );
      }

      const idempotencyKey = extractIdempotencyKey(request, body);
      if (idempotencyKey) {
        const fastCached = await getFastPostgresIdempotentResponse(
          context.tenantId,
          "PAYMENT",
          idempotencyKey
        );
        if (fastCached) {
          return NextResponse.json(fastCached.responseBody, { status: fastCached.statusCode });
        }
      }
      const db = await getDatabase();

      if (idempotencyKey) {
        const cached = findIdempotencyRecord(db, context.tenantId, "PAYMENT", idempotencyKey);
        if (cached) {
          return NextResponse.json(cached.responseBody, { status: cached.statusCode });
        }
      }

      const {
        studentId,
        method = "CASH",
        refId,
        notes,
        isRenewal,
        planId,
        shiftId,
        seatId,
      } = body;

      if (!studentId || typeof studentId !== "string") {
        return NextResponse.json(
          { success: false, error: "studentId is required and must be a string." },
          { status: 400 }
        );
      }

      let amountPaiseToPay: number;
      if (typeof body.amountPaise === "number") {
        amountPaiseToPay = Math.round(body.amountPaise);
      } else if (typeof body.amount === "number") {
        amountPaiseToPay = rupeesToPaise(body.amount);
      } else {
        return NextResponse.json(
          { success: false, error: "Payment amount (amountPaise or amount) is required." },
          { status: 400 }
        );
      }

      if (amountPaiseToPay <= 0) {
        return NextResponse.json(
          { success: false, error: "Payment amount must be greater than zero." },
          { status: 400 }
        );
      }

      const validMethods: PaymentMethod[] = ["CASH", "UPI", "CARD", "BANK_TRANSFER"];
      if (
        method &&
        (typeof method !== "string" || !validMethods.includes(method as PaymentMethod))
      ) {
        return NextResponse.json(
          { success: false, error: `Invalid payment method: ${String(method)}` },
          { status: 400 }
        );
      }

      const student = db.students.find((s) => s.id === studentId.trim());

      if (!student) {
        return NextResponse.json(
          { success: false, error: "Student not found." },
          { status: 404 }
        );
      }

      const isolation = assertTenantIsolation(request, student.tenantId);
      if (!isolation.authorized) {
        return NextResponse.json(
          { success: false, error: isolation.error },
          { status: 403 }
        );
      }

      const effectiveTenantId = student.tenantId || context.tenantId;
      const beforeState: Record<string, unknown> = {
        studentStatus: student.status,
        balanceDuePaise: student.activeMembership?.balanceDuePaise ?? 0,
        endDate: student.activeMembership?.endDate ?? null,
        seatId: student.activeMembership?.seatId ?? null,
      };

      let balanceRemainingPaise = 0;
      let balanceRemaining = 0;
      let planDisplayName = student.activeMembership?.planName || "Membership Fee";
      let seatCodeAssigned = student.activeMembership?.seatCode || "FLEX";

      if (isRenewal) {
        const plan =
          db.plans.find(
            (p) => p.id === planId && (p.tenantId || "tenant-apex") === effectiveTenantId
          ) || db.plans.find((p) => p.id === planId);
        if (!plan) {
          return NextResponse.json(
            { success: false, error: `Membership plan "${String(planId)}" not found for renewal.` },
            { status: 400 }
          );
        }

        const shiftsEnabled = isShiftsEnabled(db, effectiveTenantId);
        const tenantShifts = db.shifts.filter(
          (s) => (s.tenantId || "tenant-apex") === effectiveTenantId
        );
        const shiftPool = tenantShifts.length > 0 ? tenantShifts : db.shifts;
        const targetShiftId =
          (typeof shiftId === "string" && shiftId) ||
          student.activeMembership?.shiftId ||
          shiftPool[0]?.id;
        const targetShift =
          (targetShiftId
            ? shiftPool.find((s) => s.id === targetShiftId || s.code === targetShiftId)
            : undefined) ||
          (shiftsEnabled
            ? shiftPool[0]
            : ensureFullDayShiftForTenant(db, effectiveTenantId));

        const tenantSeats = db.seats.filter(
          (s) => (s.tenantId || "tenant-apex") === effectiveTenantId
        );
        const targetSeatId =
          (typeof seatId === "string" && seatId) ||
          student.activeMembership?.seatId ||
          tenantSeats[0]?.id;
        const targetSeat = db.seats.find((s) => s.id === targetSeatId);

        if (!targetSeat) {
          return NextResponse.json(
            { success: false, error: "Target seat for renewal not found." },
            { status: 404 }
          );
        }

        const seatIsolation = assertTenantIsolation(request, targetSeat.tenantId);
        if (!seatIsolation.authorized) {
          return NextResponse.json(
            { success: false, error: seatIsolation.error },
            { status: 403 }
          );
        }

        const tenantRecord = (db.tenants || []).find((t) => t.id === effectiveTenantId);
        const defaultBranch = (db.branches || []).find(
          (b) => b.tenantId === effectiveTenantId && b.isDefault
        );
        const renewalPolicy =
          (typeof body.renewalStartPolicy === "string" &&
            (body.renewalStartPolicy === "TODAY" || body.renewalStartPolicy === "OLD_END_DATE")
            ? body.renewalStartPolicy
            : undefined) ||
          defaultBranch?.renewalStartPolicy ||
          tenantRecord?.renewalStartPolicy ||
          "TODAY";

        const customFeePaiseInput =
          typeof body.customFeePaise === "number"
            ? Math.round(body.customFeePaise)
            : typeof body.customFee === "number"
            ? rupeesToPaise(body.customFee)
            : undefined;
        const discountPaiseInput =
          typeof body.discountPaise === "number"
            ? Math.round(body.discountPaise)
            : typeof body.discount === "number"
            ? rupeesToPaise(body.discount)
            : 0;

        if (
          (customFeePaiseInput !== undefined || discountPaiseInput > 0) &&
          !contextHasPermission(context, "PRICE_OVERRIDE")
        ) {
          return NextResponse.json(
            {
              success: false,
              error: "Forbidden: PRICE_OVERRIDE permission is required to edit price or apply discounts.",
            },
            { status: 403 }
          );
        }

        const todayStr = getIstTodayDate();
        let baseStartDate =
          typeof body.startDate === "string" && body.startDate.trim()
            ? body.startDate.trim().slice(0, 10)
            : "";

        if (baseStartDate) {
          const { getTenantExtensionMeta } = await import("@/lib/domain/tenant-meta");
          const lockDate = getTenantExtensionMeta(db, effectiveTenantId).periodLockDate;
          if (lockDate && baseStartDate <= lockDate) {
            return NextResponse.json(
              { success: false, error: `Accounting period is locked through ${lockDate}.` },
              { status: 403 }
            );
          }
        }

        if (baseStartDate && baseStartDate < todayStr) {
          const isOwner =
            context.canonicalRole === "LIBRARY_OWNER" ||
            context.canonicalRole === "PLATFORM_ADMIN";
          if (!isOwner) {
            return NextResponse.json(
              { success: false, error: "Forbidden: only Library Owners can back-date renewals." },
              { status: 403 }
            );
          }
        }

        let newEndDate = "";
        const tenantBranch =
          (db.branches || []).find(
            (b) => b.tenantId === effectiveTenantId && (b.id === student.branchId || b.isDefault)
          ) || (db.branches || []).find((b) => b.tenantId === effectiveTenantId);
        const branchGraceDays = tenantBranch?.gracePeriodDays ?? 3;

        if (!baseStartDate) {
          const oldEnd = student.activeMembership?.endDate?.slice(0, 10);
          if (oldEnd && renewalPolicy === "OLD_END_DATE") {
            const nextDay = new Date(`${oldEnd}T00:00:00Z`);
            nextDay.setUTCDate(nextDay.getUTCDate() + 1);
            baseStartDate = nextDay.toISOString().slice(0, 10);
            const endCalc = new Date(`${baseStartDate}T00:00:00Z`);
            endCalc.setUTCDate(endCalc.getUTCDate() + plan.durationDays);
            newEndDate = endCalc.toISOString().slice(0, 10);
          } else if (oldEnd) {
            const { computeRenewalPeriod } = await import("@/lib/domain/membership-lifecycle");
            const renewal = computeRenewalPeriod(
              oldEnd,
              todayStr,
              plan.durationDays,
              branchGraceDays
            );
            baseStartDate = renewal.startDate;
            newEndDate = renewal.endDate;
          } else {
            baseStartDate = todayStr;
            newEndDate = computePlanAdmissionCharge({
              plan,
              startDate: baseStartDate,
            }).endDate;
          }
        } else {
          newEndDate = computePlanAdmissionCharge({
            plan,
            startDate: baseStartDate,
          }).endDate;
        }

        const tenantStudentIds = new Set(
          db.students
            .filter((s) => (s.tenantId || "tenant-apex") === effectiveTenantId)
            .map((s) => s.id)
        );
        const activeMemberships = (db.memberships || [])
          .filter(
            (m): m is ActiveMembership =>
              "seatId" in m && "shiftId" in m && "startDate" in m && "endDate" in m
          )
          .filter((m) => !m.studentId || tenantStudentIds.has(m.studentId))
          .map((m) => {
            if (m.studentId) return m;
            const owner = db.students.find((s) => s.activeMembership?.id === m.id);
            return {
              ...m,
              studentId: owner?.id,
              studentName: owner?.fullName,
            };
          });

        const collision = validateSeatShiftAvailability(
          targetSeat.id,
          targetShift.code || targetShift.id,
          baseStartDate,
          newEndDate,
          activeMemberships,
          {
            excludeStudentId: student.id,
            excludeMembershipId: student.activeMembership?.id,
            seats: tenantSeats,
            shifts: shiftPool,
          }
        );

        if (!collision.available) {
          return NextResponse.json(
            {
              success: false,
              error: collision.conflictReason || "Renewal seat/shift collision detected.",
            },
            { status: 409 }
          );
        }

        const catalogFeePaise = plan.basePricePaise ?? rupeesToPaise(plan.basePrice);
        const baseFeePaise =
          customFeePaiseInput !== undefined && customFeePaiseInput >= 0
            ? customFeePaiseInput
            : catalogFeePaise;
        const clampedDiscountPaise = Math.max(0, Math.min(baseFeePaise, discountPaiseInput));
        const feePaise = Math.max(0, baseFeePaise - clampedDiscountPaise);
        const priorDuesPaise = student.activeMembership
          ? Math.max(
              0,
              student.activeMembership.balanceDuePaise ??
                rupeesToPaise(student.activeMembership.balanceDue || 0)
            )
          : 0;
        const totalPayablePaise = feePaise + priorDuesPaise;
        if (body.strictOverpaymentCheck === true && amountPaiseToPay > totalPayablePaise) {
          return NextResponse.json(
            {
              success: false,
              error: `Payment (${paiseToRupees(amountPaiseToPay)}) cannot exceed total payable (${paiseToRupees(totalPayablePaise)}).`,
            },
            { status: 400 }
          );
        }
        balanceRemainingPaise = Math.max(0, totalPayablePaise - amountPaiseToPay);
        balanceRemaining = paiseToRupees(balanceRemainingPaise);

        if (student.activeMembership) {
          const pastMem: PastMembership = {
            id: student.activeMembership.id,
            planName: student.activeMembership.planName,
            shiftName: student.activeMembership.shiftName,
            seatCode: student.activeMembership.seatCode,
            period: `${student.activeMembership.startDate} – ${student.activeMembership.endDate}`,
            feePaise:
              student.activeMembership.feePaise ?? rupeesToPaise(student.activeMembership.fee),
            fee: student.activeMembership.fee,
            status: "COMPLETED",
          };
          student.pastMemberships = [...(student.pastMemberships || []), pastMem];
        }

        const newMembershipId = `mem-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
        const newMembership: ActiveMembership = {
          id: newMembershipId,
          planId: plan.id,
          planName: plan.name,
          shiftId: targetShift.id,
          shiftName: targetShift.name,
          seatId: targetSeat.id,
          seatCode: targetSeat.seatCode,
          startDate: baseStartDate,
          endDate: newEndDate,
          fee: paiseToRupees(feePaise),
          feePaise,
          paidAmount: paiseToRupees(amountPaiseToPay),
          paidAmountPaise: amountPaiseToPay,
          balanceDue: balanceRemaining,
          balanceDuePaise: balanceRemainingPaise,
          status: "ACTIVE",
          studentId: student.id,
          studentName: student.fullName,
        };

        student.activeMembership = newMembership;
        student.status = balanceRemainingPaise > 0 ? "EXPIRING" : "ACTIVE";

        targetSeat.status = "OCCUPIED";
        targetSeat.currentStudentId = student.id;
        targetSeat.currentStudentName = student.fullName;
        targetSeat.currentStudentPhone = student.phone;
        targetSeat.currentShiftId = targetShift.id;
        targetSeat.expiryDate = newEndDate;
        targetSeat.balanceDue = balanceRemaining;
        targetSeat.balanceDuePaise = balanceRemainingPaise;

        db.memberships = [newMembership, ...db.memberships];
        planDisplayName = `${plan.name} (${targetShift.name})`;
        seatCodeAssigned = targetSeat.seatCode;
      } else {
        if (student.activeMembership) {
          const currentBalancePaise =
            student.activeMembership.balanceDuePaise ??
            rupeesToPaise(student.activeMembership.balanceDue || 0);
          if (
            body.strictOverpaymentCheck === true &&
            currentBalancePaise > 0 &&
            amountPaiseToPay > currentBalancePaise
          ) {
            return NextResponse.json(
              {
                success: false,
                error: "Payment amount cannot exceed pending dues.",
              },
              { status: 400 }
            );
          }
          balanceRemainingPaise = Math.max(0, currentBalancePaise - amountPaiseToPay);
          balanceRemaining = paiseToRupees(balanceRemainingPaise);

          const currentPaidPaise =
            student.activeMembership.paidAmountPaise ??
            rupeesToPaise(student.activeMembership.paidAmount || 0);
          const newPaidPaise = currentPaidPaise + amountPaiseToPay;

          student.activeMembership.paidAmountPaise = newPaidPaise;
          student.activeMembership.paidAmount = paiseToRupees(newPaidPaise);
          student.activeMembership.balanceDuePaise = balanceRemainingPaise;
          student.activeMembership.balanceDue = balanceRemaining;

          if (
            balanceRemainingPaise === 0 &&
            (student.status === "EXPIRING" || student.status === "OVERDUE")
          ) {
            const today = getIstTodayDate();
            if (student.activeMembership.endDate >= today) {
              student.status = "ACTIVE";
            }
          }

          db.memberships = db.memberships.map((m) =>
            m.id === student.activeMembership?.id ? { ...student.activeMembership } : m
          );

          if (student.activeMembership.seatId) {
            const seat = db.seats.find((s) => s.id === student.activeMembership?.seatId);
            if (seat) {
              seat.balanceDuePaise = balanceRemainingPaise;
              seat.balanceDue = balanceRemaining;
            }
          }

          planDisplayName = student.activeMembership.planName;
          seatCodeAssigned = student.activeMembership.seatCode;
        }
      }

      const tenantRecord = (db.tenants || []).find((t) => t.id === effectiveTenantId);
      const receiptPrefix =
        tenantRecord?.receiptPrefix || tenantRecord?.code || "LIB";
      const receiptNo = allocateReceiptNumberInDb(
        db,
        receiptPrefix,
        new Date().getFullYear(),
        effectiveTenantId
      );

      const resolvedMethod = (method as PaymentMethod) || "CASH";
      const transactionType = isRenewal ? "RENEWAL" : "DUES";
      const reasonText =
        typeof notes === "string" && notes.trim()
          ? notes.trim()
          : isRenewal
            ? "Membership Renewal Extension"
            : "Dues Clearance Payment";

      const payment: PaymentTransaction = {
        id: `pay-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
        tenantId: effectiveTenantId,
        receiptNo,
        studentId: student.id,
        studentName: student.fullName,
        studentPhone: student.phone,
        amount: paiseToRupees(amountPaiseToPay),
        amountPaise: amountPaiseToPay,
        balanceRemaining,
        balanceRemainingPaise,
        method: resolvedMethod,
        transactionType,
        idempotencyKey: idempotencyKey || undefined,
        refId:
          typeof refId === "string" && refId.trim()
            ? refId.trim()
            : resolvedMethod === "UPI"
              ? `UPI/${Date.now()}`
              : undefined,
        date: new Date().toISOString(),
        notes: reasonText,
        planName: planDisplayName,
        seatCode: seatCodeAssigned,
      };

      db.students = db.students.map((s) => (s.id === student.id ? student : s));
      db.payments = [payment, ...(db.payments || [])];

      const commAutomation = getCommunicationAutomationConfig(db, effectiveTenantId);
      if (commAutomation.autoReceiptOnPayment && amountPaiseToPay > 0) {
        const subAddons =
          getTenantSubscriptionState(db, effectiveTenantId)?.addons ?? [];
        const hasWhatsAppPack = subAddons.includes("WHATSAPP_PACK");
        try {
          await dispatchStudentNotification({
            db,
            tenantId: effectiveTenantId,
            student,
            event: "PAYMENT_RECEIPT",
            template: "PAYMENT_RECEIPT",
            title: `Receipt ${receiptNo}`,
            fields: {
              amount: formatPaise(amountPaiseToPay),
              receiptNo,
            },
            isServiceEvent: true,
            bypassQuietHours: true,
            preferredChannel: hasWhatsAppPack ? "WHATSAPP" : "IN_APP",
          });
        } catch (notifyErr) {
          console.error("POST /api/payments receipt notification failed:", notifyErr);
        }
      }

      const responseBody: Record<string, unknown> = {
        success: true,
        receiptNo,
        payment,
        balanceRemainingPaise,
        balanceRemaining,
      };

      if (idempotencyKey) {
        upsertIdempotencyRecord(db, {
          key: idempotencyKey,
          tenantId: effectiveTenantId,
          scope: "PAYMENT",
          statusCode: 200,
          responseBody,
        });
      }

      appendAuditLog(db, {
        tenantId: effectiveTenantId,
        actorId: context.userId,
        actorName: context.userName,
        actorRole: context.role,
        action: isRenewal ? "RENEWAL" : "PAYMENT",
        entityType: "PAYMENT",
        entityId: payment.id,
        details: `${transactionType} payment of ₹${payment.amount} (${resolvedMethod}) for ${student.fullName}, Receipt ${receiptNo}`,
        beforeState,
        afterState: {
          paymentId: payment.id,
          receiptNo,
          amountPaise: amountPaiseToPay,
          balanceRemainingPaise,
          transactionType,
          studentStatus: student.status,
          endDate: student.activeMembership?.endDate ?? null,
        },
        reason: reasonText,
      });

      await saveDatabase(db);

      return NextResponse.json(responseBody, { status: 200 });
    } catch (error: unknown) {
      return NextResponse.json(
        {
          success: false,
          error: error instanceof Error ? error.message : "Failed to record payment",
        },
        { status: 500 }
      );
    }
  });
}
