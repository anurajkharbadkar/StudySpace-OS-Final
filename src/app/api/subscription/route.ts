import crypto from "crypto";
import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { setTenantSubscriptionState } from "@/lib/domain/tenant-meta";
import { getCashfreeConfig } from "@/lib/domain/cashfree";
import {
  buildSubscriptionResponse,
  resolveTenantSubscriptionState,
  VALID_SUBSCRIPTION_ADDON_IDS,
  VALID_SUBSCRIPTION_TIERS,
} from "@/lib/domain/subscription-billing";
import {
  EXTRA_SEAT_MONTHLY_PRICE_PAISE,
  SAAS_ADDONS,
  computeSubscriptionPricing,
  computeTrialStatus,
  getBillingCycleLabel,
  getBillingCycleMonths,
  getEffectiveMaxSeats,
  getSaasPlanByTier,
  splitGstInclusiveAmountPaise,
  getSubscriptionTierRank,
  isValidBillingCycle,
  normalizeBillingCycle,
  normalizeExtraSeatsCount,
  normalizeRenewalDateIso,
  validatePlanDowngradeQuota,
  type BillingCycle,
  type SaasAddonId,
  type TenantBillingInvoice,
  type TenantSubscriptionTier,
} from "@/lib/domain/subscription-plans";
import { getTodayIstDateString } from "@/lib/domain/formatters";

