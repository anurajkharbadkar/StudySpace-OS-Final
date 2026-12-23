"use client";

import React from "react";
import {
  CheckCircle2,
  Clock,
  Globe,
  IndianRupee,
  LayoutGrid,
} from "lucide-react";

interface ProblemSolutionCard {
  id: string;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  oldWay: string;
  newWay: string;
  outcome: string;
}

const SOLUTIONS: ProblemSolutionCard[] = [
  {
    id: "shift-collisions",
    icon: LayoutGrid,
    title: "Multi-Shift Seat Collisions",
    oldWay:
      "Staff scan handwritten columns and accidentally sell Afternoon and Full-Day passes on the same cabin.",
    newWay:
      "Database overlap locks validate Morning, Afternoon, Night, and Full-Day slot combinations automatically before taking payment.",
    outcome: "0% double-bookings",
  },
  {
    id: "cash-drift",
    icon: IndianRupee,
    title: "Cash Drawer & Handover Drift",
    oldWay:
      "Cash boxes change hands without counting denominations, UPI transfers mix together, and old lines get quietly edited.",
    newWay:
      "Cashiers declare physical notes blind before seeing expected totals. Cash, UPI, and Card stay split, and voids require Owner PIN.",
    outcome: "Paise-exact closings",
  },
  {
    id: "silent-expiry",
    icon: Clock,
    title: "Silent Pass Expiry Leakage",
    oldWay:
      "Nobody tracks 120 expiry dates daily, so expired seats stay occupied while paying waitlisted applicants leave.",
    newWay:
      "Every morning starts with an actionable Dues & Expiring list, pro-rata pause rules, and 1-tap waitlist offers when seats free.",
    outcome: "Faster fee recovery",
  },
  {
    id: "invisible-seats",
    icon: Globe,
    title: "Empty Afternoon & Evening Desks",
    oldWay:
      "Students standing outside call reception mid-rush asking about shift hours, Women-Only zones, and AC seat availability.",
    newWay:
      "Your branded public showcase (/b/[slug]) displays real-time open seats per shift and accepts enquiries or 10-minute holds 24x7.",
    outcome: "Always-on admissions",
  },
];

export function CapabilitiesAndComparison() {
  return (
    <section
      id="why-switch"
      className="scroll-mt-16 bg-page py-14 sm:py-20 border-b border-line"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12">
        <div className="max-w-2xl space-y-3">
          <p className="text-overline font-semibold uppercase tracking-wider text-accent">
            Why Libraries Switch
          </p>
          <h2 className="font-display text-wizard sm:text-welcome font-bold tracking-tight text-fg leading-tight">
            Built for shift-based reading halls, not generic retail billing.
          </h2>
          <p className="text-base text-fg-2 leading-relaxed">
            Paper registers and generic invoice apps miss the daily realities of
            running study spaces. StudySpace OS closes all four revenue leaks on
            Day 1.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6">
          {SOLUTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.id}
                className="bg-surface border border-line rounded-card p-6 sm:p-7 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-10 h-10 rounded-control bg-accent-soft text-accent flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-pill bg-ok-bg text-ok text-overline font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{item.outcome}</span>
                    </span>
                  </div>

                  <h3 className="text-section sm:text-price font-semibold text-fg leading-snug">
                    {item.title}
                  </h3>

                  <div className="space-y-3 pt-1">
                    <div className="pl-3.5 border-l-2 border-line-strong">
                      <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
                        Before (Registers &amp; Sheets)
                      </p>
                      <p className="text-secondary text-fg-2 mt-1 leading-relaxed">
                        {item.oldWay}
                      </p>
                    </div>

                    <div className="pl-3.5 border-l-2 border-accent">
                      <p className="text-overline uppercase tracking-wider font-semibold text-accent">
                        With StudySpace OS
                      </p>
                      <p className="text-secondary text-fg mt-1 leading-relaxed">
                        {item.newWay}
                      </p>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
