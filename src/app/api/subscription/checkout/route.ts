import crypto from "crypto";
import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { authorizeRequest } from "@/lib/auth";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  createCashfreeOrder,
  getCashfreeConfig,
  resolveCashfreeAppOrigin,
} from "@/lib/domain/cashfree";
import {
  resolveTenantSubscriptionState,
  saveTenantSubscriptionState,
  VALID_SUBSCRIPTION_ADDON_IDS,
  VALID_SUBSCRIPTION_TIERS,
} from "@/lib/domain/subscription-billing";
import {
  computeCheckoutOrderBreakdown,
  normalizeBillingCycle,
  normalizeExtraSeatsCount,
  validatePlanDowngradeQuota,
  type BillingCycle,
  type SaasAddonId,
  type SubscriptionCheckoutIntent,
  type TenantSubscriptionPaymentOrder,
  type TenantSubscriptionTier,
} from "@/lib/domain/subscription-plans";
import { getTodayIstDateString } from "@/lib/domain/formatters";

interface CheckoutBody {
  intent?: SubscriptionCheckoutIntent;
  planTier?: TenantSubscriptionTier;
  billingCycle?: BillingCycle;
  addonId?: SaasAddonId;
  extraSeats?: number;
}

const VALID_INTENTS = new Set<SubscriptionCheckoutIntent>([
  "CHANGE_PLAN",
  "SET_BILLING_CYCLE",
  "ENABLE_ADDON",
  "SET_EXTRA_SEATS",
  "RENEW_PLAN",
]);

