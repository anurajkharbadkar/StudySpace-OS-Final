import type { Tenant } from "@/types";
import { diffCalendarDays, extractIsoDatePart } from "./formatters";
import {
  NEW_WORKSPACE_STARTER_MODULES,
  WORKSPACE_MODULE_CATALOG,
  type TenantModulesConfig,
  type ToggleableModuleKey,
} from "./workspace-modules";

export type TenantSubscriptionTier = Tenant["subscriptionPlan"];
export type BillingCycle = "MONTHLY" | "ANNUAL";

export interface SaasPlanDefinition {
  tier: TenantSubscriptionTier;
  code: "STARTER_499" | "GROWTH_999" | "SCALE_1999";
  name: string;
  tagline: string;
  monthlyPricePaise: number;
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

export const SAAS_PLANS: readonly SaasPlanDefinition[] = [
  {
    tier: "BASIC",
    code: "STARTER_499",
    name: "Starter",
    tagline: "Single reading room digitizing paper registers cleanly.",
    monthlyPricePaise: 49900,
    annualMonthlyPricePaise: 39900,
    maxBranches: 1,
    maxSeats: 100,
    highlights: [
      "1 branch, up to 100 seats",
      "Visual floor and shift overlap lock",
      "Walk-in admission and pro-rata renewal dues",
      "UPI, Card, and Cash receipt tracking",
      "Student contact masking for receptionists",
    ],
  },
  {
    tier: "PRO",
    code: "GROWTH_999",
    name: "Growth",
    tagline: "Growing library adding shifts, waitlist, and gate QR check-in.",
    monthlyPricePaise: 99900,
    annualMonthlyPricePaise: 79900,
    maxBranches: 1,
    maxSeats: 300,
    popular: true,
    highlights: [
      "1 branch, up to 300 seats",
      "Lockers, waitlist matching, and 90s QR gate pass",
      "Blind daily cash closing and Owner PIN protection",
      "Public branch showcase and online self-admission",
      "Full attendance history ledger and CSV exports",
    ],
  },
  {
    tier: "ENTERPRISE",
    code: "SCALE_1999",
    name: "Scale",
    tagline: "Established operators and multi-branch study chains.",
    monthlyPricePaise: 199900,
    annualMonthlyPricePaise: 159900,
    maxBranches: 5,
    maxSeats: 1000,
    highlights: [
      "Up to 5 branches and 1,000 total seats",
      "Cross-branch owner console and reconciliation",
      "CA-ready GST invoices and deposit registers",
      "Student PWA onboarding with device cap controls",
      "Immutable PII unmask logs and full audit exports",
    ],
  },
];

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
 * Validates whether a tenant's active branches and seats fit cleanly inside a target tier.
 */
export function validatePlanDowngradeQuota(params: {
  targetTier: TenantSubscriptionTier;
  activeBranchesCount: number;
  activeSeatsCount: number;
}): { allowed: boolean; reason?: string } {
  const plan = getSaasPlanByTier(params.targetTier);
  if (params.activeBranchesCount > plan.maxBranches) {
    return {
      allowed: false,
      reason: `${plan.name} supports up to ${plan.maxBranches} branch${
        plan.maxBranches === 1 ? "" : "es"
      }, while you currently have ${params.activeBranchesCount} active branches.`,
    };
  }
  if (params.activeSeatsCount > plan.maxSeats) {
    return {
      allowed: false,
      reason: `${plan.name} supports up to ${plan.maxSeats} active seats, while your library currently has ${params.activeSeatsCount} seats.`,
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
 * Checks whether projected active seats across all tenant branches fit within their SaaS plan limit.
 */
export function checkSeatQuotaLimit(params: {
  tier?: string | null;
  projectedActiveSeatsCount: number;
}): { allowed: boolean; maxSeats: number; reason?: string } {
  const plan = getSaasPlanByTier(params.tier);
  if (params.projectedActiveSeatsCount > plan.maxSeats) {
    return {
      allowed: false,
      maxSeats: plan.maxSeats,
      reason: `${plan.name} plan supports up to ${plan.maxSeats} active seats (requested ${params.projectedActiveSeatsCount}). Upgrade your plan on Subscription & Plans for higher capacity.`,
    };
  }
  return { allowed: true, maxSeats: plan.maxSeats };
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
}): {
  planMonthlyEquivalentPaise: number;
  planCycleBasePaise: number;
  monthlyAddonsPaise: number;
  recurringMonthlyEquivalentPaise: number;
  cycleSubtotalPaise: number;
  gstPaise: number;
  cycleTotalWithGstPaise: number;
  annualSavingsPaise: number;
} {
  const plan = getSaasPlanByTier(params.tier);
  const planMonthlyEquivalentPaise =
    params.billingCycle === "ANNUAL"
      ? plan.annualMonthlyPricePaise
      : plan.monthlyPricePaise;
  const multiplier = params.billingCycle === "ANNUAL" ? 12 : 1;
  const planCycleBasePaise = planMonthlyEquivalentPaise * multiplier;

  const monthlyAddonsPaise = params.addonIds.reduce((acc, id) => {
    const addon = SAAS_ADDONS.find((a) => a.id === id);
    if (!addon || addon.billingKind !== "MONTHLY") return acc;
    return acc + addon.pricePaise;
  }, 0);

  const recurringMonthlyEquivalentPaise =
    planMonthlyEquivalentPaise + monthlyAddonsPaise;
  const cycleInclusiveTotalPaise = planCycleBasePaise + monthlyAddonsPaise * multiplier;
  const {
    subtotalPaise: cycleSubtotalPaise,
    gstPaise,
    totalPaise: cycleTotalWithGstPaise,
  } = splitGstInclusiveAmountPaise(cycleInclusiveTotalPaise);
  const annualSavingsPaise =
    (plan.monthlyPricePaise - plan.annualMonthlyPricePaise) * 12;

  return {
    planMonthlyEquivalentPaise,
    planCycleBasePaise,
    monthlyAddonsPaise,
    recurringMonthlyEquivalentPaise,
    cycleSubtotalPaise,
    gstPaise,
    cycleTotalWithGstPaise,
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
        params.billingCycle === "ANNUAL" ? "Annual cycle" : "Current billing cycle",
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
    dt.setUTCMonth(dt.getUTCMonth() + 1);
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
}): {
  periodLabel: string;
  subtotalPaise: number;
  gstPaise: number;
  totalPaise: number;
} {
  const targetPlan = getSaasPlanByTier(params.targetTier);
  if (params.intent === "ENABLE_ADDON" && params.addonId) {
    const addon = SAAS_ADDONS.find((a) => a.id === params.addonId);
    if (!addon) {
      throw new Error("Unknown SaaS add-on selected for checkout.");
    }
    const multiplier =
      addon.billingKind === "MONTHLY" && params.targetCycle === "ANNUAL" ? 12 : 1;
    const inclusiveTotalPaise = addon.pricePaise * multiplier;
    const split = splitGstInclusiveAmountPaise(inclusiveTotalPaise);
    return {
      periodLabel:
        addon.billingKind === "ONE_TIME"
          ? `${addon.name} (One-time)`
          : `${addon.name} (${params.targetCycle === "ANNUAL" ? "Annual" : "Monthly"})`,
      subtotalPaise: split.subtotalPaise,
      gstPaise: split.gstPaise,
      totalPaise: split.totalPaise,
    };
  }

  const pricing = computeSubscriptionPricing({
    tier: params.targetTier,
    billingCycle: params.targetCycle,
    addonIds: params.targetAddons,
  });
  return {
    periodLabel: `${targetPlan.name} (${params.targetCycle === "ANNUAL" ? "Annual" : "Monthly"})`,
    subtotalPaise: pricing.cycleSubtotalPaise,
    gstPaise: pricing.gstPaise,
    totalPaise: pricing.cycleTotalWithGstPaise,
  };
}
