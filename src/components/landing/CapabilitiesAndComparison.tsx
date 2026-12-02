"use client";

import React from "react";
import { ShieldAlert, Check, X, Layers, IndianRupee, QrCode, Lock } from "lucide-react";

const METRICS = [
  {
    icon: Layers,
    stat: "0%",
    label: "Shift Overlap Collisions",
    detail: "Morning, afternoon, evening, and full-day slots guarded at database level.",
  },
  {
    icon: IndianRupee,
    stat: "100%",
    label: "Paise-Exact Accounting",
    detail: "Zero floating-point drift across cash drawers, UPI settlements, and refunds.",
  },
  {
    icon: QrCode,
    stat: "90s",
    label: "Rotating Desk QR",
    detail: "Prevents proxy check-ins and surfaces shift overstay alerts automatically.",
  },
  {
    icon: Lock,
    stat: "24/7",
    label: "Immutable Audit Trail",
    detail: "Every admission, PII unmask, and cash closing is signed and tenant-isolated.",
  },
];

const COMPARISON_ROWS = [
  {
    topic: "Seat Sharing Across Shifts",
    legacy: "Manual register checks lead to double-booked desks during exam rush.",
    studyspace: "Automated time-window collision locks prevent overlapping shift assignments.",
  },
  {
    topic: "Cash Drawer vs UPI Handover",
    legacy: "Mixed daily totals hide missing cash between morning and evening staff.",
    studyspace: "Blind daily cash drawer closing separates physical cash from UPI/Card.",
  },
  {
    topic: "Student Privacy & Staff Control",
    legacy: "Full mobile numbers and fee adjustments exposed to every counter helper.",
    studyspace: "PII masking by default + Owner PIN approval for refunds and overrides.",
  },
  {
    topic: "Fee Reminders & Renewals",
    legacy: "Missed expiry dates cause silent revenue leakage every month.",
    studyspace: "Expiring & overdue queues with instant WhatsApp renewal links and due tracking.",
  },
];

export function CapabilitiesAndComparison() {
  return (
    <section className="py-14 sm:py-18 bg-white dark:bg-[#0B1120] border-b border-[#E2E8F0] dark:border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        {/* 4-Metric Trust Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {METRICS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="p-5 rounded-2xl bg-[#F8FAFC] dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono tabular-nums text-2xl font-extrabold text-[#00A896]">
                    {item.stat}
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-[#0D2137] dark:text-slate-200 flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <h2 className="text-sm font-bold text-[#0D2137] dark:text-white">{item.label}</h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                  {item.detail}
                </p>
              </div>
            );
          })}
        </div>

        {/* Before vs After Reality Check */}
        <div className="space-y-6">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#00A896]">
              <ShieldAlert className="w-4 h-4" />
              Why Libraries Switch
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0D2137] dark:text-white">
              Outgrow paper registers and basic checklist apps
            </h2>
            <p className="text-sm sm:text-base text-[#475569] dark:text-slate-300">
              Built for high-density reading rooms where every seat shift, partial fee,
              and handover rupee has to reconcile cleanly.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {COMPARISON_ROWS.map((row) => (
              <div
                key={row.topic}
                className="p-5 rounded-2xl bg-[#F8FAFC] dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 space-y-3"
              >
                <h3 className="text-sm font-bold text-[#0D2137] dark:text-white">{row.topic}</h3>
                <div className="space-y-2 text-xs">
                  <div className="flex items-start gap-2 text-slate-600 dark:text-slate-400">
                    <X className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    <span>{row.legacy}</span>
                  </div>
                  <div className="flex items-start gap-2 text-[#0D2137] dark:text-slate-200 font-medium">
                    <Check className="w-4 h-4 text-[#00A896] shrink-0 mt-0.5" />
                    <span>{row.studyspace}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
