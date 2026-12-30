"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { Section } from "@/components/ui/Section";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { SummaryBar, type SummaryBarTone } from "@/components/ui/SummaryBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import type { DashboardPayload, FocusItem } from "@/lib/domain/dashboard-engine";
import { DashboardTrendChart } from "@/components/dashboard/DashboardTrendChart";
import { SetupChecklistPanel } from "@/components/dashboard/SetupChecklistPanel";
import { ActionInboxSection } from "@/components/dashboard/ActionInboxSection";
import { LiveNowSection } from "@/components/dashboard/LiveNowSection";
import { TodayRegisterCard } from "@/components/dashboard/TodayRegisterCard";
import { RecentActivitySection } from "@/components/dashboard/RecentActivitySection";
import { AdmissionActionMenu } from "@/components/admissions/AdmissionActionMenu";
import {
  buildDashboardClientCacheKey,
  consumePrewarmedDashboard,
  getCachedDashboardPayload,
  setCachedDashboardPayload,
} from "@/lib/dashboard-client-cache";

const CollectDueSheet = dynamic(
  () =>
    import("@/components/dashboard/DashboardSheets").then((m) => m.CollectDueSheet),
  { ssr: false }
);
const CustomizeTilesDrawer = dynamic(
  () =>
    import("@/components/dashboard/DashboardSheets").then(
      (m) => m.CustomizeTilesDrawer
    ),
  { ssr: false }
);
const FocusAllDrawer = dynamic(
  () =>
    import("@/components/dashboard/DashboardSheets").then((m) => m.FocusAllDrawer),
  { ssr: false }
);
const OverstayCheckOutSheet = dynamic(
  () =>
    import("@/components/dashboard/DashboardSheets").then(
      (m) => m.OverstayCheckOutSheet
    ),
  { ssr: false }
);
const QuickActionsSheet = dynamic(
  () =>
    import("@/components/dashboard/DashboardSheets").then(
      (m) => m.QuickActionsSheet
    ),
  { ssr: false }
);
const SelfAdmissionShareDrawer = dynamic(
  () =>
    import("@/components/admissions/SelfAdmissionShareDrawer").then(
      (m) => m.SelfAdmissionShareDrawer
    ),
  { ssr: false }
);
import { formatPaise, rupeesToPaise } from "@/lib/money";
import type {
  DashboardRange,
  DashboardTileId,
  FocusRuleId,
  PaymentMethod,
} from "@/types";

