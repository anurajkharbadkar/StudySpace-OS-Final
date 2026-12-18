import crypto from "crypto";
import { NextResponse } from "next/server";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { getStudentAppSettings, getTenantExtensionMeta } from "@/lib/domain/tenant-meta";
import { evaluateCouponDiscountPaise } from "@/lib/domain/coupons";
import { createGatewayOrder } from "@/lib/domain/payment-gateway";
import { generateUpiQrSvg } from "@/lib/domain/upi-qr";
import { getTodayIstDateString } from "@/lib/domain/formatters";
import {
  requiresFreshOtpStepUp,
  validateStudentSessionInDb,
} from "@/lib/student-auth";
import { paiseToRupees, rupeesToPaise } from "@/lib/money";
import type { PaymentOrder } from "@/types";

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    const db = await getDatabase();
    const auth = validateStudentSessionInDb(request, db);
    if (!auth.valid || !auth.cookiePayload || !auth.student) {
      return NextResponse.json(
        { success: false, error: auth.error || "Unauthorized" },
        { status: auth.statusCode }
      );
    }

    const { student } = auth;
    const tenantId = auth.cookiePayload.tenantId;

    if (auth.isGuardian && auth.guardianLink && !auth.guardianLink.canPay) {
      return NextResponse.json(
        { success: false, error: "Guardian account has view-only permission." },
        { status: 403 }
      );
    }

    const settings = getStudentAppSettings(db, tenantId);
    const effectiveFeatures = {
      ...settings.features,
      ...(student.studentAppFeaturesOverride || {}),
    };
    if (!effectiveFeatures.onlinePayment) {
      return NextResponse.json(
        { success: false, error: "Online payments are disabled for your library." },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      kind?: "DUES" | "RENEWAL" | "ADMISSION";
      planId?: string;
      couponCode?: string;
      mode?: "GATEWAY" | "UPI_DIRECT";
      partialAmountPaise?: number;
    } | null;

    const kind = body?.kind === "RENEWAL" ? "RENEWAL" : "DUES";
    const mode = body?.mode === "UPI_DIRECT" ? "UPI_DIRECT" : "GATEWAY";

    if (mode === "UPI_DIRECT") {
      if (!settings.paymentGateway.upiQrDirectEnabled || !effectiveFeatures.upiQrFallback || !settings.paymentGateway.upiId?.trim()) {
        return NextResponse.json(
          { success: false, error: "Direct library UPI QR is not enabled." },
          { status: 400 }
        );
      }
    } else if (!settings.paymentGateway.enabled) {
      return NextResponse.json(
        { success: false, error: "Payment gateway is not enabled by your library." },
        { status: 400 }
      );
    }

    // Recompute exact payable amount server-side — never trust client totals
    let baseFeePaise = 0;
    let planIdUsed: string | undefined;

    if (kind === "DUES") {
      const m = student.activeMembership;
      const due = m?.balanceDuePaise ?? rupeesToPaise(m?.balanceDue || 0);
      if (due <= 0) {
        return NextResponse.json(
          { success: false, error: "No pending balance due on your pass." },
          { status: 400 }
        );
      }
      if (
        settings.paymentGateway.allowPartPayment &&
        typeof body?.partialAmountPaise === "number" &&
        body.partialAmountPaise >= 100 &&
        body.partialAmountPaise < due
      ) {
        baseFeePaise = Math.round(body.partialAmountPaise);
      } else {
        baseFeePaise = due;
      }
    } else {
      const targetPlanId = body?.planId?.trim() || student.activeMembership?.planId;
      const plan = (db.plans || []).find(
        (p) =>
          p.id === targetPlanId &&
          (!p.tenantId || p.tenantId === tenantId) &&
          p.isActive !== false
      );
      if (!plan) {
        return NextResponse.json(
          { success: false, error: "Selected plan not found." },
          { status: 404 }
        );
      }
      planIdUsed = plan.id;
      baseFeePaise = plan.basePricePaise ?? rupeesToPaise(plan.basePrice);
    }

    let discountPaise = 0;
    let appliedCouponCode: string | undefined;
    const rawCoupon = body?.couponCode?.trim().toUpperCase();

    if (rawCoupon) {
      if (!effectiveFeatures.coupons) {
        return NextResponse.json(
          { success: false, error: "Coupons are disabled for your library." },
          { status: 403 }
        );
      }
      const ext = getTenantExtensionMeta(db, tenantId);
      const coupon = (ext.coupons || []).find(
        (c) => c.code.toUpperCase() === rawCoupon && c.tenantId === tenantId
      );
      const evalRes = evaluateCouponDiscountPaise({
        coupon,
        feePaise: baseFeePaise,
        todayIso: getTodayIstDateString(),
      });
      if (!evalRes.valid) {
        return NextResponse.json(
          { success: false, error: evalRes.error || "Invalid coupon code." },
          { status: 400 }
        );
      }
      discountPaise = evalRes.discountPaise;
      appliedCouponCode = coupon!.code;
    }

    const amountPaise = Math.max(0, baseFeePaise - discountPaise);
    if (amountPaise <= 0) {
      return NextResponse.json(
        { success: false, error: "Payable amount must be greater than ₹0." },
        { status: 400 }
      );
    }

    // High-value payment OTP step-up verification
    const stepUpThreshold = settings.paymentGateway.highValueStepUpPaise ?? 250_000;
    if (
      amountPaise > stepUpThreshold &&
      (!auth.dbSession?.lastOtpAt || requiresFreshOtpStepUp(auth.dbSession, 600))
    ) {
      return NextResponse.json(
        {
          success: false,
          code: "STEP_UP_OTP_REQUIRED",
          error: "For security, payments above limit require a fresh OTP sign-in within 10 minutes.",
        },
        { status: 403 }
      );
    }

    const headerKey = request.headers.get("x-idempotency-key")?.trim();
    const idempotencyKey =
      headerKey ||
      `${student.id}:${kind}:${planIdUsed || "DUES"}:${appliedCouponCode || "NONE"}:${mode}:${amountPaise}:${new Date().toISOString().slice(0, 16)}`;

    const existingOrder = (db.paymentOrders || []).find(
      (o) =>
        o.tenantId === tenantId &&
        o.studentId === student.id &&
        o.idempotencyKey === idempotencyKey &&
        (o.status === "CREATED" || o.status === "PENDING")
    );

    if (existingOrder) {
      let upiQrSvg: string | undefined;
      if (existingOrder.gatewayProvider === "UPI_DIRECT" && settings.paymentGateway.upiId) {
        const qr = await generateUpiQrSvg({
          upiId: settings.paymentGateway.upiId,
          payeeName: settings.branding.displayName || "StudySpace Library",
          amountRupees: paiseToRupees(existingOrder.amountPaise),
          transactionNote: `${student.studentCode} ${kind}`,
          receiptRef: existingOrder.id,
        });
        upiQrSvg = qr.svg;
      }
      return NextResponse.json({
        success: true,
        idempotentReplay: true,
        order: existingOrder,
        ...(upiQrSvg ? { upiQrSvg } : {}),
      });
    }

    const nowIso = new Date().toISOString();
    const orderId = `pord-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
    let gatewayProvider: PaymentOrder["gatewayProvider"] =
      mode === "UPI_DIRECT" ? "UPI_DIRECT" : settings.paymentGateway.provider;
    let gatewayOrderId = `upi_${crypto.randomBytes(6).toString("hex")}`;
    let upiQrSvg: string | undefined;

    if (mode === "UPI_DIRECT") {
      const qr = await generateUpiQrSvg({
        upiId: settings.paymentGateway.upiId!,
        payeeName: settings.branding.displayName || "StudySpace Library",
        amountRupees: paiseToRupees(amountPaise),
        transactionNote: `${student.studentCode} ${kind}`,
        receiptRef: orderId,
      });
      upiQrSvg = qr.svg;
    } else {
      const gwOrder = createGatewayOrder({
        tenantId,
        studentId: student.id,
        amountPaise,
        receipt: orderId,
      });
      gatewayOrderId = gwOrder.orderId;
      gatewayProvider = settings.paymentGateway.provider || gwOrder.provider;
    }

    const order: PaymentOrder = {
      id: orderId,
      tenantId,
      studentId: student.id,
      membershipId: student.activeMembership?.id,
      kind,
      planId: planIdUsed,
      shiftId: student.activeMembership?.shiftId,
      couponCode: appliedCouponCode,
      discountPaise,
      baseFeePaise,
      amountPaise,
      gatewayProvider,
      gatewayOrderId,
      idempotencyKey,
      status: mode === "UPI_DIRECT" ? "PENDING" : "CREATED",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.paymentOrders = [order, ...(db.paymentOrders || [])].slice(0, 500);
    await saveDatabase(db);

    return NextResponse.json(
      {
        success: true,
        order,
        ...(upiQrSvg ? { upiQrSvg } : {}),
      },
      { status: 201 }
    );
  });
}
