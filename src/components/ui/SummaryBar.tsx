import React from "react";

export type SummaryBarTone = "default" | "ok" | "warn" | "bad";

export interface SummaryBarItem {
  label: string;
  value: React.ReactNode;
  subLabel?: string;
  tone?: SummaryBarTone;
}

const VALUE_TONE_CLASSES: Record<SummaryBarTone, string> = {
  default: "text-[#0D2137] dark:text-slate-100",
  ok: "text-[#13633F] dark:text-emerald-300",
  warn: "text-[#92400E] dark:text-amber-300",
  bad: "text-[#B91C1C] dark:text-rose-300",
};

/**
 * Calm divided summary bar replacing four competing tinted KPI cards.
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
      className={`-mx-4 sm:mx-0 bg-white dark:bg-slate-900 border-y sm:border sm:rounded-2xl border-[#E2E8F0] dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 sm:divide-x divide-[#E2E8F0] dark:divide-slate-800 overflow-hidden ${className}`}
    >
      {items.map((item) => {
        const tone = item.tone ?? "default";
        return (
          <div key={item.label} className="px-4 py-3 sm:px-5 sm:py-3.5 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5E7279] dark:text-slate-400 truncate">
              {item.label}
            </p>
            <p
              className={`mt-1 text-lg sm:text-xl font-bold font-mono tabular-nums truncate ${VALUE_TONE_CLASSES[tone]}`}
            >
              {item.value}
            </p>
            {item.subLabel && (
              <p className="hidden sm:block text-xs text-[#64748B] dark:text-slate-400 mt-0.5 truncate">
                {item.subLabel}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
