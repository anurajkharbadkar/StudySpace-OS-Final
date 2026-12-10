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
  onMoreClick: () => void;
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

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E2E8F0] px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] flex items-center justify-around shadow-[0_-2px_10px_rgba(0,0,0,0.04)]"
    >
      {!authReady
        ? [0, 1].map((slot) => (
            <div
              key={slot}
              aria-hidden="true"
              className="min-h-[44px] min-w-[44px] flex-1 max-w-[84px] flex flex-col items-center justify-center gap-1 px-1 py-1"
            >
              <span className="w-5 h-5 rounded bg-slate-200 animate-pulse" />
              <span className="w-10 h-2.5 rounded bg-slate-100 animate-pulse" />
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
                className={`min-h-[44px] min-w-[44px] flex-1 max-w-[84px] flex flex-col items-center justify-center gap-0.5 px-1 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  isActive
                    ? "text-[#00A896] bg-[#E6F7F5]"
                    : "text-[#64748B] hover:text-[#0D2137]"
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-full">{tab.label}</span>
              </Link>
            );
          })}

      <button
        type="button"
        onClick={onMoreClick}
        aria-label="More navigation options"
        className="min-h-[44px] min-w-[44px] flex-1 max-w-[84px] flex flex-col items-center justify-center gap-0.5 px-1 py-1 rounded-lg text-xs font-semibold text-[#64748B] hover:text-[#0D2137] transition-colors cursor-pointer"
      >
        <Menu className="w-5 h-5" />
        <span className="truncate max-w-full">{t.nav.more}</span>
      </button>
    </nav>
  );
}
