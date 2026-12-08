"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  PauseCircle,
  PlayCircle,
  Clock,
  AlertTriangle,
  ArrowRight,
  X,
  Plus,
  RefreshCw,
  CreditCard,
  ArrowLeftRight,
  MessageCircle,
  Download,
  User,
  Trash2,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import {
  useRegisterMobileActions,
  type TopbarMenuItem,
} from "@/context/TopbarActionsContext";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { FilterChips } from "@/components/ui/FilterChips";
import { MobileDetailSheet, type DetailSheetAction } from "@/components/ui/MobileDetailSheet";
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
import { Button } from "@/components/ui/Button";
import { SummaryBar } from "@/components/ui/SummaryBar";
import { SearchInput } from "@/components/ui/SearchInput";
import {
  CollectDuesModal,
  RenewPlanModal,
} from "@/components/students/StudentActionModals";
import {
  CreatePassSheet,
  ChangePlanSheet,
  CancelPassSheet,
} from "@/components/memberships/PassActionModals";
import {
  diffCalendarDays,
  extractIsoDatePart,
  formatRelativeMembershipEnd,
  formatShortDate,
  getTodayIstDateString,
} from "@/lib/domain/formatters";
import { formatPaise, paiseToRupees, rupeesToPaise } from "@/lib/money";
import { buildDuesReminderWhatsAppLink } from "@/lib/whatsapp";
import type { ActiveMembership, Student, StudentStatus } from "@/types";

interface MembershipRowItem {
  studentId: string;
  studentCode: string;
  studentName: string;
  phone: string;
  studentStatus: StudentStatus;
  student: Student;
  membership?: ActiveMembership;
}

