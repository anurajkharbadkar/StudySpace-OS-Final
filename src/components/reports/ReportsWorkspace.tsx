"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ChevronRight,
  Download,
  FileText,
  Printer,
  RefreshCw,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { FilterChips } from "@/components/ui/FilterChips";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { SummaryBar, type SummaryBarItem } from "@/components/ui/SummaryBar";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import {
  REPORT_CATALOG,
  computeReportDateRange,
  type DeltaValue,
  type ReportCategory,
  type ReportId,
  type ReportPeriodPreset,
  type ReportsWorkspacePayload,
} from "@/lib/domain/reports-engine";
import { formatPaise, formatWholeRupees } from "@/lib/money";

const CATEGORY_TABS: Array<{ value: "all" | ReportCategory; label: string }> = [
  { value: "all", label: "All" },
  { value: "summary", label: "Summary" },
  { value: "seats", label: "Seats" },
  { value: "money", label: "Money" },
  { value: "members", label: "Members" },
  { value: "accountant", label: "Accountant" },
];

const PERIOD_OPTIONS: Array<{ value: ReportPeriodPreset; label: string }> = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "30d", label: "Last 30 days" },
  { value: "fy", label: "Financial year" },
];

function formatDurationMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return "0m";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function formatDeltaSub(
  delta: DeltaValue | null | undefined,
  compareEnabled: boolean,
  formatMoney = true
): string | undefined {
  if (!delta || !compareEnabled) return undefined;
  const word =
    delta.direction === "up"
      ? "Up"
      : delta.direction === "down"
      ? "Down"
      : "Unchanged";
  const prevStr = formatMoney ? formatWholeRupees(delta.previous) : String(delta.previous);
  if (delta.deltaPercent === null) return `${word} vs ${prevStr}`;
  return `${word} ${Math.abs(delta.deltaPercent)}% vs ${prevStr}`;
}

