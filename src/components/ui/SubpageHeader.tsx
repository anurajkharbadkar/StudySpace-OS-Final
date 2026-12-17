"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export type SubpageHeaderBleed = "default" | "fullscreen" | "mobile-only" | "none";

interface SubpageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  backHref?: string;
  onBack?: () => void;
  backAriaLabel?: string;
  backLabel?: string;
  rightActions?: React.ReactNode;
  bleed?: SubpageHeaderBleed;
}

const BLEED_CLASSES: Record<SubpageHeaderBleed, string> = {
  default: "-mx-4 -mt-3 sm:-mx-6 sm:-mt-5 lg:-mx-8 lg:-mt-8 px-4 sm:px-6 lg:px-8",
  fullscreen: "-mx-4 -mt-3 sm:-mx-6 sm:-mt-5 lg:-mx-6 lg:-mt-6 px-4 sm:px-6 lg:px-6",
  "mobile-only": "lg:hidden -mx-4 -mt-3 sm:-mx-6 sm:-mt-5 px-4 sm:px-6",
  none: "px-4 sm:px-6",
};

/**
 * Canonical 56px (`h-14`) sticky top bar for detail views, focused mobile flows,
 * and full-screen studios. Matches `TopNavbar` surface, border, and typography.
 */
export function SubpageHeader({
  title,
  subtitle,
  badge,
  backHref,
  onBack,
  backAriaLabel = "Back",
  backLabel,
  rightActions,
  bleed = "default",
}: SubpageHeaderProps) {
  const backButtonClasses =
    "min-w-11 min-h-11 -ml-2 px-2 rounded-control inline-flex items-center justify-center gap-1.5 text-fg-2 hover:bg-sunken hover:text-fg transition-colors duration-[120ms] shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent";

  const backContent = (
    <>
      <ArrowLeft className="w-5 h-5 shrink-0" strokeWidth={1.75} />
      {backLabel && (
        <span className="text-sm font-medium hidden sm:inline">{backLabel}</span>
      )}
    </>
  );

  return (
    <header
      className={`h-14 bg-surface border-b border-line sticky top-0 z-30 flex items-center justify-between gap-3 ${BLEED_CLASSES[bleed]}`}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {backHref ? (
          <Link
            href={backHref}
            aria-label={backAriaLabel}
            className={backButtonClasses}
          >
            {backContent}
          </Link>
        ) : (
          <button
            type="button"
            onClick={onBack}
            aria-label={backAriaLabel}
            className={backButtonClasses}
          >
            {backContent}
          </button>
        )}

        <div className="min-w-0 flex items-center gap-2.5">
          <h1 className="text-base sm:text-lg font-semibold tracking-tight text-fg truncate">
            {title}
          </h1>
          {badge && <div className="shrink-0">{badge}</div>}
          {subtitle && (
            <span className="hidden md:inline text-caption text-fg-3 truncate">
              {subtitle}
            </span>
          )}
        </div>
      </div>

      {rightActions && (
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {rightActions}
        </div>
      )}
    </header>
  );
}
