"use client";

import React, { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";

export type SearchBarVariant = "default" | "minimal";
export type SearchBarSize = "sm" | "md";
export type SearchBarSurface = "sunken" | "outline";

export interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  variant?: SearchBarVariant;
  size?: SearchBarSize;
  surface?: SearchBarSurface;
  /** Compact label shown alongside the Search icon on sm+ screens when variant="minimal" and collapsed. */
  minimalLabel?: string;
  /** Controlled expansion state when variant="minimal". */
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  autoFocus?: boolean;
  endAdornment?: React.ReactNode;
  endAdornmentMobileOnly?: boolean;
  className?: string;
  expandedClassName?: string;
  inputClassName?: string;
}

const SIZE_CLASSES: Record<SearchBarSize, string> = {
  sm: "min-h-10 lg:min-h-9 px-2.5",
  md: "min-h-11 lg:min-h-10 px-3",
};

const SURFACE_CLASSES: Record<SearchBarSurface, string> = {
  sunken:
    "bg-sunken border border-line hover:border-line-strong focus-within:bg-surface focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25",
  outline:
    "bg-surface border border-line-strong hover:border-fg-3 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25",
};

/**
 * Shared search bar primitive (`default` for primary search-heavy directories,
 * `minimal` for collapsible low-frequency filter toolbars).
 */
export function SearchBar({
  value,
  onChange,
  placeholder = "Search...",
  ariaLabel,
  variant = "default",
  size = "md",
  surface = "outline",
  minimalLabel = "Search",
  expanded: controlledExpanded,
  onExpandedChange,
  autoFocus = false,
  endAdornment,
  endAdornmentMobileOnly = false,
  className = "",
  expandedClassName = "w-full sm:w-64",
  inputClassName = "",
}: SearchBarProps) {
  const [internalExpanded, setInternalExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const shouldFocusRef = useRef(false);

  const hasValue = value.length > 0;
  const isControlled = controlledExpanded !== undefined;
  const rawExpanded = isControlled ? controlledExpanded : internalExpanded;
  const isMinimal = variant === "minimal";
  const isOpen = !isMinimal || rawExpanded || hasValue;

  const setExpanded = (next: boolean) => {
    if (!isControlled) setInternalExpanded(next);
    onExpandedChange?.(next);
  };

  useEffect(() => {
    if (isOpen && shouldFocusRef.current) {
      shouldFocusRef.current = false;
      inputRef.current?.focus();
    }
  }, [isOpen]);

  const handleOpenMinimal = () => {
    shouldFocusRef.current = true;
    setExpanded(true);
  };

  const handleBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (!isMinimal) return;
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    if (!value.trim()) {
      setExpanded(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Escape") return;
    if (hasValue) {
      e.preventDefault();
      onChange("");
    } else if (isMinimal) {
      e.preventDefault();
      setExpanded(false);
    }
  };

  const handleClearOrClose = () => {
    if (hasValue) {
      onChange("");
      inputRef.current?.focus();
    } else if (isMinimal) {
      setExpanded(false);
    }
  };

  if (isMinimal && !isOpen) {
    return (
      <button
        type="button"
        onClick={handleOpenMinimal}
        aria-label={ariaLabel || placeholder}
        title={placeholder}
        className={`relative shrink-0 min-h-[36px] lg:min-h-[32px] ${
          minimalLabel ? "w-9 sm:w-auto sm:px-2.5" : "w-9 lg:w-8"
        } inline-flex items-center justify-center gap-1.5 rounded-control border border-line-strong bg-surface text-fg-2 hover:text-fg hover:bg-sunken text-caption font-medium transition-colors duration-[120ms] ease-out active:scale-[0.98] cursor-pointer whitespace-nowrap after:content-[""] after:absolute after:-inset-1 lg:after:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-page ${className}`}
      >
        <Search className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        {minimalLabel && <span className="hidden sm:inline">{minimalLabel}</span>}
      </button>
    );
  }

  return (
    <div
      onBlur={handleBlur}
      className={`group flex items-center gap-2 rounded-control transition-[background-color,border-color,box-shadow] duration-[120ms] ${SIZE_CLASSES[size]} ${SURFACE_CLASSES[surface]} ${
        isMinimal ? expandedClassName : ""
      } ${className}`}
    >
      <Search
        aria-hidden="true"
        strokeWidth={1.75}
        className="w-4 h-4 text-fg-2 group-focus-within:text-accent shrink-0 pointer-events-none transition-colors duration-[120ms]"
      />
      <input
        ref={inputRef}
        type="text"
        enterKeyHint="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        autoFocus={autoFocus}
        className={`flex-1 min-w-0 bg-transparent text-fg placeholder:text-fg-3 text-base lg:text-sm font-normal focus:outline-none ${inputClassName}`}
      />
      {(hasValue || isMinimal || endAdornment) && (
        <div className="flex items-center gap-1 shrink-0">
          {(hasValue || isMinimal) && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClearOrClose}
              aria-label={hasValue ? "Clear search" : "Close search"}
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
