"use client";

import React, { useId } from "react";
import { Loader2 } from "lucide-react";

export interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  ariaLabel?: string;
  description?: string;
  disabled?: boolean;
  loading?: boolean;
  showStateText?: boolean;
  onLabel?: string;
  offLabel?: string;
  id?: string;
  className?: string;
}

/**
 * Canonical Switch (52x32 track, 44px minimum touch height, explicit On/Off text).
 * Built on native checkbox role="switch" so state is accessible without raw <button>,
 * with an optional inline spinner inside the sliding thumb while saving.
 */
export function Switch({
  checked,
  onChange,
  label = "",
  ariaLabel,
  description,
  disabled = false,
  loading = false,
  showStateText = true,
  onLabel = "On",
  offLabel = "Off",
  id,
  className = "",
}: SwitchProps) {
  const autoId = useId();
  const inputId = id || autoId;
  const isDisabled = disabled || loading;

  return (
    <label
      htmlFor={inputId}
      className={`min-h-11 flex items-center justify-between gap-3 py-1.5 select-none ${
        isDisabled ? "opacity-65 cursor-not-allowed" : "cursor-pointer"
      } ${className}`}
    >
      {(label || description) && (
        <div className="min-w-0 flex-1">
          {label && <span className="block text-row font-medium text-ink">{label}</span>}
          {description && (
            <span className="block text-secondary text-ink-3 mt-0.5">
              {description}
            </span>
          )}
        </div>
      )}

      <div className="flex items-center gap-2 shrink-0">
        {showStateText && (
          <span className="text-secondary font-medium text-ink-3 tabular-nums">
            {checked ? onLabel : offLabel}
          </span>
        )}

        <span className="relative inline-flex items-center">
          <input
            id={inputId}
            type="checkbox"
            role="switch"
            aria-label={ariaLabel || label || undefined}
            aria-checked={checked}
            aria-busy={loading || undefined}
            checked={checked}
            disabled={isDisabled}
            onChange={(e) => onChange(e.target.checked)}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className={`w-[52px] h-8 rounded-full p-0.5 transition-colors duration-150 flex items-center peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-page ${
              checked ? "bg-accent" : "bg-line-strong"
            }`}
          >
            <span
              className={`w-7 h-7 rounded-full bg-white shadow-xs transition-transform duration-150 flex items-center justify-center ${
                checked ? "translate-x-5" : "translate-x-0"
              }`}
            >
              {loading && (
                <Loader2
                  aria-hidden="true"
                  className="w-3.5 h-3.5 animate-spin text-accent"
                />
              )}
            </span>
          </span>
        </span>
      </div>
    </label>
  );
}
