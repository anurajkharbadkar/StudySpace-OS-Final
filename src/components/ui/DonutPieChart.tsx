"use client";

import React from "react";

export interface PieSlice {
  id: string;
  label: string;
  value: number;
  displayRight: string;
  strokeVar: string;
  dotClass: string;
}

export const PIE_PALETTE = [
  { strokeVar: "var(--accent)", dotClass: "bg-accent" },
  { strokeVar: "var(--ok)", dotClass: "bg-ok" },
  { strokeVar: "var(--lamp)", dotClass: "bg-warn-dot" },
  { strokeVar: "var(--brand)", dotClass: "bg-brand" },
  { strokeVar: "var(--line-strong)", dotClass: "bg-line-strong" },
] as const;

export interface DonutPieChartProps {
  title: string;
  centerValue: string;
  centerLabel: string;
  slices: PieSlice[];
  emptyRemainderLabel?: string;
  emptyRemainderValue?: number;
}

/**
 * Tokenized SVG donut/pie chart with responsive side legend.
 */
export function DonutPieChart({
  title,
  centerValue,
  centerLabel,
  slices,
  emptyRemainderLabel,
  emptyRemainderValue = 0,
}: DonutPieChartProps) {
  const nonZeroSlices = slices.filter((s) => s.value > 0);
  const activeSum = nonZeroSlices.reduce((acc, s) => acc + s.value, 0);
  const remainder = Math.max(0, emptyRemainderValue);
  const total = activeSum + remainder;

  const r = 42;
  const c = 2 * Math.PI * r;
  let offset = 0;

  const arcs = nonZeroSlices.map((s) => {
    const pct = total > 0 ? s.value / total : 0;
    const dash = pct * c;
    const seg = { ...s, dash, offset };
    offset += dash;
    return seg;
  });

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-4">
      <div className="relative w-28 h-28 shrink-0 mx-auto sm:mx-0">
        <svg
          viewBox="0 0 112 112"
          className="w-full h-full -rotate-90"
          role="img"
          aria-label={title}
        >
          <circle
            cx="56"
            cy="56"
            r={r}
            fill="none"
            stroke="var(--sunken)"
            strokeWidth="16"
          />
          {arcs.map((seg) => (
            <circle
              key={seg.id}
              cx="56"
              cy="56"
              r={r}
              fill="none"
              stroke={seg.strokeVar}
              strokeWidth="16"
              strokeDasharray={`${seg.dash} ${Math.max(0, c - seg.dash)}`}
              strokeDashoffset={-seg.offset}
              strokeLinecap="butt"
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
          <span className="text-sm font-bold tabular-nums text-fg leading-tight">
            {centerValue}
          </span>
          <span className="text-overline text-fg-3 leading-tight mt-0.5 truncate max-w-full">
            {centerLabel}
          </span>
        </div>
      </div>

      <div className="flex-1 min-w-0 space-y-2 text-caption">
        {slices.map((s) => (
          <div
            key={s.id}
            className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 min-w-0"
          >
            <span className="inline-flex items-center gap-2 min-w-0 text-fg-2">
              <span
                aria-hidden="true"
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  s.value > 0 ? s.dotClass : "bg-sunken"
                }`}
              />
              <span className="truncate font-medium">{s.label}</span>
            </span>
            <span className="tabular-nums font-semibold text-fg shrink-0">
              {s.displayRight}
            </span>
          </div>
        ))}
        {emptyRemainderLabel && remainder > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 min-w-0 text-fg-3">
            <span className="inline-flex items-center gap-2 min-w-0">
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-full shrink-0 bg-sunken"
              />
              <span className="truncate">{emptyRemainderLabel}</span>
            </span>
            <span className="tabular-nums shrink-0">{remainder} seats</span>
          </div>
        )}
      </div>
    </div>
  );
}
