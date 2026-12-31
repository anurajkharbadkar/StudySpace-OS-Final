"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Smartphone,
} from "lucide-react";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { GuidingDot } from "@/components/ui/GuidingDot";
import { Section } from "@/components/ui/Section";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { FocusRow } from "@/components/dashboard/TodaysFocusSection";
import type {
  DashboardUpcomingItem,
  FocusItem,
} from "@/lib/domain/dashboard-engine";
import { formatPaise } from "@/lib/money";
import type { FocusRuleId } from "@/types";

export type ActionInboxTab = "all" | "dues_renewals" | "approvals_ops";

const DUES_RENEWAL_RULES = new Set<FocusRuleId>([
  "collect_dues",
  "expiring_passes",
  "ended_not_renewed",
  "daily_closing_pending",
]);

function mapToneToBadge(tone: "ok" | "warn" | "bad" | "neutral"): BadgeVariant {
  if (tone === "ok") return "active";
  if (tone === "warn") return "expiring";
  if (tone === "bad") return "overdue";
  return "neutral";
}

export interface ActionInboxSectionProps {
  focusItems: FocusItem[];
  allFocusItems: FocusItem[];
  upcomingItems?: DashboardUpcomingItem[];
  pendingAdmissionsCount?: number;
  pendingRequestsCount?: number;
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
 * Unified Action Inbox merging Focus rules, Pending Approvals, and Upcoming
 * Renewals into a single deduplicated triage queue with inline actions.
 */
export function ActionInboxSection({
  focusItems,
  allFocusItems,
  upcomingItems = [],
  pendingAdmissionsCount = 0,
  pendingRequestsCount = 0,
  hasHiddenRules,
  openMenuRule,
  onToggleMenu,
  onRunAction,
  onSnoozeOrDismiss,
  onOpenSeeAll,
}: ActionInboxSectionProps) {
  const [activeTab, setActiveTab] = useState<ActionInboxTab>("all");

  const duesRenewalFocus = useMemo(
    () => allFocusItems.filter((f) => DUES_RENEWAL_RULES.has(f.rule)),
    [allFocusItems]
  );
  const approvalsOpsFocus = useMemo(
    () => allFocusItems.filter((f) => !DUES_RENEWAL_RULES.has(f.rule)),
    [allFocusItems]
  );

  const renewalUpcoming = useMemo(
    () =>
      upcomingItems.filter(
        (u) => u.kind === "EXPIRING" || u.kind === "RENEWAL_DUE"
      ),
    [upcomingItems]
  );
  const otherUpcoming = useMemo(
    () =>
      upcomingItems.filter(
        (u) => u.kind !== "EXPIRING" && u.kind !== "RENEWAL_DUE"
      ),
    [upcomingItems]
  );

  const approvalCount =
    (pendingAdmissionsCount > 0 ? 1 : 0) + (pendingRequestsCount > 0 ? 1 : 0);

  const totalOpenCount =
    allFocusItems.length + approvalCount + upcomingItems.length;
  const duesTabCount = duesRenewalFocus.length + renewalUpcoming.length;
  const opsTabCount =
    approvalsOpsFocus.length + approvalCount + otherUpcoming.length;

  const showSeeAll =
    allFocusItems.length > focusItems.length ||
    hasHiddenRules ||
    (activeTab === "all" && totalOpenCount > 5);

  const visibleFocus: FocusItem[] =
    activeTab === "all"
      ? focusItems
      : activeTab === "dues_renewals"
        ? duesRenewalFocus
        : approvalsOpsFocus;

  const showPendingAdmissions =
    pendingAdmissionsCount > 0 && activeTab !== "dues_renewals";
  const showPendingRequests =
    pendingRequestsCount > 0 && activeTab !== "dues_renewals";

  // In "All" tab, avoid duplicating expiring/renewal rows when focus already summarizes them,
  // unless there is spare space under the 5-row cap.
  const hasBatchExpiring = focusItems.some((f) => f.rule === "expiring_passes");
  const visibleUpcoming: DashboardUpcomingItem[] = useMemo(() => {
    if (activeTab === "dues_renewals") {
      return renewalUpcoming.slice(0, 5);
    }
    if (activeTab === "approvals_ops") {
      return otherUpcoming.slice(0, 5);
    }
    const maxSlots = Math.max(
      0,
      5 -
        visibleFocus.length -
        (showPendingAdmissions ? 1 : 0) -
        (showPendingRequests ? 1 : 0)
    );
    if (maxSlots === 0) return [];
    const pool = hasBatchExpiring
      ? upcomingItems.filter((u) => u.kind !== "EXPIRING")
      : upcomingItems;
    return pool.slice(0, maxSlots);
  }, [
    activeTab,
    renewalUpcoming,
    otherUpcoming,
    visibleFocus.length,
    showPendingAdmissions,
    showPendingRequests,
    hasBatchExpiring,
    upcomingItems,
  ]);

  const renderedCount =
    visibleFocus.length +
    (showPendingAdmissions ? 1 : 0) +
    (showPendingRequests ? 1 : 0) +
    visibleUpcoming.length;

  return (
    <section
      data-guide="dashboard-focus"
      aria-labelledby="focus-heading"
      aria-live="polite"
      className="space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2
            id="focus-heading"
            className="font-display text-section font-bold text-fg tracking-tight"
          >
            Action inbox
          </h2>
          {totalOpenCount > 0 && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-pill bg-sunken border border-line text-caption font-medium text-fg-2 tabular-nums">
              {totalOpenCount} open
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {showSeeAll && (
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={onOpenSeeAll}
              className="!min-h-11 lg:!min-h-9"
            >
              <span>See all</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </Button>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 overflow-x-auto pb-0.5">
        <SegmentedControl<ActionInboxTab>
          ariaLabel="Filter action inbox"
          variant="underline"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            {
              value: "all",
              label: totalOpenCount > 0 ? `All (${totalOpenCount})` : "All",
            },
            {
              value: "dues_renewals",
              label:
                duesTabCount > 0
                  ? `Dues & Renewals (${duesTabCount})`
                  : "Dues & Renewals",
            },
            {
              value: "approvals_ops",
              label:
                opsTabCount > 0
                  ? `Approvals & Ops (${opsTabCount})`
                  : "Approvals & Ops",
            },
          ]}
        />
      </div>

      {renderedCount === 0 ? (
        <Section variant="bleed" className="sm:shadow-sm">
          <div className="py-5 px-4 sm:px-5 flex items-center justify-between gap-3 bg-surface">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-tag bg-ok-bg border border-ok/15 text-ok flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
              </div>
              <div>
                <p className="text-row font-semibold text-fg">All caught up</p>
                <p className="text-caption text-fg-3">
                  {activeTab === "all"
                    ? "Nothing urgent needs your attention right now."
                    : activeTab === "dues_renewals"
                      ? "No overdue fees or upcoming pass renewals in queue."
                      : "No pending enrollments, student requests, or ops alerts."}
                </p>
              </div>
            </div>
            {activeTab !== "all" && totalOpenCount > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setActiveTab("all")}
              >
                View all
              </Button>
            )}
          </div>
        </Section>
      ) : (
        <div className="-mx-3.5 sm:mx-0 bg-surface border-y sm:border border-line sm:rounded-card sm:shadow-sm divide-y divide-line overflow-hidden">
          {showPendingAdmissions && (
            <Link
              href="/admissions"
              className="group px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 bg-surface hover:bg-sunken/50 transition-colors"
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div
                  aria-hidden="true"
                  className="relative w-9 h-9 rounded-tag bg-warn-bg border border-warn/20 text-warn flex items-center justify-center shrink-0 mt-0.5"
                >
                  <ClipboardCheck className="w-4 h-4" strokeWidth={1.75} />
                  <GuidingDot tone="amber" size="xs" placement="top-right" ringSurface="surface" pulse />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-secondary sm:text-row font-semibold text-fg tabular-nums leading-snug">
                    {pendingAdmissionsCount}{" "}
                    {pendingAdmissionsCount === 1
                      ? "self-enrollment waiting for confirmation"
                      : "self-enrollments waiting for confirmation"}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-caption text-fg-3">
                    <span className="font-medium text-fg-2">
                      Enrollments queue
                    </span>
                    <Badge variant="expiring" appearance="inline">
                      Review
                    </Badge>
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-caption font-semibold text-accent shrink-0">
                <span>Review</span>
                <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
              </span>
            </Link>
          )}

          {showPendingRequests && (
            <Link
              href="/requests"
              className="group px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 bg-surface hover:bg-sunken/50 transition-colors"
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div
                  aria-hidden="true"
                  className="relative w-9 h-9 rounded-tag bg-sunken border border-line text-fg-2 flex items-center justify-center shrink-0 mt-0.5"
                >
                  <Smartphone className="w-4 h-4" strokeWidth={1.75} />
                  <GuidingDot tone="amber" size="xs" placement="top-right" ringSurface="surface" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-secondary sm:text-row font-semibold text-fg tabular-nums leading-snug">
                    {pendingRequestsCount}{" "}
                    {pendingRequestsCount === 1
                      ? "student portal request awaiting reply"
                      : "student portal requests awaiting reply"}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-caption text-fg-3">
                    <span className="font-medium text-fg-2">
                      Student requests
                    </span>
                    <Badge variant="neutral" appearance="inline">
                      Pending
                    </Badge>
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-caption font-semibold text-fg group-hover:text-accent shrink-0">
                <span>Open</span>
                <ChevronRight className="w-3.5 h-3.5 text-fg-3" strokeWidth={1.75} />
              </span>
            </Link>
          )}

          {visibleFocus.map((item, idx) => (
            <FocusRow
              key={item.rule}
              item={item}
              isPrimary={idx === 0 && !showPendingAdmissions}
              isMenuOpen={openMenuRule === item.rule}
              menuPlacement={
                visibleFocus.length > 1 && idx >= visibleFocus.length - 1
                  ? "top"
                  : "bottom"
              }
              onToggleMenu={onToggleMenu}
              onRunAction={onRunAction}
              onSnoozeOrDismiss={onSnoozeOrDismiss}
            />
          ))}

          {visibleUpcoming.map((item) => (
            <Link
              key={item.id}
              href={item.link}
              className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 bg-surface hover:bg-sunken/50 transition-colors"
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div
                  aria-hidden="true"
                  className="w-9 h-9 rounded-tag bg-sunken border border-line text-fg-2 flex items-center justify-center shrink-0 mt-0.5"
                >
                  <CalendarClock className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-secondary sm:text-row font-semibold text-fg truncate">
                    {item.title}
                  </p>
                  <div className="text-caption text-fg-3 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                    <span className="truncate">{item.subtitle}</span>
                    {typeof item.duePaise === "number" && item.duePaise > 0 && (
                      <span className="font-semibold text-bad tabular-nums">
                        Due {formatPaise(item.duePaise)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <Badge variant={mapToneToBadge(item.tone)}>
                {item.badgeLabel}
              </Badge>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
