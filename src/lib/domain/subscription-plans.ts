import type { Tenant } from "@/types";
import { diffCalendarDays, extractIsoDatePart } from "./formatters";
import {
  NEW_WORKSPACE_STARTER_MODULES,
  WORKSPACE_MODULE_CATALOG,
  type TenantModulesConfig,
  type ToggleableModuleKey,
} from "./workspace-modules";

export type TenantSubscriptionTier = Tenant["subscriptionPlan"];
export type BillingCycle = "MONTHLY" | "QUARTERLY" | "ANNUAL";

export interface SaasPlanDefinition {
  tier: TenantSubscriptionTier;
  code: "STARTER_499" | "GROWTH_999" | "SCALE_1999";
  name: string;
  tagline: string;
  monthlyPricePaise: number;
  quarterlyMonthlyPricePaise: number;
  annualMonthlyPricePaise: number;
  maxBranches: number;
  maxSeats: number;
  popular?: boolean;
  highlights: string[];
}

export type SaasAddonId =
  | "WHATSAPP_PACK"
  | "BIOMETRIC_SYNC"
  | "STUDENT_PORTAL"
  | "REGISTER_MIGRATION";

export interface SaasAddonDefinition {
  id: SaasAddonId;
  name: string;
  description: string;
  pricePaise: number;
  billingKind: "MONTHLY" | "ONE_TIME";
}

export interface TenantBillingProfile {
  legalName?: string;
  gstin?: string;
  billingState?: string;
  billingEmail?: string;
}

export interface TenantBillingInvoice {
  id: string;
  invoiceNo: string;
  issuedDate: string;
  periodLabel: string;
  planName: string;
  billingCycle: BillingCycle;
  subtotalPaise: number;
  gstPaise: number;
  totalPaise: number;
  status: "PAID" | "DUE";
  paidAt?: string;
  paymentRef?: string;
}

export type SubscriptionCheckoutIntent =
  | "CHANGE_PLAN"
  | "SET_BILLING_CYCLE"
  | "ENABLE_ADDON"
  | "SET_EXTRA_SEATS"
  | "RENEW_PLAN";

export interface TenantSubscriptionPaymentOrder {
  orderId: string;
  cfOrderId?: string;
  paymentSessionId?: string;
  provider: "CASHFREE";
  mode: "sandbox" | "production";
  intent: SubscriptionCheckoutIntent;
  targetTier: TenantSubscriptionTier;
  targetCycle: BillingCycle;
  targetAddons: SaasAddonId[];
  addonId?: SaasAddonId;
  targetExtraSeats?: number;
  addedExtraSeats?: number;
  periodLabel: string;
  subtotalPaise: number;
  gstPaise: number;
  totalPaise: number;
  status: "PENDING" | "PAID" | "FAILED" | "EXPIRED";
  createdAt: string;
  paidAt?: string;
  paymentRef?: string;
}

export interface TenantSubscriptionState {
  billingCycle: BillingCycle;
  addons: SaasAddonId[];
  extraSeats?: number;
  autoRenew: boolean;
  requiresInitialPayment?: boolean;
  cancelAtPeriodEnd?: boolean;
  canceledAt?: string;
  renewalDateIso?: string;
  billingProfile?: TenantBillingProfile;
  invoices?: TenantBillingInvoice[];
  pendingOrders?: TenantSubscriptionPaymentOrder[];
  franchiseRequestedAt?: string;
  franchiseNote?: string;
  updatedAt?: string;
}

export const EXTRA_SEAT_MIN_COUNT = 10;
export const EXTRA_SEAT_STEP_SIZE = 10;
export const EXTRA_SEAT_MAX_COUNT = 5000;
/** Extra capacity pricing: ₹10/seat/month (1000 paise, tax-inclusive). */
export const EXTRA_SEAT_MONTHLY_PRICE_PAISE = 1000;

