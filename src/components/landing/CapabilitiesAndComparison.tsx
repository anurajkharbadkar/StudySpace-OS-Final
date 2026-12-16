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
    <section className="py-14 sm:py-18 bg-surface border-b border-line">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        {/* 4-Metric Trust Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {METRICS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="p-5 rounded-container bg-page border border-line space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="tabular-nums text-2xl font-semibold text-accent">
                    {item.stat}
                  </span>
                  <div className="w-9 h-9 rounded-control bg-surface border border-line text-fg flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <h2 className="text-section font-semibold text-fg">{item.label}</h2>
                <p className="text-secondary text-fg-2 leading-relaxed">
                  {item.detail}
                </p>
              </div>
            );
          })}
        </div>

        {/* Before vs After Reality Check */}
        <div className="space-y-6">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 text-overline font-semibold uppercase tracking-wider text-accent">
              <ShieldAlert className="w-4 h-4 text-brand" />
              Why Libraries Switch
            </span>
            <h2 className="text-2xl sm:text-3xl font-semibold text-fg">
              Outgrow paper registers and basic checklist apps
            </h2>
            <p className="text-sm sm:text-base text-fg-2">
              Built for high-density reading rooms where every seat shift, partial fee,
              and handover rupee has to reconcile cleanly.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {COMPARISON_ROWS.map((row) => (
              <div
                key={row.topic}
                className="p-5 rounded-container bg-page border border-line space-y-3"
              >
                <h3 className="text-section font-semibold text-fg">{row.topic}</h3>
                <div className="space-y-2 text-secondary">
                  <div className="flex items-start gap-2 text-fg-2">
                    <X className="w-4 h-4 text-bad shrink-0 mt-0.5" />
                    <span>{row.legacy}</span>
                  </div>
                  <div className="flex items-start gap-2 text-fg font-medium">
                    <Check className="w-4 h-4 text-ok shrink-0 mt-0.5" />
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
