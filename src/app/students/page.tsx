"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  UserPlus,
  Phone,
  Download,
  MessageCircle,
  AlertTriangle,
  ArrowLeft,
  RefreshCw,
  Upload,
  CreditCard,
  Pencil,
  Armchair,
  PauseCircle,
  PlayCircle,
  ArrowLeftRight,
  Trash2,
  Inbox,
  Megaphone,
  ClipboardCheck,
  Sparkles,
  UserX,
  ChevronRight,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import {
  useRegisterMobileActions,
  type TopbarMenuItem,
} from "@/context/TopbarActionsContext";
import { Badge } from "@/components/ui/Badge";
import { EntityCell, SeatPill, TableActionPill } from "@/components/ui/DataTable";
import {
  MobileDetailSheet,
  type DetailSheetAction,
} from "@/components/ui/MobileDetailSheet";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { RecordRow } from "@/components/ui/RecordRow";
import { Section } from "@/components/ui/Section";
import { EmptyState } from "@/components/ui/EmptyState";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { ControlsRow } from "@/components/ui/ControlsRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { DismissibleBanner } from "@/components/ui/DismissibleBanner";
import { Button, buttonClasses } from "@/components/ui/Button";
import { StudentDuesTab } from "@/components/students/StudentDuesTab";
import { WhatsAppQuickPopover } from "@/components/communication/WhatsAppQuickPopover";
import {
  DEFAULT_COMMUNICATION_TEMPLATES,
  type CommunicationTemplate,
} from "@/lib/domain/communication";
import { AdmissionActionMenu } from "@/components/admissions/AdmissionActionMenu";

const BulkImportModal = dynamic(
  () => import("@/components/students/BulkImportModal").then((m) => m.BulkImportModal),
  { ssr: false }
);
const CollectDuesModal = dynamic(
  () => import("@/components/students/StudentActionModals").then((m) => m.CollectDuesModal),
  { ssr: false }
);
const EditStudentModal = dynamic(
  () => import("@/components/students/StudentActionModals").then((m) => m.EditStudentModal),
  { ssr: false }
);
const RenewPlanModal = dynamic(
  () => import("@/components/students/StudentActionModals").then((m) => m.RenewPlanModal),
  { ssr: false }
);
const TransferSeatModal = dynamic(
  () => import("@/components/students/StudentActionModals").then((m) => m.TransferSeatModal),
  { ssr: false }
);
const CreatePassSheet = dynamic(
  () => import("@/components/memberships/PassActionModals").then((m) => m.CreatePassSheet),
  { ssr: false }
);
const ChangePlanSheet = dynamic(
  () => import("@/components/memberships/PassActionModals").then((m) => m.ChangePlanSheet),
  { ssr: false }
);
const CancelPassSheet = dynamic(
  () => import("@/components/memberships/PassActionModals").then((m) => m.CancelPassSheet),
  { ssr: false }
);
const PausePlanDrawer = dynamic(
  () => import("@/components/memberships/PassActionModals").then((m) => m.PausePlanDrawer),
  { ssr: false }
);
const AdmissionOptionsSheet = dynamic(
  () =>
    import("@/components/admissions/AdmissionActionMenu").then(
      (m) => m.AdmissionOptionsSheet
    ),
  { ssr: false }
);
const SelfAdmissionShareDrawer = dynamic(
  () =>
    import("@/components/admissions/SelfAdmissionShareDrawer").then(
      (m) => m.SelfAdmissionShareDrawer
    ),
  { ssr: false }
);
import { Student } from "@/types";
import {
  addDaysIso,
  diffCalendarDays,
  extractIsoDatePart,
  formatRelativeMembershipEnd,
  formatShortDate,
  getTodayIstDateString,
  matchesSearchQuery,
} from "@/lib/domain/formatters";
import { deriveStudentRecordState } from "@/lib/domain/student-actions";
import {
  getMissingStudentDetails,
  isStudentProfileNeedsCompletion,
} from "@/lib/domain/profile-completeness";
import {
  getStudentBalancePaise,
  getStudentFilterBucket,
  getStudentMajorStatusGroup,
  isStudentPassExpired,
  sortStudents,
  type StudentMajorStatusKey,
  type StudentSortKey,
} from "@/lib/domain/sorting";
import { useModuleSort } from "@/hooks/useModuleSort";
import { formatPaise, formatWholeRupees, rupeesToPaise } from "@/lib/money";
import { buildDuesReminderWhatsAppLink } from "@/lib/whatsapp";