export const SAAS_PLANS: readonly SaasPlanDefinition[] = [
  {
    tier: "BASIC",
    code: "STARTER_499",
    name: "Starter",
    tagline: "Single reading room moving off paper registers.",
    monthlyPricePaise: 49900,
    quarterlyMonthlyPricePaise: 44900,
    annualMonthlyPricePaise: 39900,
    maxBranches: 1,
    maxSeats: 70,
    highlights: [
      "1 branch, up to 70 seats (expandable at ₹10/seat)",
      "Visual floor map that stops shift double-bookings",
      "Walk-in enrollments and automatic renewal dues",
      "Cash, UPI, and Card receipts + Digital ID cards",
      "Hide student phone numbers from front-desk staff",
    ],
  },
  {
    tier: "PRO",
    code: "GROWTH_999",
    name: "Growth",
    tagline: "Growing library adding shifts, waitlist, and gate QR.",
    monthlyPricePaise: 99900,
    quarterlyMonthlyPricePaise: 89900,
    annualMonthlyPricePaise: 79900,
    maxBranches: 1,
    maxSeats: 120,
    popular: true,
    highlights: [
      "1 branch, up to 120 seats (expandable at ₹10/seat)",
      "Lockers, automatic waitlist, and live QR gate check-in",
      "Daily cash note count with Owner PIN lock",
      "Your own public library page for online enrollments",
      "Full attendance history and Excel/CSV exports",
    ],
  },
  {
    tier: "ENTERPRISE",
    code: "SCALE_1999",
    name: "Scale",
    tagline: "Established operators and multi-branch study chains.",
    monthlyPricePaise: 199900,
    quarterlyMonthlyPricePaise: 179900,
    annualMonthlyPricePaise: 159900,
    maxBranches: 5,
    maxSeats: 350,
    highlights: [
      "Up to 5 branches and 350 total seats (expandable)",
      "All-branch owner dashboard and cash reconciliation",
      "CA-ready GST invoices and security deposit records",
      "Student mobile app with 1-device-per-student lock",
      "Complete owner activity log and audit reports",
    ],
  },
];

const BILLING_CYCLE_MONTHS: Record<BillingCycle, number> = {
  MONTHLY: 1,
  QUARTERLY: 3,
  ANNUAL: 12,
};

const BILLING_CYCLE_LABELS: Record<BillingCycle, string> = {
  MONTHLY: "Monthly",
  QUARTERLY: "Quarterly",
  ANNUAL: "Annual",
};

const BILLING_CYCLE_SHORT_SUFFIX: Record<BillingCycle, string> = {
  MONTHLY: "/mo",
  QUARTERLY: "/qtr",
  ANNUAL: "/yr",
};

export function isValidBillingCycle(value: unknown): value is BillingCycle {
  return value === "MONTHLY" || value === "QUARTERLY" || value === "ANNUAL";
}

export function normalizeBillingCycle(
  value: unknown,
  fallback: BillingCycle = "MONTHLY"
): BillingCycle {
  return isValidBillingCycle(value) ? value : fallback;
}

export function getBillingCycleMonths(cycle: BillingCycle): number {
  return BILLING_CYCLE_MONTHS[cycle];
}

export function getBillingCycleLabel(cycle: BillingCycle): string {
  return BILLING_CYCLE_LABELS[cycle];
}

export function getBillingCycleShortSuffix(cycle: BillingCycle): string {
  return BILLING_CYCLE_SHORT_SUFFIX[cycle];
}

export function getPlanMonthlyEquivalentPaise(
  plan: SaasPlanDefinition,
  cycle: BillingCycle
): number {
  if (cycle === "ANNUAL") return plan.annualMonthlyPricePaise;
  if (cycle === "QUARTERLY") return plan.quarterlyMonthlyPricePaise;
  return plan.monthlyPricePaise;
}

export const SAAS_ADDONS: readonly SaasAddonDefinition[] = [
  {
    id: "WHATSAPP_PACK",
    name: "WhatsApp Automation Pack",
    description: "Automated dues reminders, expiry alerts, and PDF fee receipts.",
    pricePaise: 29900,
    billingKind: "MONTHLY",
  },
  {
    id: "BIOMETRIC_SYNC",
    name: "Biometric / eSSL Sync",
    description: "Link gate turnstiles or biometric devices to active passes.",
    pricePaise: 49900,
    billingKind: "MONTHLY",
  },
  {
    id: "STUDENT_PORTAL",
    name: "Public Student Portal",
    description: "Self-serve passbook, digital receipts, pause requests, and notices.",
    pricePaise: 39900,
    billingKind: "MONTHLY",
  },
  {
    id: "REGISTER_MIGRATION",
    name: "Assisted Register Migration",
    description: "White-glove import of existing spreadsheets and active seat rosters.",
    pricePaise: 199900,
    billingKind: "ONE_TIME",
  },
];