function triggerCsvDownload(url: string) {
  if (typeof window === "undefined") return;
  const a = document.createElement("a");
  a.href = url;
  a.download = "";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function buildCsvAndDownload(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>
) {
  const esc = (v: string | number) => {
    const s = String(v ?? "");
    if (s.includes(",") || s.includes('"') || s.includes("\n")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join(
    "\n"
  );
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Clean, minimal Reports Hub and drill-down report workspace backed by `/api/reports/workspace`.
 */
export function ReportsWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    isAuthReady,
    sessionUser,
    hasUserPermission,
    currentBranchId,
    showToast,
  } = useStudySpace();

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const canAccessReports =
    authReady &&
    !isPlatformAdmin &&
    (hasUserPermission("REPORTS_FINANCIAL_VIEW") ||
      hasUserPermission("CSV_EXPORT"));
  const canExportCsv = authReady && hasUserPermission("CSV_EXPORT");

  const reportParam = searchParams.get("report") as ReportId | null;
  const activeReport: ReportId | null = useMemo(() => {
    if (!reportParam) return null;
    return REPORT_CATALOG.some((r) => r.id === reportParam) ? reportParam : null;
  }, [reportParam]);

  const todayIso = useMemo(
    () =>
      new Date(Date.now() + IST_OFFSET_MINUTES * 60_000)
        .toISOString()
        .slice(0, 10),
    []
  );

  const [category, setCategory] = useState<"all" | ReportCategory>("all");
  const [period, setPeriod] = useState<ReportPeriodPreset>("month");
  const [comparePrevious, setComparePrevious] = useState<boolean>(true);
  const [branchFilter, setBranchFilter] = useState<string>(currentBranchId || "ALL");
  const [shiftFilter, setShiftFilter] = useState<string>("ALL");
  const [methodFilter, setMethodFilter] = useState<string>("ALL");
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");

  const [payload, setPayload] = useState<ReportsWorkspacePayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const canViewFinancials = payload?.capabilities.canViewFinancials ?? false;
  const gstEnabled = payload?.capabilities.gstEnabled ?? false;

  useEffect(() => {
    if (currentBranchId) setBranchFilter(currentBranchId);
  }, [currentBranchId]);

  const { from, to } = useMemo(
    () => computeReportDateRange(period, todayIso),
    [period, todayIso]
  );

  const loadReports = useCallback(async () => {
    if (!authReady || !canAccessReports) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      qs.set("from", from);
      qs.set("to", to);
      if (branchFilter && branchFilter !== "ALL") qs.set("branchId", branchFilter);
      if (shiftFilter && shiftFilter !== "ALL") qs.set("shiftId", shiftFilter);
      if (methodFilter && methodFilter !== "ALL") qs.set("method", methodFilter);
      if (selectedStudentId) qs.set("studentId", selectedStudentId);

      const res = await fetch(`/api/reports/workspace?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Could not load reports.");
      }
      setPayload(data as ReportsWorkspacePayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load reports.");
    } finally {
      setLoading(false);
    }
  }, [
    authReady,
    canAccessReports,
    from,
    to,
    branchFilter,
    shiftFilter,
    methodFilter,
    selectedStudentId,
  ]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const selectReport = (id: ReportId | null) => {
    if (!id) {
      router.push("/reports");
      return;
    }
    router.push(`/reports?report=${id}`);
  };

  const handleAccountantPack = () => {
    if (!canExportCsv || !payload) return;
    const branchParam =
      branchFilter && branchFilter !== "ALL"
        ? `&branchId=${encodeURIComponent(branchFilter)}`
        : "";
    triggerCsvDownload(
      `/api/reports/payments/export?startDate=${from}&endDate=${to}${branchParam}`
    );
    if (payload.duesReport) {
      buildCsvAndDownload(
        `studyspace-pending-dues-${todayIso}.csv`,
        ["Code", "Member", "Seat", "DueDate", "DaysOverdue", "Bucket", "BalanceDueINR"],
        payload.duesReport.rows.map((r) => [
          r.code,
          r.name,
          r.seatCode,
          r.endDate,
          r.daysOverdue,
          r.bucket,
          (r.balanceDuePaise / 100).toFixed(2),
        ])
      );
    }
    if (payload.expensesReport) {
      buildCsvAndDownload(
        `studyspace-expenses-${from}-to-${to}.csv`,
        ["Date", "Category", "Description", "Reference", "RecordedBy", "AmountINR"],
        payload.expensesReport.rows.map((r) => [
          r.date,
          r.category,
          r.description,
          r.reference || "",
          r.recordedBy,
          (r.amountPaise / 100).toFixed(2),
        ])
      );
    }
    showToast("Downloaded Accountant Pack (Payments, Dues, Expenses).", "success");
  };

  const handleExportActiveCsv = () => {
    if (!canExportCsv || !payload || !activeReport) return;
    const branchParam =
      branchFilter && branchFilter !== "ALL"
        ? `&branchId=${encodeURIComponent(branchFilter)}`
        : "";

    if (activeReport === "collections") {
      triggerCsvDownload(
        `/api/reports/payments/export?startDate=${from}&endDate=${to}${branchParam}`
      );
      return;
    }
    if (activeReport === "tax") {
      triggerCsvDownload(
        `/api/reports/tax/export?startDate=${from}&endDate=${to}${branchParam}`
      );
      return;
    }
    if (activeReport === "attendance") {
      triggerCsvDownload(
        `/api/reports/attendance/export?startDate=${from}&endDate=${to}${branchParam}`
      );
      return;
    }
    if (activeReport === "renewals") {
      triggerCsvDownload("/api/reports/memberships/export");
      return;
    }
    if (activeReport === "dues" && payload.duesReport) {
      buildCsvAndDownload(
        `studyspace-pending-dues-${todayIso}.csv`,
        ["Code", "Member", "Seat", "DueDate", "DaysOverdue", "Bucket", "BalanceDueINR"],
        payload.duesReport.rows.map((r) => [
          r.code,
          r.name,
          r.seatCode,
          r.endDate,
          r.daysOverdue,
          r.bucket,
          (r.balanceDuePaise / 100).toFixed(2),
        ])
      );
      return;
    }
    if (activeReport === "expenses" && payload.expensesReport) {
      buildCsvAndDownload(
        `studyspace-expenses-${from}-to-${to}.csv`,
        ["Date", "Category", "Description", "Reference", "RecordedBy", "AmountINR"],
        payload.expensesReport.rows.map((r) => [
          r.date,
          r.category,
          r.description,
          r.reference || "",
          r.recordedBy,
          (r.amountPaise / 100).toFixed(2),
        ])
      );
      return;
    }
    if (activeReport === "occupancy") {
      buildCsvAndDownload(
        `studyspace-occupancy-${todayIso}.csv`,
        ["Shift", "Occupied", "Free", "Total", "OccupancyPercent"],
        payload.occupancyReport.byShift.map((s) => [
          s.shiftName,
          s.occupied,
          s.free,
          s.total,
          `${s.percent}%`,
        ])
      );
      return;
    }
    if (activeReport === "summary") {
      const s = payload.businessSummary;
      buildCsvAndDownload(
        `studyspace-summary-${from}-to-${to}.csv`,
        ["Metric", "Value"],
        [
          ["Period", `${from} to ${to}`],
          ["Branch", payload.branchLabel],
          ["Active Members", s.activeMembers],
          ["Occupancy", `${s.occupiedSeats}/${s.totalSeats} (${s.occupancyPercent}%)`],
          ["Renewal Rate", `${s.renewalRatePercent}%`],
          ...(s.collections
            ? [
                ["Collections INR", (s.collections.current / 100).toFixed(2)],
                ["Expenses INR", ((s.expenses?.current ?? 0) / 100).toFixed(2)],
                ["Cash Profit INR", ((s.profit?.current ?? 0) / 100).toFixed(2)],
                ["Pending Dues INR", ((s.pendingDuesPaise ?? 0) / 100).toFixed(2)],
              ]
            : []),
        ]
      );
      return;
    }
    if (activeReport === "student" && payload.studentStatement) {
      const st = payload.studentStatement;
      buildCsvAndDownload(
        `studyspace-statement-${st.code}.csv`,
        ["ReceiptNo", "Date", "Plan", "Mode", "AmountINR"],
        (st.payments ?? []).map((p) => [
          p.receiptNo,
          p.date,
          p.planName,
          p.method,
          (p.amountPaise / 100).toFixed(2),
        ])
      );
    }
  };

  const handleShareWhatsApp = () => {
    if (!payload) return;
    const s = payload.businessSummary;
    const lines = [
      `*${payload.libraryName} — Report (${payload.branchLabel})*`,
      `Period: ${from} to ${to}`,
      `Occupancy: ${s.occupiedSeats}/${s.totalSeats} seats (${s.occupancyPercent}%)`,
      `Active Members: ${s.activeMembers} | Renewal Rate: ${s.renewalRatePercent}%`,
    ];
    if (s.collections) {
      lines.push(`Collections: ${formatPaise(s.collections.current)}`);
      lines.push(`Expenses: ${formatPaise(s.expenses?.current ?? 0)}`);
      lines.push(`Cash Profit: ${formatPaise(s.profit?.current ?? 0)}`);
      lines.push(`Pending Dues: ${formatPaise(s.pendingDuesPaise ?? 0)}`);
    }
    const url = `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  useRegisterMobileActions(
    {
      menuItems: activeReport
        ? [
            {
              id: "reports-compare",
              label: comparePrevious ? "Hide Comparison" : "Compare Prior Period",
              icon: RefreshCw,
              onClick: () => setComparePrevious((v) => !v),
            },
            {
              id: "reports-share",
              label: "Share Summary",
              icon: Share2,
              onClick: handleShareWhatsApp,
            },
            {
              id: "reports-print",
              label: "Print / PDF",
              icon: Printer,
              onClick: () => window.print(),
            },
            ...(canExportCsv
              ? [
                  {
                    id: "reports-export",
                    label: "Export CSV",
                    icon: Download,
                    onClick: handleExportActiveCsv,
                  },
                ]
              : []),
          ]
        : canExportCsv && canViewFinancials
        ? [
            {
              id: "reports-pack",
              label: "Accountant Pack",
              icon: Download,
              onClick: handleAccountantPack,
            },
          ]
        : [],
    },
    [activeReport, comparePrevious, canExportCsv, canViewFinancials, payload, from, to]
  );

  if (!authReady) {
    return (
      <div
        data-testid="loading-skeleton"
        aria-busy="true"
        className="space-y-4 animate-pulse"
      >
        <div className="h-7 w-44 rounded-control bg-sunken" />
        <div className="h-24 rounded-card bg-sunken" />
      </div>
    );
  }

  if (isPlatformAdmin) {
    return (
      <AccessRestrictedCard
        title="Access Restricted"
        description="Reports require a library workspace account."
        backHref="/settings"
        backLabel="Open Settings"
      />
    );
  }

  if (!canAccessReports) {
    return (
      <AccessRestrictedCard
        title="Reports Access Restricted"
        description="Your role does not currently have permission to open reports."
      />
    );
  }

  const visibleCatalog = REPORT_CATALOG.filter((item) => {
    if (item.requiresFinancials && !canViewFinancials) return false;
    if (item.requiresGst && !gstEnabled) return false;
    if (category !== "all" && item.category !== category) return false;
    return true;
  });

  const getCatalogPreview = (id: ReportId): string => {
    if (!payload) return "";
    const s = payload.businessSummary;
    switch (id) {
      case "summary":
        return s.profit ? `${formatWholeRupees(s.profit.current)} profit` : "";
      case "occupancy":
        return `${payload.occupancyReport.occupancyPercent}% full`;
      case "attendance":
        return `${payload.attendanceReport.totalCheckIns} check-ins`;
      case "collections":
        return payload.collectionsReport
          ? formatWholeRupees(payload.collectionsReport.totalPaise)
          : "";
      case "dues":
        return payload.duesReport
          ? `${formatWholeRupees(payload.duesReport.totalDuesPaise)} due`
          : "";
      case "expenses":
        return payload.expensesReport
          ? formatWholeRupees(payload.expensesReport.totalExpensesPaise)
          : "";
      case "renewals":
        return `${payload.renewalsReport.expiringSoonCount + payload.renewalsReport.expiredCount} to follow up`;
      case "student":
        return `${payload.membersIndex.length} members`;
      case "tax":
        return payload.taxReport
          ? `${formatWholeRupees(payload.taxReport.totalTaxPaise)} tax`
          : "";
    }
  };

  const activeMeta = activeReport
    ? REPORT_CATALOG.find((r) => r.id === activeReport) || null
    : null;

  const homeSummaryItems: SummaryBarItem[] = payload
    ? canViewFinancials
      ? [
          {
            label: "Collections",
            value: formatWholeRupees(payload.businessSummary.collections?.current ?? 0),
            subLabel: formatDeltaSub(payload.businessSummary.collections, comparePrevious),
          },
          {
            label: "Pending Dues",
            value: formatWholeRupees(payload.businessSummary.pendingDuesPaise ?? 0),
            tone: (payload.businessSummary.pendingDuesPaise ?? 0) > 0 ? "bad" : "ok",
            subLabel: `${payload.duesReport?.memberCount ?? 0} members`,
          },
          {
            label: "Cash Profit",
            value: formatWholeRupees(payload.businessSummary.profit?.current ?? 0),
            tone:
              (payload.businessSummary.profit?.current ?? 0) >= 0 ? "ok" : "bad",
            subLabel: formatDeltaSub(payload.businessSummary.profit, comparePrevious),
          },
          {
            label: "Occupancy",
            value: `${payload.businessSummary.occupancyPercent}%`,
            subLabel: `${payload.businessSummary.occupiedSeats}/${payload.businessSummary.totalSeats} seats`,
          },
        ]
      : [
          {
            label: "Occupancy",
            value: `${payload.businessSummary.occupancyPercent}%`,
            subLabel: `${payload.businessSummary.occupiedSeats}/${payload.businessSummary.totalSeats} seats`,
          },
          {
            label: "Vacant Seats",
            value: String(payload.occupancyReport.vacantSeats),
            tone: "ok",
          },
          {
            label: "Active Members",
            value: String(payload.businessSummary.activeMembers),
          },
          {
            label: "Renewal Rate",
            value: `${payload.businessSummary.renewalRatePercent}%`,
          },
        ]
    : [];

  return (
    <div className="space-y-6 pb-8">
      {/* Print-only Header */}
      {payload && (
        <div className="hidden print:block border-b border-line pb-3 mb-4">
          <p className="text-overline uppercase tracking-wider text-fg-3">
            {payload.libraryName} | {payload.branchLabel}
          </p>
          <h1 className="text-xl font-bold text-fg">
            {activeMeta ? activeMeta.title : "Library Reports Summary"}
          </h1>
          <p className="text-caption text-fg-2">
            Period: {from} to {to} (IST) | Generated on {todayIso}
          </p>
        </div>
      )}

      {!activeReport ? (
        <>
          <PageHeader
            title="Reports"
            subtitle="Plain-language statements, member lists, and accountant exports."
            actions={
              <div className="hidden sm:flex items-center gap-2 print:hidden">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void loadReports()}
                  disabled={loading}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                  Refresh
                </Button>
                {canExportCsv && canViewFinancials && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleAccountantPack}
                    disabled={!payload}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Accountant Pack
                  </Button>
                )}
              </div>
            }
          />

          <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
            <FilterChips
              ariaLabel="Report categories"
              value={category}
              onChange={setCategory}
              options={CATEGORY_TABS.filter((t) => {
                if (!canViewFinancials && (t.value === "money" || t.value === "summary" || t.value === "accountant")) {
                  return false;
                }
                if (t.value === "accountant" && !gstEnabled) return false;
                return true;
              })}
            />

            <div className="flex flex-wrap items-center gap-2">
              <SelectDropdown
                aria-label="Report period"
                value={period}
                onChange={(e) => setPeriod(e.target.value as ReportPeriodPreset)}
                options={PERIOD_OPTIONS}
              />
              {payload && payload.branches.length > 1 && (
                <SelectDropdown
                  aria-label="Filter by branch"
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  options={[
                    { value: "ALL", label: "All Branches" },
                    ...payload.branches.map((b) => ({
                      value: b.id,
                      label: `${b.name} (${b.code})`,
                    })),
                  ]}
                />
              )}
            </div>
          </div>

          {error ? (
            <Section variant="card" className="flex items-center justify-between gap-4">
              <p className="text-sm text-bad">{error}</p>
              <Button type="button" variant="secondary" size="sm" onClick={() => void loadReports()}>
                Retry
              </Button>
            </Section>
          ) : loading && !payload ? (
            <div className="space-y-3 animate-pulse">
              <div className="h-20 rounded-card bg-sunken" />
              <div className="h-64 rounded-card bg-sunken" />
            </div>
          ) : (
            <>
              <SummaryBar items={homeSummaryItems} />

              <Section variant="card" className="!p-0divide-y divide-line overflow-hidden">
                {visibleCatalog.map((item) => (
                  <Link
                    key={item.id}
                    href={`/reports?report=${item.id}`}
                    className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-sunken/50 transition-colors min-h-14 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset"
                  >
                    <div className="min-w-0">
                      <p className="text-row font-semibold text-fg truncate">
                        {item.title}
                      </p>
                      <p className="text-caption text-fg-3 truncate mt-0.5">
                        {item.question}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-caption font-semibold text-fg-2 tabular-nums">
                        {getCatalogPreview(item.id)}
                      </span>
                      <ChevronRight className="w-4 h-4 text-fg-3" />
                    </div>
                  </Link>
                ))}

                {hasUserPermission("AUDIT_VIEW") && (
                  <Link
                    href="/audit-logs"
                    className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-sunken/50 transition-colors min-h-14"
                  >
                    <div className="min-w-0">
                      <p className="text-row font-semibold text-fg flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-accent shrink-0" />
                        <span>Staff Activity &amp; Audit Trail</span>
                      </p>
                      <p className="text-caption text-fg-3 truncate mt-0.5">
                        Who recorded payments, check-ins, and edits
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-fg-3 shrink-0" />
                  </Link>
                )}
              </Section>
            </>
          )}
        </>
      ) : (
        /* ACTIVE REPORT DETAIL VIEW */
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div className="flex items-center gap-2 min-w-0">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => selectReport(null)}
                className="!px-2 !min-h-11 sm:!min-h-8"
              >
                <ArrowLeft className="w-4 h-4" />
                All Reports
              </Button>
            </div>

            <div className="hidden sm:flex items-center gap-2">
              <Button
                type="button"
                variant={comparePrevious ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setComparePrevious((v) => !v)}
              >
                Compare period: {comparePrevious ? "On" : "Off"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleShareWhatsApp}
                disabled={!payload}
              >
                <Share2 className="w-3.5 h-3.5" />
                Share
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer className="w-3.5 h-3.5" />
                Print / PDF
              </Button>
              {canExportCsv && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleExportActiveCsv}
                  disabled={!payload}
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </Button>
              )}
            </div>
          </div>

          <PageHeader
            title={activeMeta?.title || "Report"}
            subtitle={activeMeta?.question}
          />

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <SelectDropdown
              aria-label="Report period"
              value={period}
              onChange={(e) => setPeriod(e.target.value as ReportPeriodPreset)}
              options={PERIOD_OPTIONS}
            />
            {payload && payload.branches.length > 1 && (
              <SelectDropdown
                aria-label="Filter by branch"
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                options={[
                  { value: "ALL", label: "All Branches" },
                  ...payload.branches.map((b) => ({
                    value: b.id,
                    label: `${b.name} (${b.code})`,
                  })),
                ]}
              />
            )}
            {(activeReport === "occupancy" || activeReport === "renewals") &&
              payload &&
              payload.shifts.length > 0 && (
                <SelectDropdown
                  aria-label="Filter by shift"
                  value={shiftFilter}
                  onChange={(e) => setShiftFilter(e.target.value)}
                  options={[
                    { value: "ALL", label: "All Shifts" },
                    ...payload.shifts.map((s) => ({ value: s.id, label: s.name })),
                  ]}
                />
              )}
            {activeReport === "collections" && (
              <SelectDropdown
                aria-label="Filter by payment mode"
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                options={[
                  { value: "ALL", label: "All Modes" },
                  { value: "UPI", label: "UPI" },
                  { value: "CASH", label: "Cash" },
                  { value: "CARD", label: "Card" },
                  { value: "BANK_TRANSFER", label: "Bank Transfer" },
                ]}
              />
            )}
            {activeReport === "student" && payload && payload.membersIndex.length > 0 && (
              <SelectDropdown
                aria-label="Select member"
                value={selectedStudentId || payload.studentStatement?.studentId || ""}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                options={payload.membersIndex.map((m) => ({
                  value: m.id,
                  label: `${m.name} (${m.seatCode})`,
                }))}
              />
            )}
          </div>

          {error ? (
            <Section variant="card" className="flex items-center justify-between gap-4">
              <p className="text-sm text-bad">{error}</p>
              <Button type="button" variant="secondary" size="sm" onClick={() => void loadReports()}>
                Retry
              </Button>
            </Section>
          ) : loading && !payload ? (
            <div className="space-y-3 animate-pulse">
              <div className="h-20 rounded-card bg-sunken" />
              <div className="h-64 rounded-card bg-sunken" />
            </div>
          ) : payload ? (
            <>
              <ReportDetailBody
                reportId={activeReport}
                payload={payload}
                comparePrevious={comparePrevious}
              />

              {activeMeta && (
                <p className="text-caption text-fg-3 flex items-start gap-2 pt-1">
                  <FileText className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>
                    <strong>How this is calculated:</strong> {activeMeta.definitionNote}
                  </span>
                </p>
              )}
            </>
          ) : null}
        </>
      )}
    </div>
  );
}

