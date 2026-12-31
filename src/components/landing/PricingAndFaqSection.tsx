"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Database,
  MessageSquare,
  Moon,
  QrCode,
  ShieldCheck,
  Sun,
} from "lucide-react";
import type { PlanInterestCode } from "./LeadCaptureModal";
import { BrandMark } from "@/components/ui/BrandMark";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { useOptionalTheme } from "@/context/ThemeContext";
import { ExtraSeatSliderControl } from "@/components/subscription/ExtraSeatSliderControl";
import {
  SAAS_PLANS,
  calculateExtraSeatsMonthlyPaise,
  getPlanMonthlyEquivalentPaise,
  mapPlanInterestToTier,
  type BillingCycle as ApiBillingCycle,
} from "@/lib/domain/subscription-plans";
import { formatWholeRupees } from "@/lib/money";

export interface PricingSelectionOptions {
  extraSeats?: number;
  billingCycle?: ApiBillingCycle;
}

interface PricingAndFaqSectionProps {
  onSelectPlan: (
    plan: PlanInterestCode,
    options?: PricingSelectionOptions
  ) => void;
}

type BillingCycle = "monthly" | "quarterly" | "annual";

interface PricingTier {
  planCode: PlanInterestCode;
  name: string;
  target: string;
  unitLabel: string;
  popular?: boolean;
  ctaLabel: string;
  features: string[];
}

const PRICING_TIERS: PricingTier[] = [
  {
    planCode: "STARTER_499",
    name: "Starter",
    target: "Single reading room replacing paper registers cleanly",
    unitLabel: "/month",
    ctaLabel: "Choose Starter",
    features: [
      "Floor map that stops shift double-bookings",
      "Walk-in enrollments and automatic renewal dues",
      "UPI, Card, and Cash receipt tracking",
      "Digital Student ID cards on every enrollment",
      "Hide student phone numbers from front-desk staff",
    ],
  },
  {
    planCode: "GROWTH_999",
    name: "Growth",
    target: "Adding shifts, waitlist alerts, and QR gate",
    unitLabel: "/month",
    popular: true,
    ctaLabel: "Choose Growth",
    features: [
      "Everything in Starter, plus Locker deposits",
      "Daily cash note count with Owner PIN lock",
      "Live QR gate check-in (stops screenshot sharing)",
      "Automatic waitlist matching when seats open",
      "Your own public library page for online enquiries",
    ],
  },
  {
    planCode: "SCALE_1999",
    name: "Scale",
    target: "Multi-branch study halls and growing city chains",
    unitLabel: "/month",
    ctaLabel: "Choose Scale",
    features: [
      "Everything in Growth across 5 branches",
      "Switch across all branches from one owner login",
      "CA-ready GST bills and security deposit records",
      "Student mobile app with 1-device-per-student lock",
      "Complete owner activity log and audit reports",
    ],
  },
];

const ADDONS = [
  {
    name: "WhatsApp Automation Pack",
    price: "₹299/mo",
    desc: "Automatic dues reminders, expiry alerts, and fee receipts sent on WhatsApp.",
    icon: MessageSquare,
  },
  {
    name: "Biometric / eSSL Sync",
    price: "₹499/mo",
    desc: "Connect door locks or biometric scanners so expired passes cannot enter.",
    icon: ShieldCheck,
  },
  {
    name: "Public Student Portal",
    price: "₹399/mo",
    desc: "Let students view passes, download receipts, request pauses, and read notices.",
    icon: QrCode,
  },
  {
    name: "Assisted Register Migration",
    price: "₹1,999 one-time",
    desc: "Send us spreadsheets or register photos; we set up your seats, shifts, and dues.",
    icon: Database,
  },
];

