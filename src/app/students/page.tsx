"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  UserPlus,
  Phone,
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
  Megaphone,
  ClipboardCheck,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import {
  useRegisterMobileActions,
  type TopbarMenuItem,
} from "@/context/TopbarActionsContext";
import { Badge } from "@/components/ui/Badge";
import { EntityCell, SeatPill, TableActionPill } from "@/components/ui/DataTable";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { RecordRow } from "@/components/ui/RecordRow";
import { Section } from "@/components/ui/Section";
import { EmptyState } from "@/components/ui/EmptyState";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { ControlsRow } from "@/components/ui/ControlsRow";
import { DismissibleBanner } from "@/components/ui/DismissibleBanner";
import { Button, buttonClasses } from "@/components/ui/Button";
import { BulkImportModal } from "@/components/students/BulkImportModal";
import { Student } from "@/types";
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
  const canTransferSeat = hasUserPermission("SEAT_ALLOCATE");
  const isOwnerOrAdmin =
    sessionUser?.canonicalRole === "LIBRARY_OWNER" ||
    sessionUser?.canonicalRole === "PLATFORM_ADMIN";

  const handleLoadSampleFromEmpty = async () => {
    try {
      const res = await fetch("/api/onboarding/sample", {
        method: "POST",
        headers: {
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => null)) as { error?: string } | null;
        showToast(j?.error || "Could not load sample students.", "info");
        return;
      }
      await retryHydration();
      showToast("Loaded 12 sample students for safe exploration.", "success");
    } catch {
      showToast("Network error while loading sample students.", "error");
    }
  };

  const [showBulkImport, setShowBulkImport] = useState(false);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const canViewAppRequests = hasUserPermission("STUDENT_APP_VIEW");

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "NEEDS_ACTION" | "PENDING" | "ACTIVE" | "ENDED"
  >("ALL");
  const [mobileActionStudent, setMobileActionStudent] = useState<Student | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(25);
  const [todayIso, setTodayIso] = useState("");

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        setTodayIso(getTodayIstDateString());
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
  }, [canViewAppRequests]);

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
      s.status === "PENDING" || s.status === "EXPIRING" || s.status === "OVERDUE" || balPaise > 0;
    const isEnded =
      s.status === "EXITED" ||
      s.status === "INACTIVE" ||
      s.status === "FROZEN" ||
      (!s.activeMembership && !needsAction && s.status !== "ACTIVE");

    const matchesStatus =
      statusFilter === "ALL"
        ? true
        : statusFilter === "PENDING"
        ? s.status === "PENDING"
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

  const canAdmit = hasUserPermission("ADMISSION_CREATE");
  const canExportCsv = hasUserPermission("CSV_EXPORT");

  useEffect(() => {
    if (!canAdmit || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("import") === "1") {
      Promise.resolve().then(() => setShowBulkImport(true));
    }
  }, [canAdmit]);
  const pendingAdmissionsCount = students.filter((s) => s.status === "PENDING").length;

  const mobileMenuItems: TopbarMenuItem[] = [];
  if (canAdmit) {
    mobileMenuItems.push({
      id: "pending-admissions",
      label:
        pendingAdmissionsCount > 0
          ? `Admissions Queue (${pendingAdmissionsCount})`
          : "Admissions Queue",
      icon: ClipboardCheck,
      onClick: () => router.push("/admissions"),
    });
  }
  if (canViewAppRequests) {
    mobileMenuItems.push({
      id: "student-requests",
      label:
        pendingRequestsCount > 0
          ? `Student Requests (${pendingRequestsCount})`
          : "Student Requests",
      icon: Inbox,
      onClick: () => router.push("/requests"),
    });
    mobileMenuItems.push({
      id: "notices",
      label: "Notices & Broadcasts",
      icon: Megaphone,
      onClick: () => router.push("/notices"),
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
            hidden: showBulkImport || Boolean(mobileActionStudent),
          }
        : null,
    },
    [
      canAdmit,
      canViewAppRequests,
      canExportCsv,
      pendingAdmissionsCount,
      pendingRequestsCount,
      showBulkImport,
      Boolean(mobileActionStudent),
    ]
  );

  const desktopOverflowItems: PageHeaderOverflowItem[] = [];
  if (canAdmit) {
    desktopOverflowItems.push({
      id: "pending-admissions",
      label:
        pendingAdmissionsCount > 0
          ? `Pending Admissions (${pendingAdmissionsCount})`
          : "Pending Admissions Queue",
      icon: ClipboardCheck,
      onClick: () => router.push("/admissions"),
    });
  }
  if (canViewAppRequests) {
    desktopOverflowItems.push({
      id: "student-requests",
      label:
        pendingRequestsCount > 0
          ? `Student Requests (${pendingRequestsCount})`
          : "Student Requests",
      icon: Inbox,
      onClick: () => router.push("/requests"),
    });
    desktopOverflowItems.push({
      id: "notices",
      label: "Notices & Broadcasts",
      icon: Megaphone,
      onClick: () => router.push("/notices"),
    });
  }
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
            {canViewAppRequests && pendingRequestsCount > 0 && (
              <Link
                href="/requests"
                className={buttonClasses({ variant: "secondary" })}
              >
                <Inbox className="w-3.5 h-3.5" />
                <span>Requests ({pendingRequestsCount})</span>
              </Link>
            )}
            {canAdmit && (
              <Link
                href="/admissions/new"
                data-guide="students-add"
                className={buttonClasses({ variant: "primary" })}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>New Admission</span>
              </Link>
            )}
          </div>
        }
      />

      {pendingAdmissionsCount > 0 && canAdmit && (
        <DismissibleBanner
          tone="warn"
          storageKey={`dismiss_pending_admissions_${currentTenantId}_${pendingAdmissionsCount}`}
          dismissLabel="Dismiss pending admissions notice"
          action={
            <Link
              href="/admissions"
              className="font-semibold text-accent hover:underline"
            >
              Review in Admissions
            </Link>
          }
        >
          <span>
            <strong className="tabular-nums">{pendingAdmissionsCount}</strong> self-admission{" "}
            {pendingAdmissionsCount === 1 ? "request awaits" : "requests await"} desk approval or payment check.
          </span>
        </DismissibleBanner>
      )}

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
        const pendingCount = students.filter((s) => s.status === "PENDING").length;
        const needsActionCount = students.filter((s) => {
          const bal =
            s.activeMembership?.balanceDuePaise ??
            rupeesToPaise(s.activeMembership?.balanceDue || 0);
          return s.status === "PENDING" || s.status === "EXPIRING" || s.status === "OVERDUE" || bal > 0;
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

            <div data-guide="students-controls">
              <ControlsRow
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                searchPlaceholder="Search name, mobile, ID, seat..."
              filterAriaLabel="Filter members"
              filterValue={statusFilter}
              onFilterChange={(next) => {
                const typedNext = next as "ALL" | "NEEDS_ACTION" | "PENDING" | "ACTIVE" | "ENDED";
                setStatusFilter((prev) =>
                  typedNext === "ALL" ? "ALL" : prev === typedNext ? "ALL" : typedNext
                );
              }}
              chips={[
                { value: "ALL", label: "All", count: students.length },
                ...(pendingCount > 0
                  ? [
                      {
                        value: "PENDING",
                        label: "Pending",
                        count: pendingCount,
                        dotTone: "amber" as const,
                      },
                    ]
                  : []),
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
            </div>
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
            <EmptyState
              icon={UserPlus}
              title={
                searchQuery || statusFilter !== "ALL"
                  ? searchQuery.trim()
                    ? `No students match '${searchQuery.trim()}'`
                    : "No students match the selected filter."
                  : "No students yet"
              }
              description={
                searchQuery || statusFilter !== "ALL"
                  ? "Try clearing your search or status filter."
                  : "Add your first student to assign a seat and pass, or import an existing CSV sheet."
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
                  : canAdmit
                  ? { label: "Add student", href: "/admissions/new", icon: UserPlus }
                  : undefined
              }
              secondaryAction={
                !searchQuery && statusFilter === "ALL" && canAdmit
                  ? {
                      label: "Import CSV",
                      icon: Upload,
                      onClick: () => setShowBulkImport(true),
                    }
                  : undefined
              }
              examplePreview={
                !searchQuery && statusFilter === "ALL" && students.length === 0
                  ? {
                      title: "Riya Sharma",
                      subtitle: "Morning Shift, Seat A-07",
                      badgeLabel: "Ends in 4d",
                      badgeVariant: "expiring",
                    }
                  : undefined
              }
              tertiaryAction={
                !searchQuery && statusFilter === "ALL" && students.length === 0 && isOwnerOrAdmin
                  ? {
                      label: "Explore with 12 sample students",
                      variant: "link",
                      onClick: () => void handleLoadSampleFromEmpty(),
                    }
                  : undefined
              }
            />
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
                  <td colSpan={7} className="p-0">
                    <EmptyState
                      icon={UserPlus}
                      title={
                        searchQuery || statusFilter !== "ALL"
                          ? searchQuery.trim()
                            ? `No students match '${searchQuery.trim()}'`
                            : "No students match the selected filter."
                          : "No students yet"
                      }
                      description={
                        searchQuery || statusFilter !== "ALL"
                          ? "Try clearing your search or status filter."
                          : "Add your first student to assign a seat and pass, or import an existing CSV sheet."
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
                          : canAdmit
                          ? { label: "Add student", href: "/admissions/new", icon: UserPlus }
                          : undefined
                      }
                      secondaryAction={
                        !searchQuery && statusFilter === "ALL" && canAdmit
                          ? {
                              label: "Import CSV",
                              icon: Upload,
                              onClick: () => setShowBulkImport(true),
                            }
                          : undefined
                      }
                      examplePreview={
                        !searchQuery && statusFilter === "ALL" && students.length === 0
                          ? {
                              title: "Riya Sharma",
                              subtitle: "Morning Shift, Seat A-07",
                              badgeLabel: "Ends in 4d",
                              badgeVariant: "expiring",
                            }
                          : undefined
                      }
                      tertiaryAction={
                        !searchQuery && statusFilter === "ALL" && students.length === 0 && isOwnerOrAdmin
                          ? {
                              label: "Explore with 12 sample students",
                              variant: "link",
                              onClick: () => void handleLoadSampleFromEmpty(),
                            }
                          : undefined
                      }
                    />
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
                            router.push(`/students/${encodeURIComponent(student.id)}`);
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

    </div>
  );
}