export default function MembershipsPage() {
  const router = useRouter();
  const {
    students,
    plans,
    shifts,
    seats,
    pauseMembership,
    resumeMembership,
    recordPayment,
    renewMembership,
    retryHydration,
    setActiveReceipt,
    currentTenantId,
    tenantMeta,
    sessionUser,
    currentRole,
    hasUserPermission,
    showToast,
  } = useStudySpace();

  const canManageMembership = hasUserPermission("ADMISSION_CREATE");
  const canCollect = hasUserPermission("PAYMENT_COLLECT");
  const canOverridePrice = hasUserPermission("PRICE_OVERRIDE");
  const canCancelRefund = hasUserPermission("REFUND_ISSUE");
  const canExportCsv = hasUserPermission("CSV_EXPORT");
  const isOwner =
    sessionUser?.canonicalRole === "LIBRARY_OWNER" ||
    sessionUser?.canonicalRole === "PLATFORM_ADMIN" ||
    currentRole === "OWNER";
  const isFrontDesk =
    sessionUser?.canonicalRole === "FRONT_DESK_OPERATOR" ||
    currentRole === "RECEPTIONIST";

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
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "NEEDS_ACTION" | "ACTIVE" | "ENDED" | "PAUSED" | "EXPIRING" | "DUES"
  >("ALL");

  // Modal / sheet state
  const [selectedMembershipItem, setSelectedMembershipItem] =
    useState<MembershipRowItem | null>(null);
  const [pauseModalStudent, setPauseModalStudent] =
    useState<MembershipRowItem | null>(null);
  const [pauseReason, setPauseReason] = useState("");
  const [pauseStartDate, setPauseStartDate] = useState("");
  const [expectedResumeDate, setExpectedResumeDate] = useState("");

  const [showCreateSheet, setShowCreateSheet] = useState(false);
  const [collectTarget, setCollectTarget] = useState<Student | null>(null);
  const [renewTarget, setRenewTarget] = useState<Student | null>(null);
  const [changePlanTarget, setChangePlanTarget] = useState<Student | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Student | null>(null);

  const [todayIso, setTodayIso] = useState("");

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setTodayIso(getTodayIstDateString());
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const f = (params.get("filter") || "").toLowerCase();
        if (f === "needs_action") setStatusFilter("NEEDS_ACTION");
        else if (f === "active") setStatusFilter("ACTIVE");
        else if (f === "ended") setStatusFilter("ENDED");
        else if (f === "paused") setStatusFilter("PAUSED");
        else if (f === "expiring") setStatusFilter("EXPIRING");
        else if (f === "dues") setStatusFilter("DUES");
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const membershipItems: MembershipRowItem[] = students.map((s) => ({
    studentId: s.id,
    studentCode: s.studentCode,
    studentName: s.fullName,
    phone: s.phone,
    studentStatus: s.status,
    student: s,
    membership: s.activeMembership,
  }));

  const withPass = membershipItems.filter((i) => Boolean(i.membership));
  const needsActionItems = withPass.filter(
    (i) => getPassGroup(i, todayIso) === "NEEDS_ACTION"
  );
  const activeGroupItems = withPass.filter(
    (i) => getPassGroup(i, todayIso) === "ACTIVE"
  );
  const endedGroupItems = withPass.filter(
    (i) => getPassGroup(i, todayIso) === "ENDED_EARLIER"
  );
  const pausedItems = withPass.filter(
    (i) => i.membership?.status === "PAUSED" || i.studentStatus === "FROZEN"
  );
  const totalDuePaise = withPass.reduce(
    (acc, i) =>
      acc +
      Math.max(
        0,
        i.membership?.balanceDuePaise ?? rupeesToPaise(i.membership?.balanceDue || 0)
      ),
    0
  );

  const filteredItems = withPass.filter((item) => {
    const m = item.membership!;
    const matchesSearch =
      item.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.studentCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.phone.includes(searchQuery) ||
      m.seatCode.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;

    if (statusFilter === "ALL") return true;
    if (statusFilter === "NEEDS_ACTION") {
      return getPassGroup(item, todayIso) === "NEEDS_ACTION";
    }
    if (statusFilter === "ACTIVE") {
      return getPassGroup(item, todayIso) === "ACTIVE";
    }
    if (statusFilter === "ENDED") {
      return getPassGroup(item, todayIso) === "ENDED_EARLIER";
    }
    if (statusFilter === "PAUSED") {
      return m.status === "PAUSED" || item.studentStatus === "FROZEN";
    }
    if (statusFilter === "EXPIRING") {
      if (m.status === "PAUSED") return false;
      const endIso = extractIsoDatePart(m.endDate);
      if (!endIso) return false;
      const daysLeft = diffCalendarDays(endIso, todayIso || getTodayIstDateString());
      return daysLeft >= 0 && daysLeft <= 7;
    }
    if (statusFilter === "DUES") {
      return (m.balanceDuePaise ?? rupeesToPaise(m.balanceDue || 0)) > 0;
    }
    return true;
  });

  const groupedItems = (
    ["NEEDS_ACTION", "ACTIVE", "ENDED_EARLIER"] as PassGroupKey[]
  )
    .map((groupKey) => {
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
    })
    .filter((g) => g.items.length > 0);

  const libraryName =
    tenantMeta?.name ||
    (currentTenantId === "tenant-zenith" ? "Zenith Reading Hall" : "Study Library");

  const sendWhatsAppReminder = async (student: Student) => {
    const balanceDuePaise =
      student.activeMembership?.balanceDuePaise ??
      rupeesToPaise(student.activeMembership?.balanceDue || 0);
    const waUrl = buildDuesReminderWhatsAppLink({
      phone: student.phone,
      studentName: student.fullName,
      libraryName,
      shiftName: student.activeMembership?.shiftName || "Study Shift",
      seatCode: student.activeMembership?.seatCode || "FLEX",
      balanceDuePaise,
      expiryDate: student.activeMembership?.endDate || "",
    });
    if (!waUrl) {
      showToast("Valid phone number required for WhatsApp reminder.", "warning");
      return;
    }
    window.open(waUrl, "_blank", "noopener,noreferrer");
    await fetch("/api/reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entries: [
          {
            studentId: student.id,
            studentName: student.fullName,
            membershipId: student.activeMembership?.id,
            kind: balanceDuePaise > 0 ? "DUES" : "EXPIRY",
          },
        ],
      }),
    }).catch(() => {});
  };

  const handleBulkRemind = async () => {
    if (needsActionItems.length === 0) {
      showToast("No passes need reminders right now.", "info");
      return;
    }
    const res = await fetch("/api/reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entries: needsActionItems.map((i) => ({
          studentId: i.studentId,
          studentName: i.studentName,
          membershipId: i.membership?.id,
          kind:
            (i.membership?.balanceDuePaise ??
              rupeesToPaise(i.membership?.balanceDue || 0)) > 0
              ? "DUES"
              : "EXPIRY",
        })),
      }),
    });
    if (res.ok) {
      showToast(
        `Logged WhatsApp reminders for ${needsActionItems.length} pass(es).`,
        "success"
      );
      void sendWhatsAppReminder(needsActionItems[0].student);
    } else {
      showToast("Could not log bulk reminders.", "error");
    }
  };

  const handleOpenPauseModal = (item: MembershipRowItem) => {
    const start = todayIso || getTodayIstDateString();
    setPauseModalStudent(item);
    setPauseReason("");
    setPauseStartDate(start);
    const nextWeek = new Date(`${start}T00:00:00Z`);
    nextWeek.setUTCDate(nextWeek.getUTCDate() + 7);
    setExpectedResumeDate(nextWeek.toISOString().slice(0, 10));
  };

  const handleResume = async (studentId: string, studentName: string) => {
    const res = await resumeMembership(studentId);
    if (res.success) {
      showToast(`Resumed membership for ${studentName}.`, "success", {
        label: "Undo",
        onClick: () => {
          void pauseMembership(studentId, "Undo resume").then(() =>
            retryHydration()
          );
        },
      });
    } else {
      showToast(res.message || "Could not resume pass.", "error");
    }
  };

  const handleConfirmPause = async () => {
    if (!pauseModalStudent) return;
    if (pauseReason.trim().length < 3) {
      showToast("Please enter a pause reason (min 3 chars).", "warning");
      return;
    }

    const res = await fetch("/api/memberships/pause", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: pauseModalStudent.studentId,
        reason: pauseReason.trim(),
        pauseStartDate,
        expectedResumeDate,
        requestOnly: isFrontDesk && !isOwner,
      }),
    });
    const data = (await res.json()) as {
      success?: boolean;
      error?: string;
      message?: string;
      requestSubmitted?: boolean;
    };
    if (!res.ok || !data.success) {
      showToast(data.error || "Failed to pause membership.", "error");
      return;
    }
    const targetId = pauseModalStudent.studentId;
    const targetName = pauseModalStudent.studentName;
    setPauseModalStudent(null);
    await retryHydration();
    if (data.requestSubmitted) {
      showToast(data.message || "Pause request submitted.", "info");
    } else {
      showToast(data.message || `Paused membership for ${targetName}.`, "success", {
        label: "Undo",
        onClick: () => {
          void handleResume(targetId, targetName);
        },
      });
    }
  };

  const handleExportCsv = () => {
    window.open("/api/reports/memberships/export", "_blank", "noopener,noreferrer");
  };

  const mobileMenuItems: TopbarMenuItem[] = [];
  if (needsActionItems.length > 0) {
    mobileMenuItems.push({
      id: "bulk-remind",
      label: `Bulk Remind (${needsActionItems.length})`,
      icon: MessageCircle,
      onClick: () => void handleBulkRemind(),
    });
  }
  if (canExportCsv) {
    mobileMenuItems.push({
      id: "export-passes-csv",
      label: "Export Passes CSV",
      icon: Download,
      onClick: handleExportCsv,
    });
  }

  const anySheetOpen = Boolean(
    selectedMembershipItem ||
      pauseModalStudent ||
      showCreateSheet ||
      collectTarget ||
      renewTarget ||
      changePlanTarget ||
      cancelTarget
  );

  useRegisterMobileActions(
    {
      hideMobileSearch: true,
      menuItems: mobileMenuItems,
      fab: canManageMembership
        ? {
            label: "New Pass",
            onClick: () => setShowCreateSheet(true),
            hidden: anySheetOpen,
          }
        : null,
    },
    [canManageMembership, canExportCsv, needsActionItems.length, anySheetOpen]
  );

  const selectedMetrics = (() => {
    if (!selectedMembershipItem?.membership) return null;
    const m = selectedMembershipItem.membership;
    const isPaused =
      m.status === "PAUSED" || selectedMembershipItem.studentStatus === "FROZEN";
    const duePaise =
      m.balanceDuePaise ?? rupeesToPaise(m.balanceDue || 0);
    const relEnd = formatRelativeMembershipEnd(m.endDate, todayIso);
    const isExpiredOrExpiring =
      relEnd.isExpired ||
      relEnd.isExpiringSoon ||
      selectedMembershipItem.studentStatus === "EXPIRING" ||
      selectedMembershipItem.studentStatus === "OVERDUE";

    const primaryAction =
      duePaise > 0 && canCollect
        ? {
            label: `Collect ${formatPaise(duePaise)}`,
            onClick: () => {
              const target = selectedMembershipItem.student;
              setSelectedMembershipItem(null);
              setCollectTarget(target);
            },
          }
        : isPaused && canManageMembership
        ? {
            label: "Resume membership",
            onClick: () => {
              const target = selectedMembershipItem;
              setSelectedMembershipItem(null);
              void handleResume(target.studentId, target.studentName);
            },
          }
        : isExpiredOrExpiring && canManageMembership
        ? {
            label: "Renew pass",
            onClick: () => {
              const target = selectedMembershipItem.student;
              setSelectedMembershipItem(null);
              setRenewTarget(target);
            },
          }
        : null;

    const secondaryActions: DetailSheetAction[] = [];
    if (canManageMembership && !isPaused) {
      secondaryActions.push({
        id: "change-plan",
        label: "Change plan / seat",
        icon: ArrowLeftRight,
        onClick: () => {
          const target = selectedMembershipItem.student;
          setSelectedMembershipItem(null);
          setChangePlanTarget(target);
        },
      });
    }
    if (canManageMembership && !isPaused && !relEnd.isExpired) {
      secondaryActions.push({
        id: "pause-pass",
        label: isFrontDesk && !isOwner ? "Request pause / freeze" : "Pause / freeze pass",
        icon: PauseCircle,
        onClick: () => {
          const target = selectedMembershipItem;
          setSelectedMembershipItem(null);
          handleOpenPauseModal(target);
        },
      });
    }
    if (isPaused && canManageMembership) {
      secondaryActions.push({
        id: "resume-pass",
        label: "Resume pass",
        icon: PlayCircle,
        onClick: () => {
          const target = selectedMembershipItem;
          setSelectedMembershipItem(null);
          void handleResume(target.studentId, target.studentName);
        },
      });
    }
    secondaryActions.push({
      id: "whatsapp-remind",
      label: duePaise > 0 ? "Send WhatsApp reminder" : "Message on WhatsApp",
      icon: MessageCircle,
      onClick: () => {
        const target = selectedMembershipItem.student;
        setSelectedMembershipItem(null);
        void sendWhatsAppReminder(target);
      },
    });
    secondaryActions.push({
      id: "view-profile",
      label: "View student profile",
      icon: User,
      onClick: () => {
        const id = selectedMembershipItem.studentId;
        setSelectedMembershipItem(null);
        router.push(`/students/${encodeURIComponent(id)}`);
      },
    });
    if (canCancelRefund) {
      secondaryActions.push({
        id: "cancel-pass",
        label: "Cancel pass & refund",
        icon: Trash2,
        danger: true,
        confirmTitle: `Cancel pass for ${selectedMembershipItem.studentName}?`,
        confirmDescription:
          "This opens the cancellation form to choose a reason and optional refund.",
        confirmLabel: "Continue to Cancel",
        onClick: () => {
          const target = selectedMembershipItem.student;
          setSelectedMembershipItem(null);
          setCancelTarget(target);
        },
      });
    }

    return { primaryAction, secondaryActions, duePaise, m };
  })();

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title="Memberships & Passes"
        subtitle="Manage student plans, renewals, freeze cycles, and pending dues."
        hideOnMobile
        actions={
          <div className="flex items-center gap-2">
            {needsActionItems.length > 0 && (
              <Button
                variant="secondary"
                onClick={() => void handleBulkRemind()}
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#00A896]" />
                <span>Remind ({needsActionItems.length})</span>
              </Button>
            )}
            {canExportCsv && (
              <Button variant="secondary" onClick={handleExportCsv}>
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </Button>
            )}
            {canManageMembership && (
              <Button onClick={() => setShowCreateSheet(true)}>
                <Plus className="w-3.5 h-3.5" />
                <span>New Pass</span>
              </Button>
            )}
          </div>
        }
      />

      {/* Unified Calm Summary Bar (consistent across Mobile & Desktop) */}
      <SummaryBar
        items={[
          {
            label: "Needs Action",
            value: needsActionItems.length,
            subLabel: "Expiring, dues, or paused",
            tone: needsActionItems.length > 0 ? "warn" : "default",
          },
          {
            label: "Active Passes",
            value: activeGroupItems.length,
            subLabel: "Running smoothly",
            tone: "ok",
          },
          {
            label: "Ended Earlier",
            value: endedGroupItems.length,
            subLabel: "Past end date",
          },
          {
            label: "Dues To Collect",
            value: formatPaise(totalDuePaise),
            subLabel: "Pending fee balance",
            tone: totalDuePaise > 0 ? "bad" : "default",
          },
        ]}
      />

      {/* Search & Filter Strip */}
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
              { value: "ALL", label: "All", count: withPass.length },
              {
                value: "NEEDS_ACTION",
                label: "Needs action",
                count: needsActionItems.length,
              },
              { value: "ACTIVE", label: "Active", count: activeGroupItems.length },
              { value: "ENDED", label: "Ended", count: endedGroupItems.length },
              { value: "PAUSED", label: "Paused", count: pausedItems.length },
              ...(statusFilter === "EXPIRING"
                ? [{ value: "EXPIRING" as const, label: "Expiring 7d", count: filteredItems.length }]
                : []),
              ...(statusFilter === "DUES"
                ? [{ value: "DUES" as const, label: "With Dues", count: filteredItems.length }]
                : []),
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E7279] px-0.5 tabular-nums">
          <span>
            <strong className="text-[#0D2137] font-semibold">
              {needsActionItems.length}
            </strong>{" "}
            need action |{" "}
            <strong
              className={
                totalDuePaise > 0
                  ? "text-[#B91C1C] font-semibold"
                  : "text-[#0D2137] font-semibold"
              }
            >
              {formatPaise(totalDuePaise)}
            </strong>{" "}
            to collect
          </span>
          <SortControl
            value={sortKey}
            defaultValue={defaultKey}
            onChange={setSortKey}
            onReset={resetSort}
            options={[
              {
                key: "default",
                label: "Urgency",
                description: "Needs action, Active, then Ended earlier",
              },
              { key: "highest_dues", label: "Highest dues" },
              { key: "plan", label: "Plan" },
              { key: "shift", label: "Shift" },
              { key: "name_asc", label: "Name (A to Z)" },
            ]}
          />
        </div>
      </div>

      <Section variant="bleed">
        {/* Mobile & Tablet Clean 3-Data-Point Rows (no per-row buttons; tap row to open Details Sheet) */}
        <div className="lg:hidden">
          {groupedItems.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs space-y-3">
              <p>No memberships matching the current filter.</p>
              {canManageMembership && (
                <button
                  type="button"
                  onClick={() => setShowCreateSheet(true)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A896] text-white font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create First Pass</span>
                </button>
              )}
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
                  const isPaused =
                    m.status === "PAUSED" || item.studentStatus === "FROZEN";
                  const balanceDuePaise =
                    m.balanceDuePaise ?? rupeesToPaise(m.balanceDue);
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
                    : relEnd.isExpired
                    ? "Ended"
                    : balanceDuePaise > 0
                    ? "Dues"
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
                        balanceDuePaise > 0
                          ? `${formatPaise(balanceDuePaise)} due`
                          : undefined
                      }
                      onPress={() => setSelectedMembershipItem(item)}
                      primaryAction={null}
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
                      const isPaused =
                        m.status === "PAUSED" || item.studentStatus === "FROZEN";
                      const balanceDuePaise =
                        m.balanceDuePaise ?? rupeesToPaise(m.balanceDue);
                      const relEnd = formatRelativeMembershipEnd(
                        m.endDate,
                        todayIso
                      );
                      const desktopBadgeVariant = isPaused
                        ? "neutral"
                        : balanceDuePaise > 0 || relEnd.isExpired
                        ? "overdue"
                        : item.studentStatus === "EXPIRING" || relEnd.isExpiringSoon
                        ? "expiring"
                        : "active";
                      const desktopStatusLabel = isPaused
                        ? "Paused"
                        : relEnd.isExpired
                        ? "Ended"
                        : balanceDuePaise > 0
                        ? "Dues"
                        : item.studentStatus === "EXPIRING" || relEnd.isExpiringSoon
                        ? "Expiring"
                        : "Active";

                      return (
                        <tr
                          key={item.studentId}
                          onClick={() => setSelectedMembershipItem(item)}
                          className="hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-5">
                            <p className="font-semibold text-[#0D2137] text-sm">
                              {item.studentName}
                            </p>
                            <p className="text-xs text-[#64748B] font-mono">
                              {item.studentCode} | {item.phone}
                            </p>
                          </td>

                          <td className="py-3.5 px-4">
                            <p className="font-medium text-xs text-[#0D2137]">
                              {m.planName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {m.shiftName}
                            </p>
                          </td>

                          <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#0D2137]">
                            {m.seatCode}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums text-[#0D2137]">
                              <span>{formatShortDate(m.startDate)}</span>
                              <ArrowRight className="w-3 h-3 text-slate-400" />
                              <span
                                className={
                                  relEnd.isExpired ? "text-[#B91C1C] font-semibold" : ""
                                }
                              >
                                {formatShortDate(m.endDate)}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 font-mono tabular-nums text-xs">
                            <p className="font-medium text-[#0D2137]">
                              Paid:{" "}
                              {formatPaise(
                                m.paidAmountPaise ?? rupeesToPaise(m.paidAmount)
                              )}
                            </p>
                            {balanceDuePaise > 0 ? (
                              <p className="text-[11px] text-[#B91C1C] font-semibold">
                                Pending: {formatPaise(balanceDuePaise)}
                              </p>
                            ) : (
                              <p className="text-[11px] text-[#13633F]">
                                Settled
                              </p>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <Badge variant={desktopBadgeVariant}>
                              {desktopStatusLabel}
                            </Badge>
                          </td>

                          <td className="py-3.5 px-5 text-right">
                            <span className="text-xs font-semibold text-[#008F80] hover:underline">
                              Manage
                            </span>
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

      {/* Pause / Freeze Modal */}
      {pauseModalStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D2137]/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between text-[#0D2137]">
              <div className="flex items-center gap-2">
                <PauseCircle className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-base">
                  {isFrontDesk && !isOwner
                    ? `Request Pause for ${pauseModalStudent.studentName}`
                    : `Pause Membership for ${pauseModalStudent.studentName}`}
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
              Freezing pauses remaining validity days (up to plan pause limit) and extends the end date automatically on resume.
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
                  className="w-full min-h-[44px] px-3 text-base sm:text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#00A896]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pause Start Date
                  </label>
                  <input
                    type="date"
                    value={pauseStartDate}
                    onChange={(e) => setPauseStartDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 text-base sm:text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Expected Resume Date
                  </label>
                  <input
                    type="date"
                    value={expectedResumeDate}
                    min={pauseStartDate || undefined}
                    onChange={(e) => setExpectedResumeDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 text-base sm:text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPauseModalStudent(null)}
                className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmPause()}
                className="min-h-[44px] px-4 rounded-xl text-xs font-semibold bg-[#00A896] hover:bg-[#008f80] text-white cursor-pointer"
              >
                {isFrontDesk && !isOwner ? "Submit Request" : "Confirm Pause"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Details Bottom Sheet */}
      <MobileDetailSheet
        isOpen={Boolean(selectedMembershipItem)}
        onClose={() => setSelectedMembershipItem(null)}
        title={selectedMembershipItem?.studentName || "Membership Pass"}
        subtitle={
          selectedMetrics?.m
            ? `${selectedMetrics.m.planName} (${selectedMetrics.m.shiftName})`
            : undefined
        }
        fields={
          selectedMetrics?.m
            ? [
                {
                  label: "Seat",
                  value: selectedMetrics.m.seatCode,
                  mono: true,
                },
                {
                  label: "Validity",
                  value: selectedMetrics.m.endDate
                    ? formatShortDate(selectedMetrics.m.endDate)
                    : "N/A",
                },
                {
                  label: "Paid",
                  value: formatPaise(
                    selectedMetrics.m.paidAmountPaise ??
                      rupeesToPaise(selectedMetrics.m.paidAmount)
                  ),
                },
                {
                  label: "Due",
                  value:
                    selectedMetrics.duePaise > 0
                      ? formatPaise(selectedMetrics.duePaise)
                      : "Settled",
                },
              ]
            : []
        }
        primaryAction={selectedMetrics?.primaryAction || null}
        secondaryActions={selectedMetrics?.secondaryActions || []}
      />

      {/* Create Pass Sheet (+ FAB) */}
      <CreatePassSheet
        isOpen={showCreateSheet}
        onClose={() => setShowCreateSheet(false)}
        students={students}
        plans={plans}
        shifts={shifts}
        seats={seats}
        canOverridePrice={canOverridePrice}
        canCollect={canCollect}
        isOwner={isOwner}
        onNotify={showToast}
        onSuccess={async (receipt) => {
          await retryHydration();
          if (receipt) setActiveReceipt(receipt);
        }}
      />

      {/* Collect Dues Modal */}
      {collectTarget && (
        <CollectDuesModal
          isOpen={Boolean(collectTarget)}
          onClose={() => setCollectTarget(null)}
          student={collectTarget}
          onSubmit={async (amt, method, refId) => {
            const res = await recordPayment(
              collectTarget.id,
              amt,
              method,
              refId,
              "Dues collected from Passes"
            );
            showToast(
              res.message || "Payment recorded.",
              res.success ? "success" : "error"
            );
            if (res.receipt) setActiveReceipt(res.receipt);
            await retryHydration();
          }}
        />
      )}

      {/* Renew Pass Modal */}
      {renewTarget && (
        <RenewPlanModal
          isOpen={Boolean(renewTarget)}
          onClose={() => setRenewTarget(null)}
          student={renewTarget}
          plans={plans}
          shifts={shifts}
          seats={seats}
          onSubmit={async (planId, shiftId, seatId, paidAmount, method, refId) => {
            const res = await renewMembership(
              renewTarget.id,
              planId,
              shiftId,
              seatId,
              paidAmount,
              method,
              refId
            );
            showToast(
              res.message || "Membership renewed.",
              res.success ? "success" : "error"
            );
            if (res.receipt) setActiveReceipt(res.receipt);
            await retryHydration();
          }}
        />
      )}

      {/* Mid-Term Change Plan / Seat Sheet */}
      {changePlanTarget && (
        <ChangePlanSheet
          isOpen={Boolean(changePlanTarget)}
          onClose={() => setChangePlanTarget(null)}
          student={changePlanTarget}
          plans={plans}
          shifts={shifts}
          seats={seats}
          canCollect={canCollect}
          onNotify={showToast}
          onSuccess={async (receipt) => {
            await retryHydration();
            if (receipt) setActiveReceipt(receipt);
          }}
        />
      )}

      {/* Cancel Pass & Refund Sheet */}
      {cancelTarget && (
        <CancelPassSheet
          isOpen={Boolean(cancelTarget)}
          onClose={() => setCancelTarget(null)}
          student={cancelTarget}
          onNotify={showToast}
          onSuccess={async () => {
            await retryHydration();
          }}
        />
      )}
    </div>
  );
}