const FAQS = [
  {
    q: "Can one seat be assigned to different students across Morning, Afternoon, and Night shifts?",
    a: "Yes. Every desk tracks shift timings separately. You can assign Seat S-01 to three different shift students while automatically stopping overlapping Full-Day bookings.",
  },
  {
    q: "How do I bring my existing students from notebooks or Excel without disrupting check-ins?",
    a: "Use the built-in Excel/CSV importer to bring in your students, seats, plans, and expiry dates in minutes—or pick Assisted Register Migration and our team will set it up for you.",
  },
  {
    q: "Do I need expensive biometric hardware on Day 1?",
    a: "No. Receptionists can mark check-ins from desktop or mobile, and students can scan the rotating QR stand at your desk to block screenshot proxy check-ins. Biometric sync is optional.",
  },
  {
    q: "How does StudySpace stop receptionists from mishandling cash or editing old entries?",
    a: "During Daily Closing, staff enter the cash notes they counted before seeing today's expected drawer total. Refunds and edits require your private Owner PIN, and every change stays saved in your owner log.",
  },
  {
    q: "Do student fees settle to our library's own UPI / Cash drawer directly?",
    a: "Yes. Collect fees directly via Cash, your library's own UPI QR, Card, or Bank Transfer and issue numbered receipts with Digital ID cards right away.",
  },
  {
    q: "Can front-desk staff view student phone numbers and uploaded ID proofs?",
    a: "By default, staff only see the last 4 digits of student phone numbers (******4321). Viewing a full mobile number or ID proof requires permission and is recorded in your owner log.",
  },
  {
    q: "What happens if our reception Wi-Fi drops for a few minutes?",
    a: "Saved student lists remain viewable even if your Wi-Fi drops, and the app lets you know when you are offline so no entry is silently lost.",
  },
  {
    q: "Can parents check attendance or pay renewal dues for younger students?",
    a: "Yes. Enrollments for students under 18 include parent consent, and you can share a link letting parents check attendance or pay fees directly.",
  },
];

function FaqAccordionPanel({
  isOpen,
  answer,
}: {
  isOpen: boolean;
  answer: string;
}) {
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [height, setHeight] = useState<number>(0);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    setHeight(isOpen ? el.scrollHeight : 0);
  }, [isOpen, answer]);

  return (
    <div
      data-open={isOpen}
      aria-hidden={!isOpen}
      className={`ss-faq-panel overflow-hidden ${
        isOpen ? "opacity-100 visible" : "opacity-0 invisible pointer-events-none"
      }`}
      style={{ height: isOpen ? (height || "auto") : 0 }}
    >
      <div
        ref={contentRef}
        className="px-5 sm:px-6 pb-5 pt-0.5 text-secondary text-fg-2 leading-relaxed"
      >
        {answer}
      </div>
    </div>
  );
}

