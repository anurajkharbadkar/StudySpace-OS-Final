"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Database,
  Layers,
  MessageSquare,
  Moon,
  QrCode,
  ShieldCheck,
  Sparkles,
  Sun,
} from "lucide-react";
import type { PlanInterestCode } from "./LeadCaptureModal";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { useOptionalTheme } from "@/context/ThemeContext";

interface PricingAndFaqSectionProps {
  onSelectPlan: (plan: PlanInterestCode) => void;
}

type BillingCycle = "monthly" | "annual";

interface PricingTier {
  planCode: PlanInterestCode;
  name: string;
  target: string;
  monthlyPrice: string;
  annualPrice: string;
  unitLabel: string;
  seatQuota: string;
  popular?: boolean;
  ctaLabel: string;
  features: string[];
}

const PRICING_TIERS: PricingTier[] = [
  {
    planCode: "STARTER_499",
    name: "Starter",
    target: "Single small reading room digitizing paper registers",
    monthlyPrice: "₹499",
    annualPrice: "₹399",
    unitLabel: "/month",
    seatQuota: "1 Branch, up to 100 seats",
    ctaLabel: "Start Starter Trial",
    features: [
      "Visual floor and shift collision lock",
      "Walk-in admission and pro-rata renewal dues",
      "UPI, Card, and Cash receipt tracking",
      "WhatsApp dues text copy templates",
      "Student contact masking for receptionists",
    ],
  },
  {
    planCode: "GROWTH_999",
    name: "Growth",
    target: "Growing library adding shifts, waitlist, and gate QR",
    monthlyPrice: "₹999",
    annualPrice: "₹799",
    unitLabel: "/month",
    seatQuota: "1 Branch, up to 300 seats",
    popular: true,
    ctaLabel: "Start Growth Trial",
    features: [
      "Everything in Starter, plus Locker add-ons",
      "Blind daily cash closing and Owner PIN lock",
      "90-second anti-proxy QR gate check-in",
      "Automated waitlist matching for freed seats",
      "Live Public Branch Showcase (/b/[slug])",
    ],
  },
  {
    planCode: "SCALE_1999",
    name: "Scale",
    target: "Established operators and multi-branch city chains",
    monthlyPrice: "₹1,999",
    annualPrice: "₹1,599",
    unitLabel: "/month",
    seatQuota: "Up to 5 Branches, 1,000 seats",
    ctaLabel: "Start Scale Trial",
    features: [
      "Everything in Growth across 5 branches",
      "Unified owner cross-branch branch switcher",
      "CA-ready GST invoices and deposit registers",
      "Student PWA onboarding with device cap rules",
      "Full immutable PII unmask and audit exports",
    ],
  },
  {
    planCode: "ENTERPRISE_CUSTOM",
    name: "Franchise",
    target: "Large study library networks (6+ branches)",
    monthlyPrice: "Custom",
    annualPrice: "Custom",
    unitLabel: "annual quote",
    seatQuota: "6+ Branches, Unlimited seats",
    ctaLabel: "Request Franchise Quote",
    features: [
      "Central brand directory across city branches",
      "Custom domain / white-label public portals",
      "Bulk historical Excel onboarding assistance",
      "Dedicated SLA and account onboarding engineer",
      "Custom role permissions and compliance reviews",
    ],
  },
];

const ADDONS = [
  {
    name: "WhatsApp Automation Pack",
    price: "₹299/mo",
    desc: "Automated dues reminders, expiry alerts, and PDF fee receipts sent directly over official API.",
    icon: MessageSquare,
  },
  {
    name: "Biometric / eSSL Sync",
    price: "₹499/mo",
    desc: "Link gate turnstiles or fingerprint devices so inactive passes block entry automatically.",
    icon: ShieldCheck,
  },
  {
    name: "Public Student Portal",
    price: "₹399/mo",
    desc: "Self-serve passbook, digital receipts, pause requests, and holiday announcements on /student.",
    icon: QrCode,
  },
  {
    name: "Assisted Register Migration",
    price: "₹1,999 one-time",
    desc: "Upload spreadsheets or notebook photos; we map active seats, shifts, deposits, and due dates.",
    icon: Database,
  },
];

