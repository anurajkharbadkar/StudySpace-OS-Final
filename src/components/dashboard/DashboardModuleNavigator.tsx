"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bell,
  Cake,
  CalendarClock,
  CalendarX2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Grid3X3,
  IndianRupee,
  Lock,
  LockOpen,
  PhoneCall,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { formatPaise, formatWholeRupees } from "@/lib/money";
import type { PermissionAction } from "@/lib/auth/permissions";
import type {
  DashboardModuleStats,
  DashboardTrendPoint,
} from "@/lib/domain/dashboard-engine";
import type { TenantModulesConfig } from "@/lib/domain/workspace-modules";
import type { DashboardRange } from "@/types";

export interface DashboardModuleNavigatorProps {
  stats: DashboardModuleStats;
  range: DashboardRange;
  canViewFinancials: boolean;
  canModifySettings: boolean;
  modules?: Partial<TenantModulesConfig>;
  hasPermission: (perm: PermissionAction) => boolean;
  locale: string;
  navLabels: {
    home: string;
    members: string;
    seats: string;
    attendance: string;
    money: string;
    reports: string;
    settings: string;
  };
  onlyNeedsAction: boolean;
  onResetFilter?: () => void;
  trendPoints?: DashboardTrendPoint[];
}

type CardTone = "default" | "ok" | "warn" | "bad" | "accent";

type CardVisual =
  | { kind: "donut"; percent: number }
  | { kind: "seat_dots"; occupied: number; total: number }
  | { kind: "bars"; values: number[] }
  | { kind: "area"; values: number[] }
  | { kind: "status_seal"; label: string }
  | { kind: "timeline_window"; activeStep: 0 | 1 | 2 }
  | { kind: "queue_pips"; count: number }
  | { kind: "funnel" }
  | { kind: "severity_bars"; count: number; total: number };

interface RichDashboardCard {
  id: string;
  label: string;
  value: string;
  valueSuffix?: string;
  caption: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  tone: CardTone;
  attentionDot?: "red" | "amber" | "teal";
  needsAction: boolean;
  visual?: CardVisual;
}

function formatMoneyMetric(paise: number): string {
  const rounded = Math.round(paise);
  if (rounded === 0) return formatWholeRupees(0);
  if (Math.abs(rounded) % 100 === 0) return formatWholeRupees(rounded);
  return formatPaise(rounded);
}

/**
 * Counts actionable cards so the "Needs action (N)" filter badge matches
 * the filtered view one-for-one.
 */
export function countAttentionTiles(params: {
  stats: DashboardModuleStats;
  canViewFinancials: boolean;
  hasPermission: (perm: PermissionAction) => boolean;
  modules?: Partial<TenantModulesConfig>;
}): number {
  const { stats, canViewFinancials, hasPermission, modules } = params;
  const modOn = (k: keyof TenantModulesConfig) => modules?.[k] !== false;
  let count = 0;

  if (stats.students.expiredCount > 0) count += 1;
  if (stats.students.expiring1to3Count > 0) count += 1;
  if (stats.students.expiring4to7Count > 0) count += 1;
  if (hasPermission("ADMISSION_CREATE") && (stats.admissions?.pendingCount ?? 0) > 0) {
    count += 1;
  }

  if (canViewFinancials && (stats.payments?.duesTotalPaise ?? 0) > 0) count += 1;
  if (stats.dailyClosing.closingPending) count += 1;

  if (modOn("attendance") && (stats.attendance?.overstayCount ?? 0) > 0) count += 1;
  if (
    modOn("leads") &&
    hasPermission("LEAD_VIEW") &&
    ((stats.leads?.dueCount ?? 0) > 0 || (stats.leads?.uncontactedCount ?? 0) > 0)
  ) {
    count += 1;
  }

  return count;
}

const VALUE_TONE_CLASSES: Record<CardTone, string> = {
  default: "text-fg",
  accent: "text-fg",
  ok: "text-ok",
  warn: "text-warn",
  bad: "text-bad",
};