export function PricingAndFaqSection({ onSelectPlan }: PricingAndFaqSectionProps) {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("annual");
  const [extraSeatsByPlan, setExtraSeatsByPlan] = useState<Record<string, number>>({});
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const monthlyBtnRef = useRef<HTMLButtonElement | null>(null);
  const quarterlyBtnRef = useRef<HTMLButtonElement | null>(null);
  const annualBtnRef = useRef<HTMLButtonElement | null>(null);
  const [clipInset, setClipInset] = useState<string>("inset(0 0 0 66% round 7px)");
  const theme = useOptionalTheme();
  const isDark = theme?.resolvedTheme === "dark";

  useEffect(() => {
    const updateClip = () => {
      const overlay = overlayRef.current;
      const activeBtn =
        billingCycle === "monthly"
          ? monthlyBtnRef.current
          : billingCycle === "quarterly"
          ? quarterlyBtnRef.current
          : annualBtnRef.current;
      if (!overlay || !activeBtn || overlay.offsetWidth === 0) return;
      const left = Math.max(0, activeBtn.offsetLeft - overlay.offsetLeft);
      const right = Math.max(
        0,
        overlay.offsetWidth - (left + activeBtn.offsetWidth)
      );
      setClipInset(`inset(0 ${right}px 0 ${left}px round 7px)`);
    };
    updateClip();
    window.addEventListener("resize", updateClip);
    return () => window.removeEventListener("resize", updateClip);
  }, [billingCycle]);

  return (
    <>
      {/* Transparent Pricing */}
      <section id="pricing" className="scroll-mt-16 bg-page py-16 sm:py-20 border-b border-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-2.5">
              <h2 className="font-display text-wizard sm:text-welcome font-bold tracking-tight text-fg leading-tight">
                Pick the plan built for your reading room. Switch anytime.
              </h2>
              <p className="text-base text-fg-2">
                No per-student charges, zero setup fee on self-serve plans, and
                clear monthly, quarterly, or annual pricing in INR.
              </p>
            </div>

            {/* Clip-path Billing Switch (RECIPES.md synced active overlay) */}
            <div
              role="group"
              aria-label="Billing cycle"
              className="relative inline-flex items-center p-1 rounded-control bg-sunken border border-line self-start md:self-auto max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <Button
                ref={monthlyBtnRef}
                type="button"
                variant="ghost"
                size="sm"
                aria-pressed={billingCycle === "monthly"}
                onClick={() => setBillingCycle("monthly")}
                className="!gap-0 !rounded-tag !min-h-9 !px-3 sm:!px-3.5 text-caption font-semibold !text-fg-3 hover:!text-fg !border !border-transparent hover:!bg-transparent shrink-0"
              >
                Monthly
              </Button>
              <Button
                ref={quarterlyBtnRef}
                type="button"
                variant="ghost"
                size="sm"
                aria-pressed={billingCycle === "quarterly"}
                onClick={() => setBillingCycle("quarterly")}
                className="!gap-0 !rounded-tag !min-h-9 !px-3 sm:!px-3.5 text-caption font-semibold !text-fg-3 hover:!text-fg !border !border-transparent hover:!bg-transparent shrink-0"
              >
                <span>Quarterly</span>
                <span className="ml-1.5 text-overline font-semibold text-ok">
                  -10%
                </span>
              </Button>
              <Button
                ref={annualBtnRef}
                type="button"
                variant="ghost"
                size="sm"
                aria-pressed={billingCycle === "annual"}
                onClick={() => setBillingCycle("annual")}
                className="!gap-0 !rounded-tag !min-h-9 !px-3 sm:!px-3.5 text-caption font-semibold !text-fg-3 hover:!text-fg !border !border-transparent hover:!bg-transparent shrink-0"
              >
                <span>Annual</span>
                <span className="ml-1.5 text-overline font-semibold text-ok">
                  -20%
                </span>
              </Button>

              <div
                ref={overlayRef}
                aria-hidden="true"
                className="ss-clip-tabs pointer-events-none absolute inset-1 flex items-center"
                style={{ clipPath: clipInset }}
              >
                <span className="inline-flex items-center justify-center min-h-9 px-3 sm:px-3.5 rounded-tag bg-surface text-fg border border-line-strong text-caption font-semibold shrink-0">
                  Monthly
                </span>
                <span className="inline-flex items-center justify-center min-h-9 px-3 sm:px-3.5 rounded-tag bg-surface text-fg border border-line-strong text-caption font-semibold shrink-0">
                  <span>Quarterly</span>
                  <span className="ml-1.5 text-overline font-semibold text-ok">
                    -10%
                  </span>
                </span>
                <span className="inline-flex items-center justify-center min-h-9 px-3 sm:px-3.5 rounded-tag bg-surface text-fg border border-line-strong text-caption font-semibold shrink-0">
                  <span>Annual</span>
                  <span className="ml-1.5 text-overline font-semibold text-ok">
                    -20%
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* 3-Column Tier Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            {PRICING_TIERS.map((tier) => {
              const planDef =
                SAAS_PLANS.find(
                  (p) => p.tier === mapPlanInterestToTier(tier.planCode)
                ) ?? SAAS_PLANS[1];
              const apiCycle: ApiBillingCycle =
                billingCycle === "annual"
                  ? "ANNUAL"
                  : billingCycle === "quarterly"
                  ? "QUARTERLY"
                  : "MONTHLY";
              const baseMonthlyPaise = getPlanMonthlyEquivalentPaise(
                planDef,
                apiCycle
              );
              const extraSeats = extraSeatsByPlan[tier.planCode] ?? 0;
              const extraMonthlyPaise =
                calculateExtraSeatsMonthlyPaise(extraSeats);
              const displayedPrice = formatWholeRupees(
                baseMonthlyPaise + extraMonthlyPaise
              );
              const totalSeats = planDef.maxSeats + extraSeats;
              const branchLabel =
                planDef.maxBranches === 1
                  ? "1 Branch"
                  : `Up to ${planDef.maxBranches} Branches`;
              const seatQuotaLabel =
                extraSeats > 0
                  ? `${branchLabel}, ${totalSeats.toLocaleString("en-IN")} seats (${planDef.maxSeats} + ${extraSeats})`
                  : `${branchLabel}, up to ${planDef.maxSeats} seats`;

              return (
                <article
                  key={tier.planCode}
                  className={`rounded-card p-6 sm:p-7 flex flex-col justify-between gap-6 border ${
                    tier.popular
                      ? "bg-surface border-accent shadow-lift"
                      : "bg-surface border-line"
                  }`}
                >
                  <div className="space-y-5">
                    <div>
                      <div className="min-h-7 flex items-center justify-between gap-2">
                        <h3 className="font-display text-section sm:text-price font-bold text-fg">
                          {tier.name}
                        </h3>
                        {tier.popular && <Badge variant="active">Most Popular</Badge>}
                      </div>
                      <p className="text-caption text-fg-3 mt-1">{tier.target}</p>
                    </div>

                    <div className="pb-5 border-b border-line space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-baseline gap-1.5 tabular-nums">
                          <span className="font-display text-counter sm:text-figure-xl font-bold text-fg">
                            {displayedPrice}
                          </span>
                          <span className="text-caption text-fg-3">
                            {tier.unitLabel} incl. taxes
                          </span>
                        </div>
                        <p className="text-caption font-medium text-accent tabular-nums">
                          {seatQuotaLabel}
                        </p>
                      </div>

                      <ExtraSeatSliderControl
                        compact
                        baseSeats={planDef.maxSeats}
                        planName={tier.name}
                        extraSeats={extraSeats}
                        onChangeExtraSeats={(next) =>
                          setExtraSeatsByPlan((prev) => ({
                            ...prev,
                            [tier.planCode]: next,
                          }))
                        }
                      />
                    </div>

                    <ul className="space-y-3 text-secondary text-fg-2">
                      {tier.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-ok shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Button
                    type="button"
                    variant={tier.popular ? "primary" : "secondary"}
                    size="lg"
                    onClick={() =>
                      onSelectPlan(tier.planCode, {
                        extraSeats,
                        billingCycle: apiCycle,
                      })
                    }
                    className="ss-cta w-full justify-center min-h-11"
                  >
                    <span>{tier.ctaLabel}</span>
                    <ArrowRight className="ss-cta-arrow w-4 h-4" />
                  </Button>
                </article>
              );
            })}
          </div>

          <p className="text-center text-caption text-fg-3">
            All prices include 18% GST (SAC <span className="font-mono text-fg-2">998315</span>). Add your library GSTIN after signup for B2B Input Tax Credit invoices.
          </p>

          {/* Horizontal Enterprise / Franchise Strip */}
          <div className="bg-sunken/50 border border-line rounded-card p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-1 max-w-2xl">
              <div className="flex items-center gap-2">
                <span className="text-overline font-semibold uppercase tracking-wider text-accent">
                  Franchise &amp; 6+ Branches
                </span>
                <Badge variant="neutral">Custom Rollout</Badge>
              </div>
              <h3 className="text-section font-semibold text-fg">
                Operating a regional network or multi-city franchise brand?
              </h3>
              <p className="text-secondary text-fg-2">
                Get unlimited branches, your own custom branding, help moving your
                spreadsheets, and priority support.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => onSelectPlan("ENTERPRISE_CUSTOM")}
              className="shrink-0 min-h-11"
            >
              <span>Request Franchise Quote</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>

          {/* Compact Optional Add-Ons */}
          <div className="space-y-4 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
              <h3 className="text-row font-semibold text-fg">
                Need extra seats or optional add-ons?
              </h3>
              <p className="text-caption text-fg-3">
                Add extra seats anytime starting at 10 seats for ₹10/seat per month
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {ADDONS.map((addon) => {
                const Icon = addon.icon;
                return (
                  <div
                    key={addon.name}
                    className="bg-surface border border-line rounded-card p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Icon className="w-4 h-4 text-accent shrink-0" />
                      <span className="text-caption font-semibold text-fg tabular-nums">
                        {addon.price}
                      </span>
                    </div>
                    <p className="text-secondary font-semibold text-fg">
                      {addon.name}
                    </p>
                    <p className="text-caption text-fg-3 leading-relaxed">
                      {addon.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Clean Interactive Accordion FAQ */}
      <section id="faq" className="scroll-mt-16 bg-sunken/35 py-16 sm:py-20 border-b border-line">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="space-y-2 text-left sm:text-center">
            <h2 className="font-display text-wizard sm:text-welcome font-bold tracking-tight text-fg">
              Everything owners ask before making the switch
            </h2>
          </div>

          <div className="bg-surface border border-line rounded-card divide-y divide-line overflow-hidden">
            {FAQS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={item.q}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="md"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full !h-auto !min-h-14 !px-5 sm:!px-6 !py-4 !rounded-none !border-0 !justify-between !text-left hover:!bg-sunken/50"
                  >
                    <span className="text-row font-semibold text-fg pr-4 leading-snug">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`ss-faq-chevron w-4 h-4 text-fg-3 shrink-0 ${
                        isOpen ? "rotate-180 text-accent" : ""
                      }`}
                    />
                  </Button>
                  <FaqAccordionPanel isOpen={isOpen} answer={item.a} />
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final CTA Strip */}
      <section className="bg-page py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-night text-white rounded-card p-7 sm:p-10 lg:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <h2 className="font-display text-wizard sm:text-welcome font-bold text-white leading-tight">
                Retire the paper register before next month&apos;s renewals begin.
              </h2>
              <p className="text-base text-white/75">
                Start your workspace in 15 minutes or book a live walkthrough with your floor plan.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={() => onSelectPlan("GROWTH_999")}
                className="ss-cta justify-center min-h-12 px-6"
              >
                <span>Get Started</span>
                <ArrowRight className="ss-cta-arrow w-4 h-4" />
              </Button>
              <Link
                href="/request-demo"
                className={buttonClasses({
                  variant: "secondary",
                  size: "lg",
                  className:
                    "justify-center min-h-12 px-6 !bg-night-2 !text-white !border-white/20 hover:!bg-white/10",
                })}
              >
                Book Live Demo
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Clean Footer */}
      <footer className="bg-surface border-t border-line py-10 sm:py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            <div className="md:col-span-5 space-y-3">
              <Link href="/" className="inline-flex items-center gap-2.5">
                <BrandMark size="sm" />
                <span className="font-display text-base font-bold text-fg">
                  StudySpace
                </span>
              </Link>
              <p className="text-caption text-fg-2 max-w-sm leading-relaxed">
                Built for Indian reading rooms and study libraries to manage
                seats, shifts, daily cash, Digital ID cards, and online
                enrollments.
              </p>
            </div>

            <div className="md:col-span-3 space-y-2.5">
              <p className="text-overline font-semibold uppercase tracking-wider text-fg-3">
                Explore
              </p>
              <ul className="space-y-2 text-caption text-fg-2">
                <li>
                  <a href="#why-switch" className="hover:text-fg transition-colors">
                    Why Switch
                  </a>
                </li>
                <li>
                  <a href="#platform" className="hover:text-fg transition-colors">
                    Features
                  </a>
                </li>
                <li>
                  <a href="#setup" className="hover:text-fg transition-colors">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="#pricing" className="hover:text-fg transition-colors">
                    Plans &amp; Pricing
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-fg transition-colors">
                    FAQ
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4 space-y-2.5">
              <p className="text-overline font-semibold uppercase tracking-wider text-fg-3">
                Portals &amp; Policies
              </p>
              <ul className="space-y-2 text-caption text-fg-2">
                <li>
                  <Link href="/login" className="hover:text-fg transition-colors">
                    Staff Sign In
                  </Link>
                </li>
                <li>
                  <Link href="/student/login" className="hover:text-fg transition-colors">
                    Student Login
                  </Link>
                </li>
                <li>
                  <Link href="/request-demo" className="hover:text-fg transition-colors">
                    Book Guided Demo
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="hover:text-fg transition-colors">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="hover:text-fg transition-colors">
                    Terms of Service
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-caption text-fg-3">
            <p>© {new Date().getFullYear()} StudySpace. Built for Indian study halls &amp; libraries.</p>

            {theme && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => theme.setTheme(isDark ? "light" : "dark")}
                aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
              >
                {isDark ? (
                  <Sun className="w-3.5 h-3.5 text-lamp" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-fg-2" />
                )}
                <span>{isDark ? "Light theme" : "Dark theme"}</span>
              </Button>
            )}
          </div>
        </div>
      </footer>
    </>
  );
}
