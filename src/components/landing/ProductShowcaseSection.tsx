"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Database,
  EyeOff,
  FileSpreadsheet,
  Globe,
  KeyRound,
  LayoutGrid,
  QrCode,
  ReceiptIndianRupee,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

type PillarId = "seats" | "admissions" | "finance" | "portals";
type RoleId = "owner" | "staff" | "accountant" | "students";

interface PillarSpec {
  id: PillarId;
  tabLabel: string;
  eyebrow: string;
  title: string;
  summary: string;
  routeHint: string;
  highlights: string[];
  workflowSteps: { step: string; title: string; detail: string }[];
  icon: React.ComponentType<{ className?: string }>;
}

const PILLARS: PillarSpec[] = [
  {
    id: "seats",
    tabLabel: "Seat Matrix & Waitlist",
    eyebrow: "Spatial Capacity Engine",
    title: "Visual rooms, shift-collision protection, and priority waitlist offers",
    summary:
      "Start with zero assumptions: configure floors, aisles, AC vs Silent Cabin zones, locker add-ons, and branch shift overlaps in minutes.",
    routeHint: "Console: Seat Matrix & Waitlist",
    icon: LayoutGrid,
    highlights: [
      "Floor-and-room layout generator builds aisles or custom seat rows cleanly",
      "Enforces Morning, Afternoon, Night, and Full-Day slot overlap rules per seat",
      "Tracks book lockers with deposits separately from desk assignments",
      "Matches freed seats automatically to waiting students by preferred shift and zone",
    ],
    workflowSteps: [
      {
        step: "01",
        title: "Zone & Floor Builder",
        detail: "Silent Cabin, Open Hall, and Women-Only zones mapped visually",
      },
      {
        step: "02",
        title: "Overlap Lock Guarantee",
        detail: "Database rejects conflicting shift assignments under peak rush",
      },
      {
        step: "03",
        title: "Automated Waitlist Fill",
        detail: "Offer freed seats to queued applicants before desks sit empty",
      },
    ],
  },
  {
    id: "admissions",
    tabLabel: "Admissions & Dues",
    eyebrow: "Member Lifecycle",
    title: "2-tap desk admissions, pro-rata shift changes, and pause freeze control",
    summary:
      "Admit walk-ins with instant plan pricing, record split registration and refundable deposits, handle temporary exam breaks, and close dues before leakage starts.",
    routeHint: "Console: Admissions & Dues",
    icon: Users,
    highlights: [
      "Collect admission fee, security deposit, and GST splits in one atomic transaction",
      "Pause / Freeze passes temporarily for college exams and recalculate expiry fairly",
      "Approve self-registration requests and UPI payment proofs from one frontdesk queue",
      "One-click WhatsApp renewal reminders for Upcoming, Today, and Overdue passes",
    ],
    workflowSteps: [
      {
        step: "01",
        title: "Walk-In or Self-Join",
        detail: "Staff admits at desk or student reserves a 10-minute hold online",
      },
      {
        step: "02",
        title: "Pro-Rata Shift Upgrades",
        detail: "Upgrade Half-Day to Full-Day mid-cycle with exact credit balance",
      },
      {
        step: "03",
        title: "Renewal Recovery List",
        detail: "Actionable morning follow-ups sorted by expiry urgency",
      },
    ],
  },
  {
    id: "finance",
    tabLabel: "Ledger & Cash Closing",
    eyebrow: "Financial Control",
    title: "Integer-paise ledgers, utility expenses, and blind shift reconciliation",
    summary:
      "Eliminate rounding bugs and handover confusion. Receptionists count physical cash blind before comparing against expected system drawers.",
    routeHint: "Console: Payments & Closings",
    icon: ReceiptIndianRupee,
    highlights: [
      "All receipts, refunds, deposits, and dues stored in exact integer paise",
      "Physical Cash drawer separated strictly from UPI, Card, and Bank Transfers",
      "Daily expense logging for electricity, dual-ISP Wi-Fi, water, and housekeeping",
      "Owner PIN required for variance overrides, unlinked refunds, or voids",
    ],
    workflowSteps: [
      {
        step: "01",
        title: "Split Mode Receipting",
        detail: "Part-cash and part-UPI fees issued on numbered receipts",
      },
      {
        step: "02",
        title: "Blind Shift Handover",
        detail: "Cashier declares drawer denominations before seeing ledger totals",
      },
      {
        step: "03",
        title: "CA-Ready Exports",
        detail: "Monthly fee register, tax summary, and refundable deposit liability",
      },
    ],
  },
  {
    id: "portals",
    tabLabel: "Public Showcase & Student App",
    eyebrow: "Growth & Student Self-Service",
    title: "Convert Google Maps traffic, enforce 90s QR gate scans, and serve students online",
    summary:
      "Every branch gets a mobile-first public storefront (/b/[slug]), a dynamic attendance gate kiosk, and a multi-language Student PWA.",
    routeHint: "Public /b/[slug] + Student /student",
    icon: QrCode,
    highlights: [
      "Live shift-by-shift vacancy counts, amenities, and safety badges on /b/[slug]",
      "90-second HMAC rotating QR kiosk prevents forwarded screenshot proxy scans",
      "Student PWA (/student) in English, Hindi, and Marathi for passes and receipts",
      "Invite-link password onboarding with operator-controlled device cap enforcement",
    ],
    workflowSteps: [
      {
        step: "01",
        title: "Gate QR to /b/[slug]",
        detail: "Visitors scan banner to see open shift seats and submit enquiry",
      },
      {
        step: "02",
        title: "Daily 90s QR Check-In",
        detail: "Instant check-in/out logs attendance without hardware lock-in",
      },
      {
        step: "03",
        title: "Student App Requests",
        detail: "Students view receipts or request seat transfers without desk queues",
      },
    ],
  },
];

