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
import { Button, buttonClasses } from "@/components/ui/Button";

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
    <section className="relative overflow-hidden bg-gradient-to-b from-surface via-page to-sunken border-b border-line">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Column: Positioning & Conversion */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-pill bg-accent-soft border border-accent/25 text-accent text-secondary font-semibold">
              <Sparkles className="w-3.5 h-3.5 shrink-0 text-brand" />
              <span>Commercial OS for Reading Rooms &amp; Study Libraries</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-fg leading-[1.12]">
              Run Every Shift, Seat, and Rupee From One{" "}
              <span className="text-accent">Operating System.</span>
            </h1>

            <p className="text-base sm:text-lg text-fg-2 leading-relaxed max-w-xl">
              Replace paper registers and scattered spreadsheets with shift-aware floor
              maps, zero-commission UPI receipts, blind cash drawer closing, and
              anti-proxy QR attendance.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={onOpenLeadModal}
                className="px-6 min-h-12"
              >
                <span>Start Free Trial &amp; Demo</span>
                <ArrowRight className="w-4 h-4" />
              </Button>

              <Link
                href="/login"
                className={buttonClasses({ variant: "secondary", size: "lg", className: "px-6 min-h-12" })}
              >
                <span>Operator Sign In</span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-secondary text-fg-2">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-brand" />
                Native INR + GST ready
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-brand" />
                Free Excel / Register import
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-brand" />
                Built for desktop, tablet &amp; mobile
              </span>
            </div>
          </div>

          {/* Right Column: Interactive Product Console Preview */}
          <div className="lg:col-span-6">
            <div className="bg-surface rounded-container border border-line elevation-2 overflow-hidden">
              {/* Preview Top Bar */}
              <div className="px-4 py-3 bg-navy text-white flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-secondary font-semibold">
                  <span className="w-2 h-2 rounded-full bg-ok-dot" />
                  <span>Apex Study Library | Floor 1</span>
                </div>
                <div
                  role="tablist"
                  aria-label="Interactive product preview"
                  className="inline-flex bg-white/10 rounded-control p-0.5 gap-1"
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
                        className={`min-h-9 px-2.5 py-1 rounded-tag text-secondary font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          active
                            ? "bg-accent text-on-accent"
                            : "text-white/75 hover:text-white"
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
                    <div className="flex items-center justify-between gap-2 text-secondary">
                      <span className="font-semibold text-fg">
                        Morning Shift (06:00 AM - 02:00 PM)
                      </span>
                      <span className="tabular-nums font-semibold text-accent">
                        86% Occupied (69/80)
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {PREVIEW_SEATS.map((seat) => (
                        <div
                          key={seat.code}
                          className={`p-3 rounded-control border text-secondary ${
                            seat.state === "AVAILABLE"
                              ? "bg-ok-tint border-ok/30"
                              : seat.state === "EXPIRING"
                              ? "bg-warn-tint border-warn/30"
                              : "bg-sunken border-line"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono font-semibold text-fg">
                              {seat.code}
                            </span>
                            <span
                              className={`text-overline font-semibold ${
                                seat.state === "AVAILABLE"
                                  ? "text-ok"
                                  : seat.state === "EXPIRING"
                                  ? "text-warn"
                                  : "text-fg-2"
                              }`}
                            >
                              {seat.state === "AVAILABLE"
                                ? "Free"
                                : seat.state === "EXPIRING"
                                ? "Expiring"
                                : seat.shift}
                            </span>
                          </div>
                          <p className="mt-1 font-medium text-fg-2 truncate">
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
                      <div className="p-3.5 rounded-control bg-page border border-line">
                        <span className="text-secondary text-fg-2 block">
                          Cash In Drawer
                        </span>
                        <span className="tabular-nums text-lg font-semibold text-fg">
                          ₹8,400.00
                        </span>
                      </div>
                      <div className="p-3.5 rounded-control bg-page border border-line">
                        <span className="text-secondary text-fg-2 block">
                          UPI / Digital Settlement
                        </span>
                        <span className="tabular-nums text-lg font-semibold text-accent">
                          ₹19,250.00
                        </span>
                      </div>
                    </div>
                    <div className="p-3.5 rounded-control bg-ok-tint border border-ok/30 flex items-center justify-between gap-3 text-secondary">
                      <div className="flex items-center gap-2">
                        <Lock className="w-4 h-4 text-ok shrink-0" />
                        <span className="font-semibold text-fg">
                          Daily Cash Closing Verified
                        </span>
                      </div>
                      <span className="tabular-nums font-semibold text-ok">
                        Variance ₹0.00
                      </span>
                    </div>
                  </div>
                )}

                {activeTab === "attendance" && (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-control bg-page border border-line flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-control bg-navy text-white flex items-center justify-center shrink-0">
                          <QrCode className="w-5 h-5 text-brand" />
                        </div>
                        <div>
                          <p className="text-section font-semibold text-fg">
                            Dynamic 90s Anti-Proxy QR
                          </p>
                          <p className="text-secondary text-fg-2 tabular-nums">
                            HMAC verified | 46 students inside
                          </p>
                        </div>
                      </div>
                      <span className="px-2.5 h-6 inline-flex items-center rounded-pill bg-accent-soft text-accent text-overline font-semibold">
                        Live
                      </span>
                    </div>
                    <div className="p-3.5 rounded-control bg-warn-tint border border-warn/30 flex items-center justify-between gap-2 text-secondary">
                      <span className="font-semibold text-warn">
                        Grace Window Alert: 2 morning seats passing 2:15 PM
                      </span>
                      <span className="font-semibold text-warn shrink-0">
                        Notify
                      </span>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-line flex items-center justify-between text-secondary text-fg-2">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-brand" />
                    Audit hash chain active
                  </span>
                  <span>Multi-tenant PostgreSQL</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
