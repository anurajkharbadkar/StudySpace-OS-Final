"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  MessageCircle,
  Sparkles,
  Fingerprint,
  Globe,
  FileSpreadsheet,
} from "lucide-react";
import type { PlanInterestCode } from "./LeadCaptureModal";

interface PricingAndFaqSectionProps {
  onSelectPlan: (plan: PlanInterestCode) => void;
}

interface PricingTier {
  id: PlanInterestCode;
  name: string;
  tagline: string;
  monthlyInr: number | null;
  annualMonthlyInr: number | null;
  popular?: boolean;
  capacity: string;
  ctaLabel: string;
  features: string[];
}

const PRICING_TIERS: PricingTier[] = [
  {
    id: "STARTER_499",
    name: "Starter",
    tagline: "For single-hall reading rooms replacing paper registers",
    monthlyInr: 499,
    annualMonthlyInr: 399,
    capacity: "Up to 100 seats | 1 branch",
    ctaLabel: "Start Starter Trial",
    features: [
      "Shift-wise seat map (Morning, Evening, Full-Day)",
      "Quick admissions & digital fee receipts",
      "Pending dues queue & CSV export",
      "5 staff & receptionist logins",
    ],
  },
  {
    id: "GROWTH_999",
    name: "Growth",
    tagline: "Complete daily operations, QR terminal & cash accountability",
    monthlyInr: 999,
    annualMonthlyInr: 799,
    popular: true,
    capacity: "Up to 300 seats | Custom layout",
    ctaLabel: "Start Growth Trial",
    features: [
      "Everything in Starter, plus custom floor designer",
      "Blind Daily Cash Closing & UPI/Card split ledger",
      "90s dynamic QR attendance & overstay radar",
      "Lockers, Waitlist & operating expenses tracker",
    ],
  },
  {
    id: "SCALE_1999",
    name: "Scale",
    tagline: "For multi-branch libraries & exam prep chains",
    monthlyInr: 1999,
    annualMonthlyInr: 1599,
    capacity: "Up to 1,000 seats | Up to 5 branches",
    ctaLabel: "Start Scale Trial",
    features: [
      "Everything in Growth across 5 branches",
      "Owner PIN elevation for refunds & overrides",
      "Default PII masking with HMAC audit logs",
      "Role-based RBAC & priority WhatsApp support",
    ],
  },
  {
    id: "ENTERPRISE_CUSTOM",
    name: "Franchise",
    tagline: "Tailored multi-city rollouts & dedicated SLA",
    monthlyInr: null,
    annualMonthlyInr: null,
    capacity: "Unlimited seats & branches",
    ctaLabel: "Request Custom Quote",
    features: [
      "Centralized franchise owner HQ & reports",
      "Custom API integrations & dedicated onboarding",
      "White-glove Excel / competitor migration",
      "Dedicated account engineer & uptime SLA",
    ],
  },
];

const SERVICE_ADDONS = [
  {
    title: "WhatsApp Automation Pack",
    price: "+₹299/mo",
    icon: MessageCircle,
    description:
      "Automated 7-3-1 renewal reminders, payment confirmations, and seat allotment alerts.",
  },
  {
    title: "Biometric / eSSL Sync",
    price: "+₹399/mo",
    icon: Fingerprint,
    description:
      "Real-time fingerprint and face-terminal check-in logs synced directly to shift overstay radar.",
  },
  {
    title: "Public Student Portal",
    price: "+₹499/mo",
    icon: Globe,
    description:
      "Branded library website with live seat availability, plan inquiry capture, and student passbook.",
  },
  {
    title: "Assisted Register Migration",
    price: "₹1,499 one-time",
    icon: FileSpreadsheet,
    description:
      "Done-for-you import from Excel, LiboLink, or My Abhyasika plus custom multi-floor map setup.",
  },
];

