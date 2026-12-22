import crypto from "crypto";
import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  getTenantSubscriptionState,
  setTenantSubscriptionState,
} from "@/lib/domain/tenant-meta";
import {
  SAAS_ADDONS,
  SAAS_PLANS,
  buildDefaultInvoicesForTenant,
  computeSubscriptionPricing,
  computeTrialStatus,
  getSaasPlanByTier,
  validatePlanDowngradeQuota,
  type BillingCycle,
  type SaasAddonId,
  type TenantBillingInvoice,
  type TenantSubscriptionState,
  type TenantSubscriptionTier,
} from "@/lib/domain/subscription-plans";
import { getTodayIstDateString } from "@/lib/domain/formatters";
import type { StudySpaceDatabase, Tenant } from "@/types";

const VALID_TIERS = new Set<TenantSubscriptionTier>(["BASIC", "PRO", "ENTERPRISE"]);
const VALID_ADDON_IDS = new Set<SaasAddonId>(SAAS_ADDONS.map((a) => a.id));
const VALID_GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const VALID_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeRenewalDateIso(todayIso: string, cycle: BillingCycle): string {
  const [y, m, d] = todayIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  if (cycle === "ANNUAL") {
    dt.setUTCFullYear(dt.getUTCFullYear() + 1);
  } else {
    dt.setUTCMonth(dt.getUTCMonth() + 1);
  }
  return dt.toISOString().slice(0, 10);
}

function resolveTenantSubscriptionState(
  db: StudySpaceDatabase,
  tenant: Tenant,
  todayIso: string
): TenantSubscriptionState {
  const existing = getTenantSubscriptionState(db, tenant.id);
  const billingCycle: BillingCycle =
    existing?.billingCycle === "ANNUAL" ? "ANNUAL" : "MONTHLY";
  const addons: SaasAddonId[] = Array.isArray(existing?.addons)
    ? existing.addons.filter((id): id is SaasAddonId => VALID_ADDON_IDS.has(id))
    : [];
  const invoices =
    Array.isArray(existing?.invoices) && existing.invoices.length > 0
      ? existing.invoices
      : buildDefaultInvoicesForTenant({
          tenantCode: tenant.code || tenant.receiptPrefix,
          tier: tenant.subscriptionPlan || "PRO",
          billingCycle,
          addonIds: addons,
          referenceDateIso: todayIso,
        });

  return {
    billingCycle,
    addons,
    autoRenew: existing?.autoRenew ?? true,
    cancelAtPeriodEnd: Boolean(existing?.cancelAtPeriodEnd),
    canceledAt: existing?.canceledAt,
    renewalDateIso:
      existing?.renewalDateIso ||
      tenant.trialEndsAt?.slice(0, 10) ||
      normalizeRenewalDateIso(todayIso, billingCycle),
    billingProfile: {
      legalName: existing?.billingProfile?.legalName || tenant.name,
      gstin: existing?.billingProfile?.gstin || "",
      billingEmail: existing?.billingProfile?.billingEmail || tenant.email || "",
    },
    invoices,
    franchiseRequestedAt: existing?.franchiseRequestedAt,
    franchiseNote: existing?.franchiseNote,
    updatedAt: existing?.updatedAt,
  };
}

function buildSubscriptionResponse(params: {
  db: StudySpaceDatabase;
  tenant: Tenant;
  canManage: boolean;
}) {
  const { db, tenant, canManage } = params;
  const todayIso = getTodayIstDateString();
  const tier: TenantSubscriptionTier = VALID_TIERS.has(tenant.subscriptionPlan)
    ? tenant.subscriptionPlan
    : "PRO";
  const state = resolveTenantSubscriptionState(db, tenant, todayIso);
  const currentPlan = getSaasPlanByTier(tier);
  const pricing = computeSubscriptionPricing({
    tier,
    billingCycle: state.billingCycle,
    addonIds: state.addons,
  });
  const trial = computeTrialStatus(tenant.trialEndsAt, todayIso);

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
    subscription: state,
    pricing,
    trial,
    usage: {
      activeBranchesCount,
      maxBranches: currentPlan.maxBranches,
      activeSeatsCount,
      maxSeats: currentPlan.maxSeats,
      activeStudentsCount,
      staffCount,
    },
  };
}

