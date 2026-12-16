"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { DashboardTrendPayload } from "@/lib/domain/dashboard-engine";
import { formatPaise } from "@/lib/money";

interface DashboardTrendChartProps {
  trend: DashboardTrendPayload;
  onChangeMetric: (metric: "attendance" | "collection") => void;
}

export function DashboardTrendChart({
  trend,
  onChangeMetric,
}: DashboardTrendChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const showCollectionToggle = trend.allowedMetrics.includes("collection");
  const isCollection =
    trend.metric === "collection" && showCollectionToggle;

  const { maxVal, totalVal, avgVal } = useMemo(() => {
    let max = 0;
    let sum = 0;
    for (const p of trend.points) {
      const v = isCollection ? (p.collectionPaise ?? 0) : p.attendanceCount;
      if (v > max) max = v;
      sum += v;
    }
    const avg = trend.points.length > 0 ? sum / trend.points.length : 0;
    return { maxVal: max || 1, totalVal: sum, avgVal: avg };
  }, [trend.points, isCollection]);

  const activeIdx =
    hoveredIdx !== null && trend.points[hoveredIdx]
      ? hoveredIdx
      : Math.max(0, trend.points.length - 1);
  const activePoint = trend.points[activeIdx];
  const activeValueText = activePoint
    ? isCollection
      ? formatPaise(activePoint.collectionPaise ?? 0)
      : `${activePoint.attendanceCount} check-ins`
    : "";

  const barCount = trend.points.length;

  return (
    <section aria-labelledby="dashboard-trend-heading" className="py-5 border-b border-line">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h2
            id="dashboard-trend-heading"
            className="text-sm font-semibold text-fg tracking-tight"
          >
            {barCount}-Day Trend
          </h2>
          <p className="text-caption text-fg-3 tabular-nums mt-0.5">
            {isCollection ? (
              <>
                Total{" "}
                <strong className="tabular-nums text-fg">
                  {formatPaise(totalVal)}
                </strong>
              </>
            ) : (
              <>
                Avg{" "}
                <strong className="tabular-nums text-fg">
                  {Math.round(avgVal)}
                </strong>{" "}
                check-ins/day
              </>
            )}
            {activePoint ? (
              <span className="ml-2 text-accent tabular-nums">
                | {activePoint.label}: {activeValueText}
              </span>
            ) : null}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {showCollectionToggle && (
            <div
              role="group"
              aria-label="Trend metric"
              className="inline-flex items-center rounded-control border border-line bg-sunken p-0.5 text-caption"
            >
              <button
                type="button"
                onClick={() => onChangeMetric("attendance")}
                className={`min-h-9 lg:min-h-8 px-2.5 rounded-tag font-semibold transition-colors cursor-pointer ${
                  !isCollection
                    ? "bg-surface text-fg"
                    : "text-fg-3 hover:text-fg"
                }`}
              >
                Attendance
              </button>
              <button
                type="button"
                onClick={() => onChangeMetric("collection")}
                className={`min-h-9 lg:min-h-8 px-2.5 rounded-tag font-semibold transition-colors cursor-pointer ${
                  isCollection
                    ? "bg-surface text-fg"
                    : "text-fg-3 hover:text-fg"
                }`}
              >
                Collection
              </button>
            </div>
          )}

          <Link
            href="/reports"
            className="min-h-11 inline-flex items-center gap-1 text-caption font-semibold text-accent hover:underline px-1"
          >
            <span>Reports</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Hairline chart plot */}
      <div
        role="img"
        aria-label={`${barCount}-day ${isCollection ? "collection" : "attendance"} trend`}
        className="pt-2"
      >
        <div className="h-24 flex items-end gap-1 sm:gap-1.5 border-b border-line pb-1">
          {trend.points.map((pt, idx) => {
            const val = isCollection ? (pt.collectionPaise ?? 0) : pt.attendanceCount;
            const heightPct = val > 0 ? Math.max(10, Math.round((val / maxVal) * 100)) : 4;
            const isSelected = idx === activeIdx;
            return (
              <button
                key={pt.date}
                type="button"
                onMouseEnter={() => setHoveredIdx(idx)}
                onFocus={() => setHoveredIdx(idx)}
                onClick={() => setHoveredIdx(idx)}
                aria-label={`${pt.label}: ${
                  isCollection ? formatPaise(pt.collectionPaise ?? 0) : `${pt.attendanceCount} check-ins`
                }`}
                className="flex-1 h-full flex items-end justify-center group focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-t cursor-pointer"
              >
                <span
                  className={`w-full rounded-t transition-[height,background-color] duration-200 motion-reduce:transition-none ${
                    val === 0
                      ? "bg-line"
                      : isSelected
                        ? "bg-accent"
                        : "bg-brand/70 group-hover:bg-accent"
                  }`}
                  style={{ height: `${heightPct}%` }}
                />
              </button>
            );
          })}
        </div>
        <div className="flex justify-between text-overline tabular-nums text-fg-3 pt-1.5">
          <span>{trend.points[0]?.label}</span>
          {trend.points.length > 2 && (
            <span>{trend.points[Math.floor(trend.points.length / 2)]?.label}</span>
          )}
          <span>{trend.points[trend.points.length - 1]?.label}</span>
        </div>
      </div>
    </section>
  );
}
