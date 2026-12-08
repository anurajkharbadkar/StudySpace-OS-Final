"use client";

import React, { useEffect, useState } from "react";
import {
  Receipt,
  PauseCircle,
  PlayCircle,
  Clock,
  AlertTriangle,
  Calendar,
  ArrowRight,
  X,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { Badge } from "@/components/ui/Badge";
import { MetricCard } from "@/components/ui/MetricCard";
import { MobileKpiGrid } from "@/components/mobile/MobileKpiGrid";
import { FilterChips } from "@/components/ui/FilterChips";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";
import { SortControl } from "@/components/ui/SortControl";
import { useModuleSort } from "@/hooks/useModuleSort";
import {
  getPassGroup,
  sortPassesInGroup,
  type PassGroupKey,
  type PassSortKey,
} from "@/lib/domain/sorting";
import { RecordRow, type RecordRowTone } from "@/components/ui/RecordRow";
import { Section } from "@/components/ui/Section";
import { SummaryBar } from "@/components/ui/SummaryBar";
import { SearchInput } from "@/components/ui/SearchInput";
import {
  formatRelativeMembershipEnd,
  formatShortDate,
  getTodayIstDateString,
} from "@/lib/domain/formatters";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import type { ActiveMembership, StudentStatus } from "@/types";

interface MembershipRowItem {
  studentId: string;
  studentCode: string;
  studentName: string;
  phone: string;
  studentStatus: StudentStatus;
  membership?: ActiveMembership;
}

export default function MembershipsPage() {
  const {
    students,
    pauseMembership,
    resumeMembership,
    currentTenantId,
    sessionUser,
    hasUserPermission,
    showToast,
  } = useStudySpace();

  const canManageMembership = hasUserPermission("ADMISSION_CREATE");

  const {
    sortKey,
    defaultKey,
    setSortKey,
    resetSort,
    stabilizeOrder,
  } = useModuleSort<PassSortKey>({
    moduleKey: "memberships",
    userId: sessionUser?.id || currentTenantId,
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "EXPIRING" | "PAUSED" | "OVERDUE">("ALL");

  // Pause modal & Mobile detail sheet state
  const [pauseModalStudent, setPauseModalStudent] = useState<MembershipRowItem | null>(null);
  const [selectedMembershipItem, setSelectedMembershipItem] = useState<MembershipRowItem | null>(null);
  const [pauseReason, setPauseReason] = useState("");
  const [expectedResumeDate, setExpectedResumeDate] = useState("");
  const [todayIso, setTodayIso] = useState("");

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) setTodayIso(getTodayIstDateString());
    });
    return () => {
      active = false;
    };
  }, []);

  // Collect all students with memberships
  const membershipItems: MembershipRowItem[] = students.map((s) => ({
    studentId: s.id,
    studentCode: s.studentCode,
    studentName: s.fullName,
    phone: s.phone,
    studentStatus: s.status,
    membership: s.activeMembership,
  }));

  const filteredItems = membershipItems.filter((item) => {
    const m = item.membership;
    if (!m) return false;

    const matchesSearch =
      item.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.studentCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.phone.includes(searchQuery) ||
      m.seatCode.toLowerCase().includes(searchQuery.toLowerCase());

    const memStatus = m.status;
    const matchesStatus =
      statusFilter === "ALL" ||
      memStatus === statusFilter ||
      (statusFilter === "EXPIRING" && item.studentStatus === "EXPIRING") ||
      (statusFilter === "OVERDUE" && (m.balanceDue > 0 || item.studentStatus === "OVERDUE"));

    return matchesSearch && matchesStatus;
  });

  const groupedItems = (["NEEDS_ACTION", "ACTIVE", "ENDED_EARLIER"] as PassGroupKey[]).map(
    (groupKey) => {
      const inGroup = filteredItems.filter(
        (item) => getPassGroup(item, todayIso) === groupKey
      );
      const sorted = stabilizeOrder(
        sortPassesInGroup(inGroup, groupKey, sortKey) as MembershipRowItem[],
        (i) => i.studentId
      );
      return {
        key: groupKey,
        label:
          groupKey === "NEEDS_ACTION"
            ? "Needs action"
            : groupKey === "ACTIVE"
            ? "Active"
            : "Ended earlier",
        items: sorted,
      };
    }
  ).filter((g) => g.items.length > 0);

  const activeCount = membershipItems.filter((i) => i.membership?.status === "ACTIVE").length;
  const pausedCount = membershipItems.filter((i) => i.membership?.status === "PAUSED").length;
  const expiringCount = membershipItems.filter((i) => i.studentStatus === "EXPIRING").length;
  const overdueCount = membershipItems.filter((i) => (i.membership?.balanceDue || 0) > 0).length;

  const handleOpenPauseModal = (item: MembershipRowItem) => {
    setPauseModalStudent(item);
    setPauseReason("");
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);
    setExpectedResumeDate(nextWeek.toISOString().split("T")[0]);
  };

  const handleConfirmPause = async () => {
    if (!pauseModalStudent) return;
    if (!pauseReason.trim()) {
      showToast("Please enter a valid reason for pausing", "warning");
      return;
    }

    const res = await pauseMembership(pauseModalStudent.studentId, pauseReason, expectedResumeDate);
    showToast(res.message, res.success ? "success" : "error");
    setPauseModalStudent(null);
  };

  const handleResume = async (studentId: string, studentName: string) => {
    const res = await resumeMembership(studentId);
    showToast(`Resumed membership for ${studentName}!`, res.success ? "success" : "error");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="hidden lg:block">
        <h1 className="text-xl font-bold tracking-tight text-[#0D2137]">
          Membership Lifecycle
        </h1>
        <p className="text-xs text-[#64748B] mt-0.5">
          Track subscription plans, renewal periods, validity banking, and pause states.
        </p>
      </div>

      {/* Calm Summary Bar on sm+ (on mobile, FilterChips + status summary carry the counts cleanly) */}
      <SummaryBar
        className="hidden sm:grid"
        items={[
          {
            label: "Active",
            value: activeCount,
            subLabel: "Valid seated members",
          },
          {
            label: "Paused / Banked",
            value: pausedCount,
            subLabel: "Validity days frozen",
          },
          {
            label: "Expiring (3d)",
            value: expiringCount,
            subLabel: "Action required for renewal",
            tone: expiringCount > 0 ? "warn" : "default",
          },
          {
            label: "Overdue Dues",
            value: overdueCount,
            subLabel: "Pending fee balance",
            tone: overdueCount > 0 ? "bad" : "default",
          },
        ]}
      />

      {/* Controls & Filter Tabs */}
      {/* Minimal Search & Status Filter Strip */}
      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search name, code, phone, seat..."
            className="flex-1"
          />

          <FilterChips
            ariaLabel="Filter passes"
            className="sm:flex-wrap"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "ALL", label: "All", count: membershipItems.filter((i) => i.membership).length },
              { value: "EXPIRING", label: "Expiring", count: expiringCount },
              { value: "OVERDUE", label: "Overdue", count: overdueCount },
              { value: "ACTIVE", label: "Active", count: activeCount },
              { value: "PAUSED", label: "Paused", count: pausedCount },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E7279] px-0.5 tabular-nums">
          <span>
            <strong className="text-[#0D2137] font-semibold">{expiringCount}</strong> ending soon
            {"  "}
            <strong className={overdueCount > 0 ? "text-[#B91C1C] font-semibold" : "text-[#0D2137] font-semibold"}>
              {overdueCount}
            </strong>{" "}
            with dues
          </span>
          <SortControl
            value={sortKey}
            defaultValue={defaultKey}
            onChange={setSortKey}
            onReset={resetSort}
            options={[
              { key: "default", label: "Urgency", description: "Needs action, Active, then Ended earlier" },
              { key: "highest_dues", label: "Highest dues" },
              { key: "plan", label: "Plan" },
              { key: "shift", label: "Shift" },
              { key: "name_asc", label: "Name (A to Z)" },
            ]}
          />
        </div>
      </div>

      <Section variant="bleed">
        {/* Mobile & Tablet 2-Line Pass Rows */}
        <div className="lg:hidden">
          {groupedItems.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs">
              No memberships matching the current filter.
            </div>
          ) : (
            groupedItems.map((group) => (
              <div key={group.key}>
                <div className="px-4 py-2 bg-[#F8FAFC] dark:bg-slate-800/60 border-y border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#5E7279] dark:text-slate-400">
                  <span>{group.label}</span>
                  <span className="tabular-nums">{group.items.length}</span>
                </div>
                {group.items.map((item, idx) => {
              const m = item.membership!;
              const isPaused = m.status === "PAUSED";
              const balanceDuePaise = m.balanceDuePaise ?? rupeesToPaise(m.balanceDue);
              const relEnd = formatRelativeMembershipEnd(m.endDate, todayIso);

              const statusTone: RecordRowTone = isPaused
                ? "neutral"
                : balanceDuePaise > 0 || relEnd.isExpired
                ? "bad"
                : item.studentStatus === "EXPIRING" || relEnd.isExpiringSoon
                ? "warn"
                : "ok";
              const statusLabel = isPaused
                ? "Paused"
                : balanceDuePaise > 0 || relEnd.isExpired
                ? "Overdue"
                : item.studentStatus === "EXPIRING" || relEnd.isExpiringSoon
                ? "Expiring"
                : "Active";

              const keyPrefix =
                !isPaused && m.endDate
                  ? relEnd.isExpired
                    ? "Ended"
                    : "Ends"
                  : undefined;

              const keyMetric = isPaused
                ? "Paused"
                : m.endDate
                ? formatShortDate(m.endDate)
                : "Active";

              const primaryAction =
                canManageMembership && isPaused
                  ? {
                      label: "Resume",
                      tone: "link" as const,
                      onClick: () => handleResume(item.studentId, item.studentName),
                      ariaLabel: `Resume pass for ${item.studentName}`,
                    }
                  : canManageMembership &&
                    (relEnd.isExpired || item.studentStatus === "EXPIRING")
                  ? {
                      label: "Renew",
                      tone: "link" as const,
                      onClick: () => setSelectedMembershipItem(item),
                      ariaLabel: `Renew pass for ${item.studentName}`,
                    }
                  : null;

              return (
                <RecordRow
                  key={item.studentId}
                  showDivider={idx > 0}
                  avatarText=""
                  title={item.studentName}
                  status={{ tone: statusTone, label: statusLabel }}
                  context={[m.planName, m.shiftName, m.seatCode].filter(Boolean)}
                  keyPrefix={keyPrefix}
                  keyMetric={keyMetric}
                  keyTone={balanceDuePaise > 0 ? "bad" : "default"}
                  subNote={
                    !primaryAction && balanceDuePaise > 0
                      ? `${formatPaise(balanceDuePaise)} due`
                      : undefined
                  }
                  onPress={() => setSelectedMembershipItem(item)}
                  primaryAction={primaryAction}
                />
              );
            })}
              </div>
            ))
          )}
        </div>

        {/* Memberships Table (Desktop) */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500 text-[11px] uppercase tracking-wider">
                <th className="py-3.5 px-5">Student</th>
                <th className="py-3.5 px-4">Plan &amp; Shift</th>
                <th className="py-3.5 px-4">Seat</th>
                <th className="py-3.5 px-4">Validity Window</th>
                <th className="py-3.5 px-4">Fees &amp; Dues</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {groupedItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No memberships matching the current filter.
                  </td>
                </tr>
              ) : (
                groupedItems.map((group) => (
                  <React.Fragment key={group.key}>
                    <tr className="bg-[#F8FAFC] dark:bg-slate-800/60">
                      <td
                        colSpan={7}
                        className="py-2 px-5 text-[11px] font-bold uppercase tracking-wider text-[#5E7279] dark:text-slate-400"
                      >
                        {group.label} ({group.items.length})
                      </td>
                    </tr>
                    {group.items.map((item) => {
                  const m = item.membership!;
                  const isPaused = m.status === "PAUSED";
                  const balanceDuePaise = m.balanceDuePaise ?? rupeesToPaise(m.balanceDue);
                  const relEnd = formatRelativeMembershipEnd(m.endDate, todayIso);

                  return (
                    <tr
                      key={item.studentId}
                      onClick={() => setSelectedMembershipItem(item)}
                      className="hover:bg-slate-50/60 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#0D2137]">{item.studentName}</div>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {item.studentCode} | {item.phone}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-[#0D2137]">{m.planName}</div>
                        <div className="text-[11px] text-[#00A896]">{m.shiftName}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-mono tabular-nums font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs">
                          {m.seatCode}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-xs text-[#0D2137] flex items-center gap-1.5 tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{m.startDate ? formatShortDate(m.startDate, todayIso) : "-"}</span>
                          <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{m.endDate ? formatShortDate(m.endDate, todayIso) : "-"}</span>
                        </div>
                        {m.endDate && (
                          <div className="text-[11px] text-slate-500 mt-0.5">{relEnd.summaryText}</div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-xs text-[#0D2137] font-mono tabular-nums">
                          {formatPaise(m.paidAmountPaise ?? rupeesToPaise(m.paidAmount))} / {formatPaise(m.feePaise ?? rupeesToPaise(m.fee))}
                        </div>
                        {balanceDuePaise > 0 && (
                          <div className="text-[11px] font-mono tabular-nums font-semibold text-red-600">
                            Due: {formatPaise(balanceDuePaise)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {isPaused ? (
                          <Badge variant="neutral">Paused</Badge>
                        ) : item.studentStatus === "EXPIRING" ? (
                          <Badge variant="expiring">Expiring</Badge>
                        ) : balanceDuePaise > 0 ? (
                          <Badge variant="overdue">Overdue</Badge>
                        ) : (
                          <Badge variant="active">Active</Badge>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {canManageMembership &&
                            (isPaused ? (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleResume(item.studentId, item.studentName);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <PlayCircle className="w-3.5 h-3.5" />
                                Resume
                              </button>
                            ) : (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenPauseModal(item);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <PauseCircle className="w-3.5 h-3.5" />
                                Pause
                              </button>
                            ))}
                        </div>
                      </td>
                    </tr>
                  );
                    })}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Section>

      {/* Pause Modal */}
      {pauseModalStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D2137]/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between text-[#0D2137]">
              <div className="flex items-center gap-2">
                <PauseCircle className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-base">
                  Pause Membership for {pauseModalStudent.studentName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPauseModalStudent(null)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Freezing this membership freezes remaining validity days. When resumed, the expiration date will be automatically extended by the banked days.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reason for Pause (Required)
                </label>
                <input
                  type="text"
                  placeholder="e.g. UPSC Mains exam trip, family emergency"
                  value={pauseReason}
                  onChange={(e) => setPauseReason(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#00A896]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Expected Resumption Date
                </label>
                <input
                  type="date"
                  value={expectedResumeDate}
                  onChange={(e) => setExpectedResumeDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#00A896]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setPauseModalStudent(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmPause}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#00A896] hover:bg-[#008f80] text-white"
              >
                Confirm Pause
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Pass Detail Sheet (moves Pause/Resume off crowded rows) */}
      <MobileDetailSheet
        isOpen={Boolean(selectedMembershipItem)}
        onClose={() => setSelectedMembershipItem(null)}
        title={selectedMembershipItem?.studentName || "Membership Pass"}
        subtitle={
          selectedMembershipItem?.membership
            ? `${selectedMembershipItem.membership.planName} (${selectedMembershipItem.membership.shiftName})`
            : undefined
        }
        fields={
          selectedMembershipItem?.membership
            ? [
                {
                  label: "Seat",
                  value: selectedMembershipItem.membership.seatCode,
                  mono: true,
                },
                {
                  label: "Ends",
                  value: selectedMembershipItem.membership.endDate
                    ? formatShortDate(selectedMembershipItem.membership.endDate)
                    : "N/A",
                },
                {
                  label: "Paid",
                  value: formatPaise(
                    selectedMembershipItem.membership.paidAmountPaise ??
                      rupeesToPaise(selectedMembershipItem.membership.paidAmount)
                  ),
                },
                {
                  label: "Pending",
                  value:
                    (selectedMembershipItem.membership.balanceDuePaise ??
                      rupeesToPaise(selectedMembershipItem.membership.balanceDue)) > 0
                      ? formatPaise(
                          selectedMembershipItem.membership.balanceDuePaise ??
                            rupeesToPaise(selectedMembershipItem.membership.balanceDue)
                        )
                      : "Nothing due",
                },
              ]
            : []
        }
        secondaryActions={
          selectedMembershipItem?.membership && canManageMembership
            ? selectedMembershipItem.membership.status === "PAUSED"
              ? [
                  {
                    id: "resume-pass",
                    label: "Resume pass",
                    icon: PlayCircle,
                    onClick: () => {
                      const target = selectedMembershipItem;
                      setSelectedMembershipItem(null);
                      handleResume(target.studentId, target.studentName);
                    },
                  },
                ]
              : [
                  {
                    id: "pause-pass",
                    label: "Pause / freeze pass",
                    icon: PauseCircle,
                    onClick: () => {
                      const target = selectedMembershipItem;
                      setSelectedMembershipItem(null);
                      handleOpenPauseModal(target);
                    },
                  },
                ]
            : []
        }
      />
    </div>
  );
}
