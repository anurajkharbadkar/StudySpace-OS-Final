"use client";

import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Button } from "./Button";

export interface KpiProps {
  label: string;
  value: React.ReactNode;
  meta?: string;
  tone?: "default" | "ok" | "warn" | "bad";
  href?: string;
  onClick?: () => void;
  className?: string;
}

const VALUE_TONE_CLASSES: Record<NonNullable<KpiProps["tone"]>, string> = {
  default: "text-ink",
  ok: "text-ok",
  warn: "text-warn",
  bad: "text-bad",
};

/**
 * Canonical KPI tile (sunken fill, 14px radius, 14px padding, overline label,
 * 26px Display 800 figure with tabular numerals, >=13px meta line).
 */
export function Kpi({
  label,
  value,
  meta,
  tone = "default",
  href,
  onClick,
  className = "",
}: KpiProps) {
  const isTappable = Boolean(href || onClick);

  const inner = (
    <div className="flex items-start justify-between gap-2 text-left w-full">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-overline uppercase tracking-[0.07em] font-bold text-ink-2 truncate">
          {label}
        </p>
        <p
          className={`font-display text-figure-lg font-extrabold tracking-tight tabular-nums ${VALUE_TONE_CLASSES[tone]}`}
        >
          {value}
        </p>
        {meta && (
          <p className="text-secondary text-ink-2 truncate">{meta}</p>
        )}
      </div>
      {isTappable && (
        <ChevronRight
          aria-hidden="true"
          className="w-4 h-4 text-ink-2 shrink-0 mt-0.5"
          strokeWidth={1.75}
        />
      )}
    </div>
  );

  const baseClass = `bg-sunken rounded-tile p-3.5 min-w-0 border border-transparent transition-colors duration-[120ms] ${
    isTappable ? "hover:border-line-strong" : ""
  } ${className}`;

  if (href) {
    return (
      <Link
        href={href}
        className={`block ${baseClass} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-page`}
      >
        {inner}
      </Link>
    );
  }

  if (onClick) {
    return (
      <Button
        type="button"
        variant="secondary"
        onClick={onClick}
        className={`w-full !justify-start !items-start !text-left !rounded-tile !p-3.5 !bg-sunken hover:!bg-line !border !border-transparent hover:!border-line-strong ${className}`}
      >
        {inner}
      </Button>
    );
  }

  return <div className={baseClass}>{inner}</div>;
}
