"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Grid3X3,
  Lock,
  QrCode,
  ShieldCheck,
  Sparkles,
  IndianRupee,
} from "lucide-react";

interface HeroSectionProps {
  onOpenLeadModal: () => void;
}

type PreviewTab = "seats" | "ledger" | "attendance";

const PREVIEW_SEATS = [
  { code: "A-01", student: "Aarav S.", state: "OCCUPIED" as const, shift: "MORN" },
  { code: "A-02", student: "Priya M.", state: "EXPIRING" as const, shift: "MORN" },
  { code: "A-03", student: "Vacant", state: "AVAILABLE" as const, shift: "ALL" },
  { code: "A-04", student: "Rohan K.", state: "OCCUPIED" as const, shift: "FULL" },
  { code: "B-01", student: "Sneha P.", state: "OCCUPIED" as const, shift: "MORN" },
  { code: "B-02", student: "Vacant", state: "AVAILABLE" as const, shift: "ALL" },
];

export function HeroSection({ onOpenLeadModal }: HeroSectionProps) {
  const [activeTab, setActiveTab] = useState<PreviewTab>("seats");

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-white via-[#F8FAFC] to-[#F1F5F9] dark:from-[#0B1120] dark:via-[#0F172A] dark:to-[#0B1120] border-b border-[#E2E8F0] dark:border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Column: Positioning & Conversion */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#E6F7F5] dark:bg-[#00A896]/20 border border-[#99E2D8] dark:border-[#00A896]/40 text-[#007A6E] dark:text-[#2DD4BF] text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Commercial OS for Reading Rooms &amp; Study Libraries</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#0D2137] dark:text-white leading-[1.12]">
              Run Every Shift, Seat, and Rupee From One{" "}
              <span className="text-[#00A896]">Operating System.</span>
            </h1>

            <p className="text-base sm:text-lg text-[#475569] dark:text-slate-300 leading-relaxed max-w-xl">
              Replace paper registers and scattered spreadsheets with shift-aware floor
              maps, zero-commission UPI receipts, blind cash drawer closing, and
              anti-proxy QR attendance.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onOpenLeadModal}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-sm font-bold shadow-md shadow-[#00A896]/20 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Start Free Trial &amp; Demo</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <Link
                href="/login"
                className="min-h-[48px] px-6 py-3 rounded-xl bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 hover:border-[#0D2137] dark:hover:border-slate-500 text-[#0D2137] dark:text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Operator Sign In</span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-[#475569] dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#00A896]" />
                Native INR + GST ready
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#00A896]" />
                Free Excel / Register import
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#00A896]" />
                Built for desktop, tablet &amp; mobile
              </span>
            </div>
          </div>

          {/* Right Column: Interactive Product Console Preview */}
          <div className="lg:col-span-6">
            <div className="bg-white dark:bg-[#0F172A] rounded-2xl border border-[#E2E8F0] dark:border-slate-800 shadow-xl overflow-hidden">
              {/* Preview Top Bar */}
              <div className="px-4 py-3 bg-[#0D2137] text-white flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span>Apex Study Library | Floor 1</span>
                </div>
                <div
                  role="tablist"
                  aria-label="Interactive product preview"
                  className="inline-flex bg-white/10 rounded-lg p-0.5 gap-1"
                >
                  {(
                    [
                      { id: "seats", label: "Seat Map", icon: Grid3X3 },
                      { id: "ledger", label: "Cash Closing", icon: IndianRupee },
                      { id: "attendance", label: "QR Kiosk", icon: QrCode },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveTab(tab.id)}
                        className={`min-h-[36px] px-2.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          active
                            ? "bg-[#00A896] text-white"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Preview Body */}
              <div className="p-4 sm:p-5 space-y-4">
                {activeTab === "seats" && (
                  <>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#0D2137] dark:text-white">
                        Morning Shift (06:00 AM - 02:00 PM)
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#00A896]">
                        86% Occupied (69/80)
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {PREVIEW_SEATS.map((seat) => (
                        <div
                          key={seat.code}
                          className={`p-3 rounded-xl border text-xs ${
                            seat.state === "AVAILABLE"
                              ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800"
                              : seat.state === "EXPIRING"
                              ? "bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800"
                              : "bg-slate-50 dark:bg-slate-900 border-[#E2E8F0] dark:border-slate-800"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono font-bold text-[#0D2137] dark:text-white">
                              {seat.code}
                            </span>
                            <span
                              className={`text-[11px] font-semibold ${
                                seat.state === "AVAILABLE"
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : seat.state === "EXPIRING"
                                  ? "text-amber-700 dark:text-amber-400"
                                  : "text-slate-500 dark:text-slate-400"
                              }`}
                            >
                              {seat.state === "AVAILABLE"
                                ? "Free"
                                : seat.state === "EXPIRING"
                                ? "Expiring"
                                : seat.shift}
                            </span>
                          </div>
                          <p className="mt-1 font-medium text-[#334155] dark:text-slate-300 truncate">
                            {seat.student}
                          </p>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {activeTab === "ledger" && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800">
                        <span className="text-xs text-[#64748B] dark:text-slate-400 block">
                          Cash In Drawer
                        </span>
                        <span className="font-mono tabular-nums text-lg font-bold text-[#0D2137] dark:text-white">
                          ₹8,400.00
                        </span>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800">
                        <span className="text-xs text-[#64748B] dark:text-slate-400 block">
                          UPI / Digital Settlement
                        </span>
                        <span className="font-mono tabular-nums text-lg font-bold text-[#00A896]">
                          ₹19,250.00
                        </span>
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2">
                        <Lock className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                        <span className="font-semibold text-[#0D2137] dark:text-white">
                          Daily Cash Closing Verified
                        </span>
                      </div>
                      <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                        Variance ₹0.00
                      </span>
                    </div>
                  </div>
                )}

                {activeTab === "attendance" && (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#0D2137] text-white flex items-center justify-center shrink-0">
                          <QrCode className="w-5 h-5 text-[#00A896]" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-[#0D2137] dark:text-white">
                            Dynamic 90s Anti-Proxy QR
                          </p>
                          <p className="text-xs text-[#64748B] dark:text-slate-400 font-mono tabular-nums">
                            HMAC verified | 46 students inside
                          </p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-[#E6F7F5] text-[#007A6E] text-xs font-bold">
                        Live
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-amber-900 dark:text-amber-300">
                        Grace Window Alert: 2 morning seats passing 2:15 PM
                      </span>
                      <span className="font-mono font-bold text-amber-700 dark:text-amber-400 shrink-0">
                        Notify
                      </span>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-[#F1F5F9] dark:border-slate-800 flex items-center justify-between text-xs text-[#64748B] dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#00A896]" />
                    Audit hash chain active
                  </span>
                  <span className="font-mono tabular-nums">Multi-tenant PostgreSQL</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
