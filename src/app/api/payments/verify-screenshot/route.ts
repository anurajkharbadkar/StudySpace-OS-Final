import { NextResponse } from "next/server";
import crypto from "crypto";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest } from "@/lib/auth";
import { allocateReceiptNumberInDb } from "@/lib/domain/receipt-sequence";
import { paiseToRupees, rupeesToPaise } from "@/lib/money";
import type { PaymentTransaction } from "@/types";

export async function POST(request: Request) {
  const auth = await authorizeRequest(request, "PAYMENT_COLLECT");
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      studentId?: string;
      utrNumber?: string;
      amountPaise?: number;
      amount?: number;
      decision?: "APPROVE" | "REJECT";
      reason?: string;
    } | null;

    if (!body?.studentId || !body?.utrNumber?.trim()) {
      return NextResponse.json(
        { success: false, error: "studentId and UTR reference number are required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const student = db.students.find(
      (s) => s.id === body.studentId && (s.tenantId || "tenant-apex") === sec.tenantId
    );
    if (!student) {
      return NextResponse.json({ success: false, error: "Student not found." }, { status: 404 });
    }

    const utr = body.utrNumber.trim().toUpperCase();
    const decision = body.decision === "REJECT" ? "REJECT" : "APPROVE";

    if (decision === "REJECT") {
      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "PAYMENT",
        entityType: "PAYMENT",
        entityId: student.id,
        details: `Rejected UPI screenshot/UTR ${utr}: ${body.reason || "Mismatch"}`,
      });
      await saveDatabase(db);
      return NextResponse.json({ success: true, decision: "REJECTED", utr });
    }

    const amountPaise =
      typeof body.amountPaise === "number"
        ? Math.round(body.amountPaise)
        : typeof body.amount === "number"
        ? rupeesToPaise(body.amount)
        : student.activeMembership?.balanceDuePaise ?? 0;

    if (amountPaise <= 0) {
      return NextResponse.json(
        { success: false, error: "Verified amount must be greater than zero." },
        { status: 400 }
      );
    }

    const dup = db.payments.find((p) => p.tenantId === sec.tenantId && p.refId === utr);
    if (dup) {
      return NextResponse.json(
        { success: false, error: `UTR ${utr} is already recorded on receipt ${dup.receiptNo}.` },
        { status: 409 }
      );
    }

    const tenant = (db.tenants || []).find((t) => t.id === sec.tenantId);
    const prefix = tenant?.receiptPrefix || tenant?.code || "LIB";
    const receiptNo = allocateReceiptNumberInDb(
      db,
      prefix,
      new Date().getFullYear(),
      sec.tenantId
    );

    const prevDue = student.activeMembership?.balanceDuePaise ?? 0;
    const nextDue = Math.max(0, prevDue - amountPaise);
    if (student.activeMembership) {
      const prevPaid = student.activeMembership.paidAmountPaise ?? 0;
      student.activeMembership.paidAmountPaise = prevPaid + amountPaise;
      student.activeMembership.paidAmount = paiseToRupees(prevPaid + amountPaise);
      student.activeMembership.balanceDuePaise = nextDue;
      student.activeMembership.balanceDue = paiseToRupees(nextDue);
      if (student.activeMembership.status === "PENDING") {
        student.activeMembership.status = "ACTIVE";
        student.status = "ACTIVE";
      }
    }

    const payment: PaymentTransaction = {
      id: `pay-utr-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
      tenantId: sec.tenantId,
      receiptNo,
      studentId: student.id,
      studentName: student.fullName,
      studentPhone: student.phone,
      amount: paiseToRupees(amountPaise),
      amountPaise,
      balanceRemaining: paiseToRupees(nextDue),
      balanceRemainingPaise: nextDue,
      method: "UPI",
      transactionType: "DUES",
      refId: utr,
      date: new Date().toISOString(),
      planName: student.activeMembership?.planName || "UPI Verification",
      seatCode: student.activeMembership?.seatCode || "FLEX",
      notes: `Screenshot/UTR verified by ${sec.userName}`,
    };

    db.payments = [payment, ...db.payments];
    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "PAYMENT",
      entityType: "PAYMENT",
      entityId: payment.id,
      details: `Approved UPI UTR ${utr} -> ${receiptNo} (${paiseToRupees(amountPaise)} INR)`,
    });
    await saveDatabase(db);

    return NextResponse.json({ success: true, decision: "APPROVED", payment }, { status: 201 });
  });
}
