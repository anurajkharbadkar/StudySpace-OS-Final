import { NextResponse } from "next/server";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { logError, logWarn, resolveRequestId } from "@/lib/observability/logger";
import {
  getCashfreeConfig,
  parseCashfreeWebhookEvent,
  verifyCashfreeWebhookSignature,
} from "@/lib/domain/cashfree";
import {
  findTenantSubscriptionOrderById,
  saveTenantSubscriptionState,
  settleSubscriptionOrderInDb,
} from "@/lib/domain/subscription-billing";

const PAID_WEBHOOK_EVENTS = new Set([
  "PAYMENT_SUCCESS_WEBHOOK",
  "ORDER.PAID",
  "ORDER_PAID_WEBHOOK",
]);

const FAILED_WEBHOOK_EVENTS = new Set([
  "PAYMENT_FAILED_WEBHOOK",
  "PAYMENT_USER_DROPPED_WEBHOOK",
]);

export async function GET() {
  return NextResponse.json({ success: true, ok: true }, { status: 200 });
}

export async function HEAD() {
  return new Response(null, { status: 200 });
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  const rawBody = await request.text();
  const signature = request.headers.get("x-webhook-signature");
  const timestamp = request.headers.get("x-webhook-timestamp");
  const cfg = getCashfreeConfig();

  if (!cfg.webhookSecret) {
    return NextResponse.json(
      { success: false, error: "Cashfree webhook secret is not configured." },
      { status: 503 }
    );
  }

  const validSig = verifyCashfreeWebhookSignature({
    rawBody,
    signature,
    timestamp,
    secretKey: cfg.webhookSecret,
  });
  if (!validSig) {
    logWarn("subscription.webhook.invalid_signature", {
      requestId,
      route: "/api/subscription/webhook",
      hasSig: Boolean(signature),
      hasTs: Boolean(timestamp),
      bodyLen: rawBody.length,
    });
    return NextResponse.json(
      { success: false, error: "Invalid Cashfree webhook signature." },
      { status: 401 }
    );
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid webhook JSON body." },
      { status: 400 }
    );
  }

  const parsed = parseCashfreeWebhookEvent(rawJson);
  if (!parsed) {
    return NextResponse.json(
      { success: true, ignored: true, message: "No order_id in webhook event." },
      { status: 200 }
    );
  }

  return withRouteMutex(async () => {
    try {
      const db = await getDatabase();
      const matched = findTenantSubscriptionOrderById(db, parsed.orderId);
      if (!matched) {
        return NextResponse.json(
          {
            success: true,
            ignored: true,
            message: "Order not registered in StudySpace.",
          },
          { status: 200 }
        );
      }

      const isPaid =
        parsed.paymentStatus === "SUCCESS" ||
        PAID_WEBHOOK_EVENTS.has(parsed.eventType);

      if (isPaid) {
        const res = settleSubscriptionOrderInDb({
          db,
          tenantIndex: matched.tenantIndex,
          orderId: matched.order.orderId,
          paidAmountPaise: parsed.orderAmountPaise,
          paymentRef:
            parsed.cfPaymentId ? `CF-${parsed.cfPaymentId}` : matched.order.orderId,
          actorId: "cashfree-webhook",
          actorName: "Cashfree Webhook",
          actorRole: "PLATFORM_ADMIN",
          sourceLabel: "webhook",
        });
        if (!res.ok) {
          return NextResponse.json(
            { success: false, error: res.error },
            { status: res.statusCode }
          );
        }
        await saveDatabase(db);
        return NextResponse.json(
          {
            success: true,
            settled: !res.alreadySettled,
            alreadySettled: res.alreadySettled,
            orderId: matched.order.orderId,
          },
          { status: 200 }
        );
      }

      if (
        FAILED_WEBHOOK_EVENTS.has(parsed.eventType) ||
        parsed.paymentStatus === "FAILED" ||
        parsed.paymentStatus === "USER_DROPPED"
      ) {
        if (matched.order.status === "PENDING") {
          const nextOrders = (matched.state.pendingOrders ?? []).map((o) =>
            o.orderId === matched.order.orderId
              ? { ...o, status: "FAILED" as const }
              : o
          );
          saveTenantSubscriptionState(db, matched.tenant.id, {
            ...matched.state,
            pendingOrders: nextOrders,
            updatedAt: new Date().toISOString(),
          });
          await saveDatabase(db);
        }
        return NextResponse.json(
          { success: true, settled: false, status: "FAILED" },
          { status: 200 }
        );
      }

      return NextResponse.json(
        { success: true, ignored: true, eventType: parsed.eventType },
        { status: 200 }
      );
    } catch (err) {
      logError("subscription.webhook.failed", {
        requestId,
        route: "/api/subscription/webhook",
        error: err,
      });
      return NextResponse.json(
        { success: false, error: "Webhook processing failed." },
        { status: 500 }
      );
    }
  });
}
