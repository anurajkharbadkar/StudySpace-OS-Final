"use client";

import React from "react";

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
  count?: number;
}

interface SegmentedControlProps<T extends string | number> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  ariaLabel?: string;
  fullWidthOnMobile?: boolean;
  variant?: "pill" | "underline";
  className?: string;
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  disabled = false,
  ariaLabel,
  fullWidthOnMobile = false,
  variant = "pill",
  className = "",
}: SegmentedControlProps<T>) {
  if (variant === "underline") {
    return (
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={`flex items-center gap-5 border-b border-[#E2E8F0] dark:border-slate-800 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex-1 min-w-0 lg:flex-none ${className}`}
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
              className={`relative min-h-[34px] pb-2 pt-1 px-1.5 -mb-px text-[13px] whitespace-nowrap inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
                isActive
                  ? "text-[#008F80] dark:text-[#2DD4BF] font-semibold"
                  : "text-[#64748B] dark:text-slate-400 hover:text-[#0D2137] dark:hover:text-slate-200 font-medium"
              }`}
            >
              <span>{opt.label}</span>
              {opt.count !== undefined && (
                <span className="font-mono tabular-nums text-[11px] text-[#64748B] dark:text-slate-400">
                  {opt.count}
                </span>
              )}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 inset-x-0.5 h-[3px] rounded-full bg-gradient-to-r from-[#00A896] to-[#028090] shadow-[0_1px_4px_rgba(0,168,150,0.35)]"
                />
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`${
        fullWidthOnMobile
          ? "flex lg:inline-flex flex-1 lg:flex-none w-full lg:w-auto"
          : "inline-flex"
      } items-center rounded-xl bg-[#F1F5F9] dark:bg-slate-800 p-0.5 text-xs overflow-x-auto max-w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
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
              fullWidthOnMobile ? "flex-1 lg:flex-none justify-center" : ""
            } min-h-[30px] px-2.5 sm:px-3 py-1 rounded-[10px] whitespace-nowrap inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60 ${
              isActive
                ? "bg-white dark:bg-slate-900 text-[#0D2137] dark:text-slate-100 shadow-xs font-semibold"
                : "text-[#64748B] dark:text-slate-400 hover:text-[#0D2137] dark:hover:text-slate-200 font-medium"
            }`}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span className="font-mono tabular-nums text-[11px] text-[#64748B] dark:text-slate-400">
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
