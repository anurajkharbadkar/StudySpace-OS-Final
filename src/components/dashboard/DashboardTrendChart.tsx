"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Section } from "@/components/ui/Section";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Button } from "@/components/ui/Button";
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
  const [isScrubbing, setIsScrubbing] = useState(false);
  const plotRef = useRef<HTMLDivElement | null>(null);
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

  const selectIndexAtClientX = useCallback(
    (clientX: number) => {
      const el = plotRef.current;
      if (!el || barCount <= 0) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(0.9999, (clientX - rect.left) / rect.width));
      const idx = Math.min(barCount - 1, Math.max(0, Math.floor(ratio * barCount)));
      setHoveredIdx(idx);
    },
    [barCount]
  );

  return (
    <section aria-labelledby="dashboard-trend-heading" className="space-y-3.5 sm:space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="dashboard-trend-heading"
          className="font-display text-section font-bold text-fg tracking-tight"
        >
          {barCount}-day trend
        </h2>

        {showCollectionToggle && (
          <Link
            href="/analytics"
            className="min-h-11 lg:min-h-9 inline-flex items-center gap-1 text-caption font-semibold text-accent hover:underline px-1"
          >
            <span>Analytics</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </Link>
        )}
      </div>

      <Section variant="bleed" className="sm:shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-figure-lg font-extrabold tabular-nums tracking-tight text-fg">
                {isCollection ? formatPaise(totalVal) : Math.round(avgVal)}
              </span>
              <span className="text-caption text-fg-3">
                {isCollection ? "total collected" : "avg check-ins / day"}
              </span>
            </div>
            {activePoint && (
              <p className="text-caption text-fg-2 tabular-nums mt-0.5">
                <span className="text-fg-3">{activePoint.label}:</span>{" "}
                <span className="font-semibold text-accent">{activeValueText}</span>
              </p>
            )}
          </div>

          {showCollectionToggle && (
            <SegmentedControl
              ariaLabel="Trend metric"
              value={isCollection ? "collection" : "attendance"}
              onChange={onChangeMetric}
              options={[
                { value: "attendance", label: "Attendance" },
                { value: "collection", label: "Collection" },
              ]}
            />
          )}
        </div>

        {/* Hairline chart plot */}
        <div
          role="img"
          aria-label={`${barCount}-day ${isCollection ? "collection" : "attendance"} trend`}
          className="relative pt-2"
        >
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-1/3 border-t border-dashed border-line pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-2/3 border-t border-dashed border-line pointer-events-none"
          />
          <div
            ref={plotRef}
            onPointerDown={(e) => {
              setIsScrubbing(true);
              selectIndexAtClientX(e.clientX);
            }}
            onPointerMove={(e) => {
              if (isScrubbing || e.pointerType === "touch") {
                selectIndexAtClientX(e.clientX);
              }
            }}
            onPointerUp={() => setIsScrubbing(false)}
            onPointerCancel={() => setIsScrubbing(false)}
            onTouchStart={(e) => {
              if (e.touches[0]) selectIndexAtClientX(e.touches[0].clientX);
            }}
            onTouchMove={(e) => {
              if (e.touches[0]) selectIndexAtClientX(e.touches[0].clientX);
            }}
            className="relative h-36 flex items-end gap-1 sm:gap-2 border-b border-line pb-1.5 select-none touch-pan-y"
          >
            {trend.points.map((pt, idx) => {
              const val = isCollection ? (pt.collectionPaise ?? 0) : pt.attendanceCount;
              const heightPct = val > 0 ? Math.max(12, Math.round((val / maxVal) * 100)) : 5;
              const isSelected = idx === activeIdx;
              return (
                <Button
                  key={pt.date}
                  type="button"
                  variant="ghost"
                  size="sm"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onFocus={() => setHoveredIdx(idx)}
                  onClick={() => setHoveredIdx(idx)}
                  aria-label={`${pt.label}: ${
                    isCollection ? formatPaise(pt.collectionPaise ?? 0) : `${pt.attendanceCount} check-ins`
                  }`}
                  className="flex-1 !h-full !min-h-0 !min-w-0 !px-0 !py-0 !border-0 !bg-transparent !items-end !justify-center !rounded-t-tag group"
                >
                  <span
                    className={`w-full rounded-t-tag transition-[height,background-color] duration-200 motion-reduce:transition-none ${
                      val === 0
                        ? isSelected
                          ? "bg-accent/55"
                          : "bg-sunken"
                        : isSelected
                          ? "bg-accent"
                          : "bg-accent/65 group-hover:bg-accent"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </Button>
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
      </Section>
    </section>
  );
}
