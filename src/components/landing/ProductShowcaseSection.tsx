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
    eyebrow: "Spatial Capacity Engine",
    title: "Visual seat maps, lockers, and waitlist automation",
    description:
      "Design floors, Silent Cabins, and Women-Only zones visually. Assign Morning, Afternoon, Night, or Full-Day shifts per seat with FIFO waitlist matching when desks open.",
    icon: LayoutGrid,
    points: [
      "Prevent conflicting shift assignments automatically",
      "Track refundable book lockers separately from seats",
      "Match freed seats directly to waitlisted applicants",
    ],
  },
  {
    id: "admissions",
    spanClass: "lg:col-span-5",
    eyebrow: "2-Minute Desk Intake",
    title: "Instant admissions, KYC links, and Digital ID cards",
    description:
      "Admit walk-ins or approve self-registrations in seconds. Every student automatically receives an itemized receipt and a QR-verified Digital Library ID Card.",
    icon: IdCard,
    points: [
      "Pro-rata plan pricing and split registration fees",
      "Google Drive links for photos and Aadhaar KYC",
      "WhatsApp receipt and Digital ID card sharing",
    ],
  },
  {
    id: "finance",
    spanClass: "lg:col-span-5",
    eyebrow: "Financial Integrity",
    title: "Blind shift closings and integer-paise audit trail",
    description:
      "Keep Cash, UPI, Card, and Bank drawers separate. Receptionists count notes blind before reconciliation, while Owner PIN guards refunds and ledger voids.",
    icon: ReceiptIndianRupee,
    points: [
      "6-denomination cash tallying with variance notes",
      "Utility expense tracking for rent, power, and Wi-Fi",
      "One-click CA/GST CSV exports per branch",
    ],
  },
  {
    id: "portals",
    spanClass: "lg:col-span-7",
    eyebrow: "Connected Member Experience",
    title: "Public branch showcase and Student App PWA (/student)",
    description:
      "Publish a white-label page for local walk-ins while giving active students a mobile pass with 90s QR attendance, fee history, pause requests, and English/Hindi/Marathi toggles.",
    icon: Smartphone,
    points: [
      "Rotating QR gate pass stops screenshot proxy check-ins",
      "Single-device lock with receptionist/owner reset controls",
      "Parent and guardian payment links for minor students",
    ],
  },
];

const GO_LIVE_STEPS = [
  {
    step: "01",
    timing: "Minutes 1 to 5",
    title: "Build floors, shifts, and fee plans",
    detail:
      "Choose your room layout, define Morning/Afternoon/Night shifts, and set monthly rates or security deposits.",
    icon: Building2,
  },
  {
    step: "02",
    timing: "Minutes 6 to 10",
    title: "Import existing members in bulk",
    detail:
      "Upload your Excel or CSV student roster cleanly—or onboard walk-ins directly through the guided admission wizard.",
    icon: FileSpreadsheet,
  },
  {
    step: "03",
    timing: "Minutes 11 to 15",
    title: "Go live with QR gate & admissions page",
    detail:
      "Print your reception QR standee, share your /b/[slug] branch link on Google Maps, and issue Digital ID cards immediately.",
    icon: QrCode,
  },
];

const ROLE_VIEWS = [
  {
    role: "Library Owner",
    icon: ShieldCheck,
    summary:
      "Cross-branch occupancy, daily cash vs UPI reconciliation, expense margins, and PIN-locked sensitive approvals.",
  },
  {
    role: "Front-Desk Staff",
    icon: Users,
    summary:
      "Visual seat booking, 2-minute admissions, dues reminders, and masked phone numbers (******4321) by default.",
  },
  {
    role: "Accountant / CA",
    icon: ReceiptIndianRupee,
    summary:
      "Immutable receipt sequences, GST breakdowns, refundable deposit liability logs, and clean CSV ledger exports.",
  },
  {
    role: "Students & Parents",
    icon: IdCard,
    summary:
      "Mobile Digital ID card, QR check-in attendance log, instant fee receipts, and optional parent/guardian view.",
  },
];

export function ProductShowcaseSection() {
  return (
    <>
      {/* Deep Navy Product Architecture Bento */}
      <section
        id="platform"
        className="scroll-mt-16 bg-night text-white py-16 sm:py-20 border-b border-night-2"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12">
          <div className="max-w-2xl space-y-3">
            <p className="text-overline font-semibold uppercase tracking-wider text-brand">
              Complete Platform Architecture
            </p>
            <h2 className="font-display text-wizard sm:text-welcome font-bold tracking-tight text-white leading-tight">
              Everything connected, from reception check-in to year-end CA audit.
            </h2>
            <p className="text-base text-white/75 leading-relaxed">
              Four tightly integrated modules share one source of truth—so seat
              availability, fee receipts, Digital ID cards, and gate access never
              drift out of sync.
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
            <div className="max-w-2xl space-y-2.5">
              <p className="text-overline font-semibold uppercase tracking-wider text-accent">
                Zero Downtime Migration
              </p>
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
          <div className="space-y-6 pt-2 border-t border-line">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="space-y-1">
                <p className="text-overline font-semibold uppercase tracking-wider text-accent">
                  Role-Based Access &amp; DPDP Trust
                </p>
                <h3 className="font-display text-page-title sm:text-wizard font-bold text-fg">
                  The right view for every person at your branch.
                </h3>
              </div>
              <p className="text-caption text-fg-3 max-w-md">
                Every student PII unmask, cash drawer override, and refund is
                timestamped in an immutable audit trail.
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