function formatRelativeAge(fetchedAtMs: number | null, nowMs: number): string {
  if (!fetchedAtMs) return "Updating";
  const diffSec = Math.max(0, Math.floor((nowMs - fetchedAtMs) / 1000));
  if (diffSec < 60) return "Updated just now";
  const mins = Math.floor(diffSec / 60);
  if (mins === 1) return "Updated 1 min ago";
  if (mins < 60) return `Updated ${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  return `Updated ${hrs}h ago`;
}

function getGreetingByIstHour(nowMs: number): string {
  const ist = new Date(nowMs + 330 * 60_000);
  const h = ist.getUTCHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function formatIstHeaderDate(nowMs: number): string {
  const ist = new Date(nowMs + 330 * 60_000);
  return ist.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
}

function DotDivider() {
  return (
    <span
      aria-hidden="true"
      className="inline-block w-1 h-1 rounded-full bg-line-strong shrink-0"
    />
  );
}

function mapSummaryTone(
  tone: "default" | "ok" | "warn" | "bad" | "neutral"
): SummaryBarTone {
  if (tone === "ok" || tone === "warn" || tone === "bad") return tone;
  return "default";
}

function DashboardSkeleton() {
  return (
    <div
      data-testid="loading-skeleton"
      aria-busy="true"
      className="space-y-6 sm:space-y-8 lg:space-y-9 animate-pulse motion-reduce:animate-none"
    >
      <div className="space-y-2 pb-4 border-b border-line">
        <div className="h-7 w-52 rounded-control bg-sunken" />
        <div className="h-4 w-64 rounded-tag bg-sunken" />
      </div>
      <div className="-mx-4 sm:mx-0 rounded-none sm:rounded-container border-y sm:border border-line bg-surface p-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2">
            <div className="h-3 w-20 bg-sunken rounded-tag" />
            <div className="h-7 w-24 bg-sunken rounded-control" />
            <div className="h-3 w-16 bg-sunken rounded-tag" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-7 lg:gap-8">
        <div className="lg:col-span-7 space-y-6 sm:space-y-7 lg:space-y-8">
          <div className="h-56 rounded-container border border-line bg-surface p-5 space-y-3">
            <div className="h-4 w-36 bg-sunken rounded-tag" />
            <div className="h-12 bg-sunken rounded-control" />
            <div className="h-12 bg-sunken rounded-control" />
          </div>
          <div className="h-52 rounded-container border border-line bg-surface p-5 space-y-3">
            <div className="h-6 w-28 bg-sunken rounded-tag" />
            <div className="h-2.5 w-full bg-sunken rounded-full" />
            <div className="h-10 w-full bg-sunken rounded-control" />
          </div>
        </div>
        <div className="lg:col-span-5 space-y-6 sm:space-y-7 lg:space-y-8">
          <div className="h-56 rounded-container border border-line bg-surface p-5" />
          <div className="h-32 rounded-container border border-line bg-surface p-5" />
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const {
    students,
    activeSessions,
    currentTenantId,
    currentBranchId,
    currentRole,
    isAuthReady,
    sessionUser,
    recordPayment,
    checkOutStudent,
    retryHydration,
    showToast,
  } = useStudySpace();

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";

  const initialCacheKey = buildDashboardClientCacheKey({
    tenantId: currentTenantId,
    branchId: currentBranchId,
    role: currentRole,
    userId: sessionUser?.id,
    range: undefined,
    trendMetric: undefined,
  });
  const initialCached =
    authReady && !isPlatformAdmin
      ? getCachedDashboardPayload(initialCacheKey)
      : null;

  const [dashboard, setDashboard] = useState<DashboardPayload | null>(
    () => initialCached?.payload ?? null
  );
  const [isLoading, setIsLoading] = useState(() => !initialCached);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [fetchedAtMs, setFetchedAtMs] = useState<number | null>(
    () => initialCached?.fetchedAtMs ?? null
  );
  const [clockMs, setClockMs] = useState<number>(() => Date.now());

  const [selectedRange, setSelectedRange] = useState<DashboardRange | undefined>(undefined);
  const [trendMetric, setTrendMetric] = useState<"attendance" | "collection" | undefined>(undefined);
  const [showShareLinkDrawer, setShowShareLinkDrawer] = useState(false);
  const [appSummary, setAppSummary] = useState<{
    enabled: boolean;
    totalStudents: number;
    activatedCount: number;
    signedIn7dCount: number;
    pendingRequestsCount: number;
  } | null>(() => initialCached?.payload.appSummary ?? null);

  const [openMenuRule, setOpenMenuRule] = useState<FocusRuleId | null>(null);
  const [showCustomizeTiles, setShowCustomizeTiles] = useState(false);
  const [showAllFocus, setShowAllFocus] = useState(false);
  const [showCollectSheet, setShowCollectSheet] = useState(false);
  const [showOverstaySheet, setShowOverstaySheet] = useState(false);
  const [showQuickActions, setShowQuickActions] = useState(false);

  const mountedRef = useRef(true);
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const fetchedAtMsRef = useRef<number | null>(initialCached?.fetchedAtMs ?? null);
  const hasDashboardRef = useRef(false);
  hasDashboardRef.current = Boolean(dashboard);
  const prevScopeRef = useRef({ tenantId: currentTenantId, role: currentRole });
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortControllerRef.current?.abort();
    };
  }, []);

  const fetchDashboard = useCallback(
    async (opts?: {
      silent?: boolean;
      rangeOverride?: DashboardRange;
      trendOverride?: "attendance" | "collection";
    }) => {
      const reqSeq = ++requestSeqRef.current;
      const r = opts?.rangeOverride ?? selectedRange;
      const tm = opts?.trendOverride ?? trendMetric;
      const targetCacheKey = buildDashboardClientCacheKey({
        tenantId: currentTenantId,
        branchId: currentBranchId,
        role: currentRole,
        userId: sessionUser?.id,
        range: r,
        trendMetric: tm,
      });

      if (!opts?.silent) {
        setIsLoading((prev) => (hasDashboardRef.current ? prev : true));
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const query = new URLSearchParams();
      if (currentBranchId && currentBranchId !== "ALL") {
        query.set("branchId", currentBranchId);
      }
      if (r) query.set("range", r);
      if (tm) query.set("trendMetric", tm);
      const qs = query.toString();
      const dashboardUrl = qs ? `/api/dashboard?${qs}` : "/api/dashboard";

      try {
        let payload: DashboardPayload | null = null;
        const canUseTestHeaders =
          process.env.NODE_ENV === "test" && !sessionUser?.authenticatedByCookie;

        if (!canUseTestHeaders) {
          const prewarmed = consumePrewarmedDashboard(currentBranchId, r, tm);
          if (prewarmed) {
            payload = await prewarmed;
          }
        }

        if (!payload) {
          const headers: Record<string, string> | undefined = canUseTestHeaders
            ? {
                "x-tenant-id": currentTenantId,
                "x-user-role": currentRole,
                ...(sessionUser?.id ? { "x-user-id": sessionUser.id } : {}),
              }
            : undefined;

          const res = await fetch(dashboardUrl, {
            cache: "no-store",
            signal: controller.signal,
            ...(headers ? { headers } : {}),
          });
          if (!res.ok) {
            const errBody = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(errBody.error || `HTTP ${res.status}`);
          }
          payload = (await res.json()) as DashboardPayload;
        }

        if (
          !payload ||
          !Array.isArray(payload.focus) ||
          !payload.live ||
          !Array.isArray(payload.snoozedOrDismissedRules)
        ) {
          throw new Error("Invalid dashboard response shape");
        }
        if (!mountedRef.current || reqSeq !== requestSeqRef.current) return;
        setDashboard(payload);
        setRefreshError(null);
        const now = Date.now();
        fetchedAtMsRef.current = now;
        setFetchedAtMs(now);
        setClockMs(now);
        if (payload.appSummary) {
          setAppSummary(payload.appSummary);
        }
        setCachedDashboardPayload(targetCacheKey, payload, now);
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        if (!mountedRef.current || reqSeq !== requestSeqRef.current) return;
        setRefreshError((err as Error).message || "Could not refresh live data.");
      } finally {
        if (mountedRef.current && reqSeq === requestSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [
      currentBranchId,
      selectedRange,
      trendMetric,
      currentTenantId,
      currentRole,
      sessionUser?.authenticatedByCookie,
      sessionUser?.id,
    ]
  );

  useEffect(() => {
    if (!authReady || isPlatformAdmin) return;
    const scopeChanged =
      prevScopeRef.current.tenantId !== currentTenantId ||
      prevScopeRef.current.role !== currentRole;
    prevScopeRef.current = { tenantId: currentTenantId, role: currentRole };
    const cached = getCachedDashboardPayload(
      buildDashboardClientCacheKey({
        tenantId: currentTenantId,
        branchId: currentBranchId,
        role: currentRole,
        userId: sessionUser?.id,
        range: selectedRange,
        trendMetric,
      })
    );
    if (cached) {
      setDashboard(cached.payload);
      setFetchedAtMs(cached.fetchedAtMs);
      fetchedAtMsRef.current = cached.fetchedAtMs;
      if (cached.payload.appSummary) setAppSummary(cached.payload.appSummary);
      setIsLoading(false);
      void fetchDashboard({ silent: true });
      return;
    }
    if (scopeChanged) {
      setDashboard(null);
      setIsLoading(true);
    }
    void fetchDashboard();
  }, [authReady, isPlatformAdmin, currentBranchId, currentRole, currentTenantId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!authReady || isPlatformAdmin) return;
    const tickClock = setInterval(() => {
      setClockMs(Date.now());
    }, 15_000);

    const poll = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void fetchDashboard({ silent: true });
      }
    }, 60_000);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        if (fetchedAtMsRef.current && Date.now() - fetchedAtMsRef.current < 15_000) {
          return;
        }
        void fetchDashboard({ silent: true });
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      clearInterval(tickClock);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [authReady, isPlatformAdmin, fetchDashboard]);

  useEffect(() => {
    if (!openMenuRule) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenuRule(null);
    };
    const onClick = () => setOpenMenuRule(null);
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onClick);
    };
  }, [openMenuRule]);

  const quickActions = dashboard?.quickActions ?? [];
  useRegisterMobileActions(
    {
      fab: { hidden: true, label: "Quick actions" },
    },
    [quickActions.length]
  );

  const trackFocusEvent = async (
    ruleId: FocusRuleId,
    eventType: "VIEWED" | "ACTIONED",
    countAtTime: number
  ) => {
    try {
      await fetch("/api/dashboard/focus-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ruleId,
          eventType,
          countAtTime,
          branchId: dashboard?.branchId,
        }),
      });
    } catch {
      // non-blocking telemetry
    }
  };

  const studentsWithDues = useMemo(
    () =>
      students.filter((s) => {
        const m = s.activeMembership;
        if (!m) return false;
        const duePaise = m.balanceDuePaise ?? rupeesToPaise(m.balanceDue || 0);
        return duePaise > 0;
      }),
    [students]
  );

  const handleRunFocusAction = (item: FocusItem) => {
    void trackFocusEvent(item.rule, "ACTIONED", item.count);
    if (item.actionKind === "collect_dues" && studentsWithDues.length > 0) {
      setShowCollectSheet(true);
      return;
    }
    if (item.actionKind === "check_out" && activeSessions.length > 0) {
      setShowOverstaySheet(true);
      return;
    }
    router.push(item.link);
  };

  const handleSnoozeOrDismiss = async (
    ruleId: FocusRuleId,
    mode: "snooze1" | "snooze7" | "dismiss",
    countAtTime: number
  ) => {
    setOpenMenuRule(null);
    try {
      const res = await fetch("/api/dashboard/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "dismiss"
            ? { action: "dismiss_rule", ruleId, branchId: dashboard?.branchId, countAtTime }
            : {
                action: "snooze_rule",
                ruleId,
                days: mode === "snooze7" ? 7 : 1,
                branchId: dashboard?.branchId,
                countAtTime,
              }
        ),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        showToast(d.error || "Could not update focus item.", "error");
        return;
      }
      showToast(
        mode === "dismiss"
          ? "Suggestion dismissed."
          : `Snoozed for ${mode === "snooze7" ? "7 days" : "1 day"}.`,
        "info"
      );
      await fetchDashboard({ silent: true });
    } catch {
      showToast("Network error while saving preference.", "error");
    }
  };

  const handleRestoreRule = async (ruleId: FocusRuleId) => {
    try {
      const res = await fetch("/api/dashboard/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore_rule", ruleId }),
      });
      if (res.ok) {
        await fetchDashboard({ silent: true });
        showToast("Focus rule restored.", "success");
      }
    } catch {
      showToast("Could not restore rule.", "error");
    }
  };

  const handleSaveTiles = async (tileIds: DashboardTileId[]) => {
    const res = await fetch("/api/dashboard/preferences", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_tiles", tileIds }),
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      showToast(d.error || "Failed to save tile layout.", "error");
      return;
    }
    showToast("Dashboard metrics updated.", "success");
    await fetchDashboard({ silent: true });
  };

  const handleRangeChange = async (nextRange: DashboardRange) => {
    setSelectedRange(nextRange);
    if (!dashboard?.rangeSnapshots?.[nextRange]) {
      void fetchDashboard({ silent: true, rangeOverride: nextRange });
    }
    try {
      await fetch("/api/dashboard/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_range", range: nextRange }),
      });
    } catch {
      // keep local selection even if offline
    }
  };

  const handleSubmitDuePayment = async (params: {
    studentId: string;
    amountRupees: number;
    method: PaymentMethod;
  }): Promise<boolean> => {
    const res = await recordPayment(params.studentId, params.amountRupees, params.method);
    if (!res.success) {
      showToast(res.message || "Payment recording failed.", "error");
      return false;
    }
    showToast(`Recorded ₹${params.amountRupees.toLocaleString("en-IN")} payment.`, "success");
    await Promise.all([fetchDashboard({ silent: true }), retryHydration()]);
    return true;
  };

  const handleQuickCheckOut = async (studentId: string) => {
    const res = await checkOutStudent(studentId);
    showToast(res.message, res.success ? "success" : "error");
    if (res.success) {
      await Promise.all([fetchDashboard({ silent: true }), retryHydration()]);
    }
  };

  if (!authReady) {
    return <DashboardSkeleton />;
  }

  if (isPlatformAdmin) {
    return (
      <AccessRestrictedCard
        title="Platform Admin Console Scope"
        description="Platform Admin accounts manage SaaS tenants from the Platform Console rather than an individual library branch."
        backHref="/admin"
        backLabel="Back to Platform Console"
      />
    );
  }

  if (isLoading && !dashboard) {
    return <DashboardSkeleton />;
  }

  if (!dashboard) {
    return (
      <Section variant="bleed">
        <div className="p-5 bg-bad-tint flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-bad">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{refreshError || "Unable to load dashboard right now."}</span>
          </div>
          <Button variant="danger" size="sm" onClick={() => void fetchDashboard()}>
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      </Section>
    );
  }

  const firstName = (sessionUser?.fullName || "Owner").split(/\s+/)[0];
  const greeting = `${getGreetingByIstHour(clockMs)}, ${firstName}`;
  const headerDate = formatIstHeaderDate(clockMs);
  const updatedText = formatRelativeAge(fetchedAtMs, clockMs);

  const canCreateAdmission = quickActions.some((a) => a.id === "add_student");
  const activeRange: DashboardRange = selectedRange ?? dashboard.range;
  const activeRangeSnapshot = dashboard.rangeSnapshots?.[activeRange];
  const displayedTiles = activeRangeSnapshot?.tiles ?? dashboard.tiles;
  const displayedTrend = dashboard.trend
    ? {
        ...dashboard.trend,
        metric: trendMetric ?? dashboard.trend.metric,
        points: activeRangeSnapshot?.trendPoints ?? dashboard.trend.points,
      }
    : undefined;
  const hasMonthEndAgeing = Boolean(
    dashboard.permissions.canViewFinancials && dashboard.monthEndSummary
  );
  const hasActivity = Boolean(dashboard.activity && dashboard.activity.length > 0);
  const hasAppSummary = Boolean(
    appSummary && (appSummary.enabled || appSummary.pendingRequestsCount > 0)
  );

  return (
    <div className="space-y-6 sm:space-y-8 lg:space-y-9">
      {/* Tier 1: Calm Editorial Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-0.5 pb-4 border-b border-line">
        <div className="min-w-0">
          <h1 className="font-display text-page-title sm:text-wizard font-extrabold tracking-tight text-ink truncate">
            {greeting}
          </h1>
          <div className="text-caption sm:text-secondary text-ink-3 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5 sm:mt-1">
            <span>{headerDate}</span>
            <span className="inline-flex items-center gap-2 min-w-0">
              <DotDivider />
              <span className="text-ink-2 font-medium truncate">
                {dashboard.branchName}
              </span>
            </span>
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
              <DotDivider />
              <span>{updatedText}</span>
            </span>
          </div>
        </div>

        <div
          data-guide="dashboard-quick-actions"
          className="flex flex-wrap items-center gap-2 shrink-0"
        >
          {refreshError && (
            <Button
              variant="danger-outline"
              size="md"
              onClick={() => void fetchDashboard()}
              className="whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </Button>
          )}

          {dashboard.setupChecklist?.isDismissed &&
            dashboard.setupChecklist.roleMode === "OWNER" && (
              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  void fetch("/api/onboarding/state", {
                    method: "PATCH",
                    headers: {
                      "Content-Type": "application/json",
                      "x-tenant-id": currentTenantId,
                      "x-user-role": currentRole,
                    },
                    body: JSON.stringify({ reopenChecklist: true }),
                  }).then(() => fetchDashboard());
                }}
                className="whitespace-nowrap shrink-0"
              >
                <span className="tabular-nums">
                  Setup {dashboard.setupChecklist.percentComplete}%
                </span>
              </Button>
            )}

          {quickActions.length > 0 && (
            <Button
              variant="secondary"
              size="md"
              onClick={() => setShowQuickActions(true)}
              className="hidden lg:inline-flex whitespace-nowrap shrink-0"
            >
              {!canCreateAdmission && (
                <Plus className="w-4 h-4 text-accent" strokeWidth={1.75} />
              )}
              <span>Quick actions</span>
            </Button>
          )}

          {canCreateAdmission && (
            <AdmissionActionMenu
              onSendSelfJoinLink={() => setShowShareLinkDrawer(true)}
              className="whitespace-nowrap shrink-0"
            />
          )}
        </div>
      </header>

      {/* Setup Guidance (Slim 1-row bar for launched libraries; 3-step launch card only when incomplete) */}
      {dashboard.setupChecklist && (
        <SetupChecklistPanel
          checklist={dashboard.setupChecklist}
          tenantId={currentTenantId}
          userRole={currentRole}
          onRefreshDashboard={() => fetchDashboard()}
        />
      )}

      {/* Tier 2: Full-Width Overview KPI Strip */}
      {displayedTiles && displayedTiles.length > 0 && (
        <section aria-labelledby="key-numbers-heading" className="space-y-3.5 sm:space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="key-numbers-heading"
              className="font-display text-section font-bold text-fg tracking-tight"
            >
              Key numbers
            </h2>

            <div className="flex items-center gap-2">
              <SegmentedControl
                ariaLabel="Date range"
                value={activeRange}
                onChange={(r) => void handleRangeChange(r)}
                options={[
                  { value: "today", label: "Today" },
                  { value: "7d", label: "7D" },
                  { value: "30d", label: "30D" },
                ]}
              />

              {dashboard.availableTileIds &&
                dashboard.availableTileIds.length > 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowCustomizeTiles(true)}
                    aria-label="Customize key numbers tiles"
                    className="!rounded-tag !min-h-11 lg:!min-h-9 shrink-0"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-fg-2" strokeWidth={1.75} />
                    <span>Edit</span>
                  </Button>
                )}
            </div>
          </div>

          <SummaryBar
            items={displayedTiles.map((tile) => ({
              label: tile.label,
              value:
                tile.kind === "money"
                  ? formatPaise(tile.value)
                  : tile.kind === "percent"
                    ? `${tile.value}%`
                    : tile.value.toLocaleString("en-IN"),
              subLabel: tile.subLabel,
              tone: mapSummaryTone(tile.tone),
              href: tile.link,
            }))}
          />
        </section>
      )}

      {/* Tier 3: Primary Operational Workspace (7 / 5 Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-7 lg:gap-8 items-start">
        {/* Left Main Stream: Unified Action Inbox + Live floor capacity */}
        <div className="lg:col-span-7 space-y-6 sm:space-y-7 lg:space-y-8">
          <ActionInboxSection
            focusItems={dashboard.focus}
            allFocusItems={dashboard.allFocus}
            upcomingItems={dashboard.upcoming}
            pendingAdmissionsCount={dashboard.pendingAdmissionsCount}
            pendingRequestsCount={appSummary?.pendingRequestsCount}
            hasHiddenRules={(dashboard.snoozedOrDismissedRules ?? []).length > 0}
            openMenuRule={openMenuRule}
            onToggleMenu={(rule) =>
              setOpenMenuRule((prev) => (prev === rule ? null : rule))
            }
            onRunAction={handleRunFocusAction}
            onSnoozeOrDismiss={(ruleId, mode, count) =>
              void handleSnoozeOrDismiss(ruleId, mode, count)
            }
            onOpenSeeAll={() => setShowAllFocus(true)}
          />

          {/* Live now: Floor Capacity + Shift Grid */}
          <LiveNowSection
            live={dashboard.live}
            attendanceEnabled={dashboard.modules?.attendance !== false}
            updatedText={updatedText}
            refreshError={Boolean(refreshError)}
            onRetryRefresh={() => void fetchDashboard()}
            onOpenOverstay={() => setShowOverstaySheet(true)}
          />
        </div>

        {/* Right Supporting Rail: Trend Chart + Today's Register (Owner) */}
        <div className="lg:col-span-5 space-y-6 sm:space-y-7 lg:space-y-8">
          {displayedTrend && (
            <DashboardTrendChart
              trend={displayedTrend}
              onChangeMetric={(metric) => setTrendMetric(metric)}
            />
          )}

          {dashboard.permissions.canViewFinancials && dashboard.todaySummary && (
            <TodayRegisterCard
              totalCollectionPaise={dashboard.todaySummary.totalCollectionPaise}
              cashPaise={dashboard.todaySummary.cashPaise}
              upiPaise={dashboard.todaySummary.upiPaise}
              cardPaise={dashboard.todaySummary.cardPaise}
              bankPaise={dashboard.todaySummary.bankPaise}
              isRegisterClosed={dashboard.todaySummary.isRegisterClosed}
            />
          )}
        </div>
      </div>

      {/* Tier 4: Balanced Bottom Operational Pair */}
      {(hasMonthEndAgeing || hasActivity || (dashboard.modules?.studentApp !== false && hasAppSummary && appSummary)) && (
        <div
          className={`grid grid-cols-1 ${
            hasActivity && (hasMonthEndAgeing || (dashboard.modules?.studentApp !== false && hasAppSummary && appSummary))
              ? "lg:grid-cols-12"
              : ""
          } gap-6 sm:gap-7 lg:gap-8 items-start`}
        >
          {hasActivity && dashboard.activity && (
            <div className={hasMonthEndAgeing || (dashboard.modules?.studentApp !== false && hasAppSummary && appSummary) ? "lg:col-span-7" : ""}>
              <RecentActivitySection
                items={dashboard.activity}
                referenceNowMs={clockMs}
              />
            </div>
          )}

          {(hasMonthEndAgeing || (dashboard.modules?.studentApp !== false && hasAppSummary && appSummary)) && (
            <div
              className={`${
                hasActivity ? "lg:col-span-5" : ""
              } space-y-6 sm:space-y-7 lg:space-y-8`}
            >
              {hasMonthEndAgeing && dashboard.monthEndSummary && (
                <section aria-labelledby="ageing-heading" className="space-y-3.5 sm:space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <h2
                      id="ageing-heading"
                      className="font-display text-section font-bold text-fg tracking-tight min-w-0 truncate"
                    >
                      Dues ageing ({dashboard.monthEndSummary.monthLabel})
                    </h2>
                    <Link
                      href="/students?filter=needs_action"
                      className="min-h-11 lg:min-h-9 inline-flex items-center gap-1 text-caption font-semibold text-accent hover:underline whitespace-nowrap shrink-0"
                    >
                      <span>Collect dues</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                    </Link>
                  </div>

                  <Section variant="bleed" className="sm:shadow-sm">
                    <div className="px-4 py-3 bg-sunken/35 border-b border-line flex flex-wrap items-center justify-between gap-2 text-caption">
                      <span className="font-semibold uppercase tracking-[0.06em] text-overline text-fg-3">
                        Monthly collection vs ageing
                      </span>
                      <span className="tabular-nums font-semibold text-ok">
                        Collected{" "}
                        {formatPaise(dashboard.monthEndSummary.monthlyCollectionPaise)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-px bg-line">
                      {(["0-30d", "31-60d", "61-90d", "90+d"] as const).map((b) => (
                        <div key={b} className="bg-surface px-4 py-3 min-w-0">
                          <p className="text-overline uppercase font-semibold text-fg-3">
                            {b}
                          </p>
                          <p className="text-sm font-semibold tabular-nums text-fg mt-0.5 truncate">
                            {formatPaise(
                              dashboard.monthEndSummary!.standardBuckets[b].totalPaise
                            )}
                          </p>
                        </div>
                      ))}
                    </div>
                  </Section>
                </section>
              )}

              {dashboard.modules?.studentApp !== false && hasAppSummary && appSummary && (
                <section
                  aria-labelledby="student-app-overview-heading"
                  className="space-y-3.5 sm:space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      id="student-app-overview-heading"
                      className="font-display text-section font-bold text-fg tracking-tight flex items-center gap-2"
                    >
                      <Smartphone className="w-4 h-4 text-accent" strokeWidth={1.75} />
                      <span>Student portal</span>
                    </h2>
                    <Link
                      href="/student-app"
                      className="min-h-11 lg:min-h-9 inline-flex items-center text-caption font-semibold text-accent hover:underline"
                    >
                      Configure
                    </Link>
                  </div>

                  <Section variant="bleed" className="sm:shadow-sm">
                    <div className="grid grid-cols-2 gap-px bg-line border-b border-line">
                      <div className="bg-surface px-4 py-3">
                        <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                          Activated
                        </p>
                        <p className="text-price font-bold tabular-nums text-fg mt-0.5">
                          {appSummary.activatedCount}
                          <span className="text-sm font-normal text-fg-3 ml-1">
                            / {appSummary.totalStudents}
                          </span>
                        </p>
                      </div>
                      <div className="bg-surface px-4 py-3">
                        <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                          Active 7d
                        </p>
                        <p className="text-price font-bold tabular-nums text-fg mt-0.5">
                          {appSummary.signedIn7dCount}
                        </p>
                      </div>
                    </div>

                    <Link
                      href="/requests"
                      className="min-h-11 px-4 py-3 bg-surface hover:bg-sunken/70 transition-colors flex items-center justify-between gap-3 text-caption"
                    >
                      <span className="font-semibold text-fg">
                        {appSummary.pendingRequestsCount > 0
                          ? "Pending student requests"
                          : "Review student requests"}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        {appSummary.pendingRequestsCount > 0 && (
                          <Badge variant="expiring">
                            <span className="tabular-nums">
                              {appSummary.pendingRequestsCount} pending
                            </span>
                          </Badge>
                        )}
                        <ArrowRight className="w-4 h-4 text-fg-3" strokeWidth={1.75} />
                      </div>
                    </Link>
                  </Section>
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {/* Interactive Action Drawers / Sheets (mounted lazily only when opened) */}
      {showCustomizeTiles && dashboard.availableTileIds && dashboard.selectedTileIds && (
        <CustomizeTilesDrawer
          isOpen={showCustomizeTiles}
          onClose={() => setShowCustomizeTiles(false)}
          availableTileIds={dashboard.availableTileIds}
          selectedTileIds={dashboard.selectedTileIds}
          onSave={handleSaveTiles}
        />
      )}

      {showAllFocus && (
        <FocusAllDrawer
          isOpen={showAllFocus}
          onClose={() => setShowAllFocus(false)}
          items={dashboard.allFocus}
          snoozedOrDismissedRules={dashboard.snoozedOrDismissedRules}
          onRunAction={handleRunFocusAction}
          onSnoozeOrDismiss={(ruleId, mode, count) =>
            void handleSnoozeOrDismiss(ruleId, mode, count)
          }
          onRestoreRule={(ruleId) => void handleRestoreRule(ruleId)}
        />
      )}

      {showCollectSheet && (
        <CollectDueSheet
          isOpen={showCollectSheet}
          onClose={() => setShowCollectSheet(false)}
          studentsWithDues={studentsWithDues}
          onSubmitPayment={handleSubmitDuePayment}
        />
      )}

      {showOverstaySheet && (
        <OverstayCheckOutSheet
          isOpen={showOverstaySheet}
          onClose={() => setShowOverstaySheet(false)}
          sessions={activeSessions}
          onCheckOut={handleQuickCheckOut}
        />
      )}

      {showQuickActions && (
        <QuickActionsSheet
          isOpen={showQuickActions}
          onClose={() => setShowQuickActions(false)}
          actions={quickActions}
          onSendSelfJoinLink={() => setShowShareLinkDrawer(true)}
        />
      )}

      {showShareLinkDrawer && (
        <SelfAdmissionShareDrawer
          isOpen={showShareLinkDrawer}
          onClose={() => setShowShareLinkDrawer(false)}
        />
      )}
    </div>
  );
}
