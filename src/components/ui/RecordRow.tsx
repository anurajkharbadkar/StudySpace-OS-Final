"use client";

import React from "react";

export type RecordRowTone = "ok" | "warn" | "bad" | "neutral" | "teal" | "violet";

export interface RecordRowStatus {
  tone: RecordRowTone;
  label: string;
}

export interface RecordRowAction {
  label: string;
  onClick: () => void;
  tone?: "primary" | "soft" | "outline" | "link";
  ariaLabel?: string;
}

export interface RecordRowProps {
  /** Primary headline (student name, description, etc.). */
  title: string;
  /** Optional initials avatar. Omit for text-led lists (passes, payments, expenses, attendance). */
  avatarText?: string;
  /** Allow title to wrap to two lines instead of single-line ellipsis truncation. */
  twoLineTitle?: boolean;
  /** Semantic status shown at start of line 2 (6px dot + word in caption, no pill/border). */
  status?: RecordRowStatus | null;
  /** Additional short context segments shown alongside status on line 2. */
  context?: Array<string | null | undefined | false>;
  /** Optional prefix before the metric (e.g. "Ended", "Ends"). */
  keyPrefix?: string;
  /** Right-aligned primary metric (tabular numerals). */
  keyMetric: React.ReactNode;
  /** Optional unit beside the metric (e.g. "days left", "due"). */
  keyUnit?: string;
  /** Semantic tone for the key metric. */
  keyTone?: "default" | "ok" | "warn" | "bad";
  /** Optional small note below keyMetric when no action button is shown. */
  subNote?: string;
  /** Optional single action button/link under the metric (44px accessible hit area). */
  primaryAction?: RecordRowAction | null;
  /** Opens row detail sheet when the row is tapped. */
  onPress?: () => void;
  /** Accessible label for row tap action. */
  pressAriaLabel?: string;
  /** Show inset hairline top divider between sibling rows. */
  showDivider?: boolean;
  dataTestId?: string;
}

function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

const STATUS_DOT_STYLES: Record<RecordRowTone, { text: string; dot: string }> = {
  ok: {
    text: "text-ok",
    dot: "bg-ok-dot",
  },
  warn: {
    text: "text-warn",
    dot: "bg-warn-dot",
  },
  bad: {
    text: "text-bad",
    dot: "bg-bad-dot",
  },
  neutral: {
    text: "text-fg-2",
    dot: "bg-neutral-dot",
  },
  // Payment/semantic fallbacks kept non-violet per Design Directive
  teal: {
    text: "text-fg-2",
    dot: "bg-neutral-dot",
  },
  violet: {
    text: "text-fg-2",
    dot: "bg-neutral-dot",
  },
};

const KEY_TONE_STYLES: Record<NonNullable<RecordRowProps["keyTone"]>, string> = {
  default: "text-fg",
  ok: "text-ok",
  warn: "text-warn",
  bad: "text-bad",
};

const ACTION_TONE_STYLES: Record<
  NonNullable<RecordRowAction["tone"]>,
  string
> = {
  // List rows never contain filled accent buttons; primary/soft resolve cleanly to quiet link/secondary
  primary: "text-accent hover:text-accent-hover hover:underline",
  soft: "text-accent hover:text-accent-hover hover:underline",
  outline:
    "bg-surface text-fg border border-line-strong hover:bg-sunken px-2.5 py-1 rounded-control",
  link: "text-accent hover:text-accent-hover hover:underline",
};