/**
 * Resolves a SaaS tier code ("BASIC" | "PRO" | "ENTERPRISE") to its plan definition.
 */
export function getSaasPlanByTier(tier?: string | null): SaasPlanDefinition {
  return (
    SAAS_PLANS.find((p) => p.tier === tier) ||
    SAAS_PLANS[1] // PRO / Growth default
  );
}

/**
 * Validates and normalizes extra seat count (0 to remove, or integer >= 10 up to 5,000).
 */
export function normalizeExtraSeatsCount(
  raw: unknown
): { ok: true; value: number } | { ok: false; error: string } {
  if (typeof raw !== "number" || !Number.isFinite(raw) || !Number.isInteger(raw)) {
    return { ok: false, error: "Extra seat count must be a whole number." };
  }
  if (raw < 0) {
    return { ok: false, error: "Extra seat count cannot be negative." };
  }
  if (raw > 0 && raw < EXTRA_SEAT_MIN_COUNT) {
    return {
      ok: false,
      error: `Extra seat packs start at a minimum of ${EXTRA_SEAT_MIN_COUNT} seats (or 0 to remove).`,
    };
  }
  if (raw > EXTRA_SEAT_MAX_COUNT) {
    return {
      ok: false,
      error: `Extra seats cannot exceed ${EXTRA_SEAT_MAX_COUNT}. Contact us for Franchise pricing.`,
    };
  }
  return { ok: true, value: raw };
}

/**
 * Returns total active seat allowance = plan base seats + valid purchased extra seats.
 */
export function getEffectiveMaxSeats(
  tier?: string | null,
  extraSeats?: number | null
): number {
  const plan = getSaasPlanByTier(tier);
  const normalizedExtra =
    typeof extraSeats === "number" &&
    Number.isFinite(extraSeats) &&
    Number.isInteger(extraSeats) &&
    extraSeats >= EXTRA_SEAT_MIN_COUNT
      ? Math.min(EXTRA_SEAT_MAX_COUNT, extraSeats)
      : 0;
  return plan.maxSeats + normalizedExtra;
}

/**
 * Computes monthly tax-inclusive price in paise for purchased extra seats (₹10/seat/mo).
 */
export function calculateExtraSeatsMonthlyPaise(extraSeats?: number | null): number {
  if (
    typeof extraSeats !== "number" ||
    !Number.isFinite(extraSeats) ||
    !Number.isInteger(extraSeats) ||
    extraSeats < EXTRA_SEAT_MIN_COUNT
  ) {
    return 0;
  }
  return Math.min(EXTRA_SEAT_MAX_COUNT, extraSeats) * EXTRA_SEAT_MONTHLY_PRICE_PAISE;
}

/**
 * Validates whether a tenant's active branches and seats fit cleanly inside a target tier.
 */
export function validatePlanDowngradeQuota(params: {
  targetTier: TenantSubscriptionTier;
  activeBranchesCount: number;
  activeSeatsCount: number;
  extraSeats?: number;
}): { allowed: boolean; reason?: string } {
  const plan = getSaasPlanByTier(params.targetTier);
  const effectiveMaxSeats = getEffectiveMaxSeats(params.targetTier, params.extraSeats);
  if (params.activeBranchesCount > plan.maxBranches) {
    return {
      allowed: false,
      reason: `${plan.name} supports up to ${plan.maxBranches} branch${
        plan.maxBranches === 1 ? "" : "es"
      }, while you currently have ${params.activeBranchesCount} active branches.`,
    };
  }
  if (params.activeSeatsCount > effectiveMaxSeats) {
    return {
      allowed: false,
      reason: `${plan.name} supports up to ${effectiveMaxSeats} active seats, while your library currently has ${params.activeSeatsCount} seats. Add extra seats or keep a higher tier.`,
    };
  }
  return { allowed: true };
}

const TIER_RANK: Record<TenantSubscriptionTier, number> = {
  BASIC: 0,
  PRO: 1,
  ENTERPRISE: 2,
};

export function getSubscriptionTierRank(tier?: string | null): number {
  if (tier === "BASIC" || tier === "PRO" || tier === "ENTERPRISE") {
    return TIER_RANK[tier];
  }
  return TIER_RANK.PRO;
}

