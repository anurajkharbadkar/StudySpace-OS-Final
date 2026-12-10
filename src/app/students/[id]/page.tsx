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
  KeyRound,
  Lock,
  MessageCircle,
  MoreVertical,
  PauseCircle,
  Phone,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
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
import { Drawer } from "@/components/ui/Drawer";
import { OwnerPinPromptModal } from "@/components/ui/OwnerPinPromptModal";
import {
  AssignLockerModal,
  CollectDuesModal,
  EditStudentModal,
  RenewPlanModal,
  TransferSeatModal,
} from "@/components/students/StudentActionModals";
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
  ACTIVE: { label: "Active", cls: "text-[#13633F]" },
  EXPIRING: { label: "Expiring", cls: "text-[#7A4A00]" },
  GRACE: { label: "Grace", cls: "text-[#7A4A00]" },
  EXPIRED: { label: "Overdue", cls: "text-[#9B1C1C]" },
  OVERDUE: { label: "Overdue", cls: "text-[#9B1C1C]" },
  FROZEN: { label: "Paused", cls: "text-[#4A5E65]" },
  INACTIVE: { label: "Archived", cls: "text-[#4A5E65]" },
  EXITED: { label: "Exited", cls: "text-[#4A5E65]" },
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
    <div className="flex justify-between items-center gap-3 min-h-[48px] py-2 border-b border-[#E2E8F0]">
      <span className="text-[13px] text-[#5E7279] shrink-0">{label}</span>
      <span className="text-[13.5px] font-medium text-[#0D2137] text-right min-w-0 break-words">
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
  const [pendingNotesQueue, setPendingNotesQueue] = useState<string | null>(null);
  const [availableLockers, setAvailableLockers] = useState<Locker[]>([]);

  // Action modal states
  const [showCollectModal, setShowCollectModal] = useState(false);
  const [showRenewModal, setShowRenewModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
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

  const canAdmit = hasUserPermission("ADMISSION_CREATE");
  const canCollect = hasUserPermission("PAYMENT_COLLECT");
  const canPunch = hasUserPermission("ATTENDANCE_PUNCH");
  const canTransfer = hasUserPermission("SEAT_ALLOCATE");
  const canWaive = hasUserPermission("DUES_WAIVE");
  const canRefund = hasUserPermission("REFUND_ISSUE");
  const canLocker = hasUserPermission("LOCKER_MANAGE");
  const canUnmask = hasUserPermission("STUDENT_PII_UNMASK");
  const canAudit = hasUserPermission("AUDIT_VIEW");
  const isOwner =
    sessionUser?.canonicalRole === "LIBRARY_OWNER" ||
    sessionUser?.canonicalRole === "PLATFORM_ADMIN" ||
    currentRole === "OWNER";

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
          throw new Error(data?.error || "Failed to load student details.");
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
            err instanceof Error ? err.message : "Failed to load student."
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
          label: "Student Actions",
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
  const needsRenewal =
    student?.status === "EXPIRING" ||
    student?.status === "EXPIRED" ||
    student?.status === "OVERDUE" ||
    (daysLeft !== null && daysLeft <= 3);

  const actionParamHandledRef = useRef(false);
  useEffect(() => {
    if (actionParamHandledRef.current || !student || typeof window === "undefined") {
      return;
    }
    const action = new URLSearchParams(window.location.search).get("action");
    if (!action) return;
    actionParamHandledRef.current = true;
    if (!isArchived) {
      if (action === "collect" && duePaise > 0 && canCollect) {
        setShowCollectModal(true);
      } else if (action === "renew" && canAdmit) {
        setShowRenewModal(true);
      } else if (action === "edit" && canAdmit) {
        setShowEditModal(true);
      } else if (action === "transfer" && canTransfer && activeMembership) {
        setShowTransferModal(true);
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
        onClick: () => void handlePauseOrResume(),
      };
    }
    if (duePaise > 0 && canCollect) {
      return {
        label: `Collect ${formatPaise(duePaise)}`,
        onClick: () => setShowCollectModal(true),
      };
    }
    if (needsRenewal && canAdmit) {
      return {
        label: "Renew for 30 days",
        onClick: () => setShowRenewModal(true),
      };
    }
    return null;
  }, [
    student,
    isArchived,
    isPaused,
    duePaise,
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
      method: restore ? "PATCH" : "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        restore ? { restore: true } : { reason: "Archived by owner" }
      ),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showToast(data?.error || "Failed to update student.", "error");
      return;
    }
    setShowArchiveConfirm(false);
    await syncAllViews();
    showToast(
      restore ? "Student restored." : "Student archived.",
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

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="h-44 rounded-2xl bg-white border border-[#E2E8F0] p-5 animate-pulse" />
        <div className="h-10 rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
        <div className="h-64 rounded-2xl bg-white border border-[#E2E8F0] animate-pulse" />
      </div>
    );
  }

  if (notFound || !student || !detail) {
    return (
      <div className="max-w-lg mx-auto my-12 bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
          <UserX className="w-6 h-6" />
        </div>
        <h1 className="text-lg font-bold text-[#0D2137]">Student not found</h1>
        <p className="text-xs text-[#64748B]">
          {fetchError ||
            "This student record does not exist or belongs to a different library."}
        </p>
        <Link
          href="/students"
          className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#00A896] text-white text-xs font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Student Registry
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

  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: "overview", label: "Overview" },
    { id: "membership", label: "Membership" },
    { id: "payments", label: "Payments", count: detail.payments.length },
    { id: "attendance", label: "Attendance", count: detail.attendances.length },
    { id: "locker", label: "Locker & Waitlist" },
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

  return (
    <div className="max-w-5xl mx-auto space-y-0 lg:space-y-4">
      {/* Offline / Archived Banners */}
      {isOffline && (
        <div
          role="status"
          className="px-3.5 py-2.5 rounded-xl bg-[#FFF0CC] border border-amber-200 flex items-center justify-between gap-2 text-xs text-[#7A4A00]"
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
        <div className="px-4 py-3 rounded-xl bg-slate-100 border border-slate-300 flex items-center justify-between gap-3 text-xs text-slate-700">
          <span className="font-semibold">
            This student record is archived ({student.status}).
          </span>
          {isOwner && !isOffline && (
            <button
              type="button"
              onClick={() => void handleArchiveToggle(true)}
              className="font-semibold text-[#00A896] hover:underline cursor-pointer"
            >
              Restore
            </button>
          )}
        </div>
      )}

      {/* Independent Detail Page Header (Back button left, Student title, More menu right) */}
      <header className="-mx-4 -mt-4 sm:-mx-6 sm:-mt-6 lg:-mx-8 lg:-mt-8 h-14 bg-white border-b border-[#E2E8F0] px-2 sm:px-5 flex items-center justify-between gap-2 sticky top-0 z-30">
        <div className="flex items-center gap-1 min-w-0">
          <Link
            href="/students"
            aria-label="Back to Student Registry"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#5E7279] hover:bg-[#F5F8F8] hover:text-[#0D2137] transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <span className="text-[17px] font-semibold text-[#0D2137] truncate">
            Student
          </span>
        </div>
        <button
          type="button"
          aria-label="More actions"
          onClick={() => setShowActionsSheet(true)}
          className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#5E7279] hover:bg-[#F5F8F8] hover:text-[#0D2137] transition-colors shrink-0 cursor-pointer"
        >
          <MoreVertical className="w-5 h-5" />
        </button>
      </header>

      {/* Prototype-aligned Two-Column Desktop / Single-Scroll Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-[356px_minmax(0,1fr)] gap-0 lg:gap-6 items-start">
        {/* Left Summary Header (Flat white surface on mobile -mx-4, crisp 1px card on sm+) */}
        <section
          aria-label="Student summary"
          className="-mx-4 sm:mx-0 bg-white lg:border lg:rounded-2xl border-[#E2E8F0] px-4 pt-3 pb-4 sm:p-5 space-y-3.5"
        >
          {/* Who Row */}
          <div className="flex items-start gap-3.5">
            <div className="flex items-center gap-3.5 min-w-0">
              {student.avatarUrl ? (
                <img
                  src={student.avatarUrl}
                  alt={student.fullName}
                  className="w-[56px] h-[56px] rounded-full object-cover border border-[#E2E8F0] shrink-0"
                />
              ) : (
                <div className="w-[56px] h-[56px] rounded-full bg-[#E0F4F1] text-[#00796B] font-bold text-lg flex items-center justify-center shrink-0">
                  {student.fullName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <h1 className="text-[19px] font-bold text-[#0D2137] leading-snug tracking-tight break-words line-clamp-2">
                  {student.fullName}
                </h1>
                <p className="text-[12.5px] font-mono text-[#5E7279] tabular-nums">
                  {student.studentCode}
                </p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[#5E7279] mt-0.5">
                  <span
                    className={`inline-flex items-center font-semibold ${statusMeta.cls}`}
                  >
                    {statusMeta.label}
                  </span>
                  {activeMembership ? (
                    <>
                      <span className="w-px h-3 bg-[#CBD5E1]" aria-hidden="true" />
                      <span className="font-mono text-[#0D2137] font-medium">
                        {activeMembership.seatCode}
                      </span>
                      <span className="w-px h-3 bg-[#CBD5E1]" aria-hidden="true" />
                      <span>{activeMembership.shiftName}</span>
                      <span className="w-px h-3 bg-[#CBD5E1]" aria-hidden="true" />
                      <span>{activeMembership.planName}</span>
                    </>
                  ) : (
                    <>
                      <span className="w-px h-3 bg-[#CBD5E1]" aria-hidden="true" />
                      <span>No active plan</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 2-Column Facts Grid (Hairline border-y & center divider) */}
          <div className="grid grid-cols-2 border-y border-[#E2E8F0]">
            <div className="py-2.5 pr-3">
              <p className="text-[12px] text-[#5E7279]">
                {isPaused ? "Status" : "Membership"}
              </p>
              <p
                className={`text-[16px] font-bold tabular-nums leading-tight mt-0.5 ${
                  daysLeft !== null && daysLeft < 0
                    ? "text-[#9B1C1C]"
                    : "text-[#0D2137]"
                }`}
              >
                {termHeadline}
                {termSub && (
                  <span className="text-[12.5px] font-medium text-[#5E7279] ml-1.5">
                    {termSub}
                  </span>
                )}
              </p>
            </div>
            <div className="py-2.5 pl-4 border-l border-[#E2E8F0]">
              <p className="text-[12px] text-[#5E7279]">Dues</p>
              <p
                className={`text-[16px] font-bold font-mono tabular-nums leading-tight mt-0.5 ${
                  duePaise > 0 ? "text-[#9B1C1C]" : "text-[#0D2137]"
                }`}
              >
                {duePaise > 0 ? formatPaise(duePaise) : "None"}
              </p>
            </div>
          </div>

          {/* Full-Width State-Driven Primary CTA */}
          {primaryCta && (
            <button
              type="button"
              disabled={isOffline}
              onClick={primaryCta.onClick}
              className="w-full min-h-[48px] rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white font-bold text-[15px] transition-colors cursor-pointer disabled:opacity-50"
            >
              {primaryCta.label}
            </button>
          )}

          {/* Quick Contact Row (Call & WhatsApp always 1 tap away) */}
          <div className="grid grid-cols-2 gap-2">
            {detail.isUnmasked ? (
              <a
                href={`tel:${student.phone}`}
                className="min-h-[44px] rounded-xl bg-[#F5F8F8] hover:bg-[#EAF0F0] text-[#0D2137] font-semibold text-[13.5px] flex items-center justify-center gap-2 transition-colors"
              >
                <Phone className="w-4 h-4 text-[#5E7279]" />
                <span>Call</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (canUnmask) {
                    void fetchDetail(true);
                    showToast("Revealed contact details (logged).", "info");
                  } else {
                    showToast("Personal details are visible to the owner.", "info");
                  }
                }}
                className="min-h-[44px] rounded-xl bg-[#F5F8F8] hover:bg-[#EAF0F0] text-[#0D2137] font-semibold text-[13.5px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Phone className="w-4 h-4 text-[#5E7279]" />
                <span>Call</span>
              </button>
            )}

            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] rounded-xl bg-[#F5F8F8] hover:bg-[#EAF0F0] text-[#0D2137] font-semibold text-[13.5px] flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-[#5E7279]" />
                <span>WhatsApp</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (canUnmask) {
                    void fetchDetail(true);
                    showToast("Revealed contact details (logged).", "info");
                  } else {
                    showToast("Personal details are visible to the owner.", "info");
                  }
                }}
                className="min-h-[44px] rounded-xl bg-[#F5F8F8] hover:bg-[#EAF0F0] text-[#0D2137] font-semibold text-[13.5px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <MessageCircle className="w-4 h-4 text-[#5E7279]" />
                <span>WhatsApp</span>
              </button>
            )}
          </div>
        </section>

        {/* Right Column: Sticky Underline Tabs + Plain Hairline Rows */}
        <div className="-mx-4 sm:mx-0 bg-white border-b lg:border lg:rounded-2xl border-[#E2E8F0] min-w-0">
          <div className="sticky top-14 z-20 bg-white px-2 sm:px-4">
            <SegmentedControl
              variant="underline"
              ariaLabel="Student sections"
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
                <h2 className="mt-4 mb-1 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5E7279]">
                  Contact
                </h2>
                <KvRow
                  label="Phone"
                  value={
                    <span className="font-mono tabular-nums">{student.phone}</span>
                  }
                />
                <KvRow
                  label="Emergency contact"
                  value={
                    <span className="font-mono tabular-nums">
                      {student.emergencyContact || "—"}
                    </span>
                  }
                />
                <KvRow label="Address" value={student.address || "—"} />
                <KvRow label="ID proof" value={student.kycDocType || "—"} />

                {!detail.isUnmasked && (
                  <div className="pt-2 text-right">
                    {canUnmask ? (
                      <button
                        type="button"
                        onClick={() => void fetchDetail(true)}
                        className="min-h-[40px] px-1 text-[13px] font-semibold text-[#00A896] hover:underline cursor-pointer"
                      >
                        Reveal personal details
                      </button>
                    ) : (
                      <p className="text-[12.5px] text-[#5E7279] py-1 text-left">
                        Personal details are visible to the owner only.
                      </p>
                    )}
                  </div>
                )}

                <h2 className="mt-5 mb-1 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5E7279]">
                  Library
                </h2>
                <KvRow
                  label="Joined"
                  value={
                    <span className="font-mono tabular-nums">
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
                    <button
                      type="button"
                      disabled={isOffline}
                      onClick={() => setShowPrivacyDrawer(true)}
                      className="text-xs font-semibold text-[#00A896] hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      Manage / Export / Erase
                    </button>
                  }
                />
                <KvRow
                  label="Reminders consent"
                  value={
                    latestConsent ? (
                      <span className="inline-flex items-center gap-2">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold ${
                            latestConsent.withdrawnAt
                              ? "bg-[#E8EEEF] text-[#4A5E65]"
                              : "bg-[#DDF4E8] text-[#13633F]"
                          }`}
                        >
                          {latestConsent.withdrawnAt
                            ? `Withdrawn · ${formatShortDateLabel(
                                latestConsent.withdrawnAt.slice(0, 10)
                              )}`
                            : `Given · ${formatShortDateLabel(
                                latestConsent.givenAt.slice(0, 10)
                              )}`}
                        </span>
                        {!latestConsent.withdrawnAt && canAdmit && !isOffline && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleConsentAction(
                                latestConsent.purpose,
                                "WITHDRAW"
                              )
                            }
                            className="text-xs font-semibold text-[#9B1C1C] hover:underline cursor-pointer"
                          >
                            Withdraw
                          </button>
                        )}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <span className="text-[#5E7279]">Not logged</span>
                        {canAdmit && !isOffline && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleConsentAction(
                                "WHATSAPP_SERVICE",
                                "GRANT"
                              )
                            }
                            className="text-xs font-semibold text-[#00A896] hover:underline cursor-pointer"
                          >
                            Record
                          </button>
                        )}
                      </span>
                    )
                  }
                />
                <KvRow
                  label="Locker"
                  value={
                    detail.locker
                      ? `${detail.locker.lockerCode} · ${detail.locker.keyStatus}`
                      : "None"
                  }
                />

                <h2 className="mt-5 mb-1 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5E7279]">
                  Notes
                </h2>
                <div className="py-3 border-b border-[#E2E8F0] text-[13.5px] text-[#0D2137]">
                  {pendingNotesQueue ?? (student.notes || "No notes recorded.")}
                </div>
              </div>
            )}

            {activeTab === "membership" && (
              <div>
                <h2 className="mt-4 mb-1 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5E7279]">
                  Current plan
                </h2>
                {activeMembership ? (
                  <>
                    <KvRow
                      label="Plan"
                      value={`${activeMembership.planName} · ${activeMembership.shiftName}`}
                    />
                    <KvRow label="Seat" value={activeMembership.seatCode} />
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
                        <span className="font-mono tabular-nums">
                          {formatPaise(nextRenewalPaise)}
                        </span>
                      }
                    />
                    <div className="h-2 rounded-full bg-[#EAF0F0] overflow-hidden mt-3 mb-1.5">
                      <div
                        className="h-full bg-[#00A896] rounded-full transition-all"
                        style={{ width: `${membershipProgress}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[12px] text-[#5E7279] font-mono tabular-nums">
                      <span>{membershipProgress}% used</span>
                      <span>
                        {isPaused ? "on hold" : termSub || termHeadline}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="py-4 text-[13px] text-[#5E7279]">
                    No active membership.
                  </p>
                )}

                <h2 className="mt-5 mb-1 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5E7279]">
                  Pause records
                </h2>
                {(detail.pauseRecords?.length ?? 0) === 0 ? (
                  <p className="py-3 text-[13px] text-[#5E7279] border-b border-[#E2E8F0]">
                    No pause records logged.
                  </p>
                ) : (
                  detail.pauseRecords!.map((pr) => (
                    <div
                      key={pr.id}
                      className="flex justify-between items-center gap-3 min-h-[56px] py-2 border-b border-[#E2E8F0]"
                    >
                      <div>
                        <p className="font-semibold text-[14px] text-[#0D2137]">
                          Paused {formatShortDateLabel(pr.pauseStartDate)}
                        </p>
                        <p className="text-[12.5px] text-[#5E7279]">
                          {pr.reason} | {pr.remainingDaysAtPause}d banked
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[12px] font-semibold ${
                          pr.status === "ACTIVE"
                            ? "bg-[#E8EEEF] text-[#4A5E65]"
                            : "bg-[#DDF4E8] text-[#13633F]"
                        }`}
                      >
                        {pr.status === "ACTIVE" ? "Open" : "Resumed"}
                      </span>
                    </div>
                  ))
                )}

                <h2 className="mt-5 mb-1 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5E7279]">
                  Seat &amp; shift history
                </h2>
                {(detail.seatAssignments?.length ?? 0) === 0 &&
                (student.pastMemberships?.length ?? 0) === 0 ? (
                  <p className="py-3 text-[13px] text-[#5E7279] border-b border-[#E2E8F0]">
                    No past seat or membership cycles recorded.
                  </p>
                ) : (
                  <>
                    {(detail.seatAssignments ?? []).map((sa) => (
                      <div
                        key={sa.id}
                        className="flex justify-between items-center gap-3 min-h-[56px] py-2 border-b border-[#E2E8F0]"
                      >
                        <div>
                          <p className="font-semibold text-[14px] text-[#0D2137]">
                            Seat {sa.seatCode} · {sa.shiftCode}
                          </p>
                          <p className="text-[12.5px] text-[#5E7279]">
                            {formatShortDateLabel(sa.startDate)} –{" "}
                            {formatShortDateLabel(sa.endDate)}
                          </p>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#E8EEEF] text-[#4A5E65] text-[12px] font-semibold">
                          {sa.status}
                        </span>
                      </div>
                    ))}
                    {(student.pastMemberships ?? []).map((pm) => (
                      <div
                        key={pm.id}
                        className="flex justify-between items-center gap-3 min-h-[60px] py-2 border-b border-[#E2E8F0]"
                      >
                        <div>
                          <p className="font-semibold text-[14px] text-[#0D2137]">
                            {pm.planName} · {pm.shiftName}
                          </p>
                          <p className="text-[12.5px] text-[#5E7279]">
                            {pm.period} | {pm.seatCode}
                          </p>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#E8EEEF] text-[#4A5E65] text-[12px] font-semibold">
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
                <h2 className="mt-4 mb-1 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5E7279]">
                  Dues
                </h2>
                {duePaise > 0 ? (
                  <div className="flex justify-between items-center gap-3 min-h-[60px] py-2 border-b border-[#E2E8F0]">
                    <div>
                      <p className="font-semibold text-[14px] text-[#0D2137]">
                        Pending membership balance
                      </p>
                      <p className="text-[12.5px] text-[#5E7279]">
                        {termSub || "Balance outstanding"}
                      </p>
                    </div>
                    <span className="font-bold font-mono tabular-nums text-[#9B1C1C]">
                      {formatPaise(duePaise)}
                    </span>
                  </div>
                ) : (
                  <div className="flex justify-between items-center gap-3 min-h-[56px] py-2 border-b border-[#E2E8F0]">
                    <div>
                      <p className="font-semibold text-[14px] text-[#0D2137]">
                        Nothing pending
                      </p>
                      <p className="text-[12.5px] text-[#5E7279]">Fully paid</p>
                    </div>
                  </div>
                )}

                <h2 className="mt-5 mb-1 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5E7279]">
                  Receipts
                </h2>
                {detail.payments.length === 0 ? (
                  <p className="py-4 text-[13px] text-[#5E7279]">
                    No payments recorded yet.
                  </p>
                ) : (
                  detail.payments.map((p) => {
                    const amtPaise =
                      p.amountPaise ?? rupeesToPaise(p.amount || 0);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setActiveReceipt(p)}
                        className="w-full text-left flex justify-between items-center gap-3 min-h-[60px] py-2 border-b border-[#E2E8F0] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                      >
                        <div>
                          <p className="font-semibold text-[14px] text-[#0D2137]">
                            {p.receiptNo}
                          </p>
                          <p className="text-[12.5px] text-[#5E7279]">
                            {p.method} | {formatShortDateLabel(p.date.slice(0, 10))}
                          </p>
                        </div>
                        <span
                          className={`font-bold font-mono tabular-nums ${
                            amtPaise < 0 ? "text-[#9B1C1C]" : "text-[#0D2137]"
                          }`}
                        >
                          {formatPaise(amtPaise)}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {activeTab === "attendance" && (
              <div>
                <div className="grid grid-cols-3 border-y border-[#E2E8F0] mt-3">
                  <div className="py-2.5">
                    <p className="text-[17px] font-bold font-mono tabular-nums text-[#0D2137]">
                      {attendanceStats.totalCheckIns}
                    </p>
                    <p className="text-[12px] text-[#5E7279]">Check-ins</p>
                  </div>
                  <div className="py-2.5 pl-3.5 border-l border-[#E2E8F0]">
                    <p className="text-[17px] font-bold font-mono tabular-nums text-[#0D2137]">
                      {attendanceStats.visitDays}
                    </p>
                    <p className="text-[12px] text-[#5E7279]">Days visited</p>
                  </div>
                  <div className="py-2.5 pl-3.5 border-l border-[#E2E8F0]">
                    <p className="text-[17px] font-bold text-[#0D2137] truncate">
                      {attendanceStats.lastCheckIn
                        ? formatShortDateLabel(attendanceStats.lastCheckIn.date)
                        : "Never"}
                    </p>
                    <p className="text-[12px] text-[#5E7279]">Last visit</p>
                  </div>
                </div>

                <h2 className="mt-5 mb-2 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5E7279]">
                  Last 28 days
                </h2>
                <div className="grid grid-cols-7 gap-1.5 max-w-xs">
                  {attendanceStats.heatmap.map((level, idx) => (
                    <span
                      key={idx}
                      className={`aspect-square rounded-[6px] ${
                        level === 3
                          ? "bg-[#00A896]"
                          : level === 2
                          ? "bg-[#6CCBBE]"
                          : level === 1
                          ? "bg-[#BFE8E1]"
                          : "bg-[#EAF0F0]"
                      }`}
                    />
                  ))}
                </div>

                <h2 className="mt-5 mb-1 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5E7279]">
                  Recent visits
                </h2>
                {detail.attendances.length === 0 ? (
                  <p className="py-4 text-[13px] text-[#5E7279]">
                    No attendance visits recorded yet.
                  </p>
                ) : (
                  detail.attendances.slice(0, 20).map((a) => (
                    <div
                      key={a.id}
                      className="flex justify-between items-center gap-3 min-h-[56px] py-2 border-b border-[#E2E8F0]"
                    >
                      <div>
                        <p className="font-semibold text-[14px] text-[#0D2137]">
                          {a.type === "CHECK_IN" ? "Checked In" : "Checked Out"}
                        </p>
                        <p className="text-[12.5px] text-[#5E7279]">
                          {formatShortDateLabel(a.date)} | {a.timestamp} |{" "}
                          {a.seatCode}
                        </p>
                      </div>
                      <span
                        className={`text-[12.5px] font-semibold ${
                          a.overstayStatus === "CRITICAL_OVERSTAY" ||
                          a.overstayStatus === "OVERSTAY"
                            ? "text-[#9B1C1C]"
                            : "text-[#5E7279]"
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
                  <h2 className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5E7279]">
                    Assigned locker
                  </h2>
                  {canLocker && !isOffline && (
                    <button
                      type="button"
                      onClick={() =>
                        detail.locker
                          ? void handleReleaseLocker()
                          : setShowLockerModal(true)
                      }
                      className="text-xs font-semibold text-[#00A896] hover:underline cursor-pointer"
                    >
                      {detail.locker ? "Release locker" : "Assign locker"}
                    </button>
                  )}
                </div>
                {detail.locker ? (
                  <>
                    <KvRow label="Code" value={detail.locker.lockerCode} />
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
                  <p className="py-3 text-[13px] text-[#5E7279] border-b border-[#E2E8F0]">
                    No locker assigned.
                  </p>
                )}

                <h2 className="mt-5 mb-1 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5E7279]">
                  Waitlist
                </h2>
                {detail.waitlist.length === 0 ? (
                  <p className="py-3 text-[13px] text-[#5E7279]">
                    No waitlist entries.
                  </p>
                ) : (
                  detail.waitlist.map((w) => (
                    <div
                      key={w.id}
                      className="flex justify-between items-center gap-3 min-h-[56px] py-2 border-b border-[#E2E8F0]"
                    >
                      <div>
                        <p className="font-semibold text-[14px] text-[#0D2137]">
                          {w.studentName}
                        </p>
                        <p className="text-[12.5px] text-[#5E7279]">
                          {w.preferredShiftId} | {w.createdAt.slice(0, 10)}
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FFF0CC] text-[#7A4A00] text-[12px] font-semibold">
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
                    <Lock className="w-5 h-5 text-[#5E7279] mx-auto mb-2" />
                    <p className="font-bold text-[15px] text-[#0D2137]">
                      Activity is for owners and managers
                    </p>
                    <p className="text-[13px] text-[#5E7279]">
                      Your role cannot view the audit trail.
                    </p>
                  </div>
                ) : (
                  <>
                    <h2 className="mt-4 mb-1 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5E7279]">
                      Audit trail
                    </h2>
                    {detail.auditLogs.length === 0 ? (
                      <p className="py-4 text-[13px] text-[#5E7279]">
                        No audit activity recorded for this student.
                      </p>
                    ) : (
                      detail.auditLogs.slice(0, 30).map((log) => (
                        <div
                          key={log.id}
                          className="flex justify-between items-center gap-3 min-h-[56px] py-2 border-b border-[#E2E8F0]"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[14px] text-[#0D2137] truncate">
                              {log.details || log.action}
                            </p>
                            <p className="text-[12.5px] text-[#5E7279]">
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

      {/* More Actions Bottom Sheet / Drawer (matches prototype's 52px row menu + greyed-out Owner-only items) */}
      <Drawer
        isOpen={showActionsSheet}
        onClose={() => setShowActionsSheet(false)}
        title={student.fullName}
        subtitle="More actions"
      >
        <div className="divide-y divide-[#E2E8F0] -mt-1">
          {canPunch && !isArchived && (
            <button
              type="button"
              disabled={isOffline}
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
              className="w-full min-h-[52px] flex items-center gap-3 text-left text-[15px] font-medium text-[#0D2137] disabled:opacity-50 cursor-pointer"
            >
              <UserCheck className="w-5 h-5 text-[#5E7279] shrink-0" />
              <span>{isCheckedIn ? "Check out" : "Check in"}</span>
            </button>
          )}
          {canAdmit && (
            <button
              type="button"
              onClick={() => {
                setShowActionsSheet(false);
                setShowEditModal(true);
              }}
              className="w-full min-h-[52px] flex items-center gap-3 text-left text-[15px] font-medium text-[#0D2137] cursor-pointer"
            >
              <Edit3 className="w-5 h-5 text-[#5E7279] shrink-0" />
              <span>Edit details</span>
            </button>
          )}
          {canAdmit && !isArchived && (
            <button
              type="button"
              disabled={isOffline}
              onClick={() => {
                setShowActionsSheet(false);
                setShowRenewModal(true);
              }}
              className="w-full min-h-[52px] flex items-center gap-3 text-left text-[15px] font-medium text-[#0D2137] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className="w-5 h-5 text-[#5E7279] shrink-0" />
              <span>Change plan / Renew</span>
            </button>
          )}
          {canTransfer && activeMembership && !isArchived && (
            <button
              type="button"
              disabled={isOffline}
              onClick={() => {
                setShowActionsSheet(false);
                setShowTransferModal(true);
              }}
              className="w-full min-h-[52px] flex items-center gap-3 text-left text-[15px] font-medium text-[#0D2137] disabled:opacity-50 cursor-pointer"
            >
              <ArrowLeftRight className="w-5 h-5 text-[#5E7279] shrink-0" />
              <span>Transfer to another seat</span>
            </button>
          )}
          {canAdmit && activeMembership && !isArchived && (
            <button
              type="button"
              disabled={isOffline}
              onClick={() => {
                setShowActionsSheet(false);
                void handlePauseOrResume();
              }}
              className="w-full min-h-[52px] flex items-center gap-3 text-left text-[15px] font-medium text-[#0D2137] disabled:opacity-50 cursor-pointer"
            >
              {isPaused ? (
                <PlayCircle className="w-5 h-5 text-[#5E7279] shrink-0" />
              ) : (
                <PauseCircle className="w-5 h-5 text-[#5E7279] shrink-0" />
              )}
              <span>
                {isPaused ? "Resume membership" : "Pause membership"}
              </span>
            </button>
          )}
          {canCollect && duePaise > 0 && !isArchived && (
            <button
              type="button"
              disabled={isOffline}
              onClick={() => {
                setShowActionsSheet(false);
                setShowCollectModal(true);
              }}
              className="w-full min-h-[52px] flex items-center gap-3 text-left text-[15px] font-medium text-[#0D2137] disabled:opacity-50 cursor-pointer"
            >
              <CreditCard className="w-5 h-5 text-[#5E7279] shrink-0" />
              <span>Collect dues</span>
            </button>
          )}
          {canWaive && duePaise > 0 && !isArchived && (
            <button
              type="button"
              disabled={isOffline}
              onClick={() => {
                setShowActionsSheet(false);
                setShowWaiveConfirm(true);
              }}
              className="w-full min-h-[52px] flex items-center gap-3 text-left text-[15px] font-medium text-[#0D2137] disabled:opacity-50 cursor-pointer"
            >
              <Award className="w-5 h-5 text-[#5E7279] shrink-0" />
              <span>Waive dues</span>
            </button>
          )}
          {canLocker && !isArchived && (
            <button
              type="button"
              disabled={isOffline}
              onClick={() => {
                setShowActionsSheet(false);
                if (detail.locker) {
                  void handleReleaseLocker();
                } else {
                  setShowLockerModal(true);
                }
              }}
              className="w-full min-h-[52px] flex items-center gap-3 text-left text-[15px] font-medium text-[#0D2137] disabled:opacity-50 cursor-pointer"
            >
              <KeyRound className="w-5 h-5 text-[#5E7279] shrink-0" />
              <span>{detail.locker ? "Release locker" : "Assign locker"}</span>
            </button>
          )}

          {/* Owner / Manager gated items: shown disabled with reason so nobody wonders where they went */}
          <button
            type="button"
            disabled={!canRefund || isOffline || isArchived}
            onClick={() => {
              setShowActionsSheet(false);
              setShowOwnerPinModal(true);
            }}
            className="w-full min-h-[52px] flex items-center gap-3 text-left text-[15px] font-medium text-[#0D2137] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <ShieldAlert className="w-5 h-5 text-[#5E7279] shrink-0" />
            <span>
              Issue refund
              {!canRefund && (
                <span className="block text-[12px] text-[#5E7279] font-normal">
                  Owner or manager only
                </span>
              )}
            </span>
          </button>

          <button
            type="button"
            disabled={!canAdmit || isOffline || isArchived}
            onClick={() => {
              setShowActionsSheet(false);
              if (isBlockedStudent) {
                void handleToggleBlockMember();
              } else {
                setShowBlockDrawer(true);
              }
            }}
            className="w-full min-h-[52px] flex items-center gap-3 text-left text-[15px] font-medium text-[#0D2137] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <Lock className="w-5 h-5 text-[#5E7279] shrink-0" />
            <span>{isBlockedStudent ? "Unblock member access" : "Block member"}</span>
          </button>

          <button
            type="button"
            disabled={isOffline}
            onClick={() => {
              setShowActionsSheet(false);
              setShowPrivacyDrawer(true);
            }}
            className="w-full min-h-[52px] flex items-center gap-3 text-left text-[15px] font-medium text-[#0D2137] disabled:opacity-50 cursor-pointer"
          >
            <ShieldAlert className="w-5 h-5 text-[#5E7279] shrink-0" />
            <span>DPDP privacy &amp; data rights</span>
          </button>

          <button
            type="button"
            disabled={!isOwner || isOffline || isArchived}
            onClick={() => {
              setShowActionsSheet(false);
              setShowArchiveConfirm(true);
            }}
            className="w-full min-h-[52px] flex items-center gap-3 text-left text-[15px] font-medium text-[#9B1C1C] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <Trash2 className="w-5 h-5 text-[#9B1C1C] shrink-0" />
            <span>
              Archive student
              {!isOwner && (
                <span className="block text-[12px] text-[#5E7279] font-normal">
                  Owner only
                </span>
              )}
            </span>
          </button>
        </div>
      </Drawer>

      {/* Action Modals */}
      {showCollectModal && (
        <CollectDuesModal
          isOpen={showCollectModal}
          onClose={() => setShowCollectModal(false)}
          student={student}
          onSubmit={async (amount, method, refId) => {
            const res = await recordPayment(student.id, amount, method, refId);
            if (!res.success) {
              showToast(res.message || "Payment failed.", "error");
              return;
            }
            await syncAllViews();
            if (res.receipt) setActiveReceipt(res.receipt);
            showToast(`Collected ${formatPaise(rupeesToPaise(amount))}`, "success");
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
              showToast(res.message || "Renewal failed.", "error");
              return;
            }
            await syncAllViews();
            if (res.receipt) setActiveReceipt(res.receipt);
            showToast("Renewed membership.", "success");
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
              showToast(res.message || "Seat transfer failed.", "error");
              return;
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
          }}
        />
      )}

      {showEditModal && (
        <EditStudentModal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          student={student}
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
              showToast(data?.error || "Update failed.", "error");
              return;
            }
            await syncAllViews();
            showToast("Student details updated.", "success", {
              label: "Undo",
              onClick: () => {
                void fetch(`/api/students/${encodeURIComponent(student.id)}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(before),
                }).then(() => syncAllViews());
              },
            });
          }}
        />
      )}

      {showLockerModal && (
        <AssignLockerModal
          isOpen={showLockerModal}
          onClose={() => setShowLockerModal(false)}
          availableLockers={availableLockers}
          onAssign={async (lockerId) => {
            const res = await fetch("/api/lockers", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                lockerId,
                action: "ASSIGN",
                studentId: student.id,
              }),
            });
            if (!res.ok) {
              showToast("Locker assignment failed.", "error");
              return;
            }
            await syncAllViews();
            showToast("Locker assigned.", "success");
          }}
        />
      )}

      <Drawer
        isOpen={showWaiveConfirm}
        onClose={() => setShowWaiveConfirm(false)}
        title="Waive Pending Dues"
        subtitle={`Amount: ${formatPaise(duePaise)}`}
      >
        <div className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Waiver Reason
            </label>
            <input
              type="text"
              value={waiveReason}
              onChange={(e) => setWaiveReason(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowWaiveConfirm(false)}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleWaiveDues()}
              className="min-h-[44px] px-4 rounded-xl bg-amber-600 text-white font-semibold cursor-pointer"
            >
              Confirm Waiver
            </button>
          </div>
        </div>
      </Drawer>

      <Drawer
        isOpen={showArchiveConfirm}
        onClose={() => setShowArchiveConfirm(false)}
        title={`Archive ${student.fullName}?`}
        subtitle="They will be removed from active lists. Payment history stays."
      >
        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => setShowArchiveConfirm(false)}
            className="min-h-[48px] rounded-xl bg-[#F5F8F8] font-bold text-sm text-[#0D2137] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleArchiveToggle(false)}
            className="min-h-[48px] rounded-xl bg-[#9B1C1C] text-white font-bold text-sm cursor-pointer"
          >
            Archive
          </button>
        </div>
      </Drawer>

      <Drawer
        isOpen={showBlockDrawer}
        onClose={() => setShowBlockDrawer(false)}
        title={`Block ${student.fullName}?`}
        subtitle="Member will be denied attendance scan & check-in until unblocked."
      >
        <div className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Recorded Reason (required)
            </label>
            <input
              type="text"
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="e.g. Library policy violation / damage dispute"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setShowBlockDrawer(false)}
              className="min-h-[44px] rounded-xl border border-slate-200 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={privacyBusy || !blockReason.trim()}
              onClick={() => void handleToggleBlockMember()}
              className="min-h-[44px] rounded-xl bg-[#9B1C1C] text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {privacyBusy ? "Blocking..." : "Block Member"}
            </button>
          </div>
        </div>
      </Drawer>

      <Drawer
        isOpen={showPrivacyDrawer}
        onClose={() => setShowPrivacyDrawer(false)}
        title="DPDP Data Rights"
        subtitle={`${student.fullName} (${student.studentCode})`}
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-600 leading-relaxed">
            Export personal profile, receipts, attendance, and consent history under DPDP Rules, or anonymize PII while retaining financial audit receipts.
          </p>
          {canUnmask && (
            <button
              type="button"
              disabled={privacyBusy}
              onClick={() => void handleExportDpdpJson()}
              className="w-full min-h-[44px] rounded-xl border border-[#00A896] text-[#00877A] bg-[#E6F7F5] font-semibold cursor-pointer"
            >
              Download DPDP JSON Export
            </button>
          )}
          {(isOwner || currentRole === "LIBRARY_MANAGER") && (
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Erasure Reason
                </label>
                <input
                  type="text"
                  value={erasureReason}
                  onChange={(e) => setErasureReason(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
                />
              </div>
              <button
                type="button"
                disabled={privacyBusy}
                onClick={() => void handleEraseDpdpPii()}
                className="w-full min-h-[44px] rounded-xl bg-[#9B1C1C] text-white font-semibold disabled:opacity-50 cursor-pointer"
              >
                {privacyBusy ? "Processing..." : "Erase Personal Data (Keep Receipts)"}
              </button>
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
        )}) for ${student.fullName}`}
        onApproved={handleRefundWithPin}
      />
    </div>
  );
}
