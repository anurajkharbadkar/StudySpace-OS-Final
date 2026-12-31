"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Download,
  FileSpreadsheet,
  IndianRupee,
  CreditCard,
  Smartphone,
  AlertTriangle,
  RefreshCw,
  MessageCircle,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { Section } from "@/components/ui/Section";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { SummaryBar } from "@/components/ui/SummaryBar";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Button, buttonClasses } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { extractIsoDatePart, formatShortDate } from "@/lib/domain/formatters";
import { computeDuesAgeing } from "@/lib/domain/dues-ageing";
import { computeMembershipMetrics } from "@/lib/domain/membership-metrics";
import { computeSignedTaxRegisterRow } from "@/lib/domain/gst-invoice";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
import { downloadXlsx } from "@/lib/domain/xlsx-export";
import type { LeadFunnelReport } from "@/lib/domain/student-leads";

export default function ReportsPage() {
  const router = useRouter();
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
    sessionUser,
    isAuthReady,
    isHydrating,
    hydrationError,
    hasUserPermission,
    retryHydration,
  } = useStudySpace();
  const [reportTab, setReportTab] = useState<"exports" | "financial" | "analytics">("exports");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [planFilter, setPlanFilter] = useState("");
  const [analytics, setAnalytics] = useState<{
    attendanceHeatmap: Array<{ hour: string; checkIns: number }>;
    cohortRetention: Array<{ month: string; totalJoined: number; stillActive: number; retentionPercent: number }>;
  } | null>(null);
  const [leadReport, setLeadReport] = useState<LeadFunnelReport | null>(null);
  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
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
  const branchFilteredStudents = (students ?? []).filter((s) =>
    branchFilter ? s.branchId === branchFilter : true
  );
  const filteredStudents = branchFilteredStudents.filter((s) =>
    planFilter ? s.activeMembership?.planId === planFilter : true
  );
  const allowedStudentIds =
    branchFilter || planFilter ? new Set(filteredStudents.map((s) => s.id)) : null;

  const filteredPayments = (payments ?? []).filter((p) => {
    if (allowedStudentIds && !allowedStudentIds.has(p.studentId)) return false;
    const pDate = (p.date || "").slice(0, 10);
    if (dateFrom && pDate < dateFrom) return false;
    if (dateTo && pDate > dateTo) return false;
    return true;
  });

  const filteredExpenses = (expenses ?? []).filter((e) => {
    const expBranchId = (e as { branchId?: string }).branchId;
    if (branchFilter && expBranchId && expBranchId !== branchFilter) return false;
    const eDate = (e.date || "").slice(0, 10);
    if (dateFrom && eDate < dateFrom) return false;
    if (dateTo && eDate > dateTo) return false;
    return true;
  });

  const filteredSeats = branchFilter
    ? (seats ?? []).filter((s) => s.branchId === branchFilter)
    : (seats ?? []);

  const seatBranchByCode = new Map((seats ?? []).map((s) => [s.seatCode, s.branchId]));
  const studentBranchById = new Map((students ?? []).map((s) => [s.id, s.branchId]));
  const filteredAttendance = (attendance ?? []).filter((a) => {
    if (branchFilter) {
      const aBranch =
        a.branchId ??
        studentBranchById.get(a.studentId) ??
        seatBranchByCode.get(a.seatCode);
      if (aBranch && aBranch !== branchFilter) return false;
    }
    if (planFilter && allowedStudentIds && !allowedStudentIds.has(a.studentId)) {
      return false;
    }
    const aDate = extractIsoDatePart(a.date) || (a.date || "").slice(0, 10);
    if (dateFrom && aDate < dateFrom) return false;
    if (dateTo && aDate > dateTo) return false;
    return true;
  });

  const duesAgeing = computeDuesAgeing(filteredStudents, todayIso);
  useRegisterMobileActions(
    {
      hideMobileSearch: true,
      menuItems: [
        {
          id: "dues-reminders",
          label:
            duesAgeing.items.length > 0
              ? `Dues & Reminders (${duesAgeing.items.length})`
              : "Dues & Reminders",
          icon: MessageCircle,
          onClick: () => router.push("/students?tab=dues"),
        },
      ],
    },
    [duesAgeing.items.length]
  );

  const membershipMetrics = computeMembershipMetrics({
    students: filteredStudents,
    payments: filteredPayments,
    shifts,
    seats: filteredSeats,
    plans,
    todayIso,
  });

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

  const branchById = new Map((branches ?? []).map((b) => [b.id, b]));
  const defaultBranch = (branches ?? []).find((b) => b.isDefault) || (branches ?? [])[0];
  const resolvePaymentBranchGstin = (studentId: string) => {
    const bId = studentBranchById.get(studentId);
    const branch = (bId ? branchById.get(bId) : undefined) || defaultBranch;
    return branch?.gstin?.trim().toUpperCase() || "";
  };
  const taxSummary = filteredPayments.reduce(
    (acc, p) => {
      const amtPaise = p.amountPaise ?? rupeesToPaise(p.amount);
      const branchGstin = resolvePaymentBranchGstin(p.studentId);
      const tax = computeSignedTaxRegisterRow({
        amountPaise: amtPaise,
        branchGstin,
        transactionType: p.transactionType,
      });
      acc.grossPaise += tax.grossPaise;
      acc.taxablePaise += tax.taxableValuePaise;
      acc.cgstPaise += tax.cgstPaise;
      acc.sgstPaise += tax.sgstPaise;
      acc.totalTaxPaise += tax.totalTaxPaise;
      if (branchGstin) acc.hasRegisteredBranch = true;
      return acc;
    },
    {
      grossPaise: 0,
      taxablePaise: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      totalTaxPaise: 0,
      hasRegisteredBranch: (branches ?? []).some((b) => Boolean(b.gstin?.trim())),
    }
  );

  const netBalancePaise = totalCollectionsPaise - totalExpensesPaise;

  const totalSeats = filteredSeats.length;
  const occupiedSeats = filteredSeats.filter((s) => {
    const derived = deriveSeatStatusForShift(s, branchFilteredStudents);
    return derived.status === "OCCUPIED" || derived.status === "EXPIRING";
  }).length;
  const occupancyRate = totalSeats > 0 ? Math.round((occupiedSeats / totalSeats) * 100) : 0;

  const handleDownloadXlsx = (key: "students" | "payments" | "attendance" | "memberships" | "tax") => {
    if (key === "tax") {
      downloadXlsx("studyspace-gst-register.xlsx", "GST Tax Register", [
        [
          "Receipt No",
          "Date",
          "Supply Category",
          "SAC Code",
          "Place of Supply",
          "Member Name",
          "Transaction Type",
          "Gross (INR)",
          "Taxable Value (INR)",
          "CGST Rate (%)",
          "CGST (INR)",
          "SGST Rate (%)",
          "SGST (INR)",
          "Total Tax (INR)",
          "Payment Mode",
          "Branch GSTIN",
        ],
        ...filteredPayments.map((p) => {
          const amtPaise = p.amountPaise ?? rupeesToPaise(p.amount);
          const branchGstin = resolvePaymentBranchGstin(p.studentId);
          const txnType = p.transactionType || (amtPaise < 0 ? "REFUND" : "ADMISSION");
          const tax = computeSignedTaxRegisterRow({
            amountPaise: amtPaise,
            branchGstin,
            transactionType: txnType,
          });
          return [
            p.receiptNo,
            p.date,
            tax.supplyCategory,
            tax.sacCode,
            tax.placeOfSupply,
            p.studentName,
            txnType,
            Number((tax.grossPaise / 100).toFixed(2)),
            Number((tax.taxableValuePaise / 100).toFixed(2)),
            tax.cgstRatePercent,
            Number((tax.cgstPaise / 100).toFixed(2)),
            tax.sgstRatePercent,
            Number((tax.sgstPaise / 100).toFixed(2)),
            Number((tax.totalTaxPaise / 100).toFixed(2)),
            p.method,
            branchGstin,
          ];
        }),
      ]);
      return;
    }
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
        ...filteredAttendance.map((a) => [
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
    {
      key: "tax" as const,
      title: "CA & GST Tax Register",
      description: "SAC 998451 GSTR-1 invoice register with Taxable Value, CGST, SGST, and Credit Notes.",
      iconBg: "bg-accent-soft text-accent",
      allowed: hasUserPermission("REPORTS_FINANCIAL_VIEW"),
    },
  ];

  const desktopOverflowItems: PageHeaderOverflowItem[] = [
    {
      id: "dues-reminders",
      label:
        duesAgeing.items.length > 0
          ? `Dues & Reminders (${duesAgeing.items.length})`
          : "Dues & Reminders",
      icon: MessageCircle,
      onClick: () => router.push("/students?tab=dues"),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-5">
      <div data-guide="reports-header">
        <PageHeader
          title="Reports"
          subtitle="Reconcile collections, track facility margins, and export audit-ready CSV and Excel reports."
          hideOnMobile
          overflowItems={desktopOverflowItems}
          actions={
            <Link
              href="/students?tab=dues"
              className={buttonClasses({ variant: "secondary" })}
            >
              <MessageCircle className="w-4 h-4" />
              <span>
                Dues &amp; Reminders
                {duesAgeing.items.length > 0 ? ` (${duesAgeing.items.length})` : ""}
              </span>
            </Link>
          }
        />
      </div>

      <div data-guide="reports-tabs">
      <SegmentedControl
        variant="underline"
        ariaLabel="Report categories"
        value={reportTab}
        onChange={setReportTab}
        options={[
          { value: "exports", label: "Collections & Exports" },
          { value: "financial", label: "P&L & Retention" },
          { value: "analytics", label: "Attendance & Funnel" },
        ]}
      />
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
            subLabel: "Enrollments & renewals",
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

      {/* Tab 1: Collections & CSV/XLSX Exports */}
      {reportTab === "exports" && (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Payment Methods Split */}
        <Section variant="card" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-fg text-sm">Collections by Tender Method</h2>
            <span className="text-overline text-fg-3 font-medium">
              {dateFrom && dateTo
                ? `${formatShortDate(dateFrom)} - ${formatShortDate(dateTo)}`
                : dateFrom
                ? `From ${formatShortDate(dateFrom)}`
                : dateTo
                ? `Until ${formatShortDate(dateTo)}`
                : "All-time"}
            </span>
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
                          const a = document.createElement("a");
                          a.href = "/api/reports/memberships/export";
                          a.download = `studyspace-memberships-${todayIso}.csv`;
                          document.body.appendChild(a);
                          a.click();
                          a.remove();
                        } else if (row.key === "tax") {
                          const qs = new URLSearchParams();
                          if (dateFrom) qs.set("startDate", dateFrom);
                          if (dateTo) qs.set("endDate", dateTo);
                          if (branchFilter) qs.set("branchId", branchFilter);
                          const a = document.createElement("a");
                          a.href = `/api/reports/tax/export${qs.toString() ? `?${qs.toString()}` : ""}`;
                          a.download = `studyspace-gst-register-${todayIso}.csv`;
                          document.body.appendChild(a);
                          a.click();
                          a.remove();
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
      )}

      {/* Tab 2: Membership Lifecycle Metrics, Shift Occupancy & Branch P&L */}
      {reportTab === "financial" && (
      <div className="space-y-6">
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
      {/* GST Output Tax Liability Summary (Rule 46 / SAC 998451) */}
      <Section variant="bleed">
        <div className="px-4 sm:px-6 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-fg">
              GST Summary (SAC 998451)
            </h2>
            <p className="text-caption text-fg-3 mt-0.5">
              {taxSummary.hasRegisteredBranch
                ? "Inclusive 18% GST breakup across collected receipts and credit notes."
                : "No branch GSTIN configured in Settings yet; receipts treat fees as GST-exempt (0%)."}
            </p>
          </div>
          {!taxSummary.hasRegisteredBranch && (
            <Link
              href="/settings"
              className={buttonClasses({ variant: "secondary", size: "sm" })}
            >
              Configure GSTIN in Settings
            </Link>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-line bg-sunken text-caption tabular-nums">
          <div className="px-4 sm:px-6 py-3 flex flex-col gap-0.5">
            <span className="text-overline font-semibold text-fg-3 uppercase tracking-wider">
              Taxable Supply
            </span>
            <span className="text-sm font-semibold text-fg">
              {formatPaise(taxSummary.taxablePaise)}
            </span>
          </div>
          <div className="px-4 sm:px-6 py-3 flex flex-col gap-0.5">
            <span className="text-overline font-semibold text-fg-3 uppercase tracking-wider">
              CGST (9%)
            </span>
            <span className="text-sm font-semibold text-fg">
              {formatPaise(taxSummary.cgstPaise)}
            </span>
          </div>
          <div className="px-4 sm:px-6 py-3 flex flex-col gap-0.5">
            <span className="text-overline font-semibold text-fg-3 uppercase tracking-wider">
              SGST (9%)
            </span>
            <span className="text-sm font-semibold text-fg">
              {formatPaise(taxSummary.sgstPaise)}
            </span>
          </div>
          <div className="px-4 sm:px-6 py-3 flex flex-col gap-0.5">
            <span className="text-overline font-semibold text-fg-3 uppercase tracking-wider">
              Total Output GST
            </span>
            <span className="text-sm font-semibold text-accent">
              {formatPaise(taxSummary.totalTaxPaise)}
            </span>
          </div>
        </div>
      </Section>

      </div>
      )}

      {/* Tab 3: Lead Conversion Funnel & Peak Attendance Analytics */}
      {reportTab === "analytics" && (
      <div className="space-y-6">
      {leadReport && (
        <Section variant="bleed">
          <div className="px-4 sm:px-6 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-fg">
                Enquiry Conversion &amp; Source Funnel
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
                          {src.total} enquiries / {src.won} joined ({src.conversionPercent}%)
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
      {!leadReport && !analytics && (
        <Section variant="card" className="text-center py-8">
          <p className="text-caption text-fg-3">
            Analytics and enquiry funnel insights will appear once attendance and enquiry records are available.
          </p>
        </Section>
      )}
      </div>
      )}
    </div>
  );
}
