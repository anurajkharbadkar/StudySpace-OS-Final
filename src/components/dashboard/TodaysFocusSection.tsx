"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Armchair,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  Footprints,
  Hourglass,
  IndianRupee,
  MoreHorizontal,
  PhoneCall,
  RotateCcw,
  Sparkles,
  TrendingDown,
  UserCheck,
  UserPlus,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { GuidingDot } from "@/components/ui/GuidingDot";
import { Section } from "@/components/ui/Section";
import type { FocusItem } from "@/lib/domain/dashboard-engine";
import type { FocusPriority, FocusRuleId } from "@/types";

export const FOCUS_RULE_ICON: Record<FocusRuleId, LucideIcon> = {
  collect_dues: IndianRupee,
  expiring_passes: CalendarClock,
  overstay: Clock,
  daily_closing_pending: Wallet,
  setup_incomplete: Sparkles,
  seats_free_waitlist: Armchair,
  ended_not_renewed: RotateCcw,
  quiet_students: UserCheck,
  low_occupancy_shift: TrendingDown,
  lead_followups_due: PhoneCall,
  leads_new_uncontacted: UserPlus,
  leads_going_cold: Flame,
  lead_visits_today: Footprints,
  seat_holds_expiring: Hourglass,
};

export const PRIORITY_META: Record<
  FocusPriority,
  {
    iconTone: string;
    badgeVariant: BadgeVariant;
    label: string;
  }
> = {
  high: {
    iconTone: "bg-sunken text-fg-2 border border-line",
    badgeVariant: "overdue",
    label: "Urgent",
  },
  medium: {
    iconTone: "bg-sunken text-fg-2 border border-line",
    badgeVariant: "expiring",
    label: "Follow up",
  },
  low: {
    iconTone: "bg-sunken text-fg-2 border border-line",
    badgeVariant: "neutral",
    label: "Heads up",
  },
};

export interface FocusRowProps {
  item: FocusItem;
  isPrimary?: boolean;
  isMenuOpen?: boolean;
  menuPlacement?: "top" | "bottom";
  rowPaddingClassName?: string;
  onToggleMenu: (rule: FocusRuleId) => void;
  onRunAction: (item: FocusItem) => void;
  onSnoozeOrDismiss: (
    rule: FocusRuleId,
    mode: "snooze1" | "snooze7" | "dismiss",
    count: number
  ) => void;
}

/**
 * Shared actionable row for Today's focus and All Focus Actions drawer.
 */
