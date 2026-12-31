import crypto from "crypto";
import { appendAuditLog } from "@/lib/db";
import { getCashfreeConfig } from "@/lib/domain/cashfree";
import { getTodayIstDateString } from "@/lib/domain/formatters";
import {
  getTenantSubscriptionState,
  setTenantSubscriptionState,
} from "@/lib/domain/tenant-meta";
import {
  EXTRA_SEAT_MAX_COUNT,
  EXTRA_SEAT_MIN_COUNT,
  EXTRA_SEAT_MONTHLY_PRICE_PAISE,
  EXTRA_SEAT_STEP_SIZE,
  SAAS_ADDONS,
  SAAS_PLANS,
  buildDefaultInvoicesForTenant,
  computeSubscriptionPricing,
  computeTrialStatus,
  getBillingCycleMonths,
  getEffectiveMaxSeats,
  getSaasPlanByTier,
  normalizeBillingCycle,
  normalizeRenewalDateIso,
  type BillingCycle,
  type SaasAddonId,
  type TenantBillingInvoice,
  type TenantSubscriptionPaymentOrder,
  type TenantSubscriptionState,
  type TenantSubscriptionTier,
} from "@/lib/domain/subscription-plans";
import type { StudySpaceDatabase, Tenant, UserRole } from "@/types";

export const VALID_SUBSCRIPTION_TIERS = new Set<TenantSubscriptionTier>([
  "BASIC",
  "PRO",
  "ENTERPRISE",
]);
export const VALID_SUBSCRIPTION_ADDON_IDS = new Set<SaasAddonId>(
  SAAS_ADDONS.map((a) => a.id)
);

/**
 * Resolves a tenant's persisted subscription state with safe defaults for cycle, GST profile,
 * baseline invoices, and pending Cashfree payment orders.
 */
export function resolveTenantSubscriptionState(
  db: StudySpaceDatabase,
  tenant: Tenant,
  todayIso: string
): TenantSubscriptionState {
  const existing = getTenantSubscriptionState(db, tenant.id);
  const billingCycle: BillingCycle = normalizeBillingCycle(
    existing?.billingCycle,
    "MONTHLY"
  );
  const addons: SaasAddonId[] = Array.isArray(existing?.addons)
    ? existing.addons.filter((id: SaasAddonId): id is SaasAddonId =>
        VALID_SUBSCRIPTION_ADDON_IDS.has(id)
      )
    : [];
  const requiresInitialPayment = Boolean(existing?.requiresInitialPayment);
  const invoices =
    Array.isArray(existing?.invoices) && existing.invoices.length > 0
      ? existing.invoices
      : requiresInitialPayment
      ? []
      : buildDefaultInvoicesForTenant({
          tenantCode: tenant.code || tenant.receiptPrefix,
          tier: tenant.subscriptionPlan || "PRO",
          billingCycle,
          addonIds: addons,
          referenceDateIso: todayIso,
        });
  const pendingOrders = Array.isArray(existing?.pendingOrders)
    ? existing.pendingOrders
    : [];
  const rawExtraSeats = existing?.extraSeats;
  const extraSeats =
    typeof rawExtraSeats === "number" &&
    Number.isInteger(rawExtraSeats) &&
    rawExtraSeats >= EXTRA_SEAT_MIN_COUNT
      ? Math.min(EXTRA_SEAT_MAX_COUNT, rawExtraSeats)
      : 0;

  return {
    billingCycle,
    addons,
    extraSeats,
    autoRenew: existing?.autoRenew ?? true,
    requiresInitialPayment,
    cancelAtPeriodEnd: Boolean(existing?.cancelAtPeriodEnd),
    canceledAt: existing?.canceledAt,
    renewalDateIso:
      existing?.renewalDateIso ||
      tenant.trialEndsAt?.slice(0, 10) ||
      normalizeRenewalDateIso(todayIso, billingCycle),
    billingProfile: {
      legalName: existing?.billingProfile?.legalName || tenant.name,
      gstin: existing?.billingProfile?.gstin || "",
      billingState: existing?.billingProfile?.billingState || "",
      billingEmail: existing?.billingProfile?.billingEmail || tenant.email || "",
    },
    invoices,
    pendingOrders,
    franchiseRequestedAt: existing?.franchiseRequestedAt,
    franchiseNote: existing?.franchiseNote,
    updatedAt: existing?.updatedAt,
  };
}

/**
 * Persists a tenant's subscription state object under `db.tenantMeta[tenantId].subscriptionState`.
 */
export function saveTenantSubscriptionState(
  db: StudySpaceDatabase,
  tenantId: string,
  state: TenantSubscriptionState
): void {
  setTenantSubscriptionState(db, tenantId, () => state);
}

