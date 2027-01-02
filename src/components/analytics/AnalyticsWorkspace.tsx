"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Building2,
  Clock,
  PieChart,
  RefreshCw,
  TrendingUp,
  Users,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { SummaryBar } from "@/components/ui/SummaryBar";
import {
  DonutPieChart as AnalyticsPieChart,
  PIE_PALETTE,
} from "@/components/ui/DonutPieChart";
import { formatPaise } from "@/lib/money";
import type { AnalyticsModulePayload } from "@/lib/domain/analytics-engine";

type AnalyticsTab = "overview" | "space" | "retention" | "funnel";

const ANALYTICS_TABS: Array<{
  id: AnalyticsTab;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "space", label: "Space & Hours", icon: Clock },
  { id: "retention", label: "Retention & Churn", icon: Users },
  { id: "funnel", label: "Funnel & Revenue", icon: TrendingUp },
];

function addDaysIsoLocal(isoDate: string, deltaDays: number): string {
  const base = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(base.getTime())) return isoDate;
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

function formatDurationMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return "0m";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function AnalyticsPipelineFunnel({
  stages,
}: {
  stages: Array<{
    stageId: string;
    label: string;
    count: number;
    percent: number;
  }>;
}) {
  const lostStage = stages.find((s) => s.stageId === "lost");
  const progression = stages.filter((s) => s.stageId !== "lost");
  const stepCount = Math.max(1, progression.length);
  const wonCount =
    progression.find((s) => s.stageId === "converted")?.count ?? 0;
  const activeCount = progression
    .filter((s) => s.stageId !== "converted")
    .reduce((acc, s) => acc + s.count, 0);

  return (
    <div className="space-y-4">
      <div
        role="img"
        aria-label="Pipeline Funnel"
        className="space-y-1.5"
      >
        {progression.map((st, idx) => {
          const isWon = st.stageId === "converted";
          const topHalf = 50 - (idx / stepCount) * 24;
          const bottomHalf = 50 - ((idx + 1) / stepCount) * 24;
          const topLeft = 50 - topHalf;
          const topRight = 50 + topHalf;
          const bottomLeft = 50 - bottomHalf;
          const bottomRight = 50 + bottomHalf;

          const fillVar =
            st.count > 0
              ? isWon
                ? "var(--ok)"
                : "var(--accent)"
              : "var(--sunken)";

          return (
            <div
              key={st.stageId}
              className="grid grid-cols-[minmax(76px,1fr)_minmax(84px,120px)_auto] sm:grid-cols-[minmax(104px,1fr)_minmax(120px,160px)_auto] items-center gap-2 sm:gap-3"
            >
              <span
                className={`min-w-0 truncate font-medium ${
                  st.count > 0 ? "text-fg" : "text-fg-3"
                }`}
              >
                {st.label}
              </span>

              <svg
                viewBox="0 0 100 24"
                preserveAspectRatio="none"
                className="w-full h-6 block"
                aria-hidden="true"
              >
                <polygon
                  points={`${topLeft},1 ${topRight},1 ${bottomRight},23 ${bottomLeft},23`}
                  fill={fillVar}
                  opacity={st.count > 0 ? 1 : 0.75}
                />
              </svg>

              <span
                className={`tabular-nums text-right whitespace-nowrap font-semibold ${
                  st.count > 0
                    ? isWon
                      ? "text-ok"
                      : "text-fg"
                    : "text-fg-3 font-normal"
                }`}
              >
                {st.count} ({st.percent}%)
              </span>
            </div>
          );
        })}
      </div>

      <div className="pt-3 border-t border-line flex flex-wrap items-center gap-2 text-caption tabular-nums">
        <Badge variant="neutral">In Pipeline: {activeCount}</Badge>
        <Badge variant="active">Joined: {wonCount}</Badge>
        <Badge variant={lostStage && lostStage.count > 0 ? "overdue" : "neutral"}>
          Lost: {lostStage?.count ?? 0} ({lostStage?.percent ?? 0}%)
        </Badge>
      </div>
    </div>
  );
}

