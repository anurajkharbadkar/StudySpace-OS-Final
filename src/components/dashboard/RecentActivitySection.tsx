"use client";

import React from "react";
import Link from "next/link";
import {
  Armchair,
  ArrowRight,
  ChevronRight,
  IndianRupee,
  Lock,
  LogIn,
  LogOut,
  RotateCcw,
  Settings2,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import type { DashboardActivityItem } from "@/lib/domain/dashboard-engine";
import { formatPaise } from "@/lib/money";

function mapToneToBadge(tone: DashboardActivityItem["tone"]): BadgeVariant {
  if (tone === "ok") return "active";
  if (tone === "warn") return "expiring";
  if (tone === "bad") return "overdue";
  return "neutral";
}

function getActivityVisual(act: DashboardActivityItem): {
  Icon: LucideIcon;
  iconBoxClass: string;
} {
  if (act.kind === "PAYMENT") {
    return act.tone === "bad"
      ? {
          Icon: RotateCcw,
          iconBoxClass: "bg-bad-bg text-bad border border-bad/15",
        }
      : {
          Icon: IndianRupee,
          iconBoxClass: "bg-ok-bg text-ok border border-ok/15",
        };
  }
  if (act.kind === "ADMISSION") {
    return {
      Icon: UserPlus,
      iconBoxClass: "bg-ok-bg text-ok border border-ok/15",
    };
  }
  if (act.kind === "CHECK_IN") {
    return {
      Icon: LogIn,
      iconBoxClass: "bg-accent-soft text-accent border border-accent/20",
    };
  }
  if (act.kind === "CHECK_OUT") {
    return {
      Icon: LogOut,
      iconBoxClass: "bg-sunken text-fg-2 border border-line",
    };
  }

  const lowerTitle = act.title.toLowerCase();
  if (lowerTitle.includes("locker")) {
    return {
      Icon: Lock,
      iconBoxClass: "bg-sunken text-fg-2 border border-line",
    };
  }
  if (lowerTitle.includes("seat") || lowerTitle.includes("floor")) {
    return {
      Icon: Armchair,
      iconBoxClass: "bg-sunken text-fg-2 border border-line",
    };
  }
  return {
    Icon: Settings2,
    iconBoxClass: "bg-sunken text-fg-2 border border-line",
  };
}

function formatActivityLabel(act: DashboardActivityItem): string {
  const raw = act.statusLabel.trim();
  const upper = raw.toUpperCase();
  if (upper === "SETTINGS UPDATE" || upper === "SETTINGS_UPDATE") {
    const lowerTitle = act.title.toLowerCase();
    if (lowerTitle.includes("locker")) return "Lockers";
    if (lowerTitle.includes("onboarding")) return "Onboarding";
    if (lowerTitle.includes("waitlist")) return "Waitlist";
    if (lowerTitle.includes("profile")) return "Profile";
    if (lowerTitle.includes("seat")) return "Seats";
    return "Settings";
  }
  if (upper === raw && raw.length > 3) {
    const cleaned = raw.replace(/_/g, " ").toLowerCase();
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }
  return raw;
}

function formatActivityTimestamp(
  timestamp: string,
  referenceNowMs: number
): string {
  const parsed = Date.parse(timestamp);
  if (!Number.isFinite(parsed)) {
    return timestamp;
  }
  const diffSec = Math.max(0, Math.floor((referenceNowMs - parsed) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;

  const ist = new Date(parsed + 330 * 60_000);
  return ist.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
}

export interface RecentActivitySectionProps {
  items: DashboardActivityItem[];
  referenceNowMs: number;
}

/**
 * Audit-ready recent activity timeline with domain icons, humanized event badges,
 * and relative IST timestamps over flat hairline rows.
 */
export function RecentActivitySection({
  items,
  referenceNowMs,
}: RecentActivitySectionProps) {
  const visibleItems = items.slice(0, 5);
  if (visibleItems.length === 0) return null;

  return (
    <section aria-labelledby="activity-heading" className="space-y-3.5 sm:space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2
            id="activity-heading"
            className="text-section font-semibold text-fg tracking-tight"
          >
            Recent activity
          </h2>
          <span className="inline-flex items-center px-2 py-0.5 rounded-pill bg-sunken border border-line text-caption font-medium text-fg-2 tabular-nums">
            {visibleItems.length} recent
          </span>
        </div>
        <Link
          href="/payments"
          className="min-h-10 inline-flex items-center gap-1 text-caption font-semibold text-accent hover:underline"
        >
          <span>Full log</span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
        </Link>
      </div>

      <div className="-mx-3.5 sm:mx-0 bg-surface border-y sm:border border-line sm:rounded-card divide-y divide-line overflow-hidden">
        {visibleItems.map((act) => {
          const { Icon, iconBoxClass } = getActivityVisual(act);
          const label = formatActivityLabel(act);
          const timeLabel = formatActivityTimestamp(
            act.timestamp,
            referenceNowMs
          );

          return (
            <Link
              key={act.id}
              href={act.link}
              className="group min-h-[60px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 bg-surface hover:bg-sunken/50 transition-colors duration-[120ms]"
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div
                  aria-hidden="true"
                  className={`w-9 h-9 rounded-tag flex items-center justify-center shrink-0 mt-0.5 ${iconBoxClass}`}
                >
                  <Icon className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-secondary sm:text-row font-semibold text-fg leading-snug truncate">
                    {act.title}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-caption text-fg-3">
                    <span className="text-fg-2 truncate">{act.context}</span>
                    {timeLabel && (
                      <span className="tabular-nums text-fg-3 shrink-0">
                        {timeLabel}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="flex flex-col items-end gap-0.5">
                  {typeof act.amountPaise === "number" && (
                    <span className="text-secondary font-semibold tabular-nums text-fg">
                      {formatPaise(act.amountPaise)}
                    </span>
                  )}
                  <Badge variant={mapToneToBadge(act.tone)} size="sm">
                    {label}
                  </Badge>
                </div>
                <ChevronRight
                  className="w-4 h-4 text-fg-3 opacity-70 group-hover:translate-x-0.5 transition-transform duration-[120ms] shrink-0"
                  strokeWidth={1.75}
                />
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