function ReportDetailBody({
  reportId,
  payload,
  comparePrevious,
}: {
  reportId: ReportId;
  payload: ReportsWorkspacePayload;
  comparePrevious: boolean;
}) {
  if (reportId === "summary") {
    const s = payload.businessSummary;
    return (
      <div className="space-y-5">
        <SummaryBar
          items={[
            {
              label: "Collections",
              value: formatPaise(s.collections?.current ?? 0),
              subLabel: formatDeltaSub(s.collections, comparePrevious),
            },
            {
              label: "Expenses",
              value: formatPaise(s.expenses?.current ?? 0),
              subLabel: formatDeltaSub(s.expenses, comparePrevious),
            },
            {
              label: "Cash Profit",
              value: formatPaise(s.profit?.current ?? 0),
              tone: (s.profit?.current ?? 0) >= 0 ? "ok" : "bad",
              subLabel: formatDeltaSub(s.profit, comparePrevious),
            },
            {
              label: "Pending Dues",
              value: formatPaise(s.pendingDuesPaise ?? 0),
              tone: (s.pendingDuesPaise ?? 0) > 0 ? "bad" : "ok",
              href: "/reports?report=dues",
            },
          ]}
        />

        <Section variant="card" className="!p-0divide-y divide-line overflow-hidden">
          <div className="px-4 sm:px-5 py-3 flex items-center justify-between text-caption">
            <span className="text-fg-2">Active Members</span>
            <span className="font-semibold text-fg tabular-nums">{s.activeMembers}</span>
          </div>
          <div className="px-4 sm:px-5 py-3 flex items-center justify-between text-caption">
            <span className="text-fg-2">Occupied Seats</span>
            <span className="font-semibold text-fg tabular-nums">
              {s.occupiedSeats}/{s.totalSeats} ({s.occupancyPercent}%)
            </span>
          </div>
          <div className="px-4 sm:px-5 py-3 flex items-center justify-between text-caption">
            <span className="text-fg-2">Renewal Rate (last 30 days)</span>
            <span className="font-semibold text-fg tabular-nums">{s.renewalRatePercent}%</span>
          </div>
          <div className="px-4 sm:px-5 py-3 flex items-center justify-between text-caption">
            <span className="text-fg-2">Refunds Issued (period)</span>
            <span className="font-semibold text-fg tabular-nums">
              {formatPaise(s.refundsPaise ?? 0)}
            </span>
          </div>
        </Section>
      </div>
    );
  }

  if (reportId === "occupancy") {
    const o = payload.occupancyReport;
    return (
      <div className="space-y-5">
        <SummaryBar
          items={[
            { label: "Total Seats", value: String(o.totalSeats) },
            { label: "Occupied", value: String(o.occupiedSeats) },
            { label: "Vacant", value: String(o.vacantSeats), tone: "ok" },
            { label: "Occupancy", value: `${o.occupancyPercent}%` },
          ]}
        />

        <Section variant="card" className="space-y-3">
          <h2 className="text-sm font-semibold text-fg">By Shift</h2>
          {o.byShift.length === 0 ? (
            <p className="text-caption text-fg-3">No shifts configured yet.</p>
          ) : (
            <div className="divide-y divide-line">
              {o.byShift.map((sh) => (
                <div
                  key={sh.shiftId}
                  className="py-2.5 flex items-center justify-between gap-4 text-caption tabular-nums"
                >
                  <span className="font-medium text-fg">{sh.shiftName}</span>
                  <span className="text-fg-2">
                    {sh.occupied}/{sh.total} occupied ({sh.free} free, {sh.percent}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </Section>

        {o.byZone.length > 0 && (
          <Section variant="card" className="space-y-3">
            <h2 className="text-sm font-semibold text-fg">By Zone</h2>
            <div className="divide-y divide-line">
              {o.byZone.map((z) => (
                <div
                  key={z.zone}
                  className="py-2.5 flex items-center justify-between gap-4 text-caption tabular-nums"
                >
                  <span className="font-medium text-fg">{z.zone}</span>
                  <span className="text-fg-2">
                    {z.occupied}/{z.total} occupied ({z.vacant} free, {z.percent}%)
                  </span>
                </div>
              ))}
            </div>
          </Section>
        )}
      </div>
    );
  }

  if (reportId === "attendance") {
    const a = payload.attendanceReport;
    return (
      <div className="space-y-5">
        <SummaryBar
          items={[
            { label: "Total Check-Ins", value: String(a.totalCheckIns) },
            { label: "Unique Members", value: String(a.uniqueMembers) },
            { label: "Average Study Session", value: formatDurationMinutes(a.avgMinutes) },
            {
              label: "Inactive (7+ days)",
              value: String(a.inactiveMembers.length),
              tone: a.inactiveMembers.length > 0 ? "warn" : "ok",
            },
          ]}
        />

        <Section variant="card" className="!p-0overflow-hidden">
          <div className="px-4 sm:px-5 py-3 border-b border-line flex items-center justify-between">
            <h2 className="text-sm font-semibold text-fg">
              Active Members Without Recent Check-In
            </h2>
            <span className="text-caption text-fg-3 tabular-nums">
              {a.inactiveMembers.length} members
            </span>
          </div>
          {a.inactiveMembers.length === 0 ? (
            <p className="px-4 sm:px-5 py-6 text-caption text-fg-3">
              All active members checked in within the last 7 days.
            </p>
          ) : (
            <div className="divide-y divide-line">
              {a.inactiveMembers.slice(0, 50).map((m) => (
                <Link
                  key={m.studentId}
                  href={`/students/${m.studentId}`}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-4 hover:bg-sunken/50 transition-colors text-caption"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-fg truncate">{m.name}</p>
                    <p className="text-fg-3 font-mono">
                      {m.code} | Seat {m.seatCode}
                    </p>
                  </div>
                  <span className="text-fg-2 tabular-nums shrink-0">
                    {m.daysSilent === null
                      ? "Never checked in"
                      : `${m.daysSilent} days ago`}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Section>
      </div>
    );
  }

  if (reportId === "collections" && payload.collectionsReport) {
    const c = payload.collectionsReport;
    return (
      <div className="space-y-5">
        <SummaryBar
          items={[
            { label: "Total Collected", value: formatPaise(c.totalPaise) },
            { label: "Receipts", value: String(c.receiptCount) },
            {
              label: "Refunds",
              value: formatPaise(c.refundsPaise),
              tone: c.refundsPaise > 0 ? "warn" : "default",
            },
            {
              label: "Collection Rate",
              value: c.collectionRatePercent !== null ? `${c.collectionRatePercent}%` : "—",
            },
          ]}
        />

        {c.byMethod.length > 0 && (
          <Section variant="card" className="!p-0divide-y divide-line overflow-hidden">
            {c.byMethod.map((m) => (
              <div
                key={m.method}
                className="px-4 sm:px-5 py-3 flex items-center justify-between gap-4 text-caption tabular-nums"
              >
                <span className="font-medium text-fg">
                  {m.method.replace(/_/g, " ")} ({m.count})
                </span>
                <span className="font-semibold text-fg">{formatPaise(m.amountPaise)}</span>
              </div>
            ))}
          </Section>
        )}

        <Section variant="card" className="!p-0overflow-hidden">
          {c.rows.length === 0 ? (
            <p className="px-4 sm:px-5 py-6 text-caption text-fg-3">
              No payments in this period. Try a longer range.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-caption">
                <thead>
                  <tr className="border-b border-line text-overline uppercase text-fg-3">
                    <th className="py-2.5 px-4">Receipt</th>
                    <th className="py-2.5 px-4">Member</th>
                    <th className="py-2.5 px-4 hidden sm:table-cell">Plan</th>
                    <th className="py-2.5 px-4">Mode</th>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line tabular-nums">
                  {c.rows.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-4 font-mono text-fg-2">{r.receiptNo}</td>
                      <td className="py-2.5 px-4 font-medium text-fg">{r.studentName}</td>
                      <td className="py-2.5 px-4 text-fg-3 hidden sm:table-cell">
                        {r.planName}
                      </td>
                      <td className="py-2.5 px-4">
                        <Badge variant="neutral">{r.method.replace(/_/g, " ")}</Badge>
                      </td>
                      <td className="py-2.5 px-4 text-fg-3">{r.date}</td>
                      <td
                        className={`py-2.5 px-4 text-right font-semibold ${
                          r.amountPaise < 0 ? "text-bad" : "text-fg"
                        }`}
                      >
                        {formatPaise(r.amountPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>
    );
  }

  if (reportId === "dues" && payload.duesReport) {
    const d = payload.duesReport;
    return (
      <div className="space-y-5">
        <SummaryBar
          items={d.buckets.map((b) => ({
            label: b.label,
            value: formatPaise(b.totalPaise),
            subLabel: `${b.count} members`,
            tone: b.totalPaise > 0 && (b.key === "61-90d" || b.key === "90+d") ? "bad" : "default",
          }))}
        />

        <Section variant="card" className="!p-0overflow-hidden">
          {d.rows.length === 0 ? (
            <p className="px-4 sm:px-5 py-6 text-caption text-fg-3">
              Zero pending dues right now.
            </p>
          ) : (
            <div className="divide-y divide-line">
              {d.rows.map((r) => (
                <Link
                  key={r.studentId}
                  href={`/students/${r.studentId}`}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-4 hover:bg-sunken/50 transition-colors text-caption tabular-nums"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-fg truncate">{r.name}</p>
                    <p className="text-fg-3 truncate">
                      <span className="font-mono">{r.seatCode}</span> |{" "}
                      {r.daysOverdue > 0 ? `${r.daysOverdue} days overdue` : "Due today"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-semibold text-bad">
                      {formatPaise(r.balanceDuePaise)}
                    </span>
                    <ChevronRight className="w-4 h-4 text-fg-3" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Section>
      </div>
    );
  }

  if (reportId === "renewals") {
    const r = payload.renewalsReport;
    return (
      <div className="space-y-5">
        <SummaryBar
          items={[
            { label: "Renewal Rate", value: `${r.renewalRatePercent}%` },
            {
              label: "Expiring Soon",
              value: String(r.expiringSoonCount),
              tone: r.expiringSoonCount > 0 ? "warn" : "ok",
            },
            {
              label: "Expired",
              value: String(r.expiredCount),
              tone: r.expiredCount > 0 ? "bad" : "ok",
            },
          ]}
        />

        <Section variant="card" className="!p-0overflow-hidden">
          {r.rows.length === 0 ? (
            <p className="px-4 sm:px-5 py-6 text-caption text-fg-3">
              No passes expiring in the next 15 days.
            </p>
          ) : (
            <div className="divide-y divide-line">
              {r.rows.map((row) => (
                <Link
                  key={row.studentId}
                  href={`/students/${row.studentId}`}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-4 hover:bg-sunken/50 transition-colors text-caption tabular-nums"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-fg truncate">{row.name}</p>
                    <p className="text-fg-3 truncate">
                      <span className="font-mono">{row.seatCode}</span> | {row.shiftName} | Ends{" "}
                      {row.endDate}
                    </p>
                  </div>
                  <Badge variant={row.status === "EXPIRED" ? "overdue" : "expiring"}>
                    {row.status === "EXPIRED"
                      ? `${Math.abs(row.daysLeft)}d expired`
                      : row.daysLeft === 0
                      ? "Ends today"
                      : `${row.daysLeft}d left`}
                  </Badge>
                </Link>
              ))}
            </div>
          )}
        </Section>
      </div>
    );
  }

  if (reportId === "expenses" && payload.expensesReport) {
    const e = payload.expensesReport;
    return (
      <div className="space-y-5">
        <SummaryBar
          items={[
            { label: "Collections", value: formatPaise(e.totalCollectionsPaise) },
            { label: "Expenses", value: formatPaise(e.totalExpensesPaise) },
            {
              label: "Cash Profit",
              value: formatPaise(e.profitPaise),
              tone: e.profitPaise >= 0 ? "ok" : "bad",
            },
            { label: "Margin", value: `${e.marginPercent}%` },
          ]}
        />

        {e.byCategory.length > 0 && (
          <Section variant="card" className="!p-0divide-y divide-line overflow-hidden">
            {e.byCategory.map((c) => (
              <div
                key={c.category}
                className="px-4 sm:px-5 py-3 flex items-center justify-between gap-4 text-caption tabular-nums"
              >
                <span className="font-medium text-fg">
                  {c.category} ({c.count})
                </span>
                <span className="font-semibold text-fg">{formatPaise(c.totalPaise)}</span>
              </div>
            ))}
          </Section>
        )}

        <Section variant="card" className="!p-0overflow-hidden">
          {e.rows.length === 0 ? (
            <p className="px-4 sm:px-5 py-6 text-caption text-fg-3">
              No expenses recorded in this period.
            </p>
          ) : (
            <div className="divide-y divide-line">
              {e.rows.map((row) => (
                <div
                  key={row.id}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-4 text-caption tabular-nums"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-fg truncate">{row.description}</p>
                    <p className="text-fg-3 truncate">
                      {row.category} | {row.date} | {row.recordedBy}
                    </p>
                  </div>
                  <span className="font-semibold text-fg shrink-0">
                    {formatPaise(row.amountPaise)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Section>
      </div>
    );
  }

  if (reportId === "student") {
    const st = payload.studentStatement;
    if (!st) {
      return (
        <Section variant="card">
          <p className="text-caption text-fg-3">No members found in this library yet.</p>
        </Section>
      );
    }
    return (
      <div className="space-y-5">
        <SummaryBar
          items={[
            {
              label: "Seat & Shift",
              value: st.seatCode,
              subLabel: st.shiftName,
            },
            {
              label: "Check-Ins",
              value: String(st.checkInsCount),
              subLabel: st.endDate ? `Pass till ${st.endDate}` : st.status,
            },
            ...(st.totalPaidPaise !== null
              ? [
                  {
                    label: "Total Paid",
                    value: formatPaise(st.totalPaidPaise),
                    subLabel: `Deposit ${formatPaise(st.depositPaise ?? 0)}`,
                  },
                  {
                    label: "Balance Due",
                    value: formatPaise(st.balanceDuePaise ?? 0),
                    tone: ((st.balanceDuePaise ?? 0) > 0 ? "bad" : "ok") as "bad" | "ok",
                  },
                ]
              : []),
          ]}
        />

        {st.payments && (
          <Section variant="card" className="!p-0overflow-hidden">
            {st.payments.length === 0 ? (
              <p className="px-4 sm:px-5 py-6 text-caption text-fg-3">
                No payment receipts recorded for {st.name}.
              </p>
            ) : (
              <div className="divide-y divide-line">
                {st.payments.map((p) => (
                  <div
                    key={p.id}
                    className="px-4 sm:px-5 py-3 flex items-center justify-between gap-4 text-caption tabular-nums"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-fg">{p.receiptNo}</p>
                      <p className="text-fg-3">
                        {p.planName} | {p.method.replace(/_/g, " ")} | {p.date}
                      </p>
                    </div>
                    <span className="font-semibold text-fg shrink-0">
                      {formatPaise(p.amountPaise)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Section>
        )}
      </div>
    );
  }

  if (reportId === "tax" && payload.taxReport) {
    const t = payload.taxReport;
    return (
      <div className="space-y-5">
        <SummaryBar
          items={[
            { label: "Gross Receipts", value: formatPaise(t.grossPaise) },
            { label: "Taxable Value", value: formatPaise(t.taxablePaise) },
            { label: "CGST + SGST", value: formatPaise(t.totalTaxPaise) },
          ]}
        />
        <Section variant="card" className="!p-0overflow-hidden">
          {t.rows.length === 0 ? (
            <p className="px-4 sm:px-5 py-6 text-caption text-fg-3">
              No tax invoices in this period.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-caption">
                <thead>
                  <tr className="border-b border-line text-overline uppercase text-fg-3">
                    <th className="py-2.5 px-4">Receipt</th>
                    <th className="py-2.5 px-4">Member</th>
                    <th className="py-2.5 px-4">SAC</th>
                    <th className="py-2.5 px-4 text-right">Taxable</th>
                    <th className="py-2.5 px-4 text-right">Tax</th>
                    <th className="py-2.5 px-4 text-right">Gross</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line tabular-nums">
                  {t.rows.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-4 font-mono text-fg-2">{r.receiptNo}</td>
                      <td className="py-2.5 px-4 font-medium text-fg">{r.studentName}</td>
                      <td className="py-2.5 px-4 font-mono text-fg-3">{r.sacCode}</td>
                      <td className="py-2.5 px-4 text-right">{formatPaise(r.taxablePaise)}</td>
                      <td className="py-2.5 px-4 text-right">{formatPaise(r.totalTaxPaise)}</td>
                      <td className="py-2.5 px-4 text-right font-semibold">
                        {formatPaise(r.grossPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>
    );
  }

  return null;
}
