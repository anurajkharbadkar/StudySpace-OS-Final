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
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { computeDuesAgeing, buildDuesReminderWhatsAppUrl } from "@/lib/domain/dues-ageing";
import { computeMembershipMetrics } from "@/lib/domain/membership-metrics";

export default function ReportsPage() {
  const {
    exportCsv,
    payments,
    expenses,
    seats,
    students,
    shifts,
    plans,
    currentTenantId,
    sessionUser,
    isHydrating,
    hydrationError,
    hasUserPermission,
    retryHydration,
  } = useStudySpace();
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
  }, []);
  const duesAgeing = computeDuesAgeing(students, todayIso);
  const membershipMetrics = computeMembershipMetrics({
    students,
    payments,
    shifts,
    seats,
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

  // Metrics calculation
  let totalCollectionsPaise = 0;
  let cashCollectionsPaise = 0;
  let upiCollectionsPaise = 0;
  let cardCollectionsPaise = 0;

  for (const p of payments) {
    const amt = p.amountPaise ?? rupeesToPaise(p.amount);
    totalCollectionsPaise += amt;
    if (p.method === "CASH") cashCollectionsPaise += amt;
    else if (p.method === "UPI") upiCollectionsPaise += amt;
    else if (p.method === "CARD") cardCollectionsPaise += amt;
  }

  const totalExpensesPaise = expenses.reduce(
    (acc, e) => acc + (e.amountPaise ?? rupeesToPaise(e.amount)),
    0
  );

  const netBalancePaise = totalCollectionsPaise - totalExpensesPaise;

  const totalSeats = seats.length;
  const occupiedSeats = seats.filter((s) => s.status === "OCCUPIED" || s.status === "EXPIRING").length;
  const occupancyRate = totalSeats > 0 ? Math.round((occupiedSeats / totalSeats) * 100) : 0;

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
      iconBg: "bg-emerald-50 text-emerald-700",
      allowed: hasUserPermission("CSV_EXPORT"),
    },
    {
      key: "payments" as const,
      title: "Payments Ledger",
      description: "Monotonic receipt sequence, tender methods, reference numbers.",
      iconBg: "bg-teal-50 text-teal-700",
      allowed: hasUserPermission("REPORTS_FINANCIAL_VIEW"),
    },
    {
      key: "attendance" as const,
      title: "Attendance Audit",
      description: "Complete check-in/out timestamps, shift allocations, student codes.",
      iconBg: "bg-blue-50 text-blue-700",
      allowed: hasUserPermission("CSV_EXPORT"),
    },
    {
      key: "memberships" as const,
      title: "Memberships & Dues Export",
      description: "Pass status, plan, shift, seat, validity window, paid and balance due.",
      iconBg: "bg-amber-50 text-amber-700",
      allowed: hasUserPermission("CSV_EXPORT"),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="hidden lg:block">
        <h1 className="text-xl font-bold tracking-tight text-[#0D2137]">
          Reports &amp; Data Exports
        </h1>
        <p className="text-xs text-[#64748B] mt-0.5">
          Reconcile collections, track facility margins, and export audit-ready CSV reports.
        </p>
      </div>

      {/* Hydration Error & Loading States */}
      {hydrationError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between gap-3 text-xs text-red-800"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{hydrationError}</span>
          </div>
          <button
            type="button"
            onClick={() => void retryHydration()}
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold transition-colors cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {isHydrating && (
        <div
          data-testid="loading-skeleton"
          aria-busy="true"
          className="h-20 rounded-2xl bg-slate-200/70 border border-slate-200 animate-pulse"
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
            <h2 className="font-bold text-[#0D2137] text-sm">Collections by Tender Method</h2>
            <span className="text-[11px] text-slate-400 font-medium">All-time</span>
          </div>

          <div className="space-y-3.5">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="flex items-center gap-1.5 font-medium text-slate-700">
                  <Smartphone className="w-3.5 h-3.5 text-[#00A896]" />
                  UPI / QR Transfers
                </span>
                <span className="font-mono tabular-nums font-bold text-[#0D2137]">{formatPaise(upiCollectionsPaise)}</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-[#00A896] rounded-full"
                  style={{
                    width: `${totalCollectionsPaise > 0 ? (upiCollectionsPaise / totalCollectionsPaise) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="flex items-center gap-1.5 font-medium text-slate-700">
                  <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
                  Cash Drawer
                </span>
                <span className="font-mono tabular-nums font-bold text-[#0D2137]">{formatPaise(cashCollectionsPaise)}</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full"
                  style={{
                    width: `${totalCollectionsPaise > 0 ? (cashCollectionsPaise / totalCollectionsPaise) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="flex items-center gap-1.5 font-medium text-slate-700">
                  <CreditCard className="w-3.5 h-3.5 text-blue-600" />
                  Card &amp; POS Swipe
                </span>
                <span className="font-mono tabular-nums font-bold text-[#0D2137]">{formatPaise(cardCollectionsPaise)}</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-blue-500 rounded-full"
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
          <div className="px-4 sm:px-6 py-4 border-b border-[#E2E8F0]">
            <h2 className="font-bold text-[#0D2137] text-sm">One-Click CSV / Excel Exports</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Download raw operational tables formatted for Excel, accounting software, or CA filing.
            </p>
          </div>

          <div className="divide-y divide-[#F1F5F9]">
            {exportRows.map((row) => (
              <div
                key={row.key}
                className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${row.iconBg}`}>
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-sm text-[#0D2137]">{row.title}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{row.description}</p>
                  </div>
                </div>
                {row.allowed ? (
                  <button
                    type="button"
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
                    className="min-h-[44px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl border border-[#CBD5E1] bg-white hover:border-[#00A896] hover:text-[#00A896] text-xs font-semibold text-slate-700 transition-colors cursor-pointer shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download CSV
                  </button>
                ) : (
                  <span className="text-xs font-medium text-slate-400 shrink-0">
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
        <div className="px-4 sm:px-6 py-4 border-b border-[#E2E8F0]">
          <h2 className="text-sm font-bold text-[#0D2137]">
            Membership Retention &amp; Shift Occupancy
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            7-day renewal rate, churn, paused passes, and seat occupancy across shifts.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-[#F1F5F9] border-b border-[#E2E8F0] bg-[#F8FAFC]/60 text-xs tabular-nums">
          <div className="px-4 sm:px-6 py-3 flex flex-col gap-0.5">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              7d Renewal Rate
            </span>
            <span className="font-mono text-sm font-bold text-[#008F80]">
              {membershipMetrics.renewalRatePercent}%
            </span>
          </div>
          <div className="px-4 sm:px-6 py-3 flex flex-col gap-0.5">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Active Passes
            </span>
            <span className="font-mono text-sm font-bold text-[#0D2137]">
              {membershipMetrics.activeCount}
            </span>
          </div>
          <div className="px-4 sm:px-6 py-3 flex flex-col gap-0.5">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Paused
            </span>
            <span className="font-mono text-sm font-bold text-[#0D2137]">
              {membershipMetrics.pausedCount}
            </span>
          </div>
          <div className="px-4 sm:px-6 py-3 flex flex-col gap-0.5">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Churn (Ended)
            </span>
            <span className="font-mono text-sm font-bold text-[#B91C1C]">
              {membershipMetrics.churnCount}
            </span>
          </div>
        </div>

        {membershipMetrics.occupancyByShift.length > 0 && (
          <div className="px-4 sm:px-6 py-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {membershipMetrics.occupancyByShift.map((sh) => (
              <div key={sh.shiftId} className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="font-medium text-slate-700">{sh.shiftName}</span>
                  <span className="font-mono tabular-nums text-slate-600">
                    {sh.occupiedCount}/{sh.totalSeats} ({sh.occupancyPercent}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-[#00A896] rounded-full"
                    style={{ width: `${sh.occupancyPercent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* Dues Ageing & One-Tap Multilingual WhatsApp Reminders */}
      <Section variant="bleed">
        <div className="px-4 sm:px-6 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#0D2137] flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              Dues Ageing &amp; One-Tap Reminders ({locale.toUpperCase()})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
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
            <span className="font-mono tabular-nums text-xs font-bold text-red-700 bg-red-50 px-3 py-1 rounded-full">
              Total Dues: {formatPaise(duesAgeing.totalDuesPaise)}
            </span>
          </div>
        </div>

        {/* Hairline-divided ageing buckets (no nested card borders) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-[#F1F5F9] border-b border-[#E2E8F0] bg-[#F8FAFC]/60">
          {(["0-7d", "8-15d", "16-30d", "30+d"] as const).map((bucket) => (
            <div key={bucket} className="px-4 sm:px-6 py-3 flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                {bucket}
              </span>
              <span className="font-mono tabular-nums text-sm font-bold text-[#0D2137]">
                {formatPaise(duesAgeing.buckets[bucket].totalPaise)}
              </span>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {duesAgeing.buckets[bucket].count} member(s)
              </span>
            </div>
          ))}
        </div>

        {duesAgeing.items.length === 0 ? (
          <p className="px-4 sm:px-6 py-8 text-xs text-slate-500 text-center">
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
            <div className="hidden lg:block divide-y divide-[#F1F5F9]">
              {sortedDuesItems.slice(0, 10).map((item) => (
                <div
                  key={item.studentId}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 text-xs hover:bg-[#F8FAFC] transition-colors"
                >
                  <div className="min-w-0 flex items-center gap-3">
                    <span className="font-bold text-[#0D2137] truncate">
                      {item.studentName}
                    </span>
                    <span className="font-mono text-slate-500">
                      {item.seatCode}
                    </span>
                    <span className="inline-flex items-center text-red-700 font-medium">
                      Overdue {item.bucket}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <span className="font-mono tabular-nums text-red-600 font-bold">
                      {formatPaise(item.balanceDuePaise)} due
                    </span>
                    <a
                      href={buildDuesReminderWhatsAppUrl(item, locale)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] font-semibold transition-colors"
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
    </div>
  );
}
