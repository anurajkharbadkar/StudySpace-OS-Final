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
import { Button } from "@/components/ui/Button";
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
        <div className="h-7 w-48 rounded-lg bg-slate-200/80" />
        <div className="h-24 rounded-2xl bg-slate-200/70" />
        <div className="h-48 rounded-2xl bg-slate-100 border border-slate-200/60" />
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
        className="min-h-[28px] flex items-center justify-between gap-3 py-0.5 text-xs"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className={`w-2 h-2 rounded-full shrink-0 ${
              dailyClosingMeta?.alreadyClosed ? "bg-[#10B981]" : "bg-[#D97706]"
            }`}
          />
          <span className="truncate font-medium text-[#0D2137] dark:text-slate-200">
            {dailyClosingMeta?.alreadyClosed ? (
              <span className="text-[#047857] dark:text-emerald-300">
                Today&apos;s closing: done
              </span>
            ) : (
              <span className="text-[#92400E] dark:text-amber-300">
                Today&apos;s closing: not done
              </span>
            )}
            {!dailyClosingMeta?.alreadyClosed && !isBlindMode && (
              <span className="text-[#64748B] dark:text-slate-400 tabular-nums ml-2">
                {formatWholeRupees(expectedBreakdown.systemCashPaise)} expected
              </span>
            )}
          </span>
        </div>
        <button
          type="button"
          onClick={handleOpenClosingModal}
          className="shrink-0 font-semibold text-[#008F80] hover:underline cursor-pointer whitespace-nowrap"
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
          setMethodFilter((prev) => (prev === next ? "ALL" : next))
        }
        chips={[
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
          className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-3 animate-pulse"
        >
          <div className="h-5 w-48 bg-slate-200 rounded" />
          <div className="h-12 w-full bg-slate-100 rounded-xl" />
          <div className="h-12 w-full bg-slate-100 rounded-xl" />
        </div>
      ) : (
        <div className="space-y-4">
          <Section variant="list">

          {/* Mobile & Tablet Grouped 2-Line Receipt Rows */}
          <div className="lg:hidden">
            {filteredPayments.length === 0 ? (
              <div className="py-10 px-4 text-center text-[#64748B] space-y-3">
                <p className="text-sm font-medium">No transactions match your search.</p>
                {(searchQuery || methodFilter !== "ALL") && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setMethodFilter("ALL");
                    }}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold cursor-pointer"
                  >
                    Reset Filter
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
                        p.amountPaise !== undefined ? p.amountPaise : rupeesToPaise(p.amount);
                      const duePaise =
                        p.balanceRemainingPaise !== undefined
                          ? p.balanceRemainingPaise
                          : rupeesToPaise(p.balanceRemaining);
                      const groupLabel =
                        sortKey === "default"
                          ? formatDayGroupLabel(p.date, targetDate)
                          : "";
                      const isNewGroup = Boolean(groupLabel) && groupLabel !== prevGroup;
                      if (groupLabel) prevGroup = groupLabel;
                      const timeStr =
                        extractTimePart(p.date) || formatShortDate(p.date, targetDate);

                      return (
                        <React.Fragment key={p.id}>
                          {isNewGroup && (
                            <div className="sticky top-0 z-10 bg-[#F8FAFC] px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5E7279] border-y border-[#E2E8F0] first:border-t-0">
                              {groupLabel}
                            </div>
                          )}
                          <RecordRow
                            showDivider={!isNewGroup}
                            avatarText=""
                            title={p.studentName}
                            status={
                              duePaise > 0
                                ? { tone: "warn", label: "Partial" }
                                : {
                                    tone:
                                      p.method === "CASH"
                                        ? "ok"
                                        : p.method === "UPI"
                                          ? "teal"
                                          : p.method === "BANK_TRANSFER"
                                            ? "violet"
                                            : "neutral",
                                    label: formatPaymentMethodLabel(p.method),
                                  }
                            }
                            context={
                              duePaise > 0
                                ? [p.receiptNo, formatPaymentMethodLabel(p.method), timeStr]
                                : [p.receiptNo, timeStr]
                            }
                            keyMetric={formatWholeRupees(amtPaise)}
                            keyTone="default"
                            subNote={
                              duePaise > 0 ? `${formatWholeRupees(duePaise)} due` : undefined
                            }
                            onPress={() => setActiveReceipt(p)}
                            pressAriaLabel={`Open receipt ${p.receiptNo} for ${p.studentName}`}
                          />
                        </React.Fragment>
                      );
                    })}
                    {filteredPayments.length > visibleLimit && (
                      <div className="p-3 text-center border-t border-[#E2E8F0]">
                        <button
                          type="button"
                          onClick={() => setVisibleLimit((n) => n + 25)}
                          className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-[#00877A] hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          Load more ({filteredPayments.length - visibleLimit} remaining)
                        </button>
                      </div>
                    )}
                  </>
                );
              })()
            )}
          </div>

          <div className="hidden lg:block overflow-x-auto rounded-xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F8FAFC] dark:bg-slate-950/60 text-[11px] font-semibold text-[#64748B] uppercase tracking-[0.06em] border-b border-[#E2E8F0] dark:border-slate-800">
                  <th className="py-3 px-4">Receipt No</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Plan &amp; Seat</th>
                  <th className="py-3 px-4">Mode &amp; Ref</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Dues Left</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-slate-800">
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 px-6 text-center text-[#64748B]">
                      <div className="space-y-3">
                        <p className="text-sm font-medium">
                          No transactions match your search.
                        </p>
                        {(searchQuery || methodFilter !== "ALL") && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery("");
                              setMethodFilter("ALL");
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold cursor-pointer"
                          >
                            Reset Filter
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
                      className="h-[60px] hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40 transition-colors cursor-pointer group"
                    >
                      <td className="py-2.5 px-4 tabular-nums text-xs text-[#0D2137] dark:text-slate-100">
                        <div className="font-mono font-bold">{p.receiptNo}</div>
                        <div className="text-[11px] text-slate-500">
                          {formatShortDateTime(p.date, targetDate)}
                        </div>
                      </td>

                      <td className="py-2.5 px-4">
                        <EntityCell
                          title={p.studentName}
                          subtitle={p.studentPhone}
                        />
                      </td>

                      <td className="py-2.5 px-4 text-xs">
                        <p className="font-semibold text-[#0D2137] dark:text-slate-100">{p.planName}</p>
                        <div className="mt-0.5">
                          <SeatPill seatCode={p.seatCode} />
                        </div>
                      </td>

                      <td className="py-2.5 px-4">
                        <div className="space-y-1">
                          <Badge
                            dot
                            variant={
                              p.method === "CASH"
                                ? "cash"
                                : p.method === "UPI"
                                ? "upi"
                                : "bank"
                            }
                          >
                            {formatPaymentMethodLabel(p.method)}
                          </Badge>
                          {p.refId && (
                            <p className="text-[11px] font-mono tabular-nums text-slate-500 truncate max-w-[140px]">
                              {p.refId}
                            </p>
                          )}
                        </div>
                      </td>

                      <td className="py-2.5 px-4 text-right tabular-nums font-bold text-sm text-[#0D2137] dark:text-slate-100">
                        {p.amountPaise !== undefined
                          ? formatWholeRupees(p.amountPaise)
                          : formatWholeRupees(rupeesToPaise(p.amount))}
                      </td>

                      <td className="py-2.5 px-4 text-right tabular-nums text-xs">
                        <span
                          className={
                            p.balanceRemaining > 0
                              ? "text-[#B91C1C] font-semibold"
                              : "text-slate-400"
                          }
                        >
                          {p.balanceRemainingPaise !== undefined
                            ? p.balanceRemainingPaise > 0
                              ? `${formatWholeRupees(p.balanceRemainingPaise)} due`
                              : formatWholeRupees(0)
                            : p.balanceRemaining > 0
                            ? `${formatWholeRupees(rupeesToPaise(p.balanceRemaining))} due`
                            : formatWholeRupees(0)}
                        </span>
                      </td>

                      <td className="py-2.5 px-4 text-right">
                        <TableActionPill
                          label="Receipt"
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
          </div>
          </Section>
        </div>
      )}

      {/* Daily Closings History Table */}
      <Section variant="bleed">
        <div className="p-4 sm:px-6 border-b border-[#E2E8F0] flex items-center justify-between bg-white">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#00A896]" />
            <h2 className="text-base font-bold text-[#0D2137]">Daily Cash Closings History</h2>
          </div>
          <span className="text-xs text-[#64748B] font-mono tabular-nums">
            {dailyClosings.length} immutable records
          </span>
        </div>

        {/* Mobile & Tablet Closings Rows */}
        <div className="lg:hidden">
          {dailyClosings.length === 0 ? (
            <div className="py-10 px-4 text-center text-[#64748B] space-y-2.5">
              <p className="text-sm font-medium">No daily cash closings committed yet.</p>
              <button
                type="button"
                onClick={handleOpenClosingModal}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-white" />
                Close Today&apos;s Drawer
              </button>
            </div>
          ) : (
            dailyClosings.map((dc, idx) => {
              const sysPaise = dc.systemCashPaise ?? rupeesToPaise(dc.systemCash);
              const cntPaise = dc.countedCashPaise ?? rupeesToPaise(dc.countedCash);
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
                  pressAriaLabel={`Inspect cash closing for ${formatShortDate(dc.date, targetDate || undefined)}`}
                  showDivider={idx > 0}
                />
              );
            })
          )}
        </div>

        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F8FAFC] text-[11px] font-bold text-[#64748B] uppercase tracking-wider border-b border-[#E2E8F0]">
                <th className="py-3 px-6">Closing Date</th>
                <th className="py-3 px-4 text-right">System Cash</th>
                <th className="py-3 px-4 text-right">Counted Cash</th>
                <th className="py-3 px-4 text-right">Variance</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Closed By</th>
                <th className="py-3 px-6">Audit Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {dailyClosings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 px-6 text-center text-[#64748B]">
                    <div className="space-y-2.5">
                      <p className="text-sm font-medium">
                        No daily cash closings committed yet.
                      </p>
                      <button
                        type="button"
                        onClick={handleOpenClosingModal}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5 text-white" />
                        Close Today&apos;s Drawer
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                dailyClosings.map((dc) => {
                  const sysPaise = dc.systemCashPaise ?? rupeesToPaise(dc.systemCash);
                  const cntPaise = dc.countedCashPaise ?? rupeesToPaise(dc.countedCash);
                  const varPaise = dc.variancePaise ?? rupeesToPaise(dc.variance);
                  const isReconciled = dc.status === "RECONCILED";

                  return (
                    <tr key={dc.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3.5 px-6 tabular-nums font-semibold text-xs text-[#0D2137]">
                        {formatShortDate(dc.date, targetDate || undefined)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                        {formatPaise(sysPaise)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs font-bold text-[#0D2137]">
                        {formatPaise(cntPaise)}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-mono tabular-nums text-xs font-bold ${
                          varPaise === 0 ? "text-emerald-600" : "text-amber-600"
                        }`}
                      >
                        {formatPaise(varPaise)}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant={isReconciled ? "active" : "expiring"} dot>
                          {isReconciled ? "Reconciled" : "Variance flagged"}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700">{dc.closedBy}</td>
                      <td className="py-3.5 px-6 text-xs text-slate-500 max-w-xs truncate">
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
            className="fixed inset-0 bg-[#0D2137]/60 backdrop-blur-xs"
          />

          <form
            onSubmit={handleClosingSubmit}
            className="relative bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 z-10 space-y-4 animate-in zoom-in-95 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-[#00A896]" />
                <div>
                  <h3 className="text-base font-bold text-[#0D2137]">
                    Daily Drawer Cash Closing
                  </h3>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    Closing Date: {targetDate}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowClosingModal(false)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isBlindMode ? (
              <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-start gap-2">
                <EyeOff className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Blind Closing Mode Active</p>
                  <p className="mt-0.5">
                    Expected system cash is hidden for front-desk operators until you submit the physical denomination count.
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Cash Admissions / Renewals:</span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {formatPaise(expectedBreakdown.cashAdmissionsPaise)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Cash Dues Collected:</span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {formatPaise(expectedBreakdown.cashDuesPaise)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Cash Refunds Issued:</span>
                  <span className="font-mono tabular-nums text-red-600">
                    - {formatPaise(expectedBreakdown.cashRefundsPaise)}
                  </span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold">
                  <span className="text-slate-700">System Recorded Cash:</span>
                  <span className="text-slate-900 font-mono tabular-nums">
                    {formatPaise(expectedBreakdown.systemCashPaise)}
                  </span>
                </div>
              </div>
            )}

            {/* 6-Denomination Physical Note Counter */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Physical Currency Denominations
              </p>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {DENOMINATION_VALUES_RUPEES.map(([key, rupeeValue]) => {
                  const count = denominations[key];
                  const linePaise = count * rupeeValue * 100;
                  const inputId = `denom-${rupeeValue}`;

                  return (
                    <div
                      key={key}
                      className="px-3.5 py-2 flex items-center justify-between gap-3 bg-white"
                    >
                      <label
                        htmlFor={inputId}
                        className="text-xs font-bold text-[#0D2137] font-mono tabular-nums w-24"
                      >
                        ₹{rupeeValue} Notes
                      </label>
                      <input
                        id={inputId}
                        type="number"
                        min={0}
                        step={1}
                        value={count}
                        onChange={(e) => handleDenominationChange(key, e.target.value)}
                        className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 focus:border-[#00A896] text-xs font-mono tabular-nums font-bold text-right text-[#0D2137] outline-none"
                      />
                      <span className="text-xs font-mono tabular-nums font-semibold text-slate-700 w-28 text-right">
                        {formatPaise(linePaise)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Grand Counted Cash & Variance Indicator */}
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="font-bold text-[#0D2137]">Total Counted Cash:</span>
                <span className="font-mono tabular-nums text-base font-bold text-[#00A896]">
                  {formatPaise(countedCashPaise)}
                </span>
              </div>

              {!isBlindMode && (
                <div
                  className={`p-2.5 rounded-lg border font-semibold flex justify-between items-center ${
                    variancePaise === 0
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : "bg-amber-50 border-amber-200 text-amber-800"
                  }`}
                >
                  <span>Cash Variance:</span>
                  <span className="font-mono tabular-nums text-sm font-bold">
                    {formatPaise(variancePaise)}
                  </span>
                </div>
              )}
            </div>

            {/* Variance Reason (Mandatory >= 10 chars when variance != 0) */}
            {(isBlindMode || variancePaise !== 0) && (
              <div>
                <label
                  htmlFor="closing-variance-reason"
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1"
                >
                  Variance Explanation Note{" "}
                  {!isBlindMode && variancePaise !== 0 && (
                    <span className="text-red-500">* (Required)</span>
                  )}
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs outline-none focus:border-[#00A896]"
                />
              </div>
            )}

            {/* Non-destructive Inline Error Banner */}
            {closingError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{closingError}</span>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={isSubmittingClosing}
                className="flex-1 py-3 rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-50 text-white font-bold text-xs transition-colors cursor-pointer shadow-sm inline-flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isSubmittingClosing ? "Committing..." : "Lock & Reconcile Day"}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowClosingModal(false)}
                className="px-4 py-3 rounded-xl border border-slate-300 text-slate-700 font-medium text-xs hover:bg-slate-50 cursor-pointer"
              >
                Cancel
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
