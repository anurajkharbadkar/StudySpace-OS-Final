import { NextResponse } from "next/server";
import crypto from "crypto";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { authorizeRequest } from "@/lib/auth";
import { dispatchStudentNotification } from "@/lib/domain/notifications";
import { allocateReceiptNumberInDb } from "@/lib/domain/receipt-sequence";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  precheckRouteIdempotency,
  recordDbIdempotency,
  replayDbIdempotency,
} from "@/lib/db/idempotency";
import { settlePaymentOrderInDb } from "@/lib/domain/student-payments";
import { issueDigitalIdCard } from "@/lib/domain/digital-id-card";
import { getCommunicationAutomationConfig } from "@/lib/domain/communication";
import {
  getTenantSubscriptionState,
  isShiftsEnabled,
} from "@/lib/domain/tenant-meta";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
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
  const shiftsEnabled = isShiftsEnabled(db, sec.tenantId);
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
      const plan = (db.plans || []).find(
        (p) => p.id === m?.planId && (!p.tenantId || p.tenantId === sec.tenantId)
      );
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
        phone: s.phone,
        phoneMasked: `******${s.phone.replace(/\D/g, "").slice(-4)}`,
        email: s.email || "",
        avatarUrl: s.avatarUrl || null,
        emergencyContact: s.emergencyContact || "",
        examTarget: s.examTarget || "",
        kycDocType: s.kycDocType || "",
        kycDocNumber: s.kycDocNumber || "",
        documents: (s.documents || []).map((d) => ({
          id: d.id,
          kind: d.kind,
          fileName: d.fileName,
          mimeType: d.mimeType,
          dataUrl: d.dataUrl,
        })),
        dateOfBirth: s.dateOfBirth || "",
        gender: s.gender || "",
        address: s.address || "",
        guardianName: s.guardianName || "",
        guardianPhone: s.guardianPhone || "",
        isMinor: Boolean(s.isMinor),
        notes: s.notes || "",
        branchId: s.branchId || null,
        planId: m?.planId || "",
        planName: m?.planName || "Plan",
        planSeatType: plan?.seatType || "RESERVED",
        shiftId: m?.shiftId || "",
        shiftName: shiftsEnabled ? m?.shiftName || "Shift" : "",
        seatId: m?.seatId || "",
        seatCode: m?.seatCode || "TBD",
        startDate: m?.startDate || s.joinDate,
        endDate: m?.endDate || "",
        feePaise: m?.feePaise ?? 0,
        depositPaise: s.depositPaise ?? 0,
        paymentOption: s.pendingPaymentOption || "PAY_AT_DESK",
        utrSubmitted: linkedOrder?.utrSubmitted || null,
        pendingSubmittedAt: s.pendingSubmittedAt || s.joinDate,
        pendingExpiresAt: s.pendingExpiresAt || null,
        remainingMinutes,
        isExpired: remainingMinutes !== null && remainingMinutes <= 0,
      };
    })
    .sort((a, b) => Date.parse(b.pendingSubmittedAt) - Date.parse(a.pendingSubmittedAt));

  return NextResponse.json({ success: true, shiftsEnabled, pending });
}

