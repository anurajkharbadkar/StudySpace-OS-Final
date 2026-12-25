import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export type SummaryBarTone = "default" | "ok" | "warn" | "bad";

export interface SummaryBarItem {
  label: string;
  value: React.ReactNode;
  subLabel?: string;
  tone?: SummaryBarTone;
  href?: string;
}

const VALUE_TONE_CLASSES: Record<SummaryBarTone, string> = {
  default: "text-fg",
  ok: "text-ok",
  warn: "text-warn",
  bad: "text-bad",
};

/**
 * Calm divided summary bar replacing competing tinted KPI cards.
 * Neutral surface with razor-sharp 1px hairline grid dividers across all breakpoints;
 * semantic color is reserved strictly for values needing attention.
 */
export function SummaryBar({
  items,
  className = "",
}: {
  items: SummaryBarItem[];
  className?: string;
}) {
  const count = items.length;
  const gridColsClass =
    count <= 1
      ? "grid-cols-1"
      : count === 2
        ? "grid-cols-2"
        : count === 3
          ? "grid-cols-2 sm:grid-cols-3"
          : "grid-cols-2 lg:grid-cols-4";

  return (
    <div
      className={`-mx-3.5 sm:mx-0 bg-line border-y sm:border sm:rounded-card border-line sm:shadow-sm grid ${gridColsClass} gap-px overflow-hidden ${className}`}
    >
      {items.map((item, idx) => {
        const tone = item.tone ?? "default";
        const spanClass =
          count === 3 && idx === 2 ? "col-span-2 sm:col-span-1" : "";

        const content = (
          <>
            <div className="flex items-center justify-between gap-2 min-w-0">
              <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 truncate">
                {item.label}
              </p>
              {item.href && (
                <ArrowUpRight
                  aria-hidden="true"
                  className="hidden sm:block w-3.5 h-3.5 text-fg-3 opacity-60 group-hover:opacity-100 group-hover:text-accent transition-colors shrink-0"
                  strokeWidth={1.75}
                />
              )}
            </div>
            <p
              className={`mt-1.5 font-display text-page-title sm:text-figure-lg font-extrabold tabular-nums tracking-tight truncate ${VALUE_TONE_CLASSES[tone]}`}
            >
              {item.value}
            </p>
            {item.subLabel && (
              <p className="text-overline sm:text-caption text-fg-3 mt-0.5 sm:mt-1 truncate">
                {item.subLabel}
              </p>
            )}
          </>
        );

        if (item.href) {
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`group bg-surface hover:bg-sunken/70 transition-colors duration-[120ms] px-4 py-3 sm:px-5 sm:py-4 min-w-0 flex flex-col justify-start focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${spanClass}`}
            >
              {content}
            </Link>
          );
        }

        return (
          <div
            key={item.label}
            className={`bg-surface px-4 py-3 sm:px-5 sm:py-4 min-w-0 flex flex-col justify-start ${spanClass}`}
          >
            {content}
          </div>
        );
      })}
    </div>
  );
}
