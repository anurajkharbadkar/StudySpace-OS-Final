"use client";

import React from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "./Button";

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
    <div className="inline-flex items-center gap-0.5 bg-sunken border-[1.5px] border-line-strong rounded-control p-0.5 shrink-0">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={decreaseAriaLabel}
        disabled={disabled || value <= min}
        onClick={() => onChange(clamp(value - 1))}
        className="!w-9 !h-9 !rounded-tag text-ink-2 hover:bg-surface hover:text-ink"
      >
        <Minus className="w-4 h-4" strokeWidth={1.75} />
      </Button>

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
          className="w-9 text-center bg-transparent text-input font-semibold text-ink tabular-nums focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
      ) : (
        <span
          aria-label={inputAriaLabel}
          className="w-8 text-center text-input font-semibold text-ink tabular-nums select-none"
        >
          {value}
        </span>
      )}

      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={increaseAriaLabel}
        disabled={disabled || value >= max}
        onClick={() => onChange(clamp(value + 1))}
        className="!w-9 !h-9 !rounded-tag text-accent hover:bg-surface"
      >
        <Plus className="w-4 h-4" strokeWidth={1.75} />
      </Button>
    </div>
  );
}
