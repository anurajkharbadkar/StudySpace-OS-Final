"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, AlertCircle, Flame } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import type { AttendanceRecord } from "@/types";
import type { StudentPortalCopy } from "@/lib/i18n/student-translations";

interface StudentAttendanceTabProps {
  streaksEnabled: boolean;
  copy: StudentPortalCopy;
  onReportCorrection: (dateStr: string) => void;
}

interface AttendanceApiPayload {
  month: string;
  total: number;
  summary: {
    daysPresent: number;
    totalHours: number;
    streakDays: number;
  };
  presentDates: string[];
  rows: AttendanceRecord[];
}

export function StudentAttendanceTab({
  streaksEnabled,
  copy,
  onReportCorrection,
}: StudentAttendanceTabProps) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [payload, setPayload] = useState<AttendanceApiPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMonth = useCallback(async (targetMonth: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/student/attendance?month=${encodeURIComponent(targetMonth)}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as AttendanceApiPayload & { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        setError(data.error || "Failed to load attendance.");
        return;
      }
      setPayload(data);
    } catch {
      setError("Network error while loading attendance.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMonth(month);
  }, [month, loadMonth]);

  const shiftMonth = (delta: number) => {
    const [y, m] = month.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonth(dt.toISOString().slice(0, 7));
  };

  // Calendar grid days
  const [yr, mo] = month.split("-").map(Number);
  const daysInMonth = yr && mo ? new Date(Date.UTC(yr, mo, 0)).getUTCDate() : 30;
  const firstDow = yr && mo ? new Date(Date.UTC(yr, mo - 1, 1)).getUTCDay() : 0;
  const presentSet = new Set(payload?.presentDates || []);
  const monthLabel =
    yr && mo
      ? new Date(Date.UTC(yr, mo - 1, 1)).toLocaleDateString("en-IN", {
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        })
      : month;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-base font-semibold text-fg flex items-center gap-2">
          <Calendar className="w-4 h-4 text-accent" />
          <span>{copy.tabs.attendance}</span>
        </h1>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label="Previous month"
            onClick={() => shiftMonth(-1)}
          >
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <span className="px-2 text-caption font-semibold text-fg tabular-nums min-w-[76px] text-center">
            {monthLabel}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label="Next month"
            onClick={() => shiftMonth(1)}
          >
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Summary metrics */}
      <Section className="p-3.5 grid grid-cols-3 divide-x divide-line text-center">
        <div>
          <p className="text-overline text-fg-3 font-medium uppercase">Present</p>
          <p className="text-base font-semibold text-fg tabular-nums mt-0.5">
            {payload?.summary?.daysPresent ?? 0}d
          </p>
        </div>
        <div>
          <p className="text-overline text-fg-3 font-medium uppercase">Hours</p>
          <p className="text-base font-semibold text-fg tabular-nums mt-0.5">
            {payload?.summary?.totalHours ?? 0}h
          </p>
        </div>
        <div>
          <p className="text-overline text-fg-3 font-medium uppercase">Streak</p>
          <p className="text-base font-semibold text-accent tabular-nums mt-0.5 inline-flex items-center gap-1">
            {streaksEnabled && <Flame className="w-3.5 h-3.5 text-warn" />}
            <span>{payload?.summary?.streakDays ?? 0}d</span>
          </p>
        </div>
      </Section>

      {/* Compact Month Calendar */}
      <Section className="p-3.5 space-y-2">
        <div className="grid grid-cols-7 text-center text-overline font-semibold text-fg-3">
          {["S", "M", "T", "W", "T", "F", "S"].map((d, idx) => (
            <span key={idx}>{d}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1 text-caption tabular-nums">
          {Array.from({ length: firstDow }).map((_, idx) => (
            <span key={`pad-${idx}`} className="h-8" />
          ))}
          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const dayNum = idx + 1;
            const dayIso = `${month}-${String(dayNum).padStart(2, "0")}`;
            const present = presentSet.has(dayIso);
            return (
              <div
                key={dayIso}
                className={`h-8 rounded-control flex items-center justify-center font-medium ${
                  present
                    ? "bg-ok-tint text-ok font-semibold"
                    : "text-fg-2"
                }`}
              >
                {dayNum}
              </div>
            );
          })}
        </div>
      </Section>

      {/* Attendance entries list */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-overline font-semibold text-fg-3 uppercase tracking-wider">
          Scan Log
        </h2>
        <button
          type="button"
          onClick={() => onReportCorrection(new Date().toISOString().slice(0, 10))}
          className="text-caption font-medium text-accent hover:underline cursor-pointer"
        >
          Report wrong entry
        </button>
      </div>

      {error ? (
        <Section className="p-4 text-center space-y-2">
          <p className="text-caption text-bad flex items-center justify-center gap-1.5">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </p>
          <Button type="button" variant="secondary" size="md" onClick={() => void loadMonth(month)}>
            {copy.retry}
          </Button>
        </Section>
      ) : loading ? (
        <Section className="p-4 space-y-3">
          <div className="h-8 rounded bg-sunken animate-pulse" />
          <div className="h-8 rounded bg-sunken animate-pulse" />
        </Section>
      ) : !payload?.rows || payload.rows.length === 0 ? (
        <Section className="p-4 text-center text-caption text-fg-3">
          No scans recorded for {monthLabel}. Scan at reception to log attendance.
        </Section>
      ) : (
        <Section variant="bleed">
          <div className="divide-y divide-line">
            {payload.rows.map((row) => (
              <div
                key={row.id}
                className="px-4 py-3 flex items-center justify-between gap-3 text-caption"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-fg tabular-nums">
                    {row.date} at {row.timestamp}
                  </p>
                  <p className="text-fg-3 tabular-nums">
                    Seat {row.seatCode}
                    {row.shiftName ? `, ${row.shiftName}` : ""}
                  </p>
                </div>
                <Badge variant={row.type === "CHECK_IN" ? "active" : "neutral"}>
                  {row.type === "CHECK_IN" ? "Check In" : "Check Out"}
                </Badge>
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
