"use client";

import React from "react";
import { Button } from "./Button";
import { GuidingDot } from "./GuidingDot";

export interface FilterChipOption<T extends string | number = string> {
  value: T;
  label: string;
  count?: number;
  dotTone?: "red" | "amber" | "teal";
  dotPulse?: boolean;
}

export interface FilterChipsProps<T extends string | number = string> {
  options: Array<FilterChipOption<T>>;
  value: T;
  activeValues?: T[];
  guidedValue?: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  fadeEdge?: boolean;
  wrap?: boolean;
  className?: string;
}

/**
 * Canonical 28px choice/filter chips:
 * - Selected: solid `accent` fill, `on-accent` text, `1.5px accent` border.
 * - Unselected: uniform `sunken` fill, `ink-2` text, `1.5px line-strong` border (no priority coloring).
 */
export function FilterChips<T extends string | number = string>({
  options,
  value,
  activeValues,
  guidedValue,
  onChange,
  ariaLabel = "List filters",
  fadeEdge = true,
  wrap = false,
  className = "",
}: FilterChipsProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`${
        wrap
          ? "flex flex-wrap items-center gap-2 py-0.5"
          : `scroll-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex flex-nowrap items-center gap-1.5 sm:gap-2 py-1.5 ${
              fadeEdge
                ? "pr-5 [mask-image:linear-gradient(to_right,black_calc(100%-20px),transparent)] lg:pr-0 lg:[mask-image:none]"
                : ""
            }`
      } ${className}`}
    >
      {options.map((opt) => {
        const active = activeValues ? activeValues.includes(opt.value) : opt.value === value;
        const isGuided = guidedValue !== undefined && opt.value === guidedValue;
        return (
          <Button
            key={opt.value}
            type="button"
            variant={active ? "primary" : "secondary"}
            size="sm"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`relative shrink-0 !min-h-7 sm:!min-h-8 lg:!min-h-7 !px-2.5 sm:!px-3 !py-0.5 lg:!py-1 !rounded-full !border-[1.5px] !text-caption sm:!text-chip !font-semibold inline-flex items-center gap-1.5 whitespace-nowrap after:content-[""] after:absolute after:-inset-y-2 after:inset-x-0 lg:after:hidden ${
              active
                ? "!bg-accent hover:!bg-accent-hover !text-on-accent !border-accent"
                : "!bg-sunken !text-ink-2 !border-line-strong hover:!text-ink"
            } ${isGuided ? "ring-2 ring-warn/55 ring-offset-1 ring-offset-page" : ""}`}
          >
            {opt.dotTone && (
              <GuidingDot
                tone={opt.dotTone}
                size="xs"
                placement="top-right"
                ringSurface="page"
                pulse={Boolean(opt.dotPulse || isGuided)}
              />
            )}
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span className={`tabular-nums ${active ? "opacity-90" : "opacity-80"}`}>
                {opt.count}
              </span>
            )}
          </Button>
        );
      })}
    </div>
  );
}
