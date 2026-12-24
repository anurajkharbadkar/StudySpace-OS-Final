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
import { Button } from "@/components/ui/Button";
import type { StudentPortalCopy } from "@/lib/i18n/student-translations";
import type { StudentTabId } from "./types";

interface StudentShellProps {
  libraryName: string;
  activeTab: StudentTabId;
  onChangeTab: (tab: StudentTabId) => void;
  attendanceEnabled?: boolean;
  noticesEnabled?: boolean;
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
  attendanceEnabled = true,
  noticesEnabled = true,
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
    ...(attendanceEnabled
      ? [{ id: "attendance" as const, label: copy.tabs.attendance, icon: Calendar }]
      : []),
    { id: "pay", label: copy.tabs.pay, icon: CreditCard },
    { id: "requests", label: copy.tabs.requests, icon: Inbox },
    { id: "me", label: copy.tabs.me, icon: User },
  ];

  return (
    <div className="min-h-dvh bg-page flex flex-col items-center">
      <div className="w-full max-w-[480px] min-h-dvh flex flex-col bg-page sm:border-x sm:border-line relative">
        {/* Sticky Header (56px / h-14, Display title left, bell + help right) */}
        <header className="sticky top-0 z-20 min-h-12 sm:min-h-14 pt-[env(safe-area-inset-top)] px-3.5 bg-surface border-b border-line flex items-center justify-between gap-2.5">
          <span className="font-display text-section sm:text-page-title font-bold text-ink truncate">
            {libraryName}
          </span>

          <div className="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onOpenHelp}
              aria-label={copy.shortcuts.help}
            >
              <HelpCircle className="w-5 h-5" />
            </Button>
            {noticesEnabled && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onOpenNotifications}
                aria-label={copy.notices}
              >
                <Bell className="w-5 h-5" />
                {unreadBellCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-accent text-on-accent text-overline font-bold leading-[18px] text-center tabular-nums">
                    {unreadBellCount > 9 ? "9+" : unreadBellCount}
                  </span>
                )}
              </Button>
            )}
          </div>
        </header>

        {isOffline && (
          <div
            role="status"
            className="px-3.5 py-2 bg-warn-bg border-b border-line text-secondary text-warn font-medium flex items-center gap-2"
          >
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>{copy.offlineBanner}</span>
          </div>
        )}

        <main className="flex-1 px-3.5 pt-3 pb-[calc(84px+env(safe-area-inset-bottom))] space-y-4">
          {children}
        </main>

        {/* Fixed 5-Tab Bottom Navigation (56px minimum height + safe-area) */}
        <nav
          aria-label="Student App Navigation"
          className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-20 bg-surface border-t border-line px-1.5 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
        >
          <div className="grid grid-cols-5 gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <Button
                  key={item.id}
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onChangeTab(item.id)}
                  aria-current={active ? "page" : undefined}
                  className={`!min-h-14 !min-w-11 !px-1 !py-1 !rounded-control !flex-col !gap-0.5 !border-0 !text-tab !font-semibold ${
                    active
                      ? "!bg-accent-soft !text-accent"
                      : "!text-ink-3 hover:!text-ink"
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="truncate max-w-full px-0.5">{item.label}</span>
                </Button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
