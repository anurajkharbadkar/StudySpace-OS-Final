"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  AlertTriangle,
  Smartphone,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { Section } from "@/components/ui/Section";
import { Button } from "@/components/ui/Button";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import type { DashboardPayload, FocusItem } from "@/lib/domain/dashboard-engine";
import { DashboardTrendChart } from "@/components/dashboard/DashboardTrendChart";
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
  if (!fetchedAtMs) return "Updating...";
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

function DashboardSkeleton() {
  return (
    <div
      data-testid="loading-skeleton"
      aria-busy="true"
      className="space-y-6 animate-pulse motion-reduce:animate-none"
    >
      <div className="h-8 w-56 rounded-control bg-sunken" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-6">
          <div className="h-52 rounded-container border border-line bg-surface p-4 space-y-3">
            <div className="h-4 w-32 bg-sunken rounded-tag" />
            <div className="h-12 bg-sunken rounded-control" />
            <div className="h-12 bg-sunken rounded-control" />
          </div>
          <div className="h-36 rounded-container border border-line bg-surface p-4 space-y-3">
            <div className="h-4 w-28 bg-sunken rounded-tag" />
            <div className="h-3 w-full bg-sunken rounded-full" />
            <div className="h-4 w-48 bg-sunken rounded-tag" />
          </div>
        </div>
        <div className="lg:col-span-7 space-y-6">
          <div className="h-28 rounded-container border border-line bg-surface p-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-2">
                <div className="h-3 w-16 bg-sunken rounded-tag" />
                <div className="h-6 w-20 bg-sunken rounded-tag" />
              </div>
            ))}
          </div>
          <div className="h-44 rounded-container border border-line bg-surface p-4" />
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

  // Sheet / menu states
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
    async (opts?: { silent?: boolean; rangeOverride?: DashboardRange; trendOverride?: "attendance" | "collection" }) => {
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

  // Initial load + reload when branch/range/trendMetric/role changes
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

  // 30-second live refresh while tab is visible (spec p. 3)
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

  // Close rule menu on Escape / click outside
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
      fab:
        quickActions.length > 0
          ? {
              label: "Quick actions",
              onClick: () => setShowQuickActions(true),
            }
          : { hidden: true, label: "Quick actions" },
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
        showToast(d.error || "Could not update focus card.", "error");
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
    showToast("Dashboard tiles updated.", "success");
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
      <div className="p-6 rounded-container border border-line bg-bad-tint flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-bad">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{refreshError || "Unable to load dashboard right now."}</span>
        </div>
        <Button variant="danger" onClick={() => void fetchDashboard()}>
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </Button>
      </div>
    );
  }

  const firstName = (sessionUser?.fullName || "Owner").split(/\s+/)[0];
  const greeting = `${getGreetingByIstHour(clockMs)}, ${firstName}`;
  const headerDate = formatIstHeaderDate(clockMs);
  const updatedText = formatRelativeAge(fetchedAtMs, clockMs);

  const toneTextColor = (tone: "default" | "ok" | "warn" | "bad" | "neutral") => {
    if (tone === "ok") return "text-ok";
    if (tone === "warn") return "text-warn";
    if (tone === "bad") return "text-bad";
    if (tone === "neutral") return "text-fg-2";
    return "text-fg";
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Block 1: Header */}
      <header className="flex items-center justify-between gap-3 pb-3 border-b border-line">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl sm:leading-7 font-semibold tracking-tight text-fg truncate">
            {greeting}
          </h1>
          <p className="text-caption text-fg-3 tabular-nums truncate mt-0.5">
            {headerDate} | {dashboard.branchName} | {updatedText}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {refreshError && (
            <button
              type="button"
              onClick={() => void fetchDashboard()}
              className="min-h-11 inline-flex items-center gap-1 px-2.5 text-caption font-semibold text-bad hover:underline cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          )}

          {quickActions.length > 0 && (
            <div className="hidden lg:block">
              <Button
                variant="secondary"
                onClick={() => setShowQuickActions(true)}
              >
                <Plus className="w-3.5 h-3.5 text-accent" />
                <span>Quick action</span>
              </Button>
            </div>
          )}
        </div>
      </header>

      {/* Responsive Split: Mobile single column | Desktop 1024px+ two columns */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* LEFT COLUMN (Focus + Live now + Student App) */}
        <div className="lg:col-span-5 space-y-6">
          {appSummary && (appSummary.enabled || appSummary.pendingRequestsCount > 0) && (
            <section
              aria-labelledby="student-app-overview-heading"
              className="pb-4 border-b border-line space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="student-app-overview-heading"
                  className="text-sm font-semibold text-fg tracking-tight flex items-center gap-1.5"
                >
                  <Smartphone className="w-4 h-4 text-accent" />
                  Student App
                </h2>
                <Link
                  href="/settings?section=student-app"
                  className="text-caption font-semibold text-accent hover:underline"
                >
                  Settings
                </Link>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-caption text-fg-2 tabular-nums">
                <span>
                  Activated{" "}
                  <strong className="text-fg">
                    {appSummary.activatedCount}/{appSummary.totalStudents}
                  </strong>{" "}
                  | Active 7d: <strong className="text-fg">{appSummary.signedIn7dCount}</strong>
                </span>
                <Link
                  href="/students?requests=1"
                  className={`font-semibold hover:underline ${
                    appSummary.pendingRequestsCount > 0 ? "text-warn" : "text-accent"
                  }`}
                >
                  {appSummary.pendingRequestsCount > 0
                    ? `${appSummary.pendingRequestsCount} pending request${
                        appSummary.pendingRequestsCount === 1 ? "" : "s"
                      }`
                    : "Review requests"}
                </Link>
              </div>
            </section>
          )}

          {/* Block 2: Today's focus (Visual anchor) */}
          <section
            aria-labelledby="focus-heading"
            aria-live="polite"
            className="pb-5 border-b border-line"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <h2
                  id="focus-heading"
                  className="text-sm font-semibold text-fg tracking-tight"
                >
                  Today&apos;s focus
                </h2>
                {dashboard.totalFocusCount > 0 && (
                  <span className="text-overline font-semibold text-accent tabular-nums">
                    ({dashboard.totalFocusCount})
                  </span>
                )}
              </div>

              {((dashboard.totalFocusCount ?? 0) > 3 ||
                (dashboard.snoozedOrDismissedRules ?? []).length > 0) && (
                <button
                  type="button"
                  onClick={() => setShowAllFocus(true)}
                  className="min-h-11 inline-flex items-center gap-1 text-caption font-semibold text-accent hover:underline px-1 cursor-pointer"
                >
                  <span>See all</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {dashboard.focus.length === 0 ? (
              <div className="py-5 px-4 rounded-container border border-line bg-surface flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-ok shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-fg">All caught up</p>
                  <p className="text-caption text-fg-3">
                    Nothing urgent needs your attention right now.
                  </p>
                </div>
              </div>
            ) : (
              <Section variant="bleed">
                {dashboard.focus.map((item, idx) => {
                  const isTopAction = idx === 0;
                  const priorityColor =
                    item.priority === "high"
                      ? "text-bad"
                      : item.priority === "medium"
                        ? "text-warn"
                        : "text-fg-2";

                  return (
                    <div
                      key={item.rule}
                      className={`px-4 py-3.5 flex items-center justify-between gap-3 bg-surface ${
                        idx > 0 ? "border-t border-line" : ""
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-overline font-semibold uppercase tracking-wider ${priorityColor}`}
                          >
                            {item.priority === "high"
                              ? "Needs action"
                              : item.priority}
                          </span>
                          <span className="text-overline tabular-nums text-fg-3">
                            | {item.count}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-fg mt-0.5 leading-snug">
                          {item.message}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 relative">
                        {item.dismissible && (
                          <div className="relative">
                            <button
                              type="button"
                              aria-label={`Options for ${item.title}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuRule((prev) =>
                                  prev === item.rule ? null : item.rule
                                );
                              }}
                              className="min-w-11 min-h-11 flex items-center justify-center rounded-control text-fg-3 hover:bg-sunken cursor-pointer"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>

                            {openMenuRule === item.rule && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-0 top-11 z-40 w-40 rounded-control border border-line bg-surface elevation-2 py-1 text-caption"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleSnoozeOrDismiss(
                                      item.rule,
                                      "snooze1",
                                      item.count
                                    )
                                  }
                                  className="w-full min-h-10 px-3 text-left text-fg hover:bg-sunken cursor-pointer"
                                >
                                  Snooze 1 day
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleSnoozeOrDismiss(
                                      item.rule,
                                      "snooze7",
                                      item.count
                                    )
                                  }
                                  className="w-full min-h-10 px-3 text-left text-fg hover:bg-sunken cursor-pointer"
                                >
                                  Snooze 7 days
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleSnoozeOrDismiss(
                                      item.rule,
                                      "dismiss",
                                      item.count
                                    )
                                  }
                                  className="w-full min-h-10 px-3 text-left text-bad hover:bg-bad-tint cursor-pointer"
                                >
                                  Dismiss
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        <Button
                          variant={isTopAction ? "primary" : "secondary"}
                          onClick={() => handleRunFocusAction(item)}
                        >
                          {item.actionLabel}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </Section>
            )}
          </section>

          {/* Block 3: Live now (Always shown) */}
          <section
            aria-labelledby="live-now-heading"
            aria-live="polite"
            className="pb-5 border-b border-line space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="live-now-heading"
                className="text-sm font-semibold text-fg tracking-tight"
              >
                Live now
              </h2>
              <div className="flex items-center gap-3 text-caption">
                <Link
                  href="/attendance"
                  className="min-h-11 inline-flex items-center font-semibold text-accent hover:underline"
                >
                  Attendance
                </Link>
                <Link
                  href="/seats"
                  className="min-h-11 inline-flex items-center font-semibold text-fg hover:underline"
                >
                  Seat matrix
                </Link>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-figure-lg font-semibold tabular-nums text-fg">
                  {dashboard.live.inside}
                  <span className="text-sm font-normal text-fg-3 ml-1.5">
                    / {dashboard.live.capacity} inside
                  </span>
                </p>
                <div className="flex items-center gap-2">
                  {dashboard.live.overstayCount > 0 && (
                    <span className="text-overline font-semibold uppercase tracking-wider text-warn tabular-nums">
                      {dashboard.live.overstayCount} OVERSTAY
                    </span>
                  )}
                  <span className="text-caption font-semibold text-accent tabular-nums">
                    {dashboard.live.occupancyPercent}%
                  </span>
                </div>
              </div>

              <div className="h-2 rounded-full bg-sunken overflow-hidden">
                <div
                  className="h-full bg-brand rounded-full transition-[width] duration-300 motion-reduce:transition-none"
                  style={{ width: `${dashboard.live.occupancyPercent}%` }}
                />
              </div>

              {dashboard.live.shifts.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-caption text-fg-2 tabular-nums">
                  {dashboard.live.shifts.map((sh) => (
                    <span key={sh.shiftId}>
                      <strong className="font-semibold text-fg">
                        {sh.freeSeats}
                      </strong>{" "}
                      free {sh.shiftName.toLowerCase()}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between text-overline text-fg-3 pt-0.5">
                <span className="tabular-nums">{updatedText}</span>
                {refreshError && (
                  <button
                    type="button"
                    onClick={() => void fetchDashboard()}
                    className="font-semibold text-bad hover:underline cursor-pointer"
                  >
                    Refresh failed | Retry
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (Setup OR Key numbers, Trend, Upcoming, Activity) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Phase 3: Setup checklist for new libraries */}
          {dashboard.setupChecklist && (
            <section
              aria-labelledby="setup-heading"
              className="pb-5 border-b border-line space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2
                    id="setup-heading"
                    className="text-sm font-semibold text-fg tracking-tight"
                  >
                    Library setup
                  </h2>
                  <p className="text-caption text-fg-3">
                    Complete these steps to unlock live metrics and trends.
                  </p>
                </div>
                <span className="text-caption font-semibold text-accent tabular-nums">
                  {dashboard.setupChecklist.completedCount}/
                  {dashboard.setupChecklist.totalCount}
                </span>
              </div>

              <div className="h-2 rounded-full bg-sunken overflow-hidden">
                <div
                  className="h-full bg-brand rounded-full transition-[width] duration-300 motion-reduce:transition-none"
                  style={{
                    width: `${Math.round(
                      (dashboard.setupChecklist.completedCount /
                        dashboard.setupChecklist.totalCount) *
                        100
                    )}%`,
                  }}
                />
              </div>

              <Section variant="bleed">
                {dashboard.setupChecklist.steps.map((step, idx) => (
                  <Link
                    key={step.id}
                    href={step.href}
                    className={`min-h-[48px] px-4 py-2.5 flex items-center justify-between gap-3 bg-surface hover:bg-sunken transition-colors ${
                      idx > 0 ? "border-t border-line" : ""
                    }`}
                  >
                    <span
                      className={`text-sm font-medium ${
                        step.completed
                          ? "line-through text-fg-3"
                          : "text-fg font-semibold"
                      }`}
                    >
                      {step.label}
                    </span>
                    <span
                      className={`text-overline font-semibold uppercase tracking-wider ${
                        step.completed ? "text-ok" : "text-accent"
                      }`}
                    >
                      {step.completed ? "Done" : "Start"}
                    </span>
                  </Link>
                ))}
              </Section>
            </section>
          )}

          {/* Block 4: Key numbers (Omitted for front-desk money tiles and new setup accounts) */}
          {dashboard.tiles && dashboard.tiles.length > 0 && (
            <section
              aria-labelledby="key-numbers-heading"
              className="pb-5 border-b border-line space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="key-numbers-heading"
                  className="text-sm font-semibold text-fg tracking-tight"
                >
                  Key numbers
                </h2>

                <div className="flex items-center gap-2">
                  <div
                    role="group"
                    aria-label="Date range"
                    className="inline-flex items-center rounded-control border border-line bg-sunken p-0.5 text-caption"
                  >
                    {(["today", "7d", "30d"] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => void handleRangeChange(r)}
                        className={`min-h-8 px-2.5 rounded-tag font-semibold uppercase tracking-wider text-overline transition-colors cursor-pointer ${
                          dashboard.range === r
                            ? "bg-surface text-fg"
                            : "text-fg-3 hover:text-fg"
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>

                  {dashboard.availableTileIds &&
                    dashboard.availableTileIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowCustomizeTiles(true)}
                        aria-label="Customize key numbers tiles"
                        className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-control border border-line bg-surface hover:bg-sunken text-fg-2 cursor-pointer"
                      >
                        <SlidersHorizontal className="w-4 h-4" />
                      </button>
                    )}
                </div>
              </div>

              <Section variant="bleed">
                <div className="grid grid-cols-2 divide-x divide-y divide-line">
                  {dashboard.tiles.map((tile) => {
                    const displayValue =
                      tile.kind === "money"
                        ? formatPaise(tile.value)
                        : tile.kind === "percent"
                          ? `${tile.value}%`
                          : tile.value.toLocaleString("en-IN");
                    return (
                      <Link
                        key={tile.id}
                        href={tile.link}
                        className="px-4 py-3.5 bg-surface hover:bg-sunken transition-colors flex flex-col justify-between gap-1 min-w-0"
                      >
                        <span className="text-overline font-semibold uppercase tracking-wider text-fg-3 truncate">
                          {tile.label}
                        </span>
                        <span
                          className={`text-figure-lg font-semibold tabular-nums tracking-tight truncate ${toneTextColor(
                            tile.tone
                          )}`}
                        >
                          {displayValue}
                        </span>
                        <span className="text-overline text-fg-3 truncate">
                          {tile.subLabel}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </Section>
            </section>
          )}

          {/* Block 5: Trend */}
          {dashboard.trend && (
            <DashboardTrendChart
              trend={dashboard.trend}
              onChangeMetric={(metric) => setTrendMetric(metric)}
            />
          )}

          {/* Block 6: Upcoming (Hidden when empty and no month-end summary) */}
          {((dashboard.upcoming && dashboard.upcoming.length > 0) ||
            dashboard.monthEndSummary) && (
            <section
              aria-labelledby="upcoming-heading"
              className="pb-5 border-b border-line space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="upcoming-heading"
                  className="text-sm font-semibold text-fg tracking-tight"
                >
                  Upcoming
                </h2>
                <Link
                  href="/memberships?filter=expiring"
                  className="min-h-11 inline-flex items-center gap-1 text-caption font-semibold text-accent hover:underline"
                >
                  <span>Passes</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {dashboard.monthEndSummary && (
                <div className="border-y border-line py-3 space-y-2">
                  <div className="flex items-center justify-between text-caption">
                    <span className="font-semibold uppercase tracking-wider text-fg">
                      Month-end summary ({dashboard.monthEndSummary.monthLabel})
                    </span>
                    <span className="tabular-nums font-semibold text-ok">
                      Collected{" "}
                      {formatPaise(dashboard.monthEndSummary.monthlyCollectionPaise)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-caption tabular-nums">
                    {(["0-30d", "31-60d", "61-90d", "90+d"] as const).map((b) => (
                      <div key={b} className="text-fg-2">
                        <span className="uppercase font-semibold text-overline">{b}: </span>
                        <span className="font-semibold text-fg">
                          {formatPaise(
                            dashboard.monthEndSummary!.standardBuckets[b].totalPaise
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {dashboard.upcoming && dashboard.upcoming.length > 0 && (
                <Section variant="bleed">
                  {dashboard.upcoming.map((item, idx) => (
                    <Link
                      key={item.id}
                      href={item.link}
                      className={`min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 bg-surface hover:bg-sunken transition-colors ${
                        idx > 0 ? "border-t border-line" : ""
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-fg truncate">
                          {item.title}
                        </p>
                        <p className="text-caption text-fg-2 truncate mt-0.5">
                          {item.subtitle}
                          {typeof item.duePaise === "number" && item.duePaise > 0
                            ? ` | Due ${formatPaise(item.duePaise)}`
                            : ""}
                        </p>
                      </div>
                      <span
                        className={`text-overline font-semibold uppercase tracking-wider shrink-0 ${toneTextColor(
                          item.tone
                        )}`}
                      >
                        {item.badgeLabel}
                      </span>
                    </Link>
                  ))}
                </Section>
              )}
            </section>
          )}

          {/* Block 7: Recent activity (Hidden when empty) */}
          {dashboard.activity && dashboard.activity.length > 0 && (
            <section aria-labelledby="activity-heading" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="activity-heading"
                  className="text-sm font-semibold text-fg tracking-tight"
                >
                  Recent activity
                </h2>
                <Link
                  href="/payments"
                  className="min-h-11 inline-flex items-center gap-1 text-caption font-semibold text-accent hover:underline"
                >
                  <span>Full log</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <Section variant="bleed">
                {dashboard.activity.map((act, idx) => (
                  <Link
                    key={act.id}
                    href={act.link}
                    className={`min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 bg-surface hover:bg-sunken transition-colors ${
                      idx > 0 ? "border-t border-line" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-fg truncate">
                        {act.title}
                      </p>
                      <p className="text-caption text-fg-2 truncate mt-0.5">
                        {act.context}
                        {typeof act.amountPaise === "number"
                          ? ` | ${formatPaise(act.amountPaise)}`
                          : ""}
                      </p>
                    </div>
                    <span
                      className={`text-overline font-semibold uppercase tracking-wider shrink-0 ${toneTextColor(
                        act.tone
                      )}`}
                    >
                      {act.statusLabel}
                    </span>
                  </Link>
                ))}
              </Section>
            </section>
          )}
        </div>
      </div>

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
