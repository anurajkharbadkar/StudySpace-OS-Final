"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Grid3X3,
  CreditCard,
  Menu,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

export function MobileBottomNav({
  onMoreClick,
}: {
  onMoreClick: () => void;
}) {
  const pathname = usePathname();
  const { t } = useLanguage();

  const tabs = [
    { label: t.nav.home, href: "/", icon: LayoutDashboard },
    { label: t.nav.members, href: "/students", icon: Users },
    { label: t.nav.seats, href: "/seats", icon: Grid3X3 },
    { label: t.nav.money, href: "/payments", icon: CreditCard },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E2E8F0] px-2 py-1 flex items-center justify-around shadow-[0_-2px_10px_rgba(0,0,0,0.04)]"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive =
          tab.href === "/"
            ? pathname === "/"
            : pathname.startsWith(tab.href);

        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={isActive ? "page" : undefined}
            className={`min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-colors ${
              isActive
                ? "text-[#00A896] bg-[#E6F7F5]"
                : "text-[#64748B] hover:text-[#0D2137]"
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{tab.label}</span>
          </Link>
        );
      })}

      <button
        type="button"
        onClick={onMoreClick}
        aria-label="More navigation options"
        className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-xl text-[11px] font-semibold text-[#64748B] hover:text-[#0D2137] transition-colors cursor-pointer"
      >
        <Menu className="w-4 h-4" />
        <span>{t.nav.more}</span>
      </button>
    </nav>
  );
}
