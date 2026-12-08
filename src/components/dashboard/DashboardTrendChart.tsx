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
    <section aria-labelledby="dashboard-trend-heading" className="py-5 border-b border-[#E2E8F0]">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h2
            id="dashboard-trend-heading"
            className="text-sm font-bold text-[#0D2137] tracking-tight"
          >
            {barCount}-Day Trend
          </h2>
          <p className="text-xs text-[#64748B] tabular-nums mt-0.5">
            {isCollection ? (
              <>
                Total{" "}
                <strong className="font-mono text-[#0D2137]">
                  {formatPaise(totalVal)}
                </strong>
              </>
            ) : (
              <>
                Avg{" "}
                <strong className="font-mono text-[#0D2137]">
                  {Math.round(avgVal)}
                </strong>{" "}
                check-ins/day
              </>
            )}
            {activePoint ? (
              <span className="ml-2 text-[#00796B] font-mono">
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
              className="inline-flex items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => onChangeMetric("attendance")}
                className={`min-h-[32px] px-2.5 rounded-md font-semibold transition-colors cursor-pointer ${
                  !isCollection
                    ? "bg-white text-[#0D2137] shadow-2xs"
                    : "text-[#64748B] hover:text-[#0D2137]"
                }`}
              >
                Attendance
              </button>
              <button
                type="button"
                onClick={() => onChangeMetric("collection")}
                className={`min-h-[32px] px-2.5 rounded-md font-semibold transition-colors cursor-pointer ${
                  isCollection
                    ? "bg-white text-[#0D2137] shadow-2xs"
                    : "text-[#64748B] hover:text-[#0D2137]"
                }`}
              >
                Collection
              </button>
            </div>
          )}

          <Link
            href="/reports"
            className="min-h-[44px] inline-flex items-center gap-1 text-xs font-semibold text-[#00877A] hover:underline px-1"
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
        <div className="h-24 flex items-end gap-1 sm:gap-1.5 border-b border-[#E2E8F0] pb-1">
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
                className="flex-1 h-full flex items-end justify-center group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A896] rounded-t cursor-pointer"
              >
                <span
                  className={`w-full rounded-t transition-[height,background-color] duration-200 motion-reduce:transition-none ${
                    val === 0
                      ? "bg-[#E2E8F0]"
                      : isSelected
                        ? "bg-[#00877A]"
                        : "bg-[#00A896]/75 group-hover:bg-[#00A896]"
                  }`}
                  style={{ height: `${heightPct}%` }}
                />
              </button>
            );
          })}
        </div>
        <div className="flex justify-between text-[11px] font-mono tabular-nums text-[#64748B] pt-1.5">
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