/**
 * Builds the sanitized API payload returned by GET/PATCH/POST `/api/subscription/*`.
 * Exposes gateway connection readiness without ever exposing API secrets.
 */
export function buildSubscriptionResponse(params: {
  db: StudySpaceDatabase;
  tenant: Tenant;
  canManage: boolean;
}) {
  const { db, tenant, canManage } = params;
  const todayIso = getTodayIstDateString();
  const tier: TenantSubscriptionTier = VALID_SUBSCRIPTION_TIERS.has(
    tenant.subscriptionPlan
  )
    ? tenant.subscriptionPlan
    : "PRO";
  const state = resolveTenantSubscriptionState(db, tenant, todayIso);
  const currentPlan = getSaasPlanByTier(tier);
  const extraSeats = state.extraSeats ?? 0;
  const pricing = computeSubscriptionPricing({
    tier,
    billingCycle: state.billingCycle,
    addonIds: state.addons,
    extraSeats,
  });
  const trial = computeTrialStatus(tenant.trialEndsAt, todayIso);
  const gatewayCfg = getCashfreeConfig();
  const maxSeats = getEffectiveMaxSeats(tier, extraSeats);

  const activeBranchesCount = (db.branches ?? []).filter(
    (b) => (!b.tenantId || b.tenantId === tenant.id) && b.isActive !== false
  ).length;
  const activeSeatsCount = (db.seats ?? []).filter(
    (s) => (!s.tenantId || s.tenantId === tenant.id) && s.isActive !== false
  ).length;
  const activeStudentsCount = (db.students ?? []).filter(
    (st) =>
      (!st.tenantId || st.tenantId === tenant.id) &&
      st.status !== "EXITED" &&
      st.status !== "INACTIVE"
  ).length;
  const staffCount = (db.users ?? []).filter(
    (u) => u.tenantId === tenant.id && u.status !== "INACTIVE"
  ).length;

  return {
    success: true,
    canManage,
    gateway: {
      provider: "CASHFREE" as const,
      configured: gatewayCfg.configured,
      mode: gatewayCfg.mode,
    },
    tenant: {
      id: tenant.id,
      name: tenant.name,
      code: tenant.code,
      status: tenant.status,
      subscriptionPlan: tier,
      trialEndsAt: tenant.trialEndsAt ?? null,
    },
    currentPlan,
    plans: SAAS_PLANS,
    addonsCatalog: SAAS_ADDONS,
    extraSeatPricing: {
      minSeats: EXTRA_SEAT_MIN_COUNT,
      stepSize: EXTRA_SEAT_STEP_SIZE,
      maxExtraSeats: EXTRA_SEAT_MAX_COUNT,
      monthlyPricePerSeatPaise: EXTRA_SEAT_MONTHLY_PRICE_PAISE,
    },
    subscription: state,
    pricing,
    trial,
    usage: {
      activeBranchesCount,
      maxBranches: currentPlan.maxBranches,
      activeSeatsCount,
      baseMaxSeats: currentPlan.maxSeats,
      extraSeats,
      maxSeats,
      activeStudentsCount,
      staffCount,
    },
  };
}

/**
 * Finds a tenant and matching Cashfree subscription order across all tenants by `orderId`.
 */
export function findTenantSubscriptionOrderById(
  db: StudySpaceDatabase,
  orderId: string
): {
  tenantIndex: number;
  tenant: Tenant;
  state: TenantSubscriptionState;
  order: TenantSubscriptionPaymentOrder;
} | null {
  const tenants = db.tenants ?? [];
  const todayIso = getTodayIstDateString();
  for (let i = 0; i < tenants.length; i++) {
    const tenant = tenants[i];
    const state = resolveTenantSubscriptionState(db, tenant, todayIso);
    const matched = (state.pendingOrders ?? []).find(
      (o) => o.orderId === orderId || (o.cfOrderId && o.cfOrderId === orderId)
    );
    if (matched) {
      return { tenantIndex: i, tenant, state, order: matched };
    }
  }
  return null;
}

/**
 * Idempotently settles a verified Cashfree subscription order, activates the target plan/addons,
 * records a PAID invoice, and appends an immutable audit log entry.
 */
