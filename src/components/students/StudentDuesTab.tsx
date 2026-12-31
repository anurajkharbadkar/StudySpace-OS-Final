"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CreditCard, MessageCircle } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useLanguage } from "@/context/LanguageContext";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { EntityCell, SeatPill } from "@/components/ui/DataTable";
import { GuidingDot } from "@/components/ui/GuidingDot";
import { ControlsRow } from "@/components/ui/ControlsRow";
import { RecordRow } from "@/components/ui/RecordRow";
import { Section } from "@/components/ui/Section";
import { useModuleSort } from "@/hooks/useModuleSort";
import {
  buildDuesReminderWhatsAppUrl,
  computeDuesAgeing,
  type AgeingBucket,
} from "@/lib/domain/dues-ageing";
import {
  formatRelativeMembershipEnd,
  getTodayIstDateString,
  matchesSearchQuery,
} from "@/lib/domain/formatters";
import {
  compareNames,
  compareNullableNumber,
  type DuesReportSortKey,
} from "@/lib/domain/sorting";
import { formatPaise } from "@/lib/money";
import type { Student } from "@/types";

export interface StudentDuesTabProps {
  canCollect?: boolean;
  onCollect?: (student: Student) => void;
  onSelectStudent?: (student: Student) => void;
}

export function StudentDuesTab({
  canCollect = true,
  onCollect,
  onSelectStudent,
}: StudentDuesTabProps = {}) {
  const {
    students,
    shiftsEnabled,
    currentTenantId,
    sessionUser,
    isHydrating,
    showToast,
  } = useStudySpace();
  const { locale } = useLanguage();
  const [todayIso, setTodayIso] = useState("2026-12-02");
  const [searchQuery, setSearchQuery] = useState("");
  const [bucketFilter, setBucketFilter] = useState<"ALL" | AgeingBucket>("ALL");
  const [isQueuingReminders, setIsQueuingReminders] = useState(false);

  useEffect(() => {
    setTodayIso(getTodayIstDateString());
  }, []);

  const {
    sortKey: duesSortKey,
    defaultKey: duesDefaultKey,
    setSortKey: setDuesSortKey,
    resetSort: resetDuesSort,
    stabilizeOrder: stabilizeDuesOrder,
  } = useModuleSort<DuesReportSortKey | "highest_amount">({
    moduleKey: "reports_dues",
    userId: sessionUser?.id || currentTenantId,
  });

  const studentById = new Map<string, Student>();
  for (const s of students) {
    studentById.set(s.id, s);
  }

  const duesAgeing = computeDuesAgeing(students, todayIso);
  const sortedDuesItems = stabilizeDuesOrder(
    [...duesAgeing.items].sort((a, b) => {
      let cmp = 0;
      if (duesSortKey === "name_asc") {
        cmp = compareNames(a.studentName, b.studentName);
      } else if (duesSortKey === "highest_amount") {
        cmp = compareNullableNumber(a.balanceDuePaise, b.balanceDuePaise, "desc");
      } else {
        cmp = compareNullableNumber(a.daysOverdue, b.daysOverdue, "desc");
        if (cmp === 0) {
          cmp = compareNullableNumber(a.balanceDuePaise, b.balanceDuePaise, "desc");
        }
      }
      if (cmp !== 0) return cmp;
      return (
        compareNames(a.studentName, b.studentName) ||
        a.studentId.localeCompare(b.studentId)
      );
    }),
    (item) => item.studentId
  );

  const filteredDuesItems = sortedDuesItems.filter((item) => {
    if (bucketFilter !== "ALL" && item.bucket !== bucketFilter) return false;
    return matchesSearchQuery(
      searchQuery,
      [item.studentName, item.studentCode, item.seatCode],
      [item.phone]
    );
  });

  const handleBulkQueueReminders = async () => {
    if (filteredDuesItems.length === 0) return;
    setIsQueuingReminders(true);
    try {
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entries: filteredDuesItems.slice(0, 25).map((item) => ({
            studentId: item.studentId,
            studentName: item.studentName,
            kind: "DUES" as const,
            locale,
          })),
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        count?: number;
        skippedOptOutCount?: number;
        error?: string;
      };
      if (!res.ok || !data.success) {
        showToast(data.error || "Failed to log bulk reminders.", "error");
        return;
      }
      const skipNote =
        data.skippedOptOutCount && data.skippedOptOutCount > 0
          ? ` (${data.skippedOptOutCount} opted out)`
          : "";
      showToast(`Logged ${data.count ?? 0} dues reminders${skipNote}.`, "success");
    } catch {
      showToast("Network error while logging reminders.", "error");
    } finally {
      setIsQueuingReminders(false);
    }
  };

  return (
    <div className="space-y-4">
      <ControlsRow
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search student, code, mobile, seat..."
        searchVariant="minimal"
        filterAriaLabel="Filter overdue duration"
        filterValue={bucketFilter}
        onFilterChange={(next) =>
          setBucketFilter((prev) =>
            next === "ALL" ? "ALL" : prev === next ? "ALL" : (next as "ALL" | AgeingBucket)
          )
        }
        chips={[
          { value: "ALL", label: "All", count: sortedDuesItems.length },
          {
            value: "30+d",
            label: "30+ days",
            count: duesAgeing.buckets["30+d"].count,
            dotTone: duesAgeing.buckets["30+d"].count > 0 ? "red" : undefined,
          },
          { value: "16-30d", label: "16-30d", count: duesAgeing.buckets["16-30d"].count },
          { value: "8-15d", label: "8-15d", count: duesAgeing.buckets["8-15d"].count },
          { value: "0-7d", label: "0-7d", count: duesAgeing.buckets["0-7d"].count },
        ]}
        extraControl={
          filteredDuesItems.length > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={isQueuingReminders}
              onClick={() => void handleBulkQueueReminders()}
            >
              <MessageCircle className="w-4 h-4 text-accent" />
              <span>{isQueuingReminders ? "Logging..." : "Log Bulk Queue"}</span>
            </Button>
          ) : undefined
        }
        resultCount={filteredDuesItems.length}
        resultNoun={filteredDuesItems.length === 1 ? "account" : "accounts"}
        sortValue={duesSortKey}
        defaultSortValue={duesDefaultKey}
        onSortChange={setDuesSortKey}
        onSortReset={resetDuesSort}
        sortOptions={[
          {
            key: "default",
            label: "Oldest & largest",
            description: "90+ days first, then amount high to low",
          },
          { key: "highest_amount", label: "Highest amount" },
          { key: "name_asc", label: "Student name" },
        ]}
      />

      {isHydrating ? (
        <div className="space-y-2 animate-pulse">
          <div className="h-16 bg-sunken rounded-control" />
          <div className="h-16 bg-sunken rounded-control" />
        </div>
      ) : filteredDuesItems.length === 0 ? (
        <Section variant="card" className="text-center py-10 space-y-2">
          <p className="text-sm font-semibold text-fg">
            {sortedDuesItems.length === 0
              ? "No pending dues right now"
              : "No overdue accounts match these filters"}
          </p>
          <p className="text-caption text-fg-3">
            {sortedDuesItems.length === 0
              ? "All active and expiring accounts have zero outstanding balance."
              : `Reminder language: ${locale.toUpperCase()}. Clear your search or bucket filter to see all ${sortedDuesItems.length} overdue accounts.`}
          </p>
          {sortedDuesItems.length > 0 && (
            <Button
              variant="link"
              onClick={() => {
                setSearchQuery("");
                setBucketFilter("ALL");
              }}
            >
              Clear filters
            </Button>
          )}
        </Section>
      ) : (
        <Section variant="list">
          <div className="lg:hidden">
            {filteredDuesItems.map((item, idx) => {
              const matchedStudent = studentById.get(item.studentId);
              const inlineCollect = Boolean(onCollect && canCollect && matchedStudent);

              return (
                <RecordRow
                  key={item.studentId}
                  title={item.studentName}
                  avatarText={item.studentName.slice(0, 2).toUpperCase()}
                  avatarUrl={matchedStudent?.avatarUrl}
                  status={{ tone: "bad", label: `Overdue ${item.bucket}` }}
                  context={[
                    item.studentCode,
                    item.seatCode,
                    shiftsEnabled ? matchedStudent?.activeMembership?.shiftName : undefined,
                  ].filter((v): v is string => Boolean(v))}
                  keyMetric={formatPaise(item.balanceDuePaise)}
                  keyUnit="due"
                  keyTone="bad"
                  actionDotTone="red"
                  onPress={
                    onSelectStudent && matchedStudent
                      ? () => onSelectStudent(matchedStudent)
                      : undefined
                  }
                  pressAriaLabel={
                    onSelectStudent && matchedStudent
                      ? `Open ${item.studentName}`
                      : undefined
                  }
                  primaryAction={
                    inlineCollect && matchedStudent
                      ? {
                          label: "Collect",
                          tone: "soft",
                          onClick: () => onCollect?.(matchedStudent),
                        }
                      : {
                          label: `Remind (${locale.toUpperCase()})`,
                          tone: "soft",
                          onClick: () =>
                            window.open(
                              buildDuesReminderWhatsAppUrl(item, locale),
                              "_blank",
                              "noopener,noreferrer"
                            ),
                        }
                  }
                  showDivider={idx > 0}
                />
              );
            })}
          </div>

          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="h-10 bg-page sticky top-0 z-20 text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 border-b border-line">
                  <th className="py-2 px-4">Student</th>
                  <th className="py-2 px-4">Seat</th>
                  <th className="py-2 px-4">{shiftsEnabled ? "Shift & Plan" : "Plan"}</th>
                  <th className="py-2 px-4">Overdue</th>
                  <th className="py-2 px-4">Expires</th>
                  <th className="py-2 px-4 text-right">Balance Due</th>
                  <th className="py-2 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredDuesItems.map((item) => {
                  const matchedStudent = studentById.get(item.studentId);
                  const inlineCollect = Boolean(onCollect && canCollect && matchedStudent);
                  const endDate = matchedStudent?.activeMembership?.endDate;
                  const relEnd = endDate
                    ? formatRelativeMembershipEnd(endDate, todayIso)
                    : null;

                  return (
                    <tr
                      key={item.studentId}
                      onClick={
                        onSelectStudent && matchedStudent
                          ? () => onSelectStudent(matchedStudent)
                          : undefined
                      }
                      className={`h-[52px] hover:bg-sunken transition-colors duration-[120ms] group ${
                        onSelectStudent && matchedStudent ? "cursor-pointer" : ""
                      }`}
                    >
                      <td className="py-2 px-4">
                        <EntityCell
                          showAvatar
                          avatarUrl={matchedStudent?.avatarUrl}
                          title={item.studentName}
                          code={item.studentCode}
                          subtitle={item.phone}
                        />
                      </td>

                      <td className="py-2 px-4">
                        <SeatPill seatCode={item.seatCode} />
                      </td>

                      <td className="py-2 px-4">
                        <p className="text-sm font-medium text-fg">
                          {matchedStudent?.activeMembership?.planName || "Active pass"}
                        </p>
                        {shiftsEnabled && (
                          <p className="text-caption text-fg-3">
                            {matchedStudent?.activeMembership?.shiftName || "Unassigned"}
                          </p>
                        )}
                      </td>

                      <td className="py-2 px-4">
                        <Badge variant="overdue" dot>
                          Overdue {item.bucket}
                        </Badge>
                      </td>

                      <td className="py-2 px-4 text-secondary tabular-nums text-fg-2">
                        {relEnd ? relEnd.summaryText : "—"}
                      </td>

                      <td className="py-2 px-4 text-right tabular-nums font-semibold text-sm text-bad">
                        {formatPaise(item.balanceDuePaise)} due
                      </td>
                      <td
                        className="py-2 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-2">
                          {inlineCollect && matchedStudent ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => onCollect?.(matchedStudent)}
                            >
                              <GuidingDot
                                tone="red"
                                size="xs"
                                placement="top-right"
                                ringSurface="surface"
                              />
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>Collect</span>
                            </Button>
                          ) : (
                            <Link
                              href={`/students/${encodeURIComponent(item.studentId)}?action=collect`}
                              className={buttonClasses({ variant: "secondary", size: "sm" })}
                            >
                              <GuidingDot
                                tone="red"
                                size="xs"
                                placement="top-right"
                                ringSurface="surface"
                              />
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>Collect</span>
                            </Link>
                          )}
                          <a
                            href={buildDuesReminderWhatsAppUrl(item, locale)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={buttonClasses({
                              variant: "secondary",
                              size: "sm",
                              className:
                                "bg-ok-tint text-ok border-transparent hover:brightness-95",
                            })}
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>Remind ({locale.toUpperCase()})</span>
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>
      )}
    </div>
  );
}