const FAQS = [
  {
    q: "Can we migrate existing student data from registers, Excel, LiboLink, or My Abhyasika?",
    a: "Yes. Every plan supports CSV bulk import from the Student Registry, and our onboarding team helps map columns from Excel or your existing software during your free trial.",
  },
  {
    q: "How does shift sharing work without double-booking a seat?",
    a: "Seats check time-window overlaps before confirming an admission or transfer. A single desk can safely hold Morning, Afternoon, and Evening members simultaneously while blocking conflicting Full-Day allocations.",
  },
  {
    q: "Does it work on mobile phones and reception tablets?",
    a: "Yes. Every workflow—admissions, seat walks, QR attendance scanning, expense entry, and daily cash closing—is responsive from 360px phones to reception tablets and desktop monitors.",
  },
  {
    q: "Are GST tax invoices included with paid plans?",
    a: "Yes. All pricing is billed natively in INR with GST-compliant tax invoices (18% GST added at billing) so you can claim Input Tax Credit.",
  },
  {
    q: "Do you charge any commission on student UPI fee payments?",
    a: "No. Students pay directly to your library's UPI QR or bank account with 0% platform commission—StudySpace OS tracks payment mode, reference ID, and balance dues cleanly.",
  },
  {
    q: "Can we upgrade plans or add extra services as our library grows?",
    a: "Yes. Start on Starter (₹499/mo) or Growth (₹999/mo) and add branches, biometric sync, or WhatsApp automation anytime without losing historical receipts or audit logs.",
  },
];

