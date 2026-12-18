"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  UserPlus,
  Phone,
  Mail,
  Download,
  MessageCircle,
  AlertTriangle,
  RefreshCw,
  Upload,
  CreditCard,
  Pencil,
  Armchair,
  Pause,
  Inbox,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import {
  useRegisterMobileActions,
  type TopbarMenuItem,
} from "@/context/TopbarActionsContext";
import { Badge } from "@/components/ui/Badge";
import { EntityCell, SeatPill, TableActionPill } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/Drawer";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { RecordRow } from "@/components/ui/RecordRow";
import { Section } from "@/components/ui/Section";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { ControlsRow } from "@/components/ui/ControlsRow";
import { buttonClasses } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { BulkImportModal } from "@/components/students/BulkImportModal";
import { StudentRequestsQueue } from "@/components/students/StudentRequestsQueue";
import { OwnerPinPromptModal } from "@/components/ui/OwnerPinPromptModal";
import { Student, AttendanceRecord } from "@/types";
import {
  formatRelativeMembershipEnd,
  getTodayIstDateString,
} from "@/lib/domain/formatters";
import { deriveStudentRecordState } from "@/lib/domain/student-actions";
import { sortStudents, type StudentSortKey } from "@/lib/domain/sorting";
import { useModuleSort } from "@/hooks/useModuleSort";
import { formatPaise, formatWholeRupees, rupeesToPaise } from "@/lib/money";
import { buildDuesReminderWhatsAppLink } from "@/lib/whatsapp";

