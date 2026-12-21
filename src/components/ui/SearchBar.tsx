"use client";

import React, { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { Button } from "./Button";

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
  minimalLabel?: string;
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
  sm: "min-h-9 sm:min-h-10 px-3",
  md: "min-h-10 sm:min-h-11 px-3 sm:px-3.5",
};

const SURFACE_CLASSES: Record<SearchBarSurface, string> = {
  sunken:
    "bg-sunken border-[1.5px] border-line-strong focus-within:bg-surface focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25",
  outline:
    "bg-surface border-[1.5px] border-line-strong focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25",
};

/**
 * Shared search bar primitive (`default` for primary search-heavy directories,
 * `minimal` for collapsible low-frequency filter toolbars). Uses 48px touch height
 * and 16px input text to prevent iOS zooming.
 */
export function SearchBar({
  value,
  onChange,
  placeholder = "Search...",
  ariaLabel,
  variant = "minimal",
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
    if (isOpen && (shouldFocusRef.current || autoFocus)) {
      shouldFocusRef.current = false;
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [isOpen, autoFocus]);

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
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={handleOpenMinimal}
        aria-label={ariaLabel || placeholder}
        title={placeholder}
        className={`relative shrink-0 !min-h-8 lg:!min-h-9 ${
          minimalLabel ? "!w-9 sm:!w-auto !px-2.5" : "!w-9 lg:!w-10"
        } !rounded-control !border-[1.5px] !border-line-strong bg-surface !text-ink-2 hover:!text-ink hover:bg-sunken !text-caption !font-semibold whitespace-nowrap after:content-[""] after:absolute after:-inset-1.5 lg:after:hidden ${className}`}
      >
        <Search className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        {minimalLabel && <span className="hidden sm:inline">{minimalLabel}</span>}
      </Button>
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
        className="w-4 h-4 text-ink-2 group-focus-within:text-accent shrink-0 pointer-events-none transition-colors duration-[120ms]"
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
        className={`flex-1 min-w-0 bg-transparent text-ink placeholder:text-ink-3 text-input font-medium focus:outline-none ${inputClassName}`}
      />
      {(hasValue || isMinimal || endAdornment) && (
        <div className="flex items-center gap-1 shrink-0">
          {(hasValue || isMinimal) && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClearOrClose}
              aria-label={hasValue ? "Clear search" : "Close search"}
              className="!w-8 !h-8 after:content-[''] after:absolute after:-inset-1.5 lg:after:hidden"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </Button>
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
