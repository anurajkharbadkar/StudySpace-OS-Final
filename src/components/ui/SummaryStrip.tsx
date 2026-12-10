"use client";

import React, { useState } from "react";
import { ChevronRight } from "lucide-react";
import { MobileDetailSheet } from "./MobileDetailSheet";

export type SummaryStripTone = "default" | "ok" | "warn" | "bad";

export interface SummarySecondaryFigure {
  label: string;
  value?: React.ReactNode;
  tone?: SummaryStripTone;
}

export interface SummaryDesktopItem {
  label: string;
  value: React.ReactNode;
  tone?: SummaryStripTone;
}

export interface SummaryBreakdownRow {
  label: string;
  value: React.ReactNode;
  tone?: SummaryStripTone;
  note?: string;
}

export interface SummaryStripProps {
  /** Primary metric label shown above/beside the large 24px figure on phones. */
  mainLabel: string;
  /** Large 24px semibold primary figure on phones. */
  mainValue: React.ReactNode;
  /** Up to 3 secondary figures separated by hairline dots under the main number on phones. */
  secondary?: SummarySecondaryFigure[];
  /** 3 or 4 summary items shown in one hairline-divided row on desktop (lg+). */
  desktopItems: SummaryDesktopItem[];
  /** Optional breakdown sheet title opened when tapping the phone summary strip. */
  breakdownTitle?: string;
  breakdownSubtitle?: string;
  breakdownRows?: SummaryBreakdownRow[];
  className?: string;
}

const TONE_TEXT_CLASSES: Record<SummaryStripTone, string> = {
  default: "text-[#0D2137] dark:text-slate-100",
  ok: "text-[#047857] dark:text-emerald-300",
  warn: "text-[#92400E] dark:text-amber-300",
  bad: "text-[#B91C1C] dark:text-rose-400",
};

const SECONDARY_TONE_CLASSES: Record<SummaryStripTone, string> = {
  default: "text-[#475569] dark:text-slate-300",
  ok: "text-[#047857] dark:text-emerald-300",
  warn: "text-[#92400E] dark:text-amber-300",
  bad: "text-[#B91C1C] dark:text-rose-400 font-medium",
};

/**
 * Shared compact SummaryStrip above list modules:
 * - No rounded card, no border box, no background; separated by a single bottom hairline.
 * - Phone (< lg): ~64px strip (24px semibold main number + 1 line of up to 3 secondary figures); tappable for breakdown sheet.
 * - Desktop (lg+): 3-4 hairline-divided label/number cells without descriptions.
 */
export function SummaryStrip({
  mainLabel,
  mainValue,
  secondary = [],
  desktopItems,
  breakdownTitle,
  breakdownSubtitle,
  breakdownRows,
  className = "",
}: SummaryStripProps) {
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const canOpenBreakdown = Boolean(breakdownRows && breakdownRows.length > 0);
  const visibleSecondary = secondary.slice(0, 3);
  const visibleDesktop = desktopItems.slice(0, 4);

  const phoneContent = (
    <div className="flex items-center justify-between gap-3 w-full">
      <div className="min-w-0">
        <div className="flex items-baseline gap-2 min-w-0">
          <span className="text-2xl leading-tight font-semibold tabular-nums tracking-tight text-[#0D2137] dark:text-slate-100 truncate">
            {mainValue}
          </span>
          <span className="text-xs font-medium text-[#64748B] dark:text-slate-400 truncate">
            {mainLabel}
          </span>
        </div>
        {visibleSecondary.length > 0 && (
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums leading-4">
            {visibleSecondary.map((item, idx) => (
              <React.Fragment key={`${item.label}-${idx}`}>
                {idx > 0 && (
                  <span
                    aria-hidden="true"
                    className="inline-block w-1 h-1 rounded-full bg-[#CBD5E1] dark:bg-slate-600 shrink-0"
                  />
                )}
                <span className={SECONDARY_TONE_CLASSES[item.tone ?? "default"]}>
                  {item.value !== undefined && item.value !== null ? (
                    <>
                      <span className="font-medium">{item.value}</span>{" "}
                      <span>{item.label}</span>
                    </>
                  ) : (
                    item.label
                  )}
                </span>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
      {canOpenBreakdown && (
        <ChevronRight
          aria-hidden="true"
          className="w-4 h-4 text-[#94A3B8] shrink-0"
        />
      )}
    </div>
  );

  return (
    <section
      aria-label={mainLabel}
      className={`border-b border-[#E2E8F0] dark:border-slate-800 pb-2.5 lg:pb-3.5 ${className}`}
    >
      {/* Phone Compact Strip (< lg) */}
      <div className="lg:hidden">
        {canOpenBreakdown ? (
          <button
            type="button"
            onClick={() => setBreakdownOpen(true)}
            aria-label={`Open ${breakdownTitle || mainLabel} breakdown`}
            className="w-full text-left py-0.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A896] rounded-sm"
          >
            {phoneContent}
          </button>
        ) : (
          <div className="py-0.5">{phoneContent}</div>
        )}
      </div>

      {/* Desktop Flat Band (lg+) */}
      <div
        className={`hidden lg:grid ${
          visibleDesktop.length === 3 ? "grid-cols-3" : "grid-cols-4"
        } divide-x divide-[#E2E8F0] dark:divide-slate-800`}
      >
        {visibleDesktop.map((item, idx) => (
          <div
            key={`${item.label}-${idx}`}
            className={`min-w-0 py-0.5 ${
              idx === 0
                ? "pr-5"
                : idx === visibleDesktop.length - 1
                ? "pl-5"
                : "px-5"
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400 truncate">
              {item.label}
            </p>
            <p
              className={`mt-1 text-xl font-semibold tabular-nums tracking-tight truncate ${
                TONE_TEXT_CLASSES[item.tone ?? "default"]
              }`}
            >
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {canOpenBreakdown && breakdownRows && (
        <MobileDetailSheet
          isOpen={breakdownOpen}
          onClose={() => setBreakdownOpen(false)}
          title={breakdownTitle || mainLabel}
          subtitle={breakdownSubtitle}
          fields={breakdownRows.map((row) => ({
            label: row.label,
            value: row.note ? `${String(row.value)} (${row.note})` : row.value,
            tone:
              row.tone === "bad"
                ? "bad"
                : row.tone === "warn"
                ? "warn"
                : row.tone === "ok"
                ? "ok"
                : "default",
          }))}
        />
      )}
    </section>
  );
}
