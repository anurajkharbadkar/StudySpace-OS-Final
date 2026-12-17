"use client";

import React from "react";
import { Minus, Plus } from "lucide-react";

export interface NumberStepperProps {
  value: number;
  min?: number;
  max?: number;
  onChange: (nextValue: number) => void;
  decreaseAriaLabel: string;
  increaseAriaLabel: string;
  inputAriaLabel?: string;
  allowInput?: boolean;
  disabled?: boolean;
}

/**
 * Canonical numeric stepper with uniform dimensions, container padding,
 * and icon sizing across all configuration forms.
 */
export function NumberStepper({
  value,
  min = 0,
  max = 999,
  onChange,
  decreaseAriaLabel,
  increaseAriaLabel,
  inputAriaLabel,
  allowInput = false,
  disabled = false,
}: NumberStepperProps) {
  const clamp = (next: number) => Math.max(min, Math.min(max, Math.round(next)));

  return (
    <div className="inline-flex items-center gap-0.5 bg-sunken border border-line rounded-control p-0.5 shrink-0">
      <button
        type="button"
        aria-label={decreaseAriaLabel}
        disabled={disabled || value <= min}
        onClick={() => onChange(clamp(value - 1))}
        className="w-8 h-8 lg:w-7 lg:h-7 rounded-tag inline-flex items-center justify-center text-fg-2 hover:bg-surface hover:text-fg transition-colors duration-[120ms] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
      </button>

      {allowInput ? (
        <input
          type="number"
          inputMode="numeric"
          aria-label={inputAriaLabel}
          min={min}
          max={max}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(clamp(Number(e.target.value) || min))}
          className="w-7 text-center bg-transparent text-base lg:text-sm font-semibold text-fg tabular-nums focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
      ) : (
        <span
          aria-label={inputAriaLabel}
          className="w-7 text-center text-base lg:text-sm font-semibold text-fg tabular-nums select-none"
        >
          {value}
        </span>
      )}

      <button
        type="button"
        aria-label={increaseAriaLabel}
        disabled={disabled || value >= max}
        onClick={() => onChange(clamp(value + 1))}
        className="w-8 h-8 lg:w-7 lg:h-7 rounded-tag inline-flex items-center justify-center text-accent hover:bg-surface transition-colors duration-[120ms] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
      </button>
    </div>
  );
}
