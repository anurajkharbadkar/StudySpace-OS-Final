"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowLeftRight,
  Award,
  CreditCard,
  Edit3,
  IdCard,
  KeyRound,
  Lock,
  MessageCircle,
  MoreVertical,
  PauseCircle,
  Phone,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
  WifiOff,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { buildDuesReminderWhatsAppLink } from "@/lib/whatsapp";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { SubpageHeader } from "@/components/ui/SubpageHeader";
import { useElementScrolledPast } from "@/components/ui/StickyScrollRail";
import { Button, buttonClasses } from "@/components/ui/Button";
import { GuidingDot } from "@/components/ui/GuidingDot";
import { Drawer } from "@/components/ui/Drawer";
import { OwnerPinPromptModal } from "@/components/ui/OwnerPinPromptModal";
import { DigitalIdCardModal } from "@/components/students/DigitalIdCard";
import { resolveStudentDigitalIdCard } from "@/lib/domain/digital-id-card";
import { getMissingStudentDetails } from "@/lib/domain/profile-completeness";
import { useActionGuide } from "@/lib/hooks/useActionGuide";
import { StudentAppAccessCard } from "@/components/students/StudentAppAccessCard";
import {
  AssignLockerModal,
  CollectDuesModal,
  EditStudentModal,
  RenewPlanModal,
  TransferSeatModal,
} from "@/components/students/StudentActionModals";
import {
  CancelPassSheet,
  ChangePlanSheet,
  CreatePassSheet,
  PausePlanDrawer,
} from "@/components/memberships/PassActionModals";
import type {
  ActiveSession,
  AttendanceRecord,
  AuditLog,
  ConsentRecord,
  Locker,
  PauseRecord,
  PaymentTransaction,
  SeatAssignment,
  Student,
  WaitlistEntry,
} from "@/types";

type TabId =
  | "overview"
  | "membership"
  | "payments"
  | "attendance"
  | "locker"
  | "app_access"
  | "activity";

interface StudentDetailPayload {
  isUnmasked: boolean;
  canUnmaskPii: boolean;
  canViewAudit: boolean;
  student: Student;
  payments: PaymentTransaction[];
  attendances: AttendanceRecord[];
  activeSessions: ActiveSession[];
  locker: Locker | null;
  waitlist: WaitlistEntry[];
  consents: ConsentRecord[];
  pauseRecords?: PauseRecord[];
  seatAssignments?: SeatAssignment[];
  auditLogs: AuditLog[];
  syncedAt: string;
}

const STATUS_STYLE: Record<
  string,
  { label: string; cls: string }
> = {
  ACTIVE: { label: "Active", cls: "text-ok" },
  EXPIRING: { label: "Expiring", cls: "text-warn" },
  GRACE: { label: "Grace", cls: "text-warn" },
  EXPIRED: { label: "Expired", cls: "text-bad" },
  OVERDUE: { label: "Overdue", cls: "text-bad" },
  FROZEN: { label: "Paused", cls: "text-fg-2" },
  INACTIVE: { label: "Archived", cls: "text-fg-2" },
  EXITED: { label: "Left", cls: "text-fg-2" },
};

