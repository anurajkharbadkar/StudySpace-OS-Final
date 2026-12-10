"use client";

import React from "react";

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

export function EntityCell({
  title,
  subtitle,
  code,
  showAvatar = true,
}: {
  title: string;
  subtitle?: string | null;
  code?: string | null;
  showAvatar?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 min-w-0">
      {showAvatar && (
        <span
          aria-hidden="true"
          className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[11px] font-bold tracking-tight ${getAvatarTone(
            title
          )}`}
        >
          {deriveInitials(title)}
        </span>
      )}
      <div className="min-w-0">
        <p className="font-semibold text-[#0D2137] dark:text-slate-100 text-[13px] leading-snug truncate group-hover:text-[#008F80] transition-colors">
          {title}
        </p>
        {(code || subtitle) && (
          <p className="text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums flex items-center gap-1.5 mt-0.5 truncate">
            {code && <span className="font-mono font-medium text-slate-600 dark:text-slate-300">{code}</span>}
            {code && subtitle && <span className="text-slate-300 dark:text-slate-700">/</span>}
            {subtitle && <span className="truncate">{subtitle}</span>}
          </p>
        )}
      </div>
    </div>
  );
}

export function SeatPill({ seatCode }: { seatCode?: string | null }) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#F1F5F9] dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 font-mono text-xs font-semibold text-[#0D2137] dark:text-slate-200 whitespace-nowrap">
      {seatCode || "FLEX"}
    </span>
  );
}

export function TableActionPill({
  label,
  onClick,
  tone = "soft",
}: {
  label: string;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  tone?: "soft" | "primary" | "outline";
}) {
  const toneClass =
    tone === "primary"
      ? "bg-[#00A896] text-white hover:bg-[#008F80]"
      : tone === "outline"
      ? "bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 text-[#0D2137] dark:text-slate-200 hover:bg-[#F8FAFC]"
      : "bg-[#E6F7F5] text-[#00796B] hover:bg-[#D1F2ED] dark:bg-teal-950/60 dark:text-teal-200 dark:hover:bg-teal-900/60";

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center justify-center px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${toneClass}`}
    >
      {label}
    </button>
  );
}
