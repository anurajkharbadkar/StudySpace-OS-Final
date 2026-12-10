import { NextResponse } from "next/server";
import crypto from "crypto";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { verifyGatewayWebhookSignature } from "@/lib/domain/payment-gateway";
import { allocateReceiptNumberInDb } from "@/lib/domain/receipt-sequence";
import { paiseToRupees } from "@/lib/money";
import type { PaymentTransaction } from "@/types";

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    const rawBody = await request.text();
    const signature = request.headers.get("x-razorpay-signature");

    if (!verifyGatewayWebhookSignature(rawBody, signature)) {
      return NextResponse.json(
        { success: false, error: "Invalid payment gateway webhook signature." },
        { status: 401 }
      );
    }

    const payload = JSON.parse(rawBody) as {
      event?: string;
      tenantId?: string;
      studentId?: string;
      paymentId?: string;
      orderId?: string;
      amountPaise?: number;
      method?: "UPI" | "CARD" | "BANK_TRANSFER";
    };

    if (!payload.studentId || !payload.amountPaise || payload.amountPaise <= 0) {
      return NextResponse.json(
        { success: false, error: "studentId and positive amountPaise required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const student = db.students.find((s) => s.id === payload.studentId);
    if (!student) {
      return NextResponse.json({ success: false, error: "Student not found." }, { status: 404 });
    }

    const effectiveTenantId = payload.tenantId || student.tenantId || "tenant-apex";
    const gatewayRef = payload.paymentId || payload.orderId || `GW-${Date.now()}`;

    // Idempotent check by refId
    const existing = db.payments.find(
      (p) => p.tenantId === effectiveTenantId && p.refId === gatewayRef
    );
    if (existing) {
      return NextResponse.json({ success: true, idempotentReplay: true, payment: existing });
    }

    const tenant = (db.tenants || []).find((t) => t.id === effectiveTenantId);
    const prefix = tenant?.receiptPrefix || tenant?.code || "LIB";
    const receiptNo = allocateReceiptNumberInDb(db, prefix);

    const paidPaise = Math.round(payload.amountPaise);
    const prevDuePaise = student.activeMembership?.balanceDuePaise ?? 0;
    const nextDuePaise = Math.max(0, prevDuePaise - paidPaise);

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
    }

    const payment: PaymentTransaction = {
      id: `pay-gw-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
      tenantId: effectiveTenantId,
      receiptNo,
      studentId: student.id,
      studentName: student.fullName,
      studentPhone: student.phone,
      amount: paiseToRupees(paidPaise),
      amountPaise: paidPaise,
      balanceRemaining: paiseToRupees(nextDuePaise),
      balanceRemainingPaise: nextDuePaise,
      method: payload.method || "UPI",
      transactionType: "DUES",
      refId: gatewayRef,
      date: new Date().toISOString(),
      planName: student.activeMembership?.planName || "Online Payment",
      seatCode: student.activeMembership?.seatCode || "FLEX",
      notes: `Gateway webhook verified (${gatewayRef})`,
    };

    db.payments = [payment, ...db.payments];
    appendAuditLog(db, {
      tenantId: effectiveTenantId,
      actorId: "system-webhook",
      actorName: "Payment Gateway",
      actorRole: "PLATFORM_ADMIN",
      action: "PAYMENT",
      entityType: "PAYMENT",
      entityId: payment.id,
      details: `Online webhook payment ${receiptNo} (${paiseToRupees(paidPaise)} INR) via ${payment.method}`,
    });
    await saveDatabase(db);

    return NextResponse.json({ success: true, payment }, { status: 201 });
  });
}
