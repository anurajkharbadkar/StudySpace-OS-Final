"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CreditCard,
  IndianRupee,
  Lock,
  Printer,
  AlertTriangle,
  Download,
  X,
  RefreshCw,
  MessageCircle,
  ShieldCheck,
  Banknote,
  ChevronRight,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { Badge } from "@/components/ui/Badge";
import { EntityCell, SeatPill, TableActionPill } from "@/components/ui/DataTable";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { RecordRow } from "@/components/ui/RecordRow";
import { Section } from "@/components/ui/Section";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button, buttonClasses } from "@/components/ui/Button";
import { GuidingDot } from "@/components/ui/GuidingDot";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { ControlsRow } from "@/components/ui/ControlsRow";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import {
  DailyClosingDrawer,
  getIstTodayDate,
} from "@/components/payments/DailyClosingDrawer";
import { useModuleSort } from "@/hooks/useModuleSort";
import { sortPayments, type PaymentSortKey } from "@/lib/domain/sorting";
import { PaymentMethod } from "@/types";
import {
  extractTimePart,
  formatDayGroupLabel,
  formatPaymentMethodLabel,
  formatShortDate,
  formatShortDateTime,
  matchesSearchQuery,
} from "@/lib/domain/formatters";
import { formatPaise, formatWholeRupees, rupeesToPaise } from "@/lib/money";

