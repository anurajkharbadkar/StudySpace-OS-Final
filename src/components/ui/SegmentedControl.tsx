"use client";

import React from "react";
import { Button } from "./Button";
import { GuidingDot, type GuidingDotTone } from "./GuidingDot";

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
  count?: number;
  dotTone?: GuidingDotTone;
  dotPulse?: boolean;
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
    const showScrollMask = options.length > 3;
    return (
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={`flex items-center gap-3 sm:gap-5 border-b border-line overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          showScrollMask
            ? "pr-5 [mask-image:linear-gradient(to_right,black_calc(100%-20px),transparent)] lg:pr-0 lg:[mask-image:none]"
            : ""
        } flex-1 min-w-0 lg:flex-none ${className}`}
      >
        {options.map((opt) => {
          const isActive = opt.value === value;
          return (
            <Button
              key={String(opt.value)}
              type="button"
              role="tab"
              aria-selected={isActive}
              disabled={disabled}
              variant="link"
              size="md"
              onClick={() => onChange(opt.value)}
              className={`relative !min-h-10 sm:!min-h-11 pb-2 pt-1 px-1 -mb-px !text-caption sm:!text-secondary !font-semibold whitespace-nowrap !no-underline ${
                isActive ? "!text-ink" : "!text-ink-3 hover:!text-ink"
              }`}
            >
              <span>{opt.label}</span>
              {opt.count !== undefined && (
                <span className="tabular-nums text-caption opacity-80">
                  {opt.count}
                </span>
              )}
              {opt.dotTone && (
                <GuidingDot
                  tone={opt.dotTone}
                  size="xs"
                  placement="top-right"
                  ringSurface="surface"
                  pulse={opt.dotPulse}
                />
              )}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 inset-x-0.5 h-0.5 rounded-full bg-accent"
                />
              )}
            </Button>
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
      } items-center min-h-9 sm:min-h-11 rounded-control bg-sunken p-0.5 sm:p-1 text-caption sm:text-secondary overflow-x-auto max-w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
    >
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <Button
            key={String(opt.value)}
            type="button"
            role="tab"
            aria-selected={isActive}
            disabled={disabled}
            variant="ghost"
            size="sm"
            onClick={() => onChange(opt.value)}
            className={`${
              fullWidthOnMobile ? "flex-1 lg:flex-none justify-center" : ""
            } !min-h-8 sm:!min-h-9 !px-2.5 sm:!px-3 !py-0.5 sm:!py-1 !rounded-tag !duration-75 whitespace-nowrap ${
              isActive
                ? "!bg-surface !text-ink !border !border-line-strong font-semibold"
                : "!bg-transparent !text-ink-2 hover:!text-ink !border !border-transparent font-medium"
            }`}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span className="tabular-nums text-caption opacity-80">
                {opt.count}
              </span>
            )}
            {opt.dotTone && (
              <GuidingDot
                tone={opt.dotTone}
                size="xs"
                placement="top-right"
                ringSurface="surface"
                pulse={opt.dotPulse}
              />
            )}
          </Button>
        );
      })}
    </div>
  );
}
