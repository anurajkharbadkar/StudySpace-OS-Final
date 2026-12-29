"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  RefreshCw,
  Send,
  Upload,
  User,
  UserPlus,
  XCircle,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { Dropdown } from "@/components/ui/Dropdown";
import { FilterChips, type FilterChipOption } from "@/components/ui/FilterChips";
import { GuidingDot } from "@/components/ui/GuidingDot";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { BulkImportModal } from "@/components/students/BulkImportModal";
import {
  AdmissionActionMenu,
  AdmissionOptionsSheet,
} from "@/components/admissions/AdmissionActionMenu";
import { SelfAdmissionShareDrawer } from "@/components/admissions/SelfAdmissionShareDrawer";
import { useActionGuide } from "@/lib/hooks/useActionGuide";
import { formatPaise, paiseToRupees, rupeesToPaise } from "@/lib/money";
import type { PaymentMethod } from "@/types";

interface PendingDocumentPreview {
  id: string;
  kind: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
}

interface PendingAdmissionItem {
  studentId: string;
  studentCode: string;
  fullName: string;
  phone?: string;
  phoneMasked: string;
  email?: string;
  avatarUrl?: string | null;
  emergencyContact?: string;
  examTarget?: string;
  kycDocType?: string;
  kycDocNumber?: string;
  documents?: PendingDocumentPreview[];
  dateOfBirth?: string;
  gender?: string;
  address?: string;
  guardianName?: string;
  guardianPhone?: string;
  isMinor?: boolean;
  notes?: string;
  branchId: string | null;
  planId?: string;
  planName: string;
  planSeatType?: "RESERVED" | "ROTATIONAL" | string;
  shiftId?: string;
  shiftName: string;
  seatId?: string;
  seatCode: string;
  startDate?: string;
  endDate?: string;
  feePaise: number;
  depositPaise?: number;
  paymentOption: "PAY_AT_DESK" | "UPI_QR" | "ONLINE_GATEWAY" | string;
  utrSubmitted: string | null;
  pendingSubmittedAt: string;
  pendingExpiresAt: string | null;
  remainingMinutes: number | null;
  isExpired: boolean;
}

function formatPaymentChannelLabel(option: string): string {
  switch (option) {
    case "PAY_AT_DESK":
      return "Pay at desk";
    case "UPI_QR":
      return "UPI QR";
    case "ONLINE_GATEWAY":
      return "Online";
    default:
      return option.replace(/_/g, " ");
  }
}

type QueueFilter = "ALL" | "EXPIRING" | "UPI";

