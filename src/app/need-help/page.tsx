"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  CircleHelp,
  Compass,
  Mail,
  QrCode,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useLanguage } from "@/context/LanguageContext";
import { Button, buttonClasses } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { GUIDE_MODULES } from "@/lib/domain/guides";

interface HelpFaqItem {
  id: string;
  question: string;
  answer: string;
  actionLabel?: string;
  actionHref?: string;
}

const DESK_FAQS: HelpFaqItem[] = [
  {
    id: "shared-seat-shifts",
    question: "Can two students use the same seat on different shifts?",
    answer:
      "Yes. Reserved seats are tracked per shift. If Morning Shift is occupied on Seat A-01, you can assign another student to Afternoon or Evening Shift on Seat A-01 as long as the shift timings do not overlap.",
    actionLabel: "Open Seat Map",
    actionHref: "/seats",
  },
  {
    id: "self-join-approvals",
    question: "Where do online self-enrollments go for approval?",
    answer:
      "Students who register through your Self-Enrollment link or QR poster appear in Enrollment Approvals until you verify payment and confirm their seat.",
    actionLabel: "Open Enrollment Approvals",
    actionHref: "/admissions",
  },
  {
    id: "qrs-and-links",
    question: "Where can I find and print all library QR codes and links?",
    answer:
      "Open QRs & Links from the sidebar to copy, open, share on WhatsApp, or print posters for Self-Enrollment, Walk-In Enquiry, Public Website, Student App Login, and the Gate Check-In QR.",
    actionLabel: "Open QRs & Links",
    actionHref: "/links",
  },
  {
    id: "daily-closing",
    question: "How do I close the cash drawer at the end of the day?",
    answer:
      "Open Daily Closing to count cash notes and verify UPI/Card totals separately from cash. Any variance requires an explanation note before locking the register.",
    actionLabel: "Open Daily Closing",
    actionHref: "/payments/closings",
  },
  {
    id: "upi-and-gst",
    question: "How do I update my UPI ID, receipt prefix, or GST details?",
    answer:
      "Go to Settings and open Library Identity & Multi-Tenant Scope to update your library address, UPI ID for receipts, receipt prefix, and GST invoicing preferences.",
    actionLabel: "Open Settings",
    actionHref: "/settings",
  },
];

const GUIDE_ROUTE_MAP: Record<string, { label: string; href: string }> = {
  dashboard: { label: "Open Dashboard", href: "/dashboard" },
  seats: { label: "Open Seat Map", href: "/seats" },
  students: { label: "Open Students", href: "/students" },
  admissions: { label: "Open Enrollment Approvals", href: "/admissions" },
  payments: { label: "Open Payments", href: "/payments" },
  attendance: { label: "Open Gate Check-In", href: "/attendance" },
  leads: { label: "Open Enquiries", href: "/leads" },
  lockers: { label: "Open Lockers", href: "/lockers" },
  settings: { label: "Open Settings", href: "/settings" },
};