export default function StudentsDirectoryPage() {
  const router = useRouter();
  const {
    students,
    plans,
    shifts,
    seats,
    attendance,
    currentTenantId,
    tenantMeta,
    shiftsEnabled,
    sessionUser,
    currentRole,
    isHydrating,
    hydrationError,
    retryHydration,
    recordPayment,
    renewMembership,
    reassignSeat,
    setActiveReceipt,
    exportCsv,
    hasUserPermission,
    pendingRequestsCount = 0,
    showToast,
  } = useStudySpace();

  const canCollectPayments = hasUserPermission("PAYMENT_COLLECT");
  const canTransferSeat = hasUserPermission("SEAT_ALLOCATE");
  const canOverridePrice = hasUserPermission("PRICE_OVERRIDE");
  const canCancelRefund = hasUserPermission("REFUND_ISSUE");
  const isOwnerOrAdmin =
    sessionUser?.canonicalRole === "LIBRARY_OWNER" ||
    sessionUser?.canonicalRole === "PLATFORM_ADMIN" ||
    currentRole === "OWNER";
  const isFrontDesk =
    sessionUser?.canonicalRole === "FRONT_DESK_OPERATOR" ||
    currentRole === "RECEPTIONIST";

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
        showToast(j?.error || "Could not load sample members.", "info");
        return;
      }
      await retryHydration();
      showToast("Loaded 12 sample members for safe exploration.", "success");
    } catch {
      showToast("Network error while loading sample members.", "error");
    }
  };

  const [showBulkImport, setShowBulkImport] = useState(false);
  const [showAdmissionSheet, setShowAdmissionSheet] = useState(false);
  const [showShareLinkDrawer, setShowShareLinkDrawer] = useState(false);
  const canViewAppRequests = hasUserPermission("STUDENT_APP_VIEW");

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    | "ALL"
    | "NEEDS_ACTION"
    | "PENDING"
    | "ACTIVE"
    | "PAUSED"
    | "EXPIRED"
    | "LEFT"
    | "EXPIRING"
    | "EXPIRING_1_3"
    | "EXPIRING_4_7"
    | "EXPIRING_8_15"
    | "DUES"
    | "QUIET"
  >("ALL");
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [startPlanStudentId, setStartPlanStudentId] = useState<string | null>(null);
  const [collectTarget, setCollectTarget] = useState<Student | null>(null);
  const [renewTarget, setRenewTarget] = useState<Student | null>(null);
  const [transferTarget, setTransferTarget] = useState<Student | null>(null);
  const [changePlanTarget, setChangePlanTarget] = useState<Student | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Student | null>(null);
  const [pauseTarget, setPauseTarget] = useState<Student | null>(null);
  const [editTarget, setEditTarget] = useState<{
    student: Student;
    guideMissing?: boolean;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<"directory" | "dues">("directory");
  const [guidedTab, setGuidedTab] = useState<"directory" | "dues" | undefined>(undefined);
  const [guidedFilter, setGuidedFilter] = useState<
    | "ALL"
    | "NEEDS_ACTION"
    | "PENDING"
    | "ACTIVE"
    | "PAUSED"
    | "EXPIRED"
    | "LEFT"
    | "EXPIRING"
    | "EXPIRING_1_3"
    | "EXPIRING_4_7"
    | "EXPIRING_8_15"
    | "DUES"
    | "QUIET"
    | undefined
  >(undefined);
  const [visibleLimit, setVisibleLimit] = useState(25);
  const [todayIso, setTodayIso] = useState("");
  const [commTemplates, setCommTemplates] = useState<CommunicationTemplate[]>(
    DEFAULT_COMMUNICATION_TEMPLATES
  );
  const [commMeta, setCommMeta] = useState<{
    upiId?: string;
    wifiDetails?: string;
    hasWhatsAppPack?: boolean;
    gatewayConfigured?: boolean;
  }>({});

  useEffect(() => {
    let active = true;
    fetch("/api/communication", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          json: {
            success?: boolean;
            templates?: CommunicationTemplate[];
            upiId?: string;
            wifiDetails?: string;
            hasWhatsAppPack?: boolean;
            gateway?: { whatsappConfigured?: boolean };
          } | null
        ) => {
          if (!active || !json?.success) return;
          if (Array.isArray(json.templates) && json.templates.length > 0) {
            setCommTemplates(json.templates);
          }
          setCommMeta({
            upiId: json.upiId,
            wifiDetails: json.wifiDetails,
            hasWhatsAppPack: json.hasWhatsAppPack,
            gatewayConfigured: json.gateway?.whatsappConfigured,
          });
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setTodayIso(getTodayIstDateString());
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const tab = (params.get("tab") || "").toLowerCase();
        const f = (params.get("filter") || "").toLowerCase();
        const g = (params.get("guide") || "").toLowerCase();
        if (tab === "dues" || f === "dues" || g === "dues") {
          setActiveTab("dues");
          if (g === "dues") setGuidedTab("dues");
        }
        if (f === "needs_action") setStatusFilter("NEEDS_ACTION");
        else if (f === "pending") setStatusFilter("PENDING");
        else if (f === "active") setStatusFilter("ACTIVE");
        else if (f === "paused") setStatusFilter("PAUSED");
        else if (f === "expired") setStatusFilter("EXPIRED");
        else if (f === "left" || f === "ended") setStatusFilter("LEFT");
        else if (f === "expiring") setStatusFilter("EXPIRING");
        else if (f === "expiring_1_3") setStatusFilter("EXPIRING_1_3");
        else if (f === "expiring_4_7") setStatusFilter("EXPIRING_4_7");
        else if (f === "expiring_8_15") setStatusFilter("EXPIRING_8_15");
        else if (f === "quiet") setStatusFilter("QUIET");

        const guideTarget = g || f;
        if (guideTarget === "needs_action") setGuidedFilter("NEEDS_ACTION");
        else if (guideTarget === "pending") setGuidedFilter("PENDING");
        else if (guideTarget === "expired") setGuidedFilter("EXPIRED");
        else if (guideTarget === "expiring") setGuidedFilter("EXPIRING");
        else if (guideTarget === "expiring_1_3") setGuidedFilter("EXPIRING_1_3");
        else if (guideTarget === "expiring_4_7") setGuidedFilter("EXPIRING_4_7");
        else if (guideTarget === "expiring_8_15") setGuidedFilter("EXPIRING_8_15");
        else if (guideTarget === "quiet") setGuidedFilter("QUIET");
      }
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
          reason: "Resumed from member directory",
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

  const handleMarkLeft = async (student: Student) => {
    try {
      const res = await fetch(`/api/students/${encodeURIComponent(student.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markLeft: true, leftReason: "Marked as left" }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showToast(data?.error || "Could not mark member as left.", "error");
        return;
      }
      await retryHydration();
      showToast(`${student.fullName} marked as left.`, "success", {
        label: "Undo",
        onClick: () => {
          void handleRestoreStudent(student);
        },
      });
    } catch {
      showToast("Network error while updating member.", "error");
    }
  };

  const handleRestoreStudent = async (student: Student) => {
    try {
      const res = await fetch(`/api/students/${encodeURIComponent(student.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restore: true }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showToast(data?.error || "Could not restore member.", "error");
        return;
      }
      await retryHydration();
      showToast(`${student.fullName} restored to directory.`, "success");
    } catch {
      showToast("Network error while restoring member.", "error");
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
  useEffect(() => {
    setVisibleLimit(25);
  }, [searchQuery, statusFilter, sortKey]);

  const effectiveTodayIso = todayIso || getTodayIstDateString();
  const recentCheckInStudentIds = useMemo(() => {
    const thresholdIso = addDaysIso(effectiveTodayIso, -7);
    const ids = new Set<string>();
    for (const a of attendance) {
      if ((extractIsoDatePart(a.date) || "") >= thresholdIso) {
        ids.add(a.studentId);
      }
    }
    return ids;
  }, [attendance, effectiveTodayIso]);

  const sortedStudents = useMemo(
    () =>
      stabilizeOrder(
        sortStudents(students, sortKey, effectiveTodayIso),
        (s) => s.id
      ),
    [stabilizeOrder, students, sortKey, effectiveTodayIso]
  );
  const filteredStudents = useMemo(
    () =>
      sortedStudents.filter((s) => {
        const matchesSearch = matchesSearchQuery(
          searchQuery,
          [s.fullName, s.studentCode, s.activeMembership?.seatCode],
          [s.phone]
        );

        const bucket = getStudentFilterBucket(s, todayIso);
        const balPaise = getStudentBalancePaise(s);
        const matchesStatus = (() => {
          if (statusFilter === "ALL") return true;
          if (
            statusFilter === "EXPIRING" ||
            statusFilter === "EXPIRING_1_3" ||
            statusFilter === "EXPIRING_4_7" ||
            statusFilter === "EXPIRING_8_15"
          ) {
            if (
              !s.activeMembership ||
              s.status === "EXITED" ||
              s.status === "INACTIVE" ||
              s.status === "PENDING" ||
              s.status === "FROZEN" ||
              s.activeMembership.status === "PAUSED"
            ) {
              return false;
            }
            const endIso = extractIsoDatePart(s.activeMembership.endDate);
            if (!endIso) {
              return statusFilter === "EXPIRING" ? s.status === "EXPIRING" : false;
            }
            const daysLeft = diffCalendarDays(
              endIso,
              todayIso || getTodayIstDateString()
            );
            if (statusFilter === "EXPIRING_1_3") return daysLeft >= 0 && daysLeft <= 3;
            if (statusFilter === "EXPIRING_4_7") return daysLeft >= 4 && daysLeft <= 7;
            if (statusFilter === "EXPIRING_8_15") return daysLeft >= 8 && daysLeft <= 15;
            return daysLeft >= 0 && daysLeft <= 7;
          }
          if (statusFilter === "QUIET") {
            const m = s.activeMembership;
            if (!m || (m.status !== "ACTIVE" && m.status !== "EXPIRING")) {
              return false;
            }
            const quietThresholdDate = addDaysIso(effectiveTodayIso, -7);
            const startIso =
              extractIsoDatePart(m.startDate) || extractIsoDatePart(s.joinDate);
            if (startIso && startIso > quietThresholdDate) return false;
            return !recentCheckInStudentIds.has(s.id);
          }
          if (statusFilter === "EXPIRED") {
            return isStudentPassExpired(s, todayIso);
          }
          if (statusFilter === "DUES") {
            return balPaise > 0;
          }
          return bucket === statusFilter;
        })();

        return matchesSearch && matchesStatus;
      }),
    [
      sortedStudents,
      searchQuery,
      todayIso,
      effectiveTodayIso,
      statusFilter,
      recentCheckInStudentIds,
    ]
  );

  const directoryStats = useMemo(() => {
    const resolvedToday = todayIso || getTodayIstDateString();
    let activeClearCount = 0;
    let pausedCount = 0;
    let expiredCount = 0;
    let leftCount = 0;
    let pendingCount = 0;
    let needsActionCount = 0;
    let expiringCount = 0;
    let duesAccountsCount = 0;
    let totalDuePaise = 0;

    for (const s of students) {
      const bucket = getStudentFilterBucket(s, todayIso);
      if (bucket === "ACTIVE") activeClearCount += 1;
      else if (bucket === "PAUSED") pausedCount += 1;
      else if (bucket === "LEFT") leftCount += 1;
      else if (bucket === "PENDING") pendingCount += 1;
      else if (bucket === "NEEDS_ACTION") needsActionCount += 1;

      if (isStudentPassExpired(s, todayIso)) expiredCount += 1;

      if (
        s.status !== "FROZEN" &&
        s.status !== "EXITED" &&
        s.status !== "INACTIVE" &&
        s.status !== "PENDING" &&
        s.activeMembership &&
        s.activeMembership.status !== "PAUSED"
      ) {
        const endIso = extractIsoDatePart(s.activeMembership.endDate);
        if (!endIso) {
          if (s.status === "EXPIRING") expiringCount += 1;
        } else {
          const daysLeft = diffCalendarDays(endIso, resolvedToday);
          if (daysLeft >= 0 && daysLeft <= 7) expiringCount += 1;
        }
      }

      const bal = getStudentBalancePaise(s);
      if (bal > 0) {
        duesAccountsCount += 1;
        totalDuePaise += bal;
      }
    }

    return {
      activeClearCount,
      pausedCount,
      expiredCount,
      leftCount,
      pendingCount,
      needsActionCount,
      expiringCount,
      activeRunningCount: activeClearCount + expiringCount,
      duesAccountsCount,
      totalDuePaise,
    };
  }, [students, todayIso]);

  const {
    activeClearCount,
    pausedCount,
    expiredCount,
    leftCount,
    pendingCount,
    needsActionCount,
    expiringCount,
    activeRunningCount,
    duesAccountsCount,
    totalDuePaise,
  } = directoryStats;

  const activeSeatIds = useMemo(
    () =>
      new Set(seats.filter((s) => s.isActive !== false).map((s) => s.id)),
    [seats]
  );

  const showStatusGroups = sortKey === "default";
  const statusGroupCounts = useMemo(() => {
    const counts = new Map<StudentMajorStatusKey, number>();
    if (showStatusGroups) {
      for (const s of filteredStudents) {
        const g = getStudentMajorStatusGroup(s, todayIso);
        counts.set(g.key, (counts.get(g.key) ?? 0) + 1);
      }
    }
    return counts;
  }, [showStatusGroups, filteredStudents, todayIso]);

  const libraryName =
    tenantMeta?.name ||
    (currentTenantId === "tenant-zenith" ? "Zenith Reading Hall" : "Study Library");

  const handleSendWhatsAppReminder = async (student: Student) => {
    const balanceDuePaise = getStudentBalancePaise(student);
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
      showToast("Valid member mobile number is required for WhatsApp reminders.", "warning");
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

  const needsActionList = students.filter(
    (s) => getStudentFilterBucket(s, todayIso) === "NEEDS_ACTION"
  );

  const handleBulkRemind = async () => {
    if (needsActionList.length === 0) {
      showToast("No members need reminders right now.", "info");
      return;
    }
    const res = await fetch("/api/reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entries: needsActionList.map((s) => ({
          studentId: s.id,
          studentName: s.fullName,
          membershipId: s.activeMembership?.id,
          kind: getStudentBalancePaise(s) > 0 ? "DUES" : "EXPIRY",
        })),
      }),
    });
    if (res.ok) {
      showToast(
        `Logged WhatsApp reminders for ${needsActionList.length} member(s).`,
        "success"
      );
      void handleSendWhatsAppReminder(needsActionList[0]);
    } else {
      showToast("Could not log bulk reminders.", "error");
    }
  };

  const canAdmit = hasUserPermission("ADMISSION_CREATE");
  const canExportCsv = hasUserPermission("CSV_EXPORT");

  const [fromSetup, setFromSetup] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("from") === "setup") {
      Promise.resolve().then(() => setFromSetup(true));
    }
    if (canAdmit && params.get("import") === "1") {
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
          ? `Enrollments Queue (${pendingAdmissionsCount})`
          : "Enrollments Queue",
      icon: ClipboardCheck,
      onClick: () => router.push("/admissions"),
    });
  }
  if (canViewAppRequests) {
    mobileMenuItems.push({
      id: "student-requests",
      label:
        pendingRequestsCount > 0
          ? `Member Requests (${pendingRequestsCount})`
          : "Member Requests",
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
  if (needsActionList.length > 0) {
    mobileMenuItems.push({
      id: "bulk-remind",
      label: `Bulk Remind (${needsActionList.length})`,
      icon: MessageCircle,
      onClick: () => void handleBulkRemind(),
    });
  }
  if (canExportCsv && canAdmit) {
    mobileMenuItems.push({
      id: "import-csv",
      label: "Import Members CSV",
      icon: Upload,
      onClick: () => setShowBulkImport(true),
    });
  }
  if (canExportCsv) {
    mobileMenuItems.push({
      id: "export-csv",
      label: "Export Members CSV",
      icon: Download,
      onClick: () => exportCsv("students"),
    });
    mobileMenuItems.push({
      id: "export-memberships-csv",
      label: "Export Passes CSV",
      icon: Download,
      onClick: () =>
        window.open("/api/reports/memberships/export", "_blank", "noopener,noreferrer"),
    });
  }

  const anySheetOpen = Boolean(
    showBulkImport ||
      showAdmissionSheet ||
      showShareLinkDrawer ||
      selectedStudent ||
      startPlanStudentId ||
      collectTarget ||
      renewTarget ||
      transferTarget ||
      changePlanTarget ||
      cancelTarget ||
      pauseTarget
  );

  useRegisterMobileActions(
    {
      hideMobileSearch: true,
      menuItems: mobileMenuItems,
      fab: canAdmit
        ? {
            label: "Admit",
            onClick: () => setShowAdmissionSheet(true),
            hidden: anySheetOpen,
          }
        : null,
    },
    [
      canAdmit,
      canViewAppRequests,
      canExportCsv,
      pendingAdmissionsCount,
      pendingRequestsCount,
      needsActionList.length,
      anySheetOpen,
    ]
  );

  const desktopOverflowItems: PageHeaderOverflowItem[] = [];
  if (canAdmit) {
    desktopOverflowItems.push({
      id: "pending-admissions",
      label:
        pendingAdmissionsCount > 0
          ? `Pending Enrollments (${pendingAdmissionsCount})`
          : "Pending Enrollments Queue",
      icon: ClipboardCheck,
      onClick: () => router.push("/admissions"),
    });
  }
  if (canViewAppRequests) {
    desktopOverflowItems.push({
      id: "student-requests",
      label:
        pendingRequestsCount > 0
          ? `Member Requests (${pendingRequestsCount})`
          : "Member Requests",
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
  if (needsActionList.length > 0) {
    desktopOverflowItems.push({
      id: "bulk-remind",
      label: `Bulk Remind (${needsActionList.length})`,
      icon: MessageCircle,
      onClick: () => void handleBulkRemind(),
    });
  }
  if (canExportCsv && canAdmit) {
    desktopOverflowItems.push({
      id: "import-csv",
      label: "Import Members CSV",
      icon: Upload,
      onClick: () => setShowBulkImport(true),
    });
  }
  if (canExportCsv) {
    desktopOverflowItems.push({
      id: "export-csv",
      label: "Export Members CSV",
      icon: Download,
      onClick: () => exportCsv("students"),
    });
    desktopOverflowItems.push({
      id: "export-memberships-csv",
      label: "Export Passes CSV",
      icon: Download,
      onClick: () =>
        window.open("/api/reports/memberships/export", "_blank", "noopener,noreferrer"),
    });
  }

  return (
    <div className="space-y-4 lg:space-y-5">
      {/* Page Title & Minimal Actions (Desktop lg+; Mobile uses TopNavbar ⋯ + FAB) */}
      <PageHeader
        title="Members"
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
              <AdmissionActionMenu
                dataGuide="students-add"
                onSendSelfJoinLink={() => setShowShareLinkDrawer(true)}
              />
            )}
          </div>
        }
      />

      {fromSetup && (
        <div className="mb-3 rounded-control border border-line bg-surface px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-caption">
          <span className="text-fg-2">
            Importing member records for library setup.
          </span>
          <Link
            href="/setup?step=5"
            className={buttonClasses({ variant: "secondary", size: "sm" })}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Setup</span>
          </Link>
        </div>
      )}

      {pendingAdmissionsCount > 0 && canAdmit && (
        <DismissibleBanner
          tone="warn"
          storageKey={`dismiss_pending_admissions_${currentTenantId}_${pendingAdmissionsCount}`}
          dismissLabel="Dismiss pending enrollments notice"
          action={
            <Link
              href="/admissions"
              className="font-semibold text-accent hover:underline"
            >
              Review in Enrollments
            </Link>
          }
        >
          <span>
            <strong className="tabular-nums">{pendingAdmissionsCount}</strong> self-enrollment{" "}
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
          <Button
            type="button"
            variant="link"
            size="sm"
            icon={RefreshCw}
            onClick={() => void retryHydration()}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Unified Summary Strip + Controls Row */}
            <SummaryStrip
              mainLabel="Active members"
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
                { label: "Active Members", value: activeRunningCount },
                { label: "Expiring Soon", value: expiringCount, tone: expiringCount > 0 ? "warn" : "default" },
                {
                  label: "Dues Pending",
                  value: formatWholeRupees(totalDuePaise),
                  tone: totalDuePaise > 0 ? "bad" : "default",
                },
              ]}
              breakdownTitle="Member Seat & Plan Insights"
              breakdownContent={
                students.length === 0
                  ? undefined
                  : (close) => {
                      const resolvedToday = todayIso || getTodayIstDateString();
                      const seatTypeByCode = new Map<string, string>();
                      for (const seat of seats) {
                        seatTypeByCode.set(seat.seatCode, seat.type);
                      }

                      let reservedCount = 0;
                      let rotationalCount = 0;
                      let unassignedCount = 0;
                      let expiringUrgentCount = 0;
                      let expiringLaterCount = 0;
                      const planCounts = new Map<string, number>();
                      let activeMembersAnalyzed = 0;

                      for (const s of students) {
                        const isRunning =
                          s.status !== "FROZEN" &&
                          s.status !== "EXITED" &&
                          s.status !== "INACTIVE" &&
                          s.status !== "PENDING" &&
                          s.activeMembership &&
                          s.activeMembership.status !== "PAUSED" &&
                          !isStudentPassExpired(s, todayIso);

                        if (!isRunning || !s.activeMembership) continue;
                        activeMembersAnalyzed += 1;

                        const code = s.activeMembership.seatCode?.trim();
                        if (!code) {
                          unassignedCount += 1;
                        } else if (
                          /flex|rot/i.test(code) ||
                          seatTypeByCode.get(code) === "ROTATIONAL"
                        ) {
                          rotationalCount += 1;
                        } else {
                          reservedCount += 1;
                        }

                        const planLabel =
                          s.activeMembership.planName?.trim() || "Custom Pass";
                        planCounts.set(planLabel, (planCounts.get(planLabel) ?? 0) + 1);

                        const endIso = extractIsoDatePart(s.activeMembership.endDate);
                        if (endIso) {
                          const daysLeft = diffCalendarDays(endIso, resolvedToday);
                          if (daysLeft >= 0 && daysLeft <= 3) expiringUrgentCount += 1;
                          else if (daysLeft >= 4 && daysLeft <= 7) expiringLaterCount += 1;
                        }
                      }

                      const sortedPlans = Array.from(planCounts.entries()).sort(
                        (a, b) => b[1] - a[1]
                      );
                      const reservedPct =
                        activeMembersAnalyzed > 0
                          ? Math.round((reservedCount / activeMembersAnalyzed) * 100)
                          : 0;
                      const rotationalPct =
                        activeMembersAnalyzed > 0
                          ? Math.round((rotationalCount / activeMembersAnalyzed) * 100)
                          : 0;

                      return (
                        <div className="space-y-4">
                          {activeMembersAnalyzed > 0 && (
                            <section aria-label="Seat Allocation" className="space-y-2.5">
                              <h4 className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                                Seat Type Split ({activeMembersAnalyzed} active)
                              </h4>
                              <div className="h-2.5 rounded-full bg-sunken overflow-hidden flex gap-0.5">
                                {reservedCount > 0 && (
                                  <div
                                    className="h-full bg-ok-dot"
                                    style={{ width: `${Math.max(4, reservedPct)}%` }}
                                  />
                                )}
                                {rotationalCount > 0 && (
                                  <div
                                    className="h-full bg-accent"
                                    style={{ width: `${Math.max(4, rotationalPct)}%` }}
                                  />
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-caption">
                                <span className="inline-flex items-center gap-1.5 text-fg-2 tabular-nums">
                                  <span className="w-2 h-2 rounded-full bg-ok-dot" />
                                  <span className="font-semibold text-fg">{reservedCount}</span>
                                  <span>Reserved</span>
                                </span>
                                <span className="inline-flex items-center gap-1.5 text-fg-2 tabular-nums">
                                  <span className="w-2 h-2 rounded-full bg-accent" />
                                  <span className="font-semibold text-fg">{rotationalCount}</span>
                                  <span>Rotational</span>
                                </span>
                                {unassignedCount > 0 && (
                                  <span className="inline-flex items-center gap-1.5 text-warn tabular-nums">
                                    <span className="w-2 h-2 rounded-full bg-warn-dot" />
                                    <span className="font-semibold">{unassignedCount}</span>
                                    <span>Unassigned</span>
                                  </span>
                                )}
                              </div>
                            </section>
                          )}

                          {sortedPlans.length > 0 && (
                            <section aria-label="Active Pass Mix" className="space-y-2">
                              <h4 className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                                Membership Plan Mix
                              </h4>
                              <div className="rounded-card border border-line bg-surface divide-y divide-line overflow-hidden">
                                {sortedPlans.slice(0, 5).map(([planName, count]) => {
                                  const share =
                                    activeMembersAnalyzed > 0
                                      ? Math.round((count / activeMembersAnalyzed) * 100)
                                      : 0;
                                  return (
                                    <div
                                      key={planName}
                                      className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                                    >
                                      <span className="text-secondary font-medium text-ink-2 truncate">
                                        {planName}
                                      </span>
                                      <span className="inline-flex items-center gap-2 shrink-0 tabular-nums">
                                        <span className="text-caption text-fg-3">
                                          {share}%
                                        </span>
                                        <Badge variant="neutral">{count}</Badge>
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </section>
                          )}

                          {(expiringCount > 0 || duesAccountsCount > 0) && (
                            <section aria-label="Quick Triage" className="space-y-2">
                              <h4 className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                                Quick Triage (Tap to open)
                              </h4>
                              <div className="rounded-card border border-line bg-surface divide-y divide-line overflow-hidden">
                                {expiringCount > 0 && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={() => {
                                      setGuidedTab(undefined);
                                      setActiveTab("directory");
                                      setStatusFilter("EXPIRING");
                                      close();
                                    }}
                                    className="w-full !h-auto !min-h-12 !px-3.5 !py-2.5 !justify-between !rounded-none !border-0 hover:!bg-sunken/60"
                                  >
                                    <span className="text-left">
                                      <span className="block text-secondary font-medium text-ink">
                                        Expiring within 7 days
                                      </span>
                                      <span className="block text-caption text-fg-3 tabular-nums">
                                        {expiringUrgentCount} urgent (1-3d), {expiringLaterCount} in 4-7d
                                      </span>
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 shrink-0">
                                      <Badge variant={expiringUrgentCount > 0 ? "overdue" : "expiring"}>
                                        {expiringCount}
                                      </Badge>
                                      <ChevronRight className="w-4 h-4 text-fg-3" aria-hidden="true" />
                                    </span>
                                  </Button>
                                )}
                                {duesAccountsCount > 0 && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={() => {
                                      setGuidedTab(undefined);
                                      setActiveTab("dues");
                                      close();
                                    }}
                                    className="w-full !h-auto !min-h-12 !px-3.5 !py-2.5 !justify-between !rounded-none !border-0 hover:!bg-sunken/60"
                                  >
                                    <span className="text-left">
                                      <span className="block text-secondary font-medium text-bad">
                                        Members with pending dues
                                      </span>
                                      <span className="block text-caption text-fg-3 tabular-nums">
                                        {duesAccountsCount} {duesAccountsCount === 1 ? "account" : "accounts"}
                                      </span>
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 shrink-0">
                                      <span className="text-row font-semibold text-bad tabular-nums">
                                        {formatPaise(totalDuePaise)}
                                      </span>
                                      <ChevronRight className="w-4 h-4 text-fg-3" aria-hidden="true" />
                                    </span>
                                  </Button>
                                )}
                              </div>
                            </section>
                          )}
                        </div>
                      );
                    }
              }
            />

            <div className="border-b border-line">
              <SegmentedControl<"directory" | "dues">
                variant="underline"
                ariaLabel="Members sections"
                value={activeTab}
                onChange={(next) => {
                  setGuidedTab(undefined);
                  setActiveTab(next);
                }}
                options={[
                  { value: "directory", label: "Members" },
                  {
                    value: "dues",
                    label:
                      duesAccountsCount > 0
                        ? `Dues & Reminders (${duesAccountsCount})`
                        : "Dues & Reminders",
                    dotTone: duesAccountsCount > 0 ? "red" : undefined,
                    dotPulse: guidedTab === "dues" && duesAccountsCount > 0,
                  },
                ]}
              />
            </div>

            {activeTab === "directory" && (
            <ControlsRow
              dataGuide="students-controls"
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              searchPlaceholder="Search name, mobile, ID, seat..."
              filterAriaLabel="Filter members"
              filterValue={statusFilter}
              guidedFilterValue={guidedFilter}
              onFilterChange={(next) => {
                setGuidedFilter(undefined);
                const typedNext = next as
                  | "ALL"
                  | "NEEDS_ACTION"
                  | "PENDING"
                  | "ACTIVE"
                  | "PAUSED"
                  | "EXPIRED"
                  | "LEFT"
                  | "EXPIRING"
                  | "EXPIRING_1_3"
                  | "EXPIRING_4_7"
                  | "EXPIRING_8_15"
                  | "DUES"
                  | "QUIET";
                setStatusFilter((prev) =>
                  typedNext === "ALL" ? "ALL" : prev === typedNext ? "ALL" : typedNext
                );
              }}
              chips={[
                { value: "ALL", label: "All", count: students.length },
                ...(statusFilter === "EXPIRING" ||
                statusFilter === "EXPIRING_1_3" ||
                statusFilter === "EXPIRING_4_7" ||
                statusFilter === "EXPIRING_8_15"
                  ? [
                      {
                        value: statusFilter,
                        label:
                          statusFilter === "EXPIRING_1_3"
                            ? "Expiring 1-3d"
                            : statusFilter === "EXPIRING_4_7"
                              ? "Expiring 4-7d"
                              : statusFilter === "EXPIRING_8_15"
                                ? "Expiring 8-15d"
                                : "Expiring 7d",
                        count: filteredStudents.length,
                        dotTone:
                          statusFilter === "EXPIRING_1_3"
                            ? ("red" as const)
                            : ("amber" as const),
                        dotPulse: guidedFilter === statusFilter,
                      },
                    ]
                  : []),
                ...(statusFilter === "DUES"
                  ? [
                      {
                        value: "DUES",
                        label: "With Dues",
                        count: filteredStudents.length,
                        dotTone: "red" as const,
                        dotPulse: guidedFilter === "DUES",
                      },
                    ]
                  : []),
                ...(statusFilter === "QUIET"
                  ? [
                      {
                        value: "QUIET",
                        label: "Quiet 7d",
                        count: filteredStudents.length,
                        dotTone: "amber" as const,
                        dotPulse: guidedFilter === "QUIET",
                      },
                    ]
                  : []),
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
                  count: needsActionCount,
                  dotTone: needsActionCount > 0 ? "red" : undefined,
                  dotPulse: guidedFilter === "NEEDS_ACTION",
                },
                {
                  value: "ACTIVE",
                  label: "Active",
                  count: activeClearCount,
                },
                { value: "PAUSED", label: "Paused", count: pausedCount },
                {
                  value: "EXPIRED",
                  label: "Expired",
                  count: expiredCount,
                  dotTone: guidedFilter === "EXPIRED" && expiredCount > 0 ? "red" : undefined,
                  dotPulse: guidedFilter === "EXPIRED" && expiredCount > 0,
                },
                { value: "LEFT", label: "Left", count: leftCount },
              ]}
              resultCount={filteredStudents.length}
              resultNoun={filteredStudents.length === 1 ? "member" : "members"}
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
                { key: "plan", label: "Plan" },
                { key: "shift", label: "Shift" },
              ]}
            />
            )}

      {activeTab === "dues" ? (
        <StudentDuesTab
          canCollect={canCollectPayments}
          onCollect={(student) => setCollectTarget(student)}
          onSelectStudent={(student) => setSelectedStudent(student)}
        />
      ) : (
        <>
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
      <div data-guide="students-list">
      <Section variant="list">
        {/* Mobile & Tablet 2-Line RecordRows */}
        <div className="lg:hidden">
          {filteredStudents.length === 0 ? (
            <EmptyState
              icon={UserPlus}
              title={
                searchQuery || statusFilter !== "ALL"
                  ? searchQuery.trim()
                    ? `No members match '${searchQuery.trim()}'`
                    : "No members match the selected filter."
                  : "No members yet"
              }
              description={
                searchQuery || statusFilter !== "ALL"
                  ? "Try clearing your search or status filter."
                  : "Add your first member to assign a seat and pass, or import an existing CSV sheet."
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
                  ? { label: "Add member", href: "/admissions/new", icon: UserPlus }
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
                      label: "Explore with 12 sample members",
                      variant: "link",
                      onClick: () => void handleLoadSampleFromEmpty(),
                    }
                  : undefined
              }
            />
          ) : (
            (() => {
              const sliced = filteredStudents.slice(0, visibleLimit);
              const mobileGroups: Array<{
                key: string;
                label?: string;
                count?: number;
                items: Student[];
              }> = [];
              if (showStatusGroups) {
                for (const student of sliced) {
                  const meta = getStudentMajorStatusGroup(student, todayIso);
                  const last = mobileGroups[mobileGroups.length - 1];
                  if (last && last.key === meta.key) {
                    last.items.push(student);
                  } else {
                    mobileGroups.push({
                      key: meta.key,
                      label: meta.label,
                      count: statusGroupCounts.get(meta.key) ?? 0,
                      items: [student],
                    });
                  }
                }
              } else {
                mobileGroups.push({ key: "ALL", items: sliced });
              }

              return (
            <>
              {mobileGroups.map((group, groupIdx) => (
                <div key={`${group.key}-${groupIdx}`}>
                  {group.label && (
                    <div className="sticky top-[var(--sticky-day-top)] lg:top-0 z-[5] transition-[top] duration-200 ease-out bg-page px-4 py-1.5 text-overline font-semibold uppercase tracking-[0.06em] text-fg-3 border-y border-line first:border-t-0">
                      {group.label} ({group.count ?? 0})
                    </div>
                  )}
                  {group.items.map((student, itemIdx) => {
                    const derived = deriveStudentRecordState(student, todayIso, {
                      canAdmit,
                      canCollectPayments,
                      canTransferSeat,
                    });
                    const { balancePaise, hasDues, relEnd, statusTone, statusLabel } =
                      derived;

                    const isUrgentTimeline =
                      (statusLabel === "Overdue" || statusLabel === "Expiring") &&
                      Boolean(student.activeMembership?.endDate);
                    const isArchivedSeat = Boolean(
                      student.activeMembership?.seatId &&
                        student.activeMembership.seatId !== "ROTATIONAL" &&
                        !activeSeatIds.has(student.activeMembership.seatId) &&
                        !derived.isArchived &&
                        student.activeMembership.status !== "EXPIRED" &&
                        student.activeMembership.status !== "OVERDUE" &&
                        !derived.relEnd.isExpired
                    );
                    const displayStatusLabel = isUrgentTimeline
                      ? relEnd.compactLabel
                      : statusLabel;
                    const endContextLabel =
                      derived.isPaused && student.activeMembership?.endDate
                        ? relEnd.compactLabel.replace(/^Ends\s+/i, "Until ")
                        : !isUrgentTimeline &&
                          !derived.isArchived &&
                          statusLabel !== "Pending" &&
                          student.activeMembership?.endDate
                        ? relEnd.compactLabel
                        : null;

                    const primaryAction =
                      !hasDues && derived.rowAction
                        ? {
                            label: derived.rowAction.label,
                            tone: "link" as const,
                            onClick: () => {
                              if (derived.rowAction?.kind === "RESUME") {
                                void handleResumeMembership(student);
                              } else if (derived.rowAction?.kind === "START_PLAN") {
                                setStartPlanStudentId(student.id);
                              } else {
                                setRenewTarget(student);
                              }
                            },
                            ariaLabel: `${derived.rowAction.label} ${student.fullName}`,
                          }
                        : null;

                    return (
                      <RecordRow
                        key={student.id}
                        showDivider={itemIdx > 0}
                        avatarText=""
                        avatarUrl={student.avatarUrl}
                        title={student.fullName}
                        status={{ tone: statusTone, label: displayStatusLabel }}
                        context={[
                          endContextLabel,
                          student.activeMembership?.planName || "No plan yet",
                          isArchivedSeat ? "Archived seat" : null,
                        ]}
                        actionDotTone={
                          statusTone === "bad"
                            ? "red"
                            : statusTone === "warn" ||
                                isStudentProfileNeedsCompletion(student)
                              ? "amber"
                              : undefined
                        }
                        keyMetric={hasDues ? formatWholeRupees(balancePaise) : ""}
                        keyUnit={hasDues ? "due" : undefined}
                        keyTone={hasDues ? "bad" : "default"}
                        onPress={() => {
                          setSelectedStudent(student);
                        }}
                        quickAction={
                          !derived.isArchived ? (
                            <WhatsAppQuickPopover
                              student={student}
                              templates={commTemplates}
                              libraryName={libraryName}
                              upiId={commMeta.upiId}
                              wifiDetails={commMeta.wifiDetails}
                              hasWhatsAppPack={commMeta.hasWhatsAppPack}
                              gatewayConfigured={commMeta.gatewayConfigured}
                            />
                          ) : undefined
                        }
                        primaryAction={primaryAction}
                      />
                    );
                  })}
                </div>
              ))}
              {filteredStudents.length > visibleLimit && (
                <div className="p-3 text-center border-t border-line">
                  <Button
                    type="button"
                    variant="link"
                    size="md"
                    onClick={() => setVisibleLimit((n) => n + 25)}
                  >
                    Load more ({filteredStudents.length - visibleLimit} remaining)
                  </Button>
                </div>
              )}
            </>
              );
            })()
          )}
        </div>

        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="h-10 bg-page sticky top-0 z-20 text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 border-b border-line">
                <th className="py-2 px-4">Member</th>
                <th className="py-2 px-4">Seat</th>
                <th className="py-2 px-4">{shiftsEnabled ? "Shift & Plan" : "Plan"}</th>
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
                            ? `No members match '${searchQuery.trim()}'`
                            : "No members match the selected filter."
                          : "No members yet"
                      }
                      description={
                        searchQuery || statusFilter !== "ALL"
                          ? "Try clearing your search or status filter."
                          : "Add your first member to assign a seat and pass, or import an existing CSV sheet."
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
                          ? { label: "Add member", href: "/admissions/new", icon: UserPlus }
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
                              label: "Explore with 12 sample members",
                              variant: "link",
                              onClick: () => void handleLoadSampleFromEmpty(),
                            }
                          : undefined
                      }
                    />
                  </td>
                </tr>
              ) : (
                (() => {
                  let prevGroupKey = "";
                  return filteredStudents.slice(0, visibleLimit).map((student) => {
                  const derived = deriveStudentRecordState(student, todayIso, {
                    canAdmit,
                    canCollectPayments,
                    canTransferSeat,
                  });
                  const { balancePaise, relEnd, statusTone, statusLabel } = derived;
                  const groupMeta = showStatusGroups
                    ? getStudentMajorStatusGroup(student, todayIso)
                    : null;
                  const isNewGroup =
                    Boolean(groupMeta) && groupMeta!.key !== prevGroupKey;
                  if (groupMeta) prevGroupKey = groupMeta.key;
                  const badgeVariant =
                    statusTone === "bad"
                      ? "overdue"
                      : statusTone === "warn"
                      ? "expiring"
                      : statusTone === "neutral"
                      ? "neutral"
                      : "active";
                  return (
                    <React.Fragment key={student.id}>
                    {isNewGroup && groupMeta && (
                      <tr className="bg-page border-b border-line">
                        <td
                          colSpan={7}
                          className="py-2 px-4 text-overline font-semibold uppercase tracking-[0.06em] text-fg-3"
                        >
                          {groupMeta.label} ({statusGroupCounts.get(groupMeta.key) ?? 0})
                        </td>
                      </tr>
                    )}
                    <tr
                      onClick={() => {
                        setSelectedStudent(student);
                      }}
                      className="h-[52px] border-b border-line hover:bg-sunken transition-colors duration-[120ms] cursor-pointer group"
                    >
                      <td className="py-2 px-4">
                        <EntityCell
                          showAvatar
                          avatarUrl={student.avatarUrl}
                          title={student.fullName}
                          code={student.studentCode}
                          subtitle={student.phone}
                        />
                      </td>

                      <td className="py-2 px-4">
                        <SeatPill
                          seatCode={student.activeMembership?.seatCode}
                          archived={Boolean(
                            student.activeMembership?.seatId &&
                              student.activeMembership.seatId !== "ROTATIONAL" &&
                              !activeSeatIds.has(student.activeMembership.seatId) &&
                              !derived.isArchived &&
                              student.activeMembership.status !== "EXPIRED" &&
                              student.activeMembership.status !== "OVERDUE" &&
                              !derived.relEnd.isExpired
                          )}
                        />
                      </td>

                      <td className="py-2 px-4">
                        <p className="text-sm font-medium text-fg">
                          {student.activeMembership?.planName || "No plan yet"}
                        </p>
                        {shiftsEnabled && (
                          <p className="text-caption text-fg-3">
                            {student.activeMembership?.shiftName || "Unassigned"}
                          </p>
                        )}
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
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {!derived.isArchived && (
                            <WhatsAppQuickPopover
                              student={student}
                              templates={commTemplates}
                              libraryName={libraryName}
                              upiId={commMeta.upiId}
                              wifiDetails={commMeta.wifiDetails}
                              hasWhatsAppPack={commMeta.hasWhatsAppPack}
                              gatewayConfigured={commMeta.gatewayConfigured}
                            />
                          )}
                          <TableActionPill
                            label="Manage"
                            showChevron
                            dotTone={
                              statusTone === "bad"
                                ? "red"
                                : statusTone === "warn" ||
                                    isStudentProfileNeedsCompletion(student)
                                  ? "amber"
                                  : undefined
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedStudent(student);
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                    </React.Fragment>
                  );
                });
                })()
              )}
            </tbody>
          </table>
          {filteredStudents.length > visibleLimit && (
            <div className="py-3 px-4 flex items-center justify-between border-b border-line text-caption text-ink-3">
              <span>
                1 to {Math.min(visibleLimit, filteredStudents.length)} of{" "}
                {filteredStudents.length}
              </span>
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => setVisibleLimit((n) => n + 25)}
              >
                Load more
              </Button>
            </div>
          )}
        </div>
      </Section>
      </div>
      )}
        </>
      )}

      {/* Unified Fast Side Drawer (Desktop) / Bottom Sheet (Mobile) */}
      {(() => {
        if (!selectedStudent) return null;
        const derived = deriveStudentRecordState(selectedStudent, todayIso, {
          canAdmit,
          canCollectPayments,
          canTransferSeat,
        });
        const {
          balancePaise,
          hasDues,
          isArchived,
          isPaused,
          needsFirstPlan,
          needsRenewal,
          relEnd,
        } = derived;
        const m = selectedStudent.activeMembership;
        const missingDetails = isArchived
          ? []
          : getMissingStudentDetails(selectedStudent);
        const profileHref = `/students/${encodeURIComponent(selectedStudent.id)}`;
        const openProfileEdit = () => {
          const target = selectedStudent;
          setSelectedStudent(null);
          setEditTarget({
            student: target,
            guideMissing: missingDetails.length > 0,
          });
        };

        const primaryAction =
          hasDues && canCollectPayments
            ? {
                label: `Collect ${formatPaise(balancePaise)}`,
                dotTone: "red" as const,
                dotPulse: true,
                onClick: () => {
                  const target = selectedStudent;
                  setSelectedStudent(null);
                  setCollectTarget(target);
                },
              }
            : isPaused && canAdmit
            ? {
                label: "Resume Plan",
                dotTone: "amber" as const,
                onClick: () => {
                  const target = selectedStudent;
                  setSelectedStudent(null);
                  void handleResumeMembership(target);
                },
              }
            : needsFirstPlan && canAdmit
            ? {
                label: "Start a Plan",
                dotTone: "amber" as const,
                dotPulse: true,
                onClick: () => {
                  const id = selectedStudent.id;
                  setSelectedStudent(null);
                  setStartPlanStudentId(id);
                },
              }
            : needsRenewal && canAdmit
            ? {
                label: "Renew Plan",
                dotTone: (derived.statusLabel === "Expired" ? "red" : "amber") as "red" | "amber",
                dotPulse: true,
                onClick: () => {
                  const target = selectedStudent;
                  setSelectedStudent(null);
                  setRenewTarget(target);
                },
              }
            : selectedStudent.status === "PENDING" && canAdmit
            ? {
                label: "Review in Enrollments",
                dotTone: "amber" as const,
                onClick: () => {
                  setSelectedStudent(null);
                  router.push("/admissions");
                },
              }
            : null;

        const secondaryActions: DetailSheetAction[] = [];
        if (needsFirstPlan && canAdmit && primaryAction?.label !== "Start a Plan") {
          secondaryActions.push({
            id: "start-plan",
            label: "Start a plan",
            icon: Sparkles,
            onClick: () => {
              const id = selectedStudent.id;
              setSelectedStudent(null);
              setStartPlanStudentId(id);
            },
          });
        }
        if (m && !isPaused && !isArchived && canAdmit && primaryAction?.label !== "Renew Plan") {
          secondaryActions.push({
            id: "renew-plan",
            label: "Renew plan",
            icon: RefreshCw,
            onClick: () => {
              const target = selectedStudent;
              setSelectedStudent(null);
              setRenewTarget(target);
            },
          });
        }
        if (m && !isPaused && !isArchived && canAdmit) {
          secondaryActions.push({
            id: "change-plan",
            label: "Change plan / shift",
            icon: ArrowLeftRight,
            onClick: () => {
              const target = selectedStudent;
              setSelectedStudent(null);
              setChangePlanTarget(target);
            },
          });
        }
        if (m && !isArchived && canTransferSeat) {
          secondaryActions.push({
            id: "transfer-seat",
            label: "Change seat",
            icon: Armchair,
            onClick: () => {
              const target = selectedStudent;
              setSelectedStudent(null);
              setTransferTarget(target);
            },
          });
        }
        if (m && !isPaused && !isArchived && canAdmit && !relEnd.isExpired) {
          secondaryActions.push({
            id: "pause-plan",
            label: isFrontDesk && !isOwnerOrAdmin ? "Request pause / freeze" : "Pause / freeze plan",
            icon: PauseCircle,
            onClick: () => {
              const target = selectedStudent;
              setSelectedStudent(null);
              setPauseTarget(target);
            },
          });
        }
        if (isPaused && canAdmit && primaryAction?.label !== "Resume Plan") {
          secondaryActions.push({
            id: "resume-plan",
            label: "Resume plan",
            icon: PlayCircle,
            onClick: () => {
              const target = selectedStudent;
              setSelectedStudent(null);
              void handleResumeMembership(target);
            },
          });
        }
        secondaryActions.push({
          id: "whatsapp",
          label: hasDues ? "Send WhatsApp reminder" : "Message on WhatsApp",
          icon: MessageCircle,
          onClick: () => {
            const target = selectedStudent;
            setSelectedStudent(null);
            void handleSendWhatsAppReminder(target);
          },
        });
        secondaryActions.push({
          id: "call",
          label: `Call ${selectedStudent.phone}`,
          icon: Phone,
          onClick: () => {
            window.location.href = `tel:${selectedStudent.phone}`;
          },
        });
        if (!isArchived && canAdmit) {
          secondaryActions.push({
            id: "edit-details",
            label: "Edit member details",
            icon: Pencil,
            dotTone: missingDetails.length > 0 ? "amber" : undefined,
            dotPulse: missingDetails.length > 0,
            onClick: openProfileEdit,
          });
        }
        if (m && !isArchived && canCancelRefund) {
          secondaryActions.push({
            id: "cancel-plan",
            label: "Cancel plan & refund",
            icon: Trash2,
            danger: true,
            confirmTitle: `Cancel plan for ${selectedStudent.fullName}?`,
            confirmDescription:
              "This opens the cancellation form to choose a reason and optional refund.",
            confirmLabel: "Continue to Cancel",
            onClick: () => {
              const target = selectedStudent;
              setSelectedStudent(null);
              setCancelTarget(target);
            },
          });
        }
        if (!isArchived && canAdmit) {
          secondaryActions.push({
            id: "mark-left",
            label: "Mark as left",
            icon: UserX,
            danger: true,
            confirmTitle: `Mark ${selectedStudent.fullName} as left?`,
            confirmDescription:
              "Releases any assigned seat and locker while keeping payment receipts and history.",
            confirmLabel: "Mark as left",
            onClick: () => {
              const target = selectedStudent;
              setSelectedStudent(null);
              void handleMarkLeft(target);
            },
          });
        }
        if (isArchived && canAdmit) {
          secondaryActions.push({
            id: "restore-student",
            label: "Restore member",
            icon: RefreshCw,
            onClick: () => {
              const target = selectedStudent;
              setSelectedStudent(null);
              void handleRestoreStudent(target);
            },
          });
        }

        const subtitleText = m
          ? shiftsEnabled && m.shiftName
            ? `${m.planName} (${m.shiftName})`
            : m.planName
          : `${selectedStudent.studentCode} — No plan yet`;

        return (
          <MobileDetailSheet
            isOpen={Boolean(selectedStudent)}
            onClose={() => setSelectedStudent(null)}
            title={selectedStudent.fullName}
            subtitle={subtitleText}
            topLink={{
              label: "Open Full Profile",
              href: profileHref,
            }}
            fields={[
              {
                label: "Seat",
                value: m?.seatCode || "No seat",
                mono: Boolean(m?.seatCode),
              },
              {
                label: m?.endDate ? "Validity" : "Status",
                value: m?.endDate
                  ? isPaused
                    ? `Paused (${formatShortDate(m.endDate)})`
                    : formatShortDate(m.endDate)
                  : derived.statusLabel,
              },
              {
                label: "Paid",
                value: m
                  ? formatPaise(m.paidAmountPaise ?? rupeesToPaise(m.paidAmount))
                  : "—",
              },
              {
                label: "Dues",
                value: hasDues ? formatPaise(balancePaise) : "Settled",
              },
            ]}
            primaryAction={primaryAction}
            secondaryActions={secondaryActions}
          >
            {missingDetails.length > 0 && canAdmit && (
              <div className="px-3.5 py-2.5 rounded-control bg-warn-bg/50 border border-warn/25 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-caption font-semibold text-fg">
                    Profile incomplete
                  </p>
                  <p className="text-caption text-fg-2 truncate">
                    Missing {missingDetails.map((d) => d.label.toLowerCase()).join(", ")}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={openProfileEdit}
                  className="shrink-0 !font-semibold"
                >
                  Complete
                </Button>
              </div>
            )}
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

      <AdmissionOptionsSheet
        isOpen={showAdmissionSheet}
        onClose={() => setShowAdmissionSheet(false)}
        onSendSelfJoinLink={() => setShowShareLinkDrawer(true)}
      />

      <SelfAdmissionShareDrawer
        isOpen={showShareLinkDrawer}
        onClose={() => setShowShareLinkDrawer(false)}
      />

      <CreatePassSheet
        isOpen={Boolean(startPlanStudentId)}
        onClose={() => setStartPlanStudentId(null)}
        students={students}
        preselectedStudentId={startPlanStudentId || undefined}
        plans={plans}
        shifts={shifts}
        shiftsEnabled={shiftsEnabled}
        seats={seats}
        canOverridePrice={canOverridePrice}
        canCollect={canCollectPayments}
        isOwner={isOwnerOrAdmin}
        onNotify={showToast}
        onSuccess={async (receipt) => {
          await retryHydration();
          if (receipt) setActiveReceipt(receipt);
        }}
      />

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
              "Dues collected from Members"
            );
            showToast(
              res.message || "Payment recorded.",
              res.success ? "success" : "error"
            );
            if (!res.success) {
              return {
                success: false,
                error: res.message || "Could not record payment.",
              };
            }
            if (res.receipt) setActiveReceipt(res.receipt);
            await retryHydration();
            return { success: true };
          }}
        />
      )}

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
              res.message || "Plan renewed.",
              res.success ? "success" : "error"
            );
            if (!res.success) {
              return {
                success: false,
                error: res.message || "Could not renew plan.",
              };
            }
            if (res.receipt) setActiveReceipt(res.receipt);
            await retryHydration();
            return { success: true };
          }}
        />
      )}

      {transferTarget && (
        <TransferSeatModal
          isOpen={Boolean(transferTarget)}
          onClose={() => setTransferTarget(null)}
          student={transferTarget}
          students={students}
          seats={seats}
          onSubmit={async (newSeatId) => {
            const res = await reassignSeat(transferTarget.id, newSeatId);
            showToast(
              res.message || "Seat changed.",
              res.success ? "success" : "error"
            );
            if (!res.success) {
              return {
                success: false,
                error: res.message || "Seat transfer failed.",
              };
            }
            await retryHydration();
            return { success: true };
          }}
        />
      )}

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
          canCollect={canCollectPayments}
          onNotify={showToast}
          onSuccess={async (receipt) => {
            await retryHydration();
            if (receipt) setActiveReceipt(receipt);
          }}
        />
      )}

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

      <PausePlanDrawer
        isOpen={Boolean(pauseTarget)}
        onClose={() => setPauseTarget(null)}
        student={pauseTarget}
        requestOnly={isFrontDesk && !isOwnerOrAdmin}
        onNotify={showToast}
        onSuccess={async () => {
          await retryHydration();
        }}
      />

      {editTarget && (
        <EditStudentModal
          isOpen={Boolean(editTarget)}
          onClose={() => setEditTarget(null)}
          student={editTarget.student}
          guideMissing={Boolean(editTarget.guideMissing)}
          onSubmit={async (payload) => {
            try {
              const res = await fetch(
                `/api/students/${encodeURIComponent(editTarget.student.id)}`,
                {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(payload),
                }
              );
              const data = await res.json().catch(() => null);
              if (!res.ok) {
                const msg = data?.error || "Update failed.";
                showToast(msg, "error");
                return { success: false, error: msg };
              }
              await retryHydration();
              showToast("Member details updated.", "success");
              return { success: true };
            } catch {
              const msg = "Network error — could not save member details.";
              showToast(msg, "error");
              return { success: false, error: msg };
            }
          }}
        />
      )}

    </div>
  );
}
