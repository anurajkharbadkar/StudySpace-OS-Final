"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { load } from "@cashfreepayments/cashfree-js";
import {
  AlertTriangle,
  Building2,
  Check,
  CreditCard,
  Database,
  FileText,
  LayoutGrid,
  MessageSquare,
  Minus,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { PageHeader } from "@/components/ui/PageHeader";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Section } from "@/components/ui/Section";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Switch } from "@/components/ui/Switch";
import { TextField } from "@/components/ui/Field";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { Sheet } from "@/components/ui/Sheet";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { formatShortDate, getTodayIstDateString } from "@/lib/domain/formatters";
import { formatPaise, formatWholeRupees } from "@/lib/money";
import {
  DEFAULT_SUPPLIER_STATE_CODE,
  INDIAN_GST_STATE_CODES,
  SAAS_SAC_CODE,
  computeGstBreakupPaise,
  extractGstStateCode,
} from "@/lib/domain/gst-invoice";
import {
  EXTRA_SEAT_MIN_COUNT,
  EXTRA_SEAT_MONTHLY_PRICE_PAISE,
  EXTRA_SEAT_STEP_SIZE,
  getBillingCycleLabel,
  getBillingCycleMonths,
  getBillingCycleShortSuffix,
  getPlanMonthlyEquivalentPaise,
  type BillingCycle,
  type SaasAddonDefinition,
  type SaasAddonId,
  type SaasPlanDefinition,
  type TenantBillingInvoice,
  type TenantSubscriptionState,
  type TenantSubscriptionTier,
} from "@/lib/domain/subscription-plans";

interface SubscriptionApiPayload {
  success: boolean;
  canManage: boolean;
  gateway?: {
    provider: "CASHFREE";
    configured: boolean;
    mode: "sandbox" | "production";
  };
  tenant: {
    id: string;
    name: string;
    code: string;
    status: "ACTIVE" | "SUSPENDED";
    subscriptionPlan: TenantSubscriptionTier;
    trialEndsAt: string | null;
  };
  currentPlan: SaasPlanDefinition;
  plans: SaasPlanDefinition[];
  addonsCatalog: SaasAddonDefinition[];
  extraSeatPricing?: {
    minSeats: number;
    stepSize: number;
    maxExtraSeats: number;
    monthlyPricePerSeatPaise: number;
  };
  subscription: TenantSubscriptionState;
  pricing: {
    planMonthlyEquivalentPaise: number;
    planCycleBasePaise: number;
    monthlyAddonsPaise: number;
    extraSeatsCount?: number;
    extraSeatsMonthlyPaise?: number;
    extraSeatsCycleBasePaise?: number;
    recurringMonthlyEquivalentPaise: number;
    cycleSubtotalPaise: number;
    gstPaise: number;
    cycleTotalWithGstPaise: number;
    quarterlySavingsPaise?: number;
    annualSavingsPaise: number;
  };
  trial: {
    isTrial: boolean;
    daysLeft: number | null;
    expired: boolean;
    endDateIso: string | null;
  };
  usage: {
    activeBranchesCount: number;
    maxBranches: number;
    activeSeatsCount: number;
    baseMaxSeats?: number;
    extraSeats?: number;
    maxSeats: number;
    activeStudentsCount: number;
    staffCount: number;
  };
  message?: string;
  error?: string;
}

const ADDON_ICONS: Record<SaasAddonId, React.ComponentType<{ className?: string }>> = {
  WHATSAPP_PACK: MessageSquare,
  BIOMETRIC_SYNC: ShieldCheck,
  STUDENT_PORTAL: QrCode,
  REGISTER_MIGRATION: Database,
};

function UsageQuotaBar({
  label,
  used,
  max,
}: {
  label: string;
  used: number;
  max: number;
}) {
  const safeMax = Math.max(1, max);
  const pct = Math.min(100, Math.round((used / safeMax) * 100));
  const nearLimit = pct >= 85;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-caption">
        <span className="font-medium text-fg-2">{label}</span>
        <span className="tabular-nums font-semibold text-fg">
          {used.toLocaleString("en-IN")} / {max.toLocaleString("en-IN")}
        </span>
      </div>
      <div
        aria-hidden="true"
        className="h-2 w-full rounded-pill bg-sunken overflow-hidden"
      >
        <div
          className={`h-full rounded-pill transition-[width] duration-300 ${
            nearLimit ? "bg-warn-dot" : "bg-accent"
          }`}
          style={{ width: `${used > 0 ? Math.max(4, pct) : 0}%` }}
        />
      </div>
    </div>
  );
}