/**
 * Checks whether a tenant is allowed to create another branch under their SaaS plan quota.
 */
export function checkBranchCreationQuota(params: {
  tier?: string | null;
  activeBranchesCount: number;
}): { allowed: boolean; maxBranches: number; reason?: string } {
  const plan = getSaasPlanByTier(params.tier);
  if (params.activeBranchesCount >= plan.maxBranches) {
    return {
      allowed: false,
      maxBranches: plan.maxBranches,
      reason: `${plan.name} plan allows up to ${plan.maxBranches} branch${
        plan.maxBranches === 1 ? "" : "es"
      }. Upgrade to Scale on Subscription & Plans to add more branches.`,
    };
  }
  return { allowed: true, maxBranches: plan.maxBranches };
}

/**
 * Checks whether projected active seats across all tenant branches fit within their SaaS plan + extra seats limit.
 */
export function checkSeatQuotaLimit(params: {
  tier?: string | null;
  projectedActiveSeatsCount: number;
  extraSeats?: number | null;
}): { allowed: boolean; maxSeats: number; reason?: string } {
  const plan = getSaasPlanByTier(params.tier);
  const maxSeats = getEffectiveMaxSeats(params.tier, params.extraSeats);
  const extraCount = Math.max(0, maxSeats - plan.maxSeats);
  if (params.projectedActiveSeatsCount > maxSeats) {
    return {
      allowed: false,
      maxSeats,
      reason: `${plan.name} plan allows up to ${maxSeats} active seats (${
        extraCount > 0 ? `${plan.maxSeats} base + ${extraCount} extra` : `${plan.maxSeats} included`
      }; requested ${params.projectedActiveSeatsCount}). Add extra seats (₹10/seat/mo, min 10) or upgrade on Subscription & Plans.`,
    };
  }
  return { allowed: true, maxSeats };
}

export interface ModulePlanRequirement {
  minTier: TenantSubscriptionTier;
  addonId?: SaasAddonId;
  badgeLabel: string | null;
}

const MODULE_PLAN_REQUIREMENTS: Record<ToggleableModuleKey, ModulePlanRequirement> = {
  shifts: { minTier: "BASIC", badgeLabel: null },
  leads: { minTier: "BASIC", badgeLabel: null },
  expenses: { minTier: "BASIC", badgeLabel: null },
  financeControls: { minTier: "BASIC", badgeLabel: null },
  helpdesk: { minTier: "BASIC", badgeLabel: null },
  notices: { minTier: "BASIC", badgeLabel: null },
  lockers: { minTier: "PRO", badgeLabel: "Growth plan" },
  waitlist: { minTier: "PRO", badgeLabel: "Growth plan" },
  attendance: { minTier: "PRO", badgeLabel: "Growth plan" },
  publicPage: { minTier: "PRO", badgeLabel: "Growth plan" },
  studentApp: {
    minTier: "ENTERPRISE",
    addonId: "STUDENT_PORTAL",
    badgeLabel: "Scale / Add-on",
  },
};

/**
 * Returns the minimum SaaS tier (and optional add-on unlock) required for a workspace module.
 */
export function getModulePlanRequirement(key: ToggleableModuleKey): ModulePlanRequirement {
  return MODULE_PLAN_REQUIREMENTS[key];
}

/**
 * Checks whether a toggleable module is unlocked under the tenant's opted SaaS tier and add-ons.
 */
export function isModuleIncludedInSubscription(params: {
  key: ToggleableModuleKey;
  tier?: string | null;
  addons?: readonly SaasAddonId[] | null;
}): {
  included: boolean;
  minTier: TenantSubscriptionTier;
  addonId?: SaasAddonId;
  badgeLabel: string | null;
  reason?: string;
} {
  const req = getModulePlanRequirement(params.key);
  const addonList = params.addons ?? [];
  if (req.addonId && addonList.includes(req.addonId)) {
    return {
      included: true,
      minTier: req.minTier,
      addonId: req.addonId,
      badgeLabel: req.badgeLabel,
    };
  }
  const currentRank = getSubscriptionTierRank(params.tier);
  const requiredRank = getSubscriptionTierRank(req.minTier);
  if (currentRank >= requiredRank) {
    return {
      included: true,
      minTier: req.minTier,
      addonId: req.addonId,
      badgeLabel: req.badgeLabel,
    };
  }
  const modLabel =
    WORKSPACE_MODULE_CATALOG.find((m) => m.key === params.key)?.label || params.key;
  const requiredPlanName = getSaasPlanByTier(req.minTier).name;
  const addonMeta = req.addonId
    ? SAAS_ADDONS.find((a) => a.id === req.addonId)
    : undefined;
  const reason = addonMeta
    ? `${modLabel} requires the ${requiredPlanName} plan or the ${addonMeta.name} add-on.`
    : `${modLabel} is included on the ${requiredPlanName} plan and above.`;

  return {
    included: false,
    minTier: req.minTier,
    addonId: req.addonId,
    badgeLabel: req.badgeLabel,
    reason,
  };
}

