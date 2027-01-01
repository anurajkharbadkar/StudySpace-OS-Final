"use client";

import React, { useEffect, useState } from "react";
import { ChevronRight, MoreHorizontal } from "lucide-react";
import { Button } from "./Button";
import { GuidingDot, type GuidingDotTone } from "./GuidingDot";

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
  avatarUrl,
}: {
  title: string;
  subtitle?: string | null;
  code?: string | null;
  /** Avatars appear only on people-centric modules (Students, Staff). */
  showAvatar?: boolean;
  avatarUrl?: string | null;
}) {
  const normalizedAvatarUrl = avatarUrl?.trim() || "";
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [normalizedAvatarUrl]);

  return (
    <div className="flex items-center gap-3 min-w-0">
      {showAvatar && (
        normalizedAvatarUrl && !imgError ? (
          <img
            src={normalizedAvatarUrl}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-9 h-9 rounded-full object-cover border border-line shrink-0"
          />
        ) : (
          <span
            aria-hidden="true"
            className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-secondary font-semibold bg-sunken text-fg-2"
          >
            {deriveInitials(title)}
          </span>
        )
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

export function SeatPill({
  seatCode,
  archived = false,
}: {
  seatCode?: string | null;
  archived?: boolean;
}) {
  return (
    <span
      title={archived ? "Seat archived in an older floor layout — reassign to an active seat" : undefined}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-tag border font-mono text-caption font-medium whitespace-nowrap ${
        archived
          ? "bg-warn-bg border-warn/45 text-warn"
          : "bg-sunken border-line text-fg"
      }`}
    >
      <span>{seatCode || "FLEX"}</span>
      {archived && (
        <span className="font-sans text-overline font-semibold">Archived</span>
      )}
    </span>
  );
}

export function TableActionPill({
  label,
  onClick,
  tone = "link",
  showChevron = false,
  dotTone,
  dotPulse = false,
}: {
  label: string;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  tone?: "soft" | "primary" | "outline" | "link";
  showChevron?: boolean;
  dotTone?: GuidingDotTone;
  dotPulse?: boolean;
}) {
  return (
    <Button
      type="button"
      variant={tone === "outline" ? "secondary" : "link"}
      size="sm"
      onClick={onClick}
      className={
        tone === "outline"
          ? "!min-h-8 !bg-surface !border !border-line-strong hover:!bg-sunken !px-3 !py-1 !text-caption !font-semibold whitespace-nowrap"
          : "!min-h-8 !text-secondary !font-semibold !px-1.5 whitespace-nowrap"
      }
    >
      {dotTone && (
        <GuidingDot
          tone={dotTone}
          size="xs"
          placement="top-right"
          ringSurface="surface"
          pulse={dotPulse}
        />
      )}
      <span>{label}</span>
      {showChevron && <ChevronRight className="w-3.5 h-3.5 shrink-0" />}
    </Button>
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
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={ariaLabel}
      onClick={onClick}
      className="!w-9 !h-9 !text-ink-3 hover:!text-ink opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100 focus:opacity-100"
    >
      <MoreHorizontal className="w-4 h-4" />
    </Button>
  );
}