export default function AdmissionsQueuePage() {
  const router = useRouter();
  const {
    currentTenantId,
    currentBranchId,
    currentRole,
    seats,
    getSeatForShift,
    shiftsEnabled,
    sessionUser,
    isAuthReady,
    hasUserPermission,
    retryHydration,
    showToast,
  } = useStudySpace();

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const canAdmit = hasUserPermission("ADMISSION_CREATE");
  const canExportCsv = hasUserPermission("CSV_EXPORT");

  const [pending, setPending] = useState<PendingAdmissionItem[]>([]);
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("ALL");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [showShareLinkDrawer, setShowShareLinkDrawer] = useState(false);
  const [showAdmissionSheet, setShowAdmissionSheet] = useState(false);
  const [reviewItem, setReviewItem] = useState<PendingAdmissionItem | null>(null);
  const [collectedRupeesByStudent, setCollectedRupeesByStudent] = useState<
    Record<string, string>
  >({});
  const [paymentMethodByStudent, setPaymentMethodByStudent] = useState<
    Record<string, PaymentMethod>
  >({});
  const [refIdByStudent, setRefIdByStudent] = useState<Record<string, string>>(
    {}
  );
  const [assignedSeatIdByStudent, setAssignedSeatIdByStudent] = useState<
    Record<string, string>
  >({});

  const fetchPending = useCallback(async () => {
    if (!canAdmit) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const qs =
        currentBranchId && currentBranchId !== "ALL"
          ? `?branchId=${encodeURIComponent(currentBranchId)}`
          : "";
      const res = await fetch(`/api/admissions/pending${qs}`, {
        cache: "no-store",
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        pending?: PendingAdmissionItem[];
      } | null;
      if (res.ok && json?.success) {
        setPending(json.pending || []);
      }
    } finally {
      setLoading(false);
    }
  }, [canAdmit, currentBranchId]);

  const reviewNeedsSeatGuide = Boolean(
    reviewItem &&
      reviewItem.planSeatType !== "ROTATIONAL" &&
      reviewItem.seatCode !== "FLEX" &&
      (!reviewItem.seatCode || reviewItem.seatCode === "TBD") &&
      !assignedSeatIdByStudent[reviewItem.studentId]
  );

  const seatPickerGuide = useActionGuide<HTMLDivElement>({
    active: reviewNeedsSeatGuide,
    autoFocus: true,
    delayMs: 180,
  });

  useEffect(() => {
    void fetchPending();
  }, [fetchPending]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const f = (new URLSearchParams(window.location.search).get("filter") || "").toUpperCase();
    if (f === "EXPIRING" || f === "UPI") {
      setQueueFilter(f);
    }
  }, []);

  if (isPlatformAdmin) {
    return (
      <AccessRestrictedCard
        title="Platform Admin Console Scope"
        description="Pending self-admissions belong to individual library tenants."
        backHref="/admin"
        backLabel="Open Platform Console"
      />
    );
  }

  if (authReady && !canAdmit) {
    return (
      <AccessRestrictedCard
        title="Admissions Access Restricted"
        description="You need Admission permission to review pending self-registrations."
      />
    );
  }

  const runAction = async (
    item: PendingAdmissionItem,
    action: "APPROVE" | "EXTEND" | "REJECT"
  ) => {
    setBusyId(item.studentId);
    try {
      const selectedMethod =
        paymentMethodByStudent[item.studentId] ||
        (item.paymentOption === "UPI_QR" ? "UPI" : "CASH");
      const refId =
        refIdByStudent[item.studentId]?.trim() ||
        item.utrSubmitted ||
        undefined;
      const customFeeStr = collectedRupeesByStudent[item.studentId];
      const feeCollectedPaise =
        customFeeStr !== undefined && customFeeStr.trim() !== ""
          ? rupeesToPaise(Math.max(0, Number(customFeeStr) || 0))
          : item.feePaise;
      const assignedSeatId = assignedSeatIdByStudent[item.studentId]?.trim() || undefined;

      const res = await fetch("/api/admissions/pending", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: item.studentId,
          action,
          ...(action === "APPROVE"
            ? {
                paymentMethod: selectedMethod,
                refId,
                feeCollectedPaise,
                ...(assignedSeatId ? { seatId: assignedSeatId } : {}),
              }
            : {}),
          ...(action === "EXTEND" ? { extendHours: 24 } : {}),
          ...(action === "REJECT" ? { reason: "Cancelled from admissions queue" } : {}),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        receiptNo?: string;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        showToast(json?.error || "Could not update pending admission.", "error");
        return;
      }
      if (action === "APPROVE") {
        showToast(
          `Approved ${item.fullName}${json.receiptNo ? ` (Receipt ${json.receiptNo})` : ""}`,
          "success"
        );
      } else if (action === "EXTEND") {
        showToast(`Extended hold for ${item.fullName} by 24 hours.`, "success");
      } else {
        showToast(`Rejected ${item.fullName} and released seat hold.`, "info");
      }
      await fetchPending();
      await retryHydration();
      setReviewItem(null);
    } finally {
      setBusyId(null);
    }
  };

  const getAvailableSeatsForPending = (item: PendingAdmissionItem) => {
    const planType =
      item.planSeatType === "ROTATIONAL" || item.planSeatType === "RESERVED"
        ? item.planSeatType
        : undefined;
    return seats
      .filter(
        (s) =>
          s.isActive !== false &&
          (!item.branchId || !s.branchId || s.branchId === item.branchId) &&
          (!planType || s.type === planType)
      )
      .map((s) => getSeatForShift(s, item.shiftId || undefined))
      .filter((s) => s.status === "AVAILABLE")
      .sort((a, b) => a.floor - b.floor || a.seatCode.localeCompare(b.seatCode));
  };

  const expiringSoonCount = pending.filter(
    (p) => p.remainingMinutes !== null && p.remainingMinutes <= 360
  ).length;
  const upiPendingCount = pending.filter((p) => p.paymentOption === "UPI_QR").length;
  const filteredPending = pending.filter((p) => {
    if (queueFilter === "EXPIRING") {
      return p.remainingMinutes !== null && p.remainingMinutes <= 360;
    }
    if (queueFilter === "UPI") {
      return p.paymentOption === "UPI_QR";
    }
    return true;
  });
  const filterOptions: Array<FilterChipOption<QueueFilter>> = [
    { value: "ALL", label: "All", count: pending.length },
    { value: "EXPIRING", label: "Expiring <6h", count: expiringSoonCount, dotTone: "amber" },
    { value: "UPI", label: "UPI verify", count: upiPendingCount, dotTone: "teal" },
  ];

  useRegisterMobileActions(
    {
      hideMobileSearch: true,
      menuItems: [
        {
          id: "quick-walkin",
          label: "Quick Walk-In",
          icon: UserPlus,
          onClick: () => router.push("/admissions/new?mode=quick"),
        },
        {
          id: "send-self-join-link",
          label: "Send Self-Join Link",
          icon: Send,
          onClick: () => setShowShareLinkDrawer(true),
        },
        ...(canExportCsv
          ? [
              {
                id: "import-csv",
                label: "Import Students CSV",
                icon: Upload,
                onClick: () => setShowBulkImport(true),
              },
            ]
          : []),
        {
          id: "refresh-admissions",
          label: "Refresh",
          icon: RefreshCw,
          onClick: () => void fetchPending(),
        },
      ],
      fab: canAdmit
        ? {
            label: "New Admission",
            onClick: () => setShowAdmissionSheet(true),
            hidden: showBulkImport || showShareLinkDrawer || showAdmissionSheet || Boolean(reviewItem),
          }
        : null,
    },
    [canAdmit, canExportCsv, showBulkImport, showShareLinkDrawer, showAdmissionSheet, Boolean(reviewItem), fetchPending]
  );

  const desktopOverflowItems: PageHeaderOverflowItem[] = [
    ...(canExportCsv
      ? [
          {
            id: "import-csv",
            label: "Import Students CSV",
            icon: Upload,
            onClick: () => setShowBulkImport(true),
          },
        ]
      : []),
    {
      id: "refresh-admissions",
      label: "Refresh",
      icon: RefreshCw,
      onClick: () => void fetchPending(),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-5">
      <div data-guide="admissions-header">
      <PageHeader
        title="Admissions"
        subtitle="Review submitted self-join applications, accept fees, and confirm admissions."
        hideOnMobile
        overflowItems={desktopOverflowItems}
        actions={
          <AdmissionActionMenu
            onSendSelfJoinLink={() => setShowShareLinkDrawer(true)}
          />
        }
      />
      </div>

      <div data-guide="admissions-summary">
      <SummaryStrip
        mainValue={pending.length}
        mainLabel="Pending admissions"
        secondary={[
          {
            label: "expiring <6h",
            value: expiringSoonCount,
            tone: expiringSoonCount > 0 ? "warn" : "default",
          },
          {
            label: "UPI verify",
            value: upiPendingCount,
            tone: upiPendingCount > 0 ? "warn" : "default",
          },
        ]}
        desktopItems={[
          { label: "Pending Queue", value: pending.length },
          {
            label: "Expiring Within 6h",
            value: expiringSoonCount,
            tone: expiringSoonCount > 0 ? "warn" : "default",
          },
          {
            label: "UPI Verification",
            value: upiPendingCount,
            tone: upiPendingCount > 0 ? "warn" : "default",
          },
        ]}
      />
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-row sm:text-section font-semibold text-fg min-w-0">
            Pending approvals
          </h2>
          <Button
            variant="secondary"
            size="sm"
            className="shrink-0"
            onClick={() => void fetchPending()}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </Button>
        </div>

        {pending.length > 0 && (
          <FilterChips
            ariaLabel="Filter pending admissions"
            options={filterOptions}
            value={queueFilter}
            onChange={setQueueFilter}
          />
        )}
      </div>

      {loading ? (
        <div className="space-y-2 animate-pulse">
          <div className="h-24 bg-sunken rounded-container" />
          <div className="h-24 bg-sunken rounded-container" />
        </div>
      ) : pending.length === 0 ? (
        <Section variant="card" className="text-center py-10 space-y-3">
          <p className="text-sm font-semibold text-fg">
            No pending self-admissions right now
          </p>
          <p className="text-caption text-fg-3 max-w-md mx-auto">
            Students who register from your public branch showcase with Pay-at-Desk or UPI QR appear here with a temporary seat hold.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShowShareLinkDrawer(true)}
            >
              <Send className="w-4 h-4 text-accent" />
              <span>Send Self-Join Link</span>
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => router.push("/admissions/new")}
            >
              <UserPlus className="w-4 h-4" />
              <span>New Admission</span>
            </Button>
          </div>
        </Section>
      ) : filteredPending.length === 0 ? (
        <Section variant="card" className="text-center py-8 space-y-2.5">
          <p className="text-secondary font-semibold text-fg">
            No matching requests in this filter
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setQueueFilter("ALL")}
          >
            Show all ({pending.length})
          </Button>
        </Section>
      ) : (
        <Section variant="list" className="divide-y divide-line overflow-hidden">
          {filteredPending.map((item) => {
            const methodValue =
              paymentMethodByStudent[item.studentId] ||
              (item.paymentOption === "UPI_QR" ? "UPI" : "CASH");
            const refValue =
              refIdByStudent[item.studentId] ?? item.utrSubmitted ?? "";
            const remainingLabel =
              item.remainingMinutes === null
                ? "Hold active"
                : item.remainingMinutes <= 0
                ? "Hold expired"
                : item.remainingMinutes >= 60
                ? `${Math.floor(item.remainingMinutes / 60)}h ${item.remainingMinutes % 60}m left`
                : `${item.remainingMinutes}m left`;

            const isFloatingPlan =
              item.planSeatType === "ROTATIONAL" || item.seatCode === "FLEX";
            const needsSeatAssignment =
              !isFloatingPlan && (!item.seatCode || item.seatCode === "TBD");
            const availableSeatOptions = needsSeatAssignment
              ? getAvailableSeatsForPending(item)
              : [];
            const selectedSeatOverride =
              assignedSeatIdByStudent[item.studentId] ?? "";

            return (
              <div key={item.studentId} className="p-3.5 sm:p-4 space-y-3 bg-surface">
                {/* Identity & Fee Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        onClick={() => setReviewItem(item)}
                        className="!h-auto !min-h-0 !p-0 !text-row !font-semibold !text-fg hover:!text-accent text-left"
                      >
                        {item.fullName}
                      </Button>
                      <span className="font-mono text-caption text-fg-3 shrink-0">
                        {item.studentCode}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-fg-2">
                      <span>{item.planName}</span>
                      {shiftsEnabled && item.shiftName && (
                        <>
                          <span aria-hidden="true" className="w-1 h-1 rounded-full bg-fg-3/50 shrink-0" />
                          <span>{item.shiftName}</span>
                        </>
                      )}
                      <span aria-hidden="true" className="w-1 h-1 rounded-full bg-fg-3/50 shrink-0" />
                      <span className="tabular-nums text-fg-3">{item.phone || item.phoneMasked}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {isFloatingPlan ? (
                        <Badge variant="neutral">Open Seating</Badge>
                      ) : needsSeatAssignment ? (
                        <Badge variant="expiring">Seat not selected</Badge>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-tag bg-sunken border border-line text-caption font-mono font-semibold text-fg">
                          Seat {item.seatCode}
                        </span>
                      )}
                      <Badge variant="neutral">
                        {formatPaymentChannelLabel(item.paymentOption)}
                      </Badge>
                      {item.documents && item.documents.length > 0 && (
                        <Badge variant="active">ID Attached</Badge>
                      )}
                      {item.avatarUrl && (
                        <Badge variant="neutral">Photo</Badge>
                      )}
                    </div>
                  </div>

                  <div className="text-right tabular-nums shrink-0 flex flex-col items-end gap-1.5">
                    <p className="text-row sm:text-section font-semibold text-fg">
                      {formatPaise(item.feePaise)}
                    </p>
                    <Badge variant={item.isExpired ? "overdue" : "expiring"} dot>
                      {remainingLabel}
                    </Badge>
                  </div>
                </div>

                {item.utrSubmitted && (
                  <p className="text-caption text-fg-2 bg-accent-soft/70 border border-accent/20 rounded-control px-3 py-1.5 truncate">
                    Submitted UTR:{" "}
                    <span className="font-mono font-semibold text-fg">
                      {item.utrSubmitted}
                    </span>
                  </p>
                )}

                {/* Managed Settlement & Decision Tray */}
                <div className="rounded-control bg-sunken/75 border border-line/80 p-2.5 sm:p-3 flex flex-col lg:flex-row lg:items-center gap-2.5">
                  <div className="grid grid-cols-[108px_minmax(0,1fr)] sm:flex sm:flex-wrap sm:items-center gap-2 flex-1 min-w-0">
                    <Dropdown
                      triggerVariant="field"
                      size="sm"
                      ariaLabel={`Payment mode for ${item.fullName}`}
                      fullWidth
                      wrapperClassName="w-full sm:w-32 shrink-0"
                      value={methodValue}
                      onChange={(next) =>
                        setPaymentMethodByStudent((prev) => ({
                          ...prev,
                          [item.studentId]: next as PaymentMethod,
                        }))
                      }
                      options={[
                        { value: "CASH", label: "Cash" },
                        { value: "UPI", label: "UPI" },
                        { value: "CARD", label: "Card" },
                        { value: "BANK_TRANSFER", label: "Bank Transfer" },
                      ]}
                    />
                    <input
                      type="text"
                      value={refValue}
                      onChange={(e) =>
                        setRefIdByStudent((prev) => ({
                          ...prev,
                          [item.studentId]: e.target.value,
                        }))
                      }
                      placeholder="UTR / Receipt Ref"
                      aria-label={`UTR or receipt reference for ${item.fullName}`}
                      className="w-full sm:max-w-44 min-w-0 min-h-9 px-2.5 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-caption outline-none focus:border-accent"
                    />
                    {needsSeatAssignment && (
                      <Dropdown
                        triggerVariant="field"
                        size="sm"
                        ariaLabel={`Assign seat for ${item.fullName}`}
                        fullWidth
                        wrapperClassName="col-span-2 sm:col-span-1 w-full sm:w-44 shrink-0"
                        value={selectedSeatOverride}
                        onChange={(nextSeatId) =>
                          setAssignedSeatIdByStudent((prev) => ({
                            ...prev,
                            [item.studentId]: nextSeatId,
                          }))
                        }
                        options={[
                          {
                            value: "",
                            label:
                              availableSeatOptions.length > 0
                                ? "Assign seat (optional)"
                                : "No vacant seats",
                          },
                          ...availableSeatOptions.map((s) => ({
                            value: s.id,
                            label: `${s.seatCode} (Floor ${s.floor})`,
                          })),
                        ]}
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setReviewItem(item)}
                      className="col-span-2 sm:col-span-1 !bg-surface !border !border-line hover:!bg-sunken"
                    >
                      <Eye className="w-3.5 h-3.5 text-accent" />
                      <span>Review Form</span>
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={busyId === item.studentId}
                      onClick={() => void runAction(item, "APPROVE")}
                      className="col-span-2 sm:col-span-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve &amp; Collect</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busyId === item.studentId}
                      onClick={() => void runAction(item, "EXTEND")}
                      className="w-full sm:w-auto !bg-surface !border !border-line hover:!bg-sunken"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>+24h Hold</span>
                    </Button>
                    <Button
                      variant="danger-outline"
                      size="sm"
                      disabled={busyId === item.studentId}
                      onClick={() => void runAction(item, "REJECT")}
                      className="w-full sm:w-auto"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </Section>
      )}

      <BulkImportModal
        isOpen={showBulkImport}
        onClose={() => setShowBulkImport(false)}
        tenantId={currentTenantId}
        userRole={currentRole}
        onImported={(count) => {
          showToast(`Successfully imported ${count} students into registry.`, "success");
          void fetchPending();
          void retryHydration();
        }}
      />

      <SelfAdmissionShareDrawer
        isOpen={showShareLinkDrawer}
        onClose={() => setShowShareLinkDrawer(false)}
      />

      <AdmissionOptionsSheet
        isOpen={showAdmissionSheet}
        onClose={() => setShowAdmissionSheet(false)}
        onSendSelfJoinLink={() => setShowShareLinkDrawer(true)}
      />

      {/* Full Self-Admission Form Review & Fee Acceptance Drawer */}
      <Drawer
        isOpen={Boolean(reviewItem)}
        onClose={() => setReviewItem(null)}
        title="Review Self-Admission Form"
        subtitle={
          reviewItem
            ? `${reviewItem.fullName} — ${reviewItem.studentCode}`
            : undefined
        }
        footer={
          reviewItem ? (
            <div className="space-y-2">
              <Button
                variant="primary"
                size="lg"
                disabled={busyId === reviewItem.studentId}
                onClick={() => void runAction(reviewItem, "APPROVE")}
                className="w-full"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Accept Fees &amp; Confirm Admission</span>
              </Button>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busyId === reviewItem.studentId}
                  onClick={() => void runAction(reviewItem, "EXTEND")}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>+24h Hold</span>
                </Button>
                <Button
                  variant="danger-outline"
                  size="sm"
                  disabled={busyId === reviewItem.studentId}
                  onClick={() => void runAction(reviewItem, "REJECT")}
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Reject</span>
                </Button>
              </div>
            </div>
          ) : undefined
        }
      >
        {reviewItem && (
          <div className="space-y-4 text-caption">
            {/* Applicant Identity Header */}
            <div className="flex items-center gap-3 p-3.5 rounded-control bg-sunken border border-line">
              {reviewItem.avatarUrl ? (
                <img
                  src={reviewItem.avatarUrl}
                  alt={reviewItem.fullName}
                  className="w-12 h-12 rounded-full object-cover border border-line shrink-0"
                />
              ) : (
                <span className="w-12 h-12 rounded-full bg-surface border border-line flex items-center justify-center text-fg-3 shrink-0">
                  <User className="w-5 h-5" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-fg truncate">
                  {reviewItem.fullName}
                </p>
                <p className="text-fg-2 tabular-nums">
                  {reviewItem.phone || reviewItem.phoneMasked}
                  {reviewItem.email ? ` | ${reviewItem.email}` : ""}
                </p>
                {reviewItem.examTarget && (
                  <p className="text-accent font-medium mt-0.5 truncate">
                    {reviewItem.examTarget}
                  </p>
                )}
              </div>
            </div>

            {/* Filled Form Details */}
            <div className="rounded-control border border-line bg-surface divide-y divide-line">
              <div className="px-3.5 py-2.5 flex justify-between gap-3">
                <span className="text-fg-3">Emergency / Guardian Phone</span>
                <span className="font-medium text-fg tabular-nums text-right">
                  {reviewItem.emergencyContact || "Not provided"}
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex justify-between gap-3">
                <span className="text-fg-3">KYC Document</span>
                <span className="font-medium text-fg text-right">
                  {reviewItem.kycDocType || "—"}
                  {reviewItem.kycDocNumber ? ` (${reviewItem.kycDocNumber})` : ""}
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex justify-between gap-3">
                <span className="text-fg-3">DOB / Gender</span>
                <span className="font-medium text-fg tabular-nums text-right">
                  {[reviewItem.dateOfBirth, reviewItem.gender]
                    .filter(Boolean)
                    .join(" / ") || "Not provided"}
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex justify-between gap-3">
                <span className="text-fg-3">Address</span>
                <span className="font-medium text-fg text-right">
                  {reviewItem.address || "Not provided"}
                </span>
              </div>
              {reviewItem.isMinor && (
                <div className="px-3.5 py-2.5 flex justify-between gap-3 bg-warn-bg/50">
                  <span className="text-warn font-medium">Minor Guardian</span>
                  <span className="font-medium text-fg text-right">
                    {reviewItem.guardianName} ({reviewItem.guardianPhone})
                  </span>
                </div>
              )}
              {reviewItem.documents && reviewItem.documents.length > 0 && (
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-fg-3">Uploaded ID Proof</span>
                  <div className="flex flex-wrap gap-2 justify-end">
                    {reviewItem.documents.map((doc) => (
                      <a
                        key={doc.id}
                        href={doc.dataUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-accent font-semibold hover:underline"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{doc.fileName}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
              {reviewItem.notes && (
                <div className="px-3.5 py-2.5 space-y-1">
                  <span className="text-fg-3 block">Applicant Notes</span>
                  <p className="text-fg">{reviewItem.notes}</p>
                </div>
              )}
            </div>

            {/* Selected Plan, Shift & Seat Summary */}
            <div className="p-3.5 rounded-control bg-sunken border border-line space-y-1.5">
              <div className="flex justify-between">
                <span className="text-fg-3">{shiftsEnabled && reviewItem.shiftName ? "Plan & Shift" : "Plan"}</span>
                <span className="font-semibold text-fg">
                  {shiftsEnabled && reviewItem.shiftName
                    ? `${reviewItem.planName} — ${reviewItem.shiftName}`
                    : reviewItem.planName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-fg-3">Selected Seat</span>
                <span className="font-mono font-semibold text-accent">
                  {reviewItem.planSeatType === "ROTATIONAL" || reviewItem.seatCode === "FLEX"
                    ? "Open Seating (Rotational)"
                    : !reviewItem.seatCode || reviewItem.seatCode === "TBD"
                    ? "Not selected (select at desk)"
                    : `Seat ${reviewItem.seatCode}`}
                </span>
              </div>
              {reviewItem.startDate && (
                <div className="flex justify-between">
                  <span className="text-fg-3">Validity</span>
                  <span className="tabular-nums text-fg">
                    {reviewItem.startDate}
                    {reviewItem.endDate ? ` to ${reviewItem.endDate}` : ""}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1.5 border-t border-line font-semibold text-sm text-fg">
                <span>Total Admission Fee</span>
                <span className="tabular-nums">{formatPaise(reviewItem.feePaise)}</span>
              </div>
            </div>

            {/* Desk Fee Acceptance & Confirmation */}
            <div className="p-3.5 rounded-control border border-line bg-surface space-y-3">
              <p className="font-semibold text-fg">
                Accept Fees &amp; Confirm Admission
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-overline text-fg-3 font-medium mb-1">
                    Amount Collected (₹)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={paiseToRupees(reviewItem.feePaise)}
                    value={
                      collectedRupeesByStudent[reviewItem.studentId] ??
                      String(paiseToRupees(reviewItem.feePaise))
                    }
                    onChange={(e) =>
                      setCollectedRupeesByStudent((prev) => ({
                        ...prev,
                        [reviewItem.studentId]: e.target.value,
                      }))
                    }
                    className="w-full min-h-10 px-2.5 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-sm outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-overline text-fg-3 font-medium mb-1">
                    Payment Mode
                  </label>
                  <Dropdown
                    triggerVariant="field"
                    size="sm"
                    fullWidth
                    value={
                      paymentMethodByStudent[reviewItem.studentId] ||
                      (reviewItem.paymentOption === "UPI_QR" ? "UPI" : "CASH")
                    }
                    onChange={(next) =>
                      setPaymentMethodByStudent((prev) => ({
                        ...prev,
                        [reviewItem.studentId]: next as PaymentMethod,
                      }))
                    }
                    options={[
                      { value: "CASH", label: "Cash" },
                      { value: "UPI", label: "UPI" },
                      { value: "CARD", label: "Card" },
                      { value: "BANK_TRANSFER", label: "Bank Transfer" },
                    ]}
                  />
                </div>
              </div>
              {reviewItem.planSeatType !== "ROTATIONAL" &&
                reviewItem.seatCode !== "FLEX" && (
                  <div
                    ref={seatPickerGuide.ref}
                    className={`relative ${
                      reviewNeedsSeatGuide || seatPickerGuide.highlighted
                        ? "p-2.5 -mx-1 rounded-control bg-warn-bg/45 ring-2 ring-warn/50 transition-all"
                        : ""
                    }`}
                  >
                    {reviewNeedsSeatGuide && (
                      <GuidingDot tone="amber" size="xs" placement="top-right" ringSurface="surface" pulse />
                    )}
                    <label className="block text-overline text-fg-3 font-medium mb-1">
                      {!reviewItem.seatCode || reviewItem.seatCode === "TBD"
                        ? "Assign Seat (while approving)"
                        : "Change Seat (optional)"}
                    </label>
                    <Dropdown
                      triggerVariant="field"
                      size="sm"
                      ariaLabel={`Assign seat in review for ${reviewItem.fullName}`}
                      fullWidth
                      value={assignedSeatIdByStudent[reviewItem.studentId] ?? ""}
                      onChange={(nextSeatId) => {
                        seatPickerGuide.dismissGuide();
                        setAssignedSeatIdByStudent((prev) => ({
                          ...prev,
                          [reviewItem.studentId]: nextSeatId,
                        }));
                      }}
                      options={[
                        {
                          value: "",
                          label:
                            !reviewItem.seatCode || reviewItem.seatCode === "TBD"
                              ? "Assign later at desk"
                              : `Keep Seat ${reviewItem.seatCode}`,
                        },
                        ...getAvailableSeatsForPending(reviewItem).map((s) => ({
                          value: s.id,
                          label: `${s.seatCode} (Floor ${s.floor})`,
                        })),
                      ]}
                    />
                  </div>
                )}

              <input
                type="text"
                value={
                  refIdByStudent[reviewItem.studentId] ??
                  reviewItem.utrSubmitted ??
                  ""
                }
                onChange={(e) =>
                  setRefIdByStudent((prev) => ({
                    ...prev,
                    [reviewItem.studentId]: e.target.value,
                  }))
                }
                placeholder="UTR / Receipt Ref (optional)"
                className="w-full min-h-10 px-2.5 rounded-control border border-line-strong bg-surface text-fg font-mono text-base sm:text-sm outline-none focus:border-accent"
              />
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