export default function NeedHelpPage() {
  const { tenantMeta, branches, currentBranchId, modules } = useStudySpace();
  const { locale } = useLanguage();
  const [query, setQuery] = useState("");
  const [openFaqId, setOpenFaqId] = useState<string | null>(DESK_FAQS[0].id);

  const activeBranch = useMemo(
    () =>
      branches.find((b) => b.id === currentBranchId) ||
      branches.find((b) => b.isDefault) ||
      branches[0],
    [branches, currentBranchId]
  );

  const supportSubject = encodeURIComponent(
    `StudySpace Help — ${tenantMeta?.name || "Library"}${
      tenantMeta?.code ? ` (${tenantMeta.code})` : ""
    }${activeBranch?.code ? ` / ${activeBranch.code}` : ""}`
  );
  const mailtoHref = `mailto:support@studyspaceos.com?subject=${supportSubject}`;

  const normalizedQuery = query.trim().toLowerCase();

  const filteredFaqs = useMemo(() => {
    if (!normalizedQuery) return DESK_FAQS;
    return DESK_FAQS.filter(
      (item) =>
        item.question.toLowerCase().includes(normalizedQuery) ||
        item.answer.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery]);

  const filteredGuides = useMemo(() => {
    return GUIDE_MODULES.filter((guide) => {
      if (guide.moduleKey && modules?.[guide.moduleKey] === false) {
        return false;
      }
      if (!normalizedQuery) return true;
      const title = (guide.title[locale] || guide.title.en).toLowerCase();
      const intro = (guide.intro[locale] || guide.intro.en).toLowerCase();
      const tipMatch = guide.tips.some((t) => {
        const tt = (t.title[locale] || t.title.en).toLowerCase();
        const tb = (t.body[locale] || t.body.en).toLowerCase();
        return tt.includes(normalizedQuery) || tb.includes(normalizedQuery);
      });
      return title.includes(normalizedQuery) || intro.includes(normalizedQuery) || tipMatch;
    });
  }, [locale, modules, normalizedQuery]);

  return (
    <div className="space-y-5 lg:space-y-6">
      <PageHeader
        title="Need Help"
        subtitle="Quick answers, module guides, and direct workspace support."
        actions={
          <a
            href={mailtoHref}
            className={buttonClasses({ variant: "primary", size: "sm" })}
          >
            <Mail className="w-3.5 h-3.5" />
            Email Support
          </a>
        }
      />

      {/* Search Box */}
      <div className="relative max-w-md">
        <Search
          aria-hidden="true"
          className="w-4 h-4 text-fg-3 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search guides, seat sharing, UPI, QR codes..."
          aria-label="Search help topics"
          className="w-full min-h-11 lg:min-h-10 pl-10 pr-3.5 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
        />
      </div>

      {/* Quick Support & Shortcuts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <section className="bg-surface rounded-card border border-line p-4 flex flex-col justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-tile bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2 className="text-row font-semibold text-fg">Direct Support</h2>
              <p className="text-caption text-fg-3 mt-0.5">
                Reach the StudySpace team at{" "}
                <span className="font-mono text-fg-2">support@studyspaceos.com</span>
              </p>
            </div>
          </div>
          <a
            href={mailtoHref}
            className={buttonClasses({ variant: "secondary", size: "sm", className: "w-full justify-between" })}
          >
            <span>Send Support Email</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </section>

        <section className="bg-surface rounded-card border border-line p-4 flex flex-col justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-tile bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <Compass className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2 className="text-row font-semibold text-fg">Setup Wizard</h2>
              <p className="text-caption text-fg-3 mt-0.5">
                Review rooms, seats, shifts, plans, and UPI configuration step by step.
              </p>
            </div>
          </div>
          <Link
            href="/setup"
            className={buttonClasses({ variant: "secondary", size: "sm", className: "w-full justify-between" })}
          >
            <span>Open Setup Wizard</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </section>

        <section className="bg-surface rounded-card border border-line p-4 flex flex-col justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-tile bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <QrCode className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2 className="text-row font-semibold text-fg">QRs &amp; Links</h2>
              <p className="text-caption text-fg-3 mt-0.5">
                Copy or print Self-Enrollment, Enquiry, Student Portal, and Gate QRs.
              </p>
            </div>
          </div>
          <Link
            href="/links"
            className={buttonClasses({ variant: "secondary", size: "sm", className: "w-full justify-between" })}
          >
            <span>Open QRs &amp; Links</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </section>
      </div>

      {/* Common Desk Questions */}
      <Section variant="card" className="space-y-3">
        <div className="flex items-center gap-2 pb-2 border-b border-line">
          <CircleHelp className="w-4 h-4 text-accent shrink-0" />
          <h2 className="text-section font-semibold text-fg">Common Questions</h2>
        </div>

        {filteredFaqs.length === 0 ? (
          <p className="text-caption text-fg-3 py-2">
            No common questions match your search.
          </p>
        ) : (
          <div className="divide-y divide-line">
            {filteredFaqs.map((faq) => {
              const isOpen = openFaqId === faq.id || Boolean(normalizedQuery);
              return (
                <div key={faq.id} className="py-2.5 first:pt-1 last:pb-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setOpenFaqId((prev) => (prev === faq.id ? null : faq.id))
                    }
                    className="w-full !px-0 !py-1.5 !justify-between !border-0 !text-left !font-semibold !text-fg hover:!bg-transparent"
                  >
                    <span className="text-row pr-3">{faq.question}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-fg-3 shrink-0 transition-transform duration-150 ${
                        isOpen ? "rotate-180 text-accent" : ""
                      }`}
                    />
                  </Button>
                  {isOpen && (
                    <div className="pt-1.5 pb-1 space-y-2.5">
                      <p className="text-secondary text-fg-2 leading-relaxed">
                        {faq.answer}
                      </p>
                      {faq.actionHref && faq.actionLabel && (
                        <div>
                          <Link
                            href={faq.actionHref}
                            className={buttonClasses({ variant: "link", size: "sm", className: "!px-0" })}
                          >
                            <span>{faq.actionLabel}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Section>

      {/* Module Guides */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-section font-semibold text-fg flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-accent shrink-0" />
            <span>Module Guides</span>
          </h2>
          <Link
            href="/settings"
            className={buttonClasses({ variant: "ghost", size: "sm" })}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Settings
          </Link>
        </div>

        {filteredGuides.length === 0 ? (
          <Section variant="card">
            <p className="text-caption text-fg-3">
              No module guides match your search.
            </p>
          </Section>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredGuides.map((guide) => {
              const title = guide.title[locale] || guide.title.en;
              const intro = guide.intro[locale] || guide.intro.en;
              const routeMeta = GUIDE_ROUTE_MAP[guide.id];
              return (
                <section
                  key={guide.id}
                  className="bg-surface rounded-card border border-line p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div>
                      <h3 className="text-row font-semibold text-fg">{title}</h3>
                      <p className="text-caption text-fg-3 mt-0.5">{intro}</p>
                    </div>
                    <ul className="space-y-1.5 border-t border-line pt-2.5">
                      {guide.tips.map((tip) => (
                        <li key={tip.id} className="text-caption">
                          <span className="font-semibold text-fg">
                            {tip.title[locale] || tip.title.en}:{" "}
                          </span>
                          <span className="text-fg-2">
                            {tip.body[locale] || tip.body.en}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {routeMeta && (
                    <div className="pt-1 border-t border-line">
                      <Link
                        href={routeMeta.href}
                        className={buttonClasses({ variant: "link", size: "sm", className: "!px-0" })}
                      >
                        <span>{routeMeta.label}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
