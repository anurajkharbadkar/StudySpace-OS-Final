"use client";

import React from "react";
import { ChevronRight, MoreHorizontal } from "lucide-react";

function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export function EntityCell({
  title,
  subtitle,
  code,
  showAvatar = false,
}: {
  title: string;
  subtitle?: string | null;
  code?: string | null;
  /** Avatars appear only on people-centric modules (Students, Staff). */
  showAvatar?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 min-w-0">
      {showAvatar && (
        <span
          aria-hidden="true"
          className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-secondary font-semibold bg-sunken text-fg-2"
        >
          {deriveInitials(title)}
        </span>
      )}
      <div className="min-w-0">
        <p className="font-semibold text-fg text-row leading-5 truncate group-hover:text-accent transition-colors duration-[120ms]">
          {title}
        </p>
        {(code || subtitle) && (
          <p className="text-secondary text-fg-3 tabular-nums flex items-center gap-1.5 mt-0.5 truncate">
            {code && (
              <span className="font-mono font-medium text-fg-2">{code}</span>
            )}
            {code && subtitle && (
              <span
                aria-hidden="true"
                className="inline-block w-[3px] h-[3px] rounded-full bg-line-strong shrink-0"
              />
            )}
            {subtitle && <span className="truncate">{subtitle}</span>}
          </p>
        )}
      </div>
    </div>
  );
}

export function SeatPill({ seatCode }: { seatCode?: string | null }) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-tag bg-sunken border border-line font-mono text-caption font-medium text-fg whitespace-nowrap">
      {seatCode || "FLEX"}
    </span>
  );
}

export function TableActionPill({
  label,
  onClick,
  tone = "link",
  showChevron = false,
}: {
  label: string;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  tone?: "soft" | "primary" | "outline" | "link";
  showChevron?: boolean;
}) {
  const toneClass =
    tone === "outline"
      ? "bg-surface border border-line-strong text-fg hover:bg-sunken px-3 py-1.5 rounded-control text-caption font-semibold"
      : "text-accent hover:text-accent-hover hover:underline text-secondary font-semibold px-1 py-1 rounded-tag";

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-0.5 whitespace-nowrap transition-colors duration-[120ms] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${toneClass}`}
    >
      <span>{label}</span>
      {showChevron && <ChevronRight className="w-3.5 h-3.5 shrink-0" />}
    </button>
  );
}

export function TableRowMoreButton({
  ariaLabel = "Row actions",
  onClick,
}: {
  ariaLabel?: string;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      className="w-9 h-9 inline-flex items-center justify-center rounded-control text-fg-3 hover:text-fg hover:bg-sunken transition-all duration-[120ms] cursor-pointer opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100 focus:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <MoreHorizontal className="w-4 h-4" />
    </button>
  );
}
