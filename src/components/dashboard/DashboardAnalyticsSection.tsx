"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DonutPieChart, PIE_PALETTE } from "@/components/ui/DonutPieChart";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { formatPaise, formatWholeRupees } from "@/lib/money";
import type {
  DashboardAnalyticsPayload,
  DashboardModuleStats,
  DashboardTrendPayload,
  DashboardTrendPoint,
  LiveNowPayload,
} from "@/lib/domain/dashboard-engine";
import type { DashboardRange } from "@/types";

export interface DashboardAnalyticsSectionProps {
  range: DashboardRange;
  trend?: DashboardTrendPayload;
  trendPoints30?: DashboardTrendPoint[];
  live: LiveNowPayload;
  analytics?: DashboardAnalyticsPayload;
  stats: DashboardModuleStats;
  canViewFinancials: boolean;
  canViewReports: boolean;
  attendanceEnabled: boolean;
}

function formatAxisMoney(paise: number): string {
  const r = Math.round(paise / 100);
  if (r >= 100_000) return `₹${(r / 100_000).toFixed(1)}L`;
  if (r >= 1000) return `₹${(r / 1000).toFixed(r % 1000 === 0 ? 0 : 1)}k`;
  return `₹${r}`;
}

function formatCompactMoney(paise: number): string {
  if (Math.abs(Math.round(paise)) % 100 === 0) return formatWholeRupees(paise);
  return formatPaise(paise);
}

const HEATMAP_TONES = [
  "bg-sunken/75",
  "bg-accent/20",
  "bg-accent/45",
  "bg-accent/70",
  "bg-accent",
] as const;

function getHeatmapToneClass(count: number, maxCount: number): string {
  if (count <= 0 || maxCount <= 0) return HEATMAP_TONES[0];
  const ratio = count / maxCount;
  if (ratio >= 0.78) return HEATMAP_TONES[4];
  if (ratio >= 0.52) return HEATMAP_TONES[3];
  if (ratio >= 0.25) return HEATMAP_TONES[2];
  return HEATMAP_TONES[1];
}

