"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Download,
  FileSpreadsheet,
  MessageCircle,
  PieChart,
  Receipt,
  RefreshCw,
  SlidersHorizontal,
  TrendingUp,
  Users,
} from "lucide-react";
import { CustomReportBuilder } from "@/components/reports/CustomReportBuilder";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { Section } from "@/components/ui/Section";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { SummaryBar } from "@/components/ui/SummaryBar";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { extractIsoDatePart } from "@/lib/domain/formatters";
import { computeDuesAgeing } from "@/lib/domain/dues-ageing";
import { computeMembershipMetrics } from "@/lib/domain/membership-metrics";
import { computeSignedTaxRegisterRow } from "@/lib/domain/gst-invoice";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
import { downloadXlsx } from "@/lib/domain/xlsx-export";
import type { LeadFunnelReport } from "@/lib/domain/student-leads";

export type ReportView = "exports" | "pnl" | "tax" | "retention" | "analytics" | "custom";

const REPORT_VIEW_META: Array<{
  id: ReportView;
  label: string;
  href: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  {
    id: "exports",
    label: "Collections & Exports",
    href: "/reports",
    title: "Collections & Exports",
    subtitle: "Tender split and audit-ready CSV or Excel exports.",
    icon: FileSpreadsheet,
  },
  {
    id: "pnl",
    label: "Profit & Loss",
    href: "/reports/pnl",
    title: "Profit & Loss",
    subtitle: "Monthly revenue, operating overhead, and expense breakdown.",
    icon: TrendingUp,
  },
  {
    id: "tax",
    label: "GST & Tax",
    href: "/reports/tax",
    title: "GST & Tax Register",
    subtitle: "SAC 998451 output tax liability, credit notes, and GSTR-1 rows.",
    icon: Receipt,
  },
  {
    id: "retention",
    label: "Retention & Occupancy",
    href: "/reports/retention",
    title: "Retention & Occupancy",
    subtitle: "Renewal rate, shift capacity, and monthly member cohorts.",
    icon: Users,
  },
  {
    id: "analytics",
    label: "Attendance & Funnel",
    href: "/reports/analytics",
    title: "Attendance & Enquiries",
    subtitle: "Hourly footfall demand and enquiry conversion pipeline.",
    icon: BarChart3,
  },
  {
    id: "custom",
    label: "Custom Report",
    href: "/reports/custom",
    title: "Custom Report",
    subtitle: "Pick any dataset, filters, and columns, preview live, and export.",
    icon: SlidersHorizontal,
  },
];

function addDaysIsoLocal(isoDate: string, deltaDays: number): string {
  const base = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(base.getTime())) return isoDate;
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

