import React from "react";

export interface ShiftMeterProps {
  taken: number;
  total: number;
  endingSoon?: number;
  segments?: number;
  mode?: "counts" | "bands";
  heightClass?: string;
  className?: string;
}

/**
 * Directive Section 7.3 Shift Meter:
 * - 20-segment discrete bar (`accent` filled, `lamp` ending-soon, `sunken` empty).
 * - Counts mode: "14 of 20 taken".
 * - Bands mode (public pages): "Plenty", "Few left", or "Full" (exact counts < 3 hidden).
 */
export function ShiftMeter({
  taken,
  total,
  endingSoon = 0,
  segments = 20,
  mode = "counts",
  heightClass = "h-2",
  className = "",
}: ShiftMeterProps) {
  const safeTotal = Math.max(1, total);
  const clampedTaken = Math.min(safeTotal, Math.max(0, taken));
  const clampedEnding = Math.min(clampedTaken, Math.max(0, endingSoon));
  const remaining = Math.max(0, safeTotal - clampedTaken);

  const filledSegments =
    clampedTaken > 0 ? Math.max(1, Math.round((clampedTaken / safeTotal) * segments)) : 0;
  const endingSegments =
    clampedEnding > 0 ? Math.max(1, Math.round((clampedEnding / safeTotal) * segments)) : 0;
  const solidAccentSegments = Math.max(0, filledSegments - endingSegments);

  let statusText = `${clampedTaken} of ${total} taken`;
  if (mode === "bands") {
    if (remaining === 0) {
      statusText = "Full";
    } else if (remaining < 3 || remaining / safeTotal <= 0.2) {
      statusText = "Few left";
    } else {
      statusText = "Plenty";
    }
  }

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-center gap-3">
        <div
          aria-hidden="true"
          className="flex-1 flex items-center gap-0.5 min-w-0"
        >
          {Array.from({ length: segments }, (_, idx) => {
            const colorClass =
              idx < solidAccentSegments
                ? "bg-accent"
                : idx < filledSegments
                ? "bg-lamp"
                : "bg-sunken";
            return (
              <span
                key={idx}
                className={`flex-1 ${heightClass} rounded-seat-sm transition-[background-color] duration-500 motion-reduce:transition-none ${colorClass}`}
              />
            );
          })}
        </div>
        <span className="text-secondary font-semibold text-ink-2 tabular-nums whitespace-nowrap shrink-0">
          {statusText}
        </span>
      </div>
    </div>
  );
}