export default function SubscriptionPlansPage() {
  const {
    isAuthReady,
    sessionUser,
    currentTenantId,
    currentRole,
    retryHydration,
    showToast,
  } = useStudySpace();

  const router = useRouter();
  const verifiedReturnOrderRef = useRef<string | null>(null);

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";

  const [payload, setPayload] = useState<SubscriptionApiPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [todayIso, setTodayIso] = useState("");

  // Billing GST profile form state
  const [legalName, setLegalName] = useState("");
  const [gstin, setGstin] = useState("");
  const [billingState, setBillingState] = useState("");
  const [billingEmail, setBillingEmail] = useState("");
  const [profileDirty, setProfileDirty] = useState(false);
  const [extraSeatsDraft, setExtraSeatsDraft] = useState<string>("0");

  // Modals / Sheets
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [franchiseOpen, setFranchiseOpen] = useState(false);
  const [franchiseNote, setFranchiseNote] = useState("");
  const [selectedInvoice, setSelectedInvoice] =
    useState<TenantBillingInvoice | null>(null);

  useEffect(() => {
    setTodayIso(getTodayIstDateString());
  }, []);

  const syncFormFields = useCallback((data: SubscriptionApiPayload) => {
    setLegalName(data.subscription.billingProfile?.legalName || data.tenant.name);
    const loadedGstin = data.subscription.billingProfile?.gstin || "";
    setGstin(loadedGstin);
    setBillingState(
      data.subscription.billingProfile?.billingState ||
        extractGstStateCode(loadedGstin) ||
        ""
    );
    setBillingEmail(data.subscription.billingProfile?.billingEmail || "");
    setExtraSeatsDraft(String(data.subscription.extraSeats ?? 0));
    setProfileDirty(false);
  }, []);

  const fetchSubscription = useCallback(async () => {
    setIsLoading((prev) => (payload ? prev : true));
    setLoadError(null);
    try {
      const headers: Record<string, string> | undefined =
        process.env.NODE_ENV === "test" && !sessionUser?.authenticatedByCookie
          ? {
              "x-tenant-id": currentTenantId,
              "x-user-role": currentRole,
            }
          : undefined;
      const res = await fetch("/api/subscription", {
        cache: "no-store",
        ...(headers ? { headers } : {}),
      });
      const json = (await res.json().catch(() => ({}))) as SubscriptionApiPayload;
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Failed to load subscription (HTTP ${res.status})`);
      }
      setPayload(json);
      syncFormFields(json);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Could not load subscription details."
      );
    } finally {
      setIsLoading(false);
    }
  }, [currentRole, currentTenantId, payload, sessionUser?.authenticatedByCookie, syncFormFields]);

  useEffect(() => {
    if (!authReady || isPlatformAdmin) return;
    void fetchSubscription();
  }, [authReady, isPlatformAdmin, currentTenantId, currentRole]); // eslint-disable-line react-hooks/exhaustive-deps

  const verifyCashfreeOrder = useCallback(
    async (orderId: string) => {
      setBusyAction("VERIFY_PAYMENT");
      setActionError(null);
      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          ...(process.env.NODE_ENV === "test" && !sessionUser?.authenticatedByCookie
            ? { "x-tenant-id": currentTenantId, "x-user-role": currentRole }
            : {}),
        };
        const res = await fetch("/api/subscription/verify", {
          method: "POST",
          headers,
          body: JSON.stringify({ orderId }),
        });
        const json = (await res.json().catch(() => ({}))) as SubscriptionApiPayload & {
          settled?: boolean;
        };
        if (!res.ok) {
          const msg = json.error || "Could not verify Cashfree payment.";
          setActionError(msg);
          showToast(msg, "error");
          return false;
        }
        if (json.settled && json.tenant) {
          const wasInitialPayment =
            Boolean(payload?.subscription?.requiresInitialPayment) ||
            (json.subscription?.invoices?.length ?? 0) <= 1;
          setPayload(json);
          syncFormFields(json);
          showToast(json.message || "Payment verified and plan activated.", "success");
          void retryHydration();
          if (wasInitialPayment) {
            router.replace("/setup");
            return "REDIRECTED_SETUP" as const;
          }
          return true;
        }
        showToast(json.message || "Payment is awaiting confirmation.", "warning");
        return false;
      } catch {
        const msg = "Network error while verifying Cashfree payment.";
        setActionError(msg);
        showToast(msg, "error");
        return false;
      } finally {
        setBusyAction(null);
      }
    },
    [
      currentRole,
      currentTenantId,
      payload?.subscription?.requiresInitialPayment,
      retryHydration,
      router,
      sessionUser?.authenticatedByCookie,
      showToast,
      syncFormFields,
    ]
  );

  useEffect(() => {
    if (!authReady || isPlatformAdmin || typeof window === "undefined") return;
    const returnOrderId = new URLSearchParams(window.location.search).get("order_id");
    if (!returnOrderId) return;
    if (verifiedReturnOrderRef.current === returnOrderId) return;
    verifiedReturnOrderRef.current = returnOrderId;
    void verifyCashfreeOrder(returnOrderId).then((result) => {
      if (result !== "REDIRECTED_SETUP") {
        router.replace("/subscription");
      }
    });
  }, [authReady, isPlatformAdmin, router, verifyCashfreeOrder]);

  const launchCashfreeCheckout = async (
    actionKey: string,
    checkoutBody: {
      intent:
        | "CHANGE_PLAN"
        | "SET_BILLING_CYCLE"
        | "ENABLE_ADDON"
        | "SET_EXTRA_SEATS"
        | "RENEW_PLAN";
      planTier?: TenantSubscriptionTier;
      billingCycle?: BillingCycle;
      addonId?: SaasAddonId;
      extraSeats?: number;
    }
  ) => {
    setBusyAction(actionKey);
    setActionError(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...(process.env.NODE_ENV === "test" && !sessionUser?.authenticatedByCookie
          ? { "x-tenant-id": currentTenantId, "x-user-role": currentRole }
          : {}),
      };
      const res = await fetch("/api/subscription/checkout", {
        method: "POST",
        headers,
        body: JSON.stringify(checkoutBody),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        mode?: "sandbox" | "production";
        orderId?: string;
        paymentSessionId?: string;
        error?: string;
      };
      if (!res.ok || !json.success || !json.paymentSessionId || !json.orderId) {
        const msg = json.error || "Failed to initialize Cashfree checkout.";
        setActionError(msg);
        showToast(msg, "error");
        return false;
      }

      const cashfree = await load({
        mode: json.mode === "production" ? "production" : "sandbox",
      });
      if (!cashfree) {
        const msg = "Cashfree payment SDK could not be loaded.";
        setActionError(msg);
        showToast(msg, "error");
        return false;
      }

      const result = await cashfree.checkout({
        paymentSessionId: json.paymentSessionId,
        redirectTarget: "_modal",
      });

      if (result?.error) {
        const msg = result.error.message || "Payment checkout was closed before completion.";
        setActionError(msg);
        showToast(msg, "warning");
        return false;
      }

      return await verifyCashfreeOrder(json.orderId);
    } catch {
      const msg = "Network error while starting Cashfree checkout.";
      setActionError(msg);
      showToast(msg, "error");
      return false;
    } finally {
      setBusyAction(null);
    }
  };

  const runMutation = async (
    actionKey: string,
    body: Record<string, unknown>,
    options?: { closeModals?: boolean }
  ) => {
    setBusyAction(actionKey);
    setActionError(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...(process.env.NODE_ENV === "test" && !sessionUser?.authenticatedByCookie
          ? { "x-tenant-id": currentTenantId, "x-user-role": currentRole }
          : {}),
      };
      const res = await fetch("/api/subscription", {
        method: "PATCH",
        headers,
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as SubscriptionApiPayload;
      if (!res.ok || !json.success) {
        const errMsg = json.error || "Could not update subscription.";
        setActionError(errMsg);
        showToast(errMsg, "error");
        return false;
      }
      setPayload(json);
      syncFormFields(json);
      showToast(json.message || "Subscription updated.", "success");
      if (options?.closeModals) {
        setConfirmCancelOpen(false);
        setFranchiseOpen(false);
        setFranchiseNote("");
      }
      void retryHydration();
      return true;
    } catch {
      const msg = "Network error while updating subscription.";
      setActionError(msg);
      showToast(msg, "error");
      return false;
    } finally {
      setBusyAction(null);
    }
  };

  if (!authReady || (isLoading && !payload && !loadError)) {
    return (
      <div
        data-testid="subscription-loading-skeleton"
        aria-busy="true"
        className="space-y-5 animate-pulse"
      >
        <div className="h-8 w-56 rounded-control bg-sunken" />
        <div className="h-24 rounded-card bg-surface border border-line" />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-64 rounded-card bg-surface border border-line" />
          ))}
        </div>
      </div>
    );
  }

  if (isPlatformAdmin) {
    return (
      <AccessRestrictedCard
        title="Platform Admin Console Scope"
        description="Tenant SaaS plans and billing overrides are managed per workspace inside the Platform Console."
        backHref="/admin"
        backLabel="Back to Platform Console"
      />
    );
  }

  if (loadError || !payload) {
    return (
      <Section variant="card" className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-bad shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-fg">
                Unable to load subscription details
              </p>
              <p className="text-caption text-fg-3 mt-0.5">
                {loadError || "Server unavailable."}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void fetchSubscription()}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      </Section>
    );
  }

  const {
    canManage,
    gateway,
    currentPlan,
    plans,
    addonsCatalog,
    subscription,
    pricing,
    trial,
    usage,
  } = payload;
  const cashfreeConfigured = Boolean(gateway?.configured);
  const activeTierIdx = plans.findIndex((p) => p.tier === currentPlan.tier);
  const invoices = subscription.invoices ?? [];
  const needsCyclePayment =
    Boolean(subscription.requiresInitialPayment) ||
    trial.isTrial ||
    (!subscription.cancelAtPeriodEnd &&
      Boolean(subscription.renewalDateIso && subscription.renewalDateIso <= todayIso));

  const subscriptionStatusBadge = subscription.requiresInitialPayment
    ? { variant: "expiring" as const, label: "Payment pending" }
    : subscription.cancelAtPeriodEnd
    ? { variant: "overdue" as const, label: "Canceling at period end" }
    : trial.isTrial
    ? {
        variant: trial.expired ? ("overdue" as const) : ("expiring" as const),
        label: trial.expired
          ? "Trial ended"
          : `Trial (${trial.daysLeft}d left)`,
      }
    : { variant: "active" as const, label: "Active" };

  return (
    <div className="space-y-5 lg:space-y-6">
      <div data-guide="subscription-header">
      <PageHeader
        title="Subscription"
        subtitle="Manage your StudySpace plan, seat capacity, add-ons, and GST billing."
        actions={
          <SegmentedControl<BillingCycle>
            ariaLabel="Billing cycle"
            value={subscription.billingCycle}
            disabled={!canManage || Boolean(busyAction)}
            onChange={(nextCycle) =>
              void runMutation("SET_BILLING_CYCLE", {
                action: "SET_BILLING_CYCLE",
                billingCycle: nextCycle,
              })
            }
            options={[
              { value: "MONTHLY", label: "Monthly" },
              { value: "QUARTERLY", label: "Quarterly (-10%)" },
              { value: "ANNUAL", label: "Annual (-20%)" },
            ]}
          />
        }
      />
      </div>

      {!canManage && (
        <div
          role="status"
          className="px-4 py-3 rounded-control bg-sunken border border-line text-secondary text-fg-2 flex items-center gap-2.5"
        >
          <ShieldCheck className="w-4 h-4 text-accent shrink-0" />
          <span>
            Viewing in read-only mode. Only the library owner can switch plans, toggle add-ons, or update GST billing.
          </span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-control bg-bad-bg border border-bad/25 text-secondary text-bad flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setActionError(null)}
            className="!text-bad"
          >
            Dismiss
          </Button>
        </div>
      )}

      <div className="hidden lg:block">
      <SummaryStrip
        mainLabel="Current plan"
        mainValue={currentPlan.name}
        secondary={[
          {
            label: "monthly eq.",
            value: formatWholeRupees(pricing.recurringMonthlyEquivalentPaise),
          },
          {
            label: "seats",
            value: `${usage.activeSeatsCount}/${usage.maxSeats}`,
          },
          {
            label: "branches",
            value: `${usage.activeBranchesCount}/${usage.maxBranches}`,
          },
        ]}
        desktopItems={[
          {
            label: "Current Plan",
            value: currentPlan.name,
            tone: subscription.cancelAtPeriodEnd ? "warn" : "ok",
          },
          {
            label:
              subscription.billingCycle === "ANNUAL"
                ? "Annual Eq. / Mo"
                : subscription.billingCycle === "QUARTERLY"
                ? "Quarterly Eq. / Mo"
                : "Monthly Rate",
            value: formatWholeRupees(pricing.recurringMonthlyEquivalentPaise),
          },
          {
            label: "Seats Used",
            value: `${usage.activeSeatsCount} / ${usage.maxSeats}`,
          },
          {
            label: "Branches",
            value: `${usage.activeBranchesCount} / ${usage.maxBranches}`,
          },
        ]}
      />
      </div>

      {/* Current Subscription Overview & Controls */}
      <Section variant="card" className="p-4 sm:p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-section font-semibold text-fg tracking-tight">
                {currentPlan.name} Plan
              </h2>
              <Badge variant={subscriptionStatusBadge.variant} dot>
                {subscriptionStatusBadge.label}
              </Badge>
              <Badge variant="neutral">
                {getBillingCycleLabel(subscription.billingCycle)} billing
              </Badge>
            </div>
            <p className="text-caption text-fg-3 tabular-nums">
              {subscription.requiresInitialPayment
                ? `Complete payment of ${formatPaise(
                    pricing.cycleTotalWithGstPaise
                  )} (incl. 18% GST) to activate your ${currentPlan.name} workspace.`
                : subscription.cancelAtPeriodEnd
                ? `Access remains active until ${formatShortDate(
                    subscription.renewalDateIso,
                    todayIso
                  )}.`
                : `Paid for current cycle. Next renewal on ${formatShortDate(
                    subscription.renewalDateIso,
                    todayIso
                  )} (${formatPaise(pricing.cycleTotalWithGstPaise)} incl. 18% GST).`}
            </p>
          </div>

          {canManage && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {cashfreeConfigured && needsCyclePayment && !subscription.cancelAtPeriodEnd && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={busyAction === "RENEW_PLAN"}
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    void launchCashfreeCheckout("RENEW_PLAN", {
                      intent: "RENEW_PLAN",
                      planTier: currentPlan.tier,
                      billingCycle: subscription.billingCycle,
                    })
                  }
                >
                  <CreditCard className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>
                    {subscription.requiresInitialPayment ? "Complete Payment" : "Pay Cycle Now"}
                  </span>
                </Button>
              )}
              {subscription.cancelAtPeriodEnd ? (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={busyAction === "RESUME_SUBSCRIPTION"}
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    void runMutation("RESUME_SUBSCRIPTION", {
                      action: "RESUME_SUBSCRIPTION",
                    })
                  }
                >
                  Resume Auto-Renew
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="danger-outline"
                  size="sm"
                  disabled={Boolean(busyAction)}
                  onClick={() => setConfirmCancelOpen(true)}
                >
                  Cancel Plan
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-line space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <UsageQuotaBar
              label="Active Branches"
              used={usage.activeBranchesCount}
              max={usage.maxBranches}
            />
            <UsageQuotaBar
              label="Active Seats"
              used={usage.activeSeatsCount}
              max={usage.maxSeats}
            />
          </div>
          <p className="text-caption text-fg-3 tabular-nums">
            Workspace footprint: {usage.activeStudentsCount} active members across{" "}
            {usage.staffCount} staff accounts
            {(usage.extraSeats ?? 0) > 0 &&
              ` (${usage.baseMaxSeats ?? currentPlan.maxSeats} plan base + ${usage.extraSeats} extra seats)`}
          </p>
        </div>

        <div className="pt-3 border-t border-line">
          <Switch
            checked={subscription.autoRenew}
            loading={busyAction === "SET_AUTO_RENEW"}
            disabled={!canManage || Boolean(busyAction) || Boolean(subscription.cancelAtPeriodEnd)}
            label="Automatic Cycle Renewal"
            description="Keep your workspace active seamlessly without gate QR or dashboard interruptions."
            onChange={(next) =>
              void runMutation("SET_AUTO_RENEW", {
                action: "SET_AUTO_RENEW",
                autoRenew: next,
              })
            }
          />
        </div>
      </Section>

      {/* Plans Comparison Matrix */}
      <section aria-labelledby="compare-plans-heading" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="compare-plans-heading"
              className="text-section font-semibold text-fg tracking-tight"
            >
              Available Plans
            </h2>
            <p className="text-caption text-fg-3">
              Switch tiers anytime; downgrade checks protect existing branches and desks.
            </p>
          </div>
          <Badge variant="neutral">
            {subscription.billingCycle === "QUARTERLY"
              ? `Saving ${formatWholeRupees(
                  pricing.quarterlySavingsPaise ?? 0
                )}/qtr (10% off)`
              : `Save ${formatWholeRupees(pricing.annualSavingsPaise)}/yr on Annual`}
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
          {plans.map((plan, idx) => {
            const isCurrent = plan.tier === currentPlan.tier;
            const isUpgrade = idx > activeTierIdx;
            const canRenewCurrent =
              isCurrent &&
              cashfreeConfigured &&
              (Boolean(subscription.requiresInitialPayment) ||
                trial.isTrial ||
                Boolean(subscription.cancelAtPeriodEnd));
            const displayPaise = getPlanMonthlyEquivalentPaise(
              plan,
              subscription.billingCycle
            );
            const cycleMonths = getBillingCycleMonths(subscription.billingCycle);
            const cycleSuffix = getBillingCycleShortSuffix(subscription.billingCycle);
            const actionLabel = isCurrent
              ? canRenewCurrent
                ? subscription.requiresInitialPayment || trial.isTrial
                  ? `Activate ${plan.name}`
                  : `Renew ${plan.name}`
                : "Current Plan"
              : isUpgrade
              ? `Upgrade to ${plan.name}`
              : `Switch to ${plan.name}`;

            return (
              <Section
                key={plan.tier}
                variant="card"
                className={`p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                  isCurrent
                    ? "!border-accent ring-1 ring-accent/20"
                    : plan.popular
                    ? "!border-line-strong"
                    : ""
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-row font-semibold text-fg">
                        {plan.name}
                      </h3>
                      <p className="text-caption text-fg-3 mt-0.5">
                        {plan.tagline}
                      </p>
                    </div>
                    {isCurrent ? (
                      <Badge variant="active" size="sm">
                        Current
                      </Badge>
                    ) : plan.popular ? (
                      <Badge variant="expiring" size="sm">
                        Popular
                      </Badge>
                    ) : null}
                  </div>

                  <div className="pt-1 space-y-0.5">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-figure font-semibold tabular-nums tracking-tight text-fg">
                        {formatWholeRupees(displayPaise)}
                      </span>
                      <span className="text-caption text-fg-3">/month</span>
                    </div>
                    <p className="text-overline text-fg-3 tabular-nums">
                      {cycleMonths > 1
                        ? `Billed ${formatWholeRupees(displayPaise * cycleMonths)}${cycleSuffix} (incl. all taxes)`
                        : "Billed monthly (incl. all taxes)"}
                    </p>
                  </div>

                  <ul className="space-y-2 pt-2 border-t border-line text-caption text-fg-2">
                    {plan.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check
                          className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5"
                          strokeWidth={2}
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Button
                  type="button"
                  variant={
                    canRenewCurrent || isUpgrade ? "primary" : "secondary"
                  }
                  size="md"
                  disabled={!canManage || (isCurrent && !canRenewCurrent) || Boolean(busyAction)}
                  loading={
                    busyAction === `CHANGE_PLAN:${plan.tier}` ||
                    busyAction === `RENEW_PLAN:${plan.tier}`
                  }
                  onClick={() => {
                    if (canRenewCurrent) {
                      void launchCashfreeCheckout(`RENEW_PLAN:${plan.tier}`, {
                        intent: "RENEW_PLAN",
                        planTier: plan.tier,
                        billingCycle: subscription.billingCycle,
                      });
                      return;
                    }
                    if (cashfreeConfigured) {
                      void launchCashfreeCheckout(`CHANGE_PLAN:${plan.tier}`, {
                        intent: "CHANGE_PLAN",
                        planTier: plan.tier,
                        billingCycle: subscription.billingCycle,
                      });
                      return;
                    }
                    void runMutation(`CHANGE_PLAN:${plan.tier}`, {
                      action: "CHANGE_PLAN",
                      planTier: plan.tier,
                      billingCycle: subscription.billingCycle,
                    });
                  }}
                  className="w-full"
                >
                  {actionLabel}
                </Button>
              </Section>
            );
          })}

          {/* Franchise Enterprise Card */}
          <Section
            variant="card"
            className="p-4 sm:p-5 flex flex-col justify-between gap-4 bg-sunken/40"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-row font-semibold text-fg">Franchise</h3>
                  <p className="text-caption text-fg-3 mt-0.5">
                    Large library chains and 6+ branch networks.
                  </p>
                </div>
                <Badge variant="neutral" size="sm">
                  6+ Branches
                </Badge>
              </div>

              <div className="flex items-baseline gap-1.5 pt-1">
                <span className="text-figure font-semibold tracking-tight text-fg">
                  Custom
                </span>
                <span className="text-caption text-fg-3">annual quote</span>
              </div>

              <ul className="space-y-2 pt-2 border-t border-line text-caption text-fg-2">
                {[
                  "Unlimited seats across 6+ city branches",
                  "Custom domain / white-label public portals",
                  "Bulk Excel onboarding & dedicated SLA",
                  "Custom RBAC & consolidated GST reporting",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check
                      className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5"
                      strokeWidth={2}
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={!canManage || Boolean(busyAction)}
              onClick={() => setFranchiseOpen(true)}
              className="w-full"
            >
              <Sparkles className="w-4 h-4 text-accent" strokeWidth={1.75} />
              <span>
                {subscription.franchiseRequestedAt
                  ? "Update Quote Request"
                  : "Request Franchise Quote"}
              </span>
            </Button>
          </Section>
        </div>
      </section>

      {/* Optional Add-Ons */}
      <section aria-labelledby="addons-heading" className="space-y-3.5">
        <div>
          <h2
            id="addons-heading"
            className="text-section font-semibold text-fg tracking-tight"
          >
            Modular Add-Ons
          </h2>
          <p className="text-caption text-fg-3">
            Enable automation, hardware access, or migration packs whenever needed.
          </p>
        </div>

        <Section variant="bleed">
          <div className="divide-y divide-line">
            {/* Flexible Extra Seat Capacity Row (Min 10 seats, ₹10/seat/mo) */}
            {(() => {
              const currentExtraSeats = subscription.extraSeats ?? 0;
              const baseSeats = usage.baseMaxSeats ?? currentPlan.maxSeats;
              const minSeatPack = payload.extraSeatPricing?.minSeats ?? EXTRA_SEAT_MIN_COUNT;
              const stepSize = payload.extraSeatPricing?.stepSize ?? EXTRA_SEAT_STEP_SIZE;
              const perSeatMonthlyPaise =
                payload.extraSeatPricing?.monthlyPricePerSeatPaise ??
                EXTRA_SEAT_MONTHLY_PRICE_PAISE;
              const parsedDraft = extraSeatsDraft.trim() === "" ? 0 : Number(extraSeatsDraft);
              const isValidDraft =
                Number.isInteger(parsedDraft) &&
                (parsedDraft === 0 || (parsedDraft >= minSeatPack && parsedDraft <= 5000));
              const projectedTotalSeats =
                baseSeats + (isValidDraft ? parsedDraft : currentExtraSeats);
              const belowActiveFloor =
                isValidDraft && projectedTotalSeats < usage.activeSeatsCount;
              const changed = isValidDraft && parsedDraft !== currentExtraSeats;
              const isIncreasing = changed && parsedDraft > currentExtraSeats;
              const deltaSeats = Math.max(0, parsedDraft - currentExtraSeats);
              const cycleMultiplier = getBillingCycleMonths(subscription.billingCycle);
              const totalExtraMonthlyPaise =
                (isValidDraft ? parsedDraft : currentExtraSeats) * perSeatMonthlyPaise;
              const checkoutExtraChargePaise =
                deltaSeats * perSeatMonthlyPaise * cycleMultiplier;
              const isBusySeats = busyAction === "SET_EXTRA_SEATS";

              const stepExtraSeats = (dir: -1 | 1) => {
                const curr = Number.isInteger(parsedDraft) && parsedDraft >= 0 ? parsedDraft : 0;
                let next = curr + dir * stepSize;
                if (dir > 0 && curr < minSeatPack) next = minSeatPack;
                if (dir < 0 && next < minSeatPack) next = 0;
                setExtraSeatsDraft(String(Math.max(0, Math.min(5000, next))));
              };

              return (
                <div className="px-4 sm:px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-surface">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-tag bg-accent-soft border border-accent/20 flex items-center justify-center text-accent shrink-0 mt-0.5">
                      <LayoutGrid className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-row font-semibold text-fg">
                          Extra Seat Top-Up
                        </p>
                        <Badge
                          variant={currentExtraSeats > 0 ? "active" : "neutral"}
                          size="sm"
                        >
                          {currentExtraSeats > 0
                            ? `+${currentExtraSeats} Active`
                            : `Top-up (Min ${minSeatPack} seats)`}
                        </Badge>
                      </div>
                      <p className="text-caption text-fg-3">
                        Top up seats above {baseSeats} anytime as your hall grows. Starts at{" "}
                        {minSeatPack} seats for {formatWholeRupees(perSeatMonthlyPaise)}/seat per month.
                      </p>
                      {!isValidDraft ? (
                        <p className="text-caption text-bad">
                          Enter 0 to remove or at least {minSeatPack} extra seats.
                        </p>
                      ) : belowActiveFloor ? (
                        <p className="text-caption text-bad tabular-nums">
                          You currently have {usage.activeSeatsCount} active seats on the floor map.
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between lg:justify-end gap-3 shrink-0">
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="icon"
                        aria-label="Decrease extra seats"
                        disabled={
                          !canManage ||
                          Boolean(busyAction) ||
                          (Number.isFinite(parsedDraft) ? parsedDraft <= 0 : true)
                        }
                        onClick={() => stepExtraSeats(-1)}
                      >
                        <Minus className="w-4 h-4" />
                      </Button>
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          aria-label="Extra seats count"
                          disabled={!canManage || Boolean(busyAction)}
                          value={extraSeatsDraft}
                          onChange={(e) =>
                            setExtraSeatsDraft(e.target.value.replace(/\D/g, "").slice(0, 4))
                          }
                          className="w-24 min-h-9 sm:min-h-10 px-2.5 text-center font-semibold text-row tabular-nums rounded-control border border-line-strong bg-surface text-fg focus:outline-none focus:border-accent"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="icon"
                        aria-label="Increase extra seats"
                        disabled={!canManage || Boolean(busyAction)}
                        onClick={() => stepExtraSeats(1)}
                      >
                        <Plus className="w-4 h-4" />
                      </Button>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3">
                      <div className="sm:text-right">
                        <span className="text-sm font-semibold tabular-nums text-fg block">
                          {formatWholeRupees(totalExtraMonthlyPaise)}
                          <span className="text-caption font-normal text-fg-3 ml-1">
                            /mo
                          </span>
                        </span>
                        <span className="text-overline text-fg-3 tabular-nums block">
                          {isIncreasing && cashfreeConfigured
                            ? `Pay ${formatPaise(checkoutExtraChargePaise)} for +${deltaSeats} seats`
                            : `Total limit: ${projectedTotalSeats.toLocaleString("en-IN")} seats`}
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant={isIncreasing ? "primary" : "secondary"}
                        size="sm"
                        disabled={
                          !canManage ||
                          Boolean(busyAction) ||
                          !changed ||
                          belowActiveFloor
                        }
                        loading={isBusySeats}
                        onClick={() => {
                          if (!isValidDraft) return;
                          if (cashfreeConfigured && isIncreasing) {
                            void launchCashfreeCheckout("SET_EXTRA_SEATS", {
                              intent: "SET_EXTRA_SEATS",
                              extraSeats: parsedDraft,
                            });
                            return;
                          }
                          void runMutation("SET_EXTRA_SEATS", {
                            action: "SET_EXTRA_SEATS",
                            extraSeats: parsedDraft,
                          });
                        }}
                      >
                        {isIncreasing
                          ? cashfreeConfigured
                            ? "Pay & Top Up"
                            : "Top Up Seats"
                          : "Update Top-Up"}
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {addonsCatalog.map((addon) => {
              const Icon = ADDON_ICONS[addon.id] ?? Building2;
              const isEnabled = subscription.addons.includes(addon.id);
              const isBusy = busyAction === `TOGGLE_ADDON:${addon.id}`;

              return (
                <div
                  key={addon.id}
                  className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-tag bg-sunken border border-line flex items-center justify-center text-accent shrink-0 mt-0.5">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-row font-semibold text-fg">
                          {addon.name}
                        </p>
                        <Badge variant={isEnabled ? "active" : "neutral"} size="sm">
                          {isEnabled ? "Enabled" : "Optional"}
                        </Badge>
                      </div>
                      <p className="text-caption text-fg-3 mt-0.5">
                        {addon.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="sm:text-right">
                      <span className="text-sm font-semibold tabular-nums text-fg block">
                        {formatWholeRupees(addon.pricePaise)}
                        <span className="text-caption font-normal text-fg-3 ml-1">
                          {addon.billingKind === "ONE_TIME" ? "one-time" : "/mo"}
                        </span>
                      </span>
                      {!isEnabled && (
                        <span className="text-overline text-fg-3 tabular-nums block">
                          {(() => {
                            const mult =
                              addon.billingKind === "MONTHLY"
                                ? getBillingCycleMonths(subscription.billingCycle)
                                : 1;
                            const suffix =
                              addon.billingKind === "MONTHLY"
                                ? getBillingCycleShortSuffix(subscription.billingCycle)
                                : "";
                            const totalInclusive = addon.pricePaise * mult;
                            return mult > 1
                              ? `${formatPaise(totalInclusive)}${suffix} incl. all taxes`
                              : `${formatPaise(totalInclusive)} incl. all taxes`;
                          })()}
                        </span>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant={isEnabled ? "secondary" : "primary"}
                      size="sm"
                      aria-pressed={isEnabled}
                      disabled={!canManage || Boolean(busyAction)}
                      loading={isBusy}
                      onClick={() => {
                        if (cashfreeConfigured && !isEnabled) {
                          void launchCashfreeCheckout(`TOGGLE_ADDON:${addon.id}`, {
                            intent: "ENABLE_ADDON",
                            addonId: addon.id,
                          });
                          return;
                        }
                        void runMutation(`TOGGLE_ADDON:${addon.id}`, {
                          action: "TOGGLE_ADDON",
                          addonId: addon.id,
                          enabled: !isEnabled,
                        });
                      }}
                    >
                      {isEnabled ? "Disable" : "Enable"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Section>
      </section>

      {/* Bottom Pair: GST Billing Profile & Billing Invoices */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-labelledby="billing-profile-heading"
          className="lg:col-span-5 space-y-3.5"
        >
          <h2
            id="billing-profile-heading"
            className="text-section font-semibold text-fg tracking-tight"
          >
            Billing &amp; GST Details
          </h2>

          <Section variant="card" className="p-4 sm:p-5">
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void runMutation("UPDATE_BILLING_PROFILE", {
                  action: "UPDATE_BILLING_PROFILE",
                  legalName,
                  gstin,
                  billingState,
                  billingEmail,
                });
              }}
            >
              <TextField
                label="Legal Entity Name"
                value={legalName}
                disabled={!canManage}
                required
                onChange={(e) => {
                  setLegalName(e.target.value);
                  setProfileDirty(true);
                }}
              />
              <TextField
                label="GSTIN (Optional)"
                hint="15-character GSTIN for B2B tax credit on invoices"
                value={gstin}
                disabled={!canManage}
                placeholder="27AAACA1234A1Z5"
                onChange={(e) => {
                  const next = e.target.value.toUpperCase();
                  setGstin(next);
                  const inferredState = extractGstStateCode(next);
                  if (inferredState) setBillingState(inferredState);
                  setProfileDirty(true);
                }}
              />
              <div>
                <label className="block text-caption font-semibold text-fg-2 mb-1">
                  Billing State (Place of Supply)
                </label>
                <SelectDropdown
                  className="w-full"
                  value={billingState}
                  disabled={!canManage}
                  onChange={(e) => {
                    setBillingState(e.target.value);
                    setProfileDirty(true);
                  }}
                  options={[
                    { value: "", label: "Select State / UT (default Maharashtra)" },
                    ...Object.entries(INDIAN_GST_STATE_CODES).map(([code, name]) => ({
                      value: code,
                      label: `${code} — ${name}`,
                    })),
                  ]}
                />
              </div>
              <TextField
                label="Billing Email"
                type="email"
                inputMode="email"
                value={billingEmail}
                disabled={!canManage}
                placeholder="accounts@library.in"
                onChange={(e) => {
                  setBillingEmail(e.target.value);
                  setProfileDirty(true);
                }}
              />
              {canManage && (
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  loading={busyAction === "UPDATE_BILLING_PROFILE"}
                  disabled={Boolean(busyAction) || !profileDirty}
                  className="w-full sm:w-auto"
                >
                  <CreditCard className="w-4 h-4" strokeWidth={1.75} />
                  <span>Save Billing Details</span>
                </Button>
              )}
            </form>
          </Section>
        </section>

        <section
          aria-labelledby="invoices-heading"
          className="lg:col-span-7 space-y-3.5"
        >
          <h2
            id="invoices-heading"
            className="text-section font-semibold text-fg tracking-tight"
          >
            Billing History &amp; Invoices
          </h2>

          <Section variant="bleed">
            {invoices.length === 0 ? (
              <div className="p-6 text-center text-caption text-fg-3">
                No invoices generated yet.
              </div>
            ) : (
              <div className="divide-y divide-line">
                {invoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-surface"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-secondary font-semibold text-fg">
                          {inv.invoiceNo}
                        </span>
                        <Badge
                          variant={inv.status === "PAID" ? "active" : "expiring"}
                          size="sm"
                        >
                          {inv.status}
                        </Badge>
                      </div>
                      <p className="text-caption text-fg-3 mt-0.5 tabular-nums">
                        {inv.periodLabel} ({formatShortDate(inv.issuedDate, todayIso)})
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-semibold tabular-nums text-fg">
                        {formatPaise(inv.totalPaise)}
                      </span>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setSelectedInvoice(inv)}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Invoice</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </section>
      </div>

      {/* Cancel Subscription Confirmation Sheet */}
      <Sheet
        open={confirmCancelOpen}
        onClose={() => setConfirmCancelOpen(false)}
        title="Schedule Plan Cancellation"
        subtitle="Your workspace stays fully active through the end of the current billing cycle."
        size="sm"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setConfirmCancelOpen(false)}
            >
              Keep Plan
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              loading={busyAction === "CANCEL_SUBSCRIPTION"}
              onClick={() =>
                void runMutation(
                  "CANCEL_SUBSCRIPTION",
                  { action: "CANCEL_SUBSCRIPTION" },
                  { closeModals: true }
                )
              }
            >
              Confirm Cancellation
            </Button>
          </div>
        }
      >
        <p className="text-secondary text-fg-2 leading-relaxed">
          Auto-renewal will turn off and no further charges will occur after{" "}
          <span className="font-semibold text-fg tabular-nums">
            {formatShortDate(subscription.renewalDateIso, todayIso)}
          </span>
          . Student records and ledgers remain safely preserved.
        </p>
      </Sheet>

      {/* Franchise Quote Sheet */}
      <Sheet
        open={franchiseOpen}
        onClose={() => setFranchiseOpen(false)}
        title="Request Franchise Quote"
        subtitle="Tailored annual pricing for 6+ branches, custom domain, and bulk onboarding."
        size="md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setFranchiseOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={busyAction === "REQUEST_FRANCHISE"}
              onClick={() =>
                void runMutation(
                  "REQUEST_FRANCHISE",
                  { action: "REQUEST_FRANCHISE", note: franchiseNote },
                  { closeModals: true }
                )
              }
            >
              Submit Request
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <TextField
            label="Branches & Requirements Note"
            hint="Share planned branch count, seat capacity, or custom domain needs"
            placeholder="e.g. 8 city branches across Pune, ~1,600 desks"
            value={franchiseNote}
            onChange={(e) => setFranchiseNote(e.target.value)}
          />
        </div>
      </Sheet>

      {/* Printable Invoice Sheet */}
      <Sheet
        open={Boolean(selectedInvoice)}
        onClose={() => setSelectedInvoice(null)}
        title={selectedInvoice ? `Invoice ${selectedInvoice.invoiceNo}` : "Invoice"}
        subtitle={
          selectedInvoice
            ? `Issued ${formatShortDate(selectedInvoice.issuedDate, todayIso)}`
            : undefined
        }
        size="md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setSelectedInvoice(null)}
            >
              Close
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                if (typeof window !== "undefined") window.print();
              }}
            >
              <Printer className="w-4 h-4" />
              <span>Print Invoice</span>
            </Button>
          </div>
        }
      >
        {selectedInvoice && (() => {
          const customerStateCode =
            subscription.billingProfile?.billingState ||
            extractGstStateCode(subscription.billingProfile?.gstin) ||
            DEFAULT_SUPPLIER_STATE_CODE;
          const invoiceTax = computeGstBreakupPaise({
            grossTotalPaise: selectedInvoice.totalPaise,
            gstin: "STUDYSPACE_SAAS",
            gstRatePercent: 18,
            sacCode: SAAS_SAC_CODE,
            supplierStateCode: DEFAULT_SUPPLIER_STATE_CODE,
            recipientStateCode: customerStateCode,
            recipientGstin: subscription.billingProfile?.gstin,
          });
          return (
          <div className="space-y-4 text-secondary">
            <div className="p-3.5 rounded-control bg-sunken border border-line flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-overline uppercase tracking-wider font-semibold text-accent">
                  Tax Invoice (Rule 46 CGST)
                </p>
                <p className="font-semibold text-fg">StudySpace Platform SaaS</p>
                <p className="font-mono text-caption text-fg-3">
                  SAC {invoiceTax.sacCode} | Reverse Charge: No
                </p>
              </div>
              <div className="text-right text-caption">
                <p className="text-fg-3">Place of Supply</p>
                <p className="font-medium text-fg">{invoiceTax.placeOfSupply}</p>
              </div>
            </div>

            <div className="p-3.5 rounded-control bg-sunken border border-line space-y-1">
              <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
                Billed To
              </p>
              <p className="font-semibold text-fg">
                {subscription.billingProfile?.legalName || payload.tenant.name}
              </p>
              {subscription.billingProfile?.gstin && (
                <p className="font-mono text-caption text-fg-2">
                  GSTIN: {subscription.billingProfile.gstin}
                </p>
              )}
              {subscription.billingProfile?.billingEmail && (
                <p className="text-caption text-fg-3">
                  {subscription.billingProfile.billingEmail}
                </p>
              )}
            </div>

            <div className="divide-y divide-line border border-line rounded-control">
              <div className="px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-fg-2">Plan / Period</span>
                <span className="font-semibold text-fg">
                  {selectedInvoice.periodLabel}
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-fg-2">Taxable Value</span>
                <span className="tabular-nums font-medium text-fg">
                  {formatPaise(invoiceTax.taxableValuePaise)}
                </span>
              </div>
              {invoiceTax.supplyType === "INTER_STATE" ? (
                <div className="px-3.5 py-2.5 flex items-center justify-between">
                  <span className="text-fg-2">IGST ({invoiceTax.igstRatePercent}%)</span>
                  <span className="tabular-nums font-medium text-fg">
                    {formatPaise(invoiceTax.igstPaise)}
                  </span>
                </div>
              ) : (
                <>
                  <div className="px-3.5 py-2.5 flex items-center justify-between">
                    <span className="text-fg-2">CGST ({invoiceTax.cgstRatePercent}%)</span>
                    <span className="tabular-nums font-medium text-fg">
                      {formatPaise(invoiceTax.cgstPaise)}
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between">
                    <span className="text-fg-2">SGST ({invoiceTax.sgstRatePercent}%)</span>
                    <span className="tabular-nums font-medium text-fg">
                      {formatPaise(invoiceTax.sgstPaise)}
                    </span>
                  </div>
                </>
              )}
              <div className="px-3.5 py-2.5 flex items-center justify-between bg-sunken/50">
                <span className="font-semibold text-fg">Total Paid</span>
                <span className="tabular-nums font-semibold text-fg">
                  {formatPaise(selectedInvoice.totalPaise)}
                </span>
              </div>
            </div>

            {selectedInvoice.paymentRef && (
              <p className="text-caption text-fg-3 font-mono">
                Reference: {selectedInvoice.paymentRef}
              </p>
            )}
          </div>
          );
        })()}
      </Sheet>
    </div>
  );
}