export function ReportsWorkspace({
  initialView = "exports",
}: {
  initialView?: ReportView;
}) {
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

  const [reportView, setReportView] = useState<ReportView>(initialView);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [planFilter, setPlanFilter] = useState("");
  const [analytics, setAnalytics] = useState<{
    attendanceHeatmap: Array<{ hour: string; checkIns: number }>;
    cohortRetention: Array<{
      month: string;
      totalJoined: number;
      stillActive: number;
      retentionPercent: number;
    }>;
  } | null>(null);
  const [leadReport, setLeadReport] = useState<LeadFunnelReport | null>(null);
  const [todayIso, setTodayIso] = useState("2026-12-02");

  useEffect(() => {
    setReportView(initialView);
  }, [initialView]);

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";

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

  // Revenue and Monthly P&L aggregation
  let totalCollectionsPaise = 0;
  const pnlMap = new Map<string, { month: string; revenuePaise: number; expensePaise: number }>();

  for (const p of filteredPayments) {
    const amt = p.amountPaise ?? rupeesToPaise(p.amount);
    totalCollectionsPaise += amt;

    const mKey = (p.date || "").slice(0, 7) || "unknown";
    const row = pnlMap.get(mKey) || { month: mKey, revenuePaise: 0, expensePaise: 0 };
    row.revenuePaise += amt;
    pnlMap.set(mKey, row);
  }

  const expenseByCategoryMap = new Map<string, number>();
  const totalExpensesPaise = filteredExpenses.reduce((acc, e) => {
    const amt = e.amountPaise ?? rupeesToPaise(e.amount);
    const mKey = (e.date || "").slice(0, 7) || "unknown";
    const row = pnlMap.get(mKey) || { month: mKey, revenuePaise: 0, expensePaise: 0 };
    row.expensePaise += amt;
    pnlMap.set(mKey, row);

    const cat = e.category || "OTHER";
    expenseByCategoryMap.set(cat, (expenseByCategoryMap.get(cat) ?? 0) + amt);
    return acc + amt;
  }, 0);

  const expenseByCategory = Array.from(expenseByCategoryMap.entries())
    .map(([category, amountPaise]) => ({ category, amountPaise }))
    .sort((a, b) => b.amountPaise - a.amountPaise);

  const monthlyPnL = Array.from(pnlMap.values())
    .sort((a, b) => b.month.localeCompare(a.month))
    .slice(0, 12);

  const branchById = new Map((branches ?? []).map((b) => [b.id, b]));
  const defaultBranch = (branches ?? []).find((b) => b.isDefault) || (branches ?? [])[0];
  const resolvePaymentBranchGstin = (studentId: string) => {
    const bId = studentBranchById.get(studentId);
    const branch = (bId ? branchById.get(bId) : undefined) || defaultBranch;
    return branch?.gstin?.trim().toUpperCase() || "";
  };

  const taxRegisterRows = useMemo(() => {
    return filteredPayments.map((p) => {
      const amtPaise = p.amountPaise ?? rupeesToPaise(p.amount);
      const branchGstin = resolvePaymentBranchGstin(p.studentId);
      const txnType = p.transactionType || (amtPaise < 0 ? "REFUND" : "ADMISSION");
      const tax = computeSignedTaxRegisterRow({
        amountPaise: amtPaise,
        branchGstin,
        transactionType: txnType,
      });
      return {
        payment: p,
        branchGstin,
        txnType,
        tax,
      };
    });
  }, [filteredPayments, branches, students]);

  const taxSummary = taxRegisterRows.reduce(
    (acc, row) => {
      acc.grossPaise += row.tax.grossPaise;
      acc.taxablePaise += row.tax.taxableValuePaise;
      acc.cgstPaise += row.tax.cgstPaise;
      acc.sgstPaise += row.tax.sgstPaise;
      acc.totalTaxPaise += row.tax.totalTaxPaise;
      if (row.branchGstin) acc.hasRegisteredBranch = true;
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

  const triggerCsvDownload = (
    key: "students" | "payments" | "attendance" | "memberships" | "tax"
  ) => {
    if (key === "memberships") {
      const a = document.createElement("a");
      a.href = "/api/reports/memberships/export";
      a.download = `studyspace-memberships-${todayIso}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    if (key === "tax") {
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
      return;
    }
    exportCsv(key);
  };

  const handleDownloadXlsx = (
    key: "students" | "payments" | "attendance" | "memberships" | "tax"
  ) => {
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
        ...taxRegisterRows.map(({ payment: p, branchGstin, txnType, tax }) => [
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
        ]),
      ]);
      return;
    }
    if (key === "students") {
      downloadXlsx("studyspace-members.xlsx", "Members", [
        [
          "Member Code",
          "Full Name",
          "Phone",
          "Email",
          "Status",
          "Join Date",
          "Deposit (INR)",
          "Plan",
          "Shift",
          "Seat",
          "Balance Due (INR)",
        ],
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
        [
          "Receipt No",
          "Date",
          "Member Name",
          "Phone",
          "Amount (INR)",
          "Method",
          "Ref ID",
          "Plan",
          "Seat",
          "Balance Remaining (INR)",
        ],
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
        ["Date", "Time", "Member Name", "Phone", "Seat", "Shift", "Type"],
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
      [
        "Member Code",
        "Member Name",
        "Plan",
        "Shift",
        "Seat",
        "Start Date",
        "End Date",
        "Status",
        "Fee (INR)",
        "Paid (INR)",
        "Due (INR)",
      ],
      ...filteredStudents
        .filter((s) => s.activeMembership)
        .map((s) => {
          const m = s.activeMembership!;
          return [
            s.studentCode,
            s.fullName,
            m.planName,
            m.shiftName,
            m.seatCode,
            m.startDate,
            m.endDate,
            m.status,
            m.fee,
            m.paidAmount,
            m.balanceDue,
          ];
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

  if (
    !hasUserPermission("REPORTS_FINANCIAL_VIEW") &&
    !hasUserPermission("CSV_EXPORT")
  ) {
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
      title: "Member Register",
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
      description: "Complete check-in/out timestamps, shift allocations, member codes.",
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
      description:
        "SAC 998451 GSTR-1 invoice register with Taxable Value, CGST, SGST, and Credit Notes.",
      iconBg: "bg-accent-soft text-accent",
      allowed: hasUserPermission("REPORTS_FINANCIAL_VIEW"),
    },
  ];

  const currentMeta =
    REPORT_VIEW_META.find((v) => v.id === reportView) || REPORT_VIEW_META[0];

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

  const thisMonthFrom = `${todayIso.slice(0, 7)}-01`;
  const last30From = addDaysIsoLocal(todayIso, -29);
  const last90From = addDaysIsoLocal(todayIso, -89);
  const activePreset =
    !dateFrom && !dateTo
      ? "all"
      : dateFrom === thisMonthFrom && dateTo === todayIso
      ? "month"
      : dateFrom === last30From && dateTo === todayIso
      ? "30d"
      : dateFrom === last90From && dateTo === todayIso
      ? "90d"
      : "custom";

  const heatmapHours = analytics?.attendanceHeatmap ?? [];
  const maxCheckIns = Math.max(
    1,
    ...heatmapHours.map((h) => h.checkIns)
  );
  const peakHourEntry = heatmapHours.reduce<{ hour: string; checkIns: number } | null>(
    (best, cur) => (!best || cur.checkIns > best.checkIns ? cur : best),
    null
  );

  return (
    <div className="space-y-4 lg:space-y-5">
      <div data-guide="reports-header">
        <PageHeader
          title={currentMeta.title}
          subtitle={currentMeta.subtitle}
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

      {/* Focused Report Navigation Pills */}
      <nav
        data-guide="reports-tabs"
        aria-label="Report sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-line"
      >
        {REPORT_VIEW_META.map((item) => {
          const Icon = item.icon;
          const isActive = reportView === item.id;
          return (
            <Link
              key={item.id}
              href={item.href}
              onClick={() => setReportView(item.id)}
              aria-current={isActive ? "page" : undefined}
              className={`inline-flex items-center gap-2 px-3 py-2 min-h-10 rounded-control text-caption font-semibold whitespace-nowrap transition-colors duration-[120ms] ${
                isActive
                  ? "bg-accent text-on-accent"
                  : "text-fg-2 hover:text-fg hover:bg-sunken"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Report Filters + Quick Presets */}
      <div className="bg-surface rounded-container border border-line p-3.5 space-y-3 text-caption">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-overline uppercase tracking-wider font-semibold text-fg-3 mr-1">
            Period
          </span>
          {(
            [
              { id: "month", label: "This Month", from: thisMonthFrom, to: todayIso },
              { id: "30d", label: "Last 30 Days", from: last30From, to: todayIso },
              { id: "90d", label: "Last 90 Days", from: last90From, to: todayIso },
              { id: "all", label: "All Time", from: "", to: "" },
            ] as const
          ).map((preset) => (
            <Button
              key={preset.id}
              type="button"
              size="sm"
              variant={activePreset === preset.id ? "primary" : "secondary"}
              onClick={() => {
                setDateFrom(preset.from);
                setDateTo(preset.to);
              }}
              className="!min-h-8 !px-2.5 !text-caption"
            >
              {preset.label}
            </Button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end">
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
            subLabel: `${filteredPayments.length} receipts`,
            tone: "ok",
          },
          {
            label: "Overhead",
            value: formatPaise(totalExpensesPaise),
            subLabel: `${filteredExpenses.length} expenses`,
            tone: totalExpensesPaise > 0 ? "bad" : "default",
          },
          {
            label: "Net Margin",
            value: formatPaise(netBalancePaise),
            subLabel: "Collections minus overhead",
            tone: netBalancePaise < 0 ? "bad" : "default",
          },
          {
            label: "Occupancy",
            value: `${occupancyRate}%`,
            subLabel: `${occupiedSeats} of ${totalSeats} desks`,
          },
        ]}
      />

      {/* VIEW 1: Collections & CSV/XLSX Exports */}
      {reportView === "exports" && (
        <Section variant="bleed">
          <div className="px-4 sm:px-6 py-4 border-b border-line">
              <h2 className="font-semibold text-fg text-sm">
                One-Click CSV / Excel Exports
              </h2>
              <p className="text-caption text-fg-3 mt-0.5">
                Download audit-ready ledgers formatted for Excel, accounting software, or CA filing.
              </p>
            </div>

            <div className="divide-y divide-line">
              {exportRows.map((row) => (
                <div
                  key={row.key}
                  className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-control flex items-center justify-center shrink-0 ${row.iconBg}`}
                    >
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
                        onClick={() => triggerCsvDownload(row.key)}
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
      )}

      {/* VIEW 2: Profit & Loss */}
      {reportView === "pnl" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Section variant="bleed" className="lg:col-span-2">
            <div className="px-4 sm:px-6 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-fg">Monthly Branch P&amp;L</h2>
                <p className="text-caption text-fg-3 mt-0.5">
                  Revenue versus recorded operating expenses grouped by month.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleDownloadXlsx("payments")}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Export Payments .xlsx
              </Button>
            </div>

            {monthlyPnL.length === 0 ? (
              <p className="p-6 text-caption text-fg-3 text-center">
                No revenue or expense entries in this period.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-caption">
                  <thead className="sticky top-0 z-10 bg-page">
                    <tr className="h-10 border-b border-line text-fg-3 text-overline uppercase tracking-wider">
                      <th className="py-2 px-4 sm:px-6">Month</th>
                      <th className="py-2 px-4">Revenue</th>
                      <th className="py-2 px-4">Expenses</th>
                      <th className="py-2 px-4">Margin %</th>
                      <th className="py-2 px-4 sm:px-6 text-right">Net Margin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line tabular-nums">
                    {monthlyPnL.map((row) => {
                      const net = row.revenuePaise - row.expensePaise;
                      const marginPct =
                        row.revenuePaise > 0
                          ? Math.round((net / row.revenuePaise) * 100)
                          : 0;
                      return (
                        <tr
                          key={row.month}
                          className="h-[52px] hover:bg-sunken transition-colors"
                        >
                          <td className="py-2 px-4 sm:px-6 font-semibold text-fg whitespace-nowrap">
                            {row.month}
                          </td>
                          <td className="py-2 px-4 text-ok whitespace-nowrap">
                            {formatPaise(row.revenuePaise)}
                          </td>
                          <td className="py-2 px-4 text-fg-2 whitespace-nowrap">
                            {formatPaise(row.expensePaise)}
                          </td>
                          <td className="py-2 px-4 text-fg-2 whitespace-nowrap">
                            {row.revenuePaise > 0 ? `${marginPct}%` : "N/A"}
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
                  <tfoot className="bg-sunken border-t border-line tabular-nums font-semibold">
                    <tr className="h-11">
                      <td className="py-2 px-4 sm:px-6 text-fg">Total</td>
                      <td className="py-2 px-4 text-ok">
                        {formatPaise(totalCollectionsPaise)}
                      </td>
                      <td className="py-2 px-4 text-fg-2">
                        {formatPaise(totalExpensesPaise)}
                      </td>
                      <td className="py-2 px-4 text-fg-2">
                        {totalCollectionsPaise > 0
                          ? `${Math.round((netBalancePaise / totalCollectionsPaise) * 100)}%`
                          : "N/A"}
                      </td>
                      <td
                        className={`py-2 px-4 sm:px-6 text-right ${
                          netBalancePaise >= 0 ? "text-accent" : "text-bad"
                        }`}
                      >
                        {formatPaise(netBalancePaise)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </Section>

          <Section variant="card" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-fg text-sm flex items-center gap-2">
                <PieChart className="w-4 h-4 text-accent" />
                Overhead by Category
              </h2>
              <Link
                href="/expenses"
                className={buttonClasses({ variant: "link", size: "sm", className: "!px-0" })}
              >
                Manage
              </Link>
            </div>

            {expenseByCategory.length === 0 ? (
              <p className="text-caption text-fg-3 py-4">
                No operating expenses recorded for the selected filters.
              </p>
            ) : (
              <div className="space-y-3.5">
                {expenseByCategory.map((item) => {
                  const pct =
                    totalExpensesPaise > 0
                      ? Math.round((item.amountPaise / totalExpensesPaise) * 100)
                      : 0;
                  return (
                    <div key={item.category}>
                      <div className="flex items-center justify-between text-caption mb-1.5">
                        <span className="font-medium text-fg-2 capitalize">
                          {item.category.replace(/_/g, " ").toLowerCase()}
                        </span>
                        <span className="tabular-nums font-semibold text-fg">
                          {formatPaise(item.amountPaise)}{" "}
                          <span className="text-fg-3 font-normal">({pct}%)</span>
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-sunken overflow-hidden">
                        <div
                          className="h-full bg-bad-dot rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Section>
        </div>
      )}

      {/* VIEW 3: GST & Tax Register */}
      {reportView === "tax" && (
        <div className="space-y-6">
          <Section variant="bleed">
            <div className="px-4 sm:px-6 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-fg">
                  GST Output Tax Liability (SAC 998451)
                </h2>
                <p className="text-caption text-fg-3 mt-0.5">
                  {taxSummary.hasRegisteredBranch
                    ? "Inclusive 18% GST breakup across collected receipts and credit notes."
                    : "No branch GSTIN configured in Settings yet; receipts treat fees as GST-exempt (0%)."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!taxSummary.hasRegisteredBranch && (
                  <Link
                    href="/settings"
                    className={buttonClasses({ variant: "secondary", size: "sm" })}
                  >
                    Configure GSTIN
                  </Link>
                )}
                {hasUserPermission("REPORTS_FINANCIAL_VIEW") && (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => triggerCsvDownload("tax")}
                    >
                      <Download className="w-3.5 h-3.5" />
                      GST CSV
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleDownloadXlsx("tax")}
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      GST .xlsx
                    </Button>
                  </>
                )}
              </div>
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

          <Section variant="bleed">
            <div className="px-4 sm:px-6 py-4 border-b border-line flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-fg">
                Receipt &amp; Credit Note Register ({taxRegisterRows.length})
              </h2>
              <span className="text-caption text-fg-3">Showing up to 50 recent rows</span>
            </div>
            {taxRegisterRows.length === 0 ? (
              <p className="p-6 text-caption text-fg-3 text-center">
                No taxable receipts found for the selected filters.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-caption">
                  <thead className="sticky top-0 z-10 bg-page">
                    <tr className="h-10 border-b border-line text-fg-3 text-overline uppercase tracking-wider">
                      <th className="py-2 px-4 sm:px-6">Receipt</th>
                      <th className="py-2 px-4">Date</th>
                      <th className="py-2 px-4">Member</th>
                      <th className="py-2 px-4">Type</th>
                      <th className="py-2 px-4 text-right">Taxable</th>
                      <th className="py-2 px-4 text-right">GST</th>
                      <th className="py-2 px-4 sm:px-6 text-right">Gross</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line tabular-nums">
                    {taxRegisterRows.slice(0, 50).map(({ payment: p, txnType, tax }) => (
                      <tr key={p.id} className="h-12 hover:bg-sunken transition-colors">
                        <td className="py-2 px-4 sm:px-6 font-mono font-medium text-fg whitespace-nowrap">
                          {p.receiptNo}
                        </td>
                        <td className="py-2 px-4 text-fg-2 whitespace-nowrap">
                          {(p.date || "").slice(0, 10)}
                        </td>
                        <td className="py-2 px-4 text-fg font-medium whitespace-nowrap">
                          {p.studentName}
                        </td>
                        <td className="py-2 px-4 whitespace-nowrap">
                          <Badge variant={txnType === "REFUND" ? "overdue" : "neutral"}>
                            {txnType}
                          </Badge>
                        </td>
                        <td className="py-2 px-4 text-right text-fg-2 whitespace-nowrap">
                          {formatPaise(tax.taxableValuePaise)}
                        </td>
                        <td className="py-2 px-4 text-right text-accent font-medium whitespace-nowrap">
                          {formatPaise(tax.totalTaxPaise)}
                        </td>
                        <td className="py-2 px-4 sm:px-6 text-right font-semibold text-fg whitespace-nowrap">
                          {formatPaise(tax.grossPaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        </div>
      )}

      {/* VIEW 4: Retention & Shift Occupancy */}
      {reportView === "retention" && (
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
              <div className="px-4 sm:px-6 py-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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

          <Section variant="bleed">
            <div className="px-4 sm:px-6 py-4 border-b border-line flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-fg">Monthly Join Cohorts</h2>
                <p className="text-caption text-fg-3 mt-0.5">
                  Percentage of members from each joining month who remain active today.
                </p>
              </div>
              <Building2 className="w-4 h-4 text-fg-3 shrink-0" />
            </div>

            {(analytics?.cohortRetention ?? []).length === 0 ? (
              <p className="p-6 text-caption text-fg-3 text-center">
                Cohort retention data will appear once multi-month join records exist.
              </p>
            ) : (
              <div className="divide-y divide-line text-caption tabular-nums">
                {(analytics?.cohortRetention ?? []).map((c) => (
                  <div
                    key={c.month}
                    className="px-4 sm:px-6 py-3 flex items-center justify-between gap-4"
                  >
                    <span className="font-semibold text-fg">{c.month}</span>
                    <div className="flex items-center gap-3 flex-1 max-w-xs">
                      <div className="flex-1 h-2 rounded-full bg-sunken overflow-hidden">
                        <div
                          className="h-full bg-accent rounded-full"
                          style={{ width: `${Math.min(100, c.retentionPercent)}%` }}
                        />
                      </div>
                      <span className="text-fg-2 whitespace-nowrap">
                        {c.stillActive}/{c.totalJoined} ({c.retentionPercent}%)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>
      )}

      {/* VIEW 5: Attendance & Enquiry Funnel */}
      {reportView === "analytics" && (
        <div className="space-y-6">
          {heatmapHours.length > 0 && (
            <Section variant="bleed">
              <div className="px-4 sm:px-6 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-fg">
                    Peak Attendance Hours (06:00–23:00)
                  </h2>
                  <p className="text-caption text-fg-3 mt-0.5">
                    Hourly check-in volume across study rooms.
                  </p>
                </div>
                {peakHourEntry && peakHourEntry.checkIns > 0 && (
                  <Badge variant="active">
                    Peak: {peakHourEntry.hour} ({peakHourEntry.checkIns} check-ins)
                  </Badge>
                )}
              </div>

              <div className="p-4 sm:p-6 space-y-4">
                <div className="grid grid-cols-6 sm:grid-cols-12 gap-2 items-end h-28 pt-2">
                  {heatmapHours.slice(0, 12).map((h) => {
                    const heightPct = Math.max(
                      8,
                      Math.round((h.checkIns / maxCheckIns) * 100)
                    );
                    const isPeak = peakHourEntry?.hour === h.hour && h.checkIns > 0;
                    return (
                      <div
                        key={h.hour}
                        className="flex flex-col items-center justify-end h-full gap-1.5"
                      >
                        <span className="text-overline font-semibold tabular-nums text-fg-2">
                          {h.checkIns}
                        </span>
                        <div className="w-full flex-1 flex items-end">
                          <div
                            className={`w-full rounded-tag transition-all ${
                              isPeak ? "bg-accent" : "bg-accent-soft"
                            }`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="text-overline tabular-nums text-fg-3">
                          {h.hour.slice(0, 2)}h
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </Section>
          )}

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
                    Conversion:{" "}
                    <strong className="text-ok">{leadReport.conversionRatePercent}%</strong>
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
                          <div
                            key={src.source}
                            className="px-3 py-2 flex justify-between tabular-nums"
                          >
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
                          <div
                            key={lr.reason}
                            className="px-3 py-2 flex justify-between tabular-nums"
                          >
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

          {!leadReport && heatmapHours.length === 0 && (
            <Section variant="card" className="text-center py-8">
              <p className="text-caption text-fg-3">
                Attendance and enquiry analytics will appear once records are available.
              </p>
            </Section>
          )}
        </div>
      )}

      {/* VIEW 6: Custom Report Builder */}
      {reportView === "custom" && (
        <CustomReportBuilder
          students={filteredStudents}
          payments={filteredPayments}
          expenses={filteredExpenses}
          attendance={filteredAttendance}
          branches={branches ?? []}
          todayIso={todayIso}
          canViewFinancials={hasUserPermission("REPORTS_FINANCIAL_VIEW")}
          canExportCsv={hasUserPermission("CSV_EXPORT")}
          canViewLeads={hasUserPermission("LEAD_VIEW")}
        />
      )}
    </div>
  );
}