/**
 * Resolves initial starter module toggles tailored to the opted SaaS tier and shift pattern.
 */
export function getStarterModulesForTier(
  tier?: string | null,
  shiftPattern?: string | null
): TenantModulesConfig {
  const isIncluded = (key: ToggleableModuleKey) =>
    isModuleIncludedInSubscription({ key, tier, addons: [] }).included;

  return {
    ...NEW_WORKSPACE_STARTER_MODULES,
    shifts: shiftPattern
      ? shiftPattern !== "NO_SHIFTS"
      : NEW_WORKSPACE_STARTER_MODULES.shifts,
    publicPage: isIncluded("publicPage") ? NEW_WORKSPACE_STARTER_MODULES.publicPage : false,
    studentApp: isIncluded("studentApp") ? NEW_WORKSPACE_STARTER_MODULES.studentApp : false,
  };
}

/**
 * Parses a signup seat-count preset string (e.g. "51-150", "300+") into its upper/target bound.
 */
export function getSignupSeatPresetUpperBound(preset?: string | null): number | null {
  if (!preset) return null;
  if (preset === "1-50") return 50;
  if (preset === "51-150") return 150;
  if (preset === "151-300") return 300;
  if (preset === "300+") return 500;
  return null;
}

/**
 * Validates requested module toggle updates against a tenant's SaaS tier and active add-ons.
 * Disabling a module is always allowed; enabling an out-of-plan module is rejected.
 */
export function validateModuleUpdatesForSubscription(params: {
  updates?: Partial<Record<string, boolean>> | null;
  tier?: string | null;
  addons?: readonly SaasAddonId[] | null;
}): {
  allowed: boolean;
  error?: string;
  requiredTier?: TenantSubscriptionTier;
} {
  if (!params.updates || typeof params.updates !== "object") {
    return { allowed: true };
  }
  for (const def of WORKSPACE_MODULE_CATALOG) {
    if (params.updates[def.key] !== true) continue;
    const ent = isModuleIncludedInSubscription({
      key: def.key,
      tier: params.tier,
      addons: params.addons,
    });
    if (!ent.included) {
      return {
        allowed: false,
        error: ent.reason || `${def.label} requires a higher plan.`,
        requiredTier: ent.minTier,
      };
    }
  }
  return { allowed: true };
}

/**
 * Splits a tax-inclusive integer-paise amount into taxable subtotal and included 18% GST
 * so subtotalPaise + gstPaise === totalPaise without rounding drift.
 */
export function splitGstInclusiveAmountPaise(totalInclusivePaise: number): {
  subtotalPaise: number;
  gstPaise: number;
  totalPaise: number;
} {
  const totalPaise = Math.max(0, Math.round(totalInclusivePaise));
  const subtotalPaise = Math.round((totalPaise * 100) / 118);
  const gstPaise = totalPaise - subtotalPaise;
  return { subtotalPaise, gstPaise, totalPaise };
}

/**
 * Computes integer-paise recurring & invoice totals (prices are inclusive of 18% GST).
 */
