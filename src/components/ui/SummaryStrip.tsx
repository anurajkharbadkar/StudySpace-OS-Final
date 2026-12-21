"use client";

import React, { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "./Button";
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
  /** Primary metric label shown above/beside the large figure on phones. */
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
  default: "text-fg",
  ok: "text-ok",
  warn: "text-warn",
  bad: "text-bad",
};

const SECONDARY_TONE_CLASSES: Record<SummaryStripTone, string> = {
  default: "text-fg-3",
  ok: "text-ok",
  warn: "text-warn",
  bad: "text-bad font-medium",
};

/**
 * Shared compact SummaryStrip above list modules:
 * - No rounded card, no border box, no background; separated by a single bottom hairline.
 * - Phone (< lg): compact strip (24px semibold main number + 1 line of up to 3 secondary figures); tappable for breakdown sheet.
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
    <div className="flex items-start justify-between gap-3 w-full">
      <div className="min-w-0 flex-1">
        <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 truncate">
          {mainLabel}
        </p>
        <p className="mt-0.5 font-display text-page-title sm:text-figure-lg font-bold tabular-nums tracking-tight text-ink truncate">
          {mainValue}
        </p>
        {visibleSecondary.length > 0 && (
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-caption sm:text-secondary tabular-nums">
            {visibleSecondary.map((item, idx) => (
              <span
                key={`${item.label}-${idx}`}
                className={`whitespace-nowrap ${SECONDARY_TONE_CLASSES[item.tone ?? "default"]}`}
              >
                {item.value !== undefined && item.value !== null ? (
                  <>
                    <span className="font-semibold">{item.value}</span>{" "}
                    <span>{item.label}</span>
                  </>
                ) : (
                  item.label
                )}
              </span>
            ))}
          </div>
        )}
      </div>
      {canOpenBreakdown && (
        <span className="mt-0.5 inline-flex items-center gap-0.5 text-caption font-semibold text-accent shrink-0">
          <span>Details</span>
          <ChevronRight
            aria-hidden="true"
            className="w-3.5 h-3.5 shrink-0"
          />
        </span>
      )}
    </div>
  );

  return (
    <section
      aria-label={mainLabel}
      className={`border-b border-line pb-2.5 sm:pb-3.5 lg:pb-4 ${className}`}
    >
      {/* Phone Compact Strip (< lg) */}
      <div className="lg:hidden">
        {canOpenBreakdown ? (
          <Button
            type="button"
            variant="link"
            onClick={() => setBreakdownOpen(true)}
            aria-label={`Open ${breakdownTitle || mainLabel} breakdown`}
            className="w-full !min-h-[44px] !justify-start !text-left !py-0.5 !no-underline !text-ink"
          >
            {phoneContent}
          </Button>
        ) : (
          <div className="py-0.5">{phoneContent}</div>
        )}
      </div>

      {/* Desktop Flat Band (lg+) */}
      <div
        className={`hidden lg:grid ${
          visibleDesktop.length === 3 ? "grid-cols-3" : "grid-cols-4"
        } divide-x divide-line`}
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
            <p className="text-caption text-fg-3 truncate">{item.label}</p>
            <p
              className={`mt-1 font-semibold tabular-nums tracking-tight truncate ${
                idx === 0 ? "text-figure-lg" : "text-xl leading-7"
              } ${TONE_TEXT_CLASSES[item.tone ?? "default"]}`}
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
          }))}
        />
      )}
    </section>
  );
}
