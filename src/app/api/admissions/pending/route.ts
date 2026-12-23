import { NextResponse } from "next/server";
import crypto from "crypto";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { authorizeRequest } from "@/lib/auth";
import { dispatchStudentNotification } from "@/lib/domain/notifications";
import { allocateReceiptNumberInDb } from "@/lib/domain/receipt-sequence";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { settlePaymentOrderInDb } from "@/lib/domain/student-payments";
import { issueDigitalIdCard } from "@/lib/domain/digital-id-card";
import { paiseToRupees } from "@/lib/money";
import type { PaymentMethod, PaymentTransaction } from "@/types";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request, "ADMISSION_CREATE");
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const { searchParams } = new URL(request.url);
  const branchIdFilter = searchParams.get("branchId")?.trim();
  const db = await getDatabase();
  const nowMs = Date.now();

  const branchScopeId =
    sec.branchAccessMode === "LOCKED" && sec.defaultBranchId
      ? sec.defaultBranchId
      : null;

  const pending = (db.students || [])
    .filter(
      (s) =>
        (s.tenantId || "tenant-apex") === sec.tenantId &&
        s.status === "PENDING" &&
        (!branchIdFilter || !s.branchId || s.branchId === branchIdFilter) &&
        (!branchScopeId || !s.branchId || s.branchId === branchScopeId)
    )
    .map((s) => {
      const m = s.activeMembership;
      const linkedOrder = (db.paymentOrders || []).find(
        (o) =>
          o.tenantId === sec.tenantId &&
          o.studentId === s.id &&
          (o.status === "PENDING" || o.status === "CREATED")
      );
      const expiresMs = s.pendingExpiresAt ? Date.parse(s.pendingExpiresAt) : null;
      const remainingMinutes =
        expiresMs && !Number.isNaN(expiresMs)
          ? Math.round((expiresMs - nowMs) / 60_000)
          : null;
      return {
        studentId: s.id,
        studentCode: s.studentCode,
        fullName: s.fullName,
        phoneMasked: `******${s.phone.replace(/\D/g, "").slice(-4)}`,
        branchId: s.branchId || null,
        planName: m?.planName || "Plan",
        shiftName: m?.shiftName || "Shift",
        seatCode: m?.seatCode || "TBD",
        feePaise: m?.feePaise ?? 0,
        paymentOption: s.pendingPaymentOption || "PAY_AT_DESK",
        utrSubmitted: linkedOrder?.utrSubmitted || null,
        pendingSubmittedAt: s.pendingSubmittedAt || s.joinDate,
        pendingExpiresAt: s.pendingExpiresAt || null,
        remainingMinutes,
        isExpired: remainingMinutes !== null && remainingMinutes <= 0,
      };
    })
    .sort((a, b) => Date.parse(b.pendingSubmittedAt) - Date.parse(a.pendingSubmittedAt));

  return NextResponse.json({ success: true, pending });
}

