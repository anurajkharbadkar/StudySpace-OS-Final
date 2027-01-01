import { NextResponse } from "next/server";
import crypto from "crypto";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { getPaymentGatewaySecret, verifyGatewayWebhookSignature } from "@/lib/domain/payment-gateway";
import { allocateReceiptNumberInDb } from "@/lib/domain/receipt-sequence";
import { settlePaymentOrderInDb } from "@/lib/domain/student-payments";
import { getStudentAppSettings } from "@/lib/domain/tenant-meta";
import { decryptSecret } from "@/lib/security/secret-box";
import { logInfo, logWarn, resolveRequestId } from "@/lib/observability/logger";
import { paiseToRupees } from "@/lib/money";
import type { PaymentTransaction } from "@/types";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  return withRouteMutex(async () => {
    const rawBody = await request.text();
    const signature =
      request.headers.get("x-razorpay-signature") ||
      request.headers.get("x-webhook-signature");

    let payload: {
      event?: string;
      tenantId?: string;
      studentId?: string;
      paymentId?: string;
      orderId?: string;
      gatewayOrderId?: string;
      amountPaise?: number;
      method?: "UPI" | "CARD" | "BANK_TRANSFER";
    };
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ success: false, error: "Invalid JSON payload." }, { status: 400 });
    }

    const db = await getDatabase();

    // Locate linked PaymentOrder first if orderId/gatewayOrderId provided
    const matchedOrder = (db.paymentOrders || []).find(
      (o) =>
        (payload.orderId && (o.id === payload.orderId || o.gatewayOrderId === payload.orderId)) ||
        (payload.gatewayOrderId && o.gatewayOrderId === payload.gatewayOrderId)
    );

    const effectiveTenantId =
      payload.tenantId ||
      matchedOrder?.tenantId ||
      db.students.find((s) => s.id === payload.studentId)?.tenantId ||
      "tenant-apex";

    // Resolve tenant-configured encrypted webhook secret first, falling back to platform secret
    const settings = getStudentAppSettings(db, effectiveTenantId);
    const tenantSecret = settings.paymentGateway.webhookSecretEnc
      ? decryptSecret(settings.paymentGateway.webhookSecretEnc)
      : getPaymentGatewaySecret();

    if (!verifyGatewayWebhookSignature(rawBody, signature, tenantSecret)) {
      logWarn("payments.webhook.invalid_signature", {
        requestId,
        route: "/api/payments/online/webhook",
        tenantId: effectiveTenantId,
      });
      return NextResponse.json(
        { success: false, error: "Invalid payment gateway webhook signature." },
        { status: 401 }
      );
    }

    const gatewayRef =
      payload.paymentId || payload.orderId || payload.gatewayOrderId || `GW-${Date.now()}`;

    // Preferred path: settle verified PaymentOrder atomically (reject tampered amounts)
    if (matchedOrder) {
      if (
        typeof payload.amountPaise === "number" &&
        Math.round(payload.amountPaise) !== matchedOrder.amountPaise
      ) {
        return NextResponse.json(
          { success: false, error: "Webhook amount mismatch against signed order." },
          { status: 400 }
        );
      }
      const res = await settlePaymentOrderInDb({
        db,
        tenantId: matchedOrder.tenantId,
        order: matchedOrder,
        gatewayRef,
        method: payload.method || "UPI",
        actorId: "system-webhook",
        actorName: "Payment Gateway",
        actorRole: "PLATFORM_ADMIN",
        notes: `Gateway webhook verified (${gatewayRef})`,
      });
      if (!res.ok) {
        return NextResponse.json({ success: false, error: res.error }, { status: res.statusCode });
      }
      await saveDatabase(db);
      return NextResponse.json({
        success: true,
        idempotentReplay: Boolean(res.idempotentReplay),
        order: res.order,
        payment: res.payment,
      });
    }

    // Legacy direct student webhook path preserved for backwards compatibility
    if (!payload.studentId || !payload.amountPaise || payload.amountPaise <= 0) {
      return NextResponse.json(
        { success: false, error: "studentId and positive amountPaise required." },
        { status: 400 }
      );
    }

    const student = db.students.find((s) => s.id === payload.studentId);
    if (!student) {
      return NextResponse.json({ success: false, error: "Student not found." }, { status: 404 });
    }

    const existing = db.payments.find(
      (p) => p.tenantId === effectiveTenantId && p.refId === gatewayRef
    );
    if (existing) {
      return NextResponse.json({ success: true, idempotentReplay: true, payment: existing });
    }

    const tenant = (db.tenants || []).find((t) => t.id === effectiveTenantId);
    const prefix = tenant?.receiptPrefix || tenant?.code || "LIB";
    const receiptNo = allocateReceiptNumberInDb(
      db,
      prefix,
      new Date().getFullYear(),
      effectiveTenantId
    );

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
      details: `Online gateway payment ₹${paiseToRupees(paidPaise)} reconciled for ${student.fullName} (Receipt: ${receiptNo})`,
    });

    await saveDatabase(db);
    logInfo("payments.webhook.settled", {
      requestId,
      route: "/api/payments/online/webhook",
      tenantId: effectiveTenantId,
      paymentId: payment.id,
      amountPaise: paidPaise,
    });
    return NextResponse.json({ success: true, payment }, { status: 201 });
  });
}