const ACCENT_FILL_CLASSES: Record<CardTone, string> = {
  default: "bg-line-strong",
  accent: "bg-accent",
  ok: "bg-ok-dot",
  warn: "bg-warn-dot",
  bad: "bg-bad-dot",
};

const STROKE_VAR_BY_TONE: Record<CardTone, string> = {
  default: "var(--ink-3)",
  accent: "var(--accent)",
  ok: "var(--ok)",
  warn: "var(--warn)",
  bad: "var(--bad)",
};

export function DashboardModuleNavigator({
  stats,
  range,
  canViewFinancials,
  modules,
  hasPermission,
  onlyNeedsAction,
  onResetFilter,
  trendPoints,
}: DashboardModuleNavigatorProps) {
  const modOn = (k: keyof TenantModulesConfig) => modules?.[k] !== false;
  const rangeWord = range === "30d" ? "30-Day" : range === "7d" ? "7-Day" : "Today";
  const attendanceOn = modOn("attendance") && Boolean(stats.attendance);

  const spark7Collection = useMemo(
    () =>
      (trendPoints ?? [])
        .slice(-7)
        .map((pt) => Math.max(0, pt.collectionPaise ?? 0)),
    [trendPoints]
  );

  const spark7Attendance = useMemo(
    () =>
      (trendPoints ?? [])
        .slice(-7)
        .map((pt) => Math.max(0, pt.attendanceCount ?? 0)),
    [trendPoints]
  );

  const cards = useMemo<RichDashboardCard[]>(() => {
    const totalStudents = Math.max(1, stats.students.totalCount);
    const activeRatio = Math.min(
      100,
      Math.round((stats.students.activeCount / totalStudents) * 100)
    );

    const items: RichDashboardCard[] = [
      {
        id: "live-members",
        label: "Live Members",
        value: `${stats.students.activeCount}`,
        caption: `${stats.students.totalCount} total`,
        href: "/students",
        icon: Users,
        tone: "accent",
        needsAction: false,
        visual: {
          kind: "donut",
          percent: stats.students.totalCount > 0 ? activeRatio : 0,
        },
      },
      {
        id: "occupied-seats",
        label: "Occupied Seats",
        value: `${stats.seats.occupiedCount}`,
        valueSuffix: `/${stats.seats.totalCount}`,
        caption: `${stats.seats.occupancyPercent}% full`,
        href: "/seats?status=OCCUPIED",
        icon: Grid3X3,
        tone: stats.seats.occupancyPercent >= 75 ? "ok" : "accent",
        needsAction: false,
        visual: {
          kind: "seat_dots",
          occupied: stats.seats.occupiedCount,
          total: stats.seats.totalCount,
        },
      },
    ];

    if (canViewFinancials && stats.payments) {
      const collectionPaise = stats.payments.collectionByRangePaise[range];
      items.push({
        id: "period-collection",
        label: `${rangeWord} Collection`,
        value: formatMoneyMetric(collectionPaise),
        caption: `${stats.payments.currentMonthLabel} ${formatMoneyMetric(
          stats.payments.currentMonthPaise
        )}`,
        href: "/payments",
        icon: IndianRupee,
        tone: collectionPaise > 0 ? "ok" : "accent",
        needsAction: false,
        visual: { kind: "bars", values: spark7Collection },
      });

      const duePaise = stats.payments.duesTotalPaise;
      const duesCount = stats.payments.duesAccountCount ?? stats.students.duesAccountCount;
      items.push({
        id: "due-amount",
        label: "Due Amount",
        value: formatMoneyMetric(duePaise),
        caption:
          duePaise > 0
            ? `${duesCount} ${duesCount === 1 ? "due" : "dues"}`
            : "Cleared",
        href: duePaise > 0 ? "/students?tab=dues&guide=dues" : "/students?tab=dues",
        icon: duePaise > 0 ? Wallet : CheckCircle2,
        tone: duePaise > 0 ? "bad" : "ok",
        attentionDot: duePaise > 0 ? "red" : undefined,
        needsAction: duePaise > 0,
      });
    } else {
      items.push({
        id: "fee-desk",
        label: "Fee Desk",
        value: "Collect",
        caption: "Receipts & passes",
        href: "/payments",
        icon: IndianRupee,
        tone: "accent",
        needsAction: false,
      });
    }

    if (attendanceOn) {
      const inside = stats.attendance!.insideCount;
      const overstay = stats.attendance!.overstayCount;
      items.push({
        id: "today-checkin",
        label: "Today Check-in",
        value: `${stats.attendance!.todayCheckInsCount}`,
        caption: overstay > 0 ? `${overstay} overstay` : `${inside} inside`,
        href: overstay > 0 ? "/attendance?filter=overstay&guide=overstay" : "/attendance",
        icon: UserCheck,
        tone: overstay > 0 ? "bad" : inside > 0 ? "ok" : "accent",
        attentionDot: overstay > 0 ? "red" : undefined,
        needsAction: overstay > 0,
        visual: { kind: "area", values: spark7Attendance },
      });
    }

    const closingPending = Boolean(stats.dailyClosing.closingPending);
    const isClosed = stats.dailyClosing.isRegisterClosed;
    items.push({
      id: "daily-closing",
      label: "Daily Closing",
      value: isClosed ? "Closed" : "Open",
      caption: closingPending ? "Close today" : "Register",
      href: "/payments/closings",
      icon: isClosed ? Lock : LockOpen,
      tone: isClosed ? "ok" : closingPending ? "warn" : "default",
      attentionDot: closingPending ? "amber" : undefined,
      needsAction: closingPending,
    });

    if (stats.students.expiredCount > 0) {
      items.push({
        id: "expired-memberships",
        label: "Expired Memberships",
        value: `${stats.students.expiredCount}`,
        caption: "Renew due",
        href: "/students?filter=expired&guide=expired",
        icon: CalendarX2,
        tone: "bad",
        attentionDot: "red",
        needsAction: true,
      });
    }

    if (stats.students.expiring1to3Count > 0) {
      items.push({
        id: "expiring-1-3",
        label: "Expiring 1-3 Days",
        value: `${stats.students.expiring1to3Count}`,
        caption: "Due soon",
        href: "/students?filter=expiring_1_3&guide=expiring_1_3",
        icon: CalendarClock,
        tone: "bad",
        attentionDot: "red",
        needsAction: true,
      });
    }

    if (stats.students.expiring4to7Count > 0) {
      items.push({
        id: "expiring-4-7",
        label: "Expiring 4-7 Days",
        value: `${stats.students.expiring4to7Count}`,
        caption: "Remind",
        href: "/students?filter=expiring_4_7&guide=expiring_4_7",
        icon: Clock,
        tone: "warn",
        attentionDot: "amber",
        needsAction: true,
      });
    }

    if (stats.students.expiring8to15Count > 0) {
      items.push({
        id: "expiring-8-15",
        label: "Expiring 8-15 Days",
        value: `${stats.students.expiring8to15Count}`,
        caption: "Upcoming",
        href: "/students?filter=expiring_8_15&guide=expiring_8_15",
        icon: Clock,
        tone: "default",
        needsAction: false,
      });
    }

    if (hasPermission("ADMISSION_CREATE") && (stats.admissions?.pendingCount ?? 0) > 0) {
      items.push({
        id: "pending-admissions",
        label: "Pending Enrollments",
        value: `${stats.admissions!.pendingCount}`,
        caption: "Verify seat",
        href: "/admissions?filter=PENDING&guide=PENDING",
        icon: ClipboardCheck,
        tone: "warn",
        attentionDot: "amber",
        needsAction: true,
      });
    }

    if (modOn("leads") && hasPermission("LEAD_VIEW") && stats.leads) {
      const followupsTotal = stats.leads.dueCount + stats.leads.uncontactedCount;
      if (followupsTotal > 0) {
        items.push({
          id: "today-followup",
          label: "Today Followup",
          value: `${followupsTotal}`,
          caption:
            stats.leads.uncontactedCount > 0
              ? `${stats.leads.uncontactedCount} pending`
              : "Due today",
          href:
            stats.leads.uncontactedCount > 0
              ? "/leads?filter=uncontacted&guide=uncontacted"
              : "/leads?filter=due_now&guide=due_now",
          icon: PhoneCall,
          tone: stats.leads.uncontactedCount > 0 ? "bad" : "warn",
          attentionDot: stats.leads.uncontactedCount > 0 ? "red" : "amber",
          needsAction: true,
        });
      }
      if (stats.leads.openCount > 0) {
        items.push({
          id: "total-enquiry",
          label: "Total Enquiry",
          value: `${stats.leads.openCount}`,
          caption: "Pipeline",
          href: "/leads",
          icon: UserPlus,
          tone: "accent",
          needsAction: false,
        });
      }
    }

    if (modOn("expenses") && canViewFinancials && stats.expenses) {
      const exp = stats.expenses.expensesByRangePaise[range];
      if (exp > 0) {
        items.push({
          id: "period-expense",
          label: `${rangeWord} Expense`,
          value: formatMoneyMetric(exp),
          caption: `${stats.expenses.countByRange[range]} entries`,
          href: "/expenses",
          icon: Wallet,
          tone: "default",
          needsAction: false,
        });
      }
    }

    if (modOn("notices") && (stats.notices?.todayRemindersCount ?? 0) > 0) {
      items.push({
        id: "today-reminder",
        label: "Today Reminder",
        value: `${stats.notices!.todayRemindersCount}`,
        caption: "Sent today",
        href: "/students?tab=dues",
        icon: Bell,
        tone: "accent",
        needsAction: false,
      });
    }

    if (stats.students.todayBirthdaysCount > 0) {
      items.push({
        id: "today-birthdays",
        label: "Today Birthdays",
        value: `${stats.students.todayBirthdaysCount}`,
        caption: "Celebrating",
        href: "/students",
        icon: Cake,
        tone: "ok",
        needsAction: false,
      });
    }

    if (stats.reports && items.length % 4 !== 0 && items.length < 12) {
      items.push({
        id: "renewal-rate",
        label: "Renewal Rate",
        value: `${stats.reports.renewalRatePercent}%`,
        caption: "Within 7 days",
        href: "/reports",
        icon: TrendingUp,
        tone: stats.reports.renewalRatePercent >= 60 ? "ok" : "accent",
        needsAction: false,
        visual: { kind: "donut", percent: stats.reports.renewalRatePercent },
      });
    }

    return items;
  }, [
    stats,
    range,
    rangeWord,
    canViewFinancials,
    attendanceOn,
    hasPermission,
    modules,
    spark7Collection,
    spark7Attendance,
  ]);

  const visibleCards = useMemo(
    () => (onlyNeedsAction ? cards.filter((c) => c.needsAction) : cards),
    [cards, onlyNeedsAction]
  );

  if (onlyNeedsAction && visibleCards.length === 0) {
    return (
      <div data-testid="dashboard-module-navigator">
        <Section variant="card" className="p-6 sm:p-8 text-center space-y-2.5">
          <p className="text-row font-semibold text-fg">
            Everything is caught up across your library
          </p>
          <p className="text-caption text-fg-3">
            No expired memberships, expiring passes, dues, overstays, or follow-ups right now.
          </p>
          {onResetFilter && (
            <div className="pt-1">
              <Button variant="secondary" size="sm" onClick={onResetFilter}>
                Show all cards
              </Button>
            </div>
          )}
        </Section>
      </div>
    );
  }

  return (
    <div data-testid="dashboard-module-navigator">
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-3.5">
        {visibleCards.map((card) => (
          <RichKpiCard key={card.id} card={card} />
        ))}
      </div>
    </div>
  );
}

