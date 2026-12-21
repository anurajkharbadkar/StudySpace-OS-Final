"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  RefreshCw,
  Upload,
  UserPlus,
  XCircle,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { BulkImportModal } from "@/components/students/BulkImportModal";
import { formatPaise } from "@/lib/money";
import type { PaymentMethod } from "@/types";

interface PendingAdmissionItem {
  studentId: string;
  studentCode: string;
  fullName: string;
  phoneMasked: string;
  branchId: string | null;
  planName: string;
  shiftName: string;
  seatCode: string;
  feePaise: number;
  paymentOption: "PAY_AT_DESK" | "UPI_QR" | "ONLINE_GATEWAY" | string;
  utrSubmitted: string | null;
  pendingSubmittedAt: string;
  pendingExpiresAt: string | null;
  remainingMinutes: number | null;
  isExpired: boolean;
}

export default function AdmissionsQueuePage() {
  const router = useRouter();
  const {
    currentTenantId,
    currentBranchId,
    currentRole,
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
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [paymentMethodByStudent, setPaymentMethodByStudent] = useState<
    Record<string, PaymentMethod>
  >({});
  const [refIdByStudent, setRefIdByStudent] = useState<Record<string, string>>(
    {}
  );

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

  useEffect(() => {
    void fetchPending();
  }, [fetchPending]);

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

      const res = await fetch("/api/admissions/pending", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: item.studentId,
          action,
          ...(action === "APPROVE" ? { paymentMethod: selectedMethod, refId } : {}),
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
    } finally {
      setBusyId(null);
    }
  };

  const expiringSoonCount = pending.filter(
    (p) => p.remainingMinutes !== null && p.remainingMinutes <= 360
  ).length;
  const upiPendingCount = pending.filter((p) => p.paymentOption === "UPI_QR").length;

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
            href: "/admissions/new",
            hidden: showBulkImport,
          }
        : null,
    },
    [canAdmit, canExportCsv, showBulkImport, fetchPending]
  );

  const desktopOverflowItems: PageHeaderOverflowItem[] = [
    {
      id: "quick-walkin",
      label: "Quick Walk-In",
      icon: UserPlus,
      onClick: () => router.push("/admissions/new?mode=quick"),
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
  ];

  return (
    <div className="space-y-2.5 lg:space-y-4">
      <PageHeader
        title="Admissions & Approvals"
        subtitle="Verify self-registration payments, release expired holds, or start a walk-in admission."
        hideOnMobile
        overflowItems={desktopOverflowItems}
        actions={
          <Link
            href="/admissions/new"
            className={buttonClasses({ variant: "primary" })}
          >
            <UserPlus className="w-4 h-4" />
            <span>New Admission</span>
          </Link>
        }
      />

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

      <div className="flex items-center justify-between gap-2">
        <h2 className="text-row sm:text-section font-semibold text-fg min-w-0">
          Pending Online &amp; Pay-at-Desk Approvals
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
            <Link
              href="/admissions/new?mode=quick"
              className={buttonClasses({ variant: "secondary" })}
            >
              Quick Walk-In
            </Link>
            <Link
              href="/admissions/new"
              className={buttonClasses({ variant: "primary" })}
            >
              New Admission
            </Link>
          </div>
        </Section>
      ) : (
        <Section variant="list" className="divide-y divide-line overflow-hidden">
          {pending.map((item) => {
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

            return (
              <div key={item.studentId} className="p-3 sm:p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <Link
                        href={`/students/${encodeURIComponent(item.studentId)}`}
                        className="text-secondary sm:text-sm font-semibold text-fg hover:text-accent hover:underline"
                      >
                        {item.fullName}
                      </Link>
                      <span className="font-mono text-caption text-fg-3">
                        {item.studentCode}
                      </span>
                      <Badge variant={item.isExpired ? "overdue" : "expiring"} dot>
                        {remainingLabel}
                      </Badge>
                    </div>
                    <p className="text-caption text-fg-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span>{item.planName}</span>
                      <span aria-hidden="true" className="text-fg-3">/</span>
                      <span>{item.shiftName}</span>
                      <span aria-hidden="true" className="text-fg-3">/</span>
                      <span>
                        Seat{" "}
                        <span className="font-mono font-semibold text-fg">
                          {item.seatCode}
                        </span>
                      </span>
                      <span aria-hidden="true" className="text-fg-3">/</span>
                      <span className="tabular-nums">{item.phoneMasked}</span>
                    </p>
                  </div>

                  <div className="text-right tabular-nums shrink-0">
                    <p className="text-secondary sm:text-sm font-semibold text-fg">
                      {formatPaise(item.feePaise)}
                    </p>
                    <p className="text-overline sm:text-caption text-fg-3">
                      {item.paymentOption.replace(/_/g, " ")}
                    </p>
                  </div>
                </div>

                {item.utrSubmitted && (
                  <p className="text-caption text-fg-2 bg-sunken border border-line rounded-control px-2.5 py-1 inline-block max-w-full truncate">
                    Submitted UTR: <span className="font-mono font-semibold text-fg">{item.utrSubmitted}</span>
                  </p>
                )}

                <div className="grid grid-cols-[112px_minmax(0,1fr)] sm:flex sm:flex-wrap items-center gap-2 pt-0.5">
                  <Dropdown
                    triggerVariant="field"
                    size="sm"
                    ariaLabel={`Payment mode for ${item.fullName}`}
                    fullWidth
                    wrapperClassName="w-full sm:w-32"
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
                    className="w-full sm:w-44 min-w-0 min-h-9 px-2.5 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-caption outline-none focus:border-accent"
                  />
                  <div className="col-span-2 flex flex-wrap items-center gap-1.5 sm:contents">
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={busyId === item.studentId}
                      onClick={() => void runAction(item, "APPROVE")}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve &amp; Collect</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busyId === item.studentId}
                      onClick={() => void runAction(item, "EXTEND")}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>+24h Hold</span>
                    </Button>
                    <Button
                      variant="danger-outline"
                      size="sm"
                      disabled={busyId === item.studentId}
                      onClick={() => void runAction(item, "REJECT")}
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
    </div>
  );
}
