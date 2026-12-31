"use client";

import React from "react";
import {
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  IdCard,
  LayoutGrid,
  QrCode,
  ReceiptIndianRupee,
  ShieldCheck,
  Smartphone,
  Users,
} from "lucide-react";

const BENTO_PILLARS = [
  {
    id: "seats",
    spanClass: "lg:col-span-7",
    eyebrow: "Seats, Lockers & Waitlist",
    title: "Visual seat maps, lockers, and waitlist alerts",
    description:
      "Design floors, Silent Cabins, and Women-Only zones visually. Assign Morning, Afternoon, Night, or Full-Day shifts per seat and message waitlisted students in order when desks open.",
    icon: LayoutGrid,
    points: [
      "Prevents two students booking overlapping shifts",
      "Track refundable book lockers separately from seats",
      "Match freed seats directly to waitlisted applicants",
    ],
  },
  {
    id: "admissions",
    spanClass: "lg:col-span-5",
    eyebrow: "2-Minute Desk Enrollments",
    title: "Instant enrollments, ID uploads, and Digital ID cards",
    description:
      "Enroll walk-ins or approve online registrations in seconds. Every student automatically receives a numbered fee receipt and a Digital Library ID Card.",
    icon: IdCard,
    points: [
      "Flexible plan dates and split registration fees",
      "Save student photos and Aadhaar/ID links neatly",
      "Share fee receipts and Digital ID cards on WhatsApp",
    ],
  },
  {
    id: "finance",
    spanClass: "lg:col-span-5",
    eyebrow: "Cash & Accounts",
    title: "Honest cash closings and clean account books",
    description:
      "Keep Cash, UPI, Card, and Bank totals separate. Staff count cash notes before seeing expected drawer totals, while your Owner PIN guards refunds and edits.",
    icon: ReceiptIndianRupee,
    points: [
      "Count 6 cash note values with variance notes",
      "Track rent, electricity, Wi-Fi, and upkeep bills",
      "One-click Excel/CSV reports for your accountant",
    ],
  },
  {
    id: "portals",
    spanClass: "lg:col-span-7",
    eyebrow: "Student App & Web Page",
    title: "Public library page and Student Mobile App",
    description:
      "Publish a library web page for local walk-ins while giving active students a mobile pass with live QR check-in, fee history, pause requests, and English/Hindi/Marathi support.",
    icon: Smartphone,
    points: [
      "Live QR gate pass stops screenshot proxy check-ins",
      "1-device lock per student with easy staff reset",
      "Parent and guardian payment links for younger students",
    ],
  },
];

const GO_LIVE_STEPS = [
  {
    step: "01",
    timing: "Minutes 1 to 5",
    title: "Build floors, shifts, and fee plans",
    detail:
      "Choose your room layout, set Morning/Afternoon/Night timings, and add monthly fees or security deposits.",
    icon: Building2,
  },
  {
    step: "02",
    timing: "Minutes 6 to 10",
    title: "Bring in existing students in bulk",
    detail:
      "Upload your Excel or CSV student list cleanly—or add walk-in students directly through the guided enrollment form.",
    icon: FileSpreadsheet,
  },
  {
    step: "03",
    timing: "Minutes 11 to 15",
    title: "Go live with desk QR & library page",
    detail:
      "Print your reception QR stand, share your public library link on Google Maps, and issue Digital ID cards immediately.",
    icon: QrCode,
  },
];

const ROLE_VIEWS = [
  {
    role: "Library Owner",
    icon: ShieldCheck,
    summary:
      "All-branch occupancy, daily Cash vs UPI totals, expense tracking, and PIN lock on sensitive approvals.",
  },
  {
    role: "Front-Desk Staff",
    icon: Users,
    summary:
      "Visual seat booking, 2-minute enrollments, dues reminders, and masked phone numbers (******4321) by default.",
  },
  {
    role: "Accountant / CA",
    icon: ReceiptIndianRupee,
    summary:
      "Numbered receipts, GST tax splits, security deposit records, and clean Excel/CSV exports.",
  },
  {
    role: "Students & Parents",
    icon: IdCard,
    summary:
      "Mobile Digital ID card, QR attendance log, instant fee receipts, and optional parent view.",
  },
];

export function ProductShowcaseSection() {
  return (
    <>
      {/* Deep Navy Product Showcase */}
      <section
        id="platform"
        className="scroll-mt-16 bg-night text-white py-16 sm:py-20 border-b border-night-2"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12">
          <div className="max-w-2xl space-y-3">
            <h2 className="font-display text-wizard sm:text-welcome font-bold tracking-tight text-white leading-tight">
              Everything connected, from morning check-in to tax filing.
            </h2>
            <p className="text-base text-white/75 leading-relaxed">
              Four tools work together automatically—so seat availability, fee
              receipts, Digital ID cards, and gate entry always match.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {BENTO_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <article
                  key={pillar.id}
                  className={`${pillar.spanClass} rounded-card bg-night-2 border border-white/10 p-6 sm:p-8 flex flex-col justify-between gap-6`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center gap-2.5 text-overline font-semibold uppercase tracking-wider text-brand">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{pillar.eyebrow}</span>
                    </div>
                    <h3 className="font-display text-section sm:text-page-title font-semibold text-white leading-snug">
                      {pillar.title}
                    </h3>
                    <p className="text-secondary sm:text-row text-white/75 leading-relaxed">
                      {pillar.description}
                    </p>
                  </div>

                  <ul className="space-y-2 pt-4 border-t border-white/10 text-caption text-white/85">
                    {pillar.points.map((point) => (
                      <li key={point} className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 15-Minute Setup & Role Clarity */}
      <section
        id="setup"
        className="scroll-mt-16 bg-sunken/35 py-14 sm:py-20 border-b border-line"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          {/* 3-Step Setup Timeline */}
          <div className="space-y-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-wizard sm:text-welcome font-bold tracking-tight text-fg leading-tight">
                Switch from notebooks to live operations in 15 minutes.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {GO_LIVE_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="bg-surface border border-line rounded-card p-6 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-caption font-bold uppercase tracking-wider tabular-nums text-accent">
                        Step {item.step}
                      </span>
                      <span className="text-overline font-medium text-fg-3">
                        {item.timing}
                      </span>
                    </div>
                    <div className="w-9 h-9 rounded-control bg-accent-soft text-accent flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-row sm:text-section font-semibold text-fg leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-caption sm:text-secondary text-fg-2 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Role Clarity Grid */}
          <div className="space-y-6 pt-8 border-t border-line">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h3 className="font-display text-page-title sm:text-wizard font-bold text-fg">
                  The right view for every person at your branch.
                </h3>
              </div>
              <p className="text-caption text-fg-3 max-w-md">
                Every time staff view a hidden phone number, adjust cash, or
                issue a refund, it is saved in your owner log.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {ROLE_VIEWS.map((rv) => {
                const Icon = rv.icon;
                return (
                  <div
                    key={rv.role}
                    className="bg-surface border border-line rounded-card p-5 space-y-2.5"
                  >
                    <div className="flex items-center gap-2 text-fg font-semibold text-row">
                      <Icon className="w-4 h-4 text-accent shrink-0" />
                      <span>{rv.role}</span>
                    </div>
                    <p className="text-caption text-fg-2 leading-relaxed">
                      {rv.summary}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