function CardMicroVisual({
  visual,
  tone,
}: {
  visual: CardVisual;
  tone: CardTone;
}) {
  const strokeColor = STROKE_VAR_BY_TONE[tone];
  const fillBg = ACCENT_FILL_CLASSES[tone];

  if (visual.kind === "donut") {
    const size = 28;
    const stroke = 3.5;
    const r = (size - stroke) / 2;
    const circ = 2 * Math.PI * r;
    const pct = Math.max(0, Math.min(100, visual.percent));
    const dash = pct > 0 ? Math.max(3, (pct / 100) * circ) : 0;

    return (
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden="true"
        className="-rotate-90 shrink-0 hidden lg:block"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--sunken)"
          strokeWidth={stroke}
        />
        {dash > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={strokeColor}
            strokeWidth={stroke}
            strokeDasharray={`${dash} ${circ}`}
            strokeLinecap="round"
          />
        )}
      </svg>
    );
  }

  if (visual.kind === "seat_dots") {
    const totalCells = 12;
    const safeTotal = Math.max(1, visual.total);
    const litCount =
      visual.occupied > 0
        ? Math.max(1, Math.min(totalCells, Math.round((visual.occupied / safeTotal) * totalCells)))
        : 0;
    return (
      <div
        aria-hidden="true"
        className="hidden lg:grid grid-cols-4 gap-0.5 shrink-0"
      >
        {Array.from({ length: totalCells }).map((_, i) => (
          <span
            key={i}
            className={`w-1.5 h-1.5 rounded-seat-sm ${
              i < litCount ? fillBg : "bg-sunken"
            }`}
          />
        ))}
      </div>
    );
  }

  if (visual.kind === "bars") {
    const vals = visual.values.length > 0 ? visual.values : [0, 0, 0, 0, 0, 0, 0];
    const maxV = Math.max(...vals, 1);
    return (
      <div aria-hidden="true" className="hidden lg:flex items-end gap-0.5 h-6 shrink-0">
        {vals.map((v, i) => {
          const pct = v > 0 ? Math.max(22, Math.round((v / maxV) * 100)) : 14;
          return (
            <span
              key={i}
              className={`w-1 rounded-pill ${v > 0 ? fillBg : "bg-sunken"}`}
              style={{ height: `${pct}%` }}
            />
          );
        })}
      </div>
    );
  }

  if (visual.kind === "area") {
    const vals = visual.values.length > 0 ? visual.values : [0, 0, 0, 0, 0, 0, 0];
    const maxV = Math.max(...vals, 1);
    const w = 44;
    const h = 22;
    const pts = vals.map((v, idx) => {
      const x = vals.length > 1 ? (idx / (vals.length - 1)) * w : w / 2;
      const y = h - 3 - (v / maxV) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const d = `M${pts.join(" L")}`;
    const areaD = `${d} L${w},${h} L0,${h} Z`;
    return (
      <svg
        width={w}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        aria-hidden="true"
        className="hidden lg:block shrink-0"
      >
        <path d={areaD} fill={strokeColor} fillOpacity="0.16" />
        <path
          d={d}
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (visual.kind === "timeline_window") {
    return (
      <div aria-hidden="true" className="hidden lg:flex items-center gap-1 shrink-0">
        {[0, 1, 2].map((step) => {
          const active = step === visual.activeStep;
          return (
            <span
              key={step}
              className={`h-2 rounded-pill ${
                active ? `w-3.5 ${fillBg}` : "w-1.5 bg-sunken"
              }`}
            />
          );
        })}
      </div>
    );
  }

  if (visual.kind === "queue_pips") {
    const shown = Math.min(5, Math.max(1, visual.count));
    return (
      <div aria-hidden="true" className="hidden lg:flex items-center gap-1 shrink-0">
        {Array.from({ length: shown }).map((_, i) => (
          <span key={i} className={`w-1.5 h-1.5 rounded-full ${fillBg}`} />
        ))}
      </div>
    );
  }

  if (visual.kind === "funnel") {
    return (
      <div aria-hidden="true" className="hidden lg:flex flex-col items-end gap-0.5 shrink-0">
        <span className="w-6 h-1 rounded-pill bg-accent/35" />
        <span className="w-4 h-1 rounded-pill bg-accent/65" />
        <span className="w-2.5 h-1 rounded-pill bg-accent" />
      </div>
    );
  }

  if (visual.kind === "severity_bars") {
    const blocks = 5;
    const ratio = visual.total > 0 ? visual.count / visual.total : 0;
    const lit = Math.max(1, Math.min(blocks, Math.ceil(ratio * blocks)));
    return (
      <div aria-hidden="true" className="hidden lg:flex items-end gap-0.5 h-5 shrink-0">
        {Array.from({ length: blocks }).map((_, i) => (
          <span
            key={i}
            className={`w-1 rounded-pill ${i < lit ? fillBg : "bg-sunken"}`}
            style={{ height: `${36 + i * 16}%` }}
          />
        ))}
      </div>
    );
  }

  // status_seal
  const pillTone =
    tone === "ok"
      ? "bg-ok-bg text-ok"
      : tone === "warn"
      ? "bg-warn-bg text-warn"
      : tone === "bad"
      ? "bg-bad-bg text-bad"
      : "bg-sunken text-fg-2";

  return (
    <span
      aria-hidden="true"
      className={`hidden lg:inline-flex items-center px-2 py-0.5 rounded-pill text-overline font-semibold shrink-0 ${pillTone}`}
    >
      {visual.label}
    </span>
  );
}

function RichKpiCard({ card }: { card: RichDashboardCard }) {
  const Icon = card.icon;

  return (
    <Link
      href={card.href}
      className="group relative bg-surface rounded-tile sm:rounded-card border border-line hover:border-line-strong hover:bg-sunken/25 transition-colors duration-[150ms] p-2.5 sm:p-3 lg:p-3.5 flex flex-col items-center text-center sm:flex-row sm:items-center sm:text-left gap-2 sm:gap-2.5 lg:gap-3 min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-page"
    >
      {/* Centered Icon Tile on Mobile; Left Accent Block on Tablet/Desktop */}
      <div
        aria-hidden="true"
        className="w-8 h-8 sm:w-auto sm:h-auto sm:p-2 xl:p-2.5 rounded-tag sm:rounded-tile bg-accent-soft text-accent flex items-center justify-center shrink-0"
      >
        <Icon className="w-4 h-4 sm:w-5 sm:h-5 xl:w-6 xl:h-6" strokeWidth={1.75} />
      </div>

      {/* Content Stack */}
      <div className="w-full sm:w-auto flex-1 min-w-0 flex flex-col justify-between gap-1.5 sm:py-0.5">
        <div className="flex items-start justify-center sm:justify-between gap-1.5">
          <span className="text-overline sm:text-caption font-medium text-fg-2 leading-snug">
            {card.label}
          </span>
          <ArrowUpRight
            aria-hidden="true"
            className="hidden lg:block w-3.5 h-3.5 text-fg-3 opacity-0 group-hover:opacity-100 group-hover:text-accent transition-opacity shrink-0 mt-0.5"
            strokeWidth={1.75}
          />
        </div>

        <div className="mt-auto space-y-1">
          <div className="flex items-end justify-center sm:justify-between gap-2 min-w-0">
            <p
              className={`font-display text-row sm:text-section xl:text-price font-semibold tabular-nums tracking-tight leading-none ${VALUE_TONE_CLASSES[card.tone]}`}
            >
              {card.value}
              {card.valueSuffix && (
                <span className="text-overline sm:text-caption font-normal text-fg-3 ml-0.5 sm:ml-1">
                  {card.valueSuffix}
                </span>
              )}
            </p>

            {card.visual && <CardMicroVisual visual={card.visual} tone={card.tone} />}
          </div>

          <p className="text-overline sm:text-caption text-fg-3 leading-tight truncate">
            {card.caption}
          </p>
        </div>
      </div>
    </Link>
  );
}