const CAPABILITY_ROWS: {
  feature: string;
  starter: string;
  growth: string;
  scale: string;
}[] = [
  {
    feature: "Multi-Shift Matrix & Overlap Lock",
    starter: "Included",
    growth: "Included",
    scale: "Included",
  },
  {
    feature: "Blind Daily Cash Closing & Owner PIN",
    starter: "Basic summary",
    growth: "Full Blind + PIN",
    scale: "Multi-Branch",
  },
  {
    feature: "Lockers & Automated Waitlist Queue",
    starter: "Manual",
    growth: "Included",
    scale: "Included",
  },
  {
    feature: "Public Branch Storefront (/b/[slug])",
    starter: "Optional add-on",
    growth: "Included",
    scale: "Multi-Branch Hub",
  },
  {
    feature: "Student PWA (/student) & 90s Gate QR",
    starter: "Optional add-on",
    growth: "Gate QR included",
    scale: "QR + Device Cap",
  },
  {
    feature: "GST Billing & Audit Trail CSV Exports",
    starter: "Standard export",
    growth: "Receipts + Dues",
    scale: "Full Audit + GST",
  },
];

const LAUNCH_STEPS = [
  {
    step: "01",
    title: "Build Rooms and Shifts",
    duration: "5 minutes",
    detail:
      "Start cleanly from zero seats: set floors, aisle layout, acoustic zones, and Morning, Afternoon, or Night shift rules.",
  },
  {
    step: "02",
    title: "Import Existing Students",
    duration: "8 minutes",
    detail:
      "Import your Excel register or use Walk-In quick admission while testing with 12 sample students inside your trial sandbox.",
  },
  {
    step: "03",
    title: "Share Public Link & Gate QR",
    duration: "2 minutes",
    detail:
      "Add your /b/[slug] link to Google Maps, print the standee QR for your gate, and activate 90-second check-in.",
  },
];

const FAQS = [
  {
    q: "How quickly can I move out of paper notebooks or Excel?",
    a: "Most owners launch within 15 minutes. Our guided Setup Wizard lets you generate rooms and desks from zero, confirm shift plans, and either upload a spreadsheet or add members batch-by-batch during reception hours.",
  },
  {
    q: "How does shift-sharing work without accidental double-bookings?",
    a: "Each branch defines compatible shift windows. Database-level time-range collision checks block Morning + Full-Day conflicts on the same desk while safely allowing Morning + Afternoon + Night sharing.",
  },
  {
    q: "What if students share one login or forward attendance QR screenshots?",
    a: "Attendance gate QR tokens rotate every 90 seconds with HMAC anti-replay verification, making screenshots useless. In the Student App PWA, invite-link onboarding pairs cleanly with configurable per-student device caps.",
  },
  {
    q: "Does StudySpace OS require expensive hardware or biometric machines?",
    a: "No. Everything runs in any modern mobile or desktop browser. You can start with dynamic gate QR attendance on a spare tablet or printed standee, and optionally add Biometric / eSSL Sync later.",
  },
  {
    q: "How do reception staff handle cash drawers without accessing owner reports?",
    a: "Staff roles can issue receipts and submit blind end-of-shift physical cash counts without editing closed totals. Reopening closed ledgers, variance overrides, or partial refunds automatically prompt for the Owner PIN.",
  },
  {
    q: "How does the Public Branch Page help women students and parents?",
    a: "Your /b/[slug] page highlights live seat vacancy by shift, Women-Only zones, CCTV and fire safety status, and house rules without leaking existing student names. Under-18 self-admissions require guardian verification and consent.",
  },
  {
    q: "Can I pause memberships for exams or switch branches cleanly?",
    a: "Yes. Pro-rata upgrades and Pass Pause / Freeze recalculate remaining active days automatically without messy manual calendar arithmetic. Scale plans allow instant switching across all city branches.",
  },
  {
    q: "Are there lock-in contracts or surprise GST charges?",
    a: "Monthly and annual plans carry zero lock-in. You can export your full student roster, payment receipts, and fee ledger in CSV format at any time.",
  },
];

