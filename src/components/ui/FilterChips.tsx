"use client";

import React from "react";

export interface FilterChipOption<T extends string | number = string> {
  value: T;
  label: string;
  count?: number;
  dotTone?: "red" | "amber" | "teal";
}

const DOT_TONE_CLASSES: Record<"red" | "amber" | "teal", string> = {
  red: "bg-[#DC2626]",
  amber: "bg-[#D97706]",
  teal: "bg-[#00A896]",
};

export interface FilterChipsProps<T extends string | number = string> {
  options: Array<FilterChipOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
}

export function FilterChips<T extends string | number = string>({
  options,
  value,
  onChange,
  ariaLabel = "List filters",
  className = "",
}: FilterChipsProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`scroll-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex items-center gap-2 pb-0.5 ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`relative shrink-0 min-h-[30px] px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap after:content-[""] after:absolute after:-inset-y-1.5 after:inset-x-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A896] ${
              active
                ? "bg-[#0D2137] text-white dark:bg-[#00A896] dark:text-white"
                : "bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0] hover:text-[#0D2137] dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            {opt.dotTone && (
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  active ? "bg-white" : DOT_TONE_CLASSES[opt.dotTone]
                }`}
              />
            )}
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={`text-xs tabular-nums ${
                  active ? "opacity-85" : "text-[#64748B] dark:text-slate-400"
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
