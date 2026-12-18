"use client";

import React, { useEffect, useState } from "react";
import {
  Bell,
  ChevronRight,
  Clock,
  CreditCard,
  HelpCircle,
  PauseCircle,
  QrCode,
  Receipt,
  Repeat,
  Timer,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { formatPaise } from "@/lib/money";
import type { StudentPortalCopy } from "@/lib/i18n/student-translations";
import type { StudentPortalMeResponse, StudentTabId } from "./types";

interface StudentHomeTabProps {
  data: StudentPortalMeResponse;
  copy: StudentPortalCopy;
  undoBanner?: { action: "CHECK_IN" | "CHECK_OUT"; time: string; recordId: string } | null;
  onUndoCheckIn: () => void;
  onOpenCheckInSheet: () => void;
  onJumpTab: (tab: StudentTabId, requestPreset?: "PAUSE_PASS" | "SEAT_CHANGE") => void;
  onOpenAllNotices: () => void;
}

export function StudentHomeTab({
  data,
  copy,
  undoBanner,
  onUndoCheckIn,
  onOpenCheckInSheet,
  onJumpTab,
  onOpenAllNotices,
}: StudentHomeTabProps) {
  const student = data.student!;
  const m = student.activeMembership;
  const features = data.appConfig?.features;

  const [timerSec, setTimerSec] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setTimerSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const statusLine = (() => {
    if (!m) return copy.noActivePass;
    if (m.status === "PAUSED" || m.status === "FROZEN" || student.status === "FROZEN") {
      return copy.passPaused;
    }
    if (m.status === "EXPIRED" || m.status === "OVERDUE") {
      return copy.passExpired;
    }
    return copy.passValidUntil(m.endDate, Math.max(0, student.daysLeft ?? 0));
  })();

  const isExpiredOrDue = m && (m.status === "EXPIRED" || m.status === "OVERDUE");

  return (
    <div className="space-y-5">
      {/* 1. Greeting & Status Line */}
      <section className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-semibold text-fg">{copy.greeting(student.firstName)}</h1>
          {data.role === "GUARDIAN" && <Badge variant="neutral">Guardian view</Badge>}
        </div>
        <p className={`text-sm font-medium tabular-nums ${isExpiredOrDue ? "text-bad" : "text-fg-2"}`}>
          {statusLine}
        </p>
      </section>

      {/* 2. Primary Action: Check in / Check out + Seat & Shift */}
      <section className="space-y-2.5">
        {undoBanner && (
          <div className="p-3 rounded-container bg-ok-tint border border-line flex items-center justify-between gap-3">
            <div className="text-caption font-medium text-ok tabular-nums">
              {copy.checkedInNotice(undoBanner.time)}
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={onUndoCheckIn}>
              {copy.undo}
            </Button>
          </div>
        )}

        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={onOpenCheckInSheet}
          disabled={!m}
          className="w-full min-h-12 justify-center"
        >
          <QrCode className="w-4 h-4" />
          <span>{data.activeSession ? copy.checkOut : copy.checkIn}</span>
        </Button>

        {m && (
          <p className="text-caption text-fg-2 flex flex-wrap items-center justify-center gap-x-2 tabular-nums">
            <span className="font-mono font-medium text-fg">{m.seatCode}</span>
            <span>{m.shiftName}</span>
            {data.activeSession && (
              <Badge variant="active">Inside since {data.activeSession.checkInTime}</Badge>
            )}
          </p>
        )}
      </section>

      {/* 3. Next Due / Renewal Prompt */}
      {data.nextDue && (
        <Section className="p-4 flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <p className="text-overline font-semibold text-fg-3 uppercase tracking-wider">
              {copy.nextDue}
            </p>
            <p className="text-sm font-semibold text-fg tabular-nums">
              {data.nextDue.amountPaise > 0
                ? `${formatPaise(data.nextDue.amountPaise)} due by ${data.nextDue.dueDate}`
                : `${data.nextDue.planName} ends ${data.nextDue.dueDate}`}
            </p>
          </div>
          <Button type="button" variant="secondary" size="md" onClick={() => onJumpTab("pay")}>
            <CreditCard className="w-4 h-4 text-accent" />
            <span>{data.nextDue.amountPaise > 0 ? copy.payNow : copy.renew}</span>
          </Button>
        </Section>
      )}

      {/* 4. Top 2 Active Notices */}
      {features?.notices !== false && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-overline font-semibold text-fg-3 uppercase tracking-wider flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-accent" />
              <span>{copy.notices}</span>
            </h2>
            <button
              type="button"
              onClick={onOpenAllNotices}
              className="text-caption font-medium text-accent hover:underline cursor-pointer"
            >
              {copy.allNotices}
            </button>
          </div>

          <Section variant="bleed">
            {!data.notices || data.notices.length === 0 ? (
              <p className="px-4 py-3 text-caption text-fg-3">{copy.noNotices}</p>
            ) : (
              <div className="divide-y divide-line">
                {data.notices.slice(0, 2).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={onOpenAllNotices}
                    className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-sunken transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-fg truncate">{n.title}</p>
                      <p className="text-caption text-fg-3 truncate mt-0.5">{n.body}</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-fg-3 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </Section>
        </div>
      )}

      {/* 5. Text-Led Shortcuts (Two taps from Home) */}
      <Section variant="bleed">
        <div className="divide-y divide-line">
          {features?.pausePass !== false && m && (
            <button
              type="button"
              onClick={() => onJumpTab("requests", "PAUSE_PASS")}
              className="w-full min-h-12 px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-sunken transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5 text-sm font-medium text-fg">
                <PauseCircle className="w-4 h-4 text-accent" />
                <span>{copy.shortcuts.pause}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-fg-3" />
            </button>
          )}
          {features?.seatChange !== false && m && (
            <button
              type="button"
              onClick={() => onJumpTab("requests", "SEAT_CHANGE")}
              className="w-full min-h-12 px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-sunken transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5 text-sm font-medium text-fg">
                <Repeat className="w-4 h-4 text-accent" />
                <span>{copy.shortcuts.changeSeat}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-fg-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onJumpTab("pay")}
            className="w-full min-h-12 px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-sunken transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2.5 text-sm font-medium text-fg">
              <Receipt className="w-4 h-4 text-accent" />
              <span>{copy.shortcuts.receipts}</span>
            </span>
            <ChevronRight className="w-4 h-4 text-fg-3" />
          </button>
          <button
            type="button"
            onClick={() => onJumpTab("me")}
            className="w-full min-h-12 px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-sunken transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2.5 text-sm font-medium text-fg">
              <HelpCircle className="w-4 h-4 text-accent" />
              <span>{copy.shortcuts.help}</span>
            </span>
            <ChevronRight className="w-4 h-4 text-fg-3" />
          </button>
        </div>
      </Section>

      {/* Optional Study Focus Timer (25m Pomodoro, STU-08) */}
      {features?.studyTimer !== false && (
        <Section className="p-4 flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <span className="text-caption font-semibold text-fg flex items-center gap-1.5">
              <Timer className="w-4 h-4 text-accent" />
              <span>Focus Study Timer</span>
            </span>
            <p className="text-base font-semibold text-accent tabular-nums">
              {String(Math.floor(timerSec / 60)).padStart(2, "0")}:
              {String(timerSec % 60).padStart(2, "0")}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => setTimerRunning((r) => !r)}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{timerRunning ? "Pause" : "Start 25m"}</span>
            </Button>
            {timerSec < 25 * 60 && (
              <Button
                type="button"
                variant="ghost"
                size="md"
                onClick={() => {
                  setTimerRunning(false);
                  setTimerSec(25 * 60);
                }}
              >
                Reset
              </Button>
            )}
          </div>
        </Section>
      )}
    </div>
  );
}
