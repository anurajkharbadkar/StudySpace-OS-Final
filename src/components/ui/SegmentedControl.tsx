"use client";

import React from "react";

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string | number> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  ariaLabel?: string;
  fullWidthOnMobile?: boolean;
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  disabled = false,
  ariaLabel,
  fullWidthOnMobile = false,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`${
        fullWidthOnMobile
          ? "flex sm:inline-flex w-full sm:w-auto"
          : "inline-flex"
      } items-center rounded-xl border border-[#E2E8F0] bg-white p-0.5 text-xs font-semibold shadow-2xs overflow-x-auto max-w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
    >
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="tab"
            aria-selected={isActive}
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            className={`${
              fullWidthOnMobile ? "flex-1 sm:flex-none justify-center" : ""
            } min-h-[44px] sm:min-h-[34px] px-2.5 sm:px-3 py-1.5 rounded-lg whitespace-nowrap inline-flex items-center transition-colors cursor-pointer disabled:opacity-60 ${
              isActive
                ? "bg-[#00A896] text-white shadow-2xs"
                : "text-[#64748B] hover:text-[#0D2137] hover:bg-slate-50"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