export function PricingAndFaqSection({ onSelectPlan }: PricingAndFaqSectionProps) {
  const [billing, setBilling] = useState<BillingCycle>("annual");
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [showCompareTable, setShowCompareTable] = useState<boolean>(true);
  const themeCtx = useOptionalTheme();
  const isDark = themeCtx?.resolvedTheme === "dark";

  return (
    <>
      {/* Band 1: Fast Switch Onboarding Strip */}
      <section className="py-14 sm:py-16 bg-surface border-b border-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-overline font-semibold uppercase tracking-wider text-accent">
                Zero-Disruption Rollout
              </p>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-fg">
                Go live in 15 minutes without pausing admissions
              </h2>
            </div>
            <Link
              href="/start-trial?plan=DEMO&mode=trial"
              className="text-secondary font-semibold text-accent hover:underline inline-flex items-center gap-1 shrink-0"
            >
              <span>Open Trial Setup Wizard</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {LAUNCH_STEPS.map((item) => (
              <div
                key={item.step}
                className="p-6 rounded-container bg-page border border-line space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="num-tabular text-caption font-semibold text-accent uppercase tracking-wider">
                    Step {item.step}
                  </span>
                  <Badge variant="neutral">{item.duration}</Badge>
                </div>
                <h3 className="text-section font-semibold text-fg">{item.title}</h3>
                <p className="text-secondary text-fg-2 leading-relaxed">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Band 2: Transparent INR Pricing */}
      <section id="pricing" className="py-14 sm:py-18 bg-page border-b border-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-2">
              <p className="text-overline font-semibold uppercase tracking-wider text-accent">
                Transparent INR Pricing
              </p>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-fg">
                Priced transparently for single reading rooms and city chains
              </h2>
              <p className="text-sm sm:text-base text-fg-2 leading-relaxed">
                Start with a full 14-day guided trial. Add WhatsApp alerts, biometric
                sync, or assisted migration only when your team needs them.
              </p>
            </div>

            {/* Monthly / Annual Billing Toggle */}
            <div
              role="group"
              aria-label="Billing Cycle"
              className="inline-flex items-center p-1 rounded-control bg-surface border border-line self-start md:self-auto shrink-0 whitespace-nowrap"
            >
              <Button
                type="button"
                variant={billing === "monthly" ? "primary" : "ghost"}
                size="sm"
                onClick={() => setBilling("monthly")}
                className={`!min-h-10 !px-4 !py-1.5 !rounded-tag !text-secondary !font-semibold whitespace-nowrap shrink-0 ${
                  billing === "monthly"
                    ? "!bg-accent !text-on-accent !border-accent"
                    : "!border-transparent !text-fg-2 hover:!text-fg"
                }`}
              >
                Monthly
              </Button>
              <Button
                type="button"
                variant={billing === "annual" ? "primary" : "ghost"}
                size="sm"
                onClick={() => setBilling("annual")}
                className={`!min-h-10 !px-4 !py-1.5 !rounded-tag !text-secondary !font-semibold whitespace-nowrap shrink-0 !gap-2 ${
                  billing === "annual"
                    ? "!bg-accent !text-on-accent !border-accent"
                    : "!border-transparent !text-fg-2 hover:!text-fg"
                }`}
              >
                <span>Annual</span>
                <span
                  className={`px-1.5 py-0.5 rounded-tag text-overline font-semibold whitespace-nowrap ${
                    billing === "annual"
                      ? "bg-surface/20 text-on-accent"
                      : "bg-ok-bg text-ok"
                  }`}
                >
                  20% Off
                </span>
              </Button>
            </div>
          </div>

          {/* 4 Tier Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {PRICING_TIERS.map((tier) => {
              const displayPrice =
                billing === "annual" ? tier.annualPrice : tier.monthlyPrice;
              return (
                <div
                  key={tier.name}
                  className={`p-6 rounded-container bg-surface border flex flex-col justify-between gap-6 ${
                    tier.popular
                      ? "border-accent border-t-4 elevation-2"
                      : "border-line elevation-1"
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-semibold text-fg">{tier.name}</h3>
                      {tier.popular && (
                        <Badge variant="active">
                          <span className="inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            <span>Recommended</span>
                          </span>
                        </Badge>
                      )}
                    </div>

                    <p className="text-secondary text-fg-2 leading-relaxed min-h-10">
                      {tier.target}
                    </p>

                    <div className="pt-2 border-t border-line">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-3xl font-semibold text-fg num-tabular tracking-tight">
                          {displayPrice}
                        </span>
                        <span className="text-caption text-fg-3">{tier.unitLabel}</span>
                      </div>
                      <p className="text-caption font-semibold text-accent mt-1">
                        {tier.seatQuota}
                      </p>
                    </div>

                    <ul className="space-y-2.5 pt-2">
                      {tier.features.map((f) => (
                        <li
                          key={f}
                          className="flex items-start gap-2 text-secondary text-fg leading-snug"
                        >
                          <Check className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Button
                    type="button"
                    variant={tier.popular ? "primary" : "secondary"}
                    size="lg"
                    onClick={() => onSelectPlan(tier.planCode)}
                    className="w-full justify-center min-h-11"
                  >
                    {tier.ctaLabel}
                  </Button>
                </div>
              );
            })}
          </div>

          {/* Core Tier Comparison Summary */}
          <div className="rounded-card bg-surface border border-line overflow-hidden">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setShowCompareTable((v) => !v)}
              aria-expanded={showCompareTable}
              className="w-full !h-auto !px-5 sm:!px-6 !py-4 !rounded-none !border-0 !justify-between !text-left hover:!bg-sunken/50"
            >
              <div className="flex items-center gap-2.5">
                <Layers className="w-4 h-4 text-accent shrink-0" />
                <span className="text-row font-semibold text-fg">
                  Compare Key Plan Capabilities
                </span>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-fg-3 transition-transform shrink-0 ${
                  showCompareTable ? "rotate-180" : ""
                }`}
              />
            </Button>

            {showCompareTable && (
              <div className="border-t border-line overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-sunken/60 border-b border-line text-overline uppercase tracking-wider text-fg-3">
                      <th className="py-3 px-5 font-semibold">Capability</th>
                      <th className="py-3 px-4 font-semibold">Starter</th>
                      <th className="py-3 px-4 font-semibold text-accent">Growth</th>
                      <th className="py-3 px-4 font-semibold">Scale</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line text-secondary">
                    {CAPABILITY_ROWS.map((row) => (
                      <tr key={row.feature} className="hover:bg-page/60">
                        <td className="py-3 px-5 font-medium text-fg">{row.feature}</td>
                        <td className="py-3 px-4 text-fg-2">{row.starter}</td>
                        <td className="py-3 px-4 font-semibold text-fg">{row.growth}</td>
                        <td className="py-3 px-4 text-fg-2">{row.scale}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Optional Add-Ons Strip */}
          <div className="pt-2 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-section font-semibold text-fg">
                Optional Add-Ons and Assisted Onboarding
              </h3>
              <span className="text-caption text-fg-3">
                Activate modularly from Branch Settings at any time
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {ADDONS.map((addon) => {
                const Icon = addon.icon;
                return (
                  <div
                    key={addon.name}
                    className="p-4 rounded-container bg-surface border border-line space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Icon className="w-4 h-4 text-brand shrink-0" />
                      <span className="num-tabular text-caption font-semibold text-accent">
                        {addon.price}
                      </span>
                    </div>
                    <div className="text-row font-semibold text-fg">{addon.name}</div>
                    <p className="text-caption text-fg-2 leading-relaxed">
                      {addon.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Band 3: Categorized Owner FAQs */}
      <section id="faq" className="py-14 sm:py-18 bg-surface border-b border-line">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="space-y-2">
            <p className="text-overline font-semibold uppercase tracking-wider text-accent">
              Frequently Asked Questions
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-fg">
              Answers for reading room owners and desk managers
            </h2>
          </div>

          <div className="border-t border-b border-line divide-y divide-line">
            {FAQS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={item.q} className="bg-surface">
                  <Button
                    type="button"
                    variant="ghost"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="w-full !h-auto !py-4 sm:!py-5 !px-1 !rounded-none !border-0 !justify-between !text-left hover:!text-accent"
                  >
                    <span className="text-row font-semibold text-fg">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-fg-3 shrink-0 transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </Button>
                  {isOpen && (
                    <div className="pb-5 px-1 text-sm text-fg-2 leading-relaxed max-w-3xl">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Band 4: High-Clarity Conversion Banner */}
      <section className="py-14 sm:py-18 bg-navy text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight">
            Bring calm control to your desks, shifts, and daily cash drawer.
          </h2>
          <p className="text-sm sm:text-base text-white/75 max-w-2xl mx-auto leading-relaxed">
            Spin up a 14-day live workspace in seconds with optional sample students,
            or schedule a walkthrough tailored to your floor plan.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-1">
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => onSelectPlan("DEMO")}
              className="justify-center min-h-12"
            >
              Start 14-Day Free Trial
              <ArrowRight className="w-4 h-4" />
            </Button>
            <Link
              href="/request-demo"
              className={buttonClasses({
                variant: "secondary",
                size: "lg",
                className: "justify-center min-h-12",
              })}
            >
              Book Guided Demo
            </Link>
          </div>
        </div>
      </section>

      {/* Enterprise Multi-Column SaaS Footer */}
      <footer className="bg-surface border-t border-line py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-control bg-brand text-white flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4" />
                </span>
                <span className="text-base font-semibold text-fg">
                  StudySpace <span className="text-accent">OS</span>
                </span>
              </div>
              <p className="text-secondary text-fg-2 max-w-sm leading-relaxed">
                Commercial operating system for Indian reading rooms, abhyasikas, and
                multi-branch study hubs.
              </p>
              <p className="text-caption text-fg-3">
                Server-isolated tenancy, paise-exact accounting, and DPDP compliance
                built in.
              </p>
            </div>

            <div className="lg:col-span-2 space-y-3">
              <h3 className="text-overline font-semibold uppercase tracking-wider text-fg-3">
                Platform
              </h3>
              <ul className="space-y-2 text-secondary text-fg-2">
                <li>
                  <a href="#platform" className="hover:text-fg transition-colors">
                    Seat Matrix &amp; Waitlist
                  </a>
                </li>
                <li>
                  <a href="#platform" className="hover:text-fg transition-colors">
                    Dues &amp; Cash Closing
                  </a>
                </li>
                <li>
                  <a href="#platform" className="hover:text-fg transition-colors">
                    Public Showcase
                  </a>
                </li>
                <li>
                  <a href="#calculator" className="hover:text-fg transition-colors">
                    ROI Estimator
                  </a>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-3 space-y-3">
              <h3 className="text-overline font-semibold uppercase tracking-wider text-fg-3">
                Portals &amp; Evaluation
              </h3>
              <ul className="space-y-2 text-secondary text-fg-2">
                <li>
                  <Link href="/start-trial" className="hover:text-fg transition-colors">
                    Start 14-Day Free Trial
                  </Link>
                </li>
                <li>
                  <Link href="/request-demo" className="hover:text-fg transition-colors">
                    Book Guided Demo
                  </Link>
                </li>
                <li>
                  <Link href="/login" className="hover:text-fg transition-colors">
                    Operator Sign In
                  </Link>
                </li>
                <li>
                  <Link href="/student/login" className="hover:text-fg transition-colors">
                    Student App Portal
                  </Link>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2 space-y-3">
              <h3 className="text-overline font-semibold uppercase tracking-wider text-fg-3">
                Trust &amp; Plans
              </h3>
              <ul className="space-y-2 text-secondary text-fg-2">
                <li>
                  <a href="#pricing" className="hover:text-fg transition-colors">
                    INR Pricing
                  </a>
                </li>
                <li>
                  <a href="#security" className="hover:text-fg transition-colors">
                    Governance &amp; PIN
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-fg transition-colors">
                    Owner FAQs
                  </a>
                </li>
                <li>
                  <Link href="/privacy" className="hover:text-fg transition-colors">
                    DPDP Privacy Policy
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-line flex flex-col sm:flex-row items-center justify-between gap-3 text-caption text-fg-3">
            <span>
              StudySpace OS — Commercial SaaS Platform for Reading Rooms and Study Hubs
            </span>
            <div className="flex items-center gap-4">
              <span>All monetary ledgers computed in integer INR paise.</span>
              {themeCtx && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => themeCtx.setTheme(isDark ? "light" : "dark")}
                  aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
                  className="!min-h-9 !px-3 !py-1 !rounded-control !bg-page !border-line !text-fg-2 hover:!text-fg hover:!border-line-strong !font-medium whitespace-nowrap"
                >
                  {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  <span>{isDark ? "Light Mode" : "Dark Mode"}</span>
                </Button>
              )}
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
