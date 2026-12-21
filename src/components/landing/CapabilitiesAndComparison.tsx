"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Clock,
  Globe,
  IndianRupee,
  LayoutGrid,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";

interface ComparisonScenario {
  id: string;
  label: string;
  painSummary: string;
  impactBadge: string;
  icon: React.ComponentType<{ className?: string }>;
  oldWayTitle: string;
  oldWayDetail: string;
  newWayTitle: string;
  newWayDetail: string;
  technicalProof: string;
}

const COMPARISON_SCENARIOS: ComparisonScenario[] = [
  {
    id: "shift-collisions",
    label: "Multi-Shift Seat Collisions",
    painSummary: "Morning, afternoon, night, and full-day passes overlapping on one desk",
    impactBadge: "0% double-bookings",
    icon: LayoutGrid,
    oldWayTitle: "Paper Registers and Excel Sheets",
    oldWayDetail:
      "Staff visually scan 3 columns before admitting a student. When Full-Day and Afternoon overlap by 60 minutes, two students show up for the same desk.",
    newWayTitle: "StudySpace OS Shift Collision Matrix",
    newWayDetail:
      "Morning, Afternoon, Night, and Full-Day slot combinations are validated automatically per desk zone. Overlapping shifts are blocked before payment is taken.",
    technicalProof: "PostgreSQL exclusion constraints + 10-minute online admission holds",
  },
  {
    id: "cash-leakage",
    label: "End-of-Shift Cash Drawer Drift",
    painSummary: "Unaccounted notes, mixed UPI transfers, and silent ledger edits",
    impactBadge: "Paise-exact closings",
    icon: IndianRupee,
    oldWayTitle: "Shared Drawer and Backdated Edits",
    oldWayDetail:
      "Morning shift staff hand over an open cash box without counting notes first, or quietly alter a register line after collecting an unrecorded fee.",
    newWayTitle: "Blind Shift Reconciliation + Owner PIN",
    newWayDetail:
      "Desk staff count physical currency without seeing expected totals first. UPI, Card, and Cash are tracked separately and locked by Owner PIN authorization.",
    technicalProof: "Integer paise ledger + hash-chained immutable audit trail",
  },
  {
    id: "expiry-leaks",
    label: "Silent Pass Expiry Leakage",
    painSummary: "Students continuing 4 to 10 days past renewal without desk follow-up",
    impactBadge: "Recover 4% monthly fees",
    icon: Clock,
    oldWayTitle: "Manual Date Hunting on Month-End",
    oldWayDetail:
      "Nobody checks 120 student expiry dates every morning, so expired seats quietly stay occupied while paying waitlist applicants walk to the hall next door.",
    newWayTitle: "Daily Renewals Queue and Waitlist Match",
    newWayDetail:
      "Every morning starts with an actionable Dues & Expiring list, pro-rata pause calculation, and 1-tap waitlist offer notifications the moment a desk frees.",
    technicalProof: "Automated dues telemetry + shift-matched waitlist queue",
  },
  {
    id: "google-maps",
    label: "Invisible Empty Afternoon Seats",
    painSummary: "Prospective students calling reception only to leave for nearby halls",
    impactBadge: "24x7 self-enquiries",
    icon: Globe,
    oldWayTitle: "Static Google Maps Pin With No Rates",
    oldWayDetail:
      "Aspirants standing outside your gate call during peak study hours just to ask shift timings, AC fees, or whether afternoon seats are open.",
    newWayTitle: "Live Public Branch Storefront (/b/[slug])",
    newWayDetail:
      "Publish a white-label showcase showing live vacant seats per shift, transparent monthly passes, and self-serve enquiries or 10-minute seat holds.",
    technicalProof: "Server-computed availability with zero student PII exposed",
  },
  {
    id: "safety-trust",
    label: "Women's Safety and Parent Assurance",
    painSummary: "Outstation parents needing verifiable security before evening admissions",
    impactBadge: "Higher evening fill rate",
    icon: ShieldCheck,
    oldWayTitle: "Verbal Reassurances at the Gate",
    oldWayDetail:
      "Parents hesitate over evening or night shifts because lighting, CCTV coverage, women-only seating, and minor consent aren't documented clearly.",
    newWayTitle: "Verified Trust Signals and DPDP Minor Gate",
    newWayDetail:
      "Display women-only acoustic zones, CCTV/lighting checks, fire safety badges, late-shift check-out alerts, and mandatory guardian verification for under-18 students.",
    technicalProof: "Versioned DPDP consent records + masked ID storage",
  },
];

