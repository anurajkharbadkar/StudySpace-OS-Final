"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AlertTriangle, Plus, RefreshCw } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useLanguage } from "@/context/LanguageContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { Section } from "@/components/ui/Section";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import type { DashboardPayload } from "@/lib/domain/dashboard-engine";
import { SetupChecklistPanel } from "@/components/dashboard/SetupChecklistPanel";
import {
  DashboardModuleNavigator,
  countAttentionTiles,
} from "@/components/dashboard/DashboardModuleNavigator";
import { DashboardAnalyticsSection } from "@/components/dashboard/DashboardAnalyticsSection";
import { AdmissionActionMenu } from "@/components/admissions/AdmissionActionMenu";
import {
  buildDashboardClientCacheKey,
  consumePrewarmedDashboard,
  getCachedDashboardPayload,
  setCachedDashboardPayload,
} from "@/lib/dashboard-client-cache";
import type { DashboardRange } from "@/types";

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

function DashboardSkeleton() {
  return (
    <div
      data-testid="loading-skeleton"
      aria-busy="true"
      className="space-y-6 animate-pulse motion-reduce:animate-none"
    >
      <div className="space-y-2 pb-4 border-b border-line">
        <div className="h-7 w-52 rounded-control bg-sunken" />
        <div className="h-4 w-64 rounded-tag bg-sunken" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="h-9 w-48 rounded-control bg-sunken" />
        <div className="h-9 w-40 rounded-control bg-sunken" />
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-3.5">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div
            key={i}
            className="bg-surface rounded-tile sm:rounded-card border border-line p-3 sm:p-5 space-y-2.5 sm:space-y-3"
          >
            <div className="h-3 sm:h-3.5 w-16 sm:w-24 rounded-tag bg-sunken" />
            <div className="h-6 sm:h-8 w-14 sm:w-20 rounded-control bg-sunken" />
            <div className="h-2.5 sm:h-3 w-16 sm:w-24 rounded-tag bg-sunken" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="bg-surface rounded-card border border-line p-4 sm:p-5 h-60 space-y-3"
          >
            <div className="h-4 w-40 rounded-tag bg-sunken" />
            <div className="h-40 rounded-tile bg-sunken/60" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const {
    currentTenantId,
    currentBranchId,
    currentRole,
    isAuthReady,
    sessionUser,
    hasUserPermission,
    modules: contextModules,
  } = useStudySpace();
  const { locale, t } = useLanguage();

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
  const [selectedRange, setSelectedRange] = useState<DashboardRange | undefined>(
    undefined
  );
  const [moduleFilter, setModuleFilter] = useState<"all" | "attention">("all");
  const [showShareLinkDrawer, setShowShareLinkDrawer] = useState(false);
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
    async (opts?: { silent?: boolean; rangeOverride?: DashboardRange }) => {
      const reqSeq = ++requestSeqRef.current;
      const r = opts?.rangeOverride ?? selectedRange;
      const targetCacheKey = buildDashboardClientCacheKey({
        tenantId: currentTenantId,
        branchId: currentBranchId,
        role: currentRole,
        userId: sessionUser?.id,
        range: r,
        trendMetric: undefined,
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
      const qs = query.toString();
      const dashboardUrl = qs ? `/api/dashboard?${qs}` : "/api/dashboard";

      try {
        let payload: DashboardPayload | null = null;
        const canUseTestHeaders =
          process.env.NODE_ENV === "test" && !sessionUser?.authenticatedByCookie;

        if (!canUseTestHeaders) {
          const prewarmed = consumePrewarmedDashboard(currentBranchId, r, undefined);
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
        trendMetric: undefined,
      })
    );
    if (cached) {
      setDashboard(cached.payload);
      setFetchedAtMs(cached.fetchedAtMs);
      fetchedAtMsRef.current = cached.fetchedAtMs;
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

  const quickActions = dashboard?.quickActions ?? [];
  useRegisterMobileActions(
    {
      fab: { hidden: true, label: "Quick actions" },
    },
    [quickActions.length]
  );

  const attentionModuleCount = useMemo(() => {
    const s = dashboard?.moduleStats;
    if (!s || !dashboard) return 0;
    return countAttentionTiles({
      stats: s,
      canViewFinancials: dashboard.permissions.canViewFinancials,
      hasPermission: hasUserPermission,
      modules: dashboard.modules ?? contextModules,
    });
  }, [dashboard, hasUserPermission, contextModules]);

  const handleRangeChange = async (nextRange: DashboardRange) => {
    setSelectedRange(nextRange);
    if (!dashboard?.moduleStats && !dashboard?.rangeSnapshots?.[nextRange]) {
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

  const resolvedStats = dashboard.moduleStats ?? {
    seats: {
      occupiedCount: Math.round(
        (dashboard.live.capacity * dashboard.live.occupancyPercent) / 100
      ),
      totalCount: dashboard.live.capacity,
      occupancyPercent: dashboard.live.occupancyPercent,
    },
    attendance: {
      insideCount: dashboard.live.inside,
      todayCheckInsCount: 0,
      overstayCount: dashboard.live.overstayCount,
    },
    students: {
      activeCount: 0,
      totalCount: 0,
      expiredCount: 0,
      expiringCount: 0,
      expiring1to3Count: 0,
      expiring4to7Count: 0,
      expiring8to15Count: 0,
      todayBirthdaysCount: 0,
      needsActionCount: 0,
      duesAccountCount: 0,
    },
    dailyClosing: {
      isRegisterClosed: Boolean(dashboard.todaySummary?.isRegisterClosed),
      ...(dashboard.permissions.canViewFinancials && dashboard.todaySummary
        ? { todayCashPaise: dashboard.todaySummary.cashPaise }
        : {}),
    },
    settings: {
      branchesCount: 1,
      shiftsCount: dashboard.live.shifts.length,
      plansCount: 0,
    },
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Calm Editorial Header */}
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

      {/* Setup Guidance */}
      {dashboard.setupChecklist && (
        <SetupChecklistPanel
          checklist={dashboard.setupChecklist}
          tenantId={currentTenantId}
          userRole={currentRole}
          onRefreshDashboard={() => fetchDashboard()}
        />
      )}

      {/* Filter & Date Range Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          variant="underline"
          ariaLabel="Filter metrics"
          value={moduleFilter}
          onChange={(v) => setModuleFilter(v)}
          options={[
            { value: "all", label: "All" },
            {
              value: "attention",
              label:
                attentionModuleCount > 0
                  ? `Needs action (${attentionModuleCount})`
                  : "Needs action",
            },
          ]}
        />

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
      </div>

      {/* Modern Mobbin-Style KPI Grid (3-col mobile, 4-col tablet/desktop) */}
      <DashboardModuleNavigator
        stats={resolvedStats}
        range={activeRange}
        canViewFinancials={dashboard.permissions.canViewFinancials}
        canModifySettings={dashboard.permissions.canModifySettings}
        modules={dashboard.modules ?? contextModules}
        hasPermission={hasUserPermission}
        locale={locale}
        navLabels={t.nav}
        onlyNeedsAction={moduleFilter === "attention"}
        onResetFilter={() => setModuleFilter("all")}
        trendPoints={dashboard.rangeSnapshots?.["30d"]?.trendPoints}
      />

      {/* Library Analytics: Trend Chart, Peak Hours Heatmap, Shift Occupancy & Financial Mix */}
      {moduleFilter === "all" && (
        <DashboardAnalyticsSection
          range={activeRange}
          trend={dashboard.trend}
          trendPoints30={dashboard.rangeSnapshots?.["30d"]?.trendPoints}
          live={dashboard.live}
          analytics={dashboard.analytics}
          stats={resolvedStats}
          canViewFinancials={dashboard.permissions.canViewFinancials}
          canViewReports={
            hasUserPermission("REPORTS_FINANCIAL_VIEW") ||
            hasUserPermission("CSV_EXPORT")
          }
          attendanceEnabled={(dashboard.modules ?? contextModules)?.attendance !== false}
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
