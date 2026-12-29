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
    title: "Double-Booked Seats Across Shifts",
    oldWay:
      "Staff scan handwritten columns and accidentally sell an Afternoon pass and a Full-Day pass on the same cabin.",
    newWay:
      "Morning, Afternoon, Night, and Full-Day timings are checked automatically before taking payment—so two students never clash on one desk.",
    outcome: "Zero double-bookings",
  },
  {
    id: "cash-drift",
    icon: IndianRupee,
    title: "Cash Box Mismatches at Shift Change",
    oldWay:
      "Cash boxes change hands without counting notes, UPI transfers mix together, and old lines get quietly edited.",
    newWay:
      "Staff enter the notes they counted before seeing today's expected cash total. Cash, UPI, and Card stay separate, and refunds need your Owner PIN.",
    outcome: "Exact cash handovers",
  },
  {
    id: "silent-expiry",
    icon: Clock,
    title: "Missed Renewals & Unpaid Dues",
    oldWay:
      "Nobody tracks 120 expiry dates daily, so expired seats stay occupied while paying waitlisted applicants leave.",
    newWay:
      "Start every morning with one clear list of expiring passes and pending dues, handle temporary pauses, and message waitlisted students in one tap.",
    outcome: "Faster fee collection",
  },
  {
    id: "invisible-seats",
    icon: Globe,
    title: "Empty Afternoon & Evening Desks",
    oldWay:
      "Students standing outside call reception mid-rush asking about shift hours, Women-Only zones, and AC seat availability.",
    newWay:
      "Your public library page shows empty seats by shift in real time and lets students enquire or pick a seat online anytime.",
    outcome: "Round-the-clock enquiries",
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
          <h2 className="font-display text-wizard sm:text-welcome font-bold tracking-tight text-fg leading-tight">
            Built for shift-based study rooms, not shop billing apps.
          </h2>
          <p className="text-base text-fg-2 leading-relaxed">
            Paper registers and shop billing apps miss how study libraries
            actually run. StudySpace solves all four daily headaches from day one.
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

                  <div className="divide-y divide-line border-t border-line pt-1">
                    <div className="py-3">
                      <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
                        Before (Registers &amp; Sheets)
                      </p>
                      <p className="text-secondary text-fg-2 mt-1 leading-relaxed">
                        {item.oldWay}
                      </p>
                    </div>

                    <div className="pt-3">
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
