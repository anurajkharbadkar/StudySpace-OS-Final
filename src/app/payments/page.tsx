"use client";

import React, { useState, useEffect } from "react";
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
} from "@/lib/domain/formatters";
import { formatPaise, formatWholeRupees, rupeesToPaise } from "@/lib/money";
import { computeSystemCashBreakdownPaise } from "@/lib/domain/daily-closing";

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
    dailyClosingMeta,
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
        authReady && !isPlatformAdmin
          ? [
              {
                id: "daily-closings",
                label: "Daily Cash Closings",
                icon: Banknote,
                onClick: () => router.push("/payments/closings"),
              },
              {
                id: "dues-reminders",
                label: "Dues & Reminders",
                icon: MessageCircle,
                onClick: () => router.push("/payments/dues"),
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
      label: "Daily Cash Closings",
      icon: Banknote,
      onClick: () => router.push("/payments/closings"),
    },
    {
      id: "dues-reminders",
      label: "Dues & Reminders",
      icon: MessageCircle,
      onClick: () => router.push("/payments/dues"),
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
    <div className="space-y-2.5 lg:space-y-4">
      {/* Desktop Header (Mobile uses TopNavbar ⋯ + calm closing status line below) */}
      <div data-guide="payments-header">
        <PageHeader
          title="Payments & Ledger"
          hideOnMobile
          overflowItems={desktopOverflowItems}
          actions={
            <Button onClick={handleOpenClosingModal}>
              <Lock className="w-3.5 h-3.5" />
              <span>Perform Daily Cash Closing</span>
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

      {/* Layer 2: Daily Closing Status Notice */}
      <div
        role="status"
        className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-3.5 py-2.5 rounded-control border text-secondary ${
          dailyClosingMeta?.alreadyClosed
            ? "bg-ok-bg/60 border-ok/20"
            : "bg-warn-bg/60 border-warn/25"
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 min-w-0">
          <span className="font-semibold text-fg whitespace-nowrap">
            {dailyClosingMeta?.alreadyClosed ? (
              <span className="text-ok">Today&apos;s closing: done</span>
            ) : (
              <span className="text-warn">Today&apos;s closing: not done</span>
            )}
          </span>
          {!dailyClosingMeta?.alreadyClosed && !isBlindMode && (
            <span className="text-caption text-ink-2 tabular-nums">
              {formatWholeRupees(expectedBreakdown.systemCashPaise)} expected cash
            </span>
          )}
        </div>
        <div className="flex items-center gap-3.5 shrink-0">
          <Link
            href="/payments/closings"
            className={buttonClasses({
              variant: "link",
              size: "sm",
              className: "relative whitespace-nowrap !font-semibold after:content-[\"\"] after:absolute after:-inset-y-1.5 after:inset-x-0 lg:after:hidden",
            })}
          >
            View closings
          </Link>
          <Button
            type="button"
            variant="link"
            size="sm"
            onClick={handleOpenClosingModal}
            className={`relative whitespace-nowrap !font-semibold after:content-[""] after:absolute after:-inset-y-1.5 after:inset-x-0 lg:after:hidden`}
          >
            {dailyClosingMeta?.alreadyClosed ? "View closing" : "Start closing"}
          </Button>
        </div>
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