export function AnalyticsWorkspace() {
  const {
    branches,
    plans,
    shifts,
    shiftsEnabled,
    sessionUser,
    isAuthReady,
    hasUserPermission,
    currentBranchId,
  } = useStudySpace();

  const [activeTab, setActiveTab] = useState<AnalyticsTab>("overview");
  const [todayIso, setTodayIso] = useState(() => new Date().toISOString().slice(0, 10));
  const [dateFrom, setDateFrom] = useState(() =>
    addDaysIsoLocal(new Date().toISOString().slice(0, 10), -29)
  );
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [branchFilter, setBranchFilter] = useState(() =>
    currentBranchId && currentBranchId !== "ALL" ? currentBranchId : ""
  );
  const [planFilter, setPlanFilter] = useState("");
  const [shiftFilter, setShiftFilter] = useState("");

  const [payload, setPayload] = useState<AnalyticsModulePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useRegisterMobileActions(
    {
      hideMobileSearch: true,
    },
    []
  );

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const canViewFinancials = hasUserPermission("REPORTS_FINANCIAL_VIEW");
  const canViewLeads = hasUserPermission("LEAD_REPORTS");
  const canViewAnalytics = canViewFinancials || canViewLeads;
  const isBranchLocked =
    Boolean(sessionUser?.authenticatedByCookie) &&
    sessionUser?.canonicalRole !== "LIBRARY_OWNER" &&
    sessionUser?.canonicalRole !== "PLATFORM_ADMIN" &&
    sessionUser?.branchAccessMode === "LOCKED" &&
    Boolean(sessionUser?.defaultBranchId);

  useEffect(() => {
    setTodayIso(new Date().toISOString().slice(0, 10));
  }, []);

  const loadAnalytics = useCallback(async () => {
    if (!authReady || isPlatformAdmin || !canViewAnalytics) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (dateFrom) qs.set("from", dateFrom);
      if (dateTo) qs.set("to", dateTo);
      if (branchFilter) qs.set("branchId", branchFilter);
      if (planFilter) qs.set("planId", planFilter);
      if (shiftFilter) qs.set("shiftId", shiftFilter);

      const res = await fetch(
        `/api/analytics${qs.toString() ? `?${qs.toString()}` : ""}`,
        { cache: "no-store" }
      );
      const data = (await res.json().catch(() => null)) as
        | (AnalyticsModulePayload & { success?: boolean; error?: string })
        | null;
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || `Failed to load analytics (HTTP ${res.status})`);
      }
      setPayload(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load analytics.");
    } finally {
      setLoading(false);
    }
  }, [
    authReady,
    isPlatformAdmin,
    canViewAnalytics,
    dateFrom,
    dateTo,
    branchFilter,
    planFilter,
    shiftFilter,
  ]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  if (!authReady) {
    return (
      <div
        data-testid="loading-skeleton"
        aria-busy="true"
        className="space-y-4 animate-pulse"
      >
        <div className="h-7 w-44 rounded-control bg-sunken" />
        <div className="h-24 rounded-container bg-sunken" />
      </div>
    );
  }

  if (isPlatformAdmin) {
    return (
      <AccessRestrictedCard
        title="Access Restricted"
        description="Library analytics require a library workspace account."
        backHref="/settings"
        backLabel="Open Settings"
      />
    );
  }

  if (!canViewAnalytics) {
    return (
      <AccessRestrictedCard
        title="Analytics Access Restricted"
        description="Your role does not currently have permission to view financial or enquiry analytics."
      />
    );
  }

  const last7From = addDaysIsoLocal(todayIso, -6);
  const last30From = addDaysIsoLocal(todayIso, -29);
  const thisMonthFrom = `${todayIso.slice(0, 7)}-01`;
  const last90From = addDaysIsoLocal(todayIso, -89);

  const activePreset =
    dateFrom === last7From && dateTo === todayIso
      ? "7d"
      : dateFrom === last30From && dateTo === todayIso
      ? "30d"
      : dateFrom === thisMonthFrom && dateTo === todayIso
      ? "month"
      : dateFrom === last90From && dateTo === todayIso
      ? "90d"
      : "custom";

  const headline = payload?.headline;
  const deltaStr =
    headline?.collectionsDeltaPercent !== null &&
    headline?.collectionsDeltaPercent !== undefined
      ? `${headline.collectionsDeltaPercent >= 0 ? "+" : ""}${headline.collectionsDeltaPercent}% vs prior period`
      : "Selected window";

  const heatmapHours = payload?.spaceUtilization.attendanceHeatmap ?? [];
  const maxCheckIns = Math.max(1, ...heatmapHours.map((h) => h.checkIns));
  const peakHour = payload?.spaceUtilization.peakHour ?? null;

  const weekdayDist = payload?.spaceUtilization.weekdayDistribution ?? [];
  const maxWeekday = Math.max(1, ...weekdayDist.map((d) => d.checkIns));

  const renderSpaceHourlySection = () => (
    <Section variant="bleed">
      <div className="px-4 sm:px-6 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-fg">
            Hourly Attendance Rhythm (06:00–23:00)
          </h2>
          <p className="text-caption text-fg-3 mt-0.5">
            Full-day check-in distribution across study rooms for the selected filters.
          </p>
        </div>
        {peakHour && peakHour.checkIns > 0 && (
          <Badge variant="active">
            Peak: {peakHour.hour} ({peakHour.checkIns} check-ins)
          </Badge>
        )}
      </div>

      {heatmapHours.every((h) => h.checkIns === 0) ? (
        <p className="p-6 text-caption text-fg-3 text-center">
          No check-in activity recorded for the selected date range and filters.
        </p>
      ) : (
        <div className="p-4 sm:p-6">
          <div className="grid grid-cols-6 sm:grid-cols-9 lg:grid-cols-18 gap-x-1.5 gap-y-4 sm:gap-2 items-end pt-2">
            {heatmapHours.map((h) => {
              const heightPct = Math.max(
                8,
                Math.round((h.checkIns / maxCheckIns) * 100)
              );
              const isPeak = peakHour?.hour === h.hour && h.checkIns > 0;
              return (
                <div
                  key={h.hour}
                  className="flex flex-col items-center justify-end h-20 sm:h-28 gap-1"
                >
                  <span className="text-overline font-semibold tabular-nums text-fg-2">
                    {h.checkIns}
                  </span>
                  <div className="w-full flex-1 flex items-end">
                    <div
                      className={`w-full rounded-tag transition-all ${
                        isPeak ? "bg-accent" : "bg-accent-soft"
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-overline tabular-nums text-fg-3">
                    {h.hour.slice(0, 2)}h
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Section>
  );

  const renderSpaceCapacityBreakdown = () => {
    const sb = payload?.spaceUtilization.seatTypeBreakdown;
    const fz = payload?.spaceUtilization.floorZoneBreakdown ?? [];
    const shiftsOcc = payload?.spaceUtilization.shiftOccupancy ?? [];
    const att = payload?.attendancePatterns;

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Section variant="card" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-fg flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-accent" />
                Seat Category Utilization
              </h2>
              <span className="text-caption tabular-nums text-fg-3">
                {headline?.occupiedSeats ?? 0} / {headline?.totalActiveSeats ?? 0} active
              </span>
            </div>

            {sb && (() => {
              const totalActive = headline?.totalActiveSeats ?? 0;
              const occupiedActive = headline?.occupiedSeats ?? 0;
              const vacantActive = Math.max(0, totalActive - occupiedActive);
              const occPct = headline?.occupancyRatePercent ?? 0;
              const resPct =
                sb.reservedTotal > 0
                  ? Math.round((sb.reservedOccupied / sb.reservedTotal) * 100)
                  : 0;
              const fltPct =
                sb.floatingTotal > 0
                  ? Math.round((sb.floatingOccupied / sb.floatingTotal) * 100)
                  : 0;
              const acPct =
                sb.acTotal > 0 ? Math.round((sb.acOccupied / sb.acTotal) * 100) : 0;
              const nonAcPct =
                sb.nonAcTotal > 0
                  ? Math.round((sb.nonAcOccupied / sb.nonAcTotal) * 100)
                  : 0;

              return (
                <div className="space-y-3">
                  <AnalyticsPieChart
                    title="Seat Category Utilization"
                    centerValue={`${occPct}%`}
                    centerLabel="Occupied"
                    emptyRemainderLabel="Available Seats"
                    emptyRemainderValue={vacantActive}
                    slices={[
                      {
                        id: "reserved",
                        label: "Reserved Desks",
                        value: sb.reservedOccupied,
                        displayRight: `${sb.reservedOccupied}/${sb.reservedTotal} (${resPct}%)`,
                        strokeVar: PIE_PALETTE[0].strokeVar,
                        dotClass: PIE_PALETTE[0].dotClass,
                      },
                      {
                        id: "floating",
                        label: "Floating Pool",
                        value: sb.floatingOccupied,
                        displayRight: `${sb.floatingOccupied}/${sb.floatingTotal} (${fltPct}%)`,
                        strokeVar: PIE_PALETTE[1].strokeVar,
                        dotClass: PIE_PALETTE[1].dotClass,
                      },
                    ]}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-line text-caption tabular-nums">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-fg-2">AC Zones</span>
                      <span className="font-semibold text-fg">
                        {sb.acOccupied}/{sb.acTotal} ({acPct}%)
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-fg-2">Non-AC Zones</span>
                      <span className="font-semibold text-fg">
                        {sb.nonAcOccupied}/{sb.nonAcTotal} ({nonAcPct}%)
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {shiftsOcc.length > 0 && (() => {
              const totalShiftOcc = shiftsOcc.reduce(
                (acc, sh) => acc + sh.occupiedSeats,
                0
              );
              const shiftTotalSeats = shiftsOcc[0]?.totalSeats ?? 0;
              return (
                <div className="pt-3 border-t border-line space-y-3 text-caption">
                  <p className="text-overline font-semibold uppercase tracking-wider text-fg-3">
                    Shift Fill Rate
                  </p>
                  <AnalyticsPieChart
                    title="Shift Fill Rate"
                    centerValue={String(totalShiftOcc)}
                    centerLabel="Bookings"
                    emptyRemainderValue={
                      totalShiftOcc === 0 ? Math.max(1, shiftTotalSeats) : 0
                    }
                    slices={shiftsOcc.map((sh, idx) => {
                      const palette = PIE_PALETTE[idx % PIE_PALETTE.length];
                      return {
                        id: sh.shiftId,
                        label: sh.shiftName,
                        value: sh.occupiedSeats,
                        displayRight: `${sh.occupiedSeats}/${sh.totalSeats} (${sh.occupancyPercent}%)`,
                        strokeVar: palette.strokeVar,
                        dotClass: palette.dotClass,
                      };
                    })}
                  />
                </div>
              );
            })()}
          </Section>

          <Section variant="card" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-fg flex items-center gap-2">
                <Clock className="w-4 h-4 text-accent" />
                Weekday Footfall &amp; Session Patterns
              </h2>
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-2 items-end h-24 pt-1">
              {weekdayDist.map((d) => {
                const hPct = Math.max(8, Math.round((d.checkIns / maxWeekday) * 100));
                return (
                  <div
                    key={d.day}
                    className="flex flex-col items-center justify-end h-full gap-1"
                  >
                    <span className="text-overline tabular-nums text-fg-2 font-semibold">
                      {d.checkIns}
                    </span>
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className="w-full rounded-tag bg-accent-soft"
                        style={{ height: `${hPct}%` }}
                      />
                    </div>
                    <span className="text-overline text-fg-3">{d.day}</span>
                  </div>
                );
              })}
            </div>

            {att ? (
              <div className="pt-3 border-t border-line space-y-3 text-caption">
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2 tabular-nums">
                  <div className="p-2 sm:p-2.5 rounded-control bg-sunken min-w-0">
                    <div className="text-overline uppercase text-fg-3 truncate">Avg Session</div>
                    <div className="font-semibold text-fg mt-0.5 truncate">
                      {formatDurationMinutes(att.avgSessionMinutes)}
                    </div>
                  </div>
                  <div className="p-2 sm:p-2.5 rounded-control bg-sunken min-w-0">
                    <div className="text-overline uppercase text-fg-3 truncate">Median</div>
                    <div className="font-semibold text-fg mt-0.5 truncate">
                      {formatDurationMinutes(att.medianSessionMinutes)}
                    </div>
                  </div>
                  <div className="p-2 sm:p-2.5 rounded-control bg-sunken min-w-0">
                    <div className="text-overline uppercase text-fg-3 truncate">Overstays</div>
                    <div className="font-semibold text-fg mt-0.5 truncate">
                      {att.overstayCount}
                      {att.overstayCount > 0
                        ? ` (${att.avgOverstayMinutes}m)`
                        : ""}
                    </div>
                  </div>
                </div>

                {att.sourceBreakdown.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-overline font-semibold uppercase tracking-wider text-fg-3">
                      Check-in Channels
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {att.sourceBreakdown.map((src) => (
                        <Badge key={src.source} variant="neutral">
                          {src.source.replace(/_/g, " ")}: {src.count} ({src.sharePercent}%)
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-caption text-fg-3 pt-2 border-t border-line">
                Attendance module is disabled for this workspace.
              </p>
            )}
          </Section>
        </div>

        {fz.length > 0 && (
          <Section variant="bleed">
            <div className="px-4 sm:px-6 py-4 border-b border-line">
              <h2 className="text-sm font-semibold text-fg">
                Floor &amp; Zone Occupancy Yield
              </h2>
              <p className="text-caption text-fg-3 mt-0.5">
                Active seat fill rate and period collections grouped by floor and zone.
              </p>
            </div>

            <div className="sm:hidden divide-y divide-line text-caption tabular-nums">
              {fz.map((row) => (
                <div
                  key={`${row.floor}-${row.zone}`}
                  className="px-4 py-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-fg">
                      Floor {row.floor},{" "}
                      <span className="capitalize font-medium text-fg-2">
                        {row.zone.replace(/_/g, " ").toLowerCase()}
                      </span>
                    </span>
                    <span className="font-semibold text-accent">
                      {row.occupancyPercent}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-fg-3">
                    <span>
                      {row.occupiedSeats} / {row.totalSeats} seats
                    </span>
                    {canViewFinancials && (
                      <span className="font-semibold text-fg">
                        {formatPaise(row.revenuePaise)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-caption">
                <thead className="sticky top-0 z-10 bg-page">
                  <tr className="h-10 border-b border-line text-fg-3 text-overline uppercase tracking-wider">
                    <th className="py-2 px-4 sm:px-6">Floor</th>
                    <th className="py-2 px-4">Zone</th>
                    <th className="py-2 px-4">Occupied / Active</th>
                    <th className="py-2 px-4">Occupancy %</th>
                    {canViewFinancials && (
                      <th className="py-2 px-4 sm:px-6 text-right">Collections</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line tabular-nums">
                  {fz.map((row) => (
                    <tr
                      key={`${row.floor}-${row.zone}`}
                      className="h-12 hover:bg-sunken transition-colors"
                    >
                      <td className="py-2 px-4 sm:px-6 font-semibold text-fg">
                        Floor {row.floor}
                      </td>
                      <td className="py-2 px-4 text-fg-2 capitalize">
                        {row.zone.replace(/_/g, " ").toLowerCase()}
                      </td>
                      <td className="py-2 px-4 text-fg-2">
                        {row.occupiedSeats} / {row.totalSeats}
                      </td>
                      <td className="py-2 px-4 font-semibold text-accent">
                        {row.occupancyPercent}%
                      </td>
                      {canViewFinancials && (
                        <td className="py-2 px-4 sm:px-6 text-right font-semibold text-fg">
                          {formatPaise(row.revenuePaise)}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        )}
      </div>
    );
  };

  const renderRetentionSection = () => {
    const ret = payload?.retentionAndChurn;
    if (!ret) return null;

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Section variant="bleed">
            <div className="px-4 sm:px-6 py-4 border-b border-line">
              <h2 className="text-sm font-semibold text-fg">
                Monthly Member Lifecycle (6 Months)
              </h2>
              <p className="text-caption text-fg-3 mt-0.5">
                New enrollments, renewals, exits, and net growth by month.
              </p>
            </div>
            <div className="sm:hidden divide-y divide-line text-caption tabular-nums">
              {ret.monthlyLifecycle.map((m) => (
                <div key={m.month} className="px-4 py-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-fg">{m.month}</span>
                    <span
                      className={`font-semibold ${
                        m.netGrowth >= 0 ? "text-fg" : "text-bad"
                      }`}
                    >
                      Net {m.netGrowth >= 0 ? `+${m.netGrowth}` : m.netGrowth}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-overline">
                    <span className="text-ok font-medium">
                      +{m.admissions} Admitted
                    </span>
                    <span className="text-accent font-medium text-center">
                      {m.renewals} Renewed
                    </span>
                    <span className="text-bad text-right">
                      {m.exits} Exited
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-caption">
                <thead className="sticky top-0 z-10 bg-page">
                  <tr className="h-10 border-b border-line text-fg-3 text-overline uppercase tracking-wider">
                    <th className="py-2 px-4 sm:px-6">Month</th>
                    <th className="py-2 px-4 text-right">Admissions</th>
                    <th className="py-2 px-4 text-right">Renewals</th>
                    <th className="py-2 px-4 text-right">Exits</th>
                    <th className="py-2 px-4 sm:px-6 text-right">Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line tabular-nums">
                  {ret.monthlyLifecycle.map((m) => (
                    <tr key={m.month} className="h-12 hover:bg-sunken transition-colors">
                      <td className="py-2 px-4 sm:px-6 font-semibold text-fg">
                        {m.month}
                      </td>
                      <td className="py-2 px-4 text-right text-ok font-medium">
                        +{m.admissions}
                      </td>
                      <td className="py-2 px-4 text-right text-accent font-medium">
                        {m.renewals}
                      </td>
                      <td className="py-2 px-4 text-right text-bad">
                        {m.exits}
                      </td>
                      <td
                        className={`py-2 px-4 sm:px-6 text-right font-semibold ${
                          m.netGrowth >= 0 ? "text-fg" : "text-bad"
                        }`}
                      >
                        {m.netGrowth >= 0 ? `+${m.netGrowth}` : m.netGrowth}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section variant="bleed">
            <div className="px-4 sm:px-6 py-4 border-b border-line flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-fg">Join Cohort Retention</h2>
                <p className="text-caption text-fg-3 mt-0.5">
                  Share of each join month remaining active today.
                </p>
              </div>
              <Badge variant="neutral">{ret.renewalRatePercent}% 7d renewal</Badge>
            </div>
            {ret.cohortRetention.length === 0 ? (
              <p className="p-6 text-caption text-fg-3 text-center">
                No join cohort history available yet.
              </p>
            ) : (
              <div className="divide-y divide-line text-caption tabular-nums">
                {ret.cohortRetention.map((c) => (
                  <div
                    key={c.month}
                    className="px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-fg">{c.month}</span>
                      <span className="sm:hidden text-fg-2 whitespace-nowrap">
                        {c.stillActive}/{c.totalJoined} ({c.retentionPercent}%)
                      </span>
                    </div>
                    <div className="flex items-center gap-3 flex-1 sm:max-w-xs">
                      <div className="flex-1 h-2 rounded-full bg-sunken overflow-hidden">
                        <div
                          className="h-full bg-accent rounded-full"
                          style={{ width: `${Math.min(100, c.retentionPercent)}%` }}
                        />
                      </div>
                      <span className="hidden sm:inline text-fg-2 whitespace-nowrap">
                        {c.stillActive}/{c.totalJoined} ({c.retentionPercent}%)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>

        <Section variant="bleed">
          <div className="px-4 sm:px-6 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-fg">
                Silent Churn Risk ({ret.silentChurnRiskCount})
              </h2>
              <p className="text-caption text-fg-3 mt-0.5">
                Active paid members with zero check-ins in 14+ days or low attendance near expiry.
              </p>
            </div>
            <Link
              href="/students?tab=expiring"
              className={buttonClasses({ variant: "secondary", size: "sm" })}
            >
              <span>Follow up in Members</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {ret.silentChurnRisk.length === 0 ? (
            <p className="p-6 text-caption text-fg-3 text-center">
              No silent churn risk alerts detected for the current scope.
            </p>
          ) : (
            <div className="divide-y divide-line text-caption">
              {ret.silentChurnRisk.map((item) => (
                <Link
                  key={item.studentId}
                  href={`/students/${encodeURIComponent(item.studentId)}`}
                  className="px-4 sm:px-6 py-3 min-h-11 flex items-center justify-between gap-3 hover:bg-sunken transition-colors"
                >
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-x-2.5 gap-y-0.5 min-w-0">
                    <span className="font-mono font-semibold text-fg shrink-0">
                      {item.studentCode}
                    </span>
                    <span className="font-medium text-fg truncate">
                      {item.displayLabel}
                    </span>
                    <span className="font-mono text-fg-3 shrink-0">
                      {item.seatCode}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <Badge
                      variant={
                        item.reason === "LOW_USAGE_EXPIRING" ? "expiring" : "neutral"
                      }
                    >
                      {item.reason === "LOW_USAGE_EXPIRING"
                        ? `Expiring in ${item.daysLeft ?? 0}d`
                        : item.daysSinceLastCheckIn !== null
                        ? `${item.daysSinceLastCheckIn}d absent`
                        : "Never checked in"}
                    </Badge>
                    <ArrowUpRight className="w-3.5 h-3.5 text-fg-3" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Section>
      </div>
    );
  };

  const renderFunnelAndRevenueSection = () => {
    const funnel = payload?.leadFunnel;
    const rev = payload?.revenueIntelligence;

    return (
      <div className="space-y-6">
        {funnel && (
          <Section variant="bleed">
            <div className="px-4 sm:px-6 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-fg">
                  Enquiry Conversion &amp; Source ROI
                </h2>
                <p className="text-caption text-fg-3 mt-0.5">
                  Scoped to selected dates and branch.
                </p>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption tabular-nums">
                <span>
                  Enquiries: <strong className="text-fg">{funnel.totalLeads}</strong>
                </span>
                <span>
                  Conversion:{" "}
                  <strong className="text-ok">{funnel.conversionRatePercent}%</strong>
                </span>
                <span>
                  Median 1st Response:{" "}
                  <strong className="text-fg">
                    {funnel.medianResponseMinutes !== null
                      ? `${funnel.medianResponseMinutes}m`
                      : "N/A"}
                  </strong>
                </span>
              </div>
            </div>

            <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-6 text-caption">
              <div className="space-y-2.5">
                <p className="text-overline font-semibold uppercase tracking-wider text-fg-3">
                  Pipeline Funnel
                </p>
                <AnalyticsPipelineFunnel stages={funnel.stages} />
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="text-overline font-semibold uppercase tracking-wider text-fg-3">
                    Top Acquisition Sources
                  </p>
                  <div className="divide-y divide-line border border-line rounded-control">
                    {funnel.sources.length === 0 ? (
                      <p className="p-3 text-fg-3">No source data in selected window.</p>
                    ) : (
                      funnel.sources.map((src) => (
                        <div
                          key={src.source}
                          className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 tabular-nums"
                        >
                          <span className="font-medium text-fg">{src.source}</span>
                          <span className="text-fg-2">
                            {src.total} enquiries / {src.won} joined ({src.conversionPercent}%)
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {funnel.lostReasons.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-overline font-semibold uppercase tracking-wider text-fg-3">
                      Lost Reasons
                    </p>
                    <div className="divide-y divide-line border border-line rounded-control">
                      {funnel.lostReasons.map((lr) => (
                        <div
                          key={lr.reason}
                          className="px-3 py-2 flex justify-between tabular-nums"
                        >
                          <span className="text-fg">{lr.reason}</span>
                          <span className="font-semibold text-bad">{lr.count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </Section>
        )}

        {rev && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Section variant="card" className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-fg flex items-center gap-2">
                    <PieChart className="w-4 h-4 text-accent" />
                    Payment Mode Mix
                  </h2>
                  <span className="text-caption tabular-nums font-semibold text-fg">
                    {formatPaise(rev.totalCollectionsPaise)}
                  </span>
                </div>

                {rev.byMethod.length === 0 ? (
                  <p className="text-caption text-fg-3 py-4">
                    No receipts recorded in this window.
                  </p>
                ) : (
                  <AnalyticsPieChart
                    title="Payment Mode Mix"
                    centerValue={formatPaise(rev.totalCollectionsPaise)}
                    centerLabel="Total"
                    slices={rev.byMethod.map((row, idx) => {
                      const palette = PIE_PALETTE[idx % PIE_PALETTE.length];
                      return {
                        id: row.method,
                        label: `${row.method.replace(/_/g, " ")} (${row.count})`,
                        value: Math.max(0, row.amountPaise),
                        displayRight: `${formatPaise(row.amountPaise)} (${row.sharePercent}%)`,
                        strokeVar: palette.strokeVar,
                        dotClass: palette.dotClass,
                      };
                    })}
                  />
                )}
              </Section>

              <Section variant="card" className="space-y-4">
                <h2 className="text-sm font-semibold text-fg">
                  Plan Revenue Yield
                </h2>
                {rev.byPlan.length === 0 ? (
                  <p className="text-caption text-fg-3 py-4">
                    No active plans or receipts in this window.
                  </p>
                ) : (
                  <div className="divide-y divide-line text-caption tabular-nums">
                    {rev.byPlan.map((p) => (
                      <div
                        key={p.planId}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-fg truncate">
                            {p.planName}
                          </div>
                          <div className="text-overline text-fg-3">
                            {p.memberCount} active members
                          </div>
                        </div>
                        <span className="font-semibold text-fg shrink-0">
                          {formatPaise(p.revenuePaise)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Section>
            </div>

            {rev.branchComparison.length > 0 && (
              <Section variant="bleed">
                <div className="px-4 sm:px-6 py-4 border-b border-line flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-fg flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-accent" />
                      Multi-Branch Performance Comparison
                    </h2>
                    <p className="text-caption text-fg-3 mt-0.5">
                      Consolidated side-by-side branch occupancy, revenue, margin, and dues.
                    </p>
                  </div>
                </div>
                <div className="sm:hidden divide-y divide-line text-caption tabular-nums">
                  {rev.branchComparison.map((br) => (
                    <div key={br.branchId} className="px-4 py-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-fg">{br.branchName}</span>
                        <span className="font-semibold text-accent">
                          {br.occupancyPercent}% occupied
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-fg-2">
                        <span>
                          Members:{" "}
                          <strong className="text-fg">{br.activeMembers}</strong>
                        </span>
                        <span className="text-right">
                          Collections:{" "}
                          <strong className="text-fg">
                            {formatPaise(br.collectionsPaise)}
                          </strong>
                        </span>
                        <span>
                          Margin: <strong className="text-fg">{br.netMarginPercent}%</strong>
                        </span>
                        <span className="text-right">
                          Dues:{" "}
                          <strong className="text-bad">
                            {formatPaise(br.overdueDuesPaise)}
                          </strong>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-left text-caption">
                    <thead className="sticky top-0 z-10 bg-page">
                      <tr className="h-10 border-b border-line text-fg-3 text-overline uppercase tracking-wider">
                        <th className="py-2 px-4 sm:px-6">Branch</th>
                        <th className="py-2 px-4 text-right">Members</th>
                        <th className="py-2 px-4 text-right">Occupancy</th>
                        <th className="py-2 px-4 text-right">Collections</th>
                        <th className="py-2 px-4 text-right">Margin %</th>
                        <th className="py-2 px-4 sm:px-6 text-right">Overdue Dues</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line tabular-nums">
                      {rev.branchComparison.map((br) => (
                        <tr
                          key={br.branchId}
                          className="h-12 hover:bg-sunken transition-colors"
                        >
                          <td className="py-2 px-4 sm:px-6 font-semibold text-fg">
                            {br.branchName}
                          </td>
                          <td className="py-2 px-4 text-right text-fg-2">
                            {br.activeMembers}
                          </td>
                          <td className="py-2 px-4 text-right font-medium text-accent">
                            {br.occupancyPercent}%
                          </td>
                          <td className="py-2 px-4 text-right font-semibold text-fg">
                            {formatPaise(br.collectionsPaise)}
                          </td>
                          <td className="py-2 px-4 text-right text-fg-2">
                            {br.netMarginPercent}%
                          </td>
                          <td className="py-2 px-4 sm:px-6 text-right font-medium text-bad">
                            {formatPaise(br.overdueDuesPaise)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Analytics"
        subtitle="Occupancy yield, attendance rhythms, retention cohorts, and funnel performance."
        hideOnMobile
      />

      {/* Unified Filter Bar */}
      <div className="bg-surface rounded-container border border-line p-3.5 space-y-3 text-caption">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-overline uppercase tracking-wider font-semibold text-fg-3 mr-1">
            Period
          </span>
          {(
            [
              { id: "7d", label: "Last 7 Days", from: last7From, to: todayIso },
              { id: "30d", label: "Last 30 Days", from: last30From, to: todayIso },
              { id: "month", label: "This Month", from: thisMonthFrom, to: todayIso },
              { id: "90d", label: "Last 90 Days", from: last90From, to: todayIso },
            ] as const
          ).map((preset) => (
            <Button
              key={preset.id}
              type="button"
              size="sm"
              variant={activePreset === preset.id ? "primary" : "secondary"}
              onClick={() => {
                setDateFrom(preset.from);
                setDateTo(preset.to);
              }}
              className="min-h-11 lg:min-h-8 !px-3 !text-caption"
            >
              {preset.label}
            </Button>
          ))}
        </div>

        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            shiftsEnabled ? "lg:grid-cols-6" : "lg:grid-cols-5"
          } gap-2.5 items-end`}
        >
          <div>
            <label className="block font-semibold text-fg-2 mb-1">From Date</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block font-semibold text-fg-2 mb-1">To Date</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block font-semibold text-fg-2 mb-1">Branch</label>
            <SelectDropdown
              className="w-full"
              disabled={isBranchLocked}
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              options={[
                { value: "", label: "All Branches" },
                ...branches.map((b) => ({ value: b.id, label: b.name })),
              ]}
            />
          </div>
          <div>
            <label className="block font-semibold text-fg-2 mb-1">Plan</label>
            <SelectDropdown
              className="w-full"
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value)}
              options={[
                { value: "", label: "All Plans" },
                ...plans.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
          </div>
          {shiftsEnabled && (
            <div>
              <label className="block font-semibold text-fg-2 mb-1">Shift</label>
              <SelectDropdown
                className="w-full"
                value={shiftFilter}
                onChange={(e) => setShiftFilter(e.target.value)}
                options={[
                  { value: "", label: "All Shifts" },
                  ...shifts.map((s) => ({ value: s.id, label: s.name })),
                ]}
              />
            </div>
          )}
          <div>
            <Button
              variant="secondary"
              onClick={() => {
                setDateFrom(last30From);
                setDateTo(todayIso);
                if (!isBranchLocked) setBranchFilter("");
                setPlanFilter("");
                setShiftFilter("");
              }}
              className="w-full"
            >
              Reset
            </Button>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <nav
        aria-label="Analytics sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-line"
      >
        {ANALYTICS_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <Button
              key={tab.id}
              type="button"
              size="sm"
              variant={isActive ? "primary" : "ghost"}
              onClick={() => setActiveTab(tab.id)}
              aria-current={isActive ? "page" : undefined}
              className="whitespace-nowrap shrink-0 min-h-11 lg:min-h-9"
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </Button>
          );
        })}
      </nav>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-control bg-bad-tint border border-line flex items-center justify-between gap-3 text-caption text-bad"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button
            variant="danger"
            size="sm"
            onClick={() => void loadAnalytics()}
            className="shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </Button>
        </div>
      )}

      {loading && !payload && (
        <div
          data-testid="loading-skeleton"
          aria-busy="true"
          className="space-y-4 animate-pulse"
        >
          <div className="h-20 rounded-container bg-sunken border border-line" />
          <div className="h-44 rounded-container bg-sunken border border-line" />
        </div>
      )}

      {payload && (
        <>
          <SummaryBar
            items={[
              ...(canViewFinancials && headline?.collectionsPaise !== null
                ? [
                    {
                      label: "Collections",
                      value: formatPaise(headline?.collectionsPaise ?? 0),
                      subLabel: deltaStr,
                      tone: "ok" as const,
                    },
                  ]
                : []),
              {
                label: "Occupancy",
                value: `${headline?.occupancyRatePercent ?? 0}%`,
                subLabel:
                  headline?.arpsPaise !== null && headline?.arpsPaise !== undefined
                    ? `${headline.occupiedSeats}/${headline.totalActiveSeats} seats, ARPS ${formatPaise(headline.arpsPaise)}`
                    : `${headline?.occupiedSeats ?? 0} of ${headline?.totalActiveSeats ?? 0} seats`,
              },
              {
                label: "7d Renewal Rate",
                value: `${headline?.renewalRatePercent ?? 0}%`,
                subLabel: `${headline?.activeMembers ?? 0} active passes`,
                tone:
                  (headline?.renewalRatePercent ?? 0) >= 70
                    ? ("ok" as const)
                    : ("default" as const),
              },
              {
                label: "Footfall",
                value:
                  headline?.checkInsCount !== null && headline?.checkInsCount !== undefined
                    ? String(headline.checkInsCount)
                    : "Off",
                subLabel:
                  headline?.avgSessionMinutes !== null &&
                  headline?.avgSessionMinutes !== undefined
                    ? `Avg session ${formatDurationMinutes(headline.avgSessionMinutes)}`
                    : "Attendance off",
              },
            ]}
          />

          {activeTab === "overview" && (
            <div className="space-y-6">
              {renderSpaceHourlySection()}
              {renderSpaceCapacityBreakdown()}
              {renderRetentionSection()}
              {renderFunnelAndRevenueSection()}
            </div>
          )}

          {activeTab === "space" && (
            <div className="space-y-6">
              {renderSpaceHourlySection()}
              {renderSpaceCapacityBreakdown()}
            </div>
          )}

          {activeTab === "retention" && renderRetentionSection()}

          {activeTab === "funnel" && renderFunnelAndRevenueSection()}
        </>
      )}
    </div>
  );
}
