"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { Section } from "@/components/ui/Section";
import { Button } from "@/components/ui/Button";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { SummaryBar, type SummaryBarTone } from "@/components/ui/SummaryBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { SegmentedMeter } from "@/components/ui/SegmentedMeter";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import type { DashboardPayload, FocusItem } from "@/lib/domain/dashboard-engine";
import { DashboardTrendChart } from "@/components/dashboard/DashboardTrendChart";
import { SetupChecklistPanel } from "@/components/dashboard/SetupChecklistPanel";
import {
  CollectDueSheet,
  CustomizeTilesDrawer,
  FocusAllDrawer,
  OverstayCheckOutSheet,
  QuickActionsSheet,
} from "@/components/dashboard/DashboardSheets";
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

function mapToneToBadge(tone: "ok" | "warn" | "bad" | "neutral"): BadgeVariant {
  if (tone === "ok") return "active";
  if (tone === "warn") return "expiring";
  if (tone === "bad") return "overdue";
  return "neutral";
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
      className="space-y-6 animate-pulse motion-reduce:animate-none"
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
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
        <div className="lg:col-span-5 space-y-6">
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

  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [fetchedAtMs, setFetchedAtMs] = useState<number | null>(null);
  const [clockMs, setClockMs] = useState<number>(() => Date.now());

  const [selectedRange, setSelectedRange] = useState<DashboardRange | undefined>(undefined);
  const [trendMetric, setTrendMetric] = useState<"attendance" | "collection">("attendance");
  const [appSummary, setAppSummary] = useState<{
    enabled: boolean;
    totalStudents: number;
    activatedCount: number;
    signedIn7dCount: number;
    pendingRequestsCount: number;
  } | null>(null);

  const [openMenuRule, setOpenMenuRule] = useState<FocusRuleId | null>(null);
  const [showCustomizeTiles, setShowCustomizeTiles] = useState(false);
  const [showAllFocus, setShowAllFocus] = useState(false);
  const [showCollectSheet, setShowCollectSheet] = useState(false);
  const [showOverstaySheet, setShowOverstaySheet] = useState(false);
  const [showQuickActions, setShowQuickActions] = useState(false);

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";

  const mountedRef = useRef(true);
  const requestSeqRef = useRef(0);
  const prevScopeRef = useRef({ tenantId: currentTenantId, role: currentRole });
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchDashboard = useCallback(
    async (opts?: {
      silent?: boolean;
      rangeOverride?: DashboardRange;
      trendOverride?: "attendance" | "collection";
    }) => {
      const reqSeq = ++requestSeqRef.current;
      if (!opts?.silent) {
        setIsLoading((prev) => (dashboard ? prev : true));
      }
      const query = new URLSearchParams();
      if (currentBranchId && currentBranchId !== "ALL") {
        query.set("branchId", currentBranchId);
      }
      const r = opts?.rangeOverride ?? selectedRange;
      if (r) query.set("range", r);
      const tm = opts?.trendOverride ?? trendMetric;
      if (tm) query.set("trendMetric", tm);

      try {
        const headers: Record<string, string> | undefined =
          process.env.NODE_ENV === "test" && !sessionUser?.authenticatedByCookie
            ? {
                "x-tenant-id": currentTenantId,
                "x-user-role": currentRole,
                ...(sessionUser?.id ? { "x-user-id": sessionUser.id } : {}),
              }
            : undefined;

        const res = await fetch(`/api/dashboard?${query.toString()}`, {
          cache: "no-store",
          ...(headers ? { headers } : {}),
        });
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errBody.error || `HTTP ${res.status}`);
        }
        const payload = (await res.json()) as DashboardPayload;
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
        setFetchedAtMs(now);
        setClockMs(now);

        fetch("/api/settings/student-app", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then(
            (meta: {
              success?: boolean;
              settings?: { enabled?: boolean };
              adoption?: {
                totalStudents: number;
                activatedCount: number;
                signedIn7dCount: number;
                pendingRequestsCount: number;
              };
            } | null) => {
              if (mountedRef.current && meta?.success && meta.adoption) {
                setAppSummary({
                  enabled: Boolean(meta.settings?.enabled),
                  totalStudents: meta.adoption.totalStudents,
                  activatedCount: meta.adoption.activatedCount,
                  signedIn7dCount: meta.adoption.signedIn7dCount,
                  pendingRequestsCount: meta.adoption.pendingRequestsCount,
                });
              }
            }
          )
          .catch(() => {});
      } catch (err) {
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
      dashboard,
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
    if (scopeChanged) {
      setDashboard(null);
      setIsLoading(true);
    }
    void fetchDashboard();
  }, [authReady, isPlatformAdmin, currentBranchId, selectedRange, trendMetric, currentRole, currentTenantId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!authReady || isPlatformAdmin) return;
    const tickClock = setInterval(() => {
      setClockMs(Date.now());
    }, 15_000);

    const poll = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void fetchDashboard({ silent: true });
      }
    }, 30_000);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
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

  const hasUpcoming = Boolean(
    (dashboard.upcoming && dashboard.upcoming.length > 0) ||
      dashboard.monthEndSummary
  );
  const hasActivity = Boolean(dashboard.activity && dashboard.activity.length > 0);
  const hasAppSummary = Boolean(
    appSummary && (appSummary.enabled || appSummary.pendingRequestsCount > 0)
  );

  return (
    <div className="space-y-4 lg:space-y-7">
      {/* Tier 1: Calm Editorial Header */}
      <header className="flex items-start sm:items-center justify-between gap-2.5 pt-0.5">
        <div className="min-w-0">
          <h1 className="font-display text-price sm:text-figure-lg font-bold tracking-tight text-ink truncate">
            {greeting}
          </h1>
          <div className="text-caption sm:text-secondary text-ink-3 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 sm:mt-1">
            <span>{headerDate}</span>
            <span className="inline-flex items-center gap-2 min-w-0">
              <DotDivider />
              <span className="text-ink-2 font-medium truncate">
                {dashboard.branchName}
              </span>
            </span>
            <span className="hidden sm:inline-flex items-center gap-2 whitespace-nowrap">
              <DotDivider />
              <span>{updatedText}</span>
            </span>
          </div>
          <p className="sm:hidden text-overline text-ink-3 tabular-nums mt-0.5">
            {updatedText}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {dashboard.setupChecklist?.isDismissed &&
            dashboard.setupChecklist.roleMode === "OWNER" && (
              <Button
                variant="secondary"
                size="sm"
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
              >
                <span className="tabular-nums">
                  Setup {dashboard.setupChecklist.percentComplete}%
                </span>
              </Button>
            )}

          {refreshError && (
            <Button
              variant="danger-outline"
              size="sm"
              onClick={() => void fetchDashboard()}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </Button>
          )}

          {quickActions.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowQuickActions(true)}
              className="whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 text-accent" strokeWidth={1.75} />
              <span className="sm:hidden">Action</span>
              <span className="hidden sm:inline">Quick action</span>
            </Button>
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
      {dashboard.tiles && dashboard.tiles.length > 0 && (
        <section aria-labelledby="key-numbers-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="key-numbers-heading"
              className="text-section font-semibold text-fg tracking-tight"
            >
              Key numbers
            </h2>

            <div className="flex items-center gap-2">
              <SegmentedControl
                ariaLabel="Date range"
                value={dashboard.range}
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
                    size="icon"
                    onClick={() => setShowCustomizeTiles(true)}
                    aria-label="Customize key numbers tiles"
                  >
                    <SlidersHorizontal className="w-4 h-4 text-fg-2" strokeWidth={1.75} />
                  </Button>
                )}
            </div>
          </div>

          <SummaryBar
            items={dashboard.tiles.map((tile) => ({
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Main Stream: Today's focus + Live floor by shift */}
        <div className="lg:col-span-7 space-y-6">
          {/* Today's focus */}
          <section
            data-guide="dashboard-focus"
            aria-labelledby="focus-heading"
            aria-live="polite"
            className="space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2
                  id="focus-heading"
                  className="text-section font-semibold text-fg tracking-tight"
                >
                  Today&apos;s focus
                </h2>
                {dashboard.totalFocusCount > 0 && (
                  <Badge variant="neutral">
                    <span className="tabular-nums">{dashboard.totalFocusCount} open</span>
                  </Badge>
                )}
              </div>

              {((dashboard.totalFocusCount ?? 0) > 3 ||
                (dashboard.snoozedOrDismissedRules ?? []).length > 0) && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() => setShowAllFocus(true)}
                >
                  <span>See all</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                </Button>
              )}
            </div>

            {dashboard.focus.length === 0 ? (
              <Section variant="bleed">
                <div className="py-5 px-4 sm:px-5 flex items-center gap-3 bg-surface">
                  <CheckCircle2 className="w-5 h-5 text-ok shrink-0" strokeWidth={1.75} />
                  <div>
                    <p className="text-row font-semibold text-fg">All caught up</p>
                    <p className="text-caption text-fg-3">
                      Nothing urgent needs your attention right now.
                    </p>
                  </div>
                </div>
              </Section>
            ) : (
              <Section variant="bleed">
                <div className="divide-y divide-line">
                  {dashboard.focus.map((item, idx) => {
                    const isTopAction = idx === 0;
                    const dotColor =
                      item.priority === "high"
                        ? "bg-bad-dot"
                        : item.priority === "medium"
                          ? "bg-warn-dot"
                          : "bg-neutral-dot";
                    const priorityVariant: BadgeVariant =
                      item.priority === "high"
                        ? "overdue"
                        : item.priority === "medium"
                          ? "expiring"
                          : "neutral";
                    const priorityWord =
                      item.priority === "high"
                        ? "Action needed"
                        : item.priority === "medium"
                          ? "Follow up"
                          : "Heads up";

                    return (
                      <div
                        key={item.rule}
                        className="px-3.5 sm:px-5 py-2.5 sm:py-3.5 flex items-center justify-between gap-2.5 sm:gap-3 bg-surface"
                      >
                        <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
                          <span
                            aria-hidden="true"
                            className={`w-2 h-2 rounded-full ${dotColor} shrink-0 mt-1.5 sm:mt-2`}
                          />
                          <div className="min-w-0">
                            <p className="text-secondary sm:text-row font-semibold text-fg leading-snug">
                              {item.message}
                            </p>
                            <div className="mt-0.5 sm:mt-1 flex flex-wrap items-center gap-1.5 sm:gap-2 text-caption text-fg-3">
                              <Badge variant={priorityVariant} appearance="inline">
                                {priorityWord}
                              </Badge>
                              <DotDivider />
                              <span className="tabular-nums">
                                {item.count} {item.count === 1 ? "item" : "items"}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 relative">
                          {item.dismissible && (
                            <div className="relative">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Options for ${item.title}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMenuRule((prev) =>
                                    prev === item.rule ? null : item.rule
                                  );
                                }}
                                className="!w-10 !h-10"
                              >
                                <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} />
                              </Button>

                              {openMenuRule === item.rule && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="absolute right-0 top-11 z-40 w-44 rounded-control border border-line bg-surface shadow-lift p-1.5 text-caption space-y-0.5"
                                >
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      void handleSnoozeOrDismiss(
                                        item.rule,
                                        "snooze1",
                                        item.count
                                      )
                                    }
                                    className="w-full !justify-start !border-0 !text-ink hover:!bg-sunken"
                                  >
                                    Snooze 1 day
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      void handleSnoozeOrDismiss(
                                        item.rule,
                                        "snooze7",
                                        item.count
                                      )
                                    }
                                    className="w-full !justify-start !border-0 !text-ink hover:!bg-sunken"
                                  >
                                    Snooze 7 days
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="danger"
                                    size="sm"
                                    onClick={() =>
                                      void handleSnoozeOrDismiss(
                                        item.rule,
                                        "dismiss",
                                        item.count
                                      )
                                    }
                                    className="w-full !justify-start !border-0 !bg-transparent hover:!bg-bad-bg !text-bad"
                                  >
                                    Dismiss
                                  </Button>
                                </div>
                              )}
                            </div>
                          )}

                          <Button
                            size="sm"
                            variant={isTopAction ? "primary" : "secondary"}
                            onClick={() => handleRunFocusAction(item)}
                          >
                            {item.actionLabel}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Section>
            )}
          </section>

          {/* Live now: Floor Occupancy + Shift Segmented Meters (HTML design grammar) */}
          <section
            data-guide="dashboard-live"
            aria-labelledby="live-now-heading"
            aria-live="polite"
            className="space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="live-now-heading"
                className="text-section font-semibold text-fg tracking-tight"
              >
                Live now
              </h2>
              <div className="flex items-center gap-3 text-caption">
                <Link
                  href="/attendance"
                  className="min-h-8 sm:min-h-10 inline-flex items-center font-semibold text-accent hover:underline"
                >
                  Attendance
                </Link>
                <Link
                  href="/seats"
                  className="min-h-8 sm:min-h-10 inline-flex items-center font-semibold text-fg-2 hover:text-fg hover:underline"
                >
                  Seat matrix
                </Link>
              </div>
            </div>

            <Section variant="bleed">
              <div className="px-3.5 sm:px-5 py-3 sm:py-4 space-y-2.5 sm:space-y-3">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-figure-lg sm:text-figure-xl font-semibold tabular-nums tracking-tight text-fg">
                    {dashboard.live.inside}
                    <span className="text-caption sm:text-sm font-normal text-fg-3 ml-1.5">
                      / {dashboard.live.capacity} inside
                    </span>
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    {dashboard.live.overstayCount > 0 && (
                      <Badge variant="overstay">
                        <span className="tabular-nums">
                          {dashboard.live.overstayCount} overstay
                        </span>
                      </Badge>
                    )}
                    <span className="text-caption font-semibold text-accent tabular-nums">
                      {dashboard.live.occupancyPercent}% full
                    </span>
                  </div>
                </div>

                <SegmentedMeter
                  value={dashboard.live.inside}
                  max={Math.max(1, dashboard.live.capacity)}
                  segments={24}
                  tone={dashboard.live.occupancyPercent >= 90 ? "warn" : "accent"}
                  heightClass="h-2"
                />
              </div>

              {dashboard.live.shifts.length > 0 && (
                <div className="divide-y divide-line border-t border-line">
                  {dashboard.live.shifts.map((sh) => {
                    const freeClass =
                      sh.freeSeats === 0
                        ? "text-bad"
                        : sh.freeSeats <= 5
                          ? "text-warn"
                          : "text-ok";
                    const shiftTone =
                      sh.freeSeats === 0
                        ? "bad"
                        : sh.freeSeats <= 5
                          ? "warn"
                          : "accent";

                    return (
                      <div key={sh.shiftId} className="px-3.5 sm:px-5 py-2.5 sm:py-3 space-y-1.5 sm:space-y-2">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-secondary sm:text-sm font-semibold text-fg truncate">
                            {sh.shiftName}
                          </span>
                          <div className="flex items-center gap-2 text-caption tabular-nums shrink-0">
                            <span className={`font-semibold ${freeClass}`}>
                              {sh.freeSeats} free
                            </span>
                            <DotDivider />
                            <span className="text-fg-3">
                              {sh.occupiedSeats}/{sh.totalSeats} occupied
                            </span>
                          </div>
                        </div>

                        <SegmentedMeter
                          value={sh.occupiedSeats}
                          max={Math.max(1, sh.totalSeats)}
                          segments={20}
                          tone={shiftTone}
                          heightClass="h-1.5"
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="px-3.5 sm:px-5 py-2 sm:py-2.5 bg-sunken/40 border-t border-line flex items-center justify-between text-caption text-fg-3">
                <span className="tabular-nums">{updatedText}</span>
                {refreshError && (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={() => void fetchDashboard()}
                    className="!text-bad"
                  >
                    Refresh failed, retry
                  </Button>
                )}
              </div>
            </Section>
          </section>
        </div>

        {/* Right Supporting Rail: Trend Chart + Student Portal */}
        <div className="lg:col-span-5 space-y-6">
          {dashboard.trend && (
            <DashboardTrendChart
              trend={dashboard.trend}
              onChangeMetric={(metric) => setTrendMetric(metric)}
            />
          )}

          {hasAppSummary && appSummary && (
            <section
              aria-labelledby="student-app-overview-heading"
              className="space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="student-app-overview-heading"
                  className="text-section font-semibold text-fg tracking-tight flex items-center gap-2"
                >
                  <Smartphone className="w-4 h-4 text-accent" strokeWidth={1.75} />
                  <span>Student portal</span>
                </h2>
                <Link
                  href="/settings?section=student-app"
                  className="min-h-10 inline-flex items-center text-caption font-semibold text-accent hover:underline"
                >
                  Settings
                </Link>
              </div>

              <Section variant="bleed">
                <div className="grid grid-cols-2 gap-px bg-line border-b border-line">
                  <div className="bg-surface px-4 py-3">
                    <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                      Activated
                    </p>
                    <p className="text-figure-lg font-semibold tabular-nums text-fg mt-0.5">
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
                    <p className="text-figure-lg font-semibold tabular-nums text-fg mt-0.5">
                      {appSummary.signedIn7dCount}
                    </p>
                  </div>
                </div>

                <Link
                  href="/requests"
                  className="px-4 py-3 bg-surface hover:bg-sunken/70 transition-colors flex items-center justify-between gap-3 text-caption"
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
      </div>

      {/* Tier 4: Balanced Bottom Operational Pair */}
      {(hasUpcoming || hasActivity) && (
        <div
          className={`grid grid-cols-1 ${
            hasUpcoming && hasActivity ? "lg:grid-cols-2" : ""
          } gap-6 items-start`}
        >
          {hasUpcoming && (
            <section aria-labelledby="upcoming-heading" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="upcoming-heading"
                  className="text-section font-semibold text-fg tracking-tight"
                >
                  Upcoming
                </h2>
                <Link
                  href="/memberships?filter=expiring"
                  className="min-h-10 inline-flex items-center gap-1 text-caption font-semibold text-accent hover:underline"
                >
                  <span>Passes</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                </Link>
              </div>

              {dashboard.monthEndSummary && (
                <Section variant="bleed">
                  <div className="p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-caption">
                      <span className="font-semibold uppercase tracking-[0.06em] text-overline text-fg-3">
                        Month-end ageing ({dashboard.monthEndSummary.monthLabel})
                      </span>
                      <span className="tabular-nums font-semibold text-ok">
                        Collected{" "}
                        {formatPaise(dashboard.monthEndSummary.monthlyCollectionPaise)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-line border border-line rounded-control overflow-hidden">
                      {(["0-30d", "31-60d", "61-90d", "90+d"] as const).map((b) => (
                        <div key={b} className="bg-surface px-3 py-2">
                          <p className="text-overline uppercase font-semibold text-fg-3">
                            {b}
                          </p>
                          <p className="text-sm font-semibold tabular-nums text-fg mt-0.5">
                            {formatPaise(
                              dashboard.monthEndSummary!.standardBuckets[b].totalPaise
                            )}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </Section>
              )}

              {dashboard.upcoming && dashboard.upcoming.length > 0 && (
                <Section variant="bleed">
                  <div className="divide-y divide-line">
                    {dashboard.upcoming.slice(0, 5).map((item) => (
                      <Link
                        key={item.id}
                        href={item.link}
                        className="min-h-14 px-4 sm:px-5 py-3 flex items-center justify-between gap-3 bg-surface hover:bg-sunken/70 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-row font-semibold text-fg truncate">
                            {item.title}
                          </p>
                          <div className="text-caption text-fg-3 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                            <span className="truncate">{item.subtitle}</span>
                            {typeof item.duePaise === "number" && item.duePaise > 0 && (
                              <>
                                <DotDivider />
                                <span className="font-semibold text-bad tabular-nums">
                                  Due {formatPaise(item.duePaise)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <Badge variant={mapToneToBadge(item.tone)}>
                          {item.badgeLabel}
                        </Badge>
                      </Link>
                    ))}
                  </div>
                </Section>
              )}
            </section>
          )}

          {hasActivity && dashboard.activity && (
            <section aria-labelledby="activity-heading" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="activity-heading"
                  className="text-section font-semibold text-fg tracking-tight"
                >
                  Recent activity
                </h2>
                <Link
                  href="/payments"
                  className="min-h-10 inline-flex items-center gap-1 text-caption font-semibold text-accent hover:underline"
                >
                  <span>Full log</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                </Link>
              </div>

              <Section variant="bleed">
                <div className="divide-y divide-line">
                  {dashboard.activity.slice(0, 5).map((act) => (
                    <Link
                      key={act.id}
                      href={act.link}
                      className="min-h-14 px-4 sm:px-5 py-3 flex items-center justify-between gap-3 bg-surface hover:bg-sunken/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-row font-semibold text-fg truncate">
                          {act.title}
                        </p>
                        <p className="text-caption text-fg-3 truncate mt-0.5">
                          {act.context}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-0.5 shrink-0">
                        {typeof act.amountPaise === "number" && (
                          <span className="text-sm font-semibold tabular-nums text-fg">
                            {formatPaise(act.amountPaise)}
                          </span>
                        )}
                        <Badge variant={mapToneToBadge(act.tone)} appearance="inline">
                          {act.statusLabel}
                        </Badge>
                      </div>
                    </Link>
                  ))}
                </div>
              </Section>
            </section>
          )}
        </div>
      )}

      {/* Interactive Action Drawers / Sheets */}
      {dashboard.availableTileIds && dashboard.selectedTileIds && (
        <CustomizeTilesDrawer
          isOpen={showCustomizeTiles}
          onClose={() => setShowCustomizeTiles(false)}
          availableTileIds={dashboard.availableTileIds}
          selectedTileIds={dashboard.selectedTileIds}
          onSave={handleSaveTiles}
        />
      )}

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

      <CollectDueSheet
        isOpen={showCollectSheet}
        onClose={() => setShowCollectSheet(false)}
        studentsWithDues={studentsWithDues}
        onSubmitPayment={handleSubmitDuePayment}
      />

      <OverstayCheckOutSheet
        isOpen={showOverstaySheet}
        onClose={() => setShowOverstaySheet(false)}
        sessions={activeSessions}
        onCheckOut={handleQuickCheckOut}
      />

      <QuickActionsSheet
        isOpen={showQuickActions}
        onClose={() => setShowQuickActions(false)}
        actions={quickActions}
      />
    </div>
  );
}