export function settleSubscriptionOrderInDb(params: {
  db: StudySpaceDatabase;
  tenantIndex: number;
  orderId: string;
  paidAmountPaise?: number | null;
  paymentRef: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  sourceLabel: string;
}):
  | { ok: true; alreadySettled: boolean; message: string; tenant: Tenant }
  | { ok: false; statusCode: number; error: string } {
  const { db, tenantIndex, orderId, paidAmountPaise, paymentRef } = params;
  const tenants = db.tenants ?? [];
  const tenant = tenants[tenantIndex];
  if (!tenant) {
    return { ok: false, statusCode: 404, error: "Tenant workspace not found." };
  }

  const todayIso = getTodayIstDateString();
  const nowIso = new Date().toISOString();
  const prevState = resolveTenantSubscriptionState(db, tenant, todayIso);
  const orders = prevState.pendingOrders ?? [];
  const orderIdx = orders.findIndex(
    (o) => o.orderId === orderId || (o.cfOrderId && o.cfOrderId === orderId)
  );
  if (orderIdx === -1) {
    return { ok: false, statusCode: 404, error: "Subscription payment order not found." };
  }

  const order = orders[orderIdx];
  if (order.status === "PAID") {
    return {
      ok: true,
      alreadySettled: true,
      message: "Payment already verified and plan active.",
      tenant,
    };
  }

  if (
    typeof paidAmountPaise === "number" &&
    paidAmountPaise !== order.totalPaise
  ) {
    return {
      ok: false,
      statusCode: 400,
      error: "Paid amount mismatch against signed subscription order.",
    };
  }

  const prevTier = tenant.subscriptionPlan;
  const targetPlan = getSaasPlanByTier(order.targetTier);
  const nextAddons = Array.from(new Set(order.targetAddons));
  const seqNum = (prevState.invoices?.length || 0) + 1;
  const code = (tenant.code || tenant.receiptPrefix || "SS").toUpperCase();

  const paidInvoice: TenantBillingInvoice = {
    id: `inv-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
    invoiceNo: `SS-${code}-${String(seqNum).padStart(3, "0")}`,
    issuedDate: todayIso,
    periodLabel: order.periodLabel,
    planName: targetPlan.name,
    billingCycle: order.targetCycle,
    subtotalPaise: order.subtotalPaise,
    gstPaise: order.gstPaise,
    totalPaise: order.totalPaise,
    status: "PAID",
    paidAt: todayIso,
    paymentRef,
  };

  const nextOrders = orders.map((o, idx) =>
    idx === orderIdx
      ? {
          ...o,
          status: "PAID" as const,
          paidAt: nowIso,
          paymentRef,
        }
      : o
  );

  const updatedTenant: Tenant = {
    ...tenant,
    subscriptionPlan: order.targetTier,
    ...(order.intent === "CHANGE_PLAN" || order.intent === "RENEW_PLAN"
      ? { trialEndsAt: undefined }
      : {}),
  };

  const nextRenewal =
    order.intent === "ENABLE_ADDON" || order.intent === "SET_EXTRA_SEATS"
      ? prevState.renewalDateIso
      : normalizeRenewalDateIso(todayIso, order.targetCycle);

  const nextExtraSeats =
    typeof order.targetExtraSeats === "number"
      ? order.targetExtraSeats
      : prevState.extraSeats ?? 0;

  const nextState: TenantSubscriptionState = {
    ...prevState,
    billingCycle: order.targetCycle,
    addons: nextAddons,
    extraSeats: nextExtraSeats,
    autoRenew: order.intent === "CHANGE_PLAN" ? true : prevState.autoRenew,
    requiresInitialPayment: false,
    cancelAtPeriodEnd: false,
    canceledAt: undefined,
    renewalDateIso: nextRenewal,
    invoices: [paidInvoice, ...(prevState.invoices ?? [])],
    pendingOrders: nextOrders.slice(0, 20),
    updatedAt: nowIso,
  };

  tenants[tenantIndex] = updatedTenant;
  db.tenants = tenants;
  saveTenantSubscriptionState(db, tenant.id, nextState);

  appendAuditLog(db, {
    tenantId: tenant.id,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: "SETTINGS_UPDATE",
    entityType: "TENANT",
    entityId: tenant.id,
    details: `Settled Cashfree subscription order ${order.orderId} (${order.periodLabel}) via ${params.sourceLabel} [${paymentRef}]`,
    beforeState: {
      subscriptionPlan: prevTier,
      billingCycle: prevState.billingCycle,
      addons: prevState.addons,
      extraSeats: prevState.extraSeats ?? 0,
      orderStatus: order.status,
    },
    afterState: {
      subscriptionPlan: updatedTenant.subscriptionPlan,
      billingCycle: nextState.billingCycle,
      addons: nextState.addons,
      extraSeats: nextState.extraSeats ?? 0,
      orderStatus: "PAID",
      paymentRef,
    },
  });

  const message =
    order.intent === "ENABLE_ADDON" || order.intent === "SET_EXTRA_SEATS"
      ? `${order.periodLabel} activated via Cashfree.`
      : `Activated ${order.periodLabel} via Cashfree.`;

  return {
    ok: true,
    alreadySettled: false,
    message,
    tenant: updatedTenant,
  };
}
