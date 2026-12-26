"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Grid3X3,
  CreditCard,
  ShieldCheck,
  Settings,
  Menu,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useStudySpace } from "@/context/StudySpaceContext";

export function MobileBottomNav({
  onMoreClick,
}: {
  onMoreClick?: () => void;
}) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const { sessionUser, isAuthReady, duesOutstandingCount } = useStudySpace();
  const authReady = isAuthReady !== false;
  const overdueMoneyCount = Number(duesOutstandingCount ?? 0);

  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";

  const tabs = isPlatformAdmin
    ? [
        { label: "Console", href: "/admin", icon: ShieldCheck },
        { label: "Settings", href: "/settings", icon: Settings },
      ]
    : [
        { label: t.nav.home, href: "/dashboard", icon: LayoutDashboard },
        { label: t.nav.members, href: "/students", icon: Users },
        { label: t.nav.seats, href: "/seats", icon: Grid3X3 },
        { label: t.nav.money, href: "/payments", icon: CreditCard },
      ];

  const isMoreActive =
    pathname.startsWith("/more") ||
    (authReady && !tabs.some((tab) => pathname.startsWith(tab.href)));

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-surface border-t border-line px-1.5 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] flex items-center justify-around gap-0.5"
    >
      {!authReady
        ? [0, 1].map((slot) => (
            <div
              key={slot}
              aria-hidden="true"
              className="min-h-[44px] h-[50px] min-w-[44px] flex-1 max-w-[84px] flex flex-col items-center justify-center gap-1 px-1 py-1"
            >
              <span className="w-4 h-4 rounded-tag bg-sunken animate-pulse" />
              <span className="w-9 h-2 rounded-tag bg-sunken animate-pulse" />
            </div>
          ))
        : tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = pathname.startsWith(tab.href);
            const showOverdueBadge =
              tab.href === "/payments" && overdueMoneyCount > 0;

            const guideAttr =
              tab.href === "/seats"
                ? "nav-seats"
                : tab.href === "/students"
                  ? "nav-students"
                  : tab.href === "/payments"
                    ? "nav-payments"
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
                  {showOverdueBadge && (
                    <span
                      aria-label={`${overdueMoneyCount} overdue`}
                      className="absolute -top-1 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-bad text-white text-overline leading-[18px] font-bold tabular-nums text-center"
                    >
                      {overdueMoneyCount > 9 ? "9+" : overdueMoneyCount}
                    </span>
                  )}
                </span>
                <span className="truncate max-w-full">{tab.label}</span>
              </Link>
            );
          })}

      <Link
        href="/more"
        onClick={() => onMoreClick?.()}
        aria-label="More navigation options"
        aria-current={isMoreActive ? "page" : undefined}
        className={`relative min-h-[44px] h-[50px] min-w-[44px] flex-1 max-w-[84px] flex flex-col items-center justify-center gap-0.5 px-1 py-0.5 rounded-control text-tab font-semibold transition-colors duration-[120ms] ${
          isMoreActive ? "bg-accent-soft text-accent" : "text-ink-3 hover:text-ink"
        }`}
      >
        <Menu className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
        <span className="truncate max-w-full">{t.nav.more}</span>
      </Link>
    </nav>
  );
}
