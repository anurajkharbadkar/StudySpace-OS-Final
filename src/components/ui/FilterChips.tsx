"use client";

import React from "react";

export interface FilterChipOption<T extends string | number = string> {
  value: T;
  label: string;
  count?: number;
  dotTone?: "red" | "amber" | "teal";
}

const DOT_TONE_CLASSES: Record<"red" | "amber" | "teal", string> = {
  red: "bg-bad-dot",
  amber: "bg-warn-dot",
  teal: "bg-brand",
};

export interface FilterChipsProps<T extends string | number = string> {
  options: Array<FilterChipOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  fadeEdge?: boolean;
  wrap?: boolean;
  className?: string;
}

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
          : `scroll-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex flex-nowrap items-center gap-2 pb-0.5 ${
              fadeEdge
                ? "[mask-image:linear-gradient(to_right,black_calc(100%-16px),transparent)] lg:[mask-image:none]"
                : ""
            }`
      } ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        const isAlertChip = opt.dotTone === "red";
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`relative shrink-0 min-h-[36px] lg:min-h-[32px] px-3 rounded-full text-caption font-medium inline-flex items-center gap-1.5 transition-[background-color,color] duration-[120ms] ease-out active:scale-[0.98] cursor-pointer whitespace-nowrap after:content-[""] after:absolute after:-inset-y-1 after:inset-x-0 lg:after:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-page ${
              active
                ? "bg-chip-active text-chip-active-fg"
                : isAlertChip
                ? "bg-bad-tint text-bad hover:opacity-90"
                : "bg-sunken text-fg-2 hover:text-fg"
            }`}
          >
            {opt.dotTone && (
              <span
                aria-hidden="true"
                className={`w-[7px] h-[7px] rounded-full shrink-0 ${
                  active ? "bg-current" : DOT_TONE_CLASSES[opt.dotTone]
                }`}
              />
            )}
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span className="text-caption tabular-nums opacity-70">
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