export function RecordRow({
  title,
  avatarText,
  twoLineTitle = false,
  status,
  context = [],
  keyPrefix,
  keyMetric,
  keyUnit,
  keyTone = "default",
  subNote,
  primaryAction,
  onPress,
  pressAriaLabel,
  showDivider = true,
  dataTestId,
}: RecordRowProps) {
  const hasAvatar = avatarText !== undefined;
  const initials =
    avatarText && avatarText.trim() ? avatarText : deriveInitials(title);
  const cleanContext = context.filter(
    (item): item is string => typeof item === "string" && item.trim().length > 0
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (!onPress) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onPress();
    }
  };

  return (
    <article
      data-testid={dataTestId}
      role={onPress ? "button" : undefined}
      tabIndex={onPress ? 0 : undefined}
      aria-label={onPress ? pressAriaLabel || title : undefined}
      onClick={onPress}
      onKeyDown={handleKeyDown}
      className={`relative grid items-center gap-3 min-h-16 px-4 py-3 bg-surface transition-colors duration-[120ms] ease-out ${
        hasAvatar
          ? "grid-cols-[40px_minmax(0,1fr)_auto]"
          : "grid-cols-[minmax(0,1fr)_auto]"
      } ${
        onPress
          ? "cursor-pointer hover:bg-sunken active:bg-sunken focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
          : ""
      }`}
    >
      {showDivider && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 right-0 h-px bg-line ${
            hasAvatar ? "left-17" : "left-4"
          }`}
        />
      )}

      {hasAvatar && (
        <div
          aria-hidden="true"
          className="w-10 h-10 rounded-full bg-sunken text-fg-2 flex items-center justify-center font-semibold text-secondary shrink-0"
        >
          {initials}
        </div>
      )}

      <div className="min-w-0 flex flex-col gap-0.5">
        <p
          className={`font-semibold text-row text-fg ${
            twoLineTitle ? "line-clamp-2" : "truncate"
          }`}
        >
          {title}
        </p>

        {(status || cleanContext.length > 0) && (
          <div className="flex flex-nowrap items-center gap-x-1.5 text-secondary text-fg-3 min-w-0 overflow-hidden">
            {status && (
              <span
                className={`inline-flex items-center gap-1.5 text-caption font-medium whitespace-nowrap shrink-0 ${
                  STATUS_DOT_STYLES[status.tone].text
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    STATUS_DOT_STYLES[status.tone].dot
                  }`}
                />
                <span>{status.label}</span>
              </span>
            )}
            {cleanContext.map((segment, index) => {
              const keepWhole =
                segment.length <= 14 && index < cleanContext.length - 1;
              return (
                <span
                  key={`${segment}-${index}`}
                  className={`inline-flex items-center gap-1.5 ${
                    keepWhole ? "shrink-0 whitespace-nowrap" : "min-w-0"
                  }`}
                >
                  {(status || index > 0) && (
                    <span
                      aria-hidden="true"
                      className="inline-block w-[3px] h-[3px] rounded-full bg-line-strong shrink-0"
                    />
                  )}
                  <span className={keepWhole ? "whitespace-nowrap" : "truncate"}>
                    {segment}
                  </span>
                </span>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex flex-col items-end justify-center gap-1 shrink-0">
        <div
          className={`font-semibold text-row tabular-nums whitespace-nowrap ${KEY_TONE_STYLES[keyTone]}`}
        >
          {keyPrefix && (
            <span className="font-normal text-caption text-fg-3 mr-1">
              {keyPrefix}
            </span>
          )}
          <span>{keyMetric}</span>
          {keyUnit && (
            <span className="font-normal text-caption text-fg-3 ml-1">
              {keyUnit}
            </span>
          )}
        </div>

        {primaryAction ? (
          <button
            type="button"
            aria-label={primaryAction.ariaLabel || primaryAction.label}
            onClick={(e) => {
              e.stopPropagation();
              primaryAction.onClick();
            }}
            className={`relative text-secondary font-semibold leading-tight py-0.5 rounded-tag transition-colors cursor-pointer whitespace-nowrap after:content-[""] after:absolute after:-inset-y-2.5 after:-inset-x-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              ACTION_TONE_STYLES[primaryAction.tone || "link"]
            }`}
          >
            {primaryAction.label}
          </button>
        ) : subNote ? (
          <span className="text-caption font-medium text-bad tabular-nums whitespace-nowrap">
            {subNote}
          </span>
        ) : null}
      </div>
    </article>
  );
}
