"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight, Clock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { LiveNowPayload } from "@/lib/domain/dashboard-engine";

export interface LiveNowSectionProps {
  live: LiveNowPayload;
  attendanceEnabled?: boolean;
  updatedText: string;
  refreshError: boolean;
  onRetryRefresh: () => void;
  onOpenOverstay: () => void;
}

const RING_SIZE = 84;
const RING_STROKE = 7;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const SEAT_MATRIX_CELLS = 24;

/**
 * Live Now telemetry card: replaces stacked horizontal progress bars with a
 * multi-segment SVG floor presence ring and a shift-tabbed 2x12 mini seat block matrix.
 */
export function LiveNowSection({
  live,
  attendanceEnabled = true,
  updatedText,
  refreshError,
  onRetryRefresh,
  onOpenOverstay,
}: LiveNowSectionProps) {
  const [selectedShiftId, setSelectedShiftId] = useState<string>(
    () => live.shifts[0]?.shiftId ?? ""
  );

  const safeCap = Math.max(1, live.capacity);
  const inside = Math.max(0, live.inside);
  const overstay = Math.min(inside, Math.max(0, live.overstayCount));
  const onTimeInside = Math.max(0, inside - overstay);
  const freeSeatsHall = Math.max(0, live.capacity - inside);

  const onTimeRatio = Math.min(1, onTimeInside / safeCap);
  const overstayRatio = Math.min(1 - onTimeRatio, overstay / safeCap);
  const onTimeArcLen =
    onTimeInside > 0 ? Math.max(6, onTimeRatio * RING_CIRCUMFERENCE) : 0;
  const overstayArcLen =
    overstay > 0
      ? Math.max(6, Math.min(RING_CIRCUMFERENCE - onTimeArcLen, overstayRatio * RING_CIRCUMFERENCE))
      : 0;

  const activeShift =
    live.shifts.find((sh) => sh.shiftId === selectedShiftId) ?? live.shifts[0] ?? null;

  const activeShiftTotal = activeShift ? Math.max(1, activeShift.totalSeats) : 1;
  const activeShiftPct = activeShift
    ? Math.round((activeShift.occupiedSeats / activeShiftTotal) * 100)
    : 0;
  const activeLitCells =
    activeShift && activeShift.occupiedSeats > 0
      ? Math.max(
          1,
          Math.min(
            SEAT_MATRIX_CELLS,
            Math.round((activeShift.occupiedSeats / activeShiftTotal) * SEAT_MATRIX_CELLS)
          )
        )
      : 0;

  const shiftFreeClass = !activeShift
    ? "text-ok bg-ok-bg border-ok/15"
    : activeShift.freeSeats === 0
      ? "text-bad bg-bad-bg border-bad/15"
      : activeShift.freeSeats <= 5
        ? "text-warn bg-warn-bg border-warn/20"
        : "text-ok bg-ok-bg border-ok/15";

  const shiftTileClass = !activeShift
    ? "bg-accent"
    : activeShift.freeSeats === 0
      ? "bg-bad-dot"
      : activeShift.freeSeats <= 5
        ? "bg-warn-dot"
        : "bg-accent";

  return (
    <section
      data-guide="dashboard-live"
      aria-labelledby="live-now-heading"
      aria-live="polite"
      className="space-y-3.5 sm:space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <span
            aria-hidden="true"
            className="w-2 h-2 rounded-full bg-ok-dot shrink-0"
          />
          <h2
            id="live-now-heading"
            className="font-display text-section font-bold text-fg tracking-tight whitespace-nowrap"
          >
            {attendanceEnabled ? "Live now" : "Seat occupancy"}
          </h2>
          <span className="inline-flex items-center px-2 py-0.5 rounded-pill bg-sunken border border-line text-caption font-medium text-fg-2 tabular-nums whitespace-nowrap shrink-0">
            {live.occupancyPercent}% full
          </span>
        </div>

        <div className="flex items-center gap-3 text-caption shrink-0 whitespace-nowrap">
          {attendanceEnabled && (
            <Link
              href="/attendance"
              className="min-h-11 lg:min-h-9 inline-flex items-center gap-1 font-semibold text-accent hover:underline"
            >
              <span>Attendance</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </Link>
          )}
          <Link
            href="/seats"
            className="min-h-11 lg:min-h-9 inline-flex items-center gap-0.5 font-semibold text-fg-2 hover:text-fg hover:underline"
          >
            <span>Seat matrix</span>
            <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </Link>
        </div>
      </div>

      <div className="-mx-3.5 sm:mx-0 bg-surface border-y sm:border border-line sm:rounded-card sm:shadow-sm overflow-hidden">
        {/* Top Floor Presence Gauge (Radial Donut Ring + Live Breakdown) */}
        <div className="px-4 sm:px-5 py-4 sm:py-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative w-21 h-21 shrink-0 flex items-center justify-center">
              <svg
                width={RING_SIZE}
                height={RING_SIZE}
                viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
                aria-hidden="true"
                className="-rotate-90"
              >
                {attendanceEnabled && (
                  <>
                    <circle
                      cx={RING_SIZE / 2}
                      cy={RING_SIZE / 2}
                      r={RING_RADIUS}
                      fill="none"
                      stroke="var(--sunken)"
                      strokeWidth={RING_STROKE}
                    />
                    {onTimeArcLen > 0 && (
                      <circle
                        cx={RING_SIZE / 2}
                        cy={RING_SIZE / 2}
                        r={RING_RADIUS}
                        fill="none"
                        stroke={live.occupancyPercent >= 90 ? "var(--warn-dot)" : "var(--accent)"}
                        strokeWidth={RING_STROKE}
                        strokeLinecap="round"
                        strokeDasharray={`${onTimeArcLen} ${RING_CIRCUMFERENCE}`}
                      />
                    )}
                    {overstayArcLen > 0 && (
                      <circle
                        cx={RING_SIZE / 2}
                        cy={RING_SIZE / 2}
                        r={RING_RADIUS}
                        fill="none"
                        stroke="var(--warn-dot)"
                        strokeWidth={RING_STROKE}
                        strokeLinecap="round"
                        strokeDasharray={`${overstayArcLen} ${RING_CIRCUMFERENCE}`}
                        strokeDashoffset={-onTimeArcLen}
                      />
                    )}
                  </>
                )}
                {!attendanceEnabled && (
                  <>
                    <circle
                      cx={RING_SIZE / 2}
                      cy={RING_SIZE / 2}
                      r={RING_RADIUS}
                      fill="none"
                      stroke="var(--sunken)"
                      strokeWidth={RING_STROKE}
                    />
                    {live.occupancyPercent > 0 && (
                      <circle
                        cx={RING_SIZE / 2}
                        cy={RING_SIZE / 2}
                        r={RING_RADIUS}
                        fill="none"
                        stroke={live.occupancyPercent >= 90 ? "var(--warn-dot)" : "var(--accent)"}
                        strokeWidth={RING_STROKE}
                        strokeLinecap="round"
                        strokeDasharray={`${Math.max(6, (live.occupancyPercent / 100) * RING_CIRCUMFERENCE)} ${RING_CIRCUMFERENCE}`}
                      />
                    )}
                  </>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
                <span className="text-row font-bold text-fg tabular-nums">
                  {live.occupancyPercent}%
                </span>
                <span className="text-overline text-fg-3 uppercase mt-0.5">
                  used
                </span>
              </div>
            </div>

            {attendanceEnabled ? (
              <div className="min-w-0 space-y-2">
                <p className="text-price sm:text-page-title font-bold tabular-nums tracking-tight text-fg leading-none">
                  {inside}
                  <span className="text-caption sm:text-sm font-normal text-fg-3 ml-1.5">
                    / {live.capacity} inside
                  </span>
                </p>

                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-caption text-fg-2 tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full bg-accent shrink-0"
                    />
                    <span>{onTimeInside} on time</span>
                  </span>
                  {overstay > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full bg-warn-dot shrink-0"
                      />
                      <span>{overstay} late</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 text-fg-3">
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full bg-sunken border border-line-strong shrink-0"
                    />
                    <span>{freeSeatsHall} open</span>
                  </span>
                </div>
              </div>
            ) : (
              <div className="min-w-0 space-y-1.5">
                <p className="text-price sm:text-page-title font-bold tabular-nums tracking-tight text-fg leading-none">
                  {live.capacity}
                  <span className="text-caption sm:text-sm font-normal text-fg-3 ml-1.5">
                    total desks
                  </span>
                </p>
                <p className="text-caption text-fg-2">
                  Attendance tracking is turned off for this library.
                </p>
              </div>
            )}
          </div>

          {attendanceEnabled && overstay > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onOpenOverstay}
              className="!min-h-11 lg:!min-h-8 !px-3 !py-1 !rounded-pill !bg-warn-bg hover:!bg-warn-bg/80 !border !border-warn/25 !text-warn !text-caption !font-semibold shrink-0"
            >
              <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span className="tabular-nums">{overstay} overstay</span>
            </Button>
          )}
        </div>

        {/* Interactive Shift Explorer (Single Tabbed Shift + 2x12 Micro Desk Grid) */}
        {live.shifts.length > 0 && activeShift ? (
          <div className="border-t border-line px-4 sm:px-5 pt-2.5 pb-4 space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <SegmentedControl
                ariaLabel="Shift capacity view"
                variant="underline"
                value={activeShift.shiftId}
                onChange={setSelectedShiftId}
                options={live.shifts.map((sh) => ({
                  value: sh.shiftId,
                  label: sh.shiftName,
                }))}
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-baseline gap-2 text-caption tabular-nums">
                  <span className="text-secondary font-semibold text-fg">
                    {activeShift.occupiedSeats} / {activeShift.totalSeats} seats booked
                  </span>
                  <span className="text-fg-3">{activeShiftPct}%</span>
                </div>

                <div className="flex items-center gap-2.5">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-pill border text-caption font-semibold tabular-nums ${shiftFreeClass}`}
                  >
                    {activeShift.freeSeats} free
                  </span>
                  <Link
                    href="/seats"
                    className="inline-flex items-center gap-0.5 text-caption font-semibold text-accent hover:underline"
                  >
                    <span>Open grid</span>
                    <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </Link>
                </div>
              </div>

              <div
                role="img"
                aria-label={`${activeShift.shiftName}: ${activeShift.occupiedSeats} of ${activeShift.totalSeats} seats booked, ${activeShift.freeSeats} free`}
                className="grid grid-cols-12 gap-1.5"
              >
                {Array.from({ length: SEAT_MATRIX_CELLS }, (_, idx) => {
                  const isOccupied = idx < activeLitCells;
                  return (
                    <span
                      key={idx}
                      aria-hidden="true"
                      className={`h-3.5 sm:h-4 rounded-seat-sm transition-colors duration-150 ${
                        isOccupied
                          ? shiftTileClass
                          : "bg-sunken border border-line"
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        ) : live.capacity > 0 ? (
          <div className="border-t border-line px-4 sm:px-5 py-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-caption tabular-nums">
              <span className="text-secondary font-semibold text-fg">
                All-day seating: {inside} / {live.capacity} desks in use
              </span>
              <Link
                href="/seats"
                className="min-h-11 lg:min-h-8 inline-flex items-center gap-0.5 font-semibold text-accent hover:underline"
              >
                <span>Open grid</span>
                <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
              </Link>
            </div>
            <div
              role="img"
              aria-label={`All-day seating: ${inside} of ${live.capacity} desks in use`}
              className="grid grid-cols-12 gap-1.5"
            >
              {Array.from({ length: SEAT_MATRIX_CELLS }, (_, idx) => {
                const litCells =
                  inside > 0
                    ? Math.max(
                        1,
                        Math.min(
                          SEAT_MATRIX_CELLS,
                          Math.round((inside / safeCap) * SEAT_MATRIX_CELLS)
                        )
                      )
                    : 0;
                const isOccupied = idx < litCells;
                return (
                  <span
                    key={idx}
                    aria-hidden="true"
                    className={`h-3.5 sm:h-4 rounded-seat-sm transition-colors duration-150 ${
                      isOccupied ? "bg-accent" : "bg-sunken border border-line"
                    }`}
                  />
                );
              })}
            </div>
          </div>
        ) : null}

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