export default function StudentsDirectoryPage() {
  const router = useRouter();
  const {
    students,
    recordPayment,
    refundDeposit,
    payments,
    attendance,
    currentTenantId,
    tenantMeta,
    sessionUser,
    currentRole,
    isHydrating,
    hydrationError,
    retryHydration,
    exportCsv,
    hasUserPermission,
    showToast,
  } = useStudySpace();

  const canCollectPayments = hasUserPermission("PAYMENT_COLLECT");
  const canIssueRefunds = hasUserPermission("REFUND_ISSUE");
  const canUnmaskPii = hasUserPermission("STUDENT_PII_UNMASK");
  const canTransferSeat = hasUserPermission("SEAT_ALLOCATE");

  const [showBulkImport, setShowBulkImport] = useState(false);
  const [showRequestsDrawer, setShowRequestsDrawer] = useState(false);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const canViewAppRequests = hasUserPermission("STUDENT_APP_VIEW");
  const canDecideAppRequests = hasUserPermission("STUDENT_REQUEST_DECIDE");

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "NEEDS_ACTION" | "ACTIVE" | "ENDED"
  >("ALL");
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [mobileActionStudent, setMobileActionStudent] = useState<Student | null>(null);
  const [activeTab, setActiveTab] = useState<"overview" | "memberships" | "payments" | "attendance">("overview");
  const [visibleLimit, setVisibleLimit] = useState(25);
  const [todayIso, setTodayIso] = useState("");

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        setTodayIso(getTodayIstDateString());
        if (typeof window !== "undefined") {
          const sp = new URLSearchParams(window.location.search);
          if (sp.get("requests") === "1") {
            setShowRequestsDrawer(true);
          }
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!canViewAppRequests) return;
    let cancelled = false;
    fetch("/api/student-requests", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { success?: boolean; requests?: Array<{ status: string }> } | null) => {
        if (!cancelled && json?.success && Array.isArray(json.requests)) {
          setPendingRequestsCount(
            json.requests.filter((r) => r.status === "SENT" || r.status === "SEEN").length
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canViewAppRequests, showRequestsDrawer]);

  const handleResumeMembership = async (student: Student) => {
    try {
      const res = await fetch("/api/memberships/resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: student.id,
          reason: "Resumed from student directory",
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showToast(data?.error || "Failed to resume membership.", "error");
        return;
      }
      await retryHydration();
      showToast(`Resumed membership for ${student.fullName}`, "success");
    } catch {
      showToast("Network error while resuming membership.", "error");
    }
  };

  const handlePauseMembership = async (student: Student) => {
    try {
      const res = await fetch("/api/memberships/pause", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: student.id,
          reason: "Paused from student directory",
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showToast(data?.error || "Failed to freeze membership.", "error");
        return;
      }
      await retryHydration();
      showToast(`Membership frozen for ${student.fullName}.`, "success", {
        label: "Undo",
        onClick: () => {
          void handleResumeMembership(student);
        },
      });
    } catch {
      showToast("Network error while freezing membership.", "error");
    }
  };

  // Payment modal in drawer
  const [showPaymentInput, setShowPaymentInput] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "UPI">("UPI");

  // Deposit refund + Owner PIN step-up state
  const [showRefundInput, setShowRefundInput] = useState(false);
  const [refundMethod, setRefundMethod] = useState<"CASH" | "UPI">("CASH");
  const [refundReason, setRefundReason] = useState("Security Deposit Refund & Seat Vacate");
  const [isRefunding, setIsRefunding] = useState(false);
  const [showOwnerPinModal, setShowOwnerPinModal] = useState(false);

  const {
    sortKey,
    defaultKey,
    setSortKey,
    resetSort,
    stabilizeOrder,
  } = useModuleSort<StudentSortKey>({
    moduleKey: "students",
    userId: sessionUser?.id || currentTenantId,
  });

  // Sort first with stable snapshot, then filter so rows never jump after inline actions
  const sortedStudents = stabilizeOrder(
    sortStudents(students, sortKey, todayIso),
    (s) => s.id
  );
  const filteredStudents = sortedStudents.filter((s) => {
    const matchesSearch =
      s.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.phone.includes(searchQuery) ||
      s.studentCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.activeMembership?.seatCode && s.activeMembership.seatCode.toLowerCase().includes(searchQuery.toLowerCase()));

    const balPaise =
      s.activeMembership?.balanceDuePaise ??
      rupeesToPaise(s.activeMembership?.balanceDue || 0);
    const needsAction =
      s.status === "EXPIRING" || s.status === "OVERDUE" || balPaise > 0;
    const isEnded =
      s.status === "EXITED" ||
      s.status === "INACTIVE" ||
      s.status === "FROZEN" ||
      (!s.activeMembership && !needsAction && s.status !== "ACTIVE");

    const matchesStatus =
      statusFilter === "ALL"
        ? true
        : statusFilter === "NEEDS_ACTION"
        ? needsAction
        : statusFilter === "ACTIVE"
        ? s.status === "ACTIVE" && !needsAction
        : isEnded;

    return matchesSearch && matchesStatus;
  });

  const libraryName =
    tenantMeta?.name ||
    (currentTenantId === "tenant-zenith" ? "Zenith Reading Hall" : "Study Library");

  const handleSendWhatsAppReminder = (student: Student) => {
    const balanceDuePaise =
      student.activeMembership?.balanceDuePaise ??
      rupeesToPaise(student.activeMembership?.balanceDue || 0);
    const waUrl = buildDuesReminderWhatsAppLink({
      phone: student.phone,
      studentName: student.fullName,
      libraryName,
      shiftName: student.activeMembership?.shiftName || "Study Shift",
      expiryDate: student.activeMembership?.endDate,
      seatCode: student.activeMembership?.seatCode || "FLEX",
      balanceDuePaise,
    });
    if (!waUrl) {
      showToast("Valid student mobile number is required for WhatsApp reminders.", "warning");
      return;
    }
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  const handleRecordPayment = async () => {
    if (!selectedStudent || paymentAmount <= 0) return;
    const res = await recordPayment(selectedStudent.id, paymentAmount, paymentMethod);
    if (res.success) {
      showToast(`Recorded payment of ${formatPaise(rupeesToPaise(paymentAmount))} for ${selectedStudent.fullName}`, "success");
      setShowPaymentInput(false);
      // Refresh local selected student
      const updated = students.find((s) => s.id === selectedStudent.id);
      if (updated) setSelectedStudent(updated);
    } else if (res.message) {
      showToast(res.message, "error");
    }
  };

  const executeDepositRefund = async (ownerOverrideToken?: string) => {
    if (!selectedStudent) return;
    setIsRefunding(true);
    try {
      const res = await refundDeposit(selectedStudent.id, {
        method: refundMethod,
        reason: refundReason.trim() || "Security Deposit Refund & Seat Vacate",
        vacateSeat: true,
        ownerOverrideToken,
      });
      if (!res.success) {
        if (res.requiresOwnerPin) {
          setShowOwnerPinModal(true);
          return;
        }
        showToast(res.message || "Unable to process deposit refund.", "error");
        return;
      }
      showToast(
        res.message || `Refunded deposit for ${selectedStudent.fullName}.`,
        "success"
      );
      setShowRefundInput(false);
      setSelectedStudent(null);
    } finally {
      setIsRefunding(false);
    }
  };

  const canAdmit = hasUserPermission("ADMISSION_CREATE");
  const canExportCsv = hasUserPermission("CSV_EXPORT");

  const mobileMenuItems: TopbarMenuItem[] = [];
  if (canViewAppRequests) {
    mobileMenuItems.push({
      id: "student-requests",
      label:
        pendingRequestsCount > 0
          ? `Student Requests (${pendingRequestsCount})`
          : "Student Requests",
      icon: Inbox,
      onClick: () => setShowRequestsDrawer(true),
    });
  }
  if (canExportCsv && canAdmit) {
    mobileMenuItems.push({
      id: "import-csv",
      label: "Import Students CSV",
      icon: Upload,
      onClick: () => setShowBulkImport(true),
    });
  }
  if (canExportCsv) {
    mobileMenuItems.push({
      id: "export-csv",
      label: "Export Students CSV",
      icon: Download,
      onClick: () => exportCsv("students"),
    });
  }

  useRegisterMobileActions(
    {
      hideMobileSearch: true,
      menuItems: mobileMenuItems,
      fab: canAdmit
        ? {
            label: "Admit",
            href: "/admissions/new",
            hidden:
              showBulkImport ||
              Boolean(selectedStudent) ||
              Boolean(mobileActionStudent),
          }
        : null,
    },
    [
      canAdmit,
      canExportCsv,
      showBulkImport,
      Boolean(selectedStudent),
      Boolean(mobileActionStudent),
    ]
  );

  const desktopOverflowItems: PageHeaderOverflowItem[] = [];
  if (canExportCsv && canAdmit) {
    desktopOverflowItems.push({
      id: "import-csv",
      label: "Import Students CSV",
      icon: Upload,
      onClick: () => setShowBulkImport(true),
    });
  }
  if (canExportCsv) {
    desktopOverflowItems.push({
      id: "export-csv",
      label: "Export Students CSV",
      icon: Download,
      onClick: () => exportCsv("students"),
    });
  }

  return (
    <div className="space-y-2.5 lg:space-y-4">
      {/* Page Title & Minimal Actions (Desktop lg+; Mobile uses TopNavbar ⋯ + FAB) */}
      <PageHeader
        title="Student Registry"
        hideOnMobile
        overflowItems={desktopOverflowItems}
        actions={
          <div className="flex items-center gap-2">
            {canViewAppRequests && (
              <button
                type="button"
                onClick={() => setShowRequestsDrawer(true)}
                className={buttonClasses({ variant: "secondary" })}
              >
                <Inbox className="w-3.5 h-3.5" />
                <span>
                  Requests{pendingRequestsCount > 0 ? ` (${pendingRequestsCount})` : ""}
                </span>
              </button>
            )}
            {canAdmit && (
              <Link
                href="/admissions/new"
                className={buttonClasses({ variant: "primary" })}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>New Admission</span>
              </Link>
            )}
          </div>
        }
      />

      {/* Hydration Error Banner */}
      {hydrationError && (
        <div
          role="alert"
          className="py-2 flex items-center justify-between gap-3 text-secondary text-bad"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>{hydrationError}</span>
          </div>
          <button
            type="button"
            onClick={() => void retryHydration()}
            className={buttonClasses({ variant: "link", size: "sm" })}
          >
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
            Retry
          </button>
        </div>
      )}

      {/* Unified Summary Strip + Controls Row */}
      {(() => {
        const activeRunningCount = students.filter(
          (s) => s.status === "ACTIVE" || s.status === "EXPIRING"
        ).length;
        const expiringCount = students.filter((s) => s.status === "EXPIRING").length;
        const needsActionCount = students.filter((s) => {
          const bal =
            s.activeMembership?.balanceDuePaise ??
            rupeesToPaise(s.activeMembership?.balanceDue || 0);
          return s.status === "EXPIRING" || s.status === "OVERDUE" || bal > 0;
        }).length;
        const activeClearCount = students.filter((s) => {
          const bal =
            s.activeMembership?.balanceDuePaise ??
            rupeesToPaise(s.activeMembership?.balanceDue || 0);
          return s.status === "ACTIVE" && bal <= 0;
        }).length;
        const endedCount = students.filter((s) => {
          const bal =
            s.activeMembership?.balanceDuePaise ??
            rupeesToPaise(s.activeMembership?.balanceDue || 0);
          const needs =
            s.status === "EXPIRING" || s.status === "OVERDUE" || bal > 0;
          return (
            s.status === "EXITED" ||
            s.status === "INACTIVE" ||
            s.status === "FROZEN" ||
            (!s.activeMembership && !needs && s.status !== "ACTIVE")
          );
        }).length;
        const totalDuePaise = students.reduce((acc, s) => {
          const bal =
            s.activeMembership?.balanceDuePaise ??
            rupeesToPaise(s.activeMembership?.balanceDue || 0);
          return acc + (bal > 0 ? bal : 0);
        }, 0);

        return (
          <>
            <SummaryStrip
              mainLabel="Active students"
              mainValue={activeRunningCount}
              secondary={[
                { label: "expiring", value: expiringCount, tone: expiringCount > 0 ? "warn" : "default" },
                {
                  label: "due",
                  value: formatWholeRupees(totalDuePaise),
                  tone: totalDuePaise > 0 ? "bad" : "default",
                },
              ]}
              desktopItems={[
                { label: "Active Students", value: activeRunningCount },
                { label: "Expiring Soon", value: expiringCount, tone: expiringCount > 0 ? "warn" : "default" },
                {
                  label: "Dues Pending",
                  value: formatWholeRupees(totalDuePaise),
                  tone: totalDuePaise > 0 ? "bad" : "default",
                },
              ]}
              breakdownTitle="Student Summary"
              breakdownRows={[
                { label: "Active Students", value: activeRunningCount },
                { label: "Needs Action", value: needsActionCount, tone: needsActionCount > 0 ? "bad" : "default" },
                { label: "Expiring", value: expiringCount, tone: expiringCount > 0 ? "warn" : "default" },
                { label: "Active (No Issues)", value: activeClearCount, tone: "ok" },
                { label: "Ended", value: endedCount },
                {
                  label: "Total Dues",
                  value: formatPaise(totalDuePaise),
                  tone: totalDuePaise > 0 ? "bad" : "default",
                },
              ]}
            />

            <ControlsRow
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              searchPlaceholder="Search name, mobile, ID, seat..."
              filterAriaLabel="Filter members"
              filterValue={statusFilter}
              onFilterChange={(next) =>
                setStatusFilter((prev) => (next === "ALL" ? "ALL" : prev === next ? "ALL" : next))
              }
              chips={[
                { value: "ALL", label: "All", count: students.length },
                {
                  value: "NEEDS_ACTION",
                  label: "Needs action",
                  count: needsActionCount !== expiringCount ? needsActionCount : undefined,
                  dotTone: needsActionCount > 0 ? "red" : undefined,
                },
                {
                  value: "ACTIVE",
                  label: "Active",
                  count: activeClearCount !== activeRunningCount ? activeClearCount : undefined,
                },
                { value: "ENDED", label: "Ended", count: endedCount },
              ]}
              resultCount={filteredStudents.length}
              resultNoun={filteredStudents.length === 1 ? "student" : "students"}
              sortValue={sortKey}
              defaultSortValue={defaultKey}
              onSortChange={setSortKey}
              onSortReset={resetSort}
              sortOptions={[
                { key: "default", label: "Urgency", description: "Needs action first, then soonest end date" },
                { key: "name_asc", label: "Name (A to Z)" },
                { key: "newest_joined", label: "Newest joined" },
                { key: "highest_dues", label: "Highest dues" },
                { key: "seat_number", label: "Seat number" },
              ]}
            />
          </>
        );
      })()}

      {/* Students Data Table or Loading Skeleton */}
      {isHydrating ? (
        <div
          data-testid="loading-skeleton"
          aria-busy="true"
          className="py-2 space-y-3 animate-pulse"
        >
          <div className="h-5 w-48 bg-sunken rounded-tag" />
          <div className="h-14 w-full bg-sunken rounded-control" />
          <div className="h-14 w-full bg-sunken rounded-control" />
          <div className="h-14 w-full bg-sunken rounded-control" />
        </div>
      ) : (
      <Section variant="list">
        {/* Mobile & Tablet 2-Line RecordRows */}
        <div className="lg:hidden">
          {filteredStudents.length === 0 ? (
            <div className="py-12 px-4 text-center text-fg-3 space-y-3">
              {searchQuery || statusFilter !== "ALL" ? (
                <>
                  <p className="text-sm font-medium text-fg">
                    {searchQuery.trim()
                      ? `No students match '${searchQuery.trim()}'`
                      : "No students match the selected filter."}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setStatusFilter("ALL");
                    }}
                    className={buttonClasses({ variant: "link", size: "md" })}
                  >
                    Clear filters
                  </button>
                </>
              ) : (
                <>
                  <p className="text-base font-semibold text-fg">No students yet.</p>
                  <p className="text-secondary text-fg-3">
                    Add your first student to assign a seat and pass.
                  </p>
                  <Link
                    href="/admissions/new"
                    className={buttonClasses({ variant: "primary", size: "md" })}
                  >
                    <UserPlus className="w-4 h-4" strokeWidth={1.75} />
                    <span>Add student</span>
                  </Link>
                </>
              )}
            </div>
          ) : (
            <>
              {filteredStudents.slice(0, visibleLimit).map((student, idx) => {
                const derived = deriveStudentRecordState(student, todayIso, {
                  canAdmit,
                  canCollectPayments,
                  canTransferSeat,
                });
                const { balancePaise, hasDues, relEnd, statusTone, statusLabel } =
                  derived;

                const primaryAction = derived.rowAction
                  ? {
                      label: derived.rowAction.label,
                      tone: "link" as const,
                      onClick: () => {
                        if (derived.rowAction?.kind === "RESUME") {
                          void handleResumeMembership(student);
                        } else if (derived.rowAction?.kind === "REMIND") {
                          handleSendWhatsAppReminder(student);
                        } else {
                          router.push(
                            `/students/${encodeURIComponent(student.id)}?action=renew`
                          );
                        }
                      },
                      ariaLabel: `${derived.rowAction.label} ${student.fullName}`,
                    }
                  : null;

                return (
                  <RecordRow
                    key={student.id}
                    showDivider={idx > 0}
                    avatarText=""
                    title={student.fullName}
                    status={{ tone: statusTone, label: statusLabel }}
                    context={[
                      student.activeMembership?.seatCode || "FLEX",
                      student.activeMembership?.planName || "No active plan",
                    ]}
                    keyMetric={hasDues ? formatWholeRupees(balancePaise) : relEnd.keyValue}
                    keyUnit={hasDues ? "due" : relEnd.keyUnit}
                    keyTone={hasDues ? "bad" : "default"}
                    onPress={() => {
                      setMobileActionStudent(student);
                    }}
                    primaryAction={primaryAction}
                  />
                );
              })}
              {filteredStudents.length > visibleLimit && (
                <div className="p-3 text-center border-t border-line">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 25)}
                    className={buttonClasses({ variant: "link", size: "md" })}
                  >
                    Load more ({filteredStudents.length - visibleLimit} remaining)
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="h-10 bg-page sticky top-0 z-20 text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 border-b border-line">
                <th className="py-2 px-4">Student</th>
                <th className="py-2 px-4">Seat</th>
                <th className="py-2 px-4">Shift &amp; Plan</th>
                <th className="py-2 px-4">Status</th>
                <th className="py-2 px-4">Expires</th>
                <th className="py-2 px-4 text-right">Balance</th>
                <th className="py-2 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-6 text-center text-fg-3">
                    <div className="space-y-3">
                      {searchQuery || statusFilter !== "ALL" ? (
                        <>
                          <p className="text-sm font-medium text-fg">
                            {searchQuery.trim()
                              ? `No students match '${searchQuery.trim()}'`
                              : "No students match the selected filter."}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery("");
                              setStatusFilter("ALL");
                            }}
                            className={buttonClasses({ variant: "link", size: "md" })}
                          >
                            Clear filters
                          </button>
                        </>
                      ) : (
                        <>
                          <p className="text-base font-semibold text-fg">
                            No students yet.
                          </p>
                          <p className="text-secondary text-fg-3">
                            Add your first student to assign a seat and pass.
                          </p>
                          <Link
                            href="/admissions/new"
                            className={buttonClasses({ variant: "primary", size: "md" })}
                          >
                            <UserPlus className="w-4 h-4" strokeWidth={1.75} />
                            <span>Add student</span>
                          </Link>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredStudents.slice(0, visibleLimit).map((student) => {
                  const derived = deriveStudentRecordState(student, todayIso, {
                    canAdmit,
                    canCollectPayments,
                    canTransferSeat,
                  });
                  const { balancePaise, relEnd, statusTone, statusLabel } = derived;
                  const badgeVariant =
                    statusTone === "bad"
                      ? "overdue"
                      : statusTone === "warn"
                      ? "expiring"
                      : statusTone === "neutral"
                      ? "neutral"
                      : "active";
                  return (
                    <tr
                      key={student.id}
                      onClick={() => {
                        router.push(`/students/${encodeURIComponent(student.id)}`);
                      }}
                      className="h-[52px] border-b border-line hover:bg-sunken transition-colors duration-[120ms] cursor-pointer group"
                    >
                      <td className="py-2 px-4">
                        <EntityCell
                          showAvatar
                          title={student.fullName}
                          code={student.studentCode}
                          subtitle={student.phone}
                        />
                      </td>

                      <td className="py-2 px-4">
                        <SeatPill seatCode={student.activeMembership?.seatCode} />
                      </td>

                      <td className="py-2 px-4">
                        <p className="text-sm font-medium text-fg">
                          {student.activeMembership?.planName || "No active plan"}
                        </p>
                        <p className="text-caption text-fg-3">
                          {student.activeMembership?.shiftName || "Unassigned"}
                        </p>
                      </td>

                      <td className="py-2 px-4">
                        <Badge variant={badgeVariant} dot>{statusLabel}</Badge>
                      </td>

                      <td className="py-2 px-4 text-secondary tabular-nums text-fg-2">
                        {student.activeMembership?.endDate ? relEnd.summaryText : "—"}
                      </td>

                      <td className="py-2 px-4 text-right tabular-nums font-semibold text-sm">
                        <span className={balancePaise > 0 ? "text-bad" : "text-fg"}>
                          {balancePaise > 0
                            ? `${formatWholeRupees(balancePaise)} due`
                            : formatWholeRupees(balancePaise)}
                        </span>
                      </td>

                      <td className="py-2 px-4 text-right">
                        <TableActionPill
                          label="View"
                          showChevron
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedStudent(student);
                            setActiveTab("memberships");
                          }}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          {filteredStudents.length > visibleLimit && (
            <div className="py-3 px-4 flex items-center justify-between border-b border-line text-caption text-fg-3">
              <span>
                1 to {Math.min(visibleLimit, filteredStudents.length)} of{" "}
                {filteredStudents.length}
              </span>
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + 25)}
                className={buttonClasses({ variant: "link", size: "sm" })}
              >
                Load more
              </button>
            </div>
          )}
        </div>
      </Section>
      )}

      {/* Mobile Row Action Sheet (menu + focused action + View Student Details CTA) */}
      {(() => {
        if (!mobileActionStudent) return null;
        const derived = deriveStudentRecordState(mobileActionStudent, todayIso, {
          canAdmit,
          canCollectPayments,
          canTransferSeat,
        });
        const {
          balancePaise: mBalancePaise,
          hasDues: mHasDues,
          relEnd: mRelEnd,
          sheetFocusedAction,
          menuFlags,
        } = derived;

        const openDetails = (action?: "collect" | "renew" | "edit" | "transfer") => {
          const id = mobileActionStudent.id;
          setMobileActionStudent(null);
          const suffix = action ? `?action=${action}` : "";
          router.push(`/students/${encodeURIComponent(id)}${suffix}`);
        };

        const handleFocusedClick = () => {
          if (sheetFocusedAction.kind === "RESUME") {
            const target = mobileActionStudent;
            setMobileActionStudent(null);
            void handleResumeMembership(target);
          } else if (
            sheetFocusedAction.kind === "REMIND" ||
            sheetFocusedAction.kind === "WHATSAPP"
          ) {
            const target = mobileActionStudent;
            setMobileActionStudent(null);
            handleSendWhatsAppReminder(target);
          } else if (sheetFocusedAction.kind === "RENEW") {
            openDetails("renew");
          } else {
            openDetails();
          }
        };

        const subtitleParts = [
          mobileActionStudent.activeMembership?.seatCode || "FLEX",
          mRelEnd.keyValue ? `${mRelEnd.keyValue} ${mRelEnd.keyUnit || ""}`.trim() : null,
          mHasDues ? `${formatPaise(mBalancePaise)} due` : null,
        ].filter(Boolean);

        return (
          <MobileDetailSheet
            isOpen={Boolean(mobileActionStudent)}
            onClose={() => setMobileActionStudent(null)}
            title={mobileActionStudent.fullName}
            subtitle={subtitleParts.join(" | ")}
            fields={[]}
            primaryAction={null}
          >
            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={handleFocusedClick}
                className={buttonClasses({
                  variant: "primary",
                  size: "lg",
                  className: "w-full",
                })}
              >
                {sheetFocusedAction.label}
              </button>

              <div className="divide-y divide-line">
                {menuFlags.showCollect && (
                  <button
                    type="button"
                    onClick={() => openDetails("collect")}
                    className="w-full min-h-12 px-1 flex items-center gap-3 text-left text-sm font-medium text-fg hover:bg-sunken transition-colors cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4 shrink-0 text-fg-3" strokeWidth={1.75} />
                    <span>Collect {formatPaise(mBalancePaise)}</span>
                  </button>
                )}

                {menuFlags.showRenew && (
                  <button
                    type="button"
                    onClick={() => openDetails("renew")}
                    className="w-full min-h-12 px-1 flex items-center gap-3 text-left text-sm font-medium text-fg hover:bg-sunken transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4 shrink-0 text-fg-3" strokeWidth={1.75} />
                    <span>Renew pass</span>
                  </button>
                )}

                {menuFlags.showEdit && (
                  <button
                    type="button"
                    onClick={() => openDetails("edit")}
                    className="w-full min-h-12 px-1 flex items-center gap-3 text-left text-sm font-medium text-fg hover:bg-sunken transition-colors cursor-pointer"
                  >
                    <Pencil className="w-4 h-4 shrink-0 text-fg-3" strokeWidth={1.75} />
                    <span>Edit details</span>
                  </button>
                )}

                {menuFlags.showChangeSeat && (
                  <button
                    type="button"
                    onClick={() => openDetails("transfer")}
                    className="w-full min-h-12 px-1 flex items-center gap-3 text-left text-sm font-medium text-fg hover:bg-sunken transition-colors cursor-pointer"
                  >
                    <Armchair className="w-4 h-4 shrink-0 text-fg-3" strokeWidth={1.75} />
                    <span>Change seat</span>
                  </button>
                )}

                {menuFlags.showPause && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = mobileActionStudent;
                      setMobileActionStudent(null);
                      void handlePauseMembership(target);
                    }}
                    className="w-full min-h-12 px-1 flex items-center gap-3 text-left text-sm font-medium text-fg hover:bg-sunken transition-colors cursor-pointer"
                  >
                    <Pause className="w-4 h-4 shrink-0 text-fg-3" strokeWidth={1.75} />
                    <span>Freeze membership</span>
                  </button>
                )}

                {menuFlags.showWhatsApp && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = mobileActionStudent;
                      setMobileActionStudent(null);
                      handleSendWhatsAppReminder(target);
                    }}
                    className="w-full min-h-12 px-1 flex items-center gap-3 text-left text-sm font-medium text-fg hover:bg-sunken transition-colors cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0 text-fg-3" strokeWidth={1.75} />
                    <span>
                      {mHasDues ? "Send WhatsApp reminder" : "Message on WhatsApp"}
                    </span>
                  </button>
                )}

                <a
                  href={`tel:${mobileActionStudent.phone}`}
                  className="w-full min-h-12 px-1 flex items-center gap-3 text-left text-sm font-medium text-fg hover:bg-sunken transition-colors"
                >
                  <Phone className="w-4 h-4 shrink-0 text-fg-3" strokeWidth={1.75} />
                  <span>Call {mobileActionStudent.phone}</span>
                </a>
              </div>

              {sheetFocusedAction.kind !== "VIEW_DETAILS" && (
                <button
                  type="button"
                  onClick={() => openDetails()}
                  className={buttonClasses({
                    variant: "secondary",
                    size: "lg",
                    className: "w-full",
                  })}
                >
                  View student details
                </button>
              )}
            </div>
          </MobileDetailSheet>
        );
      })()}

      {/* Student 360° Profile Drawer */}
      <Drawer
        isOpen={!!selectedStudent}
        onClose={() => {
          setSelectedStudent(null);
          setShowPaymentInput(false);
        }}
        title={selectedStudent?.fullName || "Student Profile"}
        subtitle={`${selectedStudent?.studentCode} — Enrolled ${selectedStudent?.joinDate}`}
        width="max-w-[560px]"
        mobileMode="fullscreen"
      >
        {selectedStudent && (
          <div className="space-y-6">
            {/* Header block with neutral avatar & quick facts */}
            <div className="p-4 rounded-container bg-sunken/70 border border-line">
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-sunken text-fg-2 font-semibold text-lg flex items-center justify-center shrink-0">
                  {selectedStudent.fullName.slice(0, 2).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base sm:text-lg font-semibold text-fg truncate">
                      {selectedStudent.fullName}
                    </h3>
                    <Badge variant={selectedStudent.status === "ACTIVE" ? "active" : "expiring"}>
                      {selectedStudent.status}
                    </Badge>
                  </div>
                  <div className="text-caption text-fg-3 flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                    <span className="inline-flex items-center gap-1 tabular-nums whitespace-nowrap">
                      <Phone className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                      {selectedStudent.phone}
                    </span>
                    <span className="inline-flex items-center gap-1 min-w-0 break-all">
                      <Mail className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                      <span>{selectedStudent.email}</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Quick stats strip */}
              <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-line text-center">
                <div>
                  <span className="text-fg-3 block text-caption">Seat</span>
                  <span className="font-semibold text-sm text-fg font-mono">
                    {selectedStudent.activeMembership?.seatCode || "FLEX"}
                  </span>
                </div>
                <div>
                  <span className="text-fg-3 block text-caption">Shift</span>
                  <span className="font-semibold text-sm text-fg">
                    {selectedStudent.activeMembership?.shiftName || "Morning"}
                  </span>
                </div>
                <div>
                  <span className="text-fg-3 block text-caption">Balance Due</span>
                  <span
                    className={`font-semibold text-sm tabular-nums ${
                      (selectedStudent.activeMembership?.balanceDue || 0) > 0
                        ? "text-bad"
                        : "text-ok"
                    }`}
                  >
                    {selectedStudent.activeMembership?.balanceDuePaise !== undefined
                      ? formatPaise(selectedStudent.activeMembership.balanceDuePaise)
                      : formatPaise(rupeesToPaise(selectedStudent.activeMembership?.balanceDue || 0))}
                  </span>
                </div>
              </div>

              {/* 360 Quick Actions */}
              <div className="mt-3 pt-3 border-t border-line flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => handleSendWhatsAppReminder(selectedStudent)}
                  className={buttonClasses({ variant: "secondary", size: "sm" })}
                >
                  <MessageCircle className="w-4 h-4" strokeWidth={1.75} />
                  <span>Send Reminder</span>
                </button>
              </div>
            </div>

            {/* Tab Navigation */}
            <div className="flex items-center gap-4 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-b border-line">
              {(
                [
                  { id: "overview", label: "Overview" },
                  { id: "memberships", label: "Memberships" },
                  { id: "payments", label: "Ledger & Dues" },
                  { id: "attendance", label: "Attendance" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-11 py-2 text-sm font-semibold border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    activeTab === tab.id
                      ? "border-accent text-fg"
                      : "border-transparent text-fg-3 hover:text-fg"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab 1: Overview */}
            {activeTab === "overview" && (
              <div className="space-y-4 text-sm">
                <div className="p-4 rounded-container border border-line space-y-2.5">
                  <h4 className="font-semibold text-fg text-sm">KYC &amp; Contact Verification</h4>
                  <div className="flex justify-between py-1.5 border-b border-line">
                    <span className="text-fg-3 text-secondary">Document Type</span>
                    <span className="font-medium text-fg text-secondary">
                      {selectedStudent.kycDocType || "Aadhaar Card"}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-line">
                    <span className="text-fg-3 text-secondary">Emergency Contact</span>
                    <span className="font-medium text-fg text-secondary tabular-nums">
                      {canUnmaskPii
                        ? selectedStudent.emergencyContact || "+91 98111 22334 (Guardian)"
                        : "****** (Requires PII Unmask)"}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-fg-3 text-secondary">Member Since</span>
                    <span className="tabular-nums text-fg text-secondary">{selectedStudent.joinDate}</span>
                  </div>
                </div>

                <div className="p-4 rounded-container border border-line space-y-2">
                  <h4 className="font-semibold text-fg text-sm">Staff Operational Notes</h4>
                  <p className="text-secondary text-fg-2 bg-sunken p-3 rounded-control">
                    {selectedStudent.notes || "Quiet regular member. Prepares for competitive exams."}
                  </p>
                </div>
              </div>
            )}

            {/* Tab 2: Memberships */}
            {activeTab === "memberships" && (
              <div className="space-y-4 text-sm">
                {selectedStudent.activeMembership ? (
                  <div className="p-4 rounded-container bg-ok-tint border border-line space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-fg text-sm">Active Plan</span>
                      <Badge variant="active">Active</Badge>
                    </div>
                    <div className="flex justify-between text-secondary">
                      <span className="text-fg-2">Plan</span>
                      <span className="font-semibold text-fg">
                        {selectedStudent.activeMembership.planName}
                      </span>
                    </div>
                    <div className="flex justify-between text-secondary">
                      <span className="text-fg-2">Period</span>
                      <span className="tabular-nums text-fg">
                        {selectedStudent.activeMembership.startDate} to{" "}
                        {selectedStudent.activeMembership.endDate}
                      </span>
                    </div>
                    <div className="flex justify-between text-secondary">
                      <span className="text-fg-2">Fee Charged</span>
                      <span className="tabular-nums font-semibold text-fg">
                        {selectedStudent.activeMembership.feePaise !== undefined
                          ? formatPaise(selectedStudent.activeMembership.feePaise)
                          : formatPaise(rupeesToPaise(selectedStudent.activeMembership.fee))}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-secondary text-fg-3">No active membership period.</p>
                )}

                <div>
                  <h4 className="font-semibold text-fg text-sm mb-2">Past Membership Periods</h4>
                  <div className="border border-line rounded-container overflow-hidden divide-y divide-line">
                    <div className="p-3 bg-sunken text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 flex justify-between">
                      <span>Plan &amp; Period</span>
                      <span>Status</span>
                    </div>
                    {(selectedStudent.pastMemberships || [
                      {
                        id: "p-0",
                        planName: "Monthly Pass (Morning)",
                        period: "21 Aug – 20 Sep 2026",
                        status: "COMPLETED",
                      },
                    ]).map((pm, idx) => (
                      <div key={idx} className="p-3 flex justify-between items-center text-secondary">
                        <div>
                          <p className="font-medium text-fg">{pm.planName}</p>
                          <p className="text-caption text-fg-3 tabular-nums">{pm.period}</p>
                        </div>
                        <Badge variant="neutral">Completed</Badge>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Payments & Ledger */}
            {activeTab === "payments" && (
              <div className="space-y-4 text-sm">
                <div className="p-4 rounded-container bg-sunken border border-line flex justify-between items-center gap-3">
                  <div>
                    <span className="text-fg-3 text-overline uppercase font-semibold tracking-[0.06em]">
                      Current Outstanding Balance
                    </span>
                    <p
                      className={`text-xl font-semibold tabular-nums mt-0.5 ${
                        (selectedStudent.activeMembership?.balanceDue || 0) > 0
                          ? "text-bad"
                          : "text-ok"
                      }`}
                    >
                      {selectedStudent.activeMembership?.balanceDuePaise !== undefined
                        ? formatPaise(selectedStudent.activeMembership.balanceDuePaise)
                        : formatPaise(rupeesToPaise(selectedStudent.activeMembership?.balanceDue || 0))}
                    </p>
                  </div>
                  {canCollectPayments &&
                    (selectedStudent.activeMembership?.balanceDue || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentAmount(selectedStudent.activeMembership?.balanceDue || 0);
                          setShowPaymentInput(true);
                        }}
                        className={buttonClasses({ variant: "primary", size: "md" })}
                      >
                        Clear Dues
                      </button>
                    )}
                </div>

                {canCollectPayments && showPaymentInput && (
                  <div className="p-4 rounded-container border border-accent bg-accent-soft space-y-3">
                    <h4 className="font-semibold text-fg">Record Dues Payment</h4>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="number"
                        inputMode="numeric"
                        value={paymentAmount}
                        onChange={(e) => setPaymentAmount(Number(e.target.value))}
                        placeholder="Amount to collect..."
                        className="flex-1 min-h-11 lg:min-h-10 px-3 py-2 bg-surface text-fg rounded-control border border-line-strong text-base lg:text-sm font-semibold tabular-nums focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
                      />
                      <SelectDropdown
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as "CASH" | "UPI")}
                        aria-label="Payment method"
                      >
                        <option value="UPI">UPI</option>
                        <option value="CASH">Cash</option>
                      </SelectDropdown>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleRecordPayment}
                        className={buttonClasses({
                          variant: "primary",
                          size: "md",
                          className: "flex-1",
                        })}
                      >
                        Commit &amp; Issue Receipt
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowPaymentInput(false)}
                        className={buttonClasses({ variant: "secondary", size: "md" })}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {canIssueRefunds &&
                  (selectedStudent.depositPaise ?? rupeesToPaise(selectedStudent.deposit || 0)) > 0 && (
                    <div className="p-4 rounded-container border border-bad/25 bg-bad-tint space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-bad text-overline uppercase font-semibold tracking-[0.06em]">
                            Refundable Security Deposit
                          </span>
                          <p className="text-base font-semibold tabular-nums text-fg">
                            {formatPaise(
                              selectedStudent.depositPaise ??
                                rupeesToPaise(selectedStudent.deposit || 0)
                            )}
                          </p>
                        </div>
                        {!showRefundInput && (
                          <button
                            type="button"
                            onClick={() => setShowRefundInput(true)}
                            className={buttonClasses({ variant: "danger-outline", size: "md" })}
                          >
                            Refund Deposit &amp; Vacate
                          </button>
                        )}
                      </div>

                      {showRefundInput && (
                        <div className="space-y-2.5 pt-2 border-t border-line">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <SelectDropdown
                              fullWidth
                              aria-label="Refund method"
                              value={refundMethod}
                              onChange={(e) =>
                                setRefundMethod(e.target.value as "CASH" | "UPI")
                              }
                            >
                              <option value="CASH">Cash Payout</option>
                              <option value="UPI">UPI Refund</option>
                            </SelectDropdown>
                            <input
                              type="text"
                              value={refundReason}
                              onChange={(e) => setRefundReason(e.target.value)}
                              placeholder="Reason for deposit refund..."
                              className="min-h-11 lg:min-h-10 px-3 py-2 bg-surface text-fg rounded-control border border-line-strong text-base lg:text-sm focus:outline-none focus:border-accent"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isRefunding}
                              onClick={() => void executeDepositRefund()}
                              className={buttonClasses({
                                variant: "danger",
                                size: "md",
                                className: "flex-1",
                              })}
                            >
                              {isRefunding
                                ? "Processing..."
                                : "Confirm Refund & Release Seat"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowRefundInput(false)}
                              className={buttonClasses({ variant: "secondary", size: "md" })}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                <div>
                  <h4 className="font-semibold text-fg text-sm mb-2">Transaction History</h4>
                  {(() => {
                    const studentPayments = payments.filter((p) => p.studentId === selectedStudent.id);
                    if (studentPayments.length === 0) {
                      return (
                        <div className="p-4 text-center rounded-container bg-sunken border border-line text-secondary text-fg-3">
                          No payment transactions recorded for this student.
                        </div>
                      );
                    }
                    return (
                      <div className="border border-line rounded-container overflow-hidden divide-y divide-line">
                        {studentPayments.map((p) => (
                          <div key={p.id} className="p-3 flex justify-between items-center text-secondary">
                            <div>
                              <p className="font-semibold text-fg tabular-nums">
                                {formatPaise(p.amountPaise ?? rupeesToPaise(p.amount))} ({p.method})
                              </p>
                              <p className="text-caption text-fg-3">
                                <span className="font-mono">{p.receiptNo}</span>
                              </p>
                            </div>
                            <Badge variant="neutral">
                              {p.method === "CASH" ? "Cash Receipt" : "UPI Verified"}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Tab 4: Attendance History */}
            {activeTab === "attendance" && (() => {
              const studentAttendance = attendance.filter(
                (a: AttendanceRecord) => a.studentId === selectedStudent.id
              );
              const totalCheckIns = studentAttendance.filter((a: AttendanceRecord) => a.type === "CHECK_IN").length;

              return (
                <div className="space-y-4">
                  <div className="p-4 rounded-container bg-sunken border border-line">
                    <div className="flex justify-between items-center mb-3">
                      <h4 className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                        Attendance Logs
                      </h4>
                      <Badge variant="neutral">
                        {totalCheckIns} Check-in{totalCheckIns === 1 ? "" : "s"}
                      </Badge>
                    </div>

                    {studentAttendance.length === 0 ? (
                      <div className="p-6 text-center text-secondary text-fg-3 bg-surface rounded-control border border-line">
                        No attendance records logged for this student.
                      </div>
                    ) : (
                      <div className="border border-line rounded-container overflow-hidden divide-y divide-line bg-surface max-h-60 overflow-y-auto">
                        {studentAttendance.map((rec: AttendanceRecord) => (
                          <div key={rec.id} className="p-3 flex justify-between items-center text-secondary">
                            <div className="flex items-center gap-2">
                              <span
                                aria-hidden="true"
                                className={`w-1.5 h-1.5 rounded-full ${
                                  rec.type === "CHECK_IN" ? "bg-ok-dot" : "bg-neutral-dot"
                                }`}
                              />
                              <div>
                                <p className="font-semibold text-fg">
                                  {rec.type === "CHECK_IN" ? "Checked In" : "Checked Out"}{" "}
                                  <span className="font-mono">{rec.seatCode}</span>
                                </p>
                                <p className="text-caption text-fg-3 tabular-nums">
                                  {rec.date}, {rec.timestamp} — {rec.shiftName}
                                </p>
                              </div>
                            </div>
                            <Badge variant={rec.type === "CHECK_IN" ? "active" : "neutral"}>
                              {rec.type === "CHECK_IN" ? "Checked in" : "Checked out"}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex justify-between items-center text-caption text-fg-3 mt-3 pt-2 border-t border-line">
                      <span className="font-semibold text-fg tabular-nums">
                        {totalCheckIns} Session{totalCheckIns === 1 ? "" : "s"} Recorded
                      </span>
                      <span className="font-medium text-accent">
                        Verified Member
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </Drawer>

      <Drawer
        isOpen={showRequestsDrawer}
        onClose={() => setShowRequestsDrawer(false)}
        title="Student App Requests"
        subtitle="Approve or reply to pause, seat, shift, and facility requests."
      >
        <StudentRequestsQueue
          canDecide={canDecideAppRequests}
          showToast={showToast}
          onUpdated={() => void retryHydration()}
        />
      </Drawer>

      <BulkImportModal
        isOpen={showBulkImport}
        onClose={() => setShowBulkImport(false)}
        tenantId={currentTenantId}
        userRole={currentRole}
        onImported={(count) => {
          showToast(`Successfully imported ${count} students into registry.`, "success");
          void retryHydration();
        }}
      />

      <OwnerPinPromptModal
        isOpen={showOwnerPinModal}
        tenantId={currentTenantId}
        userRole={currentRole}
        scope="REFUND_OVERRIDE"
        title="Authorize Deposit Refund"
        description={
          selectedStudent
            ? `Deposit refund & seat release for ${selectedStudent.fullName} requires Owner Security PIN verification.`
            : "This refund requires Owner Security PIN verification."
        }
        onClose={() => setShowOwnerPinModal(false)}
        onApproved={(token: string) => {
          setShowOwnerPinModal(false);
          void executeDepositRefund(token);
        }}
      />
    </div>
  );
}
