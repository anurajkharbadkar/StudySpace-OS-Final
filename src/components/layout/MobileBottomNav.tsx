"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Banknote,
  CheckSquare,
  ChevronRight,
  CreditCard,
  Grid3X3,
  LayoutDashboard,
  Menu,
  Plus,
  Settings,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { GuidingDot, type GuidingDotTone } from "@/components/ui/GuidingDot";
import { Section } from "@/components/ui/Section";
import { useLanguage } from "@/context/LanguageContext";
import { useStudySpace } from "@/context/StudySpaceContext";

interface QuickActionItem {
  id: string;
  label: string;
  description: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

export function MobileBottomNav({
  onMoreClick,
}: {
  onMoreClick?: () => void;
}) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const {
    sessionUser,
    isAuthReady,
    modules,
    hasUserPermission,
    studentsNeedsActionCount = 0,
    expiringMembershipsCount = 0,
    duesOutstandingCount = 0,
    pendingAdmissionsCount = 0,
    overstaysCount = 0,
    leadsDueCount = 0,
    waitingWaitlistCount = 0,
    pendingRequestsCount = 0,
    openHelpdeskCount = 0,
  } = useStudySpace();
  const authReady = isAuthReady !== false;
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);

  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";

  const quickActions = useMemo<QuickActionItem[]>(() => {
    if (isPlatformAdmin) return [];
    const canPerm = (perm: Parameters<typeof hasUserPermission>[0]) =>
      typeof hasUserPermission === "function" ? hasUserPermission(perm) : true;
    const modOn = (key: keyof NonNullable<typeof modules>) =>
      modules?.[key] !== false;

    const list: QuickActionItem[] = [];
    if (canPerm("ADMISSION_CREATE")) {
      list.push({
        id: "new_admission",
        label: "New Enrollment",
        description: "Enroll a student and assign a seat or shift",
        href: "/admissions/new",
        icon: Plus,
      });
    }
    if (canPerm("PAYMENT_COLLECT")) {
      list.push({
        id: "collect_dues",
        label: "Collect Dues",
        description: "Record fee payments and settle pending dues",
        href: "/students?tab=dues",
        icon: CreditCard,
      });
    }
    if (modOn("expenses") && (canPerm("EXPENSE_CREATE") || canPerm("REPORTS_FINANCIAL_VIEW"))) {
      list.push({
        id: "record_expense",
        label: "Record Expense",
        description: "Log utility bills and petty cash spend",
        href: "/expenses",
        icon: Wallet,
      });
    }
    if (modOn("attendance")) {
      list.push({
        id: "check_in",
        label: "Gate Check-In",
        description: "Gate check-ins, check-outs, and inside list",
        href: "/attendance",
        icon: CheckSquare,
      });
    }
    if (modOn("leads") && canPerm("LEAD_VIEW")) {
      list.push({
        id: "add_lead",
        label: "Add Enquiry",
        description: "Log a walk-in enquiry and follow-up",
        href: "/leads?quickAdd=1",
        icon: UserPlus,
      });
    }
    list.push({
      id: "daily_closing",
      label: "Daily Cash Closing",
      description: "Reconcile end-of-day drawer cash counts",
      href: "/payments/closings",
      icon: Banknote,
    });
    return list;
  }, [isPlatformAdmin, modules, hasUserPermission]);

  const studentsTabDotTone: GuidingDotTone | undefined =
    studentsNeedsActionCount > 0
      ? "red"
      : expiringMembershipsCount > 0
        ? "amber"
        : undefined;

  const moreHasRed = overstaysCount > 0 || duesOutstandingCount > 0;
  const moreHasAmber =
    pendingAdmissionsCount > 0 ||
    leadsDueCount > 0 ||
    waitingWaitlistCount > 0 ||
    pendingRequestsCount > 0 ||
    openHelpdeskCount > 0;
  const moreTabDotTone: GuidingDotTone | undefined = !isPlatformAdmin
    ? moreHasRed
      ? "red"
      : moreHasAmber
        ? "amber"
        : undefined
    : undefined;

  const leftTabs = isPlatformAdmin
    ? [
        { label: "Console", href: "/admin", icon: ShieldCheck },
        { label: "Settings", href: "/settings", icon: Settings },
      ]
    : [
        { label: t.nav.home, href: "/dashboard", icon: LayoutDashboard },
        {
          label: t.nav.members,
          href: "/students",
          icon: Users,
          dotTone: studentsTabDotTone,
        },
      ];

  const rightTabs = isPlatformAdmin
    ? []
    : [{ label: t.nav.seats, href: "/seats", icon: Grid3X3 }];

  const allTabHrefs = [...leftTabs, ...rightTabs].map((tab) => tab.href);
  const isMoreActive =
    pathname.startsWith("/more") ||
    (authReady && !allTabHrefs.some((href) => pathname.startsWith(href)));

  const renderTabLink = (tab: {
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    dotTone?: GuidingDotTone;
  }) => {
    const Icon = tab.icon;
    const isActive = pathname.startsWith(tab.href);
    const guideAttr =
      tab.href === "/seats"
        ? "nav-seats"
        : tab.href === "/students"
          ? "nav-students"
          : undefined;

    return (
      <Link
        key={tab.href}
        href={tab.href}
        data-guide={guideAttr}
        aria-current={isActive ? "page" : undefined}
        className={`relative min-h-[44px] h-[50px] min-w-[44px] flex-1 max-w-[84px] flex flex-col items-center justify-center gap-0.5 px-1 py-0.5 rounded-control text-tab font-semibold transition-colors duration-[120ms] ${
          isActive
            ? "bg-accent-soft text-accent"
            : "text-ink-3 hover:text-ink"
        }`}
      >
        <span className="relative inline-flex">
          <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
          {tab.dotTone && (
            <GuidingDot
              tone={tab.dotTone}
              size="xs"
              placement="top-right"
              ringSurface="surface"
              className="-right-1"
            />
          )}
        </span>
        <span className="truncate max-w-full">{tab.label}</span>
      </Link>
    );
  };

  return (
    <>
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-surface border-t border-line px-1.5 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] flex items-center justify-around gap-0.5"
      >
        {!authReady ? (
          [0, 1].map((slot) => (
            <div
              key={slot}
              aria-hidden="true"
              className="min-h-[44px] h-[50px] min-w-[44px] flex-1 max-w-[84px] flex flex-col items-center justify-center gap-1 px-1 py-1"
            >
              <span className="w-4 h-4 rounded-tag bg-sunken animate-pulse" />
              <span className="w-9 h-2 rounded-tag bg-sunken animate-pulse" />
            </div>
          ))
        ) : (
          <>
            {leftTabs.map(renderTabLink)}

            {!isPlatformAdmin && (
              <div className="relative min-h-[44px] h-[50px] min-w-[44px] flex-1 max-w-[84px] flex flex-col items-center justify-end pb-2">
                <Button
                  type="button"
                  variant="primary"
                  size="icon"
                  onClick={() => setQuickActionsOpen((prev) => !prev)}
                  aria-label="Quick actions"
                  aria-expanded={quickActionsOpen}
                  className="!min-h-[44px] !min-w-[44px] !w-12 !h-12 !p-0 !rounded-pill -mt-6 bg-gradient-to-b from-accent to-accent-hover shadow-lift ring-4 ring-surface border border-on-accent/15 hover:brightness-105 active:scale-95 transition-all duration-[150ms]"
                >
                  <Plus
                    className={`w-6 h-6 shrink-0 transition-transform duration-[180ms] ${
                      quickActionsOpen ? "rotate-45" : ""
                    }`}
                    strokeWidth={2.4}
                  />
                </Button>
                <span className="text-tab font-semibold text-accent leading-tight mt-0.5">
                  Actions
                </span>
              </div>
            )}

            {rightTabs.map(renderTabLink)}
          </>
        )}

        <Link
          href="/more"
          onClick={() => onMoreClick?.()}
          aria-label="More navigation options"
          aria-current={isMoreActive ? "page" : undefined}
          className={`relative min-h-[44px] h-[50px] min-w-[44px] flex-1 max-w-[84px] flex flex-col items-center justify-center gap-0.5 px-1 py-0.5 rounded-control text-tab font-semibold transition-colors duration-[120ms] ${
            isMoreActive ? "bg-accent-soft text-accent" : "text-ink-3 hover:text-ink"
          }`}
        >
          <span className="relative inline-flex">
            <Menu className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
            {moreTabDotTone && (
              <GuidingDot
                tone={moreTabDotTone}
                size="xs"
                placement="top-right"
                ringSurface="surface"
                className="-right-1"
              />
            )}
          </span>
          <span className="truncate max-w-full">{t.nav.more}</span>
        </Link>
      </nav>

      <Drawer
        isOpen={quickActionsOpen}
        onClose={() => setQuickActionsOpen(false)}
        title="Quick actions"
        subtitle="Common front-desk shortcuts"
      >
        <Section variant="list" className="divide-y divide-line overflow-hidden">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.id}
                href={action.href}
                onClick={() => setQuickActionsOpen(false)}
                className="min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-sunken active:bg-sunken transition-colors duration-[120ms]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-control bg-accent-soft text-accent flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" strokeWidth={1.85} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-row font-semibold text-fg truncate">
                      {action.label}
                    </p>
                    <p className="text-caption text-fg-3 truncate">
                      {action.description}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-fg-3 shrink-0" />
              </Link>
            );
          })}
        </Section>
      </Drawer>
    </>
  );
}
