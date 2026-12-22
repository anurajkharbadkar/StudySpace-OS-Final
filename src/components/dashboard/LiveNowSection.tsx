"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight, Clock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { LiveNowPayload } from "@/lib/domain/dashboard-engine";

export interface LiveNowSectionProps {
  live: LiveNowPayload;
  updatedText: string;
  refreshError: boolean;
  onRetryRefresh: () => void;
  onOpenOverstay: () => void;
}

/**
 * Redesigned Live Now card: pairs a single stacked on-time/overstay hall capacity bar
 * with a clean hairline-divided 2-column shift grid and one-tap overstay checkout trigger.
 */
export function LiveNowSection({
  live,
  updatedText,
  refreshError,
  onRetryRefresh,
  onOpenOverstay,
}: LiveNowSectionProps) {
  const safeCap = Math.max(1, live.capacity);
  const inside = Math.max(0, live.inside);
  const overstay = Math.min(inside, Math.max(0, live.overstayCount));
  const onTimeInside = Math.max(0, inside - overstay);

  const onTimePct = Math.min(100, (onTimeInside / safeCap) * 100);
  const overstayPct = Math.min(100 - onTimePct, (overstay / safeCap) * 100);
  const overstayBarPct =
    overstay > 0 ? Math.max(3, Math.round(overstayPct)) : 0;
  const onTimeBarPct =
    onTimeInside > 0
      ? Math.min(100 - overstayBarPct, Math.max(3, Math.round(onTimePct)))
      : 0;

  const freeSeatsHall = Math.max(0, live.capacity - inside);
  const needsOddSpacer = live.shifts.length % 2 === 1;

  return (
    <section
      data-guide="dashboard-live"
      aria-labelledby="live-now-heading"
      aria-live="polite"
      className="space-y-3.5 sm:space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className="w-2 h-2 rounded-full bg-ok-dot shrink-0"
          />
          <h2
            id="live-now-heading"
            className="text-section font-semibold text-fg tracking-tight"
          >
            Live now
          </h2>
          <span className="inline-flex items-center px-2 py-0.5 rounded-pill bg-sunken border border-line text-caption font-medium text-fg-2 tabular-nums">
            {live.occupancyPercent}% full
          </span>
        </div>

        <div className="flex items-center gap-3 text-caption shrink-0">
          <Link
            href="/attendance"
            className="min-h-8 sm:min-h-10 inline-flex items-center gap-1 font-semibold text-accent hover:underline"
          >
            <span>Attendance</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </Link>
          <Link
            href="/seats"
            className="min-h-8 sm:min-h-10 inline-flex items-center gap-0.5 font-semibold text-fg-2 hover:text-fg hover:underline"
          >
            <span>Seat matrix</span>
            <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </Link>
        </div>
      </div>

      <div className="-mx-3.5 sm:mx-0 bg-surface border-y sm:border border-line sm:rounded-card overflow-hidden">
        {/* Top Floor Capacity Meter */}
        <div className="px-4 sm:px-5 py-4 sm:py-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-baseline gap-2 min-w-0">
              <p className="text-price sm:text-page-title font-semibold tabular-nums tracking-tight text-fg">
                {inside}
                <span className="text-caption sm:text-sm font-normal text-fg-3 ml-1.5">
                  / {live.capacity} inside
                </span>
              </p>
              <span className="text-caption text-fg-3 tabular-nums">
                {freeSeatsHall} open
              </span>
            </div>

            {overstay > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onOpenOverstay}
                className="!min-h-7 !px-2.5 !py-0.5 !rounded-pill !bg-warn-bg hover:!bg-warn-bg/80 !border !border-warn/25 !text-warn !text-caption !font-semibold shrink-0"
              >
                <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span className="tabular-nums">{overstay} overstay</span>
              </Button>
            )}
          </div>

          <div
            aria-hidden="true"
            className="h-2 w-full rounded-pill bg-sunken overflow-hidden flex gap-0.5"
          >
            {onTimeBarPct > 0 && (
              <div
                className={`h-full rounded-pill transition-[width] duration-300 motion-reduce:transition-none ${
                  live.occupancyPercent >= 90 ? "bg-warn-dot" : "bg-accent"
                }`}
                style={{ width: `${onTimeBarPct}%` }}
              />
            )}
            {overstayBarPct > 0 && (
              <div
                className="h-full rounded-pill bg-warn-dot transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${overstayBarPct}%` }}
              />
            )}
          </div>
        </div>

        {/* Hairline 2-Column Shift Occupancy Grid */}
        {live.shifts.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-line border-t border-line">
            {live.shifts.map((sh) => {
              const safeTotal = Math.max(1, sh.totalSeats);
              const rawPct = Math.round((sh.occupiedSeats / safeTotal) * 100);
              const fillWidthPct =
                sh.occupiedSeats > 0 ? Math.min(100, Math.max(4, rawPct)) : 0;
              const freeClass =
                sh.freeSeats === 0
                  ? "text-bad"
                  : sh.freeSeats <= 5
                    ? "text-warn"
                    : "text-ok";
              const barClass =
                sh.freeSeats === 0
                  ? "bg-bad-dot"
                  : sh.freeSeats <= 5
                    ? "bg-warn-dot"
                    : "bg-accent";

              return (
                <Link
                  key={sh.shiftId}
                  href="/seats"
                  className="bg-surface hover:bg-sunken/45 transition-colors duration-[120ms] px-4 sm:px-5 py-3.5 space-y-2.5 block group"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 min-w-0">
                      <span className="text-secondary font-semibold text-fg truncate">
                        {sh.shiftName}
                      </span>
                      <ChevronRight
                        className="w-3.5 h-3.5 text-fg-3 opacity-0 group-hover:opacity-100 transition-opacity duration-[120ms] shrink-0"
                        strokeWidth={1.75}
                      />
                    </span>
                    <span
                      className={`text-caption font-semibold tabular-nums shrink-0 ${freeClass}`}
                    >
                      {sh.freeSeats} free
                    </span>
                  </div>

                  <div
                    aria-hidden="true"
                    className="h-1.5 w-full rounded-pill bg-sunken overflow-hidden"
                  >
                    {fillWidthPct > 0 && (
                      <div
                        className={`h-full rounded-pill transition-[width] duration-300 motion-reduce:transition-none ${barClass}`}
                        style={{ width: `${fillWidthPct}%` }}
                      />
                    )}
                  </div>

                  <div className="flex items-center justify-between text-caption text-fg-3 tabular-nums">
                    <span>
                      {sh.occupiedSeats} / {sh.totalSeats} seats
                    </span>
                    <span>{rawPct}%</span>
                  </div>
                </Link>
              );
            })}
            {needsOddSpacer && (
              <div aria-hidden="true" className="hidden sm:block bg-surface" />
            )}
          </div>
        )}

        {/* Footer Sync Meta */}
        <div className="px-4 sm:px-5 py-2 bg-sunken/50 border-t border-line flex items-center justify-between text-caption text-fg-3">
          <span className="tabular-nums">{updatedText}</span>
          {refreshError && (
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={onRetryRefresh}
              className="!text-bad"
            >
              Refresh failed, retry
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
