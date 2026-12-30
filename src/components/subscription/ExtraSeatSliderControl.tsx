"use client";

import React, { useId } from "react";
import {
  EXTRA_SEAT_MIN_COUNT,
  EXTRA_SEAT_MONTHLY_PRICE_PAISE,
  EXTRA_SEAT_STEP_SIZE,
  calculateExtraSeatsMonthlyPaise,
} from "@/lib/domain/subscription-plans";
import { formatWholeRupees } from "@/lib/money";

export interface ExtraSeatSliderControlProps {
  baseSeats: number;
  planName?: string;
  extraSeats: number;
  onChangeExtraSeats: (nextExtraSeats: number) => void;
  maxExtraSeats?: number;
  compact?: boolean;
}

/**
 * Shared checkbox + slider control for adding 10-seat increments (+₹10/seat/mo)
 * directly on pricing cards and onboarding plan selection.
 */
export function ExtraSeatSliderControl({
  baseSeats,
  planName,
  extraSeats,
  onChangeExtraSeats,
  maxExtraSeats = 300,
  compact = false,
}: ExtraSeatSliderControlProps) {
  const checkboxId = useId();
  const sliderId = useId();
  const enabled = extraSeats >= EXTRA_SEAT_MIN_COUNT;
  const activeExtra = enabled ? extraSeats : 0;
  const monthlyAddonPaise = calculateExtraSeatsMonthlyPaise(activeExtra);
  const totalSeats = baseSeats + activeExtra;

  return (
    <div
      className={`rounded-tag border transition-colors ${
        enabled
          ? "border-accent/35 bg-accent-soft/45"
          : "border-line bg-sunken/40 hover:border-line-strong"
      } ${compact ? "p-2.5" : "p-3"}`}
    >
      <label
        htmlFor={checkboxId}
        className="flex items-center justify-between gap-2 cursor-pointer select-none min-h-7"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <input
            id={checkboxId}
            type="checkbox"
            checked={enabled}
            aria-label={
              planName
                ? `Need more seats on ${planName}?`
                : "Need more seats?"
            }
            onChange={(e) =>
              onChangeExtraSeats(e.target.checked ? EXTRA_SEAT_MIN_COUNT : 0)
            }
            className="w-4 h-4 rounded border-line-strong accent-accent cursor-pointer shrink-0"
          />
          <span className="text-caption font-semibold text-fg truncate">
            Need more seats?
          </span>
        </span>
        <span className="text-overline font-semibold text-fg-2 tabular-nums shrink-0">
          {formatWholeRupees(EXTRA_SEAT_MONTHLY_PRICE_PAISE)}/seat
        </span>
      </label>

      {enabled && (
        <div className="mt-2.5 pt-2.5 border-t border-accent/20 space-y-2">
          <div className="flex items-center justify-between gap-2 text-caption tabular-nums">
            <label htmlFor={sliderId} className="font-semibold text-accent">
              +{activeExtra} extra seats
            </label>
            <span className="text-fg-2 font-medium">
              {totalSeats.toLocaleString("en-IN")} total (+
              {formatWholeRupees(monthlyAddonPaise)}/mo)
            </span>
          </div>
          <input
            id={sliderId}
            type="range"
            min={EXTRA_SEAT_MIN_COUNT}
            max={maxExtraSeats}
            step={EXTRA_SEAT_STEP_SIZE}
            value={Math.min(maxExtraSeats, activeExtra)}
            aria-label={
              planName
                ? `Extra seats slider for ${planName}`
                : "Extra seats slider"
            }
            onChange={(e) =>
              onChangeExtraSeats(Number(e.target.value) || EXTRA_SEAT_MIN_COUNT)
            }
            className="w-full h-2 rounded-full bg-surface accent-accent cursor-pointer"
          />
          <div className="flex items-center justify-between text-overline text-fg-3 tabular-nums">
            <span>+{EXTRA_SEAT_MIN_COUNT}</span>
            <span>+{Math.round(maxExtraSeats / 2)}</span>
            <span>+{maxExtraSeats}</span>
          </div>
        </div>
      )}
    </div>
  );
}
