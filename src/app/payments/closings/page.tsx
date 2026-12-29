"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Lock,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { GuidingDot } from "@/components/ui/GuidingDot";
import { ControlsRow } from "@/components/ui/ControlsRow";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";
import {
  PageHeader,
  type PageHeaderOverflowItem,
} from "@/components/ui/PageHeader";
import { RecordRow } from "@/components/ui/RecordRow";
import { Section } from "@/components/ui/Section";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import {
  DailyClosingDrawer,
  getIstTodayDate,
} from "@/components/payments/DailyClosingDrawer";
import { computeSystemCashBreakdownPaise } from "@/lib/domain/daily-closing";
import { formatShortDate } from "@/lib/domain/formatters";
import { formatPaise, formatWholeRupees, rupeesToPaise } from "@/lib/money";
import type { DailyClosingRecord } from "@/types";

type ClosingStatusFilter = "ALL" | "RECONCILED" | "FLAGGED";
type ClosingSortKey = "default" | "variance";

export default function DailyCashClosingsPage() {
  const router = useRouter();
  const {
    payments,
    dailyClosings,
    currentTenantId,
    sessionUser,
    isAuthReady,
    hydrationError,
    retryHydration,
    dailyClosingMeta,
    refreshDailyClosing,
    hasUserPermission,
  } = useStudySpace();

  const [targetDate, setTargetDate] = useState("");
  const [showClosingDrawer, setShowClosingDrawer] = useState(false);
  const [selectedClosing, setSelectedClosing] =
    useState<DailyClosingRecord | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ClosingStatusFilter>("ALL");
  const [sortKey, setSortKey] = useState<ClosingSortKey>("default");

  useEffect(() => {
    const today = getIstTodayDate();
    setTargetDate(today);
    void refreshDailyClosing(today);
    if (
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("start") === "1"
    ) {
      setShowClosingDrawer(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";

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
  const cashSummary =
    !isBlindMode && dailyClosingMeta?.expectedSummary
      ? dailyClosingMeta.expectedSummary
      : fallbackBreakdown;
  const expectedCashPaise = cashSummary.systemCashPaise;
  const latestClosing = useMemo(
    () =>
      dailyClosings.length > 0
        ? [...dailyClosings].sort((a, b) => b.date.localeCompare(a.date))[0]
        : null,
    [dailyClosings]
  );

  const reconciledCount = useMemo(
    () => dailyClosings.filter((dc) => dc.status === "RECONCILED").length,
    [dailyClosings]
  );
  const flaggedCount = useMemo(
    () => dailyClosings.filter((dc) => dc.status !== "RECONCILED").length,
    [dailyClosings]
  );

  const todayAlreadyClosed = Boolean(
    dailyClosingMeta?.alreadyClosed ||
      (targetDate && dailyClosings.some((dc) => dc.date === targetDate))
  );

  const filteredClosings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = dailyClosings.filter((dc) => {
      if (statusFilter === "RECONCILED" && dc.status !== "RECONCILED") {
        return false;
      }
      if (statusFilter === "FLAGGED" && dc.status === "RECONCILED") {
        return false;
      }
      if (!q) return true;
      return (
        dc.date.toLowerCase().includes(q) ||
        dc.closedBy.toLowerCase().includes(q) ||
        (dc.reason || "").toLowerCase().includes(q)
      );
    });

    if (sortKey === "variance") {
      return [...list].sort((a, b) => {
        const av = Math.abs(a.variancePaise ?? rupeesToPaise(a.variance));
        const bv = Math.abs(b.variancePaise ?? rupeesToPaise(b.variance));
        return bv - av;
      });
    }
    return [...list].sort((a, b) => b.date.localeCompare(a.date));
  }, [dailyClosings, statusFilter, searchQuery, sortKey]);

  const handleOpenDrawer = () => {
    const resolved = targetDate || getIstTodayDate();
    if (!targetDate) setTargetDate(resolved);
    setShowClosingDrawer(true);
  };

  useRegisterMobileActions(
    {
      hideMobileSearch: true,
      menuItems:
        authReady && !isPlatformAdmin
          ? [
              {
                id: "payments-ledger",
                label: "Payments Ledger",
                icon: ArrowLeft,
                onClick: () => router.push("/payments"),
              },
              {
                id: "dues-reminders",
                label: "Dues & Reminders",
                icon: MessageCircle,
                onClick: () => router.push("/students?tab=dues"),
              },
              {
                id: "finance-controls",
                label: "Finance Controls",
                icon: ShieldCheck,
                onClick: () => router.push("/payments/controls"),
              },
              {
                id: "refresh-closings",
                label: "Refresh",
                icon: RefreshCw,
                onClick: () => {
                  const resolved = targetDate || getIstTodayDate();
                  void refreshDailyClosing(resolved);
                  void retryHydration();
                },
              },
            ]
          : [],
      fab:
        authReady && !isPlatformAdmin
          ? {
              label: "Close Day",
              onClick: handleOpenDrawer,
              hidden: showClosingDrawer || Boolean(selectedClosing),
            }
          : null,
    },
    [authReady, isPlatformAdmin, showClosingDrawer, selectedClosing, targetDate]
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
        description="Daily cash closings belong to individual library tenants."
        backHref="/admin"
        backLabel="Open Platform Console"
      />
    );
  }

  const desktopOverflowItems: PageHeaderOverflowItem[] = [
    {
      id: "payments-ledger",
      label: "Payments Ledger",
      icon: ArrowLeft,
      onClick: () => router.push("/payments"),
    },
    {
      id: "dues-reminders",
      label: "Dues & Reminders",
      icon: MessageCircle,
      onClick: () => router.push("/students?tab=dues"),
    },
    {
      id: "finance-controls",
      label: "Finance Controls",
      icon: ShieldCheck,
      onClick: () => router.push("/payments/controls"),
    },
    {
      id: "refresh-closings",
      label: "Refresh",
      icon: RefreshCw,
      onClick: () => {
        const resolved = targetDate || getIstTodayDate();
        void refreshDailyClosing(resolved);
        void retryHydration();
      },
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Daily Closing"
        subtitle="Count drawer cash at day-end, spot differences, and view past closings."
        hideOnMobile
        overflowItems={desktopOverflowItems}
        actions={
          <Button onClick={handleOpenDrawer}>
            {!todayAlreadyClosed && (
              <GuidingDot
                tone="amber"
                size="xs"
                placement="top-right"
                ringSurface="page"
                pulse
              />
            )}
            <Lock className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Close Day</span>
          </Button>
        }
      />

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

      <SummaryStrip
        mainLabel="Today's closing"
        mainValue={todayAlreadyClosed ? "Done" : "Not done"}
        secondary={[
          ...(isBlindMode
            ? [{ label: "Blind Mode" }]
            : [
                {
                  label: "expected",
                  value: formatWholeRupees(expectedCashPaise),
                },
              ]),
          { label: "closings", value: dailyClosings.length },
          {
            label: "flagged",
            value: flaggedCount,
            tone: flaggedCount > 0 ? "warn" : "default",
          },
        ]}
        desktopItems={[
          {
            label: "Today's Closing",
            value: todayAlreadyClosed ? "Done" : "Not done",
            tone: todayAlreadyClosed ? "ok" : "warn",
          },
          {
            label: "Expected Cash",
            value: isBlindMode ? "Blind Mode" : formatWholeRupees(expectedCashPaise),
          },
          {
            label: "Total Closings",
            value: dailyClosings.length,
          },
          {
            label: "Flagged Variances",
            value: flaggedCount,
            tone: flaggedCount > 0 ? "warn" : "default",
          },
        ]}
        breakdownTitle="Cash Drawer Register"
        breakdownContent={
          isBlindMode && !latestClosing
            ? undefined
            : (close) => {
                const resolvedDateLabel = formatShortDate(
                  targetDate || getIstTodayDate()
                );
                const latestSystemPaise = latestClosing
                  ? latestClosing.systemCashPaise ??
                    rupeesToPaise(latestClosing.systemCash)
                  : 0;
                const latestCountedPaise = latestClosing
                  ? latestClosing.countedCashPaise ??
                    rupeesToPaise(latestClosing.countedCash)
                  : 0;
                const latestVariancePaise = latestClosing
                  ? latestClosing.variancePaise ??
                    rupeesToPaise(latestClosing.variance)
                  : 0;

                return (
                  <div className="space-y-4">
                    {!isBlindMode && (
                      <section aria-label="Today's Cash Register Equation" className="space-y-2">
                        <div className="flex items-center justify-between">
                          <h4 className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                            Cash Register Formula ({resolvedDateLabel})
                          </h4>
                        </div>
                        <dl className="rounded-card border border-line bg-surface overflow-hidden">
                          <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                            <dt className="text-secondary text-ink-2">
                              Cash from Admissions
                            </dt>
                            <dd className="text-row font-medium text-ok tabular-nums">
                              + {formatPaise(cashSummary.cashAdmissionsPaise)}
                            </dd>
                          </div>
                          <div className="px-3.5 py-2.5 border-t border-line flex items-center justify-between gap-3">
                            <dt className="text-secondary text-ink-2">
                              Cash from Dues &amp; Renewals
                            </dt>
                            <dd className="text-row font-medium text-fg tabular-nums">
                              + {formatPaise(cashSummary.cashDuesPaise)}
                            </dd>
                          </div>
                          <div className="px-3.5 py-2.5 border-t border-line flex items-center justify-between gap-3">
                            <dt className="text-secondary text-ink-2">
                              Cash Refunds Issued
                            </dt>
                            <dd
                              className={`text-row font-medium tabular-nums ${
                                cashSummary.cashRefundsPaise > 0 ? "text-bad" : "text-fg-3"
                              }`}
                            >
                              {cashSummary.cashRefundsPaise > 0
                                ? `- ${formatPaise(cashSummary.cashRefundsPaise)}`
                                : formatPaise(0)}
                            </dd>
                          </div>
                          <div className="px-3.5 py-3 border-t border-dashed border-line-strong bg-sunken/50 flex items-center justify-between gap-3">
                            <dt className="text-row font-semibold text-fg">
                              Expected Drawer Cash
                            </dt>
                            <dd className="text-price font-bold text-fg tabular-nums">
                              {formatPaise(expectedCashPaise)}
                            </dd>
                          </div>
                        </dl>
                      </section>
                    )}

                    {latestClosing && (
                      <section aria-label="Latest Closing Audit" className="space-y-2">
                        <h4 className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                          Latest Closing Audit
                        </h4>
                        <div className="rounded-card border border-line bg-surface overflow-hidden">
                          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-line">
                            <div className="min-w-0">
                              <p className="text-row font-semibold text-fg">
                                {formatShortDate(latestClosing.date)}
                              </p>
                              <p className="text-caption text-fg-3 truncate">
                                Closed by {latestClosing.closedBy}
                              </p>
                            </div>
                            <Badge
                              variant={
                                latestClosing.status === "RECONCILED"
                                  ? "active"
                                  : "expiring"
                              }
                              dot
                            >
                              {latestClosing.status === "RECONCILED"
                                ? "Reconciled"
                                : "Flagged"}
                            </Badge>
                          </div>

                          <dl className="grid grid-cols-3 gap-px bg-line">
                            <div className="bg-surface px-3 py-2.5 min-w-0">
                              <dt className="text-overline uppercase tracking-[0.06em] text-fg-3 truncate">
                                System
                              </dt>
                              <dd className="mt-0.5 text-secondary font-semibold text-fg tabular-nums truncate">
                                {formatWholeRupees(latestSystemPaise)}
                              </dd>
                            </div>
                            <div className="bg-surface px-3 py-2.5 min-w-0">
                              <dt className="text-overline uppercase tracking-[0.06em] text-fg-3 truncate">
                                Counted
                              </dt>
                              <dd className="mt-0.5 text-secondary font-semibold text-fg tabular-nums truncate">
                                {formatWholeRupees(latestCountedPaise)}
                              </dd>
                            </div>
                            <div className="bg-surface px-3 py-2.5 min-w-0">
                              <dt className="text-overline uppercase tracking-[0.06em] text-fg-3 truncate">
                                Variance
                              </dt>
                              <dd
                                className={`mt-0.5 text-secondary font-semibold tabular-nums truncate ${
                                  latestVariancePaise !== 0 ? "text-bad" : "text-ok"
                                }`}
                              >
                                {formatWholeRupees(latestVariancePaise)}
                              </dd>
                            </div>
                          </dl>

                          {latestClosing.reason && (
                            <div className="px-3.5 py-2 border-t border-line bg-warn-bg text-caption text-warn">
                              Note: {latestClosing.reason}
                            </div>
                          )}
                        </div>
                      </section>
                    )}

                    {!todayAlreadyClosed && (
                      <Button
                        type="button"
                        variant="primary"
                        size="lg"
                        onClick={() => {
                          close();
                          handleOpenDrawer();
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

      <ControlsRow
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search date, staff, or audit note..."
        filterAriaLabel="Filter cash closings"
        filterValue={statusFilter}
        onFilterChange={(next) =>
          setStatusFilter((prev) =>
            next === "ALL" ? "ALL" : prev === next ? "ALL" : (next as ClosingStatusFilter)
          )
        }
        chips={[
          { value: "ALL", label: "All", count: dailyClosings.length },
          { value: "RECONCILED", label: "Reconciled", count: reconciledCount },
          {
            value: "FLAGGED",
            label: "Variance flagged",
            count: flaggedCount,
            dotTone: flaggedCount > 0 ? "amber" : undefined,
          },
        ]}
        resultCount={filteredClosings.length}
        resultNoun={filteredClosings.length === 1 ? "closing" : "closings"}
        sortValue={sortKey}
        defaultSortValue="default"
        onSortChange={setSortKey}
        onSortReset={() => setSortKey("default")}
        sortOptions={[
          { key: "default", label: "Newest first" },
          { key: "variance", label: "Largest variance" },
        ]}
      />

      <Section variant="list">
        {/* Mobile & Tablet Closings Rows */}
        <div className="lg:hidden">
          {filteredClosings.length === 0 ? (
            <div className="py-10 px-4 text-center text-fg-3 space-y-2.5">
              <p className="text-sm font-medium text-fg">
                {dailyClosings.length === 0
                  ? "No daily cash closings committed yet."
                  : "No closings match your filter."}
              </p>
              {dailyClosings.length === 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  icon={Lock}
                  onClick={handleOpenDrawer}
                >
                  Close Today&apos;s Drawer
                </Button>
              )}
            </div>
          ) : (
            filteredClosings.map((dc, idx) => {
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
                  context={[
                    `Counted ${formatPaise(cntPaise)}`,
                    dc.closedBy,
                  ]}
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

        {/* Desktop Table */}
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
              {filteredClosings.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 px-6 text-center text-fg-3"
                  >
                    <div className="space-y-2.5">
                      <p className="text-sm font-medium text-fg">
                        {dailyClosings.length === 0
                          ? "No daily cash closings committed yet."
                          : "No closings match your filter."}
                      </p>
                      {dailyClosings.length === 0 && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="md"
                          icon={Lock}
                          onClick={handleOpenDrawer}
                        >
                          Close Today&apos;s Drawer
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredClosings.map((dc) => {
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
                        <Badge variant={isReconciled ? "active" : "expiring"}>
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

      {selectedClosing && (
        <MobileDetailSheet
          isOpen={true}
          onClose={() => setSelectedClosing(null)}
          title={formatShortDate(
            selectedClosing.date,
            targetDate || undefined
          )}
          subtitle={`Closed by ${selectedClosing.closedBy}`}
          fields={[
            {
              label: "Status",
              value:
                selectedClosing.status === "RECONCILED"
                  ? "Reconciled"
                  : "Variance flagged",
            },
            {
              label: "System Cash",
              value: formatPaise(
                selectedClosing.systemCashPaise ??
                  rupeesToPaise(selectedClosing.systemCash)
              ),
              mono: true,
            },
            {
              label: "Counted Cash",
              value: formatPaise(
                selectedClosing.countedCashPaise ??
                  rupeesToPaise(selectedClosing.countedCash)
              ),
              mono: true,
            },
            {
              label: "Variance",
              value: formatPaise(
                selectedClosing.variancePaise ??
                  rupeesToPaise(selectedClosing.variance)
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

      <DailyClosingDrawer
        isOpen={showClosingDrawer}
        onClose={() => setShowClosingDrawer(false)}
        targetDate={targetDate}
      />
    </div>
  );
}
