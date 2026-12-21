"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "./Button";

export type SubpageHeaderBleed = "default" | "fullscreen" | "mobile-only" | "none";

interface SubpageHeaderProps {
  title: string;
  subtitle?: string;
  compactTitle?: string;
  compactBadge?: React.ReactNode;
  isScrolledPastHero?: boolean;
  badge?: React.ReactNode;
  backHref?: string;
  onBack?: () => void;
  backAriaLabel?: string;
  backLabel?: string;
  rightActions?: React.ReactNode;
  bleed?: SubpageHeaderBleed;
}

const BLEED_CLASSES: Record<SubpageHeaderBleed, string> = {
  default: "-mx-3.5 -mt-2.5 sm:-mx-6 sm:-mt-5 lg:-mx-8 lg:-mt-8 px-3.5 sm:px-6 lg:px-8",
  fullscreen: "-mx-3.5 -mt-2.5 sm:-mx-6 sm:-mt-5 lg:-mx-6 lg:-mt-6 px-3.5 sm:px-6 lg:px-6",
  "mobile-only": "lg:hidden -mx-3.5 -mt-2.5 sm:-mx-6 sm:-mt-5 px-3.5 sm:px-6",
  none: "px-3.5 sm:px-6",
};

export function SubpageHeader({
  title,
  subtitle,
  compactTitle,
  compactBadge,
  isScrolledPastHero = false,
  badge,
  backHref,
  onBack,
  backAriaLabel = "Back",
  backLabel,
  rightActions,
  bleed = "default",
}: SubpageHeaderProps) {
  const showCompact = Boolean(isScrolledPastHero && compactTitle);
  const backLinkClasses =
    "min-w-11 min-h-11 -ml-2 px-2 rounded-control inline-flex items-center justify-center gap-1.5 text-ink-2 hover:bg-sunken hover:text-ink transition-colors duration-[120ms] shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

  const backContent = (
    <>
      <ArrowLeft className="w-5 h-5 shrink-0" strokeWidth={1.75} />
      {backLabel && (
        <span className="text-secondary font-medium hidden sm:inline">{backLabel}</span>
      )}
    </>
  );

  return (
    <header
      className={`min-h-12 sm:min-h-14 pt-[env(safe-area-inset-top)] bg-surface border-b border-line sticky top-0 z-20 flex items-center justify-between gap-2.5 ${BLEED_CLASSES[bleed]}`}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {backHref ? (
          <Link
            href={backHref}
            aria-label={backAriaLabel}
            className={backLinkClasses}
          >
            {backContent}
          </Link>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBack}
            aria-label={backAriaLabel}
            className="!min-w-11 !min-h-11 -ml-2 !px-2 !border-0 !text-ink-2 hover:!text-ink"
          >
            {backContent}
          </Button>
        )}

        <div className="min-w-0 flex items-center gap-2">
          <h1
            key={showCompact ? "compact-title" : "base-title"}
            className="font-display text-section sm:text-page-title font-bold tracking-tight text-ink truncate transition-opacity duration-200 ease-out"
          >
            {showCompact ? compactTitle : title}
          </h1>
          {(showCompact ? compactBadge : badge) && (
            <div className="shrink-0 transition-opacity duration-200 ease-out">
              {showCompact ? compactBadge : badge}
            </div>
          )}
          {subtitle && !showCompact && (
            <span className="hidden md:inline text-caption text-ink-3 truncate">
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