export function PricingAndFaqSection({ onSelectPlan }: PricingAndFaqSectionProps) {
  const [annualBilling, setAnnualBilling] = useState(true);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  return (
    <>
      {/* Pricing Section */}
      <section
        id="pricing"
        className="py-14 sm:py-20 bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-slate-800"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <span className="text-xs font-bold uppercase tracking-wider text-[#00A896]">
                Transparent INR Pricing
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0D2137] dark:text-white">
                Start at ₹499/month. Scale services as your branches grow.
              </h2>
              <p className="text-sm sm:text-base text-[#475569] dark:text-slate-300">
                All plans include a 14-day free trial, zero UPI commission, and GST-compliant
                invoicing (+18% GST).
              </p>
            </div>

            {/* Billing Cycle Switcher */}
            <div
              role="group"
              aria-label="Billing cycle"
              className="inline-flex items-center p-1 rounded-xl bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 self-start"
            >
              <button
                type="button"
                aria-pressed={!annualBilling}
                onClick={() => setAnnualBilling(false)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  !annualBilling
                    ? "bg-[#00A896] text-white"
                    : "text-[#64748B] dark:text-slate-400 hover:text-[#0D2137] dark:hover:text-white"
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                aria-pressed={annualBilling}
                onClick={() => setAnnualBilling(true)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  annualBilling
                    ? "bg-[#00A896] text-white"
                    : "text-[#64748B] dark:text-slate-400 hover:text-[#0D2137] dark:hover:text-white"
                }`}
              >
                <span>Annual</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[11px] font-bold ${
                    annualBilling
                      ? "bg-white/20 text-white"
                      : "bg-[#E6F7F5] text-[#007A6E]"
                  }`}
                >
                  Save 20%
                </span>
              </button>
            </div>
          </div>

          {/* 4 Base Plans */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
            {PRICING_TIERS.map((tier) => {
              const displayPrice =
                tier.monthlyInr === null
                  ? "Custom"
                  : `₹${(annualBilling ? tier.annualMonthlyInr : tier.monthlyInr)?.toLocaleString("en-IN")}`;
              return (
                <div
                  key={tier.id}
                  className={`rounded-2xl p-6 flex flex-col justify-between gap-6 border transition-shadow ${
                    tier.popular
                      ? "bg-white dark:bg-slate-900 border-[#00A896] ring-2 ring-[#00A896]/20 shadow-lg"
                      : "bg-white dark:bg-slate-900 border-[#E2E8F0] dark:border-slate-800 shadow-2xs"
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-extrabold text-[#0D2137] dark:text-white">
                        {tier.name}
                      </h3>
                      {tier.popular && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#E6F7F5] dark:bg-[#00A896]/20 text-[#007A6E] dark:text-[#2DD4BF] text-[11px] font-bold">
                          Most Popular
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed min-h-[34px]">
                      {tier.tagline}
                    </p>

                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono tabular-nums text-3xl font-extrabold text-[#0D2137] dark:text-white">
                          {displayPrice}
                        </span>
                        {tier.monthlyInr !== null && (
                          <span className="text-xs text-[#64748B] dark:text-slate-400">
                            / month
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-mono tabular-nums font-semibold text-[#00A896] mt-1">
                        {tier.capacity}
                      </p>
                    </div>

                    <ul className="space-y-2.5 pt-2 border-t border-[#F1F5F9] dark:border-slate-800">
                      {tier.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-2 text-xs text-[#334155] dark:text-slate-300 leading-relaxed"
                        >
                          <Check className="w-4 h-4 text-[#00A896] shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectPlan(tier.id)}
                    className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      tier.popular
                        ? "bg-[#00A896] hover:bg-[#008f80] text-white"
                        : "bg-[#F8FAFC] dark:bg-slate-800 hover:bg-[#00A896] hover:border-[#00A896] hover:text-white text-[#0D2137] dark:text-white border border-[#E2E8F0] dark:border-slate-700"
                    }`}
                  >
                    <span>{tier.ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Additional Tiers for Service Increases */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#00A896]">
                  <Sparkles className="w-3.5 h-3.5" />
                  Optional Service Expansion Tiers
                </span>
                <h3 className="text-lg font-extrabold text-[#0D2137] dark:text-white mt-0.5">
                  Add automation, hardware sync, or white-glove onboarding anytime
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onSelectPlan("ENTERPRISE_CUSTOM")}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 hover:border-[#00A896] text-xs font-semibold text-[#0D2137] dark:text-white inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
              >
                <span>Bundle Add-Ons</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {SERVICE_ADDONS.map((addon) => {
                const Icon = addon.icon;
                return (
                  <div
                    key={addon.title}
                    className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Icon className="w-4 h-4 text-[#00A896]" />
                      <span className="font-mono tabular-nums text-xs font-bold text-[#0D2137] dark:text-white">
                        {addon.price}
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-[#0D2137] dark:text-white">
                      {addon.title}
                    </h4>
                    <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                      {addon.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section
        id="faq"
        className="py-14 sm:py-18 bg-white dark:bg-[#0B1120] border-b border-[#E2E8F0] dark:border-slate-800"
      >
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="text-center space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#00A896]">
              Common Questions
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0D2137] dark:text-white">
              Everything owners ask before switching
            </h2>
          </div>

          <div className="divide-y divide-[#E2E8F0] dark:divide-slate-800 border border-[#E2E8F0] dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 overflow-hidden">
            {FAQS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full min-h-[56px] px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-[#F8FAFC] dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                  >
                    <span className="text-sm font-bold text-[#0D2137] dark:text-white">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#64748B] shrink-0 transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-[#475569] dark:text-slate-300 leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final Conversion CTA Band */}
      <section className="py-14 sm:py-16 bg-[#F8FAFC] dark:bg-[#0F172A]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl bg-[#0D2137] text-white p-8 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 shadow-xl">
            <div className="space-y-2 max-w-xl">
              <h2 className="text-2xl sm:text-3xl font-extrabold">
                Ready to retire the paper register tonight?
              </h2>
              <p className="text-sm text-slate-300">
                14-day free trial | No credit card required | Setup in 15 minutes
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
              <button
                type="button"
                onClick={() => onSelectPlan("DEMO")}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Request Free Setup</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <Link
                href="/login"
                className="min-h-[48px] px-6 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-semibold inline-flex items-center justify-center transition-colors"
              >
                Sign In to Portal
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-white dark:bg-[#0B1120] border-t border-[#E2E8F0] dark:border-slate-800 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B] dark:text-slate-400">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#00A896]" />
            <span className="font-bold text-[#0D2137] dark:text-white">StudySpace OS</span>
            <span>| Built for Indian Reading Rooms &amp; Study Libraries</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#platform" className="hover:text-[#0D2137] dark:hover:text-white">
              Platform
            </a>
            <a href="#pricing" className="hover:text-[#0D2137] dark:hover:text-white">
              Pricing
            </a>
            <a href="#security" className="hover:text-[#0D2137] dark:hover:text-white">
              Security
            </a>
            <Link href="/login" className="hover:text-[#0D2137] dark:hover:text-white font-semibold">
              Staff Login
            </Link>
          </div>
        </div>
      </footer>
    </>
  );
}
