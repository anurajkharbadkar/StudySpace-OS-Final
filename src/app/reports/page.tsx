"use client";

import React, { useEffect, useState } from "react";
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  IndianRupee,
  CreditCard,
  Smartphone,
  AlertTriangle,
  RefreshCw,
  MessageCircle,
  Clock,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useLanguage } from "@/context/LanguageContext";
import { Section } from "@/components/ui/Section";
import { SummaryBar } from "@/components/ui/SummaryBar";
import { RecordRow } from "@/components/ui/RecordRow";
import { SortControl } from "@/components/ui/SortControl";
import { useModuleSort } from "@/hooks/useModuleSort";
import {
  compareNames,
  compareNullableNumber,
  type DuesReportSortKey,
} from "@/lib/domain/sorting";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Button, buttonClasses } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { computeDuesAgeing, buildDuesReminderWhatsAppUrl } from "@/lib/domain/dues-ageing";
import { computeMembershipMetrics } from "@/lib/domain/membership-metrics";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
import { downloadXlsx } from "@/lib/domain/xlsx-export";
import type { LeadFunnelReport } from "@/lib/domain/student-leads";

export default function ReportsPage() {
  const {
    exportCsv,
    payments,
    expenses,
    seats,
    students,
    shifts,
    plans,
    branches,
    attendance,
    currentTenantId,
    sessionUser,
    isAuthReady,
    isHydrating,
    hydrationError,
    hasUserPermission,
    retryHydration,
    showToast,
  } = useStudySpace();
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [planFilter, setPlanFilter] = useState("");
  const [isQueuingReminders, setIsQueuingReminders] = useState(false);
  const [analytics, setAnalytics] = useState<{
    attendanceHeatmap: Array<{ hour: string; checkIns: number }>;
    cohortRetention: Array<{ month: string; totalJoined: number; stillActive: number; retentionPercent: number }>;
  } | null>(null);
  const [leadReport, setLeadReport] = useState<LeadFunnelReport | null>(null);
  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const { locale } = useLanguage();
  const {
    sortKey: duesSortKey,
    defaultKey: duesDefaultKey,
    setSortKey: setDuesSortKey,
    resetSort: resetDuesSort,
    stabilizeOrder: stabilizeDuesOrder,
  } = useModuleSort<DuesReportSortKey | "highest_amount">({
    moduleKey: "reports_dues",
    userId: sessionUser?.id || currentTenantId,
  });
  const [todayIso, setTodayIso] = useState("2026-12-02");
  useEffect(() => {
    setTodayIso(new Date().toISOString().slice(0, 10));
    fetch("/api/reports/analytics")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.success && Array.isArray(j.attendanceHeatmap)) setAnalytics(j);
      })
      .catch(() => undefined);
    if (hasUserPermission("LEAD_REPORTS")) {
      const qs = branchFilter ? `?branchId=${encodeURIComponent(branchFilter)}` : "";
      fetch(`/api/student-leads/reports${qs}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (j?.success && j.report) setLeadReport(j.report as LeadFunnelReport);
        })
        .catch(() => undefined);
    }
  }, [branchFilter, hasUserPermission]);
  const filteredStudents = students.filter((s) => {
    if (branchFilter && s.branchId !== branchFilter) return false;
    if (planFilter && s.activeMembership?.planId !== planFilter) return false;
    return true;
  });
  const allowedStudentIds =
    branchFilter || planFilter ? new Set(filteredStudents.map((s) => s.id)) : null;

  const filteredPayments = payments.filter((p) => {
    if (allowedStudentIds && !allowedStudentIds.has(p.studentId)) return false;
    const pDate = (p.date || "").slice(0, 10);
    if (dateFrom && pDate < dateFrom) return false;
    if (dateTo && pDate > dateTo) return false;
    return true;
  });

  const filteredExpenses = expenses.filter((e) => {
    const eDate = (e.date || "").slice(0, 10);
    if (dateFrom && eDate < dateFrom) return false;
    if (dateTo && eDate > dateTo) return false;
    return true;
  });

  const filteredSeats = branchFilter
    ? seats.filter((s) => s.branchId === branchFilter)
    : seats;

  const duesAgeing = computeDuesAgeing(filteredStudents, todayIso);
  const membershipMetrics = computeMembershipMetrics({
    students: filteredStudents,
    payments: filteredPayments,
    shifts,
    seats: filteredSeats,
    plans,
    todayIso,
  });
  const sortedDuesItems = stabilizeDuesOrder(
    [...duesAgeing.items].sort((a, b) => {
      let cmp = 0;
      if (duesSortKey === "name_asc") {
        cmp = compareNames(a.studentName, b.studentName);
      } else if (duesSortKey === "highest_amount") {
        cmp = compareNullableNumber(a.balanceDuePaise, b.balanceDuePaise, "desc");
      } else {
        cmp = compareNullableNumber(a.daysOverdue, b.daysOverdue, "desc");
        if (cmp === 0) {
          cmp = compareNullableNumber(a.balanceDuePaise, b.balanceDuePaise, "desc");
        }
      }
      if (cmp !== 0) return cmp;
      return compareNames(a.studentName, b.studentName) || a.studentId.localeCompare(b.studentId);
    }),
    (item) => item.studentId
  );

  // Metrics calculation (filtered)
  let totalCollectionsPaise = 0;
  let cashCollectionsPaise = 0;
  let upiCollectionsPaise = 0;
  let cardCollectionsPaise = 0;
  const pnlMap = new Map<string, { month: string; revenuePaise: number; expensePaise: number }>();

  for (const p of filteredPayments) {
    const amt = p.amountPaise ?? rupeesToPaise(p.amount);
    totalCollectionsPaise += amt;
    if (p.method === "CASH") cashCollectionsPaise += amt;
    else if (p.method === "UPI") upiCollectionsPaise += amt;
    else if (p.method === "CARD") cardCollectionsPaise += amt;

    const mKey = (p.date || "").slice(0, 7) || "unknown";
    const row = pnlMap.get(mKey) || { month: mKey, revenuePaise: 0, expensePaise: 0 };
    row.revenuePaise += amt;
    pnlMap.set(mKey, row);
  }

  const totalExpensesPaise = filteredExpenses.reduce((acc, e) => {
    const amt = e.amountPaise ?? rupeesToPaise(e.amount);
    const mKey = (e.date || "").slice(0, 7) || "unknown";
    const row = pnlMap.get(mKey) || { month: mKey, revenuePaise: 0, expensePaise: 0 };
    row.expensePaise += amt;
    pnlMap.set(mKey, row);
    return acc + amt;
  }, 0);

  const monthlyPnL = Array.from(pnlMap.values())
    .sort((a, b) => b.month.localeCompare(a.month))
    .slice(0, 6);

  const netBalancePaise = totalCollectionsPaise - totalExpensesPaise;

  const totalSeats = filteredSeats.length;
  const occupiedSeats = filteredSeats.filter((s) => {
    const derived = deriveSeatStatusForShift(s, filteredStudents);
    return derived.status === "OCCUPIED" || derived.status === "EXPIRING";
  }).length;
  const occupancyRate = totalSeats > 0 ? Math.round((occupiedSeats / totalSeats) * 100) : 0;

  const handleDownloadXlsx = (key: "students" | "payments" | "attendance" | "memberships") => {
    if (key === "students") {
      downloadXlsx("studyspace-students.xlsx", "Students", [
        ["Student Code", "Full Name", "Phone", "Email", "Status", "Join Date", "Deposit (INR)", "Plan", "Shift", "Seat", "Balance Due (INR)"],
        ...filteredStudents.map((s) => [
          s.studentCode,
          s.fullName,
          s.phone,
          s.email || "",
          s.status,
          s.joinDate,
          s.deposit || 0,
          s.activeMembership?.planName || "None",
          s.activeMembership?.shiftName || "None",
          s.activeMembership?.seatCode || "None",
          s.activeMembership?.balanceDue || 0,
        ]),
      ]);
      return;
    }
    if (key === "payments") {
      downloadXlsx("studyspace-payments.xlsx", "Payments", [
        ["Receipt No", "Date", "Student Name", "Phone", "Amount (INR)", "Method", "Ref ID", "Plan", "Seat", "Balance Remaining (INR)"],
        ...filteredPayments.map((p) => [
          p.receiptNo,
          p.date,
          p.studentName,
          p.studentPhone,
          p.amount,
          p.method,
          p.refId || "",
          p.planName,
          p.seatCode,
          p.balanceRemaining,
        ]),
      ]);
      return;
    }
    if (key === "attendance") {
      downloadXlsx("studyspace-attendance.xlsx", "Attendance", [
        ["Date", "Time", "Student Name", "Phone", "Seat", "Shift", "Type"],
        ...attendance.map((a) => [
          a.date,
          a.timestamp,
          a.studentName,
          a.studentPhone,
          a.seatCode,
          a.shiftName,
          a.type,
        ]),
      ]);
      return;
    }
    downloadXlsx("studyspace-memberships.xlsx", "Memberships", [
      ["Student Code", "Student Name", "Plan", "Shift", "Seat", "Start Date", "End Date", "Status", "Fee (INR)", "Paid (INR)", "Due (INR)"],
      ...filteredStudents
        .filter((s) => s.activeMembership)
        .map((s) => {
          const m = s.activeMembership!;
          return [s.studentCode, s.fullName, m.planName, m.shiftName, m.seatCode, m.startDate, m.endDate, m.status, m.fee, m.paidAmount, m.balanceDue];
        }),
    ]);
  };

  const handleBulkQueueReminders = async () => {
    if (sortedDuesItems.length === 0) return;
    setIsQueuingReminders(true);
    try {
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entries: sortedDuesItems.slice(0, 25).map((item) => ({
            studentId: item.studentId,
            studentName: item.studentName,
            kind: "DUES" as const,
            locale,
          })),
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        count?: number;
        skippedOptOutCount?: number;
        error?: string;
      };
      if (!res.ok || !data.success) {
        showToast(data.error || "Failed to queue reminders.", "error");
        return;
      }
      const skipNote =
        data.skippedOptOutCount && data.skippedOptOutCount > 0
          ? ` (${data.skippedOptOutCount} opted out)`
          : "";
      showToast(`Logged ${data.count ?? 0} dues reminders${skipNote}.`, "success");
    } catch {
      showToast("Network error while logging reminders.", "error");
    } finally {
      setIsQueuingReminders(false);
    }
  };

  if (!authReady) {
    return (
      <div
        data-testid="loading-skeleton"
        aria-busy="true"
        className="space-y-4 animate-pulse"
      >
        <div className="h-7 w-48 rounded-control bg-sunken" />
        <div className="h-24 rounded-container bg-sunken" />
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

  if (!hasUserPermission("REPORTS_FINANCIAL_VIEW") && !hasUserPermission("CSV_EXPORT")) {
    return (
      <AccessRestrictedCard
        title="Reports Access Restricted"
        description="Your role does not currently have permission to view financial reports or CSV exports."
      />
    );
  }

  const exportRows = [
    {
      key: "students" as const,
      title: "Student Register",
      description: "All profiles, phone numbers, assigned seats, and balance dues.",
      iconBg: "bg-ok-tint text-ok",
      allowed: hasUserPermission("CSV_EXPORT"),
    },
    {
      key: "payments" as const,
      title: "Payments Ledger",
      description: "Monotonic receipt sequence, tender methods, reference numbers.",
      iconBg: "bg-accent-soft text-accent",
      allowed: hasUserPermission("REPORTS_FINANCIAL_VIEW"),
    },
    {
      key: "attendance" as const,
      title: "Attendance Audit",
      description: "Complete check-in/out timestamps, shift allocations, student codes.",
      iconBg: "bg-info-tint text-info",
      allowed: hasUserPermission("CSV_EXPORT"),
    },
    {
      key: "memberships" as const,
      title: "Memberships & Dues Export",
      description: "Pass status, plan, shift, seat, validity window, paid and balance due.",
      iconBg: "bg-warn-tint text-warn",
      allowed: hasUserPermission("CSV_EXPORT"),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="hidden lg:block">
        <h1 className="text-xl font-semibold tracking-tight text-fg">
          Reports &amp; Data Exports
        </h1>
        <p className="text-caption text-fg-3 mt-0.5">
          Reconcile collections, track facility margins, and export audit-ready CSV and Excel reports.
        </p>
      </div>

      {/* Report Filters (RPT-02) */}
      <div className="bg-surface rounded-container border border-line p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-caption items-end">
        <div>
          <label className="block font-semibold text-fg-2 mb-1">From Date</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
          />
        </div>
        <div>
          <label className="block font-semibold text-fg-2 mb-1">To Date</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
          />
        </div>
        <div>
          <label className="block font-semibold text-fg-2 mb-1">Branch</label>
          <SelectDropdown
            className="w-full"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            options={[
              { value: "", label: "All Branches" },
              ...branches.map((b) => ({ value: b.id, label: b.name })),
            ]}
          />
        </div>
        <div>
          <label className="block font-semibold text-fg-2 mb-1">Plan</label>
          <SelectDropdown
            className="w-full"
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            options={[
              { value: "", label: "All Plans" },
              ...plans.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
        </div>
        <div>
          <Button
            variant="secondary"
            onClick={() => {
              setDateFrom("");
              setDateTo("");
              setBranchFilter("");
              setPlanFilter("");
            }}
            className="w-full"
          >
            Reset Filters
          </Button>
        </div>
      </div>

      {/* Hydration Error & Loading States */}
      {hydrationError && (
        <div
          role="alert"
          className="p-4 rounded-control bg-bad-tint border border-line flex items-center justify-between gap-3 text-caption text-bad"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-bad shrink-0" />
            <span>{hydrationError}</span>
          </div>
          <Button
            variant="danger"
            size="sm"
            onClick={() => void retryHydration()}
            className="shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </Button>
        </div>
      )}

      {isHydrating && (
        <div
          data-testid="loading-skeleton"
          aria-busy="true"
          className="h-20 rounded-container bg-sunken border border-line animate-pulse"
        />
      )}

      {/* Financial Health Summary */}
      <SummaryBar
        items={[
          {
            label: "Gross Revenue",
            value: formatPaise(totalCollectionsPaise),
            subLabel: "Admissions & renewals",
            tone: "ok",
          },
          {
            label: "Overhead",
            value: formatPaise(totalExpensesPaise),
            subLabel: "Rent, power & upkeep",
            tone: totalExpensesPaise > 0 ? "bad" : "default",
          },
          {
            label: "Net Margin",
            value: formatPaise(netBalancePaise),
            subLabel: "Collections minus expenses",
            tone: netBalancePaise < 0 ? "bad" : "default",
          },
          {
            label: "Occupancy",
            value: `${occupancyRate}%`,
            subLabel: `${occupiedSeats} of ${totalSeats} desks`,
          },
        ]}
      />

      {/* Detailed Collections Breakdown & CSV Data Exports */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Payment Methods Split */}
        <Section variant="card" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-fg text-sm">Collections by Tender Method</h2>
            <span className="text-overline text-fg-3 font-medium">All-time</span>
          </div>

          <div className="space-y-3.5">
            <div>
              <div className="flex items-center justify-between text-caption mb-1.5">
                <span className="flex items-center gap-1.5 font-medium text-fg-2">
                  <Smartphone className="w-3.5 h-3.5 text-accent" />
                  UPI / QR Transfers
                </span>
                <span className="tabular-nums font-semibold text-fg">{formatPaise(upiCollectionsPaise)}</span>
              </div>
              <div className="h-2 rounded-full bg-sunken overflow-hidden">
                <div
                  className="h-full bg-accent rounded-full"
                  style={{
                    width: `${totalCollectionsPaise > 0 ? (upiCollectionsPaise / totalCollectionsPaise) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-caption mb-1.5">
                <span className="flex items-center gap-1.5 font-medium text-fg-2">
                  <IndianRupee className="w-3.5 h-3.5 text-ok" />
                  Cash Drawer
                </span>
                <span className="tabular-nums font-semibold text-fg">{formatPaise(cashCollectionsPaise)}</span>
              </div>
              <div className="h-2 rounded-full bg-sunken overflow-hidden">
                <div
                  className="h-full bg-ok-dot rounded-full"
                  style={{
                    width: `${totalCollectionsPaise > 0 ? (cashCollectionsPaise / totalCollectionsPaise) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-caption mb-1.5">
                <span className="flex items-center gap-1.5 font-medium text-fg-2">
                  <CreditCard className="w-3.5 h-3.5 text-info" />
                  Card &amp; POS Swipe
                </span>
                <span className="tabular-nums font-semibold text-fg">{formatPaise(cardCollectionsPaise)}</span>
              </div>
              <div className="h-2 rounded-full bg-sunken overflow-hidden">
                <div
                  className="h-full bg-info-dot rounded-full"
                  style={{
                    width: `${totalCollectionsPaise > 0 ? (cardCollectionsPaise / totalCollectionsPaise) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </Section>

        {/* 1-Click CSV Data Exports (Flat list, zero nested borders) */}
        <Section variant="bleed" className="lg:col-span-2">
          <div className="px-4 sm:px-6 py-4 border-b border-line">
            <h2 className="font-semibold text-fg text-sm">One-Click CSV / Excel Exports</h2>
            <p className="text-caption text-fg-3 mt-0.5">
              Download raw operational tables formatted for Excel, accounting software, or CA filing.
            </p>
          </div>

          <div className="divide-y divide-line">
            {exportRows.map((row) => (
              <div
                key={row.key}
                className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className={`w-9 h-9 rounded-control flex items-center justify-center shrink-0 ${row.iconBg}`}>
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-sm text-fg">{row.title}</h3>
                    <p className="text-caption text-fg-3 mt-0.5">{row.description}</p>
                  </div>
                </div>
                {row.allowed ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        if (row.key === "memberships") {
                          window.open(
                            "/api/reports/memberships/export",
                            "_blank",
                            "noopener,noreferrer"
                          );
                        } else {
                          exportCsv(row.key);
                        }
                      }}
                      className="shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download CSV
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleDownloadXlsx(row.key)}
                      className="shrink-0"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      .xlsx
                    </Button>
                  </div>
                ) : (
                  <span className="text-caption font-medium text-fg-3 shrink-0">
                    Restricted by role
                  </span>
                )}
              </div>
            ))}
          </div>
        </Section>
      </div>

      {/* Membership Lifecycle Metrics & Shift Occupancy */}
      <Section variant="bleed">
        <div className="px-4 sm:px-6 py-4 border-b border-line">
          <h2 className="text-sm font-semibold text-fg">
            Membership Retention &amp; Shift Occupancy
          </h2>
          <p className="text-caption text-fg-3 mt-0.5">
            7-day renewal rate, churn, paused passes, and seat occupancy across shifts.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-line border-b border-line bg-sunken text-caption tabular-nums">
          <div className="px-4 sm:px-6 py-3 flex flex-col gap-0.5">
            <span className="text-overline font-semibold text-fg-3 uppercase tracking-wider">
              7d Renewal Rate
            </span>
            <span className="text-sm font-semibold text-accent">
              {membershipMetrics.renewalRatePercent}%
            </span>
          </div>
          <div className="px-4 sm:px-6 py-3 flex flex-col gap-0.5">
            <span className="text-overline font-semibold text-fg-3 uppercase tracking-wider">
              Active Passes
            </span>
            <span className="text-sm font-semibold text-fg">
              {membershipMetrics.activeCount}
            </span>
          </div>
          <div className="px-4 sm:px-6 py-3 flex flex-col gap-0.5">
            <span className="text-overline font-semibold text-fg-3 uppercase tracking-wider">
              Paused
            </span>
            <span className="text-sm font-semibold text-fg">
              {membershipMetrics.pausedCount}
            </span>
          </div>
          <div className="px-4 sm:px-6 py-3 flex flex-col gap-0.5">
            <span className="text-overline font-semibold text-fg-3 uppercase tracking-wider">
              Churn (Ended)
            </span>
            <span className="text-sm font-semibold text-bad">
              {membershipMetrics.churnCount}
            </span>
          </div>
        </div>

        {membershipMetrics.occupancyByShift.length > 0 && (
          <div className="px-4 sm:px-6 py-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {membershipMetrics.occupancyByShift.map((sh) => (
              <div key={sh.shiftId} className="space-y-1 text-caption">
                <div className="flex justify-between">
                  <span className="font-medium text-fg-2">{sh.shiftName}</span>
                  <span className="tabular-nums text-fg-2">
                    {sh.occupiedCount}/{sh.totalSeats} ({sh.occupancyPercent}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-sunken overflow-hidden">
                  <div
                    className="h-full bg-brand rounded-full"
                    style={{ width: `${sh.occupancyPercent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* Monthly Branch P&L Statement (ACC-06) */}
      {monthlyPnL.length > 0 && (
        <Section variant="bleed">
          <div className="px-4 sm:px-6 py-4 border-b border-line">
            <h2 className="text-sm font-semibold text-fg">Monthly Branch P&amp;L</h2>
            <p className="text-caption text-fg-3 mt-0.5">
              Revenue versus recorded operating expenses grouped by calendar month.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-caption">
              <thead className="sticky top-0 z-10 bg-page">
                <tr className="h-10 border-b border-line text-fg-3 text-overline uppercase tracking-wider">
                  <th className="py-2 px-4 sm:px-6">Month</th>
                  <th className="py-2 px-4">Revenue</th>
                  <th className="py-2 px-4">Expenses</th>
                  <th className="py-2 px-4 sm:px-6 text-right">Net Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {monthlyPnL.map((row) => {
                  const net = row.revenuePaise - row.expensePaise;
                  return (
                    <tr key={row.month} className="h-[52px] hover:bg-sunken transition-colors">
                      <td className="py-2 px-4 sm:px-6 font-semibold text-fg whitespace-nowrap">
                        {row.month}
                      </td>
                      <td className="py-2 px-4 text-ok whitespace-nowrap">
                        {formatPaise(row.revenuePaise)}
                      </td>
                      <td className="py-2 px-4 text-fg-2 whitespace-nowrap">
                        {formatPaise(row.expensePaise)}
                      </td>
                      <td
                        className={`py-2 px-4 sm:px-6 text-right font-semibold whitespace-nowrap ${
                          net >= 0 ? "text-accent" : "text-bad"
                        }`}
                      >
                        {formatPaise(net)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {/* Dues Ageing & One-Tap Multilingual WhatsApp Reminders */}
      <Section variant="bleed">
        <div className="px-4 sm:px-6 py-4 border-b border-line flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-fg flex items-center gap-2">
              <Clock className="w-4 h-4 text-warn" />
              Dues Ageing &amp; One-Tap Reminders ({locale.toUpperCase()})
            </h2>
            <p className="text-caption text-fg-3 mt-0.5">
              Sorted oldest due first. Tap WhatsApp to send a pre-filled reminder in the selected language.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 self-start sm:self-center">
            <SortControl
              value={duesSortKey}
              defaultValue={duesDefaultKey}
              onChange={setDuesSortKey}
              onReset={resetDuesSort}
              options={[
                { key: "default", label: "Oldest & largest", description: "90+ days first, then amount high to low" },
                { key: "highest_amount", label: "Highest amount" },
                { key: "name_asc", label: "Student name" },
              ]}
            />
            <span className="tabular-nums text-caption font-semibold text-bad bg-bad-tint px-3 py-1 rounded-full">
              Total Dues: {formatPaise(duesAgeing.totalDuesPaise)}
            </span>
            {sortedDuesItems.length > 0 && (
              <Button
                size="sm"
                disabled={isQueuingReminders}
                onClick={() => void handleBulkQueueReminders()}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{isQueuingReminders ? "Logging..." : "Log Bulk Queue"}</span>
              </Button>
            )}
          </div>
        </div>

        {/* Hairline-divided ageing buckets (no nested card borders) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-line border-b border-line bg-sunken">
          {(["0-7d", "8-15d", "16-30d", "30+d"] as const).map((bucket) => (
            <div key={bucket} className="px-4 sm:px-6 py-3 flex flex-col gap-0.5">
              <span className="text-overline font-semibold text-fg-3 uppercase tracking-wider">
                {bucket}
              </span>
              <span className="tabular-nums text-sm font-semibold text-fg">
                {formatPaise(duesAgeing.buckets[bucket].totalPaise)}
              </span>
              <span className="text-overline text-fg-3 tabular-nums">
                {duesAgeing.buckets[bucket].count} member(s)
              </span>
            </div>
          ))}
        </div>

        {duesAgeing.items.length === 0 ? (
          <p className="px-4 sm:px-6 py-8 text-caption text-fg-3 text-center">
            No pending dues right now.
          </p>
        ) : (
          <>
            {/* Mobile & Tablet Rows */}
            <div className="lg:hidden">
              {sortedDuesItems.slice(0, 10).map((item, idx) => (
                <RecordRow
                  key={item.studentId}
                  title={item.studentName}
                  avatarText=""
                  status={{ tone: "bad", label: `Overdue ${item.bucket}` }}
                  context={[item.seatCode]}
                  keyMetric={formatPaise(item.balanceDuePaise)}
                  keyUnit="due"
                  keyTone="bad"
                  primaryAction={{
                    label: `Remind (${locale.toUpperCase()})`,
                    tone: "soft",
                    onClick: () =>
                      window.open(
                        buildDuesReminderWhatsAppUrl(item, locale),
                        "_blank",
                        "noopener,noreferrer"
                      ),
                  }}
                  showDivider={idx > 0}
                />
              ))}
            </div>

            {/* Desktop Rows */}
            <div className="hidden lg:block divide-y divide-line">
              {sortedDuesItems.slice(0, 10).map((item) => (
                <div
                  key={item.studentId}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 text-caption hover:bg-sunken transition-colors"
                >
                  <div className="min-w-0 flex items-center gap-3">
                    <span className="font-semibold text-fg truncate">
                      {item.studentName}
                    </span>
                    <span className="font-mono text-fg-3">
                      {item.seatCode}
                    </span>
                    <span className="inline-flex items-center text-bad font-medium">
                      Overdue {item.bucket}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <span className="tabular-nums text-bad font-semibold">
                      {formatPaise(item.balanceDuePaise)} due
                    </span>
                    <a
                      href={buildDuesReminderWhatsAppUrl(item, locale)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonClasses({
                        variant: "secondary",
                        size: "sm",
                        className: "bg-ok-tint text-ok border-transparent hover:brightness-95",
                      })}
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Remind ({locale.toUpperCase()})</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Section>

      {/* Lead Conversion & Source Funnel (LEAD_REPORTS) */}
      {leadReport && (
        <Section variant="bleed">
          <div className="px-4 sm:px-6 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-fg">
                Lead Conversion &amp; Source Funnel
              </h2>
              <p className="text-caption text-fg-3 mt-0.5">
                Enquiry velocity, conversion rate, source ROI, and lost reasons.
              </p>
            </div>
            <div className="flex flex-wrap gap-4 text-caption tabular-nums">
              <span>
                Total: <strong className="text-fg">{leadReport.totalLeads}</strong>
              </span>
              <span>
                Conversion: <strong className="text-ok">{leadReport.conversionRatePercent}%</strong>
              </span>
              <span>
                Median 1st Response:{" "}
                <strong className="text-fg">
                  {leadReport.medianResponseMinutes !== null
                    ? `${leadReport.medianResponseMinutes}m`
                    : "N/A"}
                </strong>
              </span>
            </div>
          </div>
          <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-6 text-caption">
            <div className="space-y-2.5">
              <p className="text-overline font-semibold uppercase tracking-wider text-fg-3">
                Pipeline Funnel
              </p>
              {leadReport.stages.map((st) => (
                <div key={st.stageId} className="space-y-1">
                  <div className="flex justify-between tabular-nums">
                    <span className="font-medium text-fg">{st.label}</span>
                    <span className="text-fg-2">
                      {st.count} ({st.percent}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-sunken overflow-hidden">
                    <div
                      className="h-full bg-accent rounded-full"
                      style={{ width: `${Math.min(100, st.percent)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-overline font-semibold uppercase tracking-wider text-fg-3">
                  Top Sources
                </p>
                <div className="divide-y divide-line border border-line rounded-control">
                  {leadReport.sources.length === 0 ? (
                    <p className="p-3 text-fg-3">No source data yet.</p>
                  ) : (
                    leadReport.sources.map((src) => (
                      <div key={src.source} className="px-3 py-2 flex justify-between tabular-nums">
                        <span className="font-medium text-fg">{src.source}</span>
                        <span className="text-fg-2">
                          {src.total} leads / {src.won} joined ({src.conversionPercent}%)
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {leadReport.lostReasons.length > 0 && (
                <div className="space-y-2">
                  <p className="text-overline font-semibold uppercase tracking-wider text-fg-3">
                    Lost Reasons
                  </p>
                  <div className="divide-y divide-line border border-line rounded-control">
                    {leadReport.lostReasons.map((lr) => (
                      <div key={lr.reason} className="px-3 py-2 flex justify-between tabular-nums">
                        <span className="text-fg">{lr.reason}</span>
                        <span className="font-semibold text-bad">{lr.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </Section>
      )}

      {/* Deep Analytics & Retention Cohorts (RPT-04..07) */}
      {analytics && (
        <Section variant="bleed">
          <div className="px-4 sm:px-6 py-4 border-b border-line">
            <h2 className="text-sm font-semibold text-fg">
              Peak Attendance Hours &amp; Cohort Retention
            </h2>
            <p className="text-caption text-fg-3 mt-0.5">
              Hourly check-in demand (06:00–23:00) and monthly member retention cohorts.
            </p>
          </div>
          <div className="p-4 sm:p-6 space-y-4">
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-caption tabular-nums">
              {(analytics.attendanceHeatmap || []).slice(0, 12).map((h) => (
                <div
                  key={h.hour}
                  className="p-2 rounded-control border border-line bg-sunken flex items-center justify-between"
                >
                  <span className="text-fg-2">{h.hour}</span>
                  <span className="font-semibold text-accent">{h.checkIns}</span>
                </div>
              ))}
            </div>
            {(analytics.cohortRetention || []).length > 0 && (
              <div className="divide-y divide-line border border-line rounded-control text-caption tabular-nums">
                {(analytics.cohortRetention || []).map((c) => (
                  <div key={c.month} className="px-4 py-2.5 flex items-center justify-between">
                    <span className="font-semibold text-fg">{c.month}</span>
                    <span className="text-fg-2">
                      {c.stillActive}/{c.totalJoined} active ({c.retentionPercent}%)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Section>
      )}
    </div>
  );
}
