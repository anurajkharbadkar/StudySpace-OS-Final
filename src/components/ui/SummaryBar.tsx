import React from "react";

export type SummaryBarTone = "default" | "ok" | "warn" | "bad";

export interface SummaryBarItem {
  label: string;
  value: React.ReactNode;
  subLabel?: string;
  tone?: SummaryBarTone;
}

const VALUE_TONE_CLASSES: Record<SummaryBarTone, string> = {
  default: "text-fg",
  ok: "text-ok",
  warn: "text-warn",
  bad: "text-bad",
};

/**
 * Calm divided summary bar replacing competing tinted KPI cards.
 * Neutral surface with hairline dividers; color is reserved for values needing attention.
 */
export function SummaryBar({
  items,
  className = "",
}: {
  items: SummaryBarItem[];
  className?: string;
}) {
  return (
    <div
      className={`-mx-4 sm:mx-0 bg-surface border-y sm:border sm:rounded-container border-line grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 sm:divide-x divide-line overflow-hidden ${className}`}
    >
      {items.map((item) => {
        const tone = item.tone ?? "default";
        return (
          <div key={item.label} className="px-4 py-3 sm:px-5 sm:py-3.5 min-w-0">
            <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 truncate">
              {item.label}
            </p>
            <p
              className={`mt-1 text-lg sm:text-xl font-semibold tabular-nums truncate ${VALUE_TONE_CLASSES[tone]}`}
            >
              {item.value}
            </p>
            {item.subLabel && (
              <p className="hidden sm:block text-caption text-fg-3 mt-0.5 truncate">
                {item.subLabel}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
