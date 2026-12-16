"use client";

import React, { useState, useEffect } from "react";
import {
  CreditCard,
  IndianRupee,
  Lock,
  Printer,
  AlertTriangle,
  Download,
  X,
  RefreshCw,
  CheckCircle2,
  EyeOff,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { Badge } from "@/components/ui/Badge";
import { EntityCell, SeatPill, TableActionPill } from "@/components/ui/DataTable";
import { OwnerPinPromptModal } from "@/components/ui/OwnerPinPromptModal";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { RecordRow } from "@/components/ui/RecordRow";
import { Section } from "@/components/ui/Section";
import { Button, buttonClasses } from "@/components/ui/Button";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { ControlsRow } from "@/components/ui/ControlsRow";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";
import { FinanceControlsPanel } from "@/components/payments/FinanceControlsPanel";
import { useModuleSort } from "@/hooks/useModuleSort";
import { sortPayments, type PaymentSortKey } from "@/lib/domain/sorting";
import { CashDenominations, DailyClosingRecord, PaymentMethod } from "@/types";
import {
  extractTimePart,
  formatDayGroupLabel,
  formatPaymentMethodLabel,
  formatShortDate,
  formatShortDateTime,
} from "@/lib/domain/formatters";
import { formatPaise, formatWholeRupees, rupeesToPaise } from "@/lib/money";
import {
  calculateDenominationsTotalPaise,
  computeSystemCashBreakdownPaise,
  DENOMINATION_VALUES_RUPEES,
} from "@/lib/domain/daily-closing";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";

const INITIAL_DENOMINATIONS: CashDenominations = {
  d500: 0,
  d200: 0,
  d100: 0,
  d50: 0,
  d20: 0,
  d10: 0,
};

function getIstTodayDate(): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

export default function PaymentsPage() {
  const {
    payments,
    students,
    dailyClosings,
    currentTenantId,
    sessionUser,
    currentRole,
    isHydrating,
    isAuthReady,
    hydrationError,
    retryHydration,
    dailyClosingMeta,
    refreshDailyClosing,
    submitServerDailyClosing,
    todayCollectionTotalPaise,
    todayCashTotalPaise,
    todayUpiTotalPaise,
    duesOutstandingTotalPaise,
    setActiveReceipt,
    exportCsv,
    hasUserPermission,
    showToast,
  } = useStudySpace();

  const [searchQuery, setSearchQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState<"ALL" | PaymentMethod>("ALL");
  const [visibleLimit, setVisibleLimit] = useState(25);
  const [selectedClosing, setSelectedClosing] = useState<DailyClosingRecord | null>(null);

  // Daily Closing Modal state
  const [showClosingModal, setShowClosingModal] = useState(false);
  const [showOwnerPinModal, setShowOwnerPinModal] = useState(false);
  const [denominations, setDenominations] = useState<CashDenominations>(INITIAL_DENOMINATIONS);
  const [varianceReason, setVarianceReason] = useState("");
  const [closingError, setClosingError] = useState<string | null>(null);
  const [isSubmittingClosing, setIsSubmittingClosing] = useState(false);
  const [targetDate, setTargetDate] = useState<string>("");

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        setTargetDate(getIstTodayDate());
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const isBlindOperator = !hasUserPermission("DAILY_CASH_TOTAL_VIEW");
  const isBlindMode =
    targetDate && dailyClosingMeta?.date === targetDate
      ? dailyClosingMeta.blindMode && !dailyClosingMeta.alreadyClosed
      : isBlindOperator;

  const fallbackBreakdown = targetDate
    ? computeSystemCashBreakdownPaise(payments, currentTenantId, targetDate)
    : {
        cashAdmissionsPaise: 0,
        cashDuesPaise: 0,
        cashRefundsPaise: 0,
        systemCashPaise: 0,
      };
  const expectedBreakdown =
    !isBlindMode && dailyClosingMeta?.expectedSummary
      ? {
          cashAdmissionsPaise: dailyClosingMeta.expectedSummary.cashAdmissionsPaise,
          cashDuesPaise: dailyClosingMeta.expectedSummary.cashDuesPaise,
          cashRefundsPaise: dailyClosingMeta.expectedSummary.cashRefundsPaise,
          systemCashPaise: dailyClosingMeta.expectedSummary.systemCashPaise,
        }
      : fallbackBreakdown;

  const countedCashPaise = calculateDenominationsTotalPaise(denominations);
  const variancePaise = countedCashPaise - expectedBreakdown.systemCashPaise;

  const handleOpenClosingModal = () => {
    const resolvedDate = targetDate || getIstTodayDate();
    if (!targetDate) {
      setTargetDate(resolvedDate);
    }
    setDenominations(INITIAL_DENOMINATIONS);
    setVarianceReason("");
    setClosingError(null);
    setShowClosingModal(true);
    void refreshDailyClosing(resolvedDate);
  };

  const handleDenominationChange = (key: keyof CashDenominations, rawValue: string) => {
    const parsed = Number(rawValue);
    const clamped =
      Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
    setDenominations((prev) => ({
      ...prev,
      [key]: clamped,
    }));
    if (closingError) setClosingError(null);
  };

  const executeClosingSubmission = async (ownerOverrideToken?: string) => {
    setIsSubmittingClosing(true);
    try {
      const resolvedDate = targetDate || getIstTodayDate();
      const result = await submitServerDailyClosing({
        date: resolvedDate,
        denominations,
        reason: varianceReason.trim() || undefined,
        ownerOverrideToken,
      });

      if (!result.success || !result.closing) {
        if (result.requiresOwnerPin) {
          setShowOwnerPinModal(true);
          return;
        }
        setClosingError(result.error || "Failed to commit daily cash closing.");
        return;
      }

      setShowClosingModal(false);
      showToast(
        `Daily cash closing committed (${result.closing.status}) with variance ${formatPaise(
          result.closing.variancePaise ?? 0
        )}.`,
        "success"
      );
    } finally {
      setIsSubmittingClosing(false);
    }
  };

  const handleClosingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setClosingError(null);

    if (!isBlindMode && variancePaise !== 0 && varianceReason.trim().length < 10) {
      setClosingError(
        "Variance explanation of at least 10 characters is required when counted cash differs from system cash."
      );
      return;
    }

    await executeClosingSubmission();
  };

  const {
    sortKey,
    defaultKey,
    setSortKey,
    resetSort,
    stabilizeOrder,
  } = useModuleSort<PaymentSortKey>({
    moduleKey: "payments",
    userId: sessionUser?.id || currentTenantId,
  });

  const studentDuesMap = new Map<string, number>();
  for (const s of students) {
    const due =
      s.activeMembership?.balanceDuePaise ??
      rupeesToPaise(s.activeMembership?.balanceDue || 0);
    if (due > 0) studentDuesMap.set(s.id, due);
  }

  const sortedPayments = stabilizeOrder(
    sortPayments(payments, sortKey, studentDuesMap),
    (p) => p.id
  );

  // Filter payments
  const filteredPayments = sortedPayments.filter((p) => {
    const matchesSearch =
      p.receiptNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.studentPhone.includes(searchQuery);

    const matchesMethod = methodFilter === "ALL" || p.method === methodFilter;

    return matchesSearch && matchesMethod;
  });

  const canExportCsv = hasUserPermission("CSV_EXPORT");
  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";

  useRegisterMobileActions(
    {
      menuItems:
        authReady && !isPlatformAdmin && canExportCsv
          ? [
              {
                id: "export-payments-csv",
                label: "Export Payments CSV",
                icon: Download,
                onClick: () => exportCsv("payments"),
              },
            ]
          : [],
    },
    [authReady, isPlatformAdmin, canExportCsv]
  );

  if (!authReady) {
    return (
      <div
        data-testid="loading-skeleton"
        aria-busy="true"
        className="space-y-4 animate-pulse"
      >
        <div className="h-7 w-48 rounded-control bg-sunken" />
        <div className="h-24 rounded-container bg-sunken" />
        <div className="h-48 rounded-container bg-surface border border-line" />
      </div>
    );
  }

  if (isPlatformAdmin) {
    return (
      <AccessRestrictedCard
        title="Platform Admin Console Scope"
        description="Platform Admin accounts manage SaaS tenants from the Platform Console rather than an individual library branch."
        backHref="/admin"
        backLabel="Back to Platform Console"
      />
    );
  }

  const desktopOverflowItems: PageHeaderOverflowItem[] = canExportCsv
    ? [
        {
          id: "export-payments-csv",
          label: "Export Payments CSV",
          icon: Download,
          onClick: () => exportCsv("payments"),
        },
      ]
    : [];

  return (
    <div className="space-y-2.5 lg:space-y-4">
      {/* Desktop Header (Mobile uses TopNavbar ⋯ + calm closing status line below) */}
      <PageHeader
        title="Payments & Daily Closing"
        hideOnMobile
        overflowItems={desktopOverflowItems}
        actions={
          <Button onClick={handleOpenClosingModal}>
            <Lock className="w-3.5 h-3.5" />
            <span>Perform Daily Cash Closing</span>
          </Button>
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

      {/* Layer 1: Summary Strip */}
      <SummaryStrip
        mainLabel={isBlindMode ? "Blind Closing" : "Total collected"}
        mainValue={
          isBlindMode ? "Blind Mode" : formatWholeRupees(todayCollectionTotalPaise)
        }
        secondary={[
          ...(isBlindMode
            ? [{ label: "Cash hidden until closing" }]
            : [{ label: "cash", value: formatWholeRupees(todayCashTotalPaise) }]),
          { label: "UPI/bank", value: formatWholeRupees(todayUpiTotalPaise) },
          {
            label: "due",
            value: formatWholeRupees(duesOutstandingTotalPaise),
            tone: duesOutstandingTotalPaise > 0 ? "bad" : "default",
          },
        ]}
        desktopItems={[
          {
            label: "Total Collected",
            value: isBlindMode
              ? "Blind Mode"
              : formatWholeRupees(todayCollectionTotalPaise),
          },
          {
            label: "Cash Drawer",
            value: isBlindMode ? "Hidden" : formatWholeRupees(todayCashTotalPaise),
          },
          { label: "UPI / Bank", value: formatWholeRupees(todayUpiTotalPaise) },
          {
            label: "Pending Dues",
            value: formatWholeRupees(duesOutstandingTotalPaise),
            tone: duesOutstandingTotalPaise > 0 ? "bad" : "default",
          },
        ]}
        breakdownTitle="Collections Breakdown"
        breakdownRows={[
          {
            label: "Total Collected",
            value: isBlindMode ? "Blind Mode" : formatPaise(todayCollectionTotalPaise),
          },
          {
            label: "Cash Drawer",
            value: isBlindMode ? "Hidden until closing" : formatPaise(todayCashTotalPaise),
          },
          { label: "UPI / Bank", value: formatPaise(todayUpiTotalPaise) },
          {
            label: "Pending Dues",
            value: formatPaise(duesOutstandingTotalPaise),
            tone: duesOutstandingTotalPaise > 0 ? "bad" : "default",
          },
          { label: "Total Receipts", value: payments.length },
        ]}
      />

      {/* Layer 2: Allowed Blocking Alert Line (plain text with dot + link, no box) */}
      <div
        role="status"
        className="min-h-7 flex items-center justify-between gap-3 py-0.5 text-secondary"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className={`w-2 h-2 rounded-full shrink-0 ${
              dailyClosingMeta?.alreadyClosed ? "bg-ok-dot" : "bg-warn-dot"
            }`}
          />
          <span className="truncate font-medium text-fg">
            {dailyClosingMeta?.alreadyClosed ? (
              <span className="text-ok">Today&apos;s closing: done</span>
            ) : (
              <span className="text-warn">Today&apos;s closing: not done</span>
            )}
            {!dailyClosingMeta?.alreadyClosed && !isBlindMode && (
              <span className="text-fg-3 tabular-nums ml-2">
                {formatWholeRupees(expectedBreakdown.systemCashPaise)} expected
              </span>
            )}
          </span>
        </div>
        <button
          type="button"
          onClick={handleOpenClosingModal}
          className={buttonClasses({ variant: "link", size: "sm" })}
        >
          {dailyClosingMeta?.alreadyClosed ? "View closing" : "Start closing"}
        </button>
      </div>

      {/* Layer 3: Controls Row */}
      <ControlsRow
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search receipt no, name, mobile..."
        filterAriaLabel="Filter payment method"
        filterValue={methodFilter}
        onFilterChange={(next) =>
          setMethodFilter((prev) => (next === "ALL" ? "ALL" : prev === next ? "ALL" : next))
        }
        chips={[
          { value: "ALL", label: "All", count: payments.length },
          { value: "UPI", label: "UPI", count: payments.filter((p) => p.method === "UPI").length },
          { value: "CASH", label: "Cash", count: payments.filter((p) => p.method === "CASH").length },
          { value: "CARD", label: "Card", count: payments.filter((p) => p.method === "CARD").length },
          {
            value: "BANK_TRANSFER",
            label: "Bank",
            count: payments.filter((p) => p.method === "BANK_TRANSFER").length,
          },
        ]}
        resultCount={filteredPayments.length}
        resultNoun={filteredPayments.length === 1 ? "receipt" : "receipts"}
        sortValue={sortKey}
        defaultSortValue={defaultKey}
        onSortChange={setSortKey}
        onSortReset={resetSort}
        sortOptions={[
          { key: "default", label: "Newest first", description: "Grouped by day, latest time first" },
          { key: "highest_amount", label: "Highest amount" },
          { key: "mode", label: "Payment mode" },
          { key: "has_dues", label: "Has dues left" },
        ]}
      />

      {/* Loading Skeleton or Transaction List / Table */}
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
        <div className="space-y-6">
          <Section variant="list">
            {/* Mobile & Tablet Grouped 2-Line Receipt Rows (no avatars on Payments) */}
            <div className="lg:hidden">
              {filteredPayments.length === 0 ? (
                <div className="py-12 px-4 text-center text-fg-3 space-y-3">
                  <p className="text-sm font-medium text-fg">
                    No receipts match the selected filter.
                  </p>
                  {(searchQuery || methodFilter !== "ALL") && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setMethodFilter("ALL");
                      }}
                      className={buttonClasses({ variant: "link", size: "md" })}
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                (() => {
                  const sliced = filteredPayments.slice(0, visibleLimit);
                  let prevGroup = "";
                  return (
                    <>
                      {sliced.map((p) => {
                        const amtPaise =
                          p.amountPaise !== undefined
                            ? p.amountPaise
                            : rupeesToPaise(p.amount);
                        const duePaise =
                          p.balanceRemainingPaise !== undefined
                            ? p.balanceRemainingPaise
                            : rupeesToPaise(p.balanceRemaining);
                        const groupLabel =
                          sortKey === "default"
                            ? formatDayGroupLabel(p.date, targetDate)
                            : "";
                        const isNewGroup =
                          Boolean(groupLabel) && groupLabel !== prevGroup;
                        if (groupLabel) prevGroup = groupLabel;
                        const timeStr =
                          extractTimePart(p.date) ||
                          formatShortDate(p.date, targetDate);

                        return (
                          <React.Fragment key={p.id}>
                            {isNewGroup && (
                              <div className="sticky top-0 z-10 bg-page px-4 py-1.5 text-overline font-semibold uppercase tracking-[0.06em] text-fg-3 border-y border-line first:border-t-0">
                                {groupLabel}
                              </div>
                            )}
                            <RecordRow
                              showDivider={!isNewGroup}
                              title={p.studentName}
                              status={
                                duePaise > 0
                                  ? { tone: "warn", label: "Partial" }
                                  : {
                                      tone: "neutral",
                                      label: formatPaymentMethodLabel(p.method),
                                    }
                              }
                              context={
                                duePaise > 0
                                  ? [
                                      p.receiptNo,
                                      formatPaymentMethodLabel(p.method),
                                      timeStr,
                                    ]
                                  : [p.receiptNo, timeStr]
                              }
                              keyMetric={formatWholeRupees(amtPaise)}
                              keyTone="default"
                              subNote={
                                duePaise > 0
                                  ? `${formatWholeRupees(duePaise)} due`
                                  : undefined
                              }
                              onPress={() => setActiveReceipt(p)}
                              pressAriaLabel={`Open receipt ${p.receiptNo} for ${p.studentName}`}
                            />
                          </React.Fragment>
                        );
                      })}
                      {filteredPayments.length > visibleLimit && (
                        <div className="p-3 text-center border-t border-line">
                          <button
                            type="button"
                            onClick={() => setVisibleLimit((n) => n + 25)}
                            className={buttonClasses({ variant: "link", size: "md" })}
                          >
                            Load more ({filteredPayments.length - visibleLimit}{" "}
                            remaining)
                          </button>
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
                  <tr className="h-10 bg-page sticky top-0 z-20 text-overline font-semibold text-fg-3 uppercase tracking-[0.06em] border-b border-line">
                    <th className="py-2 px-4">Receipt No</th>
                    <th className="py-2 px-4">Student</th>
                    <th className="py-2 px-4">Plan &amp; Seat</th>
                    <th className="py-2 px-4">Mode &amp; Ref</th>
                    <th className="py-2 px-4 text-right">Amount</th>
                    <th className="py-2 px-4 text-right">Dues Left</th>
                    <th className="py-2 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPayments.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 px-6 text-center text-fg-3">
                        <div className="space-y-3">
                          <p className="text-sm font-medium text-fg">
                            No receipts match the selected filter.
                          </p>
                          {(searchQuery || methodFilter !== "ALL") && (
                            <button
                              type="button"
                              onClick={() => {
                                setSearchQuery("");
                                setMethodFilter("ALL");
                              }}
                              className={buttonClasses({ variant: "link", size: "md" })}
                            >
                              Clear filters
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredPayments.slice(0, visibleLimit).map((p) => (
                      <tr
                        key={p.id}
                        onClick={() => setActiveReceipt(p)}
                        className="h-[52px] border-b border-line hover:bg-sunken transition-colors duration-[120ms] cursor-pointer group"
                      >
                        <td className="py-2 px-4 tabular-nums">
                          <div className="font-mono text-secondary font-semibold text-fg">
                            {p.receiptNo}
                          </div>
                          <div className="text-caption text-fg-3">
                            {formatShortDateTime(p.date, targetDate)}
                          </div>
                        </td>

                        <td className="py-2 px-4">
                          <EntityCell
                            title={p.studentName}
                            subtitle={p.studentPhone}
                          />
                        </td>

                        <td className="py-2 px-4">
                          <p className="font-medium text-sm text-fg">
                            {p.planName}
                          </p>
                          <div className="mt-0.5">
                            <SeatPill seatCode={p.seatCode} />
                          </div>
                        </td>

                        <td className="py-2 px-4">
                          <div className="space-y-1">
                            <Badge variant="neutral">
                              {formatPaymentMethodLabel(p.method)}
                            </Badge>
                            {p.refId && (
                              <p className="text-caption font-mono tabular-nums text-fg-3 truncate max-w-[140px]">
                                {p.refId}
                              </p>
                            )}
                          </div>
                        </td>

                        <td className="py-2 px-4 text-right tabular-nums font-semibold text-sm text-fg">
                          {p.amountPaise !== undefined
                            ? formatWholeRupees(p.amountPaise)
                            : formatWholeRupees(rupeesToPaise(p.amount))}
                        </td>

                        <td className="py-2 px-4 text-right tabular-nums text-sm font-medium">
                          <span
                            className={
                              p.balanceRemaining > 0
                                ? "text-bad font-semibold"
                                : "text-fg-3"
                            }
                          >
                            {p.balanceRemainingPaise !== undefined
                              ? p.balanceRemainingPaise > 0
                                ? `${formatWholeRupees(
                                    p.balanceRemainingPaise
                                  )} due`
                                : formatWholeRupees(0)
                              : p.balanceRemaining > 0
                              ? `${formatWholeRupees(
                                  rupeesToPaise(p.balanceRemaining)
                                )} due`
                              : formatWholeRupees(0)}
                          </span>
                        </td>

                        <td className="py-2 px-4 text-right">
                          <TableActionPill
                            label="Receipt"
                            showChevron
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveReceipt(p);
                            }}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              {filteredPayments.length > visibleLimit && (
                <div className="py-3 px-4 flex items-center justify-between border-b border-line text-caption text-fg-3">
                  <span>
                    1 to {Math.min(visibleLimit, filteredPayments.length)} of{" "}
                    {filteredPayments.length}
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
        </div>
      )}

      {/* Daily Closings History Table */}
      <div className="space-y-3 pt-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-accent" strokeWidth={1.75} />
            <h2 className="text-base font-semibold text-fg">
              Daily Cash Closings History
            </h2>
          </div>
          <span className="text-caption text-fg-3 tabular-nums">
            {dailyClosings.length}{" "}
            {dailyClosings.length === 1 ? "record" : "records"}
          </span>
        </div>

        <Section variant="list">
          {/* Mobile & Tablet Closings Rows */}
          <div className="lg:hidden">
            {dailyClosings.length === 0 ? (
              <div className="py-10 px-4 text-center text-fg-3 space-y-2.5">
                <p className="text-sm font-medium text-fg">
                  No daily cash closings committed yet.
                </p>
                <button
                  type="button"
                  onClick={handleOpenClosingModal}
                  className={buttonClasses({ variant: "secondary", size: "md" })}
                >
                  <Lock className="w-4 h-4" strokeWidth={1.75} />
                  <span>Close Today&apos;s Drawer</span>
                </button>
              </div>
            ) : (
              dailyClosings.map((dc, idx) => {
                const cntPaise =
                  dc.countedCashPaise ?? rupeesToPaise(dc.countedCash);
                const varPaise = dc.variancePaise ?? rupeesToPaise(dc.variance);
                const isReconciled = dc.status === "RECONCILED";
                return (
                  <RecordRow
                    key={dc.id}
                    title={formatShortDate(dc.date, targetDate || undefined)}
                    status={{
                      tone: isReconciled ? "ok" : "warn",
                      label: isReconciled ? "Reconciled" : "Variance flagged",
                    }}
                    context={[`Counted ${formatPaise(cntPaise)}`]}
                    keyMetric={formatPaise(varPaise)}
                    keyUnit="variance"
                    keyTone={varPaise === 0 ? "ok" : "warn"}
                    onPress={() => setSelectedClosing(dc)}
                    pressAriaLabel={`Inspect cash closing for ${formatShortDate(
                      dc.date,
                      targetDate || undefined
                    )}`}
                    showDivider={idx > 0}
                  />
                );
              })
            )}
          </div>

          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="h-10 bg-page sticky top-0 z-20 text-overline font-semibold text-fg-3 uppercase tracking-[0.06em] border-b border-line">
                  <th className="py-2 px-4">Closing Date</th>
                  <th className="py-2 px-4 text-right">System Cash</th>
                  <th className="py-2 px-4 text-right">Counted Cash</th>
                  <th className="py-2 px-4 text-right">Variance</th>
                  <th className="py-2 px-4">Status</th>
                  <th className="py-2 px-4">Closed By</th>
                  <th className="py-2 px-4">Audit Note</th>
                </tr>
              </thead>
              <tbody>
                {dailyClosings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-6 text-center text-fg-3">
                      <div className="space-y-2.5">
                        <p className="text-sm font-medium text-fg">
                          No daily cash closings committed yet.
                        </p>
                        <button
                          type="button"
                          onClick={handleOpenClosingModal}
                          className={buttonClasses({ variant: "secondary", size: "md" })}
                        >
                          <Lock className="w-4 h-4" strokeWidth={1.75} />
                          <span>Close Today&apos;s Drawer</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  dailyClosings.map((dc) => {
                    const sysPaise =
                      dc.systemCashPaise ?? rupeesToPaise(dc.systemCash);
                    const cntPaise =
                      dc.countedCashPaise ?? rupeesToPaise(dc.countedCash);
                    const varPaise =
                      dc.variancePaise ?? rupeesToPaise(dc.variance);
                    const isReconciled = dc.status === "RECONCILED";

                    return (
                      <tr
                        key={dc.id}
                        onClick={() => setSelectedClosing(dc)}
                        className="h-[52px] border-b border-line hover:bg-sunken transition-colors duration-[120ms] cursor-pointer"
                      >
                        <td className="py-2 px-4 tabular-nums font-semibold text-sm text-fg">
                          {formatShortDate(dc.date, targetDate || undefined)}
                        </td>
                        <td className="py-2 px-4 text-right tabular-nums text-secondary text-fg-2">
                          {formatPaise(sysPaise)}
                        </td>
                        <td className="py-2 px-4 text-right tabular-nums text-secondary font-semibold text-fg">
                          {formatPaise(cntPaise)}
                        </td>
                        <td
                          className={`py-2 px-4 text-right tabular-nums text-secondary font-semibold ${
                            varPaise === 0 ? "text-ok" : "text-warn"
                          }`}
                        >
                          {formatPaise(varPaise)}
                        </td>
                        <td className="py-2 px-4">
                          <Badge variant={isReconciled ? "active" : "expiring"} dot>
                            {isReconciled ? "Reconciled" : "Variance flagged"}
                          </Badge>
                        </td>
                        <td className="py-2 px-4 text-secondary text-fg-2">
                          {dc.closedBy}
                        </td>
                        <td className="py-2 px-4 text-secondary text-fg-3 max-w-xs truncate">
                          {dc.reason || "Matched exact drawer balance"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Section>
      </div>

      <FinanceControlsPanel />

      {selectedClosing && (
        <MobileDetailSheet
          isOpen={true}
          onClose={() => setSelectedClosing(null)}
          title={formatShortDate(selectedClosing.date, targetDate || undefined)}
          subtitle={`Closed by ${selectedClosing.closedBy}`}
          fields={[
            {
              label: "Status",
              value: selectedClosing.status === "RECONCILED" ? "Reconciled" : "Variance flagged",
            },
            {
              label: "System Cash",
              value: formatPaise(
                selectedClosing.systemCashPaise ?? rupeesToPaise(selectedClosing.systemCash)
              ),
              mono: true,
            },
            {
              label: "Counted Cash",
              value: formatPaise(
                selectedClosing.countedCashPaise ?? rupeesToPaise(selectedClosing.countedCash)
              ),
              mono: true,
            },
            {
              label: "Variance",
              value: formatPaise(
                selectedClosing.variancePaise ?? rupeesToPaise(selectedClosing.variance)
              ),
              mono: true,
            },
            {
              label: "Audit Note",
              value: selectedClosing.reason || "Matched exact drawer balance",
            },
          ]}
        />
      )}

      {/* Daily Cash Closing Modal */}
      {showClosingModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Daily Drawer Cash Closing"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={() => setShowClosingModal(false)}
            className="fixed inset-0 bg-navy/50 backdrop-blur-xs"
          />

          <form
            onSubmit={handleClosingSubmit}
            className="relative bg-surface text-fg rounded-container max-w-[480px] w-full p-5 sm:p-6 elevation-2 border border-line z-10 space-y-4 max-h-[88dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-line">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-accent" strokeWidth={1.75} />
                <div>
                  <h3 className="text-base font-semibold text-fg">
                    Daily Drawer Cash Closing
                  </h3>
                  <p className="text-caption text-fg-3 tabular-nums">
                    Closing Date: {targetDate}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowClosingModal(false)}
                aria-label="Close"
                className="w-10 h-10 flex items-center justify-center rounded-control text-fg-3 hover:text-fg hover:bg-sunken transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" strokeWidth={1.75} />
              </button>
            </div>

            {isBlindMode ? (
              <div className="p-3.5 rounded-control bg-info-tint border border-line text-secondary text-info flex items-start gap-2">
                <EyeOff className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} />
                <div>
                  <p className="font-semibold">Blind Closing Mode Active</p>
                  <p className="mt-0.5">
                    Expected system cash is hidden for front-desk operators until you submit the physical denomination count.
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-container bg-sunken border border-line text-secondary space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-fg-3">Cash Admissions / Renewals</span>
                  <span className="tabular-nums text-fg">
                    {formatPaise(expectedBreakdown.cashAdmissionsPaise)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-fg-3">Cash Dues Collected</span>
                  <span className="tabular-nums text-fg">
                    {formatPaise(expectedBreakdown.cashDuesPaise)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-fg-3">Cash Refunds Issued</span>
                  <span className="tabular-nums text-bad">
                    - {formatPaise(expectedBreakdown.cashRefundsPaise)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-line font-semibold">
                  <span className="text-fg">System Recorded Cash</span>
                  <span className="text-fg tabular-nums">
                    {formatPaise(expectedBreakdown.systemCashPaise)}
                  </span>
                </div>
              </div>
            )}

            {/* 6-Denomination Physical Note Counter */}
            <div className="space-y-2">
              <p className="text-overline font-semibold text-fg-3 uppercase tracking-[0.06em]">
                Physical Currency Denominations
              </p>
              <div className="divide-y divide-line border border-line rounded-container overflow-hidden">
                {DENOMINATION_VALUES_RUPEES.map(([key, rupeeValue]) => {
                  const count = denominations[key];
                  const linePaise = count * rupeeValue * 100;
                  const inputId = `denom-${rupeeValue}`;

                  return (
                    <div
                      key={key}
                      className="px-3.5 py-2 flex items-center justify-between gap-3 bg-surface"
                    >
                      <label
                        htmlFor={inputId}
                        className="text-secondary font-semibold text-fg tabular-nums w-24"
                      >
                        ₹{rupeeValue} Notes
                      </label>
                      <input
                        id={inputId}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1}
                        value={count}
                        onChange={(e) => handleDenominationChange(key, e.target.value)}
                        className="w-24 min-h-10 px-2.5 py-1.5 rounded-control border border-line-strong bg-surface text-base lg:text-sm tabular-nums font-semibold text-right text-fg focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
                      />
                      <span className="text-secondary tabular-nums font-medium text-fg-2 w-28 text-right">
                        {formatPaise(linePaise)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Grand Counted Cash & Variance Indicator */}
            <div className="p-3.5 rounded-container bg-sunken border border-line space-y-2 text-secondary">
              <div className="flex justify-between items-center">
                <span className="font-semibold text-fg">Total Counted Cash</span>
                <span className="tabular-nums text-base font-semibold text-accent">
                  {formatPaise(countedCashPaise)}
                </span>
              </div>

              {!isBlindMode && (
                <div
                  className={`p-2.5 rounded-control font-semibold flex justify-between items-center ${
                    variancePaise === 0
                      ? "bg-ok-tint text-ok"
                      : "bg-warn-tint text-warn"
                  }`}
                >
                  <span>Cash Variance</span>
                  <span className="tabular-nums text-sm font-semibold">
                    {formatPaise(variancePaise)}
                  </span>
                </div>
              )}
            </div>

            {/* Variance Reason */}
            {(isBlindMode || variancePaise !== 0) && (
              <div>
                <label
                  htmlFor="closing-variance-reason"
                  className="block text-secondary font-medium text-fg mb-1.5"
                >
                  Variance Explanation Note{" "}
                  {!isBlindMode && variancePaise !== 0 && "(required)"}
                </label>
                <textarea
                  id="closing-variance-reason"
                  rows={2}
                  value={varianceReason}
                  onChange={(e) => {
                    setVarianceReason(e.target.value);
                    if (closingError) setClosingError(null);
                  }}
                  placeholder="Enter variance explanation or drawer audit note (minimum 10 characters if variance exists)..."
                  className="w-full px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
                />
              </div>
            )}

            {closingError && (
              <div
                role="alert"
                className="p-3 rounded-control bg-bad-tint border border-bad/25 text-bad text-secondary flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} />
                <span>{closingError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowClosingModal(false)}
                className={buttonClasses({ variant: "secondary", size: "md" })}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingClosing}
                className={buttonClasses({ variant: "primary", size: "md" })}
              >
                <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
                <span>{isSubmittingClosing ? "Committing..." : "Lock & Reconcile Day"}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <OwnerPinPromptModal
        isOpen={showOwnerPinModal}
        onClose={() => setShowOwnerPinModal(false)}
        tenantId={currentTenantId}
        userRole={currentRole}
        scope="CASH_VARIANCE_OVERRIDE"
        title="Approve Cash Variance Override"
        description="Counted drawer cash differs from system total. Enter the Owner Security PIN to commit this daily closing."
        onApproved={(overrideToken) => executeClosingSubmission(overrideToken)}
      />
    </div>
  );
}