export function FocusRow({
  item,
  isPrimary = false,
  isMenuOpen = false,
  menuPlacement = "bottom",
  rowPaddingClassName = "px-4 sm:px-5 py-4",
  onToggleMenu,
  onRunAction,
  onSnoozeOrDismiss,
}: FocusRowProps) {
  const RuleIcon = FOCUS_RULE_ICON[item.rule] ?? Sparkles;
  const priorityMeta = PRIORITY_META[item.priority];
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties | null>(null);

  const updateMenuPosition = useCallback(() => {
    const trigger = menuTriggerRef.current;
    if (!trigger || typeof window === "undefined") return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const menuWidth = 176;
    const menuHeight = 124;
    const gap = 6;
    const margin = 8;
    // Leave room for mobile bottom navigation bar on viewports < 1024px
    const bottomReserved = vw < 1024 ? 80 : 12;
    const spaceBelow = vh - rect.bottom - gap - bottomReserved;
    const spaceAbove = rect.top - gap - margin;
    const openUp =
      menuPlacement === "top"
        ? spaceAbove >= 80 || spaceAbove > spaceBelow
        : spaceBelow < menuHeight && spaceAbove > spaceBelow;

    const left = Math.max(margin, Math.min(rect.right - menuWidth, vw - menuWidth - margin));
    const top = openUp
      ? Math.max(margin, rect.top - gap - menuHeight)
      : Math.min(vh - menuHeight - bottomReserved, rect.bottom + gap);

    setMenuStyle({
      position: "fixed",
      top: Math.round(top),
      left: Math.round(left),
      width: menuWidth,
    });
  }, [menuPlacement]);

  useLayoutEffect(() => {
    if (!isMenuOpen) {
      setMenuStyle(null);
      return;
    }
    updateMenuPosition();
  }, [isMenuOpen, updateMenuPosition]);

  useEffect(() => {
    if (!isMenuOpen) return;
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [isMenuOpen, updateMenuPosition]);

  return (
    <div
      className={`group ${rowPaddingClassName} flex items-center justify-between gap-2.5 sm:gap-3 bg-surface hover:bg-sunken/50 transition-colors duration-[120ms] sm:first:rounded-t-card sm:last:rounded-b-card`}
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => onRunAction(item)}
        className="!h-auto !min-h-0 !p-0 !border-0 !bg-transparent hover:!bg-transparent !font-normal !justify-start !items-start !gap-3 min-w-0 flex-1 !text-left !rounded-tag"
      >
        <div
          aria-hidden="true"
          className={`w-9 h-9 rounded-tag flex items-center justify-center shrink-0 mt-0.5 ${priorityMeta.iconTone}`}
        >
          <RuleIcon className="w-4 h-4" strokeWidth={1.75} />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-secondary sm:text-row font-semibold text-fg tabular-nums leading-snug">
            {item.message}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-caption text-fg-3">
            <span className="font-medium text-fg-2">{item.title}</span>
            <span className="shrink-0 whitespace-nowrap inline-flex items-center">
              <Badge variant={priorityMeta.badgeVariant} appearance="inline">
                {priorityMeta.label}
              </Badge>
            </span>
          </div>
        </div>
      </Button>

      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 relative">
        {item.dismissible && (
          <div className="relative">
            <Button
              ref={menuTriggerRef}
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Options for ${item.title}`}
              aria-expanded={isMenuOpen}
              onClick={() => onToggleMenu(item.rule)}
              className="!w-11 !h-11 lg:!w-9 lg:!h-9 !rounded-tag !border-transparent hover:!bg-sunken"
            >
              <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} />
            </Button>

            {isMenuOpen &&
              typeof document !== "undefined" &&
              createPortal(
                <div
                  role="menu"
                  onClick={(e) => e.stopPropagation()}
                  style={
                    menuStyle ?? {
                      position: "fixed",
                      top: -9999,
                      left: -9999,
                      width: 176,
                    }
                  }
                  className="z-[65] rounded-tag border border-line bg-surface shadow-lift p-1.5 text-caption space-y-0.5"
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onSnoozeOrDismiss(item.rule, "snooze1", item.count)}
                    className="w-full !justify-start !border-0 !rounded-seat-sm !text-ink hover:!bg-sunken"
                  >
                    Snooze 1 day
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onSnoozeOrDismiss(item.rule, "snooze7", item.count)}
                    className="w-full !justify-start !border-0 !rounded-seat-sm !text-ink hover:!bg-sunken"
                  >
                    Snooze 7 days
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => onSnoozeOrDismiss(item.rule, "dismiss", item.count)}
                    className="w-full !justify-start !border-0 !rounded-seat-sm !bg-transparent hover:!bg-bad-bg !text-bad"
                  >
                    Dismiss
                  </Button>
                </div>,
                document.body
              )}
          </div>
        )}

        <Button
          type="button"
          size="sm"
          variant={isPrimary ? "primary" : "secondary"}
          onClick={() => onRunAction(item)}
          className={`!rounded-tag !min-h-11 lg:!min-h-9 ${
            isPrimary
              ? "px-3.5"
              : "!bg-transparent hover:!bg-sunken !text-fg px-2.5"
          }`}
        >
          {item.priority !== "low" && (
            <GuidingDot
              tone={item.priority === "high" ? "red" : "amber"}
              size="xs"
              placement="top-right"
              ringSurface="surface"
              pulse={isPrimary}
            />
          )}
          <span>{item.actionLabel}</span>
          {!isPrimary && (
            <ChevronRight
              className="w-3.5 h-3.5 text-fg-3 transition-transform duration-[120ms] group-hover:translate-x-0.5"
              strokeWidth={1.75}
            />
          )}
        </Button>
      </div>
    </div>
  );
}

export interface TodaysFocusSectionProps {
  items: FocusItem[];
  totalFocusCount: number;
  hasHiddenRules: boolean;
  openMenuRule: FocusRuleId | null;
  onToggleMenu: (rule: FocusRuleId) => void;
  onRunAction: (item: FocusItem) => void;
  onSnoozeOrDismiss: (
    rule: FocusRuleId,
    mode: "snooze1" | "snooze7" | "dismiss",
    count: number
  ) => void;
  onOpenSeeAll: () => void;
}

/**
 * Action-first focus queue for the dashboard home screen: pairs domain icons,
 * distinct rule category labels, and a clear primary CTA over flat hairline rows.
 */
export function TodaysFocusSection({
  items,
  totalFocusCount,
  hasHiddenRules,
  openMenuRule,
  onToggleMenu,
  onRunAction,
  onSnoozeOrDismiss,
  onOpenSeeAll,
}: TodaysFocusSectionProps) {
  const showSeeAll = totalFocusCount > 3 || hasHiddenRules;

  return (
    <section
      data-guide="dashboard-focus"
      aria-labelledby="focus-heading"
      aria-live="polite"
      className="space-y-3.5 sm:space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2
            id="focus-heading"
            className="font-sans text-row font-medium text-fg tracking-tight"
          >
            Today&apos;s focus
          </h2>
          {totalFocusCount > 0 && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-pill bg-sunken border border-line text-caption font-medium text-fg-2 tabular-nums">
              {totalFocusCount} open
            </span>
          )}
        </div>

        {showSeeAll && (
          <Button
            type="button"
            variant="link"
            size="sm"
            onClick={onOpenSeeAll}
          >
            <span>See all</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <Section variant="bleed">
          <div className="py-5 px-4 sm:px-5 flex items-center gap-3 bg-surface">
            <div className="w-9 h-9 rounded-tag bg-ok-bg border border-ok/15 text-ok flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-row font-semibold text-fg">All caught up</p>
              <p className="text-caption text-fg-3">
                Nothing urgent needs your attention right now.
              </p>
            </div>
          </div>
        </Section>
      ) : (
        <div className="-mx-3.5 sm:mx-0 bg-surface border-y sm:border border-line sm:rounded-card divide-y divide-line">
          {items.map((item, idx) => (
            <FocusRow
              key={item.rule}
              item={item}
              isPrimary={idx === 0}
              isMenuOpen={openMenuRule === item.rule}
              onToggleMenu={onToggleMenu}
              onRunAction={onRunAction}
              onSnoozeOrDismiss={onSnoozeOrDismiss}
            />
          ))}
        </div>
      )}
    </section>
  );
}