export default function PaymentsPage() {
  const router = useRouter();
  const {
    payments,
    students,
    currentTenantId,
    sessionUser,
    isHydrating,
    isAuthReady,
    hydrationError,
    retryHydration,
    dailyClosings,
    dailyClosingMeta,
    refreshDailyClosing,
    todayCollectionTotalPaise,
    todayCashTotalPaise,
    todayUpiTotalPaise,
    duesOutstandingTotalPaise,
    setActiveReceipt,
    exportCsv,
    hasUserPermission,
  } = useStudySpace();

  const [searchQuery, setSearchQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState<"ALL" | PaymentMethod>("ALL");
  const [visibleLimit, setVisibleLimit] = useState(25);
  const [showClosingModal, setShowClosingModal] = useState(false);
  const [targetDate, setTargetDate] = useState<string>("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    const guide = params.get("guide");
    if (tab === "dues" || guide === "dues") {
      router.replace(
        guide === "dues" ? "/students?tab=dues&guide=dues" : "/students?tab=dues"
      );
      return;
    }
    if (params.get("action") === "close") {
      setTargetDate((prev) => prev || getIstTodayDate());
      setShowClosingModal(true);
    }
  }, [router]);

  useEffect(() => {
    const today = getIstTodayDate();
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        setTargetDate(today);
        void refreshDailyClosing(today);
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const todayAlreadyClosed = Boolean(
    dailyClosingMeta?.alreadyClosed ||
      (targetDate && dailyClosings.some((dc) => dc.date === targetDate))
  );

  const isBlindOperator = !hasUserPermission("DAILY_CASH_TOTAL_VIEW");
  const isBlindMode =
    targetDate && dailyClosingMeta?.date === targetDate
      ? dailyClosingMeta.blindMode && !dailyClosingMeta.alreadyClosed
      : isBlindOperator;

  const handleOpenClosingModal = () => {
    const resolvedDate = targetDate || getIstTodayDate();
    if (!targetDate) {
      setTargetDate(resolvedDate);
    }
    setShowClosingModal(true);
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

  const studentDuesMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of students) {
      const due =
        s.activeMembership?.balanceDuePaise ??
        rupeesToPaise(s.activeMembership?.balanceDue || 0);
      if (due > 0) map.set(s.id, due);
    }
    return map;
  }, [students]);

  useEffect(() => {
    setVisibleLimit(25);
  }, [searchQuery, methodFilter, sortKey]);

  const sortedPayments = useMemo(
    () =>
      stabilizeOrder(
        sortPayments(payments, sortKey, studentDuesMap),
        (p) => p.id
      ),
    [stabilizeOrder, payments, sortKey, studentDuesMap]
  );

  // Filter payments
  const filteredPayments = useMemo(
    () =>
      sortedPayments.filter((p) => {
        const matchesSearch = matchesSearchQuery(
          searchQuery,
          [p.receiptNo, p.studentName],
          [p.studentPhone]
        );

        const matchesMethod = methodFilter === "ALL" || p.method === methodFilter;

        return matchesSearch && matchesMethod;
      }),
    [sortedPayments, searchQuery, methodFilter]
  );

  const canExportCsv = hasUserPermission("CSV_EXPORT");
  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";

  useRegisterMobileActions(
    {
      menuItems:
        authReady && !isPlatformAdmin
          ? [
              {
                id: "daily-closings",
                label: "Daily Closing",
                icon: Banknote,
                onClick: () => router.push("/payments/closings"),
              },
              {
                id: "finance-controls",
                label: "UTR Verify & Finance Controls",
                icon: ShieldCheck,
                onClick: () => router.push("/payments/controls"),
              },
              ...(canExportCsv
                ? [
                    {
                      id: "export-payments-csv",
                      label: "Export Payments CSV",
                      icon: Download,
                      onClick: () => exportCsv("payments"),
                    },
                  ]
                : []),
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

  const desktopOverflowItems: PageHeaderOverflowItem[] = [
    {
      id: "daily-closings",
      label: "Daily Closing",
      icon: Banknote,
      onClick: () => router.push("/payments/closings"),
    },
    {
      id: "finance-controls",
      label: "UTR Verify & Finance Controls",
      icon: ShieldCheck,
      onClick: () => router.push("/payments/controls"),
    },
    ...(canExportCsv
      ? [
          {
            id: "export-payments-csv",
            label: "Export Payments CSV",
            icon: Download,
            onClick: () => exportCsv("payments"),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4 lg:space-y-5">
      {/* Desktop Header (Mobile uses TopNavbar ⋯ + calm closing status line below) */}
      <div data-guide="payments-header">
        <PageHeader
          title="Payments"
          hideOnMobile
          overflowItems={desktopOverflowItems}
          actions={
            <Button onClick={handleOpenClosingModal}>
              {Boolean(targetDate) && !todayAlreadyClosed && (
                <GuidingDot
                  tone="amber"
                  size="xs"
                  placement="top-right"
                  ringSurface="page"
                />
              )}
              <Lock className="w-3.5 h-3.5" />
              <span>Close Day</span>
            </Button>
          }
        />
      </div>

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
        breakdownContent={
          payments.length === 0 && studentDuesMap.size === 0
            ? undefined
            : (close) => {
                let admissionsPaise = 0;
                let admissionsCount = 0;
                let renewalsPaise = 0;
                let renewalsCount = 0;
                let duesPaise = 0;
                let duesCount = 0;
                let refundsPaise = 0;
                let refundsCount = 0;

                const byMethod = {
                  UPI: { paise: 0, count: 0 },
                  CASH: { paise: 0, count: 0 },
                  CARD: { paise: 0, count: 0 },
                  BANK_TRANSFER: { paise: 0, count: 0 },
                };

                for (const p of payments) {
                  const amt = p.amountPaise ?? rupeesToPaise(p.amount);
                  const isRefund =
                    p.transactionType === "REFUND" ||
                    amt < 0 ||
                    (p.planName || "").toLowerCase().includes("refund");

                  if (isRefund) {
                    refundsCount += 1;
                    refundsPaise += Math.abs(amt);
                  } else if (p.transactionType === "RENEWAL") {
                    renewalsCount += 1;
                    renewalsPaise += amt;
                  } else if (
                    p.transactionType === "DUES" ||
                    /(dues|balance|partial)/i.test(p.notes || "")
                  ) {
                    duesCount += 1;
                    duesPaise += amt;
                  } else {
                    admissionsCount += 1;
                    admissionsPaise += amt;
                  }

                  if (p.method in byMethod) {
                    byMethod[p.method as keyof typeof byMethod].count += 1;
                    byMethod[p.method as keyof typeof byMethod].paise += amt;
                  }
                }

                const channelItems: Array<{
                  method: PaymentMethod;
                  label: string;
                  dotClass: string;
                  paise: number;
                  count: number;
                  hidden?: boolean;
                }> = [
                  {
                    method: "UPI",
                    label: "UPI / QR",
                    dotClass: "bg-accent",
                    paise: byMethod.UPI.paise,
                    count: byMethod.UPI.count,
                  },
                  {
                    method: "CASH",
                    label: "Cash Drawer",
                    dotClass: "bg-ok-dot",
                    paise: byMethod.CASH.paise,
                    count: byMethod.CASH.count,
                    hidden: isBlindMode,
                  },
                  {
                    method: "CARD",
                    label: "Card / POS",
                    dotClass: "bg-warn-dot",
                    paise: byMethod.CARD.paise,
                    count: byMethod.CARD.count,
                  },
                  {
                    method: "BANK_TRANSFER",
                    label: "Bank Transfer",
                    dotClass: "bg-info-dot",
                    paise: byMethod.BANK_TRANSFER.paise,
                    count: byMethod.BANK_TRANSFER.count,
                  },
                ];

                const visibleChannels = channelItems.filter(
                  (c) => !c.hidden && c.count > 0
                );
                const visibleTotalPaise = visibleChannels.reduce(
                  (acc, c) => acc + Math.max(0, c.paise),
                  0
                );

                return (
                  <div className="space-y-4">
                    {/* Channel Mix Stacked Bar + Filter Tiles */}
                    {visibleChannels.length > 0 && (
                      <section aria-label="Channel Mix" className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                            By Channel (Tap to filter)
                          </h4>
                          {isBlindMode && (
                            <span className="text-caption text-fg-3">
                              Cash hidden
                            </span>
                          )}
                        </div>

                        {visibleTotalPaise > 0 && (
                          <div className="h-2.5 rounded-full bg-sunken overflow-hidden flex gap-0.5">
                            {visibleChannels.map((c) => {
                              const pct = Math.max(
                                3,
                                Math.round((Math.max(0, c.paise) / visibleTotalPaise) * 100)
                              );
                              return (
                                <div
                                  key={c.method}
                                  className={`h-full ${c.dotClass}`}
                                  style={{ width: `${pct}%` }}
                                />
                              );
                            })}
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-px bg-line border border-line rounded-card overflow-hidden">
                          {visibleChannels.map((c, idx) => {
                            const share =
                              visibleTotalPaise > 0
                                ? Math.round((Math.max(0, c.paise) / visibleTotalPaise) * 100)
                                : 0;
                            const spanFull =
                              visibleChannels.length % 2 === 1 &&
                              visibleChannels.length > 1 &&
                              idx === visibleChannels.length - 1;
                            return (
                              <Button
                                key={c.method}
                                type="button"
                                variant="ghost"
                                onClick={() => {
                                  setMethodFilter(c.method);
                                  close();
                                }}
                                className={`!h-auto !min-h-14 !px-3.5 !py-2.5 !bg-surface hover:!bg-sunken/60 !rounded-none !border-0 !flex !flex-col !items-start !justify-start !text-left ${
                                  spanFull ? "col-span-2" : ""
                                }`}
                              >
                                <span className="flex items-center gap-1.5 text-caption text-fg-3 font-medium">
                                  <span
                                    aria-hidden="true"
                                    className={`w-2 h-2 rounded-full shrink-0 ${c.dotClass}`}
                                  />
                                  <span>{c.label}</span>
                                </span>
                                <span className="mt-1 text-row font-semibold text-fg tabular-nums">
                                  {formatPaise(c.paise)}
                                </span>
                                <span className="text-caption text-fg-3 tabular-nums">
                                  {c.count} {c.count === 1 ? "receipt" : "receipts"} ({share}%)
                                </span>
                              </Button>
                            );
                          })}
                        </div>
                      </section>
                    )}

                    {/* Transaction Type Accounting Ledger */}
                    <section aria-label="Transaction Type Breakdown" className="space-y-2">
                      <h4 className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                        By Transaction Type
                      </h4>
                      <dl className="rounded-card border border-line bg-surface divide-y divide-line overflow-hidden">
                        {admissionsCount > 0 && (
                          <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                            <div>
                              <dt className="text-secondary font-medium text-ink-2">
                                New Admissions
                              </dt>
                              <p className="text-caption text-fg-3 tabular-nums">
                                {admissionsCount} {admissionsCount === 1 ? "receipt" : "receipts"}
                              </p>
                            </div>
                            <dd className="text-row font-semibold text-ok tabular-nums">
                              + {formatPaise(admissionsPaise)}
                            </dd>
                          </div>
                        )}
                        {renewalsCount > 0 && (
                          <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                            <div>
                              <dt className="text-secondary font-medium text-ink-2">
                                Renewals
                              </dt>
                              <p className="text-caption text-fg-3 tabular-nums">
                                {renewalsCount} {renewalsCount === 1 ? "receipt" : "receipts"}
                              </p>
                            </div>
                            <dd className="text-row font-semibold text-fg tabular-nums">
                              + {formatPaise(renewalsPaise)}
                            </dd>
                          </div>
                        )}
                        {duesCount > 0 && (
                          <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                            <div>
                              <dt className="text-secondary font-medium text-ink-2">
                                Dues Recovery
                              </dt>
                              <p className="text-caption text-fg-3 tabular-nums">
                                {duesCount} {duesCount === 1 ? "receipt" : "receipts"}
                              </p>
                            </div>
                            <dd className="text-row font-semibold text-fg tabular-nums">
                              + {formatPaise(duesPaise)}
                            </dd>
                          </div>
                        )}
                        {refundsCount > 0 && (
                          <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                            <div>
                              <dt className="text-secondary font-medium text-bad">
                                Refunds Issued
                              </dt>
                              <p className="text-caption text-fg-3 tabular-nums">
                                {refundsCount} {refundsCount === 1 ? "receipt" : "receipts"}
                              </p>
                            </div>
                            <dd className="text-row font-semibold text-bad tabular-nums">
                              - {formatPaise(refundsPaise)}
                            </dd>
                          </div>
                        )}
                        <div className="px-3.5 py-2.5 bg-sunken/50 flex items-center justify-between gap-3">
                          <dt className="text-secondary font-semibold text-fg">
                            Net Receipts Recorded
                          </dt>
                          <dd className="text-row font-bold text-fg tabular-nums">
                            {payments.length}
                          </dd>
                        </div>
                      </dl>
                    </section>

                    {/* Actionable Receivables & Closing Footer */}
                    {studentDuesMap.size > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                          close();
                          router.push("/students?tab=dues");
                        }}
                        className="w-full !h-auto !px-3.5 !py-3 !bg-bad-bg !border !border-bad/25 !rounded-card !justify-between"
                      >
                        <span className="text-left">
                          <span className="block text-secondary font-semibold text-bad">
                            {studentDuesMap.size}{" "}
                            {studentDuesMap.size === 1 ? "student" : "students"} with pending dues
                          </span>
                          <span className="block text-caption text-fg-2 tabular-nums">
                            {formatPaise(duesOutstandingTotalPaise)} outstanding
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-caption font-semibold text-bad shrink-0">
                          <span>Collect</span>
                          <ChevronRight className="w-4 h-4" aria-hidden="true" />
                        </span>
                      </Button>
                    )}

                    {!todayAlreadyClosed && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="lg"
                        onClick={() => {
                          close();
                          handleOpenClosingModal();
                        }}
                        className="w-full"
                      >
                        <Lock className="w-4 h-4" aria-hidden="true" />
                        <span>Close Today&apos;s Drawer</span>
                      </Button>
                    )}
                  </div>
                );
              }
        }
      />

      {/* Layer 3: Controls Row */}
      <ControlsRow
        dataGuide="payments-controls"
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
                <EmptyState
                  icon={IndianRupee}
                  title={
                    payments.length === 0
                      ? "No payments recorded yet"
                      : "No receipts match the selected filter"
                  }
                  description={
                    payments.length === 0
                      ? "Fee collections and digital receipts will appear here as soon as you admit or collect from a student."
                      : "Try clearing your search query or payment method filter."
                  }
                  primaryAction={
                    searchQuery || methodFilter !== "ALL"
                      ? {
                          label: "Clear filters",
                          variant: "secondary",
                          onClick: () => {
                            setSearchQuery("");
                            setMethodFilter("ALL");
                          },
                        }
                      : {
                          label: students.length > 0 ? "Collect from a student" : "Admit first student",
                          href: students.length > 0 ? "/students" : "/admissions/new",
                          icon: IndianRupee,
                        }
                  }
                  examplePreview={
                    !searchQuery && methodFilter === "ALL" && payments.length === 0
                      ? {
                          title: "R-0412 — Aarav Mehta",
                          subtitle: "Monthly Pass, Today",
                          badgeLabel: "₹1,200 UPI",
                          badgeVariant: "upi",
                        }
                      : undefined
                  }
                />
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
                              <div className="sticky top-[var(--sticky-day-top)] lg:top-0 z-[5] transition-[top] duration-200 ease-out bg-page px-4 py-1.5 text-overline font-semibold uppercase tracking-[0.06em] text-fg-3 border-y border-line first:border-t-0">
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
                          <Button
                            type="button"
                            variant="link"
                            size="md"
                            onClick={() => setVisibleLimit((n) => n + 25)}
                          >
                            Load more ({filteredPayments.length - visibleLimit}{" "}
                            remaining)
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
                      <td colSpan={7} className="p-0">
                        <EmptyState
                          icon={IndianRupee}
                          title={
                            payments.length === 0
                              ? "No payments recorded yet"
                              : "No receipts match the selected filter"
                          }
                          description={
                            payments.length === 0
                              ? "Fee collections and digital receipts will appear here as soon as you admit or collect from a student."
                              : "Try clearing your search query or payment method filter."
                          }
                          primaryAction={
                            searchQuery || methodFilter !== "ALL"
                              ? {
                                  label: "Clear filters",
                                  variant: "secondary",
                                  onClick: () => {
                                    setSearchQuery("");
                                    setMethodFilter("ALL");
                                  },
                                }
                              : {
                                  label: students.length > 0 ? "Collect from a student" : "Admit first student",
                                  href: students.length > 0 ? "/students" : "/admissions/new",
                                  icon: IndianRupee,
                                }
                          }
                          examplePreview={
                            !searchQuery && methodFilter === "ALL" && payments.length === 0
                              ? {
                                  title: "R-0412 — Aarav Mehta",
                                  subtitle: "Monthly Pass, Today",
                                  badgeLabel: "₹1,200 UPI",
                                  badgeVariant: "upi",
                                }
                              : undefined
                          }
                        />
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
                <div className="py-3 px-4 flex items-center justify-between border-b border-line text-caption text-ink-3">
                  <span>
                    1 to {Math.min(visibleLimit, filteredPayments.length)} of{" "}
                    {filteredPayments.length}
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

      <DailyClosingDrawer
        isOpen={showClosingModal}
        onClose={() => setShowClosingModal(false)}
        targetDate={targetDate}
      />
    </div>
  );
}