export async function PATCH(request: Request) {
  const auth = await authorizeRequest(request, "ADMISSION_CREATE");
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as ({
      studentId?: string;
      action?: "APPROVE" | "REJECT" | "EXTEND";
      paymentMethod?: PaymentMethod;
      feeCollectedPaise?: number;
      refId?: string;
      seatId?: string;
      extendHours?: number;
      reason?: string;
      notes?: string;
      idempotencyKey?: string;
    }) | null;

    if (!body?.studentId || !body.action) {
      return NextResponse.json(
        { success: false, error: "studentId and action are required." },
        { status: 400 }
      );
    }

    const idem = await precheckRouteIdempotency(
      request,
      body as Record<string, unknown>,
      sec.tenantId,
      "PENDING_ADMISSION"
    );
    if (idem.replay) return idem.replay;

    const db = await getDatabase();
    const dbReplay = replayDbIdempotency(
      db,
      sec.tenantId,
      "PENDING_ADMISSION",
      idem.key
    );
    if (dbReplay) return dbReplay;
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
      const extBody = {
        success: true,
        action: "EXTEND",
        pendingExpiresAt: nextExpiry,
      };
      recordDbIdempotency(db, sec.tenantId, "PENDING_ADMISSION", idem.key, 200, extBody);
      await saveDatabase(db);
      return NextResponse.json(extBody);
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
      const rejectBody = { success: true, action: "REJECT", student };
      recordDbIdempotency(db, sec.tenantId, "PENDING_ADMISSION", idem.key, 200, rejectBody);
      await saveDatabase(db);
      return NextResponse.json(rejectBody);
    }

    // APPROVE
    if (body.seatId?.trim()) {
      const requestedSeatId = body.seatId.trim();
      const chosenSeat = (db.seats || []).find(
        (se) =>
          se.id === requestedSeatId &&
          se.isActive !== false &&
          (!se.tenantId || se.tenantId === sec.tenantId) &&
          (!student.branchId || !se.branchId || se.branchId === student.branchId)
      );
      if (!chosenSeat) {
        return NextResponse.json(
          { success: false, error: "Selected seat not found for this branch." },
          { status: 404 }
        );
      }
      const shiftId = student.activeMembership?.shiftId || "";
      if (chosenSeat.id !== student.activeMembership?.seatId) {
        const derived = deriveSeatStatusForShift(
          chosenSeat,
          (db.students || []).filter((st) => (st.tenantId || "tenant-apex") === sec.tenantId),
          shiftId,
          db.shifts || []
        );
        if (derived.status !== "AVAILABLE") {
          return NextResponse.json(
            { success: false, error: `Seat ${chosenSeat.seatCode} is not available for this shift.` },
            { status: 409 }
          );
        }
        const prevSeatId = student.activeMembership?.seatId;
        if (prevSeatId) {
          const prevSeat = (db.seats || []).find(
            (se) => se.id === prevSeatId && se.tenantId === sec.tenantId
          );
          if (prevSeat && prevSeat.currentStudentId === student.id && prevSeat.status !== "BLOCKED") {
            prevSeat.status = "AVAILABLE";
            prevSeat.currentStudentId = undefined;
          }
        }
      }
      if (student.activeMembership) {
        student.activeMembership.seatId = chosenSeat.id;
        student.activeMembership.seatCode = chosenSeat.seatCode;
        const dbMem = (db.memberships || []).find(
          (m) =>
            m.id === student.activeMembership!.id ||
            ("studentId" in m && m.studentId === student.id)
        );
        if (dbMem && "seatId" in dbMem) {
          dbMem.seatId = chosenSeat.id;
          dbMem.seatCode = chosenSeat.seatCode;
        }
      }
    }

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
      const totalDuePaise = student.activeMembership?.balanceDuePaise ?? student.activeMembership?.feePaise ?? 0;
      const requestedCollected =
        typeof body.feeCollectedPaise === "number" && Number.isFinite(body.feeCollectedPaise)
          ? Math.max(0, Math.min(totalDuePaise, Math.round(body.feeCollectedPaise)))
          : totalDuePaise;
      const remainingBalancePaise = Math.max(0, totalDuePaise - requestedCollected);

      if (requestedCollected > 0 || totalDuePaise > 0) {
        receiptNo = allocateReceiptNumberInDb(db, prefix, new Date().getFullYear(), sec.tenantId);
        const payment: PaymentTransaction = {
          id: `pay-desk-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
          tenantId: sec.tenantId,
          receiptNo,
          studentId: student.id,
          studentName: student.fullName,
          studentPhone: student.phone,
          amount: paiseToRupees(requestedCollected),
          amountPaise: requestedCollected,
          balanceRemaining: paiseToRupees(remainingBalancePaise),
          balanceRemainingPaise: remainingBalancePaise,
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
      student.status = remainingBalancePaise > 0 ? "EXPIRING" : "ACTIVE";
      if (body.notes !== undefined) {
        student.notes = body.notes.trim() || student.notes;
      }
      if (student.activeMembership) {
        student.activeMembership.status = remainingBalancePaise > 0 ? "EXPIRING" : "ACTIVE";
        student.activeMembership.paidAmountPaise =
          (student.activeMembership.paidAmountPaise ?? 0) + requestedCollected;
        student.activeMembership.paidAmount = paiseToRupees(
          student.activeMembership.paidAmountPaise
        );
        student.activeMembership.balanceDuePaise = remainingBalancePaise;
        student.activeMembership.balanceDue = paiseToRupees(remainingBalancePaise);
      }
    }

    if (student.status === "PENDING") {
      student.status = "ACTIVE";
    }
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

    const commAutomation = getCommunicationAutomationConfig(db, sec.tenantId);
    if (commAutomation.autoWelcomeOnApproval) {
      const subAddons =
        getTenantSubscriptionState(db, sec.tenantId)?.addons ?? [];
      const hasWhatsAppPack = subAddons.includes("WHATSAPP_PACK");
      try {
        await dispatchStudentNotification({
          db,
          tenantId: sec.tenantId,
          student,
          event: "ADMISSION_WELCOME",
          template: "GENERAL_REMINDER",
          title: "Enrollment confirmed",
          fields: {
            body: `Welcome ${student.fullName}. Seat ${student.activeMembership?.seatCode || "FLEX"} (${student.activeMembership?.shiftName || "Study Shift"}) is now active${receiptNo ? ` (Receipt ${receiptNo})` : ""}.`,
          },
          isServiceEvent: true,
          preferredChannel: hasWhatsAppPack ? "WHATSAPP" : "IN_APP",
        });
      } catch (notifyErr) {
        console.error("POST /api/admissions/pending welcome notify failed:", notifyErr);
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
    const approveBody = {
      success: true,
      action: "APPROVE",
      student,
      ...(receiptNo ? { receiptNo } : {}),
    };
    recordDbIdempotency(db, sec.tenantId, "PENDING_ADMISSION", idem.key, 200, approveBody);
    await saveDatabase(db);

    return NextResponse.json(approveBody);
  });
}
