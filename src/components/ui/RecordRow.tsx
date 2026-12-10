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
  /** Optional initials avatar. Omit (or pass noAvatar) for text-led lists such as expenses. */
  avatarText?: string;
  /** Allow title to wrap to two lines instead of single-line ellipsis truncation. */
  twoLineTitle?: boolean;
  /** Uppercase semantic status shown at start of line 2 (matches desktop Badge). */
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
  /** Optional single primary action button under the metric (44px accessible tap area). */
  primaryAction?: RecordRowAction | null;
  /** Opens row detail sheet when the row is tapped. */
  onPress?: () => void;
  /** Accessible label for row tap action. */
  pressAriaLabel?: string;
  /** Show inset hairline top divider between sibling rows. */
  showDivider?: boolean;
  /** Optional monospace code prefix chip inside context or after title. */
  dataTestId?: string;
}

const AVATAR_TONES = [
  "bg-[#E0F4F1] text-[#0F5249] dark:bg-teal-950/60 dark:text-teal-200",
  "bg-[#EFF6FF] text-[#1E40AF] dark:bg-blue-950/60 dark:text-blue-200",
  "bg-[#FEF3C7] text-[#92400E] dark:bg-amber-950/60 dark:text-amber-200",
  "bg-[#F3E8FF] text-[#6B21A8] dark:bg-purple-950/60 dark:text-purple-200",
  "bg-[#ECFDF5] text-[#065F46] dark:bg-emerald-950/60 dark:text-emerald-200",
] as const;

function getAvatarTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % AVATAR_TONES.length;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

const STATUS_DOT_STYLES: Record<RecordRowTone, { text: string; dot: string }> = {
  ok: {
    text: "text-[#047857] dark:text-emerald-400",
    dot: "bg-[#10B981] dark:bg-emerald-400",
  },
  warn: {
    text: "text-[#B45309] dark:text-amber-400",
    dot: "bg-[#F59E0B] dark:bg-amber-400",
  },
  bad: {
    text: "text-[#B91C1C] dark:text-rose-400",
    dot: "bg-[#EF4444] dark:bg-rose-400",
  },
  neutral: {
    text: "text-[#475569] dark:text-slate-400",
    dot: "bg-[#94A3B8] dark:bg-slate-400",
  },
  teal: {
    text: "text-[#00796B] dark:text-teal-400",
    dot: "bg-[#00A896] dark:text-teal-400",
  },
  violet: {
    text: "text-[#6D28D9] dark:text-violet-400",
    dot: "bg-[#8B5CF6] dark:text-violet-400",
  },
};

const KEY_TONE_STYLES: Record<NonNullable<RecordRowProps["keyTone"]>, string> = {
  default: "text-[#0D2137] dark:text-slate-100",
  ok: "text-[#13633F] dark:text-emerald-300",
  warn: "text-[#92400E] dark:text-amber-300",
  bad: "text-[#B91C1C] dark:text-rose-300",
};

const ACTION_TONE_STYLES: Record<
  NonNullable<RecordRowAction["tone"]>,
  string
> = {
  primary:
    "bg-[#00A896] text-white hover:bg-[#008F80] dark:bg-[#00A896] dark:text-white",
  soft:
    "bg-[#E6F7F5] text-[#00796B] hover:bg-[#D1F2ED] dark:bg-teal-950/60 dark:text-teal-200 dark:hover:bg-teal-900/60",
  outline:
    "bg-white text-[#0D2137] border border-[#CBD5E1] hover:bg-[#F8FAFC] dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700",
  link: "text-[#008F80] hover:text-[#00796B] hover:underline dark:text-[#2DD4BF]",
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
  const initials = avatarText && avatarText.trim() ? avatarText : deriveInitials(title);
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
      className={`relative grid items-center gap-3 min-h-[72px] px-4 py-2.5 bg-white dark:bg-slate-900 transition-colors ${
        hasAvatar
          ? "grid-cols-[40px_minmax(0,1fr)_auto]"
          : "grid-cols-[minmax(0,1fr)_auto]"
      } ${
        onPress
          ? "cursor-pointer hover:bg-[#F8FAFC] active:bg-[#F1F5F9] dark:hover:bg-slate-800/60 dark:active:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#00A896]"
          : ""
      }`}
    >
      {showDivider && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 right-0 h-px bg-[#E2E8F0] dark:bg-slate-800 ${
            hasAvatar ? "left-[68px]" : "left-4"
          }`}
        />
      )}

      {hasAvatar && (
        <div
          aria-hidden="true"
          className={`w-10 h-10 rounded-full flex items-center justify-center font-semibold text-[13px] shrink-0 ${getAvatarTone(
            title
          )}`}
        >
          {initials}
        </div>
      )}

      <div className="min-w-0 flex flex-col gap-0.5">
        <p
          className={`font-semibold text-[15px] leading-[1.35] text-[#0D2137] dark:text-slate-100 ${
            twoLineTitle ? "line-clamp-2" : "truncate"
          }`}
        >
          {title}
        </p>

        {(status || cleanContext.length > 0) && (
          <div className="flex flex-nowrap items-center gap-x-1.5 text-[12px] leading-[1.35] text-[#5E7279] dark:text-slate-400 min-w-0 overflow-hidden">
            {status && (
              <span
                className={`inline-flex items-center text-[11px] font-bold uppercase tracking-wider whitespace-nowrap shrink-0 ${
                  STATUS_DOT_STYLES[status.tone].text
                }`}
              >
                {status.label}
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
                      className="w-px h-3 bg-[#CBD5E1] dark:bg-slate-600 shrink-0"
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

      <div className="flex flex-col items-end justify-center gap-1.5 shrink-0">
        <div
          className={`font-semibold text-[14px] leading-tight tabular-nums whitespace-nowrap ${KEY_TONE_STYLES[keyTone]}`}
        >
          {keyPrefix && (
            <span className="font-normal text-xs text-[#5E7279] dark:text-slate-400 mr-1">
              {keyPrefix}
            </span>
          )}
          <span>{keyMetric}</span>
          {keyUnit && (
            <span className="font-normal text-xs text-[#5E7279] dark:text-slate-400 ml-1">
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
            className={`relative transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A896] ${
              primaryAction.tone === "link"
                ? `text-[12.5px] font-semibold leading-tight py-0.5 rounded after:content-[""] after:absolute after:-inset-y-2.5 after:-inset-x-2`
                : `min-h-[30px] px-3 rounded-lg text-[13px] font-bold after:content-[""] after:absolute after:-inset-y-[7px] after:-inset-x-1`
            } ${ACTION_TONE_STYLES[primaryAction.tone || "primary"]}`}
          >
            {primaryAction.label}
          </button>
        ) : subNote ? (
          <span className="text-xs font-semibold text-[#B91C1C] dark:text-rose-300 tabular-nums whitespace-nowrap">
            {subNote}
          </span>
        ) : null}
      </div>
    </article>
  );
}
