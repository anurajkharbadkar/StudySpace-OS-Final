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
  const { sessionUser, isAuthReady } = useStudySpace();
  const authReady = isAuthReady !== false;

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
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-line px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] flex items-center justify-around"
    >
      {!authReady
        ? [0, 1].map((slot) => (
            <div
              key={slot}
              aria-hidden="true"
              className="min-h-[44px] min-w-[44px] flex-1 max-w-[84px] flex flex-col items-center justify-center gap-1 px-1 py-1"
            >
              <span className="w-5 h-5 rounded-tag bg-sunken animate-pulse" />
              <span className="w-10 h-2.5 rounded-tag bg-sunken animate-pulse" />
            </div>
          ))
        : tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = pathname.startsWith(tab.href);

            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={`relative min-h-[44px] min-w-[44px] flex-1 max-w-[84px] flex flex-col items-center justify-center gap-0.5 px-1 py-1 rounded-control text-caption font-medium transition-colors duration-[120ms] ${
                  isActive
                    ? "text-accent font-semibold"
                    : "text-fg-3 hover:text-fg"
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-4 h-0.5 bg-accent rounded-full"
                  />
                )}
                <Icon className="w-5 h-5 shrink-0" strokeWidth={1.75} />
                <span className="truncate max-w-full">{tab.label}</span>
              </Link>
            );
          })}

      <Link
        href="/more"
        onClick={() => onMoreClick?.()}
        aria-label="More navigation options"
        aria-current={isMoreActive ? "page" : undefined}
        className={`relative min-h-[44px] min-w-[44px] flex-1 max-w-[84px] flex flex-col items-center justify-center gap-0.5 px-1 py-1 rounded-control text-caption font-medium transition-colors duration-[120ms] ${
          isMoreActive ? "text-accent font-semibold" : "text-fg-3 hover:text-fg"
        }`}
      >
        {isMoreActive && (
          <span
            aria-hidden="true"
            className="absolute top-0 inset-x-4 h-0.5 bg-accent rounded-full"
          />
        )}
        <Menu className="w-5 h-5 shrink-0" strokeWidth={1.75} />
        <span className="truncate max-w-full">{t.nav.more}</span>
      </Link>
    </nav>
  );
}
