"use client";

import React, { useId } from "react";

export interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  onLabel?: string;
  offLabel?: string;
  id?: string;
  className?: string;
}

/**
 * Canonical Switch (52x32 track, 44px minimum touch height, explicit On/Off text).
 * Built on native checkbox role="switch" so state is accessible without raw <button>.
 */
export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  onLabel = "On",
  offLabel = "Off",
  id,
  className = "",
}: SwitchProps) {
  const autoId = useId();
  const inputId = id || autoId;

  return (
    <label
      htmlFor={inputId}
      className={`min-h-11 flex items-center justify-between gap-3 py-1.5 select-none ${
        disabled ? "opacity-55 cursor-not-allowed" : "cursor-pointer"
      } ${className}`}
    >
      <div className="min-w-0 flex-1">
        <span className="block text-row font-medium text-ink">{label}</span>
        {description && (
          <span className="block text-secondary text-ink-3 mt-0.5">
            {description}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span className="text-secondary font-medium text-ink-3 tabular-nums">
          {checked ? onLabel : offLabel}
        </span>

        <span className="relative inline-flex items-center">
          <input
            id={inputId}
            type="checkbox"
            role="switch"
            aria-checked={checked}
            checked={checked}
            disabled={disabled}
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
              className={`w-7 h-7 rounded-full bg-white shadow-xs transition-transform duration-150 ${
                checked ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </span>
        </span>
      </div>
    </label>
  );
}