const VALID_GSTIN_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const VALID_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
      action: "SET_EXTRA_SEATS";
      extraSeats: number;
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
      billingState?: string;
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
      const prevTier: TenantSubscriptionTier = VALID_SUBSCRIPTION_TIERS.has(
        tenant.subscriptionPlan
      )
        ? tenant.subscriptionPlan
        : "PRO";

      let message = "Subscription updated.";
      let updatedTenant = { ...tenant };
      let nextState = { ...prevState, updatedAt: nowIso };
      let auditDetails = "";

      switch (body.action) {
        case "CHANGE_PLAN": {
          if (!VALID_SUBSCRIPTION_TIERS.has(body.planTier)) {
            return NextResponse.json(
              { success: false, error: "Invalid subscription plan tier." },
              { status: 400 }
            );
          }
          const cashfreeLive = getCashfreeConfig().configured;
          const trialStatus = computeTrialStatus(tenant.trialEndsAt, todayIso);
          if (
            cashfreeLive &&
            (getSubscriptionTierRank(body.planTier) > getSubscriptionTierRank(prevTier) ||
              trialStatus.expired)
          ) {
            return NextResponse.json(
              {
                success: false,
                code: "CHECKOUT_REQUIRED",
                error: "Complete payment via Cashfree checkout to activate or upgrade this plan.",
              },
              { status: 402 }
            );
          }
          const nextCycle: BillingCycle = normalizeBillingCycle(
            body.billingCycle,
            prevState.billingCycle
          );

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
            extraSeats: prevState.extraSeats ?? 0,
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
            extraSeats: prevState.extraSeats ?? 0,
          });
          const seqNum = (prevState.invoices?.length || 1) + 1;
          const code = (tenant.code || tenant.receiptPrefix || "SS").toUpperCase();
          const nextCycleLabel = getBillingCycleLabel(nextCycle);
          const newInvoice: TenantBillingInvoice = {
            id: `inv-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
            invoiceNo: `SS-${code}-${String(seqNum).padStart(3, "0")}`,
            issuedDate: todayIso,
            periodLabel: `${targetPlan.name} (${nextCycleLabel})`,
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
          message = `Switched plan to ${targetPlan.name} (${nextCycleLabel}).`;
          auditDetails = `Changed subscription plan from ${prevTier} to ${body.planTier} (${nextCycle})`;
          break;
        }

        case "SET_BILLING_CYCLE": {
          if (!isValidBillingCycle(body.billingCycle)) {
            return NextResponse.json(
              { success: false, error: "Billing cycle must be MONTHLY, QUARTERLY, or ANNUAL." },
              { status: 400 }
            );
          }
          nextState = {
            ...nextState,
            billingCycle: body.billingCycle,
            ...(getCashfreeConfig().configured
              ? {}
              : { renewalDateIso: normalizeRenewalDateIso(todayIso, body.billingCycle) }),
          };
          message = `Switched billing cycle to ${
            body.billingCycle === "ANNUAL"
              ? "Annual (save 20%)"
              : body.billingCycle === "QUARTERLY"
              ? "Quarterly (save 10%)"
              : "Monthly"
          }.`;
          auditDetails = `Updated subscription billing cycle to ${body.billingCycle}`;
          break;
        }

        case "TOGGLE_ADDON": {
          if (!VALID_SUBSCRIPTION_ADDON_IDS.has(body.addonId)) {
            return NextResponse.json(
              { success: false, error: "Unknown add-on identifier." },
              { status: 400 }
            );
          }
          if (
            body.enabled &&
            getCashfreeConfig().configured &&
            !prevState.addons.includes(body.addonId)
          ) {
            return NextResponse.json(
              {
                success: false,
                code: "CHECKOUT_REQUIRED",
                error: "Complete payment via Cashfree checkout to enable this add-on.",
              },
              { status: 402 }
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
            const { subtotalPaise, gstPaise, totalPaise } =
              splitGstInclusiveAmountPaise(addonDef.pricePaise);
            const addonInv: TenantBillingInvoice = {
              id: `inv-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
              invoiceNo: `SS-${code}-${String(seqNum).padStart(3, "0")}`,
              issuedDate: todayIso,
              periodLabel: `${addonDef.name} (One-time)`,
              planName: getSaasPlanByTier(prevTier).name,
              billingCycle: prevState.billingCycle,
              subtotalPaise,
              gstPaise,
              totalPaise,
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

        case "SET_EXTRA_SEATS": {
          const seatNorm = normalizeExtraSeatsCount(body.extraSeats);
          if (!seatNorm.ok) {
            return NextResponse.json(
              { success: false, error: seatNorm.error },
              { status: 400 }
            );
          }
          const targetExtraSeats = seatNorm.value;
          const prevExtraSeats = prevState.extraSeats ?? 0;

          if (targetExtraSeats > prevExtraSeats && getCashfreeConfig().configured) {
            return NextResponse.json(
              {
                success: false,
                code: "CHECKOUT_REQUIRED",
                error: "Complete payment via Cashfree checkout to add extra seat capacity.",
              },
              { status: 402 }
            );
          }

          const activeSeatsCount = (db.seats ?? []).filter(
            (s) => (!s.tenantId || s.tenantId === tenant.id) && s.isActive !== false
          ).length;
          const nextMaxSeats = getEffectiveMaxSeats(prevTier, targetExtraSeats);
          if (activeSeatsCount > nextMaxSeats) {
            return NextResponse.json(
              {
                success: false,
                error: `Cannot reduce seat capacity to ${nextMaxSeats} while ${activeSeatsCount} active seats exist on the floor map.`,
              },
              { status: 409 }
            );
          }

          let updatedInvoices = prevState.invoices ?? [];
          if (targetExtraSeats > prevExtraSeats) {
            const addedSeats = targetExtraSeats - prevExtraSeats;
            const multiplier = getBillingCycleMonths(prevState.billingCycle);
            const chargePaise =
              addedSeats * EXTRA_SEAT_MONTHLY_PRICE_PAISE * multiplier;
            const { subtotalPaise, gstPaise, totalPaise } =
              splitGstInclusiveAmountPaise(chargePaise);
            const seqNum = updatedInvoices.length + 1;
            const code = (tenant.code || tenant.receiptPrefix || "SS").toUpperCase();
            const seatInv: TenantBillingInvoice = {
              id: `inv-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
              invoiceNo: `SS-${code}-${String(seqNum).padStart(3, "0")}`,
              issuedDate: todayIso,
              periodLabel: `+${addedSeats} Extra Seats (${getBillingCycleLabel(
                prevState.billingCycle
              )})`,
              planName: getSaasPlanByTier(prevTier).name,
              billingCycle: prevState.billingCycle,
              subtotalPaise,
              gstPaise,
              totalPaise,
              status: "PAID",
              paidAt: todayIso,
              paymentRef: `SS/${code}/${String(seqNum).padStart(4, "0")}`,
            };
            updatedInvoices = [seatInv, ...updatedInvoices];
          }

          nextState = {
            ...nextState,
            extraSeats: targetExtraSeats,
            invoices: updatedInvoices,
          };
          message =
            targetExtraSeats === 0
              ? "Extra seat expansion removed."
              : `Updated extra seat capacity to +${targetExtraSeats} seats (${nextMaxSeats} total).`;
          auditDetails = `Updated extraSeats from ${prevExtraSeats} to ${targetExtraSeats} (effective maxSeats=${nextMaxSeats})`;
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
          const rawState = String(body.billingState ?? "").trim();
          const billingState = rawState || (gstin ? gstin.slice(0, 2) : "");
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
          if (billingState && !/^\d{2}$/.test(billingState)) {
            return NextResponse.json(
              { success: false, error: "Select a valid 2-digit GST state code." },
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
            billingProfile: { legalName, gstin, billingState, billingEmail },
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
          extraSeats: prevState.extraSeats ?? 0,
          cancelAtPeriodEnd: prevState.cancelAtPeriodEnd,
        },
        afterState: {
          subscriptionPlan: updatedTenant.subscriptionPlan,
          billingCycle: nextState.billingCycle,
          addons: nextState.addons,
          extraSeats: nextState.extraSeats ?? 0,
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
