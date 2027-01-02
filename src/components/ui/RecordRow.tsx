"use client";

import React, { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "./Button";
import { GuidingDot, type GuidingDotTone } from "./GuidingDot";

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
  title: string;
  avatarText?: string;
  avatarUrl?: string | null;
  twoLineTitle?: boolean;
  status?: RecordRowStatus | null;
  context?: Array<string | null | undefined | false>;
  keyPrefix?: string;
  keyMetric: React.ReactNode;
  keyUnit?: string;
  keyTone?: "default" | "ok" | "warn" | "bad";
  subNote?: string;
  primaryAction?: RecordRowAction | null;
  quickAction?: React.ReactNode;
  actionDotTone?: GuidingDotTone;
  onPress?: () => void;
  pressAriaLabel?: string;
  showDivider?: boolean;
  dataTestId?: string;
}

function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

const STATUS_DOT_STYLES: Record<RecordRowTone, { text: string }> = {
  ok: { text: "text-ok" },
  warn: { text: "text-warn" },
  bad: { text: "text-bad" },
  neutral: { text: "text-ink-2" },
  teal: { text: "text-ink-2" },
  violet: { text: "text-ink-2" },
};

const KEY_TONE_STYLES: Record<NonNullable<RecordRowProps["keyTone"]>, string> = {
  default: "text-ink",
  ok: "text-ok",
  warn: "text-warn",
  bad: "text-bad",
};

export function RecordRow({
  title,
  avatarText,
  avatarUrl,
  twoLineTitle = false,
  status,
  context = [],
  keyPrefix,
  keyMetric,
  keyUnit,
  keyTone = "default",
  subNote,
  primaryAction,
  quickAction,
  actionDotTone,
  onPress,
  pressAriaLabel,
  showDivider = true,
  dataTestId,
}: RecordRowProps) {
  const hasAvatar = avatarText !== undefined || Boolean(avatarUrl?.trim());
  const normalizedAvatarUrl = avatarUrl?.trim() || "";
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [normalizedAvatarUrl]);

  const initials =
    avatarText && avatarText.trim() ? avatarText : deriveInitials(title);
  const cleanContext = context.filter(
    (item): item is string =>
      typeof item === "string" &&
      item.trim().length > 0 &&
      !/^[\u2022\u00B7\-\u2013\u2014|]+$/.test(item.trim())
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
      className={`relative grid items-center gap-3 sm:gap-3.5 min-h-[64px] sm:min-h-[72px] px-4 sm:px-5 py-3.5 sm:py-4 bg-surface transition-colors duration-[120ms] ease-out ${
        hasAvatar
          ? "grid-cols-[36px_minmax(0,1fr)_auto] sm:grid-cols-[40px_minmax(0,1fr)_auto]"
          : "grid-cols-[minmax(0,1fr)_auto]"
      } ${
        onPress
          ? "cursor-pointer hover:bg-sunken/70 active:bg-sunken focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
          : ""
      }`}
    >
      {showDivider && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 right-0 h-px bg-line ${
            hasAvatar ? "left-16 sm:left-18" : "left-4 sm:left-5"
          }`}
        />
      )}

      {hasAvatar && (
        normalizedAvatarUrl && !imgError ? (
          <img
            src={normalizedAvatarUrl}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover border border-line shrink-0"
          />
        ) : (
          <div
            aria-hidden="true"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-accent-soft text-accent flex items-center justify-center font-semibold text-caption sm:text-secondary shrink-0"
          >
            {initials}
          </div>
        )
      )}

      <div className="min-w-0 flex flex-col gap-1 sm:gap-1.5">
        <p
          className={`font-semibold text-row sm:text-input leading-snug text-ink ${
            twoLineTitle ? "line-clamp-2" : "truncate"
          }`}
        >
          {title}
        </p>

        {(status || cleanContext.length > 0) && (
          <div className="flex flex-nowrap items-center gap-x-1.5 text-caption sm:text-secondary text-ink-3 min-w-0 overflow-hidden">
            {status && (
              <span
                className={`inline-flex items-center text-caption font-semibold whitespace-nowrap shrink-0 ${
                  STATUS_DOT_STYLES[status.tone].text
                }`}
              >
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

      <div className="flex flex-col items-end justify-center gap-0.5 sm:gap-1 shrink-0 max-w-[132px] sm:max-w-none">
        {(keyMetric !== "" && keyMetric !== null && keyMetric !== undefined) && (
          <div
            className={`font-display font-bold text-secondary sm:text-base tabular-nums whitespace-nowrap max-w-full truncate ${KEY_TONE_STYLES[keyTone]}`}
          >
            {keyPrefix && (
              <span className="font-normal text-caption text-ink-3 mr-1">
                {keyPrefix}
              </span>
            )}
            <span>{keyMetric}</span>
            {keyUnit && (
              <span className="font-normal text-caption text-ink-3 ml-1">
                {keyUnit}
              </span>
            )}
          </div>
        )}

        {(primaryAction || quickAction || subNote || ((keyMetric === "" || keyMetric === null || keyMetric === undefined) && onPress)) && (
          <div className="flex items-center justify-end gap-1.5">
            {quickAction}
            {primaryAction ? (
              <Button
                type="button"
                variant={primaryAction.tone === "outline" ? "secondary" : "link"}
                size="sm"
                aria-label={primaryAction.ariaLabel || primaryAction.label}
                onClick={(e) => {
                  e.stopPropagation();
                  primaryAction.onClick();
                }}
                className={
                  primaryAction.tone === "outline"
                    ? `relative !min-h-8 !px-2.5 !py-0.5 !text-caption sm:!text-secondary !font-semibold whitespace-nowrap after:content-[""] after:absolute after:-inset-y-1.5 after:inset-x-0 lg:after:hidden`
                    : `relative !font-semibold !text-caption sm:!text-secondary whitespace-nowrap !gap-0.5 after:content-[""] after:absolute after:-inset-y-1.5 after:inset-x-0 lg:after:hidden`
                }
              >
                {actionDotTone && (
                  <GuidingDot
                    tone={actionDotTone}
                    size="xs"
                    placement="top-right"
                    ringSurface="surface"
                  />
                )}
                <span>{primaryAction.label}</span>
                {primaryAction.tone !== "outline" && (
                  <ChevronRight aria-hidden="true" className="w-3.5 h-3.5 opacity-80 shrink-0" strokeWidth={2} />
                )}
              </Button>
            ) : subNote ? (
              <span className="text-caption font-medium text-bad tabular-nums whitespace-nowrap">
                {subNote}
              </span>
            ) : (keyMetric === "" || keyMetric === null || keyMetric === undefined) && onPress ? (
              <span className="relative inline-flex items-center">
                {actionDotTone && (
                  <GuidingDot
                    tone={actionDotTone}
                    size="xs"
                    placement="top-right"
                    ringSurface="surface"
                  />
                )}
                <ChevronRight aria-hidden="true" className="w-4 h-4 text-ink-3 shrink-0" strokeWidth={1.75} />
              </span>
            ) : null}
          </div>
        )}
      </div>
    </article>
  );
}
