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
import { Button, buttonClasses } from "@/components/ui/Button";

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
        className="py-14 sm:py-20 bg-page border-b border-line"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <span className="text-overline font-semibold uppercase tracking-wider text-accent">
                Transparent INR Pricing
              </span>
              <h2 className="text-2xl sm:text-3xl font-semibold text-fg">
                Start at ₹499/month. Scale services as your branches grow.
              </h2>
              <p className="text-sm sm:text-base text-fg-2">
                All plans include a 14-day free trial, zero UPI commission, and GST-compliant
                invoicing (+18% GST).
              </p>
            </div>

            {/* Billing Cycle Switcher */}
            <div
              role="group"
              aria-label="Billing cycle"
              className="inline-flex items-center p-1 rounded-control bg-surface border border-line self-start"
            >
              <button
                type="button"
                aria-pressed={!annualBilling}
                onClick={() => setAnnualBilling(false)}
                className={`min-h-10 px-3.5 py-1.5 rounded-tag text-secondary font-semibold transition-colors cursor-pointer ${
                  !annualBilling
                    ? "bg-accent text-on-accent"
                    : "text-fg-2 hover:text-fg"
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                aria-pressed={annualBilling}
                onClick={() => setAnnualBilling(true)}
                className={`min-h-10 px-3.5 py-1.5 rounded-tag text-secondary font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  annualBilling
                    ? "bg-accent text-on-accent"
                    : "text-fg-2 hover:text-fg"
                }`}
              >
                <span>Annual</span>
                <span
                  className={`px-1.5 py-0.5 rounded-tag text-overline font-semibold ${
                    annualBilling
                      ? "bg-white/20 text-white"
                      : "bg-accent-soft text-accent"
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
                  className={`rounded-container p-6 flex flex-col justify-between gap-6 border transition-shadow bg-surface ${
                    tier.popular
                      ? "border-accent ring-2 ring-accent/20 elevation-2"
                      : "border-line elevation-1"
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-section font-semibold text-fg">
                        {tier.name}
                      </h3>
                      {tier.popular && (
                        <span className="px-2.5 h-5.5 inline-flex items-center rounded-pill bg-accent-soft text-accent text-overline font-semibold">
                          Most Popular
                        </span>
                      )}
                    </div>

                    <p className="text-secondary text-fg-2 leading-relaxed min-h-8.5">
                      {tier.tagline}
                    </p>

                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="tabular-nums text-3xl font-semibold text-fg">
                          {displayPrice}
                        </span>
                        {tier.monthlyInr !== null && (
                          <span className="text-secondary text-fg-2">
                            / month
                          </span>
                        )}
                      </div>
                      <p className="text-secondary tabular-nums font-semibold text-accent mt-1">
                        {tier.capacity}
                      </p>
                    </div>

                    <ul className="space-y-2.5 pt-2 border-t border-line">
                      {tier.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-2 text-secondary text-fg-2 leading-relaxed"
                        >
                          <Check className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Button
                    type="button"
                    variant={tier.popular ? "primary" : "secondary"}
                    size="lg"
                    onClick={() => onSelectPlan(tier.id)}
                    className="w-full justify-center"
                  >
                    <span>{tier.ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              );
            })}
          </div>

          {/* Additional Tiers for Service Increases */}
          <div className="bg-surface rounded-container border border-line p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1.5 text-overline font-semibold uppercase tracking-wider text-accent">
                  <Sparkles className="w-3.5 h-3.5 text-brand" />
                  Optional Service Expansion Tiers
                </span>
                <h3 className="text-section font-semibold text-fg mt-0.5">
                  Add automation, hardware sync, or white-glove onboarding anytime
                </h3>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => onSelectPlan("ENTERPRISE_CUSTOM")}
                className="self-start sm:self-auto"
              >
                <span>Bundle Add-Ons</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {SERVICE_ADDONS.map((addon) => {
                const Icon = addon.icon;
                return (
                  <div
                    key={addon.title}
                    className="p-4 rounded-control bg-page border border-line space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Icon className="w-4 h-4 text-brand" />
                      <span className="tabular-nums text-secondary font-semibold text-fg">
                        {addon.price}
                      </span>
                    </div>
                    <h4 className="text-secondary font-semibold text-fg">
                      {addon.title}
                    </h4>
                    <p className="text-secondary text-fg-2 leading-relaxed">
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
        className="py-14 sm:py-18 bg-surface border-b border-line"
      >
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="text-center space-y-2">
            <span className="text-overline font-semibold uppercase tracking-wider text-accent">
              Common Questions
            </span>
            <h2 className="text-2xl sm:text-3xl font-semibold text-fg">
              Everything owners ask before switching
            </h2>
          </div>

          <div className="divide-y divide-line border border-line rounded-container bg-surface overflow-hidden">
            {FAQS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full min-h-14 px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-sunken transition-colors cursor-pointer"
                  >
                    <span className="text-sm font-semibold text-fg">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-fg-2 shrink-0 transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-secondary sm:text-sm text-fg-2 leading-relaxed">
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
      <section className="py-14 sm:py-16 bg-page">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-container bg-navy text-white p-8 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 elevation-2">
            <div className="space-y-2 max-w-xl">
              <h2 className="text-2xl sm:text-3xl font-semibold">
                Ready to retire the paper register tonight?
              </h2>
              <p className="text-sm text-white/75">
                14-day free trial | No credit card required | Setup in 15 minutes
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={() => onSelectPlan("DEMO")}
                className="min-h-12 px-6"
              >
                <span>Request Free Setup</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
              <Link
                href="/login"
                className={buttonClasses({
                  variant: "ghost",
                  size: "lg",
                  className: "min-h-12 px-6 bg-white/10 hover:bg-white/20 text-white hover:text-white",
                })}
              >
                Sign In to Portal
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-surface border-t border-line py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-secondary text-fg-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-brand shrink-0" />
            <span className="font-semibold text-fg">StudySpace OS</span>
            <span>| Built for Indian Reading Rooms &amp; Study Libraries</span>
          </div>
          <nav aria-label="Footer links" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
            <a href="#platform" className="min-h-11 inline-flex items-center hover:text-fg transition-colors">
              Platform
            </a>
            <a href="#pricing" className="min-h-11 inline-flex items-center hover:text-fg transition-colors">
              Pricing
            </a>
            <a href="#security" className="min-h-11 inline-flex items-center hover:text-fg transition-colors">
              Security
            </a>
            <Link href="/privacy" className="min-h-11 inline-flex items-center hover:text-fg transition-colors">
              Privacy
            </Link>
            <Link href="/login" className="min-h-11 inline-flex items-center hover:text-fg font-semibold text-fg transition-colors">
              Staff Login
            </Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
