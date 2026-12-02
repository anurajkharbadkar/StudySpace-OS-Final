"use client";

import React, { useEffect, useState } from "react";
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  IndianRupee,
  CreditCard,
  Smartphone,
  Wallet,
  Users,
  PieChart,
  AlertTriangle,
  RefreshCw,
  MessageCircle,
  Clock,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useLanguage } from "@/context/LanguageContext";
import { MetricCard } from "@/components/ui/MetricCard";
import { MobileKpiGrid } from "@/components/mobile/MobileKpiGrid";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { computeDuesAgeing, buildDuesReminderWhatsAppUrl } from "@/lib/domain/dues-ageing";

export default function ReportsPage() {
  const {
    exportCsv,
    payments,
    expenses,
    seats,
    students,
    isHydrating,
    hydrationError,
    hasUserPermission,
    retryHydration,
  } = useStudySpace();
  const { locale } = useLanguage();
  const [todayIso, setTodayIso] = useState("2026-12-02");
  useEffect(() => {
    setTodayIso(new Date().toISOString().slice(0, 10));
  }, []);
  const duesAgeing = computeDuesAgeing(students, todayIso);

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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#00A896]/10 text-[#00A896] flex items-center justify-center">
              <BarChart3 className="w-4 h-4" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0D2137]">
              Reports & Data Exports
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            Reconcile collections, track facility margins, and export audit-ready CSV reports.
          </p>
        </div>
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold transition-colors cursor-pointer shrink-0"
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
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 animate-pulse"
        >
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="h-24 rounded-xl bg-slate-200/70 border border-slate-200" />
          ))}
        </div>
      )}

      {/* Mobile Compact 2x2 KPIs */}
      <MobileKpiGrid
        items={[
          { label: "Gross Revenue", value: formatPaise(totalCollectionsPaise), tone: "success" },
          { label: "Overhead", value: formatPaise(totalExpensesPaise), tone: "danger" },
          { label: "Net Margin", value: formatPaise(netBalancePaise), tone: "warning" },
          { label: "Occupancy", value: `${occupancyRate}%`, tone: "default" },
        ]}
      />

      {/* Financial Health Summary (Tablet/Desktop) */}
      <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          label="Total Gross Revenue"
          value={formatPaise(totalCollectionsPaise)}
          icon={IndianRupee}
          variant="success"
          subValue="Admissions & renewal collections"
        />
        <MetricCard
          label="Total Facility Overhead"
          value={formatPaise(totalExpensesPaise)}
          icon={Wallet}
          variant="danger"
          subValue="Rent, power & maintenance"
        />
        <MetricCard
          label="Net Operating Margin"
          value={formatPaise(netBalancePaise)}
          icon={PieChart}
          variant="warning"
          subValue="Collections minus operating expenses"
        />
        <MetricCard
          label="Seat Occupancy Rate"
          value={`${occupancyRate}%`}
          icon={Users}
          variant="default"
          subValue={`${occupiedSeats} of ${totalSeats} desks occupied`}
        />
      </div>

      {/* Detailed Collections Breakdown & Payment Method Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Payment Methods Split */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-[#0D2137] text-sm">Collections by Tender Method</h2>
            <span className="text-[11px] text-slate-400 font-medium">All-time</span>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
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
              <div className="flex items-center justify-between text-xs mb-1">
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
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="flex items-center gap-1.5 font-medium text-slate-700">
                  <CreditCard className="w-3.5 h-3.5 text-blue-600" />
                  Card & POS Swipe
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
        </div>

        {/* 1-Click CSV Data Exports */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-[#0D2137] text-sm">One-Click CSV / Excel Exports</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Download raw operational tables formatted for Excel, accounting software, or CA filing.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Student Register Export */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3 flex flex-col justify-between">
              <div>
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center mb-2">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-xs text-[#0D2137]">Student Register</h3>
                <p className="text-[11px] text-slate-500 mt-1">
                  All profiles, phone numbers, assigned seats, and balance dues.
                </p>
              </div>
              {hasUserPermission("CSV_EXPORT") ? (
                <button
                  onClick={() => exportCsv("students")}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-[#00A896] hover:text-[#00A896] text-xs font-semibold text-slate-700 transition-colors shadow-2xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download CSV
                </button>
              ) : (
                <span className="text-[11px] font-medium text-slate-400">
                  Restricted by role
                </span>
              )}
            </div>

            {/* Financial Ledger Export */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3 flex flex-col justify-between">
              <div>
                <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center mb-2">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-xs text-[#0D2137]">Payments Ledger</h3>
                <p className="text-[11px] text-slate-500 mt-1">
                  Monotonic receipt sequence, tender methods, reference numbers.
                </p>
              </div>
              {hasUserPermission("REPORTS_FINANCIAL_VIEW") ? (
                <button
                  onClick={() => exportCsv("payments")}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-[#00A896] hover:text-[#00A896] text-xs font-semibold text-slate-700 transition-colors shadow-2xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download CSV
                </button>
              ) : (
                <span className="text-[11px] font-medium text-slate-400">
                  Restricted by role
                </span>
              )}
            </div>

            {/* Attendance Log Export */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3 flex flex-col justify-between">
              <div>
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center mb-2">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-xs text-[#0D2137]">Attendance Audit</h3>
                <p className="text-[11px] text-slate-500 mt-1">
                  Complete check-in/out timestamps, shift allocations, student codes.
                </p>
              </div>
              {hasUserPermission("CSV_EXPORT") ? (
                <button
                  onClick={() => exportCsv("attendance")}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-[#00A896] hover:text-[#00A896] text-xs font-semibold text-slate-700 transition-colors shadow-2xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download CSV
                </button>
              ) : (
                <span className="text-[11px] font-medium text-slate-400">
                  Restricted by role
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Dues Ageing & One-Tap Multilingual WhatsApp Reminders (RPT-03, COM-01) */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#0D2137] flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              Dues Ageing &amp; One-Tap Reminders ({locale.toUpperCase()})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Sorted oldest due first. Tap WhatsApp to send a pre-filled reminder in the selected language.
            </p>
          </div>
          <span className="font-mono tabular-nums text-xs font-bold text-red-700 bg-red-50 border border-red-200 px-3 py-1 rounded-full self-start">
            Total Dues: {formatPaise(duesAgeing.totalDuesPaise)}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          {(["0-7d", "8-15d", "16-30d", "30+d"] as const).map((bucket) => (
            <div
              key={bucket}
              className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex flex-col gap-0.5"
            >
              <span className="text-[11px] font-bold text-slate-500 uppercase">{bucket}</span>
              <span className="font-mono tabular-nums text-sm font-bold text-[#0D2137]">
                {formatPaise(duesAgeing.buckets[bucket].totalPaise)}
              </span>
              <span className="text-[11px] text-slate-500">
                {duesAgeing.buckets[bucket].count} member(s)
              </span>
            </div>
          ))}
        </div>

        {duesAgeing.items.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">No pending dues right now.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {duesAgeing.items.slice(0, 10).map((item) => (
              <div
                key={item.studentId}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#0D2137] truncate">
                    {item.studentName}{" "}
                    <span className="font-mono text-slate-500 font-normal">
                      ({item.seatCode} | {item.bucket})
                    </span>
                  </p>
                  <p className="font-mono tabular-nums text-red-600 font-semibold">
                    {formatPaise(item.balanceDuePaise)} due
                  </p>
                </div>
                <a
                  href={buildDuesReminderWhatsAppUrl(item, locale)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] font-semibold transition-colors shrink-0"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Remind ({locale.toUpperCase()})</span>
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
