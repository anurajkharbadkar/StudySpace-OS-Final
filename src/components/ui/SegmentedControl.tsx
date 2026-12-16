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
        className={`flex items-center gap-5 border-b border-line overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex-1 min-w-0 lg:flex-none ${className}`}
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
              className={`relative min-h-11 pb-2 pt-1 px-1.5 -mb-px text-sm font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors duration-[120ms] cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                isActive ? "text-fg" : "text-fg-3 hover:text-fg"
              }`}
            >
              <span>{opt.label}</span>
              {opt.count !== undefined && (
                <span className="tabular-nums text-caption opacity-70">
                  {opt.count}
                </span>
              )}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 inset-x-0.5 h-0.5 rounded-full bg-accent"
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
      } items-center min-h-10 rounded-control bg-sunken p-0.5 text-secondary overflow-x-auto max-w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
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
            } min-h-9 px-3 py-1 rounded-tag whitespace-nowrap inline-flex items-center gap-1.5 transition-[background-color,color] duration-[120ms] cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              isActive
                ? "bg-surface text-fg border border-line font-semibold"
                : "text-fg-2 hover:text-fg font-medium border border-transparent"
            }`}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span className="tabular-nums text-caption opacity-70">
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
