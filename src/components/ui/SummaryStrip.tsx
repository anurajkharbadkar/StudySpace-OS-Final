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
  /** Render inside the top hairline KPI matrix of the sheet/drawer. */
  featured?: boolean;
  /** Optional 0-100 proportional bar rendered cleanly under the row. */
  meterPercent?: number;
  /** Optional group label for multi-section breakdowns inside the sheet/drawer. */
  group?: string;
  /** Set to "total" for summary/payable rows anchored inside a footer band. */
  emphasis?: "default" | "total";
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
  /** Optional custom domain-specific breakdown drawer body (overrides breakdownRows). */
  breakdownContent?: React.ReactNode | ((close: () => void) => React.ReactNode);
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

const TONE_DOT_CLASSES: Record<SummaryStripTone, string | null> = {
  default: null,
  ok: "bg-ok-dot",
  warn: "bg-warn-dot",
  bad: "bg-bad-dot",
};

const TONE_METER_CLASSES: Record<SummaryStripTone, string> = {
  default: "bg-accent",
  ok: "bg-ok-dot",
  warn: "bg-warn-dot",
  bad: "bg-bad-dot",
};

interface BreakdownSection {
  title: string;
  rows: SummaryBreakdownRow[];
}

function groupBreakdownRows(rows: SummaryBreakdownRow[]): BreakdownSection[] {
  const sections: BreakdownSection[] = [];
  const indexByTitle = new Map<string, number>();

  for (const row of rows) {
    const title = row.group?.trim() ?? "";
    const existingIdx = indexByTitle.get(title);
    if (existingIdx !== undefined) {
      sections[existingIdx].rows.push(row);
    } else {
      indexByTitle.set(title, sections.length);
      sections.push({ title, rows: [row] });
    }
  }

  return sections;
}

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
  breakdownContent,
  className = "",
}: SummaryStripProps) {
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const hasCustomContent = Boolean(breakdownContent);
  const canOpenBreakdown =
    hasCustomContent || Boolean(breakdownRows && breakdownRows.length > 0);
  const visibleSecondary = secondary.slice(0, 3);
  const visibleDesktop = desktopItems.slice(0, 4);

  const phoneContent = (
    <div className="flex items-start justify-between gap-3 w-full">
      <div className="min-w-0 flex-1">
        <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 truncate">
          {mainLabel}
        </p>
        <p className="mt-0.5 font-sans text-section sm:text-page-title font-semibold tabular-nums tracking-tight text-ink truncate">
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
                idx === 0 ? "text-page-title" : "text-price"
              } ${TONE_TEXT_CLASSES[item.tone ?? "default"]}`}
            >
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {canOpenBreakdown && (() => {
        if (hasCustomContent && breakdownContent) {
          const rendered =
            typeof breakdownContent === "function"
              ? breakdownContent(() => setBreakdownOpen(false))
              : breakdownContent;
          return (
            <MobileDetailSheet
              isOpen={breakdownOpen}
              onClose={() => setBreakdownOpen(false)}
              title={breakdownTitle || mainLabel}
              subtitle={breakdownSubtitle}
              fields={[]}
            >
              {rendered}
            </MobileDetailSheet>
          );
        }

        if (!breakdownRows || breakdownRows.length === 0) return null;
        const featuredRows = breakdownRows.filter((row) => row.featured);
        const detailRows = breakdownRows.filter((row) => !row.featured);
        const detailSections = groupBreakdownRows(detailRows);

        return (
          <MobileDetailSheet
            isOpen={breakdownOpen}
            onClose={() => setBreakdownOpen(false)}
            title={breakdownTitle || mainLabel}
            subtitle={breakdownSubtitle}
            fields={[]}
          >
            <div className="space-y-4">
              {featuredRows.length > 0 && (
                <dl
                  className={`grid ${
                    featuredRows.length === 1 ? "grid-cols-1" : "grid-cols-2"
                  } gap-px bg-line border border-line rounded-card overflow-hidden`}
                >
                  {featuredRows.map((row, idx) => {
                    const tone = row.tone ?? "default";
                    const spanFull =
                      featuredRows.length % 2 === 1 &&
                      featuredRows.length > 1 &&
                      idx === featuredRows.length - 1;
                    return (
                      <div
                        key={`featured-${row.label}-${idx}`}
                        className={`bg-surface px-3.5 py-3 min-w-0 ${
                          spanFull ? "col-span-2" : ""
                        }`}
                      >
                        <dt className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 truncate">
                          {row.label}
                        </dt>
                        <dd
                          className={`mt-1 text-price font-bold tabular-nums tracking-tight truncate ${TONE_TEXT_CLASSES[tone]}`}
                        >
                          {row.value}
                        </dd>
                        {row.note && (
                          <p className="mt-0.5 text-caption text-fg-3 tabular-nums truncate">
                            {row.note}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </dl>
              )}

              {detailSections.map((section, sectionIdx) => (
                <section
                  key={`${section.title || "default"}-${sectionIdx}`}
                  aria-label={section.title || undefined}
                >
                  {section.title && (
                    <h4 className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 mb-2">
                      {section.title}
                    </h4>
                  )}
                  <dl className="rounded-card border border-line bg-surface divide-y divide-line overflow-hidden">
                    {section.rows.map((row, rowIdx) => {
                      const tone = row.tone ?? "default";
                      const dotClass = TONE_DOT_CLASSES[tone];
                      const isTotal = row.emphasis === "total";
                      const clampedPct =
                        typeof row.meterPercent === "number" &&
                        Number.isFinite(row.meterPercent)
                          ? Math.max(0, Math.min(100, row.meterPercent))
                          : null;

                      return (
                        <div
                          key={`${row.label}-${rowIdx}`}
                          className={
                            isTotal
                              ? "bg-sunken/50 px-3.5 py-3"
                              : "px-3.5 py-3"
                          }
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <dt className="flex items-center gap-2 min-w-0">
                                {dotClass && (
                                  <span
                                    aria-hidden="true"
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`}
                                  />
                                )}
                                <span
                                  className={
                                    isTotal
                                      ? "text-row font-semibold text-fg truncate"
                                      : "text-secondary font-medium text-ink-2 truncate"
                                  }
                                >
                                  {row.label}
                                </span>
                              </dt>
                              {row.note && (
                                <p
                                  className={`text-caption text-fg-3 tabular-nums mt-0.5 ${
                                    dotClass ? "pl-3.5" : ""
                                  }`}
                                >
                                  {row.note}
                                </p>
                              )}
                            </div>
                            <dd
                              className={`text-right tabular-nums shrink-0 ${
                                isTotal
                                  ? "text-price font-bold"
                                  : "text-row font-semibold"
                              } ${TONE_TEXT_CLASSES[tone]}`}
                            >
                              {row.value}
                            </dd>
                          </div>

                          {clampedPct !== null && (
                            <div className="mt-2 h-1.5 rounded-full bg-sunken overflow-hidden">
                              <div
                                className={`h-full rounded-full ${TONE_METER_CLASSES[tone]}`}
                                style={{ width: `${clampedPct}%` }}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </dl>
                </section>
              ))}
            </div>
          </MobileDetailSheet>
        );
      })()}
    </section>
  );
}