export async function GET(request: Request) {
  try {
    const auth = await authorizeRequest(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }

    const sec = auth.context;
    const db = await getDatabase();
    const tenant = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
    if (!tenant) {
      return NextResponse.json(
        { success: false, error: "Tenant workspace not found." },
        { status: 404 }
      );
    }

    const canManage = contextHasPermission(sec, "SETTINGS_MODIFY");
    return NextResponse.json(
      buildSubscriptionResponse({ db, tenant, canManage }),
      { status: 200 }
    );
  } catch (err) {
    console.error("GET /api/subscription error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to load subscription details." },
      { status: 500 }
    );
  }
}

type SubscriptionPatchBody =
  | {
      action: "CHANGE_PLAN";
      planTier: TenantSubscriptionTier;
      billingCycle?: BillingCycle;
    }
  | {
      action: "SET_BILLING_CYCLE";
      billingCycle: BillingCycle;
    }
  | {
      action: "TOGGLE_ADDON";
      addonId: SaasAddonId;
      enabled: boolean;
    }
  | {
      action: "SET_AUTO_RENEW";
      autoRenew: boolean;
    }
  | {
      action: "CANCEL_SUBSCRIPTION";
      reason?: string;
    }
  | {
      action: "RESUME_SUBSCRIPTION";
    }
  | {
      action: "UPDATE_BILLING_PROFILE";
      legalName?: string;
      gstin?: string;
      billingEmail?: string;
    }
  | {
      action: "REQUEST_FRANCHISE";
      note?: string;
    };