function computeDaysLeft(endDate?: string): number | null {
  if (!endDate) return null;
  const end = new Date(`${endDate}T23:59:59`);
  if (Number.isNaN(end.getTime())) return null;
  return Math.ceil((end.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

function formatShortDateLabel(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function KvRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex justify-between items-center gap-3 min-h-[48px] py-2 border-b border-line">
      <span className="text-secondary text-fg-2 shrink-0">{label}</span>
      <span className="text-secondary font-medium text-fg text-right min-w-0 break-words">
        {value}
      </span>
    </div>
  );
}

export default function StudentDetailPage() {
  const params = useParams<{ id: string }>();
  const studentId = decodeURIComponent(params?.id || "");
  const {
    students,
    plans,
    shifts,
    shiftsEnabled,
    modules,
    seats,
    currentTenantId,
    tenantMeta,
    sessionUser,
    currentRole,
    hasUserPermission,
    checkInStudent,
    checkOutStudent,
    renewMembership,
    recordPayment,
    reassignSeat,
    refundDeposit,
    setActiveReceipt,
    retryHydration,
    showToast,
  } = useStudySpace();

  const [detail, setDetail] = useState<StudentDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [showActionsSheet, setShowActionsSheet] = useState(false);

  const [isOffline, setIsOffline] = useState(false);
  const { sentinelRef: heroSentinelRef, isPast: isHeroScrolled } =
    useElementScrolledPast();
  const [pendingNotesQueue, setPendingNotesQueue] = useState<string | null>(null);
  const [availableLockers, setAvailableLockers] = useState<Locker[]>([]);

  // Action modal states
  const [showCollectModal, setShowCollectModal] = useState(false);
  const [showStartPlanModal, setShowStartPlanModal] = useState(false);
  const [showRenewModal, setShowRenewModal] = useState(false);
  const [showChangePlanModal, setShowChangePlanModal] = useState(false);
  const [showPauseDrawer, setShowPauseDrawer] = useState(false);
  const [showCancelPlanModal, setShowCancelPlanModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editGuideMissing, setEditGuideMissing] = useState(false);
  const [activeGuideKey, setActiveGuideKey] = useState<string | null>(null);
  const [showLockerModal, setShowLockerModal] = useState(false);
  const [showWaiveConfirm, setShowWaiveConfirm] = useState(false);
  const [waiveReason, setWaiveReason] = useState("Approved dues waiver");
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false);
  const [showBlockDrawer, setShowBlockDrawer] = useState(false);
  const [blockReason, setBlockReason] = useState("");
  const [showPrivacyDrawer, setShowPrivacyDrawer] = useState(false);
  const [erasureReason, setErasureReason] = useState("Member DPDP erasure request");
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [showOwnerPinModal, setShowOwnerPinModal] = useState(false);
  const [showIdCardModal, setShowIdCardModal] = useState(false);

  const canAdmit = hasUserPermission("ADMISSION_CREATE");
  const canCollect = hasUserPermission("PAYMENT_COLLECT");
  const canPunch = modules?.attendance !== false && hasUserPermission("ATTENDANCE_PUNCH");
  const canTransfer = hasUserPermission("SEAT_ALLOCATE");
  const canWaive = hasUserPermission("DUES_WAIVE");
  const canRefund = hasUserPermission("REFUND_ISSUE");
  const canOverridePrice = hasUserPermission("PRICE_OVERRIDE");
  const canLocker = modules?.lockers !== false && hasUserPermission("LOCKER_MANAGE");
  const canUnmask = hasUserPermission("STUDENT_PII_UNMASK");
  const canAudit = hasUserPermission("AUDIT_VIEW");
  const isOwner =
    sessionUser?.canonicalRole === "LIBRARY_OWNER" ||
    sessionUser?.canonicalRole === "PLATFORM_ADMIN" ||
    currentRole === "OWNER";
  const isFrontDesk =
    sessionUser?.canonicalRole === "FRONT_DESK_OPERATOR" ||
    currentRole === "RECEPTIONIST";

  const cacheKey = `studyspace_student_cache_${studentId}`;
  const queueKey = `studyspace_student_notes_queue_${studentId}`;

  const fetchDetail = useCallback(
    async (unmask = false) => {
      if (!studentId) return;
      setFetchError(null);
      try {
        const res = await fetch(
          `/api/students/${encodeURIComponent(studentId)}${unmask ? "?unmask=1" : ""}`,
          { credentials: "include" }
        );
        if (res.status === 404) {
          setNotFound(true);
          setDetail(null);
          return;
        }
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.student) {
          throw new Error(data?.error || "Failed to load member details.");
        }
        const payload: StudentDetailPayload = {
          ...data,
          syncedAt: new Date().toISOString(),
        };
        setNotFound(false);
        setDetail(payload);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(payload));
        } catch {
          // Ignore storage quota errors
        }
      } catch (err) {
        const cached = (() => {
          try {
            const raw = localStorage.getItem(cacheKey);
            return raw ? (JSON.parse(raw) as StudentDetailPayload) : null;
          } catch {
            return null;
          }
        })();
        if (cached) {
          setDetail(cached);
        } else {
          setFetchError(
            err instanceof Error ? err.message : "Failed to load member."
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [studentId, cacheKey]
  );

  useEffect(() => {
    setLoading(true);
    void fetchDetail(false);
    if (canLocker) {
      void fetch("/api/lockers", { credentials: "include" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (Array.isArray(d?.lockers)) {
            setAvailableLockers(
              d.lockers.filter((l: Locker) => l.status === "AVAILABLE")
            );
          }
        })
        .catch(() => {});
    }
  }, [fetchDetail, canLocker]);

  // Offline / online detection + safe notes queue flush
  useEffect(() => {
    const updateOnline = () => setIsOffline(!navigator.onLine);
    updateOnline();
    try {
      const queued = localStorage.getItem(queueKey);
      if (queued !== null) setPendingNotesQueue(queued);
    } catch {
      // ignore
    }

    const onOnline = async () => {
      setIsOffline(false);
      try {
        const queued = localStorage.getItem(queueKey);
        if (queued !== null) {
          const res = await fetch(
            `/api/students/${encodeURIComponent(studentId)}`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ notes: queued }),
            }
          );
          if (res.ok) {
            localStorage.removeItem(queueKey);
            setPendingNotesQueue(null);
            showToast("Synced offline note changes.", "success");
            void fetchDetail(Boolean(detail?.isUnmasked));
          }
        }
      } catch {
        // retry on next online event
      }
    };

    window.addEventListener("offline", updateOnline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", updateOnline);
      window.removeEventListener("online", onOnline);
    };
  }, [queueKey, studentId, fetchDetail, showToast, detail?.isUnmasked]);

  // Register mobile topbar actions (hide search; ⋯ opens the action sheet)
  useRegisterMobileActions(
    {
      hideMobileSearch: true,
      menuItems: [
        {
          id: "open-student-actions",
          label: "Member Actions",
          onClick: () => setShowActionsSheet(true),
        },
      ],
    },
    []
  );

  const student = detail?.student ?? null;
  const activeMembership = student?.activeMembership;
  const duePaise =
    activeMembership?.balanceDuePaise ??
    rupeesToPaise(activeMembership?.balanceDue || 0);
  const daysLeft = computeDaysLeft(activeMembership?.endDate);
  const isCheckedIn = (detail?.activeSessions?.length ?? 0) > 0;
  const isPaused =
    activeMembership?.status === "PAUSED" || student?.status === "FROZEN";
  const isArchived =
    student?.status === "INACTIVE" || student?.status === "EXITED";
  const needsFirstPlan =
    Boolean(student) &&
    !activeMembership &&
    !isArchived &&
    student?.status !== "PENDING";
  const needsRenewal =
    Boolean(activeMembership) &&
    !isPaused &&
    !isArchived &&
    (daysLeft !== null
      ? daysLeft <= 7
      : student?.status === "EXPIRING" ||
        student?.status === "EXPIRED" ||
        student?.status === "OVERDUE");

  const actionParamHandledRef = useRef(false);
  useEffect(() => {
    if (actionParamHandledRef.current || !student || typeof window === "undefined") {
      return;
    }
    const search = new URLSearchParams(window.location.search);
    const action = search.get("action");
    const guide = search.get("guide");
    if (!action && !guide) return;
    actionParamHandledRef.current = true;
    if (!isArchived) {
      if (action === "collect" && duePaise > 0 && canCollect) {
        setShowCollectModal(true);
      } else if (action === "renew" && canAdmit) {
        setShowRenewModal(true);
      } else if (action === "edit" && canAdmit) {
        setEditGuideMissing(guide === "missing" || guide === "complete-details");
        setShowEditModal(true);
      } else if (action === "transfer" && canTransfer && activeMembership) {
        setShowTransferModal(true);
      } else if (guide === "complete-details") {
        setActiveTab("overview");
        setActiveGuideKey("complete-details");
      }
    }
    window.history.replaceState({}, "", window.location.pathname);
  }, [
    student,
    isArchived,
    duePaise,
    canCollect,
    canAdmit,
    canTransfer,
    activeMembership,
  ]);

  const syncAllViews = useCallback(async () => {
    await Promise.all([
      fetchDetail(Boolean(detail?.isUnmasked)),
      retryHydration(),
    ]);
  }, [fetchDetail, retryHydration, detail?.isUnmasked]);

  const handlePauseOrResume = useCallback(async () => {
    if (!student) return;
    const endpoint = isPaused
      ? "/api/memberships/resume"
      : "/api/memberships/pause";
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: student.id,
        reason: isPaused
          ? "Resumed from student detail"
          : "Paused from student detail",
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showToast(data?.error || "Failed to update membership status.", "error");
      return;
    }
    await syncAllViews();
    const undoEndpoint = isPaused
      ? "/api/memberships/pause"
      : "/api/memberships/resume";
    showToast(
      isPaused ? "Membership resumed." : "Membership paused.",
      "success",
      {
        label: "Undo",
        onClick: () => {
          void fetch(undoEndpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ studentId: student.id, reason: "Undo action" }),
          }).then(() => syncAllViews());
        },
      }
    );
  }, [student, isPaused, showToast, syncAllViews]);

  // Primary button follows situation: Paused -> Resume, Dues > 0 -> Collect, Expiring/Overdue -> Renew, else none.
  const primaryCta = useMemo(() => {
    if (!student || isArchived) return null;
    if (isPaused && canAdmit) {
      return {
        label: "Resume membership",
        dotTone: "amber" as const,
        onClick: () => void handlePauseOrResume(),
      };
    }
    if (duePaise > 0 && canCollect) {
      return {
        label: `Collect ${formatPaise(duePaise)}`,
        dotTone: "red" as const,
        onClick: () => setShowCollectModal(true),
      };
    }
    if (needsFirstPlan && canAdmit) {
      return {
        label: "Start a plan",
        dotTone: "amber" as const,
        onClick: () => setShowStartPlanModal(true),
      };
    }
    if (needsRenewal && canAdmit) {
      const isPassExpired =
        daysLeft !== null
          ? daysLeft < 0
          : student.status === "EXPIRED" || student.status === "OVERDUE";
      return {
        label: "Renew plan",
        dotTone: (isPassExpired ? "red" : "amber") as "red" | "amber",
        onClick: () => setShowRenewModal(true),
      };
    }
    return null;
  }, [
    student,
    isArchived,
    isPaused,
    duePaise,
    needsFirstPlan,
    needsRenewal,
    canAdmit,
    canCollect,
    handlePauseOrResume,
  ]);

  const handleWaiveDues = async () => {
    if (!student) return;
    const res = await fetch(
      `/api/students/${encodeURIComponent(student.id)}/waive-dues`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: waiveReason }),
      }
    );
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showToast(data?.error || "Failed to waive dues.", "error");
      return;
    }
    setShowWaiveConfirm(false);
    await syncAllViews();
    showToast("Pending dues waived.", "success");
  };

  const handleArchiveToggle = async (restore = false) => {
    if (!student) return;
    const res = await fetch(`/api/students/${encodeURIComponent(student.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        restore
          ? { restore: true }
          : { markLeft: true, leftReason: "Marked as left" }
      ),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showToast(data?.error || "Failed to update member.", "error");
      return;
    }
    setShowArchiveConfirm(false);
    await syncAllViews();
    showToast(
      restore ? "Member restored." : "Member marked as left.",
      "success",
      !restore
        ? {
            label: "Undo",
            onClick: () => {
              void handleArchiveToggle(true);
            },
          }
        : undefined
    );
  };

  const handleConsentAction = async (
    purpose: ConsentRecord["purpose"],
    action: "GRANT" | "WITHDRAW"
  ) => {
    if (!student) return;
    const res = await fetch(
      `/api/students/${encodeURIComponent(student.id)}/consent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose, action }),
      }
    );
    if (!res.ok) {
      showToast("Failed to update consent record.", "error");
      return;
    }
    await fetchDetail(Boolean(detail?.isUnmasked));
    showToast(
      action === "WITHDRAW"
        ? "Consent withdrawal recorded."
        : "Consent recorded.",
      "success"
    );
  };

  const handleReleaseLocker = async () => {
    if (!detail?.locker) return;
    const res = await fetch("/api/lockers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lockerId: detail.locker.id,
        action: "RELEASE",
        keyStatus: "AT_DESK",
      }),
    });
    if (!res.ok) {
      showToast("Failed to release locker.", "error");
      return;
    }
    await syncAllViews();
    showToast(`Released locker ${detail.locker.lockerCode}.`, "success");
  };

  const handleRefundWithPin = async (overrideToken: string) => {
    if (!student) return;
    const res = await refundDeposit(student.id, {
      reason: "Refund issued from student profile",
      method: "CASH",
      vacateSeat: true,
      ownerOverrideToken: overrideToken,
    });
    if (!res.success) {
      showToast(res.message || "Refund failed.", "error");
      return;
    }
    setShowOwnerPinModal(false);
    await syncAllViews();
    showToast(res.message || "Refund issued.", "success");
  };

  const isBlockedStudent =
    student?.status === "BLOCKED" ||
    String(student?.activeMembership?.status || "") === "BLOCKED";

  const handleToggleBlockMember = async () => {
    if (!student) return;
    if (!isBlockedStudent && !blockReason.trim()) {
      showToast("Enter a reason before blocking a member.", "error");
      return;
    }
    setPrivacyBusy(true);
    try {
      const res = await fetch(
        `/api/students/${encodeURIComponent(student.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            isBlockedStudent
              ? { restore: true }
              : { blockMember: true, blockReason: blockReason.trim() }
          ),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showToast(data?.error || "Failed to update block status.", "error");
        return;
      }
      setShowBlockDrawer(false);
      setBlockReason("");
      await syncAllViews();
      showToast(
        isBlockedStudent ? "Member access restored." : "Member blocked from check-in.",
        "success"
      );
    } finally {
      setPrivacyBusy(false);
    }
  };

  const handleExportDpdpJson = async () => {
    if (!student) return;
    setPrivacyBusy(true);
    try {
      const res = await fetch(
        `/api/students/privacy?studentId=${encodeURIComponent(student.id)}`
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        showToast(data?.error || "DPDP export failed.", "error");
        return;
      }
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `dpdp-export-${student.studentCode || student.id}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast("Exported student DPDP JSON archive.", "success");
    } finally {
      setPrivacyBusy(false);
    }
  };

  const handleEraseDpdpPii = async () => {
    if (!student) return;
    setPrivacyBusy(true);
    try {
      const res = await fetch("/api/students/privacy", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: student.id,
          reason: erasureReason.trim() || "Member request",
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        showToast(data?.error || "DPDP erasure failed.", "error");
        return;
      }
      setShowPrivacyDrawer(false);
      await syncAllViews();
      showToast("Personal data erased (financial receipts retained).", "success");
    } finally {
      setPrivacyBusy(false);
    }
  };

  // Attendance analytics + 28-day heatmap
  const attendanceStats = useMemo(() => {
    const records = detail?.attendances ?? [];
    const checkIns = records.filter((r) => r.type === "CHECK_IN");
    const dateCounts = new Map<string, number>();
    for (const r of checkIns) {
      if (r.date) dateCounts.set(r.date, (dateCounts.get(r.date) || 0) + 1);
    }
    const heatmap: number[] = [];
    for (let i = 27; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
      const count = dateCounts.get(d) || 0;
      heatmap.push(count === 0 ? 0 : count === 1 ? 2 : 3);
    }
    const overstays = records.filter(
      (r) =>
        r.overstayStatus === "OVERSTAY" ||
        r.overstayStatus === "CRITICAL_OVERSTAY"
    );
    return {
      lastCheckIn: checkIns[0] || null,
      totalCheckIns: checkIns.length,
      visitDays: dateCounts.size,
      overstayCount: overstays.length,
      heatmap,
    };
  }, [detail?.attendances]);

  const completenessGuide = useActionGuide<HTMLDivElement>({
    active:
      activeTab === "overview" &&
      activeGuideKey === "complete-details" &&
      Boolean(student) &&
      !isArchived &&
      getMissingStudentDetails(student!).length > 0,
    autoFocus: true,
    delayMs: 150,
  });

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="h-44 rounded-container bg-surface border border-line p-5 animate-pulse" />
        <div className="h-10 rounded-control bg-surface border border-line animate-pulse" />
        <div className="h-64 rounded-container bg-surface border border-line animate-pulse" />
      </div>
    );
  }

  if (notFound || !student || !detail) {
    return (
      <div className="max-w-lg mx-auto my-12 bg-surface rounded-container border border-line p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-container bg-sunken text-fg-3 flex items-center justify-center mx-auto">
          <UserX className="w-6 h-6" />
        </div>
        <h1 className="text-sheet-title font-semibold text-fg">Member not found</h1>
        <p className="text-caption text-fg-3">
          {fetchError ||
            "This member record does not exist or belongs to a different library."}
        </p>
        <Link
          href="/students"
          className={buttonClasses({ variant: "primary", size: "lg" })}
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Members
        </Link>
      </div>
    );
  }

  const statusMeta = STATUS_STYLE[student.status] || STATUS_STYLE.ACTIVE;
  const currentPlan = plans.find((p) => p.id === activeMembership?.planId);
  const nextRenewalPaise = currentPlan
    ? currentPlan.basePricePaise ?? rupeesToPaise(currentPlan.basePrice || 0)
    : activeMembership?.feePaise ?? 0;

  // Membership progress %
  const membershipProgress = (() => {
    if (!activeMembership?.startDate || !activeMembership?.endDate) return 0;
    const start = new Date(`${activeMembership.startDate}T00:00:00`).getTime();
    const end = new Date(`${activeMembership.endDate}T23:59:59`).getTime();
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 100;
    const pct = Math.round(((Date.now() - start) / (end - start)) * 100);
    return Math.max(0, Math.min(100, pct));
  })();

  const whatsappUrl = detail.isUnmasked
    ? buildDuesReminderWhatsAppLink({
        phone: student.phone,
        studentName: student.fullName,
        libraryName: tenantMeta?.name || "Study Library",
        seatCode: activeMembership?.seatCode || "Unassigned",
        balanceDuePaise: duePaise,
        expiryDate: activeMembership?.endDate || "",
      })
    : null;

  const matchedShift = activeMembership?.shiftId
    ? shifts.find((sh) => sh.id === activeMembership.shiftId)
    : undefined;
  const digitalIdCard = resolveStudentDigitalIdCard({
    student,
    libraryName: tenantMeta?.name || "Study Library",
    libraryLogoUrl: tenantMeta?.logoUrl,
    lockerCode: detail.locker?.lockerCode,
  });

  const canViewAppAccess = modules?.studentApp !== false && hasUserPermission("STUDENT_APP_VIEW");
  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: "overview", label: "Overview" },
    { id: "membership", label: "Membership" },
    { id: "payments", label: "Payments", count: detail.payments.length },
    ...(modules?.attendance !== false
      ? [{ id: "attendance" as const, label: "Attendance", count: detail.attendances.length }]
      : []),
    ...(modules?.lockers !== false || modules?.waitlist !== false
      ? [
          {
            id: "locker" as const,
            label:
              modules?.lockers !== false && modules?.waitlist !== false
                ? "Locker & Waitlist"
                : modules?.lockers !== false
                ? "Locker"
                : "Waitlist",
          },
        ]
      : []),
    ...(canViewAppAccess
      ? [{ id: "app_access" as const, label: "App Access" }]
      : []),
    { id: "activity", label: "Activity" },
  ];

  const termHeadline =
    daysLeft === null
      ? "No active plan"
      : isPaused
      ? "On hold"
      : daysLeft < 0
      ? `Ended ${formatShortDateLabel(activeMembership?.endDate)}`
      : `Ends ${formatShortDateLabel(activeMembership?.endDate)}`;

  const termSub =
    daysLeft === null || isPaused
      ? ""
      : daysLeft < -365
      ? ""
      : daysLeft < 0
      ? `${Math.abs(daysLeft)}d over`
      : daysLeft === 0
      ? "ends today"
      : `${daysLeft}d left`;

  const latestConsent = detail.consents[0] ?? null;
  const missingDetails = getMissingStudentDetails(student);
  const showCompletenessBanner =
    student.status !== "INACTIVE" &&
    student.status !== "EXITED" &&
    missingDetails.length > 0;

  return (
    <div className="max-w-5xl mx-auto space-y-0 lg:space-y-4">
      {/* Offline / Archived Banners */}
      {isOffline && (
        <div
          role="status"
          className="px-3.5 py-2.5 rounded-control bg-warn-tint border border-line flex items-center justify-between gap-2 text-caption text-warn"
        >
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              Offline — showing last synced data (
              {new Date(detail.syncedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
              ). Financial &amp; seat changes require connection.
            </span>
          </div>
          {pendingNotesQueue !== null && (
            <span className="font-semibold whitespace-nowrap">
              1 note queued
            </span>
          )}
        </div>
      )}

      {isArchived && (
        <div className="px-4 py-3 rounded-control bg-sunken border border-line flex items-center justify-between gap-3 text-caption text-fg-2">
          <span className="font-semibold">
            {student.status === "EXITED"
              ? "This member is marked as left."
              : `This member record is archived (${student.status}).`}
          </span>
          {canAdmit && !isOffline && (
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={() => void handleArchiveToggle(true)}
            >
              Restore
            </Button>
          )}
        </div>
      )}

      {/* Independent Detail Page Header (Back button left, Student title -> Name on scroll, More menu right) */}
      <SubpageHeader
        bleed="default"
        backHref="/students"
        backAriaLabel="Back to Members"
        title="Member"
        compactTitle={student.fullName}
        compactBadge={
          <span
            className={`px-2 py-0.5 rounded-full text-overline font-semibold bg-sunken ${statusMeta.cls}`}
          >
            {statusMeta.label}
          </span>
        }
        isScrolledPastHero={isHeroScrolled}
        rightActions={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="More actions"
            onClick={() => setShowActionsSheet(true)}
            className="-mr-2"
          >
            <MoreVertical className="w-5 h-5" strokeWidth={1.75} />
          </Button>
        }
      />

      {/* Two-Column Desktop / Single-Scroll Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-0 lg:gap-6 items-start">
        {/* Left Summary Header */}
        <section
          aria-label="Member summary"
          className="-mx-3.5 sm:mx-0 bg-surface lg:border lg:rounded-card border-line px-3.5 pt-2.5 pb-3.5 sm:p-5 space-y-3"
        >
          {/* Who Row */}
          <div className="flex items-start gap-3.5">
            <div className="flex items-center gap-3.5 min-w-0">
              {student.avatarUrl ? (
                <img
                  src={student.avatarUrl}
                  alt={student.fullName}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-full object-cover border border-line shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-accent-soft text-accent font-semibold text-lg flex items-center justify-center shrink-0">
                  {student.fullName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <h1 className="font-display text-sheet-title font-bold text-ink leading-snug tracking-tight break-words line-clamp-2">
                  {student.fullName}
                </h1>
                <p className="text-caption font-mono text-fg-3 tabular-nums">
                  {student.studentCode}
                </p>
                {student.acquisitionSource && (
                  <p className="text-overline text-accent font-medium mt-0.5">
                    {student.leadId ? (
                      <Link
                        href={`/leads/${encodeURIComponent(student.leadId)}`}
                        className="hover:underline"
                      >
                        Joined from {student.acquisitionSource}
                      </Link>
                    ) : (
                      <span>Joined from {student.acquisitionSource}</span>
                    )}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-secondary text-fg-2 mt-0.5">
                  <span
                    className={`inline-flex items-center font-semibold ${statusMeta.cls}`}
                  >
                    {statusMeta.label}
                  </span>
                  {activeMembership ? (
                    <>
                      <span className="w-px h-3 bg-line-strong" aria-hidden="true" />
                      <span className="font-mono text-fg font-medium">
                        {activeMembership.seatCode}
                      </span>
                      {shiftsEnabled && activeMembership.shiftName && (
                        <>
                          <span className="w-px h-3 bg-line-strong" aria-hidden="true" />
                          <span>{activeMembership.shiftName}</span>
                        </>
                      )}
                      <span className="w-px h-3 bg-line-strong" aria-hidden="true" />
                      <span>{activeMembership.planName}</span>
                    </>
                  ) : (
                    <>
                      <span className="w-px h-3 bg-line-strong" aria-hidden="true" />
                      <span>No plan yet</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 2-Column Facts Grid */}
          <div className="grid grid-cols-2 border-y border-line">
            <div className="py-2.5 pr-3">
              <p className="text-caption text-fg-3">
                {isPaused ? "Status" : "Membership"}
              </p>
              <p
                className={`text-base font-semibold tabular-nums leading-tight mt-0.5 ${
                  daysLeft !== null && daysLeft < 0
                    ? "text-bad"
                    : "text-fg"
                }`}
              >
                {termHeadline}
                {termSub && (
                  <span className="text-caption font-medium text-fg-3 ml-1.5">
                    {termSub}
                  </span>
                )}
              </p>
            </div>
            <div className="py-2.5 pl-4 border-l border-line">
              <p className="text-caption text-fg-3">Dues</p>
              <p
                className={`text-base font-semibold tabular-nums leading-tight mt-0.5 ${
                  duePaise > 0 ? "text-bad" : "text-fg"
                }`}
              >
                {duePaise > 0 ? formatPaise(duePaise) : "None"}
              </p>
            </div>
          </div>

          {/* Full-Width State-Driven Primary CTA */}
          {primaryCta && (
            <Button
              size="lg"
              disabled={isOffline}
              onClick={primaryCta.onClick}
              className="w-full"
            >
              <GuidingDot tone={primaryCta.dotTone} size="sm" placement="top-right" ringSurface="surface" pulse />
              <span>{primaryCta.label}</span>
            </Button>
          )}

          {/* Quick Contact Row */}
          <div className="grid grid-cols-2 gap-2">
            {detail.isUnmasked ? (
              <a
                href={`tel:${student.phone}`}
                className={buttonClasses({ variant: "secondary", className: "w-full" })}
              >
                <Phone className="w-4 h-4 text-fg-3" />
                <span>Call</span>
              </a>
            ) : (
              <Button
                variant="secondary"
                onClick={() => {
                  if (canUnmask) {
                    void fetchDetail(true);
                    showToast("Revealed contact details (logged).", "info");
                  } else {
                    showToast("Personal details are visible to the owner.", "info");
                  }
                }}
                className="w-full"
              >
                <Phone className="w-4 h-4 text-fg-3" />
                <span>Call</span>
              </Button>
            )}

            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className={buttonClasses({ variant: "secondary", className: "w-full" })}
              >
                <MessageCircle className="w-4 h-4 text-fg-3" />
                <span>WhatsApp</span>
              </a>
            ) : (
              <Button
                variant="secondary"
                onClick={() => {
                  if (canUnmask) {
                    void fetchDetail(true);
                    showToast("Revealed contact details (logged).", "info");
                  } else {
                    showToast("Personal details are visible to the owner.", "info");
                  }
                }}
                className="w-full"
              >
                <MessageCircle className="w-4 h-4 text-fg-3" />
                <span>WhatsApp</span>
              </Button>
            )}
          </div>

          <Button
            type="button"
            variant="secondary"
            size="md"
            icon={IdCard}
            onClick={() => setShowIdCardModal(true)}
            className="w-full"
          >
            Digital ID Card
          </Button>
        </section>
        <div ref={heroSentinelRef} aria-hidden="true" className="lg:hidden h-px -mt-px pointer-events-none" />

        {/* Right Column: Sticky Underline Tabs + Plain Hairline Rows */}
        <div className="-mx-3.5 sm:mx-0 bg-surface border-b lg:border lg:rounded-container border-line min-w-0">
          <div className="sticky top-12 sm:top-14 z-10 bg-surface/95 backdrop-blur-md border-b border-line px-2 sm:px-4">
            <SegmentedControl
              variant="underline"
              ariaLabel="Member sections"
              value={activeTab}
              onChange={(v) => setActiveTab(v)}
              className="gap-3 sm:gap-4!"
              options={tabs.map((t) => ({
                value: t.id,
                label: t.label,
                count: t.count,
              }))}
            />
          </div>

          <div className="px-4 pb-6 pt-1">
            {activeTab === "overview" && (
              <div>
                {showCompletenessBanner && canAdmit && !isOffline && (
                  <div
                    ref={completenessGuide.ref}
                    className={`mt-4 px-3.5 py-3 rounded-control bg-warn-bg/50 border border-warn/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                      completenessGuide.highlighted ? "ring-2 ring-warn/60" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-caption font-semibold text-fg">
                        Profile incomplete
                      </p>
                      <p className="text-caption text-fg-2 mt-0.5">
                        Add {missingDetails.map((d) => d.label.toLowerCase()).join(", ")} to finish setup.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        completenessGuide.dismissGuide();
                        setEditGuideMissing(true);
                        setShowEditModal(true);
                      }}
                      className="shrink-0 !bg-surface"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-accent" />
                      <span>Complete details</span>
                    </Button>
                  </div>
                )}

                <h2 className="mt-4 mb-1 text-overline font-semibold uppercase tracking-wider text-fg-3">
                  Contact
                </h2>
                <KvRow
                  label="Phone"
                  value={
                    <span className="tabular-nums">{student.phone}</span>
                  }
                />
                <KvRow
                  label="Emergency contact"
                  value={
                    <span className="tabular-nums">
                      {student.emergencyContact || "—"}
                    </span>
                  }
                />
                <KvRow label="Address" value={student.address || "—"} />
                <KvRow label="ID proof" value={student.kycDocType || "—"} />
                {Array.isArray(student.documents) && student.documents.length > 0 && (
                  <KvRow
                    label="Attached documents"
                    value={
                      <div className="flex flex-wrap gap-2 justify-end">
                        {student.documents.map((doc) => (
                          <a
                            key={doc.id}
                            href={doc.dataUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-accent font-medium hover:underline"
                          >
                            <span>{doc.fileName}</span>
                          </a>
                        ))}
                      </div>
                    }
                  />
                )}

                {!detail.isUnmasked && (
                  <div className="pt-2 text-right">
                    {canUnmask ? (
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        onClick={() => void fetchDetail(true)}
                      >
                        Reveal personal details
                      </Button>
                    ) : (
                      <p className="text-caption text-ink-3 py-1 text-left">
                        Personal details are visible to the owner only.
                      </p>
                    )}
                  </div>
                )}

                <h2 className="mt-5 mb-1 text-overline font-bold uppercase tracking-[0.07em] text-ink-3">
                  Library
                </h2>
                <KvRow
                  label="Joined"
                  value={
                    <span className="tabular-nums">
                      {formatShortDateLabel(student.joinDate)}
                    </span>
                  }
                />
                <KvRow label="Email" value={student.email || "—"} />
                <KvRow
                  label="Date of birth / Gender"
                  value={[student.dateOfBirth ? formatShortDateLabel(student.dateOfBirth) : null, student.gender].filter(Boolean).join(" / ") || "—"}
                />
                <KvRow
                  label="Privacy & DPDP"
                  value={
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      disabled={isOffline}
                      onClick={() => setShowPrivacyDrawer(true)}
                    >
                      Manage / Export / Erase
                    </Button>
                  }
                />
                <KvRow
                  label="Reminders consent"
                  value={
                    latestConsent ? (
                      <span className="inline-flex items-center gap-2">
                        <span
                          className={`inline-flex items-center h-7 px-3 rounded-full text-chip font-semibold ${
                            latestConsent.withdrawnAt
                              ? "bg-sunken text-ink-2"
                              : "bg-ok-bg text-ok"
                          }`}
                        >
                          {latestConsent.withdrawnAt
                            ? `Withdrawn — ${formatShortDateLabel(
                                latestConsent.withdrawnAt.slice(0, 10)
                              )}`
                            : `Given — ${formatShortDateLabel(
                                latestConsent.givenAt.slice(0, 10)
                              )}`}
                        </span>
                        {!latestConsent.withdrawnAt && canAdmit && !isOffline && (
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            onClick={() =>
                              void handleConsentAction(
                                latestConsent.purpose,
                                "WITHDRAW"
                              )
                            }
                            className="!text-bad"
                          >
                            Withdraw
                          </Button>
                        )}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <span className="text-ink-3">Not logged</span>
                        {canAdmit && !isOffline && (
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            onClick={() =>
                              void handleConsentAction(
                                "WHATSAPP_SERVICE",
                                "GRANT"
                              )
                            }
                          >
                            Record
                          </Button>
                        )}
                      </span>
                    )
                  }
                />
                <KvRow
                  label="Locker"
                  value={
                    detail.locker ? (
                      <span>
                        <span className="font-mono">{detail.locker.lockerCode}</span> — {detail.locker.keyStatus}
                      </span>
                    ) : (
                      "None"
                    )
                  }
                />

                <h2 className="mt-5 mb-1 text-overline font-semibold uppercase tracking-wider text-fg-3">
                  Notes
                </h2>
                <div className="py-3 border-b border-line text-secondary text-fg">
                  {pendingNotesQueue ?? (student.notes || "No notes recorded.")}
                </div>
              </div>
            )}

            {activeTab === "app_access" && canViewAppAccess && (
              <StudentAppAccessCard
                studentId={student.id}
                studentName={student.fullName}
                studentStatus={student.status}
                canInvite={hasUserPermission("STUDENT_APP_INVITE")}
                canBlock={hasUserPermission("STUDENT_APP_BLOCK")}
                canResetSessions={hasUserPermission("STUDENT_APP_RESET")}
                showToast={showToast}
              />
            )}

            {activeTab === "membership" && (
              <div>
                <h2 className="mt-4 mb-1 text-overline font-semibold uppercase tracking-wider text-fg-3">
                  Current plan
                </h2>
                {activeMembership ? (
                  <>
                    <KvRow
                      label="Plan"
                      value={
                        shiftsEnabled && activeMembership.shiftName
                          ? `${activeMembership.planName} — ${activeMembership.shiftName}`
                          : activeMembership.planName
                      }
                    />
                    <KvRow
                      label="Seat"
                      value={<span className="font-mono">{activeMembership.seatCode}</span>}
                    />
                    <KvRow
                      label="Started"
                      value={formatShortDateLabel(activeMembership.startDate)}
                    />
                    <KvRow
                      label="Ends"
                      value={
                        isPaused
                          ? "Paused"
                          : formatShortDateLabel(activeMembership.endDate)
                      }
                    />
                    <KvRow
                      label="Next renewal"
                      value={
                        <span className="tabular-nums">
                          {formatPaise(nextRenewalPaise)}
                        </span>
                      }
                    />
                    <div className="h-2 rounded-full bg-sunken overflow-hidden mt-3 mb-1.5">
                      <div
                        className="h-full bg-brand rounded-full transition-all"
                        style={{ width: `${membershipProgress}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-caption text-fg-3 tabular-nums">
                      <span>{membershipProgress}% used</span>
                      <span>
                        {isPaused ? "on hold" : termSub || termHeadline}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="py-4 text-secondary text-fg-3">
                    No active membership.
                  </p>
                )}

                <h2 className="mt-5 mb-1 text-overline font-semibold uppercase tracking-wider text-fg-3">
                  Pause records
                </h2>
                {(detail.pauseRecords?.length ?? 0) === 0 ? (
                  <p className="py-3 text-secondary text-fg-3 border-b border-line">
                    No pause records logged.
                  </p>
                ) : (
                  detail.pauseRecords!.map((pr) => (
                    <div
                      key={pr.id}
                      className="flex justify-between items-center gap-3 min-h-[56px] py-2 border-b border-line"
                    >
                      <div>
                        <p className="font-semibold text-sm text-fg">
                          Paused {formatShortDateLabel(pr.pauseStartDate)}
                        </p>
                        <p className="text-caption text-fg-3">
                          {pr.reason} | {pr.remainingDaysAtPause}d banked
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-caption font-semibold ${
                          pr.status === "ACTIVE"
                            ? "bg-neutral-tint text-neutral"
                            : "bg-ok-tint text-ok"
                        }`}
                      >
                        {pr.status === "ACTIVE" ? "Open" : "Resumed"}
                      </span>
                    </div>
                  ))
                )}

                <h2 className="mt-5 mb-1 text-overline font-semibold uppercase tracking-wider text-fg-3">
                  {shiftsEnabled ? "Seat & shift history" : "Seat history"}
                </h2>
                {(detail.seatAssignments?.length ?? 0) === 0 &&
                (student.pastMemberships?.length ?? 0) === 0 ? (
                  <p className="py-3 text-secondary text-fg-3 border-b border-line">
                    No past seat or membership cycles recorded.
                  </p>
                ) : (
                  <>
                    {(detail.seatAssignments ?? []).map((sa) => (
                      <div
                        key={sa.id}
                        className="flex justify-between items-center gap-3 min-h-[56px] py-2 border-b border-line"
                      >
                        <div>
                          <p className="font-semibold text-sm text-fg">
                            Seat <span className="font-mono">{sa.seatCode}</span>
                            {shiftsEnabled && sa.shiftCode ? ` — ${sa.shiftCode}` : ""}
                          </p>
                          <p className="text-caption text-fg-3 tabular-nums">
                            {formatShortDateLabel(sa.startDate)} –{" "}
                            {formatShortDateLabel(sa.endDate)}
                          </p>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-neutral-tint text-neutral text-caption font-semibold">
                          {sa.status}
                        </span>
                      </div>
                    ))}
                    {(student.pastMemberships ?? []).map((pm) => (
                      <div
                        key={pm.id}
                        className="flex justify-between items-center gap-3 min-h-[60px] py-2 border-b border-line"
                      >
                        <div>
                          <p className="font-semibold text-sm text-fg">
                            {shiftsEnabled && pm.shiftName
                              ? `${pm.planName} — ${pm.shiftName}`
                              : pm.planName}
                          </p>
                          <p className="text-caption text-fg-3">
                            {pm.period} | <span className="font-mono">{pm.seatCode}</span>
                          </p>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-neutral-tint text-neutral text-caption font-semibold">
                          Done
                        </span>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}

            {activeTab === "payments" && (
              <div>
                <h2 className="mt-4 mb-1 text-overline font-semibold uppercase tracking-wider text-fg-3">
                  Dues
                </h2>
                {duePaise > 0 ? (
                  <div className="flex justify-between items-center gap-3 min-h-[60px] py-2 border-b border-line">
                    <div>
                      <p className="font-semibold text-sm text-fg">
                        Pending membership balance
                      </p>
                      <p className="text-caption text-fg-3">
                        {termSub || "Balance outstanding"}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums text-bad">
                      {formatPaise(duePaise)}
                    </span>
                  </div>
                ) : (
                  <div className="flex justify-between items-center gap-3 min-h-[56px] py-2 border-b border-line">
                    <div>
                      <p className="font-semibold text-sm text-fg">
                        Nothing pending
                      </p>
                      <p className="text-caption text-fg-3">Fully paid</p>
                    </div>
                  </div>
                )}

                <h2 className="mt-5 mb-1 text-overline font-semibold uppercase tracking-wider text-fg-3">
                  Receipts
                </h2>
                {detail.payments.length === 0 ? (
                  <p className="py-4 text-secondary text-fg-3">
                    No payments recorded yet.
                  </p>
                ) : (
                  detail.payments.map((p) => {
                    const amtPaise =
                      p.amountPaise ?? rupeesToPaise(p.amount || 0);
                    return (
                      <Button
                        key={p.id}
                        type="button"
                        variant="ghost"
                        size="md"
                        onClick={() => setActiveReceipt(p)}
                        className="w-full !min-h-15 !px-1 !py-2 !rounded-none !border-0 !border-b !border-line !justify-between !font-normal hover:!bg-sunken"
                      >
                        <div className="text-left">
                          <p className="font-semibold font-mono text-row text-ink">
                            {p.receiptNo}
                          </p>
                          <p className="text-secondary text-ink-3 tabular-nums">
                            {p.method} | {formatShortDateLabel(p.date.slice(0, 10))}
                          </p>
                        </div>
                        <span
                          className={`font-semibold tabular-nums ${
                            amtPaise < 0 ? "text-bad" : "text-ink"
                          }`}
                        >
                          {formatPaise(amtPaise)}
                        </span>
                      </Button>
                    );
                  })
                )}
              </div>
            )}

            {activeTab === "attendance" && (
              <div>
                <div className="grid grid-cols-3 border-y border-line mt-3">
                  <div className="py-2.5">
                    <p className="text-base font-semibold tabular-nums text-fg">
                      {attendanceStats.totalCheckIns}
                    </p>
                    <p className="text-caption text-fg-3">Check-ins</p>
                  </div>
                  <div className="py-2.5 pl-3.5 border-l border-line">
                    <p className="text-base font-semibold tabular-nums text-fg">
                      {attendanceStats.visitDays}
                    </p>
                    <p className="text-caption text-fg-3">Days visited</p>
                  </div>
                  <div className="py-2.5 pl-3.5 border-l border-line">
                    <p className="text-base font-semibold text-fg truncate">
                      {attendanceStats.lastCheckIn
                        ? formatShortDateLabel(attendanceStats.lastCheckIn.date)
                        : "Never"}
                    </p>
                    <p className="text-caption text-fg-3">Last visit</p>
                  </div>
                </div>

                <h2 className="mt-5 mb-2 text-overline font-semibold uppercase tracking-wider text-fg-3">
                  Last 28 days
                </h2>
                <div className="grid grid-cols-7 gap-1.5 max-w-xs">
                  {attendanceStats.heatmap.map((level, idx) => (
                    <span
                      key={idx}
                      className={`aspect-square rounded-tag ${
                        level === 3
                          ? "bg-accent"
                          : level === 2
                          ? "bg-brand/60"
                          : level === 1
                          ? "bg-accent-soft"
                          : "bg-sunken"
                      }`}
                    />
                  ))}
                </div>

                <h2 className="mt-5 mb-1 text-overline font-semibold uppercase tracking-wider text-fg-3">
                  Recent visits
                </h2>
                {detail.attendances.length === 0 ? (
                  <p className="py-4 text-secondary text-fg-3">
                    No attendance visits recorded yet.
                  </p>
                ) : (
                  detail.attendances.slice(0, 20).map((a) => (
                    <div
                      key={a.id}
                      className="flex justify-between items-center gap-3 min-h-[56px] py-2 border-b border-line"
                    >
                      <div>
                        <p className="font-semibold text-sm text-fg">
                          {a.type === "CHECK_IN" ? "Checked In" : "Checked Out"}
                        </p>
                        <p className="text-caption text-fg-3 tabular-nums">
                          {formatShortDateLabel(a.date)} | {a.timestamp} |{" "}
                          <span className="font-mono">{a.seatCode}</span>
                        </p>
                      </div>
                      <span
                        className={`text-caption font-semibold ${
                          a.overstayStatus === "CRITICAL_OVERSTAY" ||
                          a.overstayStatus === "OVERSTAY"
                            ? "text-bad"
                            : "text-fg-3"
                        }`}
                      >
                        {a.overstayStatus === "CRITICAL_OVERSTAY" ||
                        a.overstayStatus === "OVERSTAY"
                          ? "Overstay"
                          : a.shiftName || "On time"}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === "locker" && (
              <div>
                <div className="flex items-center justify-between mt-4 mb-1">
                  <h2 className="text-overline font-semibold uppercase tracking-wider text-fg-3">
                    Assigned locker
                  </h2>
                  {canLocker && !isOffline && (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      onClick={() =>
                        detail.locker
                          ? void handleReleaseLocker()
                          : setShowLockerModal(true)
                      }
                    >
                      {detail.locker ? "Release locker" : "Assign locker"}
                    </Button>
                  )}
                </div>
                {detail.locker ? (
                  <>
                    <KvRow
                      label="Code"
                      value={<span className="font-mono">{detail.locker.lockerCode}</span>}
                    />
                    <KvRow
                      label="Floor"
                      value={`Floor ${detail.locker.floor}`}
                    />
                    <KvRow
                      label="Key status"
                      value={detail.locker.keyStatus}
                    />
                    <KvRow
                      label="Deposit"
                      value={formatPaise(detail.locker.depositPaise)}
                    />
                  </>
                ) : (
                  <p className="py-3 text-secondary text-fg-3 border-b border-line">
                    No locker assigned.
                  </p>
                )}

                <h2 className="mt-5 mb-1 text-overline font-semibold uppercase tracking-wider text-fg-3">
                  Waitlist
                </h2>
                {detail.waitlist.length === 0 ? (
                  <p className="py-3 text-secondary text-fg-3">
                    No waitlist entries.
                  </p>
                ) : (
                  detail.waitlist.map((w) => (
                    <div
                      key={w.id}
                      className="flex justify-between items-center gap-3 min-h-[56px] py-2 border-b border-line"
                    >
                      <div>
                        <p className="font-semibold text-sm text-fg">
                          {w.studentName}
                        </p>
                        <p className="text-caption text-fg-3 tabular-nums">
                          {w.preferredShiftId} | {w.createdAt.slice(0, 10)}
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-warn-tint text-warn text-caption font-semibold">
                        {w.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === "activity" && (
              <div>
                {!canAudit ? (
                  <div className="py-10 px-4 text-center space-y-1.5">
                    <Lock className="w-5 h-5 text-fg-3 mx-auto mb-2" />
                    <p className="font-semibold text-row text-fg">
                      Activity is for owners and managers
                    </p>
                    <p className="text-secondary text-fg-3">
                      Your role cannot view the audit trail.
                    </p>
                  </div>
                ) : (
                  <>
                    <h2 className="mt-4 mb-1 text-overline font-semibold uppercase tracking-wider text-fg-3">
                      Audit trail
                    </h2>
                    {detail.auditLogs.length === 0 ? (
                      <p className="py-4 text-secondary text-fg-3">
                        No audit activity recorded for this student.
                      </p>
                    ) : (
                      detail.auditLogs.slice(0, 30).map((log) => (
                        <div
                          key={log.id}
                          className="flex justify-between items-center gap-3 min-h-[56px] py-2 border-b border-line"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-fg truncate">
                              {log.details || log.action}
                            </p>
                            <p className="text-caption text-fg-3 tabular-nums">
                              {log.actorName || log.actorRole} |{" "}
                              {log.timestamp.slice(0, 16).replace("T", " ")}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* More Actions Bottom Sheet / Drawer */}
      <Drawer
        isOpen={showActionsSheet}
        onClose={() => setShowActionsSheet(false)}
        title={student.fullName}
        subtitle="More actions"
      >
        <div className="divide-y divide-line -mt-1">
          <Button
            type="button"
            variant="ghost"
            size="md"
            icon={IdCard}
            onClick={() => {
              setShowActionsSheet(false);
              setShowIdCardModal(true);
            }}
            className="w-full !min-h-14 !px-2 !rounded-none !border-0 !justify-start !text-ink hover:!bg-sunken"
          >
            Digital ID Card
          </Button>
          {canPunch && !isArchived && (
            <Button
              type="button"
              variant="ghost"
              size="md"
              disabled={isOffline}
              icon={UserCheck}
              onClick={() => {
                setShowActionsSheet(false);
                const fn = isCheckedIn ? checkOutStudent : checkInStudent;
                void fn(student.id).then((r) => {
                  showToast(
                    r.message || "Attendance updated.",
                    r.success ? "success" : "error"
                  );
                  void syncAllViews();
                });
              }}
              className="w-full !min-h-14 !px-2 !rounded-none !border-0 !justify-start !text-ink hover:!bg-sunken"
            >
              {isCheckedIn ? "Check out" : "Check in"}
            </Button>
          )}
          {canAdmit && (
            <Button
              type="button"
              variant="ghost"
              size="md"
              icon={Edit3}
              onClick={() => {
                setShowActionsSheet(false);
                setShowEditModal(true);
              }}
              className="w-full !min-h-14 !px-2 !rounded-none !border-0 !justify-start !text-ink hover:!bg-sunken"
            >
              Edit details
            </Button>
          )}
          {canAdmit && !isArchived && (
            needsFirstPlan ? (
              <Button
                type="button"
                variant="ghost"
                size="md"
                disabled={isOffline}
                icon={Sparkles}
                onClick={() => {
                  setShowActionsSheet(false);
                  setShowStartPlanModal(true);
                }}
                className="w-full !min-h-14 !px-2 !rounded-none !border-0 !justify-start !text-ink hover:!bg-sunken"
              >
                Start a plan
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="md"
                  disabled={isOffline}
                  icon={RefreshCw}
                  onClick={() => {
                    setShowActionsSheet(false);
                    setShowRenewModal(true);
                  }}
                  className="w-full !min-h-14 !px-2 !rounded-none !border-0 !justify-start !text-ink hover:!bg-sunken"
                >
                  Renew plan
                </Button>
                {activeMembership && !isPaused && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="md"
                    disabled={isOffline}
                    icon={ArrowLeftRight}
                    onClick={() => {
                      setShowActionsSheet(false);
                      setShowChangePlanModal(true);
                    }}
                    className="w-full !min-h-14 !px-2 !rounded-none !border-0 !justify-start !text-ink hover:!bg-sunken"
                  >
                    Change plan / shift
                  </Button>
                )}
              </>
            )
          )}
          {canTransfer && activeMembership && !isArchived && (
            <Button
              type="button"
              variant="ghost"
              size="md"
              disabled={isOffline}
              icon={ArrowLeftRight}
              onClick={() => {
                setShowActionsSheet(false);
                setShowTransferModal(true);
              }}
              className="w-full !min-h-14 !px-2 !rounded-none !border-0 !justify-start !text-ink hover:!bg-sunken"
            >
              Transfer to another seat
            </Button>
          )}
          {canAdmit && activeMembership && !isArchived && (
            <Button
              type="button"
              variant="ghost"
              size="md"
              disabled={isOffline}
              icon={isPaused ? PlayCircle : PauseCircle}
              onClick={() => {
                setShowActionsSheet(false);
                if (isPaused) {
                  void handlePauseOrResume();
                } else {
                  setShowPauseDrawer(true);
                }
              }}
              className="w-full !min-h-14 !px-2 !rounded-none !border-0 !justify-start !text-ink hover:!bg-sunken"
            >
              {isPaused ? "Resume plan" : "Pause / freeze plan"}
            </Button>
          )}
          {canCollect && duePaise > 0 && !isArchived && (
            <Button
              type="button"
              variant="ghost"
              size="md"
              disabled={isOffline}
              icon={CreditCard}
              onClick={() => {
                setShowActionsSheet(false);
                setShowCollectModal(true);
              }}
              className="w-full !min-h-14 !px-2 !rounded-none !border-0 !justify-start !text-ink hover:!bg-sunken"
            >
              Collect dues
            </Button>
          )}
          {canWaive && duePaise > 0 && !isArchived && (
            <Button
              type="button"
              variant="ghost"
              size="md"
              disabled={isOffline}
              icon={Award}
              onClick={() => {
                setShowActionsSheet(false);
                setShowWaiveConfirm(true);
              }}
              className="w-full !min-h-14 !px-2 !rounded-none !border-0 !justify-start !text-ink hover:!bg-sunken"
            >
              Waive dues
            </Button>
          )}
          {canLocker && !isArchived && (
            <Button
              type="button"
              variant="ghost"
              size="md"
              disabled={isOffline}
              icon={KeyRound}
              onClick={() => {
                setShowActionsSheet(false);
                if (detail.locker) {
                  void handleReleaseLocker();
                } else {
                  setShowLockerModal(true);
                }
              }}
              className="w-full !min-h-14 !px-2 !rounded-none !border-0 !justify-start !text-ink hover:!bg-sunken"
            >
              {detail.locker ? "Release locker" : "Assign locker"}
            </Button>
          )}

          {/* Owner / Manager gated items */}
          <Button
            type="button"
            variant="ghost"
            size="md"
            disabled={!canRefund || isOffline || isArchived}
            icon={ShieldAlert}
            onClick={() => {
              setShowActionsSheet(false);
              setShowOwnerPinModal(true);
            }}
            className="w-full !min-h-14 !px-2 !rounded-none !border-0 !justify-start !text-ink hover:!bg-sunken"
          >
            <span className="text-left">
              Issue refund
              {!canRefund && (
                <span className="block text-caption text-ink-3 font-normal">
                  Owner or manager only
                </span>
              )}
            </span>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="md"
            disabled={!canAdmit || isOffline || isArchived}
            icon={Lock}
            onClick={() => {
              setShowActionsSheet(false);
              if (isBlockedStudent) {
                void handleToggleBlockMember();
              } else {
                setShowBlockDrawer(true);
              }
            }}
            className="w-full !min-h-14 !px-2 !rounded-none !border-0 !justify-start !text-ink hover:!bg-sunken"
          >
            {isBlockedStudent ? "Unblock member access" : "Block member"}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="md"
            disabled={isOffline}
            icon={ShieldAlert}
            onClick={() => {
              setShowActionsSheet(false);
              setShowPrivacyDrawer(true);
            }}
            className="w-full !min-h-14 !px-2 !rounded-none !border-0 !justify-start !text-ink hover:!bg-sunken"
          >
            DPDP privacy &amp; data rights
          </Button>

          {activeMembership && !isArchived && canRefund && (
            <Button
              type="button"
              variant="ghost"
              size="md"
              disabled={isOffline}
              icon={Trash2}
              onClick={() => {
                setShowActionsSheet(false);
                setShowCancelPlanModal(true);
              }}
              className="w-full !min-h-14 !px-2 !rounded-none !border-0 !justify-start !text-bad hover:!bg-bad-bg"
            >
              Cancel plan &amp; refund
            </Button>
          )}

          {!isArchived && canAdmit && (
            <Button
              type="button"
              variant="danger"
              size="md"
              disabled={isOffline}
              icon={UserX}
              onClick={() => {
                setShowActionsSheet(false);
                setShowArchiveConfirm(true);
              }}
              className="w-full !min-h-14 !px-2 !rounded-none !border-0 !bg-transparent hover:!bg-bad-bg !text-bad !justify-start"
            >
              <span className="text-left">Mark as left</span>
            </Button>
          )}
        </div>
      </Drawer>

      {/* Action Modals */}
      <CreatePassSheet
        isOpen={showStartPlanModal}
        onClose={() => setShowStartPlanModal(false)}
        students={students.some((s) => s.id === student.id) ? students : [student, ...students]}
        preselectedStudentId={student.id}
        plans={plans}
        shifts={shifts}
        shiftsEnabled={shiftsEnabled}
        seats={seats}
        canOverridePrice={canOverridePrice}
        canCollect={canCollect}
        isOwner={isOwner}
        onNotify={showToast}
        onSuccess={async (receipt) => {
          await syncAllViews();
          if (receipt) setActiveReceipt(receipt);
        }}
      />

      {showChangePlanModal && (
        <ChangePlanSheet
          isOpen={showChangePlanModal}
          onClose={() => setShowChangePlanModal(false)}
          student={student}
          students={students}
          plans={plans}
          shifts={shifts}
          shiftsEnabled={shiftsEnabled}
          seats={seats}
          canCollect={canCollect}
          onNotify={showToast}
          onSuccess={async (receipt) => {
            await syncAllViews();
            if (receipt) setActiveReceipt(receipt);
          }}
        />
      )}

      {showCancelPlanModal && (
        <CancelPassSheet
          isOpen={showCancelPlanModal}
          onClose={() => setShowCancelPlanModal(false)}
          student={student}
          onNotify={showToast}
          onSuccess={async () => {
            await syncAllViews();
          }}
        />
      )}

      <PausePlanDrawer
        isOpen={showPauseDrawer}
        onClose={() => setShowPauseDrawer(false)}
        student={student}
        requestOnly={isFrontDesk && !isOwner}
        onNotify={showToast}
        onSuccess={async () => {
          await syncAllViews();
        }}
      />

      {showCollectModal && (
        <CollectDuesModal
          isOpen={showCollectModal}
          onClose={() => setShowCollectModal(false)}
          student={student}
          onSubmit={async (amount, method, refId) => {
            const res = await recordPayment(student.id, amount, method, refId);
            if (!res.success) {
              const msg = res.message || "Payment failed.";
              showToast(msg, "error");
              return { success: false, error: msg };
            }
            await syncAllViews();
            if (res.receipt) setActiveReceipt(res.receipt);
            showToast(`Collected ${formatPaise(rupeesToPaise(amount))}`, "success");
            return { success: true };
          }}
        />
      )}

      {showRenewModal && (
        <RenewPlanModal
          isOpen={showRenewModal}
          onClose={() => setShowRenewModal(false)}
          student={student}
          students={students}
          plans={plans}
          shifts={shifts}
          shiftsEnabled={shiftsEnabled}
          seats={seats}
          onSubmit={async (
            planId,
            shiftId,
            seatId,
            paidAmount,
            method,
            refId
          ) => {
            const res = await renewMembership(
              student.id,
              planId,
              shiftId,
              seatId,
              paidAmount,
              method,
              refId
            );
            if (!res.success) {
              const msg = res.message || "Renewal failed.";
              showToast(msg, "error");
              return { success: false, error: msg };
            }
            await syncAllViews();
            if (res.receipt) setActiveReceipt(res.receipt);
            showToast("Renewed membership.", "success");
            return { success: true };
          }}
        />
      )}

      {showTransferModal && (
        <TransferSeatModal
          isOpen={showTransferModal}
          onClose={() => setShowTransferModal(false)}
          student={student}
          students={students}
          seats={seats}
          onSubmit={async (newSeatId) => {
            const prevSeatId = activeMembership?.seatId;
            const res = await reassignSeat(student.id, newSeatId);
            if (!res.success) {
              const msg = res.message || "Seat transfer failed.";
              showToast(msg, "error");
              return { success: false, error: msg };
            }
            await syncAllViews();
            showToast(
              res.message || "Seat transferred.",
              "success",
              prevSeatId
                ? {
                    label: "Undo",
                    onClick: () => {
                      void reassignSeat(student.id, prevSeatId).then(() =>
                        syncAllViews()
                      );
                    },
                  }
                : undefined
            );
            return { success: true };
          }}
        />
      )}

      {showEditModal && (
        <EditStudentModal
          isOpen={showEditModal}
          onClose={() => {
            setShowEditModal(false);
            setEditGuideMissing(false);
          }}
          student={student}
          guideMissing={editGuideMissing}
          onSubmit={async (payload) => {
            if (isOffline) {
              try {
                localStorage.setItem(queueKey, payload.notes);
                setPendingNotesQueue(payload.notes);
                showToast("Offline — notes queued for sync.", "warning");
              } catch {
                showToast("Cannot save offline.", "error");
              }
              return;
            }
            const before = {
              fullName: student.fullName,
              notes: student.notes || "",
            };
            try {
              const res = await fetch(
                `/api/students/${encodeURIComponent(student.id)}`,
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
              await syncAllViews();
              showToast("Member details updated.", "success", {
                label: "Undo",
                onClick: () => {
                  void fetch(`/api/students/${encodeURIComponent(student.id)}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(before),
                  }).then(() => syncAllViews());
                },
              });
              return { success: true };
            } catch {
              const msg = "Network error — could not update member details.";
              showToast(msg, "error");
              return { success: false, error: msg };
            }
          }}
        />
      )}

      {showLockerModal && (
        <AssignLockerModal
          isOpen={showLockerModal}
          onClose={() => setShowLockerModal(false)}
          availableLockers={availableLockers}
          onAssign={async (lockerId) => {
            try {
              const res = await fetch("/api/lockers", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  lockerId,
                  action: "ASSIGN",
                  studentId: student.id,
                }),
              });
              const data = await res.json().catch(() => null);
              if (!res.ok) {
                const msg = data?.error || "Locker assignment failed.";
                showToast(msg, "error");
                return { success: false, error: msg };
              }
              await syncAllViews();
              showToast("Locker assigned.", "success");
              return { success: true };
            } catch {
              const msg = "Network error — could not assign locker.";
              showToast(msg, "error");
              return { success: false, error: msg };
            }
          }}
        />
      )}

      <Drawer
        isOpen={showWaiveConfirm}
        onClose={() => setShowWaiveConfirm(false)}
        title="Waive Pending Dues"
        subtitle={`Amount: ${formatPaise(duePaise)}`}
      >
        <div className="space-y-4 text-secondary">
          <div>
            <label className="block font-semibold text-fg mb-1">
              Waiver Reason
            </label>
            <input
              type="text"
              value={waiveReason}
              onChange={(e) => setWaiveReason(e.target.value)}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => setShowWaiveConfirm(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => void handleWaiveDues()}
            >
              Confirm Waiver
            </Button>
          </div>
        </div>
      </Drawer>

      <Drawer
        isOpen={showArchiveConfirm}
        onClose={() => setShowArchiveConfirm(false)}
        title={`Mark ${student.fullName} as left?`}
        subtitle="Releases any assigned seat and locker and moves them to Ended. Receipts stay intact."
      >
        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <Button
            variant="secondary"
            size="lg"
            onClick={() => setShowArchiveConfirm(false)}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            size="lg"
            onClick={() => void handleArchiveToggle(false)}
          >
            Mark as left
          </Button>
        </div>
      </Drawer>

      <Drawer
        isOpen={showBlockDrawer}
        onClose={() => setShowBlockDrawer(false)}
        title={`Block ${student.fullName}?`}
        subtitle="Member will be denied attendance scan & check-in until unblocked."
      >
        <div className="space-y-4 text-caption">
          <div>
            <label className="block font-semibold text-fg-2 mb-1">
              Recorded Reason (required)
            </label>
            <input
              type="text"
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="e.g. Library policy violation / damage dispute"
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" onClick={() => setShowBlockDrawer(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={privacyBusy || !blockReason.trim()}
              onClick={() => void handleToggleBlockMember()}
            >
              {privacyBusy ? "Blocking..." : "Block Member"}
            </Button>
          </div>
        </div>
      </Drawer>

      <Drawer
        isOpen={showPrivacyDrawer}
        onClose={() => setShowPrivacyDrawer(false)}
        title="DPDP Data Rights"
        subtitle={`${student.fullName} (${student.studentCode})`}
      >
        <div className="space-y-4 text-caption">
          <p className="text-fg-2 leading-relaxed">
            Export personal profile, receipts, attendance, and consent history under DPDP Rules, or anonymize PII while retaining financial audit receipts.
          </p>
          {canUnmask && (
            <Button
              variant="secondary"
              disabled={privacyBusy}
              onClick={() => void handleExportDpdpJson()}
              className="w-full text-accent border-accent/30 bg-accent-soft"
            >
              Download DPDP JSON Export
            </Button>
          )}
          {(isOwner || currentRole === "LIBRARY_MANAGER") && (
            <div className="pt-3 border-t border-line space-y-3">
              <div>
                <label className="block font-semibold text-fg-2 mb-1">
                  Erasure Reason
                </label>
                <input
                  type="text"
                  value={erasureReason}
                  onChange={(e) => setErasureReason(e.target.value)}
                  className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
                />
              </div>
              <Button
                variant="danger"
                disabled={privacyBusy}
                onClick={() => void handleEraseDpdpPii()}
                className="w-full"
              >
                {privacyBusy ? "Processing..." : "Erase Personal Data (Keep Receipts)"}
              </Button>
            </div>
          )}
        </div>
      </Drawer>

      <OwnerPinPromptModal
        isOpen={showOwnerPinModal}
        onClose={() => setShowOwnerPinModal(false)}
        tenantId={currentTenantId}
        userRole={currentRole}
        scope="REFUND"
        title="Authorize Refund"
        description={`Issue Refund (${formatPaise(
          student.depositPaise ?? rupeesToPaise(student.deposit || 0)
        )}) for ${student.fullName}${
          detail.locker
            ? `. Note: Locker ${detail.locker.lockerCode} (${
                detail.locker.keyStatus === "WITH_STUDENT"
                  ? "key with member"
                  : detail.locker.keyStatus
              }) will also be released.`
            : ""
        }`}
        onApproved={handleRefundWithPin}
      />

      <DigitalIdCardModal
        isOpen={showIdCardModal}
        onClose={() => setShowIdCardModal(false)}
        card={digitalIdCard}
        studentPhone={detail.isUnmasked ? student.phone : undefined}
        shiftWindow={
          matchedShift
            ? `${matchedShift.startTime} - ${matchedShift.endTime}`
            : undefined
        }
      />
    </div>
  );
}
