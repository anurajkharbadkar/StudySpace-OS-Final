"use client";

import React, { useState } from "react";
import {
  Grid3X3,
  UserPlus,
  CreditCard,
  CheckSquare,
  CheckCircle2,
  ShieldCheck,
  KeyRound,
  EyeOff,
  Database,
  Building2,
  Users,
  Calculator,
} from "lucide-react";

type PillarKey = "seats" | "admissions" | "ledger" | "attendance";
type RoleKey = "owner" | "reception" | "finance";

const PILLARS: Record<
  PillarKey,
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    title: string;
    summary: string;
    bullets: string[];
    badge: string;
    metrics: Array<{ label: string; value: string }>;
  }
> = {
  seats: {
    label: "Seat Map & Lockers",
    icon: Grid3X3,
    title: "Visual floor designer with multi-shift collision locks",
    summary:
      "Design your exact reading hall floors, assign Dedicated or Flexible shift-shared desks, manage physical lockers with key deposits, and run prioritized waitlists.",
    bullets: [
      "Morning, Afternoon, Evening, and Full-Day slot views on one canvas",
      "Instant Find Vacant finder & one-click seat reassignment",
      "Maintenance blocking without disturbing active floor layouts",
    ],
    badge: "PostgreSQL Shift Guard",
    metrics: [
      { label: "Active Desks", value: "80 Seats" },
      { label: "Locker Rent", value: "₹150 / mo" },
      { label: "Collision Risk", value: "0%" },
    ],
  },
  admissions: {
    label: "Admissions & Dues",
    icon: UserPlus,
    title: "Guided 4-step admission with CSV import & renewals",
    summary:
      "Onboard walk-in aspirants in under 30 seconds, track partial down-payments accurately, pause/resume memberships cleanly, and import existing Excel registers.",
    bullets: [
      "PII-masked student registry with explicit owner unmask auditing",
      "Automated Expiring and Overdue queues with WhatsApp reminder links",
      "Single CSV action icon for bulk student onboarding and exports",
    ],
    badge: "30s Counter Onboarding",
    metrics: [
      { label: "Renewal Alert", value: "7-3-1 Days" },
      { label: "Pause Support", value: "Pro-rata" },
      { label: "Bulk Migration", value: "CSV Ready" },
    ],
  },
  ledger: {
    label: "Ledger & Cash Closing",
    icon: CreditCard,
    title: "Stripe-grade paise ledger & blind drawer closing",
    summary:
      "Separate physical Cash from UPI, Card, and Bank Transfers automatically. Lock end-of-day drawer counts with variance tracking and printable receipts.",
    bullets: [
      "Integer-paise calculations eliminate rounding discrepancies",
      "Owner PIN required for partial refunds and drawer variance overrides",
      "Operating expenses ledger tracked cleanly by category and bill reference",
    ],
    badge: "Blind Reconciliation",
    metrics: [
      { label: "UPI Commission", value: "0%" },
      { label: "Receipt Sequence", value: "Auto-numbered" },
      { label: "Closing State", value: "Immutable" },
    ],
  },
  attendance: {
    label: "Attendance Terminal",
    icon: CheckSquare,
    title: "90-second dynamic QR kiosk & overstay radar",
    summary:
      "Verify check-ins with HMAC-signed rotating QR tokens or quick reception search, and spot students passing shift grace windows without harsh workflows.",
    bullets: [
      "Anti-replay QR tokens prevent shared screenshots from working",
      "Live Currently Inside roster filterable by floor and overstay status",
      "Calm Grace Window indicators help reception manage shift transitions",
    ],
    badge: "Anti-Proxy QR",
    metrics: [
      { label: "QR Rotation", value: "90 sec" },
      { label: "Grace Tracking", value: "Automatic" },
      { label: "Check-in Speed", value: "< 2 sec" },
    ],
  },
};

const ROLES: Record<
  RoleKey,
  {
    title: string;
    icon: React.ComponentType<{ className?: string }>;
    headline: string;
    points: string[];
  }
> = {
  owner: {
    title: "Library Owner",
    icon: Building2,
    headline: "Full visibility across branches, occupancy, and cash drawers",
    points: [
      "Monitor live shift occupancy and net cash flow from anywhere",
      "Protect sensitive refunds and overrides behind your 4-digit Owner PIN",
      "Switch seamlessly between multiple reading room branches in one click",
    ],
  },
  reception: {
    title: "Reception & Shift Staff",
    icon: Users,
    headline: "Fast, calm counter workflows built for tablets and desktops",
    points: [
      "Admit students, assign seats, and print receipts from one guided flow",
      "Verify QR scans and resolve overstays without hunting through registers",
      "Close daily cash drawers cleanly before handing over the desk",
    ],
  },
  finance: {
    title: "Accountant & Admin",
    icon: Calculator,
    headline: "Audit-ready GST exports, expense logs, and immutable history",
    points: [
      "Export clean CSVs for payments, attendance, and student registries",
      "Reconcile physical cash, UPI, bank transfers, and operating expenses",
      "Inspect tamper-evident HMAC audit logs for compliance reviews",
    ],
  },
};