const ROLES: Record<
  RoleId,
  {
    title: string;
    icon: React.ComponentType<{ className?: string }>;
    headline: string;
    badge: string;
    points: string[];
  }
> = {
  owner: {
    title: "Library Owner",
    icon: Building2,
    headline: "Multi-branch occupancy, cash oversight, and zero blind spots from your phone",
    badge: "Executive Visibility",
    points: [
      "Track real-time shift utilization across Morning, Afternoon, and Night halls",
      "Approve cash drawer variances or partial refunds via secure Owner PIN checks",
      "Switch branches in one tap to compare collections, dues, and net cashflow",
    ],
  },
  staff: {
    title: "Reception & Shift Staff",
    icon: UserCheck,
    headline: "Fast walk-in admissions and calm shift handovers under peak rush",
    badge: "Zero Guesswork Desk",
    points: [
      "Assign desks, lockers, and split cash/UPI fees without mental arithmetic",
      "Verify online self-admission requests and uploaded UPI screenshots cleanly",
      "Close shifts via blind cash count without accessing sensitive owner reports",
    ],
  },
  accountant: {
    title: "Accountant & Admin",
    icon: FileSpreadsheet,
    headline: "Audit-ready GST exports, expense logs, and immutable history across every branch",
    badge: "Stripe-Grade Auditability",
    points: [
      "Export clean monthly fee registers separated by Cash, UPI, Card, and Bank modes",
      "Track refundable security deposit liabilities independently from earned income",
      "Inspect unbroken HMAC hash-chained audit logs for every edit, void, or unmask",
    ],
  },
  students: {
    title: "Students & Parents",
    icon: Smartphone,
    headline: "Transparent vacancy checks, verified receipts, and safety clarity before joining",
    badge: "Trust & Clarity",
    points: [
      "Verify Women-Only zones, lighting, CCTV, and shift pricing live before visiting",
      "Scan dynamic gate QR in 2 seconds and access digital fee receipts in EN, HI, or MR",
      "Protected under-18 admissions with mandatory guardian contact and DPDP consent",
    ],
  },
};