const SEAT_PRESETS = [60, 100, 150, 250];
const FEE_PRESETS = [1000, 1500, 2000, 2800];

function formatInrWhole(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function CapabilitiesAndComparison() {
  const [activeScenarioId, setActiveScenarioId] = useState<string>(
    COMPARISON_SCENARIOS[0].id
  );
  const [deskCount, setDeskCount] = useState<number>(100);
  const [avgMonthlyFee, setAvgMonthlyFee] = useState<number>(1500);

  const activeScenario =
    COMPARISON_SCENARIOS.find((s) => s.id === activeScenarioId) ??
    COMPARISON_SCENARIOS[0];

  const roiEstimate = useMemo(() => {
    const baselineCollections = deskCount * avgMonthlyFee * 0.82;
    const leakageRecovered = deskCount * avgMonthlyFee * 0.04;
    const secondaryShiftLift = deskCount * avgMonthlyFee * 0.1;
    const totalMonthlyUpside = leakageRecovered + secondaryShiftLift;
    const growthPlanFee = 999;
    const roiMultiple = Math.max(1, Math.round(totalMonthlyUpside / growthPlanFee));

    return {
      baselineCollections,
      leakageRecovered,
      secondaryShiftLift,
      totalMonthlyUpside,
      growthPlanFee,
      roiMultiple,
    };
  }, [deskCount, avgMonthlyFee]);

  return (
    <>
      {/* Band 1: Operational Comparison Matrix */}
      <section className="py-14 sm:py-18 bg-page border-b border-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="max-w-2xl space-y-2">
            <p className="text-overline font-semibold uppercase tracking-wider text-accent">
              Why Libraries Upgrade
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-fg">
              Engineered for real reading-room bottlenecks, not generic CRM boxes
            </h2>
            <p className="text-sm sm:text-base text-fg-2 leading-relaxed">
              Select an operational challenge to compare spreadsheet and paper habits
              against StudySpace OS architecture.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Problem Selector List */}
            <div
              role="tablist"
              aria-label="Operational comparison scenarios"
              className="lg:col-span-5 space-y-2"
            >
              {COMPARISON_SCENARIOS.map((item) => {
                const Icon = item.icon;
                const selected = item.id === activeScenario.id;
                return (
                  <Button
                    key={item.id}
                    type="button"
                    variant="ghost"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveScenarioId(item.id)}
                    className={`w-full !h-auto !text-left !p-4 !rounded-card !border !justify-start !items-start !gap-3 !font-normal transition-all ${
                      selected
                        ? "!bg-surface !border-accent elevation-1"
                        : "!bg-surface/60 !border-line hover:!bg-surface hover:!border-line-strong"
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-control flex items-center justify-center shrink-0 mt-0.5 ${
                        selected
                          ? "bg-accent text-on-accent"
                          : "bg-sunken text-fg-2"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-row font-semibold text-fg">
                          {item.label}
                        </span>
                        <Badge variant={selected ? "active" : "neutral"}>
                          {item.impactBadge}
                        </Badge>
                      </div>
                      <p className="text-caption text-fg-2 leading-relaxed whitespace-normal">
                        {item.painSummary}
                      </p>
                    </div>
                  </Button>
                );
              })}
            </div>

            {/* Right Active Comparison Detail */}
            <div className="lg:col-span-7 rounded-card bg-surface border border-line p-6 sm:p-8 space-y-6 elevation-1">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-line">
                <h3 className="text-lg sm:text-xl font-semibold text-fg">
                  {activeScenario.label}
                </h3>
                <Badge variant="active">{activeScenario.impactBadge}</Badge>
              </div>

              <div className="space-y-4">
                {/* Legacy Method */}
                <div className="p-4 sm:p-5 rounded-control bg-sunken/80 space-y-1.5">
                  <div className="flex items-center gap-2 text-caption font-semibold uppercase tracking-wider text-fg-3">
                    <AlertTriangle className="w-4 h-4 text-warn shrink-0" />
                    <span>{activeScenario.oldWayTitle}</span>
                  </div>
                  <p className="text-sm text-fg-2 leading-relaxed">
                    {activeScenario.oldWayDetail}
                  </p>
                </div>

                {/* StudySpace Architecture */}
                <div className="p-4 sm:p-5 rounded-control bg-accent-soft space-y-1.5">
                  <div className="flex items-center gap-2 text-caption font-semibold uppercase tracking-wider text-accent">
                    <CheckCircle2 className="w-4 h-4 text-accent shrink-0" />
                    <span>{activeScenario.newWayTitle}</span>
                  </div>
                  <p className="text-sm text-fg leading-relaxed font-medium">
                    {activeScenario.newWayDetail}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-3 text-caption text-fg-2">
                <span>
                  <strong className="text-fg font-semibold">Guarantee:</strong>{" "}
                  {activeScenario.technicalProof}
                </span>
                <Link
                  href="/start-trial?plan=GROWTH_999&mode=demo"
                  className="font-semibold text-accent hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <span>Try Live Sandbox</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Band 2: Interactive Revenue & Utilization Recovery Estimator */}
      <section id="calculator" className="py-14 sm:py-18 bg-surface border-b border-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="max-w-2xl space-y-2">
            <p className="inline-flex items-center gap-1.5 text-overline font-semibold uppercase tracking-wider text-accent">
              <Calculator className="w-3.5 h-3.5" />
              ROI Estimator
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-fg">
              See what recovered renewals and shift-sharing add each month
            </h2>
            <p className="text-sm sm:text-base text-fg-2 leading-relaxed">
              Model your hall size and monthly fee to see how preventing missed
              renewals and filling empty secondary shifts stacks up against a ₹999/mo plan.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left Interactive Sliders & Presets */}
            <div className="lg:col-span-7 p-6 sm:p-8 rounded-container bg-page border border-line space-y-7">
              {/* Control 1: Total Desks */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="roi-desk-slider"
                    className="text-row font-semibold text-fg"
                  >
                    Physical Desks in Your Library
                  </label>
                  <span className="text-xl font-semibold text-accent num-tabular">
                    {deskCount} seats
                  </span>
                </div>

                <input
                  id="roi-desk-slider"
                  type="range"
                  min={30}
                  max={400}
                  step={10}
                  value={deskCount}
                  onChange={(e) => setDeskCount(Number(e.target.value))}
                  className="w-full accent-accent cursor-pointer h-2 rounded-control bg-sunken"
                />

                <div className="flex flex-wrap items-center gap-2">
                  {SEAT_PRESETS.map((preset) => {
                    const selected = deskCount === preset;
                    return (
                      <Button
                        key={preset}
                        type="button"
                        variant={selected ? "primary" : "secondary"}
                        size="sm"
                        onClick={() => setDeskCount(preset)}
                        className={`!min-h-9 !px-3 !rounded-tag !text-caption !font-semibold num-tabular ${
                          selected
                            ? "!bg-accent !text-on-accent !border-accent"
                            : "!bg-surface !border-line !text-fg-2 hover:!text-fg"
                        }`}
                      >
                        {preset} seats
                      </Button>
                    );
                  })}
                </div>
              </div>

              {/* Control 2: Average Monthly Pass Fee */}
              <div className="space-y-3 pt-4 border-t border-line">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="roi-fee-slider"
                    className="text-row font-semibold text-fg"
                  >
                    Average Monthly Shift Pass Fee
                  </label>
                  <span className="text-xl font-semibold text-accent num-tabular">
                    {formatInrWhole(avgMonthlyFee)}
                  </span>
                </div>

                <input
                  id="roi-fee-slider"
                  type="range"
                  min={600}
                  max={4000}
                  step={100}
                  value={avgMonthlyFee}
                  onChange={(e) => setAvgMonthlyFee(Number(e.target.value))}
                  className="w-full accent-accent cursor-pointer h-2 rounded-control bg-sunken"
                />

                <div className="flex flex-wrap items-center gap-2">
                  {FEE_PRESETS.map((fee) => {
                    const selected = avgMonthlyFee === fee;
                    return (
                      <Button
                        key={fee}
                        type="button"
                        variant={selected ? "primary" : "secondary"}
                        size="sm"
                        onClick={() => setAvgMonthlyFee(fee)}
                        className={`!min-h-9 !px-3 !rounded-tag !text-caption !font-semibold num-tabular ${
                          selected
                            ? "!bg-accent !text-on-accent !border-accent"
                            : "!bg-surface !border-line !text-fg-2 hover:!text-fg"
                        }`}
                      >
                        {formatInrWhole(fee)}
                      </Button>
                    );
                  })}
                </div>
              </div>

              <p className="text-caption text-fg-3 leading-relaxed pt-2 border-t border-line">
                Conservative model: assumes 82% baseline occupancy, recovering 4% of fees
                lost to late-renewal slippages, and filling 10% more empty afternoon or
                night shift capacity via collision-free scheduling and waitlist offers.
              </p>
            </div>

            {/* Right Computed Monthly Upside */}
            <div className="lg:col-span-5 p-6 sm:p-8 rounded-container bg-page border border-line flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-overline uppercase tracking-wider font-semibold text-fg-3">
                    Projected Monthly Impact
                  </span>
                  <Badge variant="active">{roiEstimate.roiMultiple}x Growth Plan ROI</Badge>
                </div>

                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between text-secondary py-2 border-b border-line">
                    <span className="text-fg-2">Estimated Baseline Collections</span>
                    <span className="font-semibold text-fg num-tabular">
                      {formatInrWhole(roiEstimate.baselineCollections)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-secondary py-2 border-b border-line">
                    <span className="text-fg-2">Renewal Leakage Prevented (+4%)</span>
                    <span className="font-semibold text-ok num-tabular">
                      +{formatInrWhole(roiEstimate.leakageRecovered)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-secondary py-2 border-b border-line">
                    <span className="text-fg-2">Secondary Shift Utilization (+10%)</span>
                    <span className="font-semibold text-ok num-tabular">
                      +{formatInrWhole(roiEstimate.secondaryShiftLift)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-control bg-surface border border-line space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-secondary font-medium text-fg-2">
                    Monthly Revenue Upside
                  </span>
                  <span className="text-2xl sm:text-3xl font-semibold text-fg num-tabular">
                    {formatInrWhole(roiEstimate.totalMonthlyUpside)}/mo
                  </span>
                </div>
                <p className="text-caption text-fg-3">
                  Software investment on Growth Plan:{" "}
                  <span className="num-tabular font-semibold text-fg">
                    {formatInrWhole(roiEstimate.growthPlanFee)}/mo
                  </span>
                </p>
                <Link
                  href="/start-trial?plan=GROWTH_999&mode=demo"
                  className={buttonClasses({
                    variant: "primary",
                    size: "lg",
                    className: "w-full justify-center min-h-11",
                  })}
                >
                  Start 14-Day Free Trial
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