export function computeSubscriptionPricing(params: {
  tier: TenantSubscriptionTier;
  billingCycle: BillingCycle;
  addonIds: SaasAddonId[];
  extraSeats?: number;
}): {
  planMonthlyEquivalentPaise: number;
  planCycleBasePaise: number;
  monthlyAddonsPaise: number;
  extraSeatsCount: number;
  extraSeatsMonthlyPaise: number;
  extraSeatsCycleBasePaise: number;
  recurringMonthlyEquivalentPaise: number;
  cycleSubtotalPaise: number;
  gstPaise: number;
  cycleTotalWithGstPaise: number;
  quarterlySavingsPaise: number;
  annualSavingsPaise: number;
} {
  const plan = getSaasPlanByTier(params.tier);
  const planMonthlyEquivalentPaise = getPlanMonthlyEquivalentPaise(
    plan,
    params.billingCycle
  );
  const multiplier = getBillingCycleMonths(params.billingCycle);
  const planCycleBasePaise = planMonthlyEquivalentPaise * multiplier;

  const monthlyAddonsPaise = params.addonIds.reduce((acc, id) => {
    const addon = SAAS_ADDONS.find((a) => a.id === id);
    if (!addon || addon.billingKind !== "MONTHLY") return acc;
    return acc + addon.pricePaise;
  }, 0);

  const extraSeatsCount =
    typeof params.extraSeats === "number" &&
    Number.isInteger(params.extraSeats) &&
    params.extraSeats >= EXTRA_SEAT_MIN_COUNT
      ? Math.min(EXTRA_SEAT_MAX_COUNT, params.extraSeats)
      : 0;
  const extraSeatsMonthlyPaise = calculateExtraSeatsMonthlyPaise(extraSeatsCount);
  const extraSeatsCycleBasePaise = extraSeatsMonthlyPaise * multiplier;

  const recurringMonthlyEquivalentPaise =
    planMonthlyEquivalentPaise + monthlyAddonsPaise + extraSeatsMonthlyPaise;
  const cycleInclusiveTotalPaise =
    planCycleBasePaise + monthlyAddonsPaise * multiplier + extraSeatsCycleBasePaise;
  const {
    subtotalPaise: cycleSubtotalPaise,
    gstPaise,
    totalPaise: cycleTotalWithGstPaise,
  } = splitGstInclusiveAmountPaise(cycleInclusiveTotalPaise);
  const quarterlySavingsPaise =
    (plan.monthlyPricePaise - plan.quarterlyMonthlyPricePaise) * 3;
  const annualSavingsPaise =
    (plan.monthlyPricePaise - plan.annualMonthlyPricePaise) * 12;

  return {
    planMonthlyEquivalentPaise,
    planCycleBasePaise,
    monthlyAddonsPaise,
    extraSeatsCount,
    extraSeatsMonthlyPaise,
    extraSeatsCycleBasePaise,
    recurringMonthlyEquivalentPaise,
    cycleSubtotalPaise,
    gstPaise,
    cycleTotalWithGstPaise,
    quarterlySavingsPaise,
    annualSavingsPaise,
  };
}

/**
 * Maps an onboarding plan interest code to its canonical subscription tier.
 */
export function mapPlanInterestToTier(planInterest?: string | null): TenantSubscriptionTier {
  if (planInterest === "STARTER_499") return "BASIC";
  if (planInterest === "SCALE_1999") return "ENTERPRISE";
  return "PRO";
}

/**
 * Summarizes trial expiry status cleanly against an explicit ISO reference date.
 */
export function computeTrialStatus(
  trialEndsAt: string | undefined,
  referenceDateIso: string
): {
  isTrial: boolean;
  daysLeft: number | null;
  expired: boolean;
  endDateIso: string | null;
} {
  const endIso = extractIsoDatePart(trialEndsAt);
  if (!endIso || !referenceDateIso) {
    return { isTrial: false, daysLeft: null, expired: false, endDateIso: endIso };
  }
  const delta = diffCalendarDays(endIso, referenceDateIso);
  return {
    isTrial: true,
    daysLeft: Math.max(0, delta),
    expired: delta < 0,
    endDateIso: endIso,
  };
}

/**
 * Builds baseline billing invoices when a tenant has not yet customized billing history.
 */
