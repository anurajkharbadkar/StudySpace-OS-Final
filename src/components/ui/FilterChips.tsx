"use client";

import React from "react";
import { Button } from "./Button";

export interface FilterChipOption<T extends string | number = string> {
  value: T;
  label: string;
  count?: number;
  dotTone?: "red" | "amber" | "teal";
}

export interface FilterChipsProps<T extends string | number = string> {
  options: Array<FilterChipOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  fadeEdge?: boolean;
  wrap?: boolean;
  className?: string;
}

/**
 * Canonical 28px choice/filter chips:
 * - Selected: `accent-soft` fill, `accent` text, `1.5px accent` border.
 * - Unselected: `sunken` fill, `ink-2` text, `1.5px line-strong` border (3.3:1 control contrast).
 * - Alert count: `bad-bg` fill with `bad` text.
 */
export function FilterChips<T extends string | number = string>({
  options,
  value,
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
          ? "flex flex-wrap items-center gap-2"
          : `scroll-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex flex-nowrap items-center gap-1.5 sm:gap-2 py-0.5 ${
              fadeEdge
                ? "pr-5 [mask-image:linear-gradient(to_right,black_calc(100%-20px),transparent)] lg:pr-0 lg:[mask-image:none]"
                : ""
            }`
      } ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        const isAlertChip = opt.dotTone === "red";
        return (
          <Button
            key={opt.value}
            type="button"
            variant={active ? "ghost" : "secondary"}
            size="sm"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`relative shrink-0 !min-h-7 sm:!min-h-8 lg:!min-h-7 !px-2.5 sm:!px-3 !py-0.5 lg:!py-1 !rounded-full !border-[1.5px] !text-caption sm:!text-chip !font-semibold inline-flex items-center gap-1.5 whitespace-nowrap after:content-[""] after:absolute after:-inset-y-2 after:inset-x-0 lg:after:hidden ${
              active
                ? "!bg-accent-soft !text-accent !border-accent"
                : isAlertChip
                ? "!bg-bad-bg !text-bad !border-bad/30 hover:opacity-90"
                : "!bg-sunken !text-ink-2 !border-line-strong hover:!text-ink"
            }`}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span className="tabular-nums opacity-80">{opt.count}</span>
            )}
          </Button>
        );
      })}
    </div>
  );
}