export async function PATCH(request: Request) {
  const auth = await authorizeRequest(request, "SETTINGS_MODIFY");
  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;

  let body: SubscriptionPatchBody | null = null;
  try {
    body = (await request.json()) as SubscriptionPatchBody;
  } catch {
    body = null;
  }

  if (!body || typeof body.action !== "string") {
    return NextResponse.json(
      { success: false, error: "A valid subscription action is required." },
      { status: 400 }
    );
  }

  return withRouteMutex(async () => {
    try {
      const db = await getDatabase();
      const tenants = db.tenants ?? [];
      const tenantIdx = tenants.findIndex((t) => t.id === sec.tenantId);
      if (tenantIdx === -1) {
        return NextResponse.json(
          { success: false, error: "Tenant workspace not found." },
          { status: 404 }
        );
      }

      const tenant = tenants[tenantIdx];
      const todayIso = getTodayIstDateString();
      const nowIso = new Date().toISOString();
      const prevState = resolveTenantSubscriptionState(db, tenant, todayIso);
      const prevTier: TenantSubscriptionTier = VALID_TIERS.has(tenant.subscriptionPlan)
        ? tenant.subscriptionPlan
        : "PRO";

      let message = "Subscription updated.";
      let updatedTenant = { ...tenant };
      let nextState = { ...prevState, updatedAt: nowIso };
      let auditDetails = "";

      switch (body.action) {
        case "CHANGE_PLAN": {
          if (!VALID_TIERS.has(body.planTier)) {
            return NextResponse.json(
              { success: false, error: "Invalid subscription plan tier." },
              { status: 400 }
            );
          }
          const nextCycle: BillingCycle =
            body.billingCycle === "ANNUAL" || body.billingCycle === "MONTHLY"
              ? body.billingCycle
              : prevState.billingCycle;

          const activeBranchesCount = (db.branches ?? []).filter(
            (b) => (!b.tenantId || b.tenantId === tenant.id) && b.isActive !== false
          ).length;
          const activeSeatsCount = (db.seats ?? []).filter(
            (s) => (!s.tenantId || s.tenantId === tenant.id) && s.isActive !== false
          ).length;

          const quotaCheck = validatePlanDowngradeQuota({
            targetTier: body.planTier,
            activeBranchesCount,
            activeSeatsCount,
          });
          if (!quotaCheck.allowed) {
            return NextResponse.json(
              { success: false, error: quotaCheck.reason },
              { status: 409 }
            );
          }

          const targetPlan = getSaasPlanByTier(body.planTier);
          const nextPricing = computeSubscriptionPricing({
            tier: body.planTier,
            billingCycle: nextCycle,
            addonIds: prevState.addons,
          });
          const seqNum = (prevState.invoices?.length || 1) + 1;
          const code = (tenant.code || tenant.receiptPrefix || "SS").toUpperCase();
          const newInvoice: TenantBillingInvoice = {
            id: `inv-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
            invoiceNo: `SS-${code}-${String(seqNum).padStart(3, "0")}`,
            issuedDate: todayIso,
            periodLabel: `${targetPlan.name} (${nextCycle === "ANNUAL" ? "Annual" : "Monthly"})`,
            planName: targetPlan.name,
            billingCycle: nextCycle,
            subtotalPaise: nextPricing.cycleSubtotalPaise,
            gstPaise: nextPricing.gstPaise,
            totalPaise: nextPricing.cycleTotalWithGstPaise,
            status: "PAID",
            paidAt: todayIso,
            paymentRef: `SS/${code}/${String(seqNum).padStart(4, "0")}`,
          };

          updatedTenant = {
            ...tenant,
            subscriptionPlan: body.planTier,
            trialEndsAt: undefined,
          };
          nextState = {
            ...nextState,
            billingCycle: nextCycle,
            autoRenew: true,
            cancelAtPeriodEnd: false,
            canceledAt: undefined,
            renewalDateIso: normalizeRenewalDateIso(todayIso, nextCycle),
            invoices: [newInvoice, ...(prevState.invoices ?? [])],
          };
          message = `Switched plan to ${targetPlan.name} (${
            nextCycle === "ANNUAL" ? "Annual" : "Monthly"
          }).`;
          auditDetails = `Changed subscription plan from ${prevTier} to ${body.planTier} (${nextCycle})`;
          break;
        }

        case "SET_BILLING_CYCLE": {
          if (body.billingCycle !== "MONTHLY" && body.billingCycle !== "ANNUAL") {
            return NextResponse.json(
              { success: false, error: "Billing cycle must be MONTHLY or ANNUAL." },
              { status: 400 }
            );
          }
          nextState = {
            ...nextState,
            billingCycle: body.billingCycle,
            renewalDateIso: normalizeRenewalDateIso(todayIso, body.billingCycle),
          };
          message = `Switched billing cycle to ${
            body.billingCycle === "ANNUAL" ? "Annual (save 20%)" : "Monthly"
          }.`;
          auditDetails = `Updated subscription billing cycle to ${body.billingCycle}`;
          break;
        }

        case "TOGGLE_ADDON": {
          if (!VALID_ADDON_IDS.has(body.addonId)) {
            return NextResponse.json(
              { success: false, error: "Unknown add-on identifier." },
              { status: 400 }
            );
          }
          const addonDef = SAAS_ADDONS.find((a) => a.id === body.addonId)!;
          const nextSet = new Set(prevState.addons);
          const wasEnabled = nextSet.has(body.addonId);
          if (body.enabled) nextSet.add(body.addonId);
          else nextSet.delete(body.addonId);
          const nextAddons = Array.from(nextSet);

          let updatedInvoices = prevState.invoices ?? [];
          if (body.enabled && !wasEnabled && addonDef.billingKind === "ONE_TIME") {
            const seqNum = updatedInvoices.length + 1;
            const code = (tenant.code || tenant.receiptPrefix || "SS").toUpperCase();
            const gstPaise = Math.round((addonDef.pricePaise * 18) / 100);
            const addonInv: TenantBillingInvoice = {
              id: `inv-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
              invoiceNo: `SS-${code}-${String(seqNum).padStart(3, "0")}`,
              issuedDate: todayIso,
              periodLabel: `${addonDef.name} (One-time)`,
              planName: getSaasPlanByTier(prevTier).name,
              billingCycle: prevState.billingCycle,
              subtotalPaise: addonDef.pricePaise,
              gstPaise,
              totalPaise: addonDef.pricePaise + gstPaise,
              status: "PAID",
              paidAt: todayIso,
              paymentRef: `SS/${code}/${String(seqNum).padStart(4, "0")}`,
            };
            updatedInvoices = [addonInv, ...updatedInvoices];
          }

          nextState = {
            ...nextState,
            addons: nextAddons,
            invoices: updatedInvoices,
          };
          message = `${addonDef.name} ${body.enabled ? "enabled" : "removed"}.`;
          auditDetails = `${body.enabled ? "Enabled" : "Disabled"} SaaS add-on ${addonDef.id}`;
          break;
        }

        case "SET_AUTO_RENEW": {
          const autoRenew = Boolean(body.autoRenew);
          nextState = {
            ...nextState,
            autoRenew,
            ...(autoRenew ? { cancelAtPeriodEnd: false, canceledAt: undefined } : {}),
          };
          message = autoRenew ? "Auto-renewal enabled." : "Auto-renewal turned off.";
          auditDetails = `Set subscription autoRenew=${autoRenew}`;
          break;
        }

        case "CANCEL_SUBSCRIPTION": {
          nextState = {
            ...nextState,
            autoRenew: false,
            cancelAtPeriodEnd: true,
            canceledAt: todayIso,
          };
          message = `Subscription scheduled to cancel after ${nextState.renewalDateIso}.`;
          auditDetails = `Scheduled subscription cancellation at period end (${nextState.renewalDateIso})`;
          break;
        }

        case "RESUME_SUBSCRIPTION": {
          nextState = {
            ...nextState,
            autoRenew: true,
            cancelAtPeriodEnd: false,
            canceledAt: undefined,
          };
          message = "Subscription auto-renewal resumed.";
          auditDetails = "Resumed SaaS subscription auto-renewal";
          break;
        }

        case "UPDATE_BILLING_PROFILE": {
          const legalName = String(body.legalName ?? "").trim();
          const gstin = String(body.gstin ?? "").trim().toUpperCase();
          const billingEmail = String(body.billingEmail ?? "").trim();

          if (legalName.length < 2) {
            return NextResponse.json(
              { success: false, error: "Legal billing name must be at least 2 characters." },
              { status: 400 }
            );
          }
          if (gstin && !VALID_GSTIN_REGEX.test(gstin)) {
            return NextResponse.json(
              { success: false, error: "Enter a valid 15-character GSTIN (e.g. 27AAACA1234A1Z5)." },
              { status: 400 }
            );
          }
          if (billingEmail && !VALID_EMAIL_REGEX.test(billingEmail)) {
            return NextResponse.json(
              { success: false, error: "Enter a valid billing email address." },
              { status: 400 }
            );
          }

          nextState = {
            ...nextState,
            billingProfile: { legalName, gstin, billingEmail },
          };
          message = "Billing & GST details saved.";
          auditDetails = `Updated SaaS billing profile (legalName=${legalName})`;
          break;
        }

        case "REQUEST_FRANCHISE": {
          const note = String(body.note ?? "").trim().slice(0, 400);
          nextState = {
            ...nextState,
            franchiseRequestedAt: nowIso,
            franchiseNote: note || "Franchise 6+ branch quote requested",
          };
          message = "Franchise quote request recorded. Our onboarding team will reach out.";
          auditDetails = "Requested Franchise multi-branch SaaS quote";
          break;
        }

        default:
          return NextResponse.json(
            { success: false, error: "Unsupported subscription action." },
            { status: 400 }
          );
      }

      tenants[tenantIdx] = updatedTenant;
      db.tenants = tenants;
      setTenantSubscriptionState(db, tenant.id, () => nextState);

      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "SETTINGS_UPDATE",
        entityType: "TENANT",
        entityId: tenant.id,
        details: auditDetails,
        beforeState: {
          subscriptionPlan: prevTier,
          billingCycle: prevState.billingCycle,
          addons: prevState.addons,
          cancelAtPeriodEnd: prevState.cancelAtPeriodEnd,
        },
        afterState: {
          subscriptionPlan: updatedTenant.subscriptionPlan,
          billingCycle: nextState.billingCycle,
          addons: nextState.addons,
          cancelAtPeriodEnd: nextState.cancelAtPeriodEnd,
        },
      });

      await saveDatabase(db);

      return NextResponse.json(
        {
          ...buildSubscriptionResponse({
            db,
            tenant: updatedTenant,
            canManage: true,
          }),
          message,
        },
        { status: 200 }
      );
    } catch (err) {
      console.error("PATCH /api/subscription error:", err);
      return NextResponse.json(
        { success: false, error: "Failed to update subscription." },
        { status: 500 }
      );
    }
  });
}