export function buildDefaultInvoicesForTenant(params: {
  tenantCode: string;
  tier: TenantSubscriptionTier;
  billingCycle: BillingCycle;
  addonIds: SaasAddonId[];
  referenceDateIso: string;
}): TenantBillingInvoice[] {
  const plan = getSaasPlanByTier(params.tier);
  const pricing = computeSubscriptionPricing({
    tier: params.tier,
    billingCycle: params.billingCycle,
    addonIds: params.addonIds,
  });
  const code = (params.tenantCode || "SS").toUpperCase();
  const dateIso = params.referenceDateIso || "2026-12-01";
  const currentMonthPrefix = dateIso.slice(0, 7);

  return [
    {
      id: `inv-${code.toLowerCase()}-001`,
      invoiceNo: `SS-${code}-001`,
      issuedDate: `${currentMonthPrefix}-01`,
      periodLabel:
        params.billingCycle === "ANNUAL"
          ? "Annual cycle"
          : params.billingCycle === "QUARTERLY"
          ? "Quarterly cycle"
          : "Current billing cycle",
      planName: plan.name,
      billingCycle: params.billingCycle,
      subtotalPaise: pricing.cycleSubtotalPaise,
      gstPaise: pricing.gstPaise,
      totalPaise: pricing.cycleTotalWithGstPaise,
      status: "PAID",
      paidAt: `${currentMonthPrefix}-01`,
      paymentRef: `UPI/SS/${code}001`,
    },
  ];
}

/**
 * Computes the next billing renewal ISO date string cleanly in UTC calendar days.
 */
export function normalizeRenewalDateIso(todayIso: string, cycle: BillingCycle): string {
  const [y, m, d] = todayIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  if (cycle === "ANNUAL") {
    dt.setUTCFullYear(dt.getUTCFullYear() + 1);
  } else {
    dt.setUTCMonth(dt.getUTCMonth() + getBillingCycleMonths(cycle));
  }
  return dt.toISOString().slice(0, 10);
}

/**
 * Computes server-authoritative tax-inclusive checkout charge (with extracted 18% GST split) for any subscription checkout intent.
 */
export function computeCheckoutOrderBreakdown(params: {
  intent: SubscriptionCheckoutIntent;
  targetTier: TenantSubscriptionTier;
  targetCycle: BillingCycle;
  targetAddons: SaasAddonId[];
  addonId?: SaasAddonId;
  targetExtraSeats?: number;
  currentExtraSeats?: number;
}): {
  periodLabel: string;
  subtotalPaise: number;
  gstPaise: number;
  totalPaise: number;
} {
  const targetPlan = getSaasPlanByTier(params.targetTier);
  const multiplier = getBillingCycleMonths(params.targetCycle);
  const cycleLabel = getBillingCycleLabel(params.targetCycle);

  if (params.intent === "SET_EXTRA_SEATS") {
    const addedSeats = Math.max(
      0,
      (params.targetExtraSeats ?? 0) - (params.currentExtraSeats ?? 0)
    );
    const inclusiveTotalPaise =
      addedSeats * EXTRA_SEAT_MONTHLY_PRICE_PAISE * multiplier;
    const split = splitGstInclusiveAmountPaise(inclusiveTotalPaise);
    return {
      periodLabel: `+${addedSeats} Extra Seats (${cycleLabel})`,
      subtotalPaise: split.subtotalPaise,
      gstPaise: split.gstPaise,
      totalPaise: split.totalPaise,
    };
  }

  if (params.intent === "ENABLE_ADDON" && params.addonId) {
    const addon = SAAS_ADDONS.find((a) => a.id === params.addonId);
    if (!addon) {
      throw new Error("Unknown SaaS add-on selected for checkout.");
    }
    const addonMult = addon.billingKind === "MONTHLY" ? multiplier : 1;
    const inclusiveTotalPaise = addon.pricePaise * addonMult;
    const split = splitGstInclusiveAmountPaise(inclusiveTotalPaise);
    return {
      periodLabel:
        addon.billingKind === "ONE_TIME"
          ? `${addon.name} (One-time)`
          : `${addon.name} (${cycleLabel})`,
      subtotalPaise: split.subtotalPaise,
      gstPaise: split.gstPaise,
      totalPaise: split.totalPaise,
    };
  }

  const pricing = computeSubscriptionPricing({
    tier: params.targetTier,
    billingCycle: params.targetCycle,
    addonIds: params.targetAddons,
    extraSeats: params.targetExtraSeats,
  });
  return {
    periodLabel: `${targetPlan.name} (${cycleLabel})`,
    subtotalPaise: pricing.cycleSubtotalPaise,
    gstPaise: pricing.gstPaise,
    totalPaise: pricing.cycleTotalWithGstPaise,
  };
}
