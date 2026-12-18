"use client";

import React from "react";
import {
  Bell,
  Calendar,
  CreditCard,
  HelpCircle,
  Home,
  Inbox,
  User,
  WifiOff,
} from "lucide-react";
import type { StudentPortalCopy } from "@/lib/i18n/student-translations";
import type { StudentTabId } from "./types";

interface StudentShellProps {
  libraryName: string;
  activeTab: StudentTabId;
  onChangeTab: (tab: StudentTabId) => void;
  unreadBellCount?: number;
  onOpenNotifications: () => void;
  onOpenHelp: () => void;
  isOffline?: boolean;
  copy: StudentPortalCopy;
  children: React.ReactNode;
}

export function StudentShell({
  libraryName,
  activeTab,
  onChangeTab,
  unreadBellCount = 0,
  onOpenNotifications,
  onOpenHelp,
  isOffline = false,
  copy,
  children,
}: StudentShellProps) {
  const navItems: Array<{
    id: StudentTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "home", label: copy.tabs.home, icon: Home },
    { id: "attendance", label: copy.tabs.attendance, icon: Calendar },
    { id: "pay", label: copy.tabs.pay, icon: CreditCard },
    { id: "requests", label: copy.tabs.requests, icon: Inbox },
    { id: "me", label: copy.tabs.me, icon: User },
  ];

  return (
    <div className="min-h-dvh bg-page flex flex-col items-center">
      <div className="w-full max-w-[480px] min-h-dvh flex flex-col bg-page sm:border-x sm:border-line relative">
        {/* Sticky Header (56px / h-14, library name left, bell + help right) */}
        <header className="sticky top-0 z-20 h-14 px-4 bg-surface/95 backdrop-blur border-b border-line flex items-center justify-between gap-3">
          <span className="font-semibold text-sm text-fg truncate">{libraryName}</span>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onOpenHelp}
              aria-label={copy.shortcuts.help}
              className="relative w-11 h-11 rounded-control inline-flex items-center justify-center text-fg-2 hover:text-fg hover:bg-sunken transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <HelpCircle className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label={copy.notices}
              className="relative w-11 h-11 rounded-control inline-flex items-center justify-center text-fg-2 hover:text-fg hover:bg-sunken transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Bell className="w-5 h-5" />
              {unreadBellCount > 0 && (
                <span className="absolute top-2 right-2 min-w-4 h-4 px-1 rounded-full bg-accent text-on-accent text-overline font-semibold leading-4 text-center tabular-nums">
                  {unreadBellCount > 9 ? "9+" : unreadBellCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {isOffline && (
          <div
            role="status"
            className="px-4 py-2 bg-warn-tint border-b border-line text-caption text-warn font-medium flex items-center gap-2"
          >
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>{copy.offlineBanner}</span>
          </div>
        )}

        <main className="flex-1 px-4 pt-4 pb-24 space-y-5">{children}</main>

        {/* Fixed 5-Tab Bottom Navigation (56px high + safe-area) */}
        <nav
          aria-label="Student App Navigation"
          className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-30 bg-surface/95 backdrop-blur border-t border-line pb-[env(safe-area-inset-bottom)]"
        >
          <div className="h-14 grid grid-cols-5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeTab(item.id)}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center justify-center gap-0.5 text-overline font-medium transition-colors cursor-pointer ${
                    active ? "text-accent font-semibold" : "text-fg-3 hover:text-fg"
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="truncate max-w-full px-1">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
