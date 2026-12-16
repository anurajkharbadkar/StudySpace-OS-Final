"use client";

import React from "react";
import { Search, X } from "lucide-react";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  endAdornment?: React.ReactNode;
  endAdornmentMobileOnly?: boolean;
  className?: string;
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search...",
  autoFocus = false,
  endAdornment,
  endAdornmentMobileOnly = false,
  className = "",
}: SearchInputProps) {
  const hasValue = value.length > 0;
  const paddingRightClass = endAdornment
    ? hasValue
      ? endAdornmentMobileOnly
        ? "pr-32 lg:pr-10"
        : "pr-32"
      : endAdornmentMobileOnly
      ? "pr-24 lg:pr-3"
      : "pr-24"
    : hasValue
    ? "pr-10"
    : "pr-3";

  return (
    <div className={`relative flex items-center ${className}`}>
      <Search
        aria-hidden="true"
        strokeWidth={1.75}
        className="w-4 h-4 text-fg-3 absolute left-3 pointer-events-none"
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className={`w-full min-h-11 lg:min-h-10 pl-9 ${paddingRightClass} py-1.5 bg-sunken rounded-control border border-transparent focus:bg-surface focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 text-fg placeholder:text-fg-3 text-base lg:text-sm font-normal transition-colors duration-[120ms]`}
      />
      {(hasValue || endAdornment) && (
        <div className="absolute right-2 flex items-center gap-1">
          {hasValue && (
            <button
              type="button"
              onClick={() => onChange("")}
              aria-label="Clear search"
              className="relative w-7 h-7 inline-flex items-center justify-center rounded-tag text-fg-3 hover:text-fg hover:bg-surface/80 cursor-pointer after:content-[''] after:absolute after:-inset-2 lg:after:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          )}
          {endAdornment && (
            <div className={endAdornmentMobileOnly ? "lg:hidden" : ""}>
              {endAdornment}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