export function ProductShowcaseSection() {
  const [activePillarId, setActivePillarId] = useState<PillarId>("seats");
  const [activeRole, setActiveRole] = useState<RoleId>("owner");

  const activePillar =
    PILLARS.find((pillar) => pillar.id === activePillarId) ?? PILLARS[0];
  const PillarIcon = activePillar.icon;

  return (
    <>
      {/* Band 1: Connected 4-Surface Platform Architecture */}
      <section id="platform" className="py-14 sm:py-18 bg-page border-b border-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-overline font-semibold uppercase tracking-wider text-accent">
                Unified Platform Suite
              </p>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-fg">
                Four connected surfaces. Every operation synchronized.
              </h2>
              <p className="text-sm sm:text-base text-fg-2 leading-relaxed">
                Explore how StudySpace OS ties reception workflow, accounting integrity,
                your branch public webpage, and the student companion app into one system.
              </p>
            </div>

            <Link
              href="/start-trial?plan=DEMO&mode=trial"
              className="text-secondary font-semibold text-accent hover:underline inline-flex items-center gap-1 shrink-0"
            >
              <span>Launch Sample Workspace</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Horizontal Pillar Tabs */}
          <div
            role="tablist"
            aria-label="Platform capabilities"
            className="flex flex-wrap gap-2"
          >
            {PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              const selected = pillar.id === activePillar.id;
              return (
                <Button
                  key={pillar.id}
                  type="button"
                  variant={selected ? "primary" : "secondary"}
                  size="md"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActivePillarId(pillar.id)}
                  className={`!min-h-11 !px-4 !py-2 !rounded-control !text-secondary !font-semibold ${
                    selected
                      ? "!bg-accent !text-on-accent !border-accent elevation-1"
                      : "!bg-surface !text-fg-2 !border-line hover:!text-fg hover:!border-line-strong"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{pillar.tabLabel}</span>
                </Button>
              );
            })}
          </div>

          {/* Active Pillar Architectural Panel */}
          <div className="rounded-container bg-surface border border-line overflow-hidden elevation-1 grid grid-cols-1 lg:grid-cols-12">
            {/* Left Capabilities Detail */}
            <div className="lg:col-span-7 p-6 sm:p-8 space-y-6">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-overline font-semibold uppercase tracking-wider text-accent">
                    <PillarIcon className="w-3.5 h-3.5" />
                    {activePillar.eyebrow}
                  </span>
                  <Badge variant="neutral">{activePillar.routeHint}</Badge>
                </div>

                <h3 className="text-xl sm:text-2xl font-semibold text-fg leading-snug">
                  {activePillar.title}
                </h3>
                <p className="text-sm sm:text-base text-fg-2 leading-relaxed">
                  {activePillar.summary}
                </p>
              </div>

              <ul className="space-y-3 pt-1">
                {activePillar.highlights.map((bullet) => (
                  <li key={bullet} className="flex items-start gap-2.5 text-sm text-fg">
                    <CheckCircle2 className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Right Clean Workflow Timeline */}
            <div className="lg:col-span-5 bg-sunken/70 border-t lg:border-t-0 lg:border-l border-line p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
                  Operational Flow
                </p>

                <div className="space-y-4">
                  {activePillar.workflowSteps.map((wf) => (
                    <div
                      key={wf.step}
                      className="p-4 rounded-control bg-surface border border-line space-y-1"
                    >
                      <div className="flex items-center gap-2">
                        <span className="num-tabular text-caption font-semibold text-accent">
                          {wf.step}
                        </span>
                        <h4 className="text-row font-semibold text-fg">{wf.title}</h4>
                      </div>
                      <p className="text-caption text-fg-2 leading-relaxed">
                        {wf.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-line flex items-center justify-between text-caption">
                <span className="text-fg-2">Included in Growth and Scale plans</span>
                <Link
                  href="/request-demo"
                  className="font-semibold text-accent hover:underline whitespace-nowrap"
                >
                  Schedule Walkthrough
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Band 2: Role-Based Workflows */}
      <section id="roles" className="py-14 sm:py-18 bg-surface border-b border-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="space-y-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-overline font-semibold uppercase tracking-wider text-accent">
                Designed Around Real Staff and Students
              </p>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-fg">
                Focused views for every role in your building
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Library team and user roles"
              className="inline-flex flex-wrap gap-1.5 p-1 rounded-control bg-page border border-line"
            >
              {(Object.keys(ROLES) as RoleId[]).map((key) => {
                const role = ROLES[key];
                const Icon = role.icon;
                const selected = activeRole === key;
                return (
                  <Button
                    key={key}
                    type="button"
                    variant={selected ? "primary" : "ghost"}
                    size="sm"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveRole(key)}
                    className={`!min-h-10 !px-3.5 !py-1.5 !rounded-tag !text-secondary !font-semibold whitespace-nowrap ${
                      selected
                        ? "!bg-accent !text-on-accent !border-accent"
                        : "!border-transparent !text-fg-2 hover:!text-fg"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{role.title}</span>
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="p-6 sm:p-8 rounded-card bg-page border border-line space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg sm:text-xl font-semibold text-fg">
                {ROLES[activeRole].headline}
              </h3>
              <Badge variant="active">{ROLES[activeRole].badge}</Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {ROLES[activeRole].points.map((point) => (
                <div
                  key={point}
                  className="p-4 rounded-control bg-surface border border-line flex items-start gap-2.5 text-sm text-fg leading-relaxed"
                >
                  <CheckCircle2 className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                  <span>{point}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Band 3: Dark Navy Governance & Indian Compliance Band */}
      <section
        id="security"
        className="py-14 sm:py-18 bg-navy text-white border-b border-line"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <span className="inline-flex items-center gap-1.5 text-overline font-semibold uppercase tracking-wider text-brand">
                <ShieldCheck className="w-4 h-4" />
                Trust, Security and Governance
              </span>
              <h2 className="text-2xl sm:text-3xl font-semibold">
                Enterprise financial and privacy controls built for reading rooms
              </h2>
              <p className="text-sm sm:text-base text-white/75 leading-relaxed">
                Modeled on commercial B2B standards so student contact numbers, cash
                drawers, and multi-branch records stay isolated and tamper-evident.
              </p>
            </div>

            <Link
              href="/privacy"
              className="text-secondary font-semibold text-brand hover:underline inline-flex items-center gap-1 shrink-0"
            >
              <span>Read Privacy Notice</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-container bg-white/5 border border-white/10 space-y-2">
              <EyeOff className="w-5 h-5 text-brand" />
              <h3 className="text-section font-semibold">Default PII Masking</h3>
              <p className="text-secondary text-white/75 leading-relaxed">
                Phone numbers and ID references stay masked on shared front desks;
                explicit unmasking writes an immutable audit log entry.
              </p>
            </div>

            <div className="p-5 rounded-container bg-white/5 border border-white/10 space-y-2">
              <KeyRound className="w-5 h-5 text-brand" />
              <h3 className="text-section font-semibold">Owner PIN Elevation</h3>
              <p className="text-secondary text-white/75 leading-relaxed">
                Cash drawer variance overrides, partial refunds, and critical edits
                require short-lived Owner PIN authorization.
              </p>
            </div>

            <div className="p-5 rounded-container bg-white/5 border border-white/10 space-y-2">
              <Database className="w-5 h-5 text-brand" />
              <h3 className="text-section font-semibold">Tenant-Isolated SQL</h3>
              <p className="text-secondary text-white/75 leading-relaxed">
                Server-derived session scope enforces strict tenant and branch
                isolation across every query, receipt, and ledger write.
              </p>
            </div>

            <div className="p-5 rounded-container bg-white/5 border border-white/10 space-y-2">
              <Globe className="w-5 h-5 text-brand" />
              <h3 className="text-section font-semibold">DPDP Minor Safeguards</h3>
              <p className="text-secondary text-white/75 leading-relaxed">
                Self-registration automatically detects under-18 students, requires
                guardian details, and stores versioned consent records.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