export function DashboardAnalyticsSection({
  range,
  trend,
  trendPoints30,
  live,
  analytics,
  stats,
  canViewFinancials,
  canViewReports,
  attendanceEnabled,
}: DashboardAnalyticsSectionProps) {
  const defaultMetric: "collection" | "attendance" = canViewFinancials
    ? "collection"
    : "attendance";
  const [trendMetric, setTrendMetric] = useState<"collection" | "attendance">(
    defaultMetric
  );
  const [activeTrendIdx, setActiveTrendIdx] = useState<number | null>(null);
  const [selectedHeatCell, setSelectedHeatCell] = useState<{
    dayIdx: number;
    slotIdx: number;
  } | null>(null);

  const effectiveMetric: "collection" | "attendance" =
    trendMetric === "collection" && !canViewFinancials
      ? "attendance"
      : trendMetric === "attendance" && !attendanceEnabled && canViewFinancials
      ? "collection"
      : trendMetric;

  // Slice precomputed 30D trend points cleanly without any extra network fetch
  const chartPoints = useMemo(() => {
    const source = trendPoints30 && trendPoints30.length > 0 ? trendPoints30 : trend?.points ?? [];
    if (range === "30d") return source.slice(-30);
    return source.slice(-7);
  }, [trendPoints30, trend, range]);

  const { maxVal, totalVal, avgVal, totalExpenseVal } = useMemo(() => {
    let max = 0;
    let sum = 0;
    let expSum = 0;
    for (const pt of chartPoints) {
      const val =
        effectiveMetric === "collection"
          ? pt.collectionPaise ?? 0
          : pt.attendanceCount;
      if (val > max) max = val;
      sum += val;
      expSum += pt.expensePaise ?? 0;
    }
    return {
      maxVal: max,
      totalVal: sum,
      avgVal: chartPoints.length > 0 ? Math.round(sum / chartPoints.length) : 0,
      totalExpenseVal: expSum,
    };
  }, [chartPoints, effectiveMetric]);

  const resolvedTrendIdx =
    activeTrendIdx !== null && chartPoints[activeTrendIdx]
      ? activeTrendIdx
      : Math.max(0, chartPoints.length - 1);
  const activePoint = chartPoints[resolvedTrendIdx] ?? null;

  // SVG Area + Bar Coordinates
  const svgW = 560;
  const svgH = 152;
  const padTop = 10;
  const padBottom = 8;
  const plotH = svgH - padTop - padBottom;
  const safeMax = Math.max(1, maxVal);

  const lineAndArea = useMemo(() => {
    if (chartPoints.length === 0) {
      return { linePath: "", areaPath: "", coords: [] as Array<{ x: number; y: number; raw: number }> };
    }
    const stepX = chartPoints.length > 1 ? svgW / (chartPoints.length - 1) : svgW;
    const coords = chartPoints.map((pt, i) => {
      const raw =
        effectiveMetric === "collection"
          ? pt.collectionPaise ?? 0
          : pt.attendanceCount;
      const x = chartPoints.length > 1 ? i * stepX : svgW / 2;
      const y = padTop + plotH - (raw / safeMax) * plotH;
      return { x, y, raw };
    });
    const linePath = coords
      .map((c, idx) => `${idx === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(" ");
    const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(
      padTop + plotH
    ).toFixed(1)} L${coords[0].x.toFixed(1)},${(padTop + plotH).toFixed(1)} Z`;
    return { linePath, areaPath, coords };
  }, [chartPoints, effectiveMetric, safeMax, plotH]);

  const heatmapRangeKey: "7d" | "30d" = range === "30d" ? "30d" : "7d";
  const heatmapData = analytics?.attendanceHeatmap?.byRange[heatmapRangeKey];

  const paymentMix = canViewFinancials
    ? analytics?.paymentMixByRange?.[range]
    : undefined;

  const seatMix = analytics?.seatTypeBreakdown;
  const duesSummary = canViewFinancials ? analytics?.duesAgeingSummary : undefined;

  return (
    <section
      aria-labelledby="dashboard-analytics-heading"
      data-testid="dashboard-analytics-section"
      className="space-y-4 pt-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="dashboard-analytics-heading"
            className="font-display text-section font-bold text-fg tracking-tight"
          >
            Library Analytics
          </h2>
          <p className="text-caption text-fg-3 mt-0.5">
            Trends, peak study hours heatmap, shift capacity, and payment mix.
          </p>
        </div>

        {canViewReports && (
          <Link
            href="/analytics"
            className="min-h-11 lg:min-h-9 inline-flex items-center gap-1 text-caption font-semibold text-accent hover:underline px-1"
          >
            <span>Open analytics</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Panel 1: Trend Chart (Collection / Attendance Area + Column Chart) */}
        <div className="bg-surface rounded-card border border-line p-4 sm:p-5 flex flex-col justify-between space-y-4 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="font-display text-figure-lg font-extrabold tabular-nums tracking-tight text-fg">
                  {effectiveMetric === "collection"
                    ? formatCompactMoney(totalVal)
                    : `${avgVal}/day`}
                </span>
                <span className="text-caption text-fg-3">
                  {effectiveMetric === "collection"
                    ? `${chartPoints.length}-day collection`
                    : `${chartPoints.length}-day avg check-ins`}
                </span>
              </div>
              {activePoint && (
                <p className="text-caption text-fg-2 tabular-nums mt-0.5">
                  <span className="text-fg-3">{activePoint.label}:</span>{" "}
                  <span className="font-semibold text-accent">
                    {effectiveMetric === "collection"
                      ? formatCompactMoney(activePoint.collectionPaise ?? 0)
                      : `${activePoint.attendanceCount} check-ins`}
                  </span>
                  {effectiveMetric === "collection" &&
                    (activePoint.expensePaise ?? 0) > 0 && (
                      <span className="text-fg-3 ml-2">
                        Expense: {formatCompactMoney(activePoint.expensePaise ?? 0)}
                      </span>
                    )}
                </p>
              )}
            </div>

            {canViewFinancials && attendanceEnabled && (
              <SegmentedControl
                ariaLabel="Analytics trend metric"
                value={effectiveMetric}
                onChange={setTrendMetric}
                options={[
                  { value: "collection", label: "Collection" },
                  { value: "attendance", label: "Attendance" },
                ]}
              />
            )}
          </div>

          {chartPoints.length === 0 ? (
            <div className="h-40 rounded-tile bg-sunken/45 flex items-center justify-center text-caption text-fg-3">
              Trend chart unlocks once seats and members are added.
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <div className="hidden sm:flex flex-col justify-between h-36 text-overline text-fg-3 tabular-nums text-right shrink-0 w-10">
                  <span>
                    {effectiveMetric === "collection"
                      ? formatAxisMoney(maxVal)
                      : maxVal}
                  </span>
                  <span>
                    {effectiveMetric === "collection"
                      ? formatAxisMoney(Math.round(maxVal / 2))
                      : Math.round(maxVal / 2)}
                  </span>
                  <span>{effectiveMetric === "collection" ? "₹0" : "0"}</span>
                </div>

                <div className="relative flex-1 h-36 min-w-0">
                  <svg
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    preserveAspectRatio="none"
                    aria-label={`${chartPoints.length}-day ${effectiveMetric} chart`}
                    className="w-full h-full overflow-visible"
                  >
                    <defs>
                      <linearGradient id="dashTrendGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.01" />
                      </linearGradient>
                    </defs>

                    <line
                      x1="0"
                      y1={padTop}
                      x2={svgW}
                      y2={padTop}
                      stroke="var(--line)"
                      strokeDasharray="4 4"
                      strokeWidth="1"
                    />
                    <line
                      x1="0"
                      y1={padTop + plotH / 2}
                      x2={svgW}
                      y2={padTop + plotH / 2}
                      stroke="var(--line)"
                      strokeDasharray="4 4"
                      strokeWidth="1"
                    />
                    <line
                      x1="0"
                      y1={padTop + plotH}
                      x2={svgW}
                      y2={padTop + plotH}
                      stroke="var(--line)"
                      strokeWidth="1"
                    />

                    {maxVal > 0 && (
                      <>
                        <path d={lineAndArea.areaPath} fill="url(#dashTrendGrad)" />
                        <path
                          d={lineAndArea.linePath}
                          fill="none"
                          stroke="var(--accent)"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        {lineAndArea.coords.map((c, idx) => {
                          const isSelected = idx === resolvedTrendIdx;
                          if (c.raw <= 0 && !isSelected) return null;
                          return (
                            <circle
                              key={idx}
                              cx={c.x}
                              cy={c.y}
                              r={isSelected ? 4 : 2.5}
                              fill={isSelected ? "var(--surface)" : "var(--accent)"}
                              stroke="var(--accent)"
                              strokeWidth={isSelected ? 2.2 : 0}
                            />
                          );
                        })}
                      </>
                    )}
                  </svg>

                  {/* Interactive column scrubbers aligned cleanly on top */}
                  <div className="absolute inset-0 flex items-stretch gap-0.5">
                    {chartPoints.map((pt, idx) => {
                      const val =
                        effectiveMetric === "collection"
                          ? pt.collectionPaise ?? 0
                          : pt.attendanceCount;
                      const isSelected = idx === resolvedTrendIdx;
                      return (
                        <Button
                          key={pt.date}
                          type="button"
                          variant="ghost"
                          size="sm"
                          onMouseEnter={() => setActiveTrendIdx(idx)}
                          onFocus={() => setActiveTrendIdx(idx)}
                          onClick={() => setActiveTrendIdx(idx)}
                          aria-label={`${pt.label}: ${
                            effectiveMetric === "collection"
                              ? formatCompactMoney(val)
                              : `${val} check-ins`
                          }`}
                          className="flex-1 !h-full !min-h-0 !min-w-0 !px-0 !py-0 !border-0 !bg-transparent !items-end !justify-center relative"
                        >
                          {isSelected && (
                            <span
                              aria-hidden="true"
                              className="w-px h-full bg-accent/45 block"
                            />
                          )}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-overline tabular-nums text-fg-3 sm:pl-12">
                <span>{chartPoints[0]?.label}</span>
                {chartPoints.length > 2 && (
                  <span>{chartPoints[Math.floor(chartPoints.length / 2)]?.label}</span>
                )}
                <span>{chartPoints[chartPoints.length - 1]?.label}</span>
              </div>

              {effectiveMetric === "collection" && totalExpenseVal > 0 && (
                <div className="pt-1 flex items-center justify-between text-caption text-fg-3 tabular-nums sm:pl-12">
                  <span>Period expenses: {formatCompactMoney(totalExpenseVal)}</span>
                  <span className="font-medium text-fg-2">
                    Net: {formatCompactMoney(totalVal - totalExpenseVal)}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Panel 2: Peak Hours Attendance Heatmap (Day x Time Matrix) */}
        {attendanceEnabled && heatmapData ? (
          <div className="bg-surface rounded-card border border-line p-4 sm:p-5 flex flex-col justify-between space-y-3.5 min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-row font-bold text-fg">Peak Study Hours Heatmap</h3>
                <p className="text-caption text-fg-3 tabular-nums mt-0.5">
                  {heatmapData.totalCheckIns > 0
                    ? `${heatmapData.totalCheckIns} check-ins (${heatmapRangeKey.toUpperCase()})`
                    : `Check-in intensity by day and hour (${heatmapRangeKey.toUpperCase()})`}
                </p>
              </div>

              {heatmapData.peakCount > 0 && heatmapData.peakDayLabel && heatmapData.peakSlotTitle && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-pill bg-accent-soft text-overline font-semibold text-accent tabular-nums">
                  Peak: {heatmapData.peakDayLabel} {heatmapData.peakSlotTitle}
                </span>
              )}
            </div>

            {/* 7x9 Day x 2h Heatmap Matrix */}
            <div className="space-y-1.5" role="grid" aria-label="Check-in heatmap by day and hour">
              <div className="grid grid-cols-[2rem_repeat(9,minmax(0,1fr))] gap-1 text-overline text-fg-3 text-center tabular-nums">
                <span />
                {heatmapData.slotLabels.map((sl) => (
                  <span key={sl} className="truncate">
                    {sl}
                  </span>
                ))}
              </div>

              <div className="space-y-1">
                {heatmapData.dayLabels.map((dayLabel, dayIdx) => (
                  <div
                    key={dayLabel}
                    role="row"
                    className="grid grid-cols-[2rem_repeat(9,minmax(0,1fr))] gap-1 items-center"
                  >
                    <span className="text-overline font-medium text-fg-3">{dayLabel}</span>
                    {heatmapData.matrix[dayIdx].map((cnt, slotIdx) => {
                      const isSelected =
                        selectedHeatCell?.dayIdx === dayIdx &&
                        selectedHeatCell?.slotIdx === slotIdx;
                      return (
                        <Button
                          key={`${dayLabel}-${slotIdx}`}
                          type="button"
                          variant="ghost"
                          size="sm"
                          onMouseEnter={() => setSelectedHeatCell({ dayIdx, slotIdx })}
                          onClick={() => setSelectedHeatCell({ dayIdx, slotIdx })}
                          aria-label={`${dayLabel} ${heatmapData.slotTitles[slotIdx]}: ${cnt} check-ins`}
                          className={`!h-5 sm:!h-5.5 !min-h-0 !min-w-0 !w-full !p-0 !border-0 !bg-transparent !rounded-seat-sm ${
                            isSelected
                              ? "ring-2 ring-accent ring-offset-1 ring-offset-surface"
                              : ""
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`block w-full h-full rounded-seat-sm transition-opacity duration-100 ${
                              cnt === 0
                                ? "bg-sunken/70 border border-line/50"
                                : getHeatmapToneClass(cnt, heatmapData.maxCount)
                            } hover:opacity-85`}
                          />
                          <span className="sr-only">{cnt}</span>
                        </Button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-overline text-fg-3 tabular-nums">
              <span>
                {selectedHeatCell
                  ? `${heatmapData.dayLabels[selectedHeatCell.dayIdx]} ${
                      heatmapData.slotTitles[selectedHeatCell.slotIdx]
                    }: ${heatmapData.matrix[selectedHeatCell.dayIdx][selectedHeatCell.slotIdx]} check-ins`
                  : heatmapData.totalCheckIns === 0
                  ? "No check-ins recorded in this window yet"
                  : "Tap or hover any cell for exact count"}
              </span>

              <div className="flex items-center gap-1" aria-hidden="true">
                <span>Less</span>
                {HEATMAP_TONES.map((cls, i) => (
                  <span key={i} className={`w-2.5 h-2.5 rounded-seat-sm ${cls}`} />
                ))}
                <span>More</span>
              </div>
            </div>
          </div>
        ) : (
          /* Fallback when Attendance module is disabled: Seat Type & Renewal Efficiency Card */
          <SeatMixCard live={live} seatMix={seatMix} stats={stats} />
        )}

        {/* Panel 3: Shift Occupancy & Desk Breakdown */}
        {attendanceEnabled && <SeatMixCard live={live} seatMix={seatMix} stats={stats} />}

        {/* Panel 4: Financial Mix, Month Comparison & Dues Ageing (strict RBAC: financial roles only) */}
        {canViewFinancials && stats.payments && paymentMix && (
          <div className="bg-surface rounded-card border border-line p-4 sm:p-5 flex flex-col justify-between space-y-4 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-row font-bold text-fg">Payments &amp; Dues</h3>
                <p className="text-caption text-fg-3 tabular-nums mt-0.5">
                  How members paid ({range === "30d" ? "Last 30 days" : range === "7d" ? "Last 7 days" : "Today"}) and monthly comparison.
                </p>
              </div>
              <Link
                href="/payments"
                className="text-caption font-semibold text-accent hover:underline shrink-0"
              >
                Payments
              </Link>
            </div>

            {/* Payment Mode Stacked Proportion Bar */}
            <div className="space-y-2">
              {(() => {
                const total = Math.max(1, paymentMix.totalPaise);
                const modes = [
                  { key: "UPI", paise: paymentMix.upiPaise, colorClass: "bg-accent" },
                  { key: "Cash", paise: paymentMix.cashPaise, colorClass: "bg-lamp" },
                  { key: "Card", paise: paymentMix.cardPaise, colorClass: "bg-navy" },
                  { key: "Bank", paise: paymentMix.bankPaise, colorClass: "bg-line-strong" },
                ];
                return (
                  <>
                    <div className="h-2.5 w-full rounded-pill bg-sunken overflow-hidden flex gap-0.5">
                      {paymentMix.totalPaise > 0 &&
                        modes.map((m) =>
                          m.paise > 0 ? (
                            <div
                              key={m.key}
                              className={`h-full ${m.colorClass}`}
                              style={{ width: `${Math.max(3, Math.round((m.paise / total) * 100))}%` }}
                            />
                          ) : null
                        )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-caption tabular-nums">
                      {modes.map((m) => (
                        <div key={m.key} className="flex items-center gap-1.5 min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${m.colorClass}`} />
                          <span className="text-fg-3 shrink-0">{m.key}</span>
                          <span className="font-semibold text-fg truncate">
                            {formatCompactMoney(m.paise)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                );
              })()}
            </div>

            {/* Month-over-Month Revenue Bar Graph */}
            {(() => {
              const prev = stats.payments.prevMonthPaise;
              const curr = stats.payments.currentMonthPaise;
              const maxMonth = Math.max(1, prev, curr);
              const prevHeightPct = prev > 0 ? Math.max(6, Math.round((prev / maxMonth) * 100)) : 0;
              const currHeightPct = curr > 0 ? Math.max(6, Math.round((curr / maxMonth) * 100)) : 0;
              const deltaPct =
                prev > 0 ? Math.round(((curr - prev) / prev) * 100) : null;

              const svgW = 240;
              const svgH = 92;
              const padTop = 8;
              const padBottom = 2;
              const plotH = svgH - padTop - padBottom;
              const barW = 44;
              const prevX = 60 - barW / 2;
              const currX = 180 - barW / 2;
              const prevBarH = prev > 0 ? Math.max(4, (prevHeightPct / 100) * plotH) : 2;
              const currBarH = curr > 0 ? Math.max(4, (currHeightPct / 100) * plotH) : 2;

              return (
                <div className="space-y-2 pt-2.5 border-t border-line text-caption tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-overline font-semibold uppercase tracking-wider text-fg-3">
                      This Month vs Last Month
                    </span>
                    {deltaPct !== null && (
                      <span
                        className={`font-semibold ${
                          deltaPct > 0
                            ? "text-ok"
                            : deltaPct < 0
                            ? "text-bad"
                            : "text-fg-3"
                        }`}
                      >
                        {deltaPct > 0 ? `+${deltaPct}%` : `${deltaPct}%`} vs{" "}
                        {stats.payments.prevMonthLabel}
                      </span>
                    )}
                  </div>

                  <div className="flex items-start gap-2">
                    <div className="flex flex-col justify-between h-24 pt-1.5 text-overline text-fg-3 text-right shrink-0 w-11 leading-none">
                      <span>{formatAxisMoney(maxMonth)}</span>
                      <span>{formatAxisMoney(Math.round(maxMonth / 2))}</span>
                      <span>₹0</span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <svg
                        viewBox={`0 0 ${svgW} ${svgH}`}
                        preserveAspectRatio="none"
                        role="img"
                        aria-label={`${stats.payments.prevMonthLabel} vs ${stats.payments.currentMonthLabel} collection graph`}
                        className="w-full h-24 overflow-visible"
                      >
                        <line
                          x1="0"
                          y1={padTop}
                          x2={svgW}
                          y2={padTop}
                          stroke="var(--line)"
                          strokeDasharray="4 4"
                          strokeWidth="1"
                        />
                        <line
                          x1="0"
                          y1={padTop + plotH / 2}
                          x2={svgW}
                          y2={padTop + plotH / 2}
                          stroke="var(--line)"
                          strokeDasharray="4 4"
                          strokeWidth="1"
                        />
                        <line
                          x1="0"
                          y1={padTop + plotH}
                          x2={svgW}
                          y2={padTop + plotH}
                          stroke="var(--line-strong)"
                          strokeWidth="1"
                        />

                        <rect
                          x={prevX}
                          y={padTop + plotH - prevBarH}
                          width={barW}
                          height={prevBarH}
                          rx="4"
                          fill={prev > 0 ? "var(--line-strong)" : "var(--sunken)"}
                        />
                        <rect
                          x={currX}
                          y={padTop + plotH - currBarH}
                          width={barW}
                          height={currBarH}
                          rx="4"
                          fill={curr > 0 ? "var(--accent)" : "var(--sunken)"}
                        />
                      </svg>

                      <div className="grid grid-cols-2 gap-2 pt-1 text-center">
                        <div className="min-w-0">
                          <p className="text-overline text-fg-3 truncate">
                            {stats.payments.prevMonthLabel}
                          </p>
                          <p className="text-caption font-semibold text-fg-2 truncate">
                            {formatCompactMoney(prev)}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-overline text-fg-3 truncate">
                            {stats.payments.currentMonthLabel}
                          </p>
                          <p className="text-caption font-semibold text-fg truncate">
                            {formatCompactMoney(curr)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Dues Ageing Micro-Summary */}
            {duesSummary && duesSummary.totalPaise > 0 && (
              <div className="pt-2 border-t border-line space-y-1.5">
                <div className="flex items-center justify-between text-caption tabular-nums">
                  <span className="font-semibold text-bad">
                    Pending Dues ({formatCompactMoney(duesSummary.totalPaise)})
                  </span>
                  <Link href="/students?tab=dues" className="text-accent font-semibold hover:underline">
                    Collect
                  </Link>
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-center tabular-nums">
                  {duesSummary.buckets.map((b) => (
                    <div
                      key={b.label}
                      className="rounded-tag bg-sunken/70 px-2 py-1.5"
                    >
                      <p className="text-overline text-fg-3">{b.label}</p>
                      <p className="text-caption font-semibold text-fg">
                        {formatCompactMoney(b.totalPaise)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function SeatMixCard({
  live,
  seatMix,
  stats,
}: {
  live: LiveNowPayload;
  seatMix?: DashboardAnalyticsPayload["seatTypeBreakdown"];
  stats: DashboardModuleStats;
}) {
  const reservedTotal = seatMix?.reservedTotal ?? 0;
  const reservedOccupied = seatMix?.reservedOccupied ?? 0;
  const rotationalTotal = seatMix?.rotationalTotal ?? 0;
  const rotationalOccupied = seatMix?.rotationalOccupied ?? 0;

  return (
    <div className="bg-surface rounded-card border border-line p-4 sm:p-5 flex flex-col justify-between space-y-4 min-w-0">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-row font-bold text-fg">Shift Occupancy &amp; Desk Mix</h3>
          <p className="text-caption text-fg-3 tabular-nums mt-0.5">
            {stats.seats.occupiedCount} of {stats.seats.totalCount} total desks assigned ({stats.seats.occupancyPercent}%)
          </p>
        </div>
        <Link href="/seats" className="text-caption font-semibold text-accent hover:underline">
          Seat map
        </Link>
      </div>

      {live.shifts.length === 0 ? (
        <div className="py-4 text-caption text-fg-3">
          Configure shifts in Settings to track shift-level seat utilization.
        </div>
      ) : (() => {
        const visibleShifts = live.shifts.slice(0, 5);
        const totalShiftOcc = visibleShifts.reduce(
          (acc, sh) => acc + sh.occupiedSeats,
          0
        );
        const shiftTotalSeats = visibleShifts[0]?.totalSeats ?? 0;
        return (
          <DonutPieChart
            title="Shift Occupancy"
            centerValue={String(totalShiftOcc)}
            centerLabel="Bookings"
            emptyRemainderValue={
              totalShiftOcc === 0 ? Math.max(1, shiftTotalSeats) : 0
            }
            slices={visibleShifts.map((sh, idx) => {
              const palette = PIE_PALETTE[idx % PIE_PALETTE.length];
              return {
                id: sh.shiftId,
                label: sh.shiftName,
                value: sh.occupiedSeats,
                displayRight: `${sh.occupiedSeats}/${sh.totalSeats} (${sh.freeSeats} free)`,
                strokeVar: palette.strokeVar,
                dotClass: palette.dotClass,
              };
            })}
          />
        );
      })()}

      {(reservedTotal > 0 || rotationalTotal > 0) && (
        <div className="pt-2.5 border-t border-line grid grid-cols-2 gap-3 text-caption tabular-nums">
          <div className="rounded-tag bg-sunken/70 px-3 py-2 flex items-center justify-between">
            <span className="text-fg-2 font-medium">Reserved</span>
            <span className="font-semibold text-fg">
              {reservedOccupied}/{reservedTotal}
            </span>
          </div>
          <div className="rounded-tag bg-sunken/70 px-3 py-2 flex items-center justify-between">
            <span className="text-fg-2 font-medium">Rotational</span>
            <span className="font-semibold text-fg">
              {rotationalOccupied}/{rotationalTotal}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