export function ProductShowcaseSection() {
  const [activePillar, setActivePillar] = useState<PillarKey>("seats");
  const [activeRole, setActiveRole] = useState<RoleKey>("owner");

  const pillar = PILLARS[activePillar];
  const PillarIcon = pillar.icon;

  return (
    <>
      {/* Section 1: 4-Pillar Platform Showcase */}
      <section
        id="platform"
        className="py-14 sm:py-20 bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-slate-800"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#00A896]">
              Unified Platform
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0D2137] dark:text-white">
              Four tightly integrated modules. Zero stitched-together spreadsheets.
            </h2>
          </div>

          {/* Pillar Selector Tabs */}
          <div
            role="tablist"
            aria-label="Platform capabilities"
            className="grid grid-cols-2 lg:grid-cols-4 gap-2.5"
          >
            {(Object.keys(PILLARS) as PillarKey[]).map((key) => {
              const item = PILLARS[key];
              const Icon = item.icon;
              const selected = activePillar === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActivePillar(key)}
                  className={`min-h-[48px] px-4 py-3 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                    selected
                      ? "bg-[#0D2137] text-white border-[#0D2137] shadow-md"
                      : "bg-white dark:bg-slate-900 text-[#0D2137] dark:text-slate-200 border-[#E2E8F0] dark:border-slate-800 hover:border-[#00A896]"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      selected ? "text-[#00A896]" : "text-[#64748B] dark:text-slate-400"
                    }`}
                  />
                  <span className="text-xs sm:text-sm font-bold truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Active Pillar Content */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-6 sm:p-8 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E6F7F5] dark:bg-[#00A896]/20 text-[#007A6E] dark:text-[#2DD4BF] text-xs font-bold">
                <PillarIcon className="w-3.5 h-3.5" />
                <span>{pillar.badge}</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-extrabold text-[#0D2137] dark:text-white">
                {pillar.title}
              </h3>
              <p className="text-sm sm:text-base text-[#475569] dark:text-slate-300 leading-relaxed">
                {pillar.summary}
              </p>
              <ul className="space-y-2.5 pt-1">
                {pillar.bullets.map((bullet) => (
                  <li
                    key={bullet}
                    className="flex items-start gap-2.5 text-sm text-[#334155] dark:text-slate-200"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#00A896] shrink-0 mt-0.5" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3">
              {pillar.metrics.map((m) => (
                <div
                  key={m.label}
                  className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                    {m.label}
                  </span>
                  <span className="font-mono tabular-nums text-sm font-bold text-[#0D2137] dark:text-white">
                    {m.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Role-Based Solutions (Salesforce Style) */}
      <section
        id="roles"
        className="py-14 sm:py-18 bg-white dark:bg-[#0B1120] border-b border-[#E2E8F0] dark:border-slate-800"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <span className="text-xs font-bold uppercase tracking-wider text-[#00A896]">
                Built For Every Role
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0D2137] dark:text-white">
                Empower your front desk while protecting owner oversight
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Team roles"
              className="inline-flex flex-wrap gap-2 bg-[#F1F5F9] dark:bg-slate-900 p-1.5 rounded-xl border border-[#E2E8F0] dark:border-slate-800"
            >
              {(Object.keys(ROLES) as RoleKey[]).map((key) => {
                const selected = activeRole === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveRole(key)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      selected
                        ? "bg-[#00A896] text-white shadow-xs"
                        : "text-[#475569] dark:text-slate-300 hover:text-[#0D2137] dark:hover:text-white"
                    }`}
                  >
                    {ROLES[key].title}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-6 sm:p-8 rounded-2xl bg-[#F8FAFC] dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 space-y-4">
            <h3 className="text-lg sm:text-xl font-bold text-[#0D2137] dark:text-white">
              {ROLES[activeRole].headline}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {ROLES[activeRole].points.map((point) => (
                <div
                  key={point}
                  className="p-4 rounded-xl bg-white dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 flex items-start gap-2.5 text-sm text-[#334155] dark:text-slate-200"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#00A896] shrink-0 mt-0.5" />
                  <span>{point}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Commercial Trust & Security Band */}
      <section
        id="security"
        className="py-14 sm:py-18 bg-[#0D2137] text-white border-b border-slate-800"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#2DD4BF]">
              <ShieldCheck className="w-4 h-4" />
              Trust &amp; Governance
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold">
              Enterprise security controls built for growing study halls
            </h2>
            <p className="text-sm sm:text-base text-slate-300">
              Modeled on B2B financial SaaS standards so your student records and
              cash tallies never leak or silently drift.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
              <EyeOff className="w-5 h-5 text-[#2DD4BF]" />
              <h3 className="text-sm font-bold">Default PII Masking</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Phone numbers stay masked on shared reception desks; explicit unmask
                actions write an immutable PII audit entry.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
              <KeyRound className="w-5 h-5 text-[#2DD4BF]" />
              <h3 className="text-sm font-bold">Owner PIN Elevation</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Cash drawer variance overrides, partial refunds, and critical edits
                require short-lived Owner PIN authorization.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2 sm:col-span-2 lg:col-span-1">
              <Database className="w-5 h-5 text-[#2DD4BF]" />
              <h3 className="text-sm font-bold">Tenant-Isolated PostgreSQL</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Signed session scope guarantees strict tenant and branch isolation across
                every query and financial mutation.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