export async function POST(request: Request) {
  const auth = await authorizeRequest(request, "SETTINGS_MODIFY");
  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;

  let body: CheckoutBody | null = null;
  try {
    body = (await request.json()) as CheckoutBody;
  } catch {
    body = null;
  }

  if (!body || !body.intent || !VALID_INTENTS.has(body.intent)) {
    return NextResponse.json(
      { success: false, error: "Valid subscription checkout intent is required." },
      { status: 400 }
    );
  }

  const cfConfig = getCashfreeConfig();
  if (!cfConfig.configured) {
    return NextResponse.json(
      {
        success: false,
        code: "CASHFREE_NOT_CONFIGURED",
        error:
          "Cashfree API keys are not configured yet. Add CASHFREE_APP_ID and CASHFREE_SECRET_KEY to proceed.",
      },
      { status: 503 }
    );
  }

  return withRouteMutex(async () => {
    try {
      const db = await getDatabase();
      const tenant = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
      if (!tenant) {
        return NextResponse.json(
          { success: false, error: "Tenant workspace not found." },
          { status: 404 }
        );
      }

      const todayIso = getTodayIstDateString();
      const nowIso = new Date().toISOString();
      const currentState = resolveTenantSubscriptionState(db, tenant, todayIso);
      const currentTier: TenantSubscriptionTier = VALID_SUBSCRIPTION_TIERS.has(
        tenant.subscriptionPlan
      )
        ? tenant.subscriptionPlan
        : "PRO";

      const targetTier: TenantSubscriptionTier =
        body.intent === "CHANGE_PLAN" && body.planTier
          ? body.planTier
          : currentTier;
      if (!VALID_SUBSCRIPTION_TIERS.has(targetTier)) {
        return NextResponse.json(
          { success: false, error: "Invalid subscription plan tier." },
          { status: 400 }
        );
      }

      const targetCycle: BillingCycle = normalizeBillingCycle(
        body.billingCycle,
        currentState.billingCycle
      );

      const currentExtraSeats = currentState.extraSeats ?? 0;
      let targetExtraSeats = currentExtraSeats;
      let addedExtraSeats: number | undefined;

      if (body.intent === "SET_EXTRA_SEATS") {
        const seatNorm = normalizeExtraSeatsCount(body.extraSeats);
        if (!seatNorm.ok || seatNorm.value <= currentExtraSeats) {
          return NextResponse.json(
            {
              success: false,
              error: seatNorm.ok
                ? "Select a higher extra seat count (at least 10 seats) to purchase additional capacity."
                : seatNorm.error,
            },
            { status: 400 }
          );
        }
        targetExtraSeats = seatNorm.value;
        addedExtraSeats = targetExtraSeats - currentExtraSeats;
      }

      if (body.intent === "CHANGE_PLAN") {
        const activeBranchesCount = (db.branches ?? []).filter(
          (b) => (!b.tenantId || b.tenantId === tenant.id) && b.isActive !== false
        ).length;
        const activeSeatsCount = (db.seats ?? []).filter(
          (s) => (!s.tenantId || s.tenantId === tenant.id) && s.isActive !== false
        ).length;
        const quota = validatePlanDowngradeQuota({
          targetTier,
          activeBranchesCount,
          activeSeatsCount,
          extraSeats: targetExtraSeats,
        });
        if (!quota.allowed) {
          return NextResponse.json(
            { success: false, error: quota.reason },
            { status: 409 }
          );
        }
      }

      let targetAddons = [...currentState.addons];
      let addonId: SaasAddonId | undefined;
      if (body.intent === "ENABLE_ADDON") {
        if (!body.addonId || !VALID_SUBSCRIPTION_ADDON_IDS.has(body.addonId)) {
          return NextResponse.json(
            { success: false, error: "Valid add-on ID is required." },
            { status: 400 }
          );
        }
        addonId = body.addonId;
        if (!targetAddons.includes(addonId)) {
          targetAddons = [...targetAddons, addonId];
        }
      }

      const breakdown = computeCheckoutOrderBreakdown({
        intent: body.intent!,
        targetTier,
        targetCycle,
        targetAddons,
        addonId,
        targetExtraSeats,
        currentExtraSeats,
      });

      const orderId = `cfsub_${tenant.code.toLowerCase().replace(/[^a-z0-9]/g, "")}_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
      const origin = resolveCashfreeAppOrigin(request);
      const returnUrl = `${origin}/subscription?order_id={order_id}`;
      const notifyUrl = origin.startsWith("https://")
        ? `${origin}/api/subscription/webhook`
        : undefined;

      const cfOrder = await createCashfreeOrder({
        orderId,
        amountPaise: breakdown.totalPaise,
        customerId: `${tenant.id}_${sec.userId}`,
        customerName:
          currentState.billingProfile?.legalName || sec.userName || tenant.name,
        customerEmail:
          currentState.billingProfile?.billingEmail ||
          tenant.email ||
          "billing@studyspace.in",
        customerPhone: tenant.phone || "",
        returnUrl,
        notifyUrl,
        orderNote: `StudySpace — ${breakdown.periodLabel}`,
        orderTags: {
          tenantId: tenant.id,
          intent: body.intent!,
          targetTier,
          targetCycle,
        },
      });

      const newOrder: TenantSubscriptionPaymentOrder = {
        orderId: cfOrder.orderId,
        cfOrderId: cfOrder.cfOrderId,
        paymentSessionId: cfOrder.paymentSessionId,
        provider: "CASHFREE",
        mode: cfConfig.mode,
        intent: body.intent!,
        targetTier,
        targetCycle,
        targetAddons,
        ...(addonId ? { addonId } : {}),
        ...(typeof addedExtraSeats === "number"
          ? { targetExtraSeats, addedExtraSeats }
          : {}),
        periodLabel: breakdown.periodLabel,
        subtotalPaise: breakdown.subtotalPaise,
        gstPaise: breakdown.gstPaise,
        totalPaise: breakdown.totalPaise,
        status: "PENDING",
        createdAt: nowIso,
      };

      const nextOrders = [newOrder, ...(currentState.pendingOrders ?? [])].slice(0, 20);
      saveTenantSubscriptionState(db, tenant.id, {
        ...currentState,
        pendingOrders: nextOrders,
        updatedAt: nowIso,
      });

      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "SETTINGS_UPDATE",
        entityType: "TENANT",
        entityId: tenant.id,
        details: `Initiated Cashfree checkout order ${newOrder.orderId} for ${breakdown.periodLabel}`,
        afterState: {
          orderId: newOrder.orderId,
          totalPaise: newOrder.totalPaise,
          mode: cfConfig.mode,
        },
      });

      await saveDatabase(db);

      return NextResponse.json(
        {
          success: true,
          mode: cfConfig.mode,
          orderId: newOrder.orderId,
          cfOrderId: newOrder.cfOrderId,
          paymentSessionId: newOrder.paymentSessionId,
          totalPaise: newOrder.totalPaise,
          returnUrl,
        },
        { status: 201 }
      );
    } catch (err) {
      console.error("POST /api/subscription/checkout error:", err);
      return NextResponse.json(
        {
          success: false,
          error:
            err instanceof Error
              ? err.message
              : "Failed to initiate Cashfree checkout.",
        },
        { status: 500 }
      );
    }
  });
}
