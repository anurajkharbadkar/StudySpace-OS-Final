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
import { EntityCell, SeatPill, TableActionPill } from "@/components/ui/DataTable";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { MobileDetailSheet, type DetailSheetAction } from "@/components/ui/MobileDetailSheet";
import { Drawer } from "@/components/ui/Drawer";
import { useModuleSort } from "@/hooks/useModuleSort";
import {
  getPassGroup,
  sortPassesInGroup,
  type PassGroupKey,
  type PassSortKey,
} from "@/lib/domain/sorting";
import { RecordRow, type RecordRowTone } from "@/components/ui/RecordRow";
import { Section } from "@/components/ui/Section";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button, buttonClasses } from "@/components/ui/Button";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { ControlsRow } from "@/components/ui/ControlsRow";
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
  matchesSearchQuery,
} from "@/lib/domain/formatters";
import { formatPaise, formatWholeRupees, paiseToRupees, rupeesToPaise } from "@/lib/money";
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
    shiftsEnabled,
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
    const matchesSearch = matchesSearchQuery(
      searchQuery,
      [item.studentName, item.studentCode, m.seatCode],
      [item.phone]
    );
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
      showToast("No members need reminders right now.", "info");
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
        `Logged WhatsApp reminders for ${needsActionItems.length} member(s).`,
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
      showToast(`Resumed plan for ${studentName}.`, "success", {
        label: "Undo",
        onClick: () => {
          void pauseMembership(studentId, "Undo resume").then(() =>
            retryHydration()
          );
        },
      });
    } else {
      showToast(res.message || "Could not resume member plan.", "error");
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
      showToast(data.error || "Failed to pause member plan.", "error");
      return;
    }
    const targetId = pauseModalStudent.studentId;
    const targetName = pauseModalStudent.studentName;
    setPauseModalStudent(null);
    await retryHydration();
    if (data.requestSubmitted) {
      showToast(data.message || "Pause request submitted.", "info");
    } else {
      showToast(data.message || `Paused plan for ${targetName}.`, "success", {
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
      label: "Export Members CSV",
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
            label: "Add Member",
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
            label: "Resume member plan",
            onClick: () => {
              const target = selectedMembershipItem;
              setSelectedMembershipItem(null);
              void handleResume(target.studentId, target.studentName);
            },
          }
        : isExpiredOrExpiring && canManageMembership
        ? {
            label: "Renew member plan",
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
        label: isFrontDesk && !isOwner ? "Request pause / freeze" : "Pause / freeze plan",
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
        label: "Resume plan",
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
      label: "View member profile",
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
        label: "Cancel plan & refund",
        icon: Trash2,
        danger: true,
        confirmTitle: `Cancel plan for ${selectedMembershipItem.studentName}?`,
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

  const desktopOverflowItems: PageHeaderOverflowItem[] = [];
  if (needsActionItems.length > 0) {
    desktopOverflowItems.push({
      id: "bulk-remind",
      label: `Bulk Remind (${needsActionItems.length})`,
      icon: MessageCircle,
      onClick: () => void handleBulkRemind(),
    });
  }
  if (canExportCsv) {
    desktopOverflowItems.push({
      id: "export-passes-csv",
      label: "Export Members CSV",
      icon: Download,
      onClick: handleExportCsv,
    });
  }

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Active Members"
        hideOnMobile
        overflowItems={desktopOverflowItems}
        actions={
          canManageMembership ? (
            <Button onClick={() => setShowCreateSheet(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>Add Member</span>
            </Button>
          ) : null
        }
      />

      {/* Unified Summary Strip */}
      <SummaryStrip
        mainLabel="Need action"
        mainValue={needsActionItems.length}
        secondary={[
          {
            label: "to collect",
            value: formatWholeRupees(totalDuePaise),
            tone: totalDuePaise > 0 ? "bad" : "default",
          },
          { label: "active", value: activeGroupItems.length },
          { label: "ended", value: endedGroupItems.length },
        ]}
        desktopItems={[
          {
            label: "Needs Action",
            value: needsActionItems.length,
            tone: needsActionItems.length > 0 ? "warn" : "default",
          },
          {
            label: "Dues To Collect",
            value: formatWholeRupees(totalDuePaise),
            tone: totalDuePaise > 0 ? "bad" : "default",
          },
          { label: "Active", value: activeGroupItems.length },
          { label: "Ended", value: endedGroupItems.length },
        ]}
        breakdownTitle="Active Members Summary"
        breakdownRows={[
          { label: "Needs Action", value: needsActionItems.length, tone: needsActionItems.length > 0 ? "warn" : "default" },
          { label: "Active", value: activeGroupItems.length, tone: "ok" },
          { label: "Ended", value: endedGroupItems.length },
          { label: "Paused", value: pausedItems.length },
          { label: "Total Dues", value: formatPaise(totalDuePaise), tone: totalDuePaise > 0 ? "bad" : "default" },
        ]}
      />

      {/* Controls Row */}
      <ControlsRow
        dataGuide="passes-controls"
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search name, code, phone, seat..."
        filterAriaLabel="Filter active members"
        filterValue={statusFilter}
        onFilterChange={(next) =>
          setStatusFilter((prev) => (next === "ALL" ? "ALL" : prev === next ? "ALL" : next))
        }
        chips={[
          { value: "ALL", label: "All", count: withPass.length },
          {
            value: "NEEDS_ACTION",
            label: "Needs action",
            count: needsActionItems.length,
            dotTone: needsActionItems.length > 0 ? "red" : undefined,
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
        resultCount={filteredItems.length}
        resultNoun={filteredItems.length === 1 ? "member" : "members"}
        sortValue={sortKey}
        defaultSortValue={defaultKey}
        onSortChange={setSortKey}
        onSortReset={resetSort}
        sortOptions={[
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

      <div data-guide="passes-list">
      <Section variant="list">
        {/* Mobile & Tablet Text-Led 2-Line Rows (no avatars on Passes) */}
        <div className="lg:hidden">
          {groupedItems.length === 0 ? (
            <EmptyState
              icon={CreditCard}
              title={withPass.length === 0 ? "No active members yet" : "No members match the current filter"}
              description={
                withPass.length === 0
                  ? "Assign a monthly or quarterly plan to track member validity dates and renewals."
                  : "Try clearing your search or status filter."
              }
              primaryAction={
                searchQuery || statusFilter !== "ALL"
                  ? {
                      label: "Clear filters",
                      variant: "secondary",
                      onClick: () => {
                        setSearchQuery("");
                        setStatusFilter("ALL");
                      },
                    }
                  : canManageMembership
                  ? {
                      label: "Add member",
                      icon: Plus,
                      onClick: () => setShowCreateSheet(true),
                    }
                  : undefined
              }
            />
          ) : (
            groupedItems.map((group) => (
              <div key={group.key}>
                <div className="px-4 py-2 bg-page border-y border-line text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                  {group.label}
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
                    : relEnd.isExpired || item.studentStatus === "EXPIRING" || relEnd.isExpiringSoon
                    ? relEnd.compactLabel
                    : balanceDuePaise > 0
                    ? "Dues"
                    : "Active";

                  const timelineContext =
                    isPaused && m.endDate
                      ? relEnd.compactLabel.replace(/^Ends\s+/i, "Until ")
                      : !isPaused &&
                        m.endDate &&
                        !relEnd.isExpired &&
                        !relEnd.isExpiringSoon &&
                        relEnd.daysRemaining !== 0
                      ? relEnd.compactLabel
                      : null;

                  return (
                    <RecordRow
                      key={item.studentId}
                      showDivider={idx > 0}
                      title={item.studentName}
                      status={{ tone: statusTone, label: statusLabel }}
                      context={[
                        timelineContext,
                        m.planName,
                        shiftsEnabled ? m.shiftName : null,
                      ].filter(Boolean)}
                      keyMetric={balanceDuePaise > 0 ? formatWholeRupees(balanceDuePaise) : ""}
                      keyUnit={balanceDuePaise > 0 ? "due" : undefined}
                      keyTone={balanceDuePaise > 0 ? "bad" : "default"}
                      onPress={() => setSelectedMembershipItem(item)}
                      primaryAction={null}
                    />
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Active Members Table (Desktop — directly on page background) */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="h-10 bg-page sticky top-0 z-20 border-b border-line text-fg-3 text-overline font-semibold uppercase tracking-[0.06em]">
                <th className="py-2 px-4">Member</th>
                <th className="py-2 px-4">Plan &amp; Shift</th>
                <th className="py-2 px-4">Seat</th>
                <th className="py-2 px-4">Validity Window</th>
                <th className="py-2 px-4 text-right">Fees &amp; Dues</th>
                <th className="py-2 px-4">Status</th>
                <th className="py-2 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {groupedItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-0">
                    <EmptyState
                      icon={CreditCard}
                      title={
                        withPass.length === 0 ? "No active members yet" : "No members match the current filter"
                      }
                      description={
                        withPass.length === 0
                          ? "Assign a monthly or quarterly plan to track member validity dates and renewals."
                          : "Try clearing your search or status filter."
                      }
                      primaryAction={
                        searchQuery || statusFilter !== "ALL"
                          ? {
                              label: "Clear filters",
                              variant: "secondary",
                              onClick: () => {
                                setSearchQuery("");
                                setStatusFilter("ALL");
                              },
                            }
                          : canManageMembership
                          ? {
                              label: "Add member",
                              icon: Plus,
                              onClick: () => setShowCreateSheet(true),
                            }
                          : undefined
                      }
                    />
                  </td>
                </tr>
              ) : (
                groupedItems.map((group) => (
                  <React.Fragment key={group.key}>
                    <tr className="bg-page border-b border-line">
                      <td
                        colSpan={7}
                        className="py-2 px-4 text-overline font-semibold uppercase tracking-[0.06em] text-fg-3"
                      >
                        {group.label}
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
                          className="h-[52px] border-b border-line hover:bg-sunken transition-colors duration-[120ms] cursor-pointer group"
                        >
                          <td className="py-2 px-4">
                            <EntityCell
                              title={item.studentName}
                              code={item.studentCode}
                              subtitle={item.phone}
                            />
                          </td>

                          <td className="py-2 px-4">
                            <p className="font-medium text-sm text-fg">
                              {m.planName}
                            </p>
                            {shiftsEnabled && m.shiftName && (
                              <p className="text-caption text-fg-3">
                                {m.shiftName}
                              </p>
                            )}
                          </td>

                          <td className="py-2 px-4">
                            <SeatPill seatCode={m.seatCode} />
                          </td>

                          <td className="py-2 px-4">
                            <div className="flex items-center gap-1.5 text-secondary tabular-nums text-fg-2">
                              <span>{formatShortDate(m.startDate)}</span>
                              <ArrowRight
                                aria-hidden="true"
                                className="w-3 h-3 text-fg-3"
                                strokeWidth={1.75}
                              />
                              <span
                                className={
                                  relEnd.isExpired ? "text-bad font-semibold" : ""
                                }
                              >
                                {formatShortDate(m.endDate)}
                              </span>
                            </div>
                          </td>

                          <td className="py-2 px-4 text-right tabular-nums text-sm">
                            <p className="font-semibold text-fg">
                              {formatWholeRupees(
                                m.paidAmountPaise ?? rupeesToPaise(m.paidAmount)
                              )}
                            </p>
                            {balanceDuePaise > 0 && (
                              <p className="text-caption text-bad font-medium">
                                {formatWholeRupees(balanceDuePaise)} due
                              </p>
                            )}
                          </td>

                          <td className="py-2 px-4">
                            <Badge variant={desktopBadgeVariant} dot>
                              {desktopStatusLabel}
                            </Badge>
                          </td>

                          <td className="py-2 px-4 text-right">
                            <TableActionPill
                              label="Manage"
                              showChevron
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedMembershipItem(item);
                              }}
                            />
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
      </div>

      {/* Pause / Freeze Drawer */}
      <Drawer
        isOpen={Boolean(pauseModalStudent)}
        onClose={() => setPauseModalStudent(null)}
        title={
          pauseModalStudent
            ? isFrontDesk && !isOwner
              ? `Request Pause for ${pauseModalStudent.studentName}`
              : `Pause Plan for ${pauseModalStudent.studentName}`
            : "Pause Plan"
        }
        width="max-w-[480px]"
      >
        {pauseModalStudent && (
          <div className="space-y-4">
            <p className="text-secondary text-fg-3">
              Freezing pauses remaining validity days (up to plan pause limit) and extends the end date automatically on resume.
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-secondary font-medium text-fg mb-1.5">
                  Reason for Pause
                </label>
                <input
                  type="text"
                  placeholder="e.g. UPSC Mains exam trip, family emergency"
                  value={pauseReason}
                  onChange={(e) => setPauseReason(e.target.value)}
                  className="w-full min-h-11 lg:min-h-10 px-3 text-base lg:text-sm rounded-control border border-line-strong bg-surface text-fg focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-secondary font-medium text-fg mb-1.5">
                    Pause Start Date
                  </label>
                  <input
                    type="date"
                    value={pauseStartDate}
                    onChange={(e) => setPauseStartDate(e.target.value)}
                    className="w-full min-h-11 lg:min-h-10 px-3 text-base lg:text-sm rounded-control border border-line-strong bg-surface text-fg focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
                  />
                </div>
                <div>
                  <label className="block text-secondary font-medium text-fg mb-1.5">
                    Expected Resume Date
                  </label>
                  <input
                    type="date"
                    value={expectedResumeDate}
                    min={pauseStartDate || undefined}
                    onChange={(e) => setExpectedResumeDate(e.target.value)}
                    className="w-full min-h-11 lg:min-h-10 px-3 text-base lg:text-sm rounded-control border border-line-strong bg-surface text-fg focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => setPauseModalStudent(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={() => void handleConfirmPause()}
              >
                {isFrontDesk && !isOwner ? "Submit Request" : "Confirm Pause"}
              </Button>
            </div>
          </div>
        )}
      </Drawer>

      {/* Details Bottom Sheet */}
      <MobileDetailSheet
        isOpen={Boolean(selectedMembershipItem)}
        onClose={() => setSelectedMembershipItem(null)}
        title={selectedMembershipItem?.studentName || "Active Member"}
        subtitle={
          selectedMetrics?.m
            ? shiftsEnabled && selectedMetrics.m.shiftName
              ? `${selectedMetrics.m.planName} (${selectedMetrics.m.shiftName})`
              : selectedMetrics.m.planName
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
        shiftsEnabled={shiftsEnabled}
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
              "Dues collected from Active Members"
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

      {/* Renew Plan Modal */}
      {renewTarget && (
        <RenewPlanModal
          isOpen={Boolean(renewTarget)}
          onClose={() => setRenewTarget(null)}
          student={renewTarget}
          students={students}
          plans={plans}
          shifts={shifts}
          shiftsEnabled={shiftsEnabled}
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
              res.message || "Member plan renewed.",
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
          students={students}
          plans={plans}
          shifts={shifts}
          shiftsEnabled={shiftsEnabled}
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