export async function PATCH(request: Request) {
  const auth = await authorizeRequest(request, "ADMISSION_CREATE");
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      studentId?: string;
      action?: "APPROVE" | "REJECT" | "EXTEND";
      paymentMethod?: PaymentMethod;
      refId?: string;
      extendHours?: number;
      reason?: string;
    } | null;

    if (!body?.studentId || !body.action) {
      return NextResponse.json(
        { success: false, error: "studentId and action are required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const student = (db.students || []).find(
      (s) => s.id === body.studentId && (s.tenantId || "tenant-apex") === sec.tenantId
    );
    if (!student) {
      return NextResponse.json(
        { success: false, error: "Pending admission not found." },
        { status: 404 }
      );
    }
    if (student.status !== "PENDING") {
      return NextResponse.json(
        { success: false, error: `Student ${student.studentCode} is already ${student.status}.` },
        { status: 409 }
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (body.action === "EXTEND") {
      const hours = Math.min(72, Math.max(1, Math.round(body.extendHours ?? 24)));
      const baseMs =
        student.pendingExpiresAt && Date.parse(student.pendingExpiresAt) > nowMs
          ? Date.parse(student.pendingExpiresAt)
          : nowMs;
      const nextExpiry = new Date(baseMs + hours * 3600_000).toISOString();
      student.pendingExpiresAt = nextExpiry;

      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "ADMISSION",
        entityType: "STUDENT",
        entityId: student.id,
        details: `Extended pending admission hold for ${student.fullName} (${student.studentCode}) by +${hours}h until ${nextExpiry}`,
      });
      await saveDatabase(db);
      return NextResponse.json({
        success: true,
        action: "EXTEND",
        pendingExpiresAt: nextExpiry,
      });
    }

    if (body.action === "REJECT") {
      student.status = "EXITED";
      student.pendingExpiresAt = undefined;
      if (student.activeMembership) {
        student.activeMembership.status = "EXITED";
        if (student.activeMembership.seatId) {
          const seat = (db.seats || []).find(
            (se) => se.id === student.activeMembership!.seatId && se.tenantId === sec.tenantId
          );
          if (seat && seat.status !== "BLOCKED") {
            seat.status = "AVAILABLE";
            seat.currentStudentId = undefined;
          }
        }
      }
      for (const ord of db.paymentOrders ?? []) {
        if (
          ord.studentId === student.id &&
          ord.tenantId === sec.tenantId &&
          (ord.status === "CREATED" || ord.status === "PENDING")
        ) {
          ord.status = "FAILED";
          ord.updatedAt = nowIso;
        }
      }
      await dispatchStudentNotification({
        db,
        tenantId: sec.tenantId,
        student,
        event: "PENDING_ADMISSION_REJECTED",
        template: "PENDING_REJECTED",
        title: "Self-admission not approved",
        fields: {
          body: `Your pending registration (${student.studentCode}) could not be confirmed: ${
            body.reason?.trim() || "Please contact the front desk."
          }`,
        },
        isServiceEvent: true,
      });
      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "ADMISSION",
        entityType: "STUDENT",
        entityId: student.id,
        details: `Rejected pending self-admission ${student.studentCode}: ${body.reason?.trim() || "Desk declined"}`,
      });
      await saveDatabase(db);
      return NextResponse.json({ success: true, action: "REJECT", student });
    }

    // APPROVE
    const pendingOrder = (db.paymentOrders || []).find(
      (o) =>
        o.tenantId === sec.tenantId &&
        o.studentId === student.id &&
        (o.status === "PENDING" || o.status === "CREATED")
    );

    let receiptNo: string | undefined;
    if (pendingOrder) {
      const settled = await settlePaymentOrderInDb({
        db,
        tenantId: sec.tenantId,
        order: pendingOrder,
        gatewayRef: body.refId?.trim() || pendingOrder.utrSubmitted || `DESK-${pendingOrder.id.slice(-6)}`,
        method: body.paymentMethod || "UPI",
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        notes: `Desk approved pending self-admission ${student.studentCode}`,
      });
      if (!settled.ok) {
        return NextResponse.json(
          { success: false, error: settled.error || "Could not settle pending order." },
          { status: settled.statusCode }
        );
      }
      receiptNo = settled.payment?.receiptNo;
    } else {
      const tenant = (db.tenants || []).find((t) => t.id === sec.tenantId);
      const branch = (db.branches || []).find(
        (b) => b.tenantId === sec.tenantId && b.id === student.branchId
      );
      const prefix = branch?.receiptPrefix || tenant?.receiptPrefix || "LIB";
      const duePaise = student.activeMembership?.balanceDuePaise ?? student.activeMembership?.feePaise ?? 0;
      if (duePaise > 0) {
        receiptNo = allocateReceiptNumberInDb(db, prefix);
        const payment: PaymentTransaction = {
          id: `pay-desk-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
          tenantId: sec.tenantId,
          receiptNo,
          studentId: student.id,
          studentName: student.fullName,
          studentPhone: student.phone,
          amount: paiseToRupees(duePaise),
          amountPaise: duePaise,
          balanceRemaining: 0,
          balanceRemainingPaise: 0,
          method: body.paymentMethod || "CASH",
          transactionType: "ADMISSION",
          refId: body.refId?.trim() || undefined,
          date: nowIso,
          planName: student.activeMembership?.planName || "Self-Registration",
          seatCode: student.activeMembership?.seatCode || "FLEX",
          notes: `Desk approved pending self-admission by ${sec.userName}`,
        };
        db.payments = [payment, ...(db.payments || [])];
      }
      student.status = "ACTIVE";
      if (student.activeMembership) {
        student.activeMembership.status = "ACTIVE";
        student.activeMembership.paidAmountPaise =
          (student.activeMembership.paidAmountPaise ?? 0) + duePaise;
        student.activeMembership.paidAmount = paiseToRupees(
          student.activeMembership.paidAmountPaise
        );
        student.activeMembership.balanceDuePaise = 0;
        student.activeMembership.balanceDue = 0;
      }
    }

    student.status = "ACTIVE";
    student.pendingExpiresAt = undefined;
    if (!student.digitalIdCard) {
      student.digitalIdCard = issueDigitalIdCard({
        tenantId: sec.tenantId,
        studentId: student.id,
        studentCode: student.studentCode,
      });
    }
    if (student.activeMembership?.seatId) {
      const seat = (db.seats || []).find(
        (se) => se.id === student.activeMembership!.seatId && se.tenantId === sec.tenantId
      );
      if (seat && seat.status !== "BLOCKED") {
        seat.status = "OCCUPIED";
        seat.currentStudentId = student.id;
      }
    }

    // Close any open UTR verification request for this student
    for (const req of db.studentRequests ?? []) {
      if (
        req.tenantId === sec.tenantId &&
        req.studentId === student.id &&
        (req.status === "SENT" || req.status === "SEEN") &&
        req.payload?.kind === "ADMISSION"
      ) {
        req.status = "APPROVED";
        req.updatedAt = nowIso;
      }
    }

    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "ADMISSION",
      entityType: "STUDENT",
      entityId: student.id,
      details: `Approved pending self-admission ${student.studentCode}${
        receiptNo ? ` (Receipt ${receiptNo})` : ""
      }`,
    });
    await saveDatabase(db);

    return NextResponse.json({
      success: true,
      action: "APPROVE",
      student,
      ...(receiptNo ? { receiptNo } : {}),
    });
  });
}
