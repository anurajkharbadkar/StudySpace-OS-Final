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
      if (active) setTodayIso(getTodayIstDateString());
    });
    return () => {
      active = false;
    };
  }, []);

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
          canAdmit ? (
            <Link
              href="/admissions/new"
              className={buttonClasses({ variant: "primary" })}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>New Admission</span>
            </Link>
          ) : null
        }
      />

      {/* Hydration Error Banner */}
      {hydrationError && (
        <div
          role="alert"
          className="py-2 flex items-center justify-between gap-3 text-xs text-[#B91C1C]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{hydrationError}</span>
          </div>
          <button
            type="button"
            onClick={() => void retryHydration()}
            className="inline-flex items-center gap-1 font-semibold underline cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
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
                setStatusFilter((prev) => (prev === next ? "ALL" : next))
              }
              chips={[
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
          className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-3 animate-pulse"
        >
          <div className="h-5 w-48 bg-slate-200 rounded" />
          <div className="h-12 w-full bg-slate-100 rounded-xl" />
          <div className="h-12 w-full bg-slate-100 rounded-xl" />
        </div>
      ) : (
      <Section variant="list">
        {/* Mobile & Tablet 2-Line RecordRows */}
        <div className="lg:hidden">
          {filteredStudents.length === 0 ? (
            <div className="py-10 px-4 text-center text-[#64748B] space-y-3">
              <p className="text-sm font-medium">No students found matching your criteria.</p>
              {searchQuery || statusFilter !== "ALL" ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("ALL");
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold cursor-pointer"
                >
                  Reset Filter
                </button>
              ) : (
                <Link
                  href="/admissions/new"
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Admit First Student
                </Link>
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
                <div className="p-3 text-center border-t border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 25)}
                    className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-[#00877A] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    Load more ({filteredStudents.length - visibleLimit} remaining)
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        <div className="hidden lg:block overflow-x-auto rounded-xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F8FAFC] dark:bg-slate-950/60 text-[11px] font-semibold text-[#64748B] uppercase tracking-[0.06em] border-b border-[#E2E8F0] dark:border-slate-800">
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Seat</th>
                <th className="py-3 px-4">Shift &amp; Plan</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Expires</th>
                <th className="py-3 px-4 text-right">Balance</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-slate-800">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-6 text-center text-[#64748B]">
                    <div className="space-y-3">
                      <p className="text-sm font-medium">
                        No students found matching your criteria.
                      </p>
                      {searchQuery || statusFilter !== "ALL" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery("");
                            setStatusFilter("ALL");
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold cursor-pointer"
                        >
                          Reset Filter
                        </button>
                      ) : (
                        <Link
                          href="/admissions/new"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Admit First Student
                        </Link>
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
                      className="h-[60px] hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40 transition-colors cursor-pointer group"
                    >
                      <td className="py-2.5 px-4">
                        <EntityCell
                          title={student.fullName}
                          code={student.studentCode}
                          subtitle={student.phone}
                        />
                      </td>

                      <td className="py-2.5 px-4">
                        <SeatPill seatCode={student.activeMembership?.seatCode} />
                      </td>

                      <td className="py-2.5 px-4 text-xs">
                        <p className="font-semibold text-[#0D2137] dark:text-slate-100">
                          {student.activeMembership?.planName || "No active plan"}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {student.activeMembership?.shiftName || "Unassigned"}
                        </p>
                      </td>

                      <td className="py-2.5 px-4">
                        <Badge variant={badgeVariant} dot>{statusLabel}</Badge>
                      </td>

                      <td className="py-2.5 px-4 text-xs tabular-nums font-medium text-slate-700 dark:text-slate-300">
                        {student.activeMembership?.endDate ? relEnd.summaryText : "-"}
                      </td>

                      <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-xs">
                        <span className={balancePaise > 0 ? "text-[#B91C1C]" : "text-[#0D2137] dark:text-slate-100"}>
                          {balancePaise > 0 ? `${formatWholeRupees(balancePaise)} due` : formatWholeRupees(balancePaise)}
                        </span>
                      </td>

                      <td className="py-2.5 px-4 text-right">
                        <TableActionPill
                          label="View"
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
                className="w-full min-h-[46px] px-4 rounded-xl bg-[#00A896] hover:bg-[#008F80] text-white text-sm font-bold transition-colors cursor-pointer"
              >
                {sheetFocusedAction.label}
              </button>

              <div className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                {menuFlags.showCollect && (
                  <button
                    type="button"
                    onClick={() => openDetails("collect")}
                    className="w-full min-h-[48px] px-1 flex items-center gap-3 text-left text-sm font-medium text-[#0D2137] hover:bg-[#F8FAFC] dark:text-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4 shrink-0 text-[#5E7279]" />
                    <span>Collect {formatPaise(mBalancePaise)}</span>
                  </button>
                )}

                {menuFlags.showRenew && (
                  <button
                    type="button"
                    onClick={() => openDetails("renew")}
                    className="w-full min-h-[48px] px-1 flex items-center gap-3 text-left text-sm font-medium text-[#0D2137] hover:bg-[#F8FAFC] dark:text-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4 shrink-0 text-[#5E7279]" />
                    <span>Renew pass</span>
                  </button>
                )}

                {menuFlags.showEdit && (
                  <button
                    type="button"
                    onClick={() => openDetails("edit")}
                    className="w-full min-h-[48px] px-1 flex items-center gap-3 text-left text-sm font-medium text-[#0D2137] hover:bg-[#F8FAFC] dark:text-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                  >
                    <Pencil className="w-4 h-4 shrink-0 text-[#5E7279]" />
                    <span>Edit details</span>
                  </button>
                )}

                {menuFlags.showChangeSeat && (
                  <button
                    type="button"
                    onClick={() => openDetails("transfer")}
                    className="w-full min-h-[48px] px-1 flex items-center gap-3 text-left text-sm font-medium text-[#0D2137] hover:bg-[#F8FAFC] dark:text-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                  >
                    <Armchair className="w-4 h-4 shrink-0 text-[#5E7279]" />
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
                    className="w-full min-h-[48px] px-1 flex items-center gap-3 text-left text-sm font-medium text-[#0D2137] hover:bg-[#F8FAFC] dark:text-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                  >
                    <Pause className="w-4 h-4 shrink-0 text-[#5E7279]" />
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
                    className="w-full min-h-[48px] px-1 flex items-center gap-3 text-left text-sm font-medium text-[#0D2137] hover:bg-[#F8FAFC] dark:text-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0 text-[#5E7279]" />
                    <span>
                      {mHasDues ? "Send WhatsApp reminder" : "Message on WhatsApp"}
                    </span>
                  </button>
                )}

                <a
                  href={`tel:${mobileActionStudent.phone}`}
                  className="w-full min-h-[48px] px-1 flex items-center gap-3 text-left text-sm font-medium text-[#0D2137] hover:bg-[#F8FAFC] dark:text-slate-100 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <Phone className="w-4 h-4 shrink-0 text-[#5E7279]" />
                  <span>Call {mobileActionStudent.phone}</span>
                </a>
              </div>

              {sheetFocusedAction.kind !== "VIEW_DETAILS" && (
                <button
                  type="button"
                  onClick={() => openDetails()}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0D2137] dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 text-sm font-semibold flex items-center justify-center transition-colors cursor-pointer"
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
        subtitle={`${selectedStudent?.studentCode} | Enrolled ${selectedStudent?.joinDate}`}
        width="max-w-2xl"
        mobileMode="fullscreen"
      >
        {selectedStudent && (
          <div className="space-y-6">
            {/* Header card with avatar & quick tags */}
            <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#0D2137] text-white font-bold text-lg sm:text-xl flex items-center justify-center shrink-0 shadow-sm">
                  {selectedStudent.fullName.slice(0, 2).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-[#0D2137] truncate">
                      {selectedStudent.fullName}
                    </h3>
                    <Badge variant={selectedStudent.status === "ACTIVE" ? "active" : "expiring"}>
                      {selectedStudent.status}
                    </Badge>
                  </div>
                  <div className="text-xs text-[#64748B] flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                    <span className="inline-flex items-center gap-1 font-mono whitespace-nowrap">
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      {selectedStudent.phone}
                    </span>
                    <span className="inline-flex items-center gap-1 min-w-0 break-all">
                      <Mail className="w-3.5 h-3.5 shrink-0" />
                      <span>{selectedStudent.email}</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Quick stats strip */}
              <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-200 text-center text-xs">
                <div>
                  <span className="text-[#64748B] block text-[11px]">Seat</span>
                  <span className="font-bold text-[#0D2137]">
                    {selectedStudent.activeMembership?.seatCode || "FLEX"}
                  </span>
                </div>
                <div>
                  <span className="text-[#64748B] block text-[11px]">Shift</span>
                  <span className="font-bold text-[#0D2137]">
                    {selectedStudent.activeMembership?.shiftName || "Morning"}
                  </span>
                </div>
                <div>
                  <span className="text-[#64748B] block text-[11px]">Balance Due</span>
                  <span
                    className={`font-bold font-mono tabular-nums ${
                      (selectedStudent.activeMembership?.balanceDue || 0) > 0
                        ? "text-red-600"
                        : "text-emerald-600"
                    }`}
                  >
                    {selectedStudent.activeMembership?.balanceDuePaise !== undefined
                      ? formatPaise(selectedStudent.activeMembership.balanceDuePaise)
                      : formatPaise(rupeesToPaise(selectedStudent.activeMembership?.balanceDue || 0))}
                  </span>
                </div>
              </div>

              {/* 360 Quick Actions (WhatsApp Dues / Renewal Reminder) */}
              <div className="mt-3 pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => handleSendWhatsAppReminder(selectedStudent)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Send Reminder</span>
                </button>
              </div>
            </div>

            {/* Tab Navigation */}
            <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-b border-[#E2E8F0]">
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
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[44px] px-3.5 py-2 text-xs font-bold border-b-2 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    activeTab === tab.id
                      ? "border-[#00A896] text-[#00A896]"
                      : "border-transparent text-[#64748B] hover:text-[#0D2137]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab 1: Overview */}
            {activeTab === "overview" && (
              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-xl border border-[#E2E8F0] space-y-2.5">
                  <h4 className="font-bold text-[#0D2137] text-sm">KYC & Contact Verification</h4>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-[#64748B]">Document Type:</span>
                    <span className="font-medium text-[#0D2137]">
                      {selectedStudent.kycDocType || "Aadhaar Card"}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-[#64748B]">Emergency Contact:</span>
                    <span className="font-medium text-[#0D2137] font-mono">
                      {canUnmaskPii
                        ? selectedStudent.emergencyContact || "+91 98111 22334 (Guardian)"
                        : "****** (Requires PII Unmask)"}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[#64748B]">Member Since:</span>
                    <span className="font-mono text-[#0D2137]">{selectedStudent.joinDate}</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-[#E2E8F0] space-y-1.5">
                  <h4 className="font-bold text-[#0D2137] text-sm">Staff Operational Notes</h4>
                  <p className="text-slate-600 bg-[#F8FAFC] p-3 rounded-lg border border-slate-200">
                    {selectedStudent.notes || "Quiet regular member. Prepares for competitive exams."}
                  </p>
                </div>
              </div>
            )}

            {/* Tab 2: Memberships */}
            {activeTab === "memberships" && (
              <div className="space-y-4 text-xs">
                {selectedStudent.activeMembership ? (
                  <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-emerald-900 text-sm">Active Plan</span>
                      <Badge variant="active">Active</Badge>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Plan:</span>
                      <span className="font-bold text-slate-800">
                        {selectedStudent.activeMembership.planName}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Period:</span>
                      <span className="font-mono text-slate-800">
                        {selectedStudent.activeMembership.startDate} to{" "}
                        {selectedStudent.activeMembership.endDate}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Fee Charged:</span>
                      <span className="font-mono font-bold text-slate-900">
                        {selectedStudent.activeMembership.feePaise !== undefined
                          ? formatPaise(selectedStudent.activeMembership.feePaise)
                          : formatPaise(rupeesToPaise(selectedStudent.activeMembership.fee))}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-slate-500">No active membership period.</p>
                )}

                <div>
                  <h4 className="font-bold text-[#0D2137] mb-2">Past Membership Periods</h4>
                  <div className="border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-slate-100">
                    <div className="p-3 bg-slate-50 text-[11px] font-bold text-slate-500 flex justify-between">
                      <span>Plan & Period</span>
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
                      <div key={idx} className="p-3 flex justify-between items-center text-xs">
                        <div>
                          <p className="font-semibold text-slate-800">{pm.planName}</p>
                          <p className="text-[11px] text-slate-500 font-mono">{pm.period}</p>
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
              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex justify-between items-center">
                  <div>
                    <span className="text-slate-500 text-[11px] uppercase font-bold tracking-wider">
                      Current Outstanding Balance
                    </span>
                    <p
                      className={`text-xl font-bold num-tabular mt-0.5 ${
                        (selectedStudent.activeMembership?.balanceDue || 0) > 0
                          ? "text-red-600"
                          : "text-emerald-600"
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
                        onClick={() => {
                          setPaymentAmount(selectedStudent.activeMembership?.balanceDue || 0);
                          setShowPaymentInput(true);
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white font-bold text-xs transition-colors cursor-pointer"
                      >
                        Clear Dues
                      </button>
                    )}
                </div>

                {canCollectPayments && showPaymentInput && (
                  <div className="p-4 rounded-xl border-2 border-[#00A896] bg-[#E6F7F5]/30 space-y-3">
                    <h4 className="font-bold text-[#0D2137]">Record Dues Payment</h4>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="number"
                        inputMode="numeric"
                        value={paymentAmount}
                        onChange={(e) => setPaymentAmount(Number(e.target.value))}
                        placeholder="Amount to collect..."
                        className="flex-1 min-h-[44px] px-3 py-2 bg-white rounded-lg border border-slate-300 text-base sm:text-xs font-bold outline-none"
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
                        onClick={handleRecordPayment}
                        className="flex-1 min-h-[44px] py-2 rounded-lg bg-[#00A896] hover:bg-[#008f80] text-white font-bold transition-colors cursor-pointer"
                      >
                        Commit & Issue Receipt
                      </button>
                      <button
                        onClick={() => setShowPaymentInput(false)}
                        className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {canIssueRefunds &&
                  (selectedStudent.depositPaise ?? rupeesToPaise(selectedStudent.deposit || 0)) > 0 && (
                    <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/40 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-rose-700 text-[11px] uppercase font-bold tracking-wider">
                            Refundable Security Deposit
                          </span>
                          <p className="text-base font-bold font-mono tabular-nums text-[#0D2137]">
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
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                          >
                            Refund Deposit &amp; Vacate
                          </button>
                        )}
                      </div>

                      {showRefundInput && (
                        <div className="space-y-2.5 pt-2 border-t border-rose-200">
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
                              className="min-h-[44px] px-3 py-2 bg-white rounded-lg border border-slate-300 text-base sm:text-xs"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isRefunding}
                              onClick={() => void executeDepositRefund()}
                              className="flex-1 min-h-[44px] py-2 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer"
                            >
                              {isRefunding
                                ? "Processing..."
                                : "Confirm Refund & Release Seat"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowRefundInput(false)}
                              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                <div>
                  <h4 className="font-bold text-[#0D2137] mb-2">Transaction History</h4>
                  {(() => {
                    const studentPayments = payments.filter((p) => p.studentId === selectedStudent.id);
                    if (studentPayments.length === 0) {
                      return (
                        <div className="p-4 text-center rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                          No payment transactions recorded for this student.
                        </div>
                      );
                    }
                    return (
                      <div className="border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-slate-100">
                        {studentPayments.map((p) => (
                          <div key={p.id} className="p-3 flex justify-between items-center text-xs">
                            <div>
                              <p className="font-bold text-slate-800">
                                {formatPaise(p.amountPaise ?? rupeesToPaise(p.amount))} ({p.method})
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {p.receiptNo} | {p.date}
                              </p>
                            </div>
                            <Badge variant={p.method === "CASH" ? "cash" : "upi"}>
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
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="flex justify-between items-center mb-3">
                      <h4 className="text-xs font-bold text-[#0D2137] uppercase tracking-wider">
                        Attendance Logs
                      </h4>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#E6F7F5] text-[#00877A] border border-[#99E2D8]">
                        {totalCheckIns} Check-in{totalCheckIns === 1 ? "" : "s"} Recorded
                      </span>
                    </div>

                    {studentAttendance.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500 bg-white rounded-lg border border-slate-200">
                        No attendance records logged for this student.
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 bg-white max-h-60 overflow-y-auto">
                        {studentAttendance.map((rec: AttendanceRecord) => (
                          <div key={rec.id} className="p-3 flex justify-between items-center text-xs">
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  rec.type === "CHECK_IN" ? "bg-emerald-500" : "bg-slate-400"
                                }`}
                              />
                              <div>
                                <p className="font-semibold text-slate-800">
                                  {rec.type === "CHECK_IN" ? "Checked In" : "Checked Out"} | Seat {rec.seatCode}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {rec.date} | {rec.timestamp} | {rec.shiftName}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                                rec.type === "CHECK_IN"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {rec.type}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex justify-between items-center text-xs text-slate-600 mt-3 pt-2 border-t border-slate-200">
                      <span className="font-bold text-[#0D2137]">
                        {totalCheckIns} Session{totalCheckIns === 1 ? "" : "s"} Recorded
                      </span>
                      <span className="font-semibold text-[#00A896]">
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
