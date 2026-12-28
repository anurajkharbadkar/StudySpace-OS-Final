"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";
import type { PlanInterestCode } from "@/components/landing/LeadCaptureModal";
import { safeFetchJson } from "@/lib/http/parse-api-response";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { Button, buttonClasses } from "@/components/ui/Button";

const PLAN_LABELS: Record<PlanInterestCode, string> = {
  DEMO: "Free 14-Day Trial / Live Guided Demo",
  STARTER_499: "Starter — ₹499/mo (Up to 100 Seats)",
  GROWTH_999: "Growth — ₹999/mo (Most Popular, Up to 300 Seats)",
  SCALE_1999: "Scale — ₹1,999/mo (Multi-Branch, Up to 1,000 Seats)",
  ENTERPRISE_CUSTOM: "Franchise / Custom Service Tier",
};

const VALID_PLANS = new Set<PlanInterestCode>([
  "DEMO",
  "STARTER_499",
  "GROWTH_999",
  "SCALE_1999",
  "ENTERPRISE_CUSTOM",
]);

function RequestDemoContent() {
  const searchParams = useSearchParams();
  const rawPlan = searchParams.get("plan") as PlanInterestCode | null;
  const defaultPlan: PlanInterestCode =
    rawPlan && VALID_PLANS.has(rawPlan) ? rawPlan : "DEMO";

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [libraryName, setLibraryName] = useState("");
  const [city, setCity] = useState("");
  const [seatCount, setSeatCount] = useState("51-150");
  const [planInterest, setPlanInterest] = useState<PlanInterestCode>(defaultPlan);
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedLeadId, setSubmittedLeadId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) {
      setError("Please enter a valid 10-digit WhatsApp or mobile number.");
      return;
    }
    if (libraryName.trim().length < 2) {
      setError("Please enter your study library or reading room name.");
      return;
    }
    if (city.trim().length < 2) {
      setError("Please enter your city.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await safeFetchJson<{
        success?: boolean;
        leadId?: string;
        error?: string;
      }>("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          libraryName: libraryName.trim(),
          city: city.trim(),
          phone: digits,
          seatCount,
          planInterest,
          notes: notes.trim(),
        }),
      });
      if (!result.ok || !result.data?.success) {
        setError(
          result.errorMessage || "Unable to submit request. Please try again."
        );
        return;
      }
      setSubmittedLeadId(result.data.leadId || "LD-CONFIRMED");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-page text-fg flex flex-col">
      <header className="sticky top-0 z-30 bg-surface border-b border-line">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 min-h-11">
            <div className="w-9 h-9 rounded-control bg-brand text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold text-fg tracking-tight">
                  StudySpace
                </span>
                <span className="text-overline font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-tag bg-accent-soft text-accent border border-accent/25">
                  OS
                </span>
              </div>
              <div className="text-caption text-fg-3">
                Guided Demo Request
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/start-trial"
              className={buttonClasses({ variant: "secondary", size: "md", className: "hidden sm:inline-flex" })}
            >
              Get Started
            </Link>
            <Link
              href="/login"
              className={buttonClasses({ variant: "ghost", size: "md" })}
            >
              Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {submittedLeadId ? (
          <div className="bg-surface rounded-card border border-line elevation-1 p-6 sm:p-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-card bg-ok-bg border border-ok/30 text-ok flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <span className="inline-flex items-center px-3 h-6 rounded-pill bg-ok-bg text-ok text-overline font-semibold font-mono tabular-nums">
                Reference ID: {submittedLeadId}
              </span>
              <h1 className="font-display text-page-title font-semibold tracking-tight text-fg">
                Demo Request Confirmed
              </h1>
              <p className="text-sm text-fg-2">
                Our onboarding specialist will message you on WhatsApp shortly to
                confirm your 15-minute live walkthrough.
              </p>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                href="/start-trial"
                className={buttonClasses({ variant: "primary", size: "lg" })}
              >
                <span>Or Create Workspace Now</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/"
                className={buttonClasses({ variant: "secondary", size: "lg" })}
              >
                Back to Website
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="text-center space-y-2">
              <div className="w-11 h-11 rounded-control bg-accent-soft text-brand flex items-center justify-center mx-auto">
                <CalendarClock className="w-5 h-5" />
              </div>
              <h1 className="font-display text-page-title sm:text-2xl font-semibold tracking-tight text-fg">
                Request a Guided Demo
              </h1>
              <p className="text-sm text-fg-2">
                15-minute live walkthrough with free Excel or paper register migration.
              </p>
            </div>

            <form
              onSubmit={handleSubmit}
              className="bg-surface rounded-card border border-line elevation-1 p-5 sm:p-7 space-y-4"
            >
              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-card bg-bad-bg border border-bad/30 flex items-center gap-2 text-secondary text-bad"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="demo-name"
                    className="block text-secondary font-semibold text-fg mb-1.5"
                  >
                    Your Name
                  </label>
                  <input
                    id="demo-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rajesh Deshmukh"
                    className="w-full min-h-11 lg:min-h-10 px-3.5 rounded-control border border-line-strong bg-surface text-base sm:text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent"
                  />
                </div>
                <div>
                  <label
                    htmlFor="demo-phone"
                    className="block text-secondary font-semibold text-fg mb-1.5"
                  >
                    WhatsApp / Mobile
                  </label>
                  <input
                    id="demo-phone"
                    type="tel"
                    inputMode="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full min-h-11 lg:min-h-10 px-3.5 rounded-control border border-line-strong bg-surface text-base sm:text-sm tabular-nums text-fg focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="demo-library"
                    className="block text-secondary font-semibold text-fg mb-1.5"
                  >
                    Library / Abhyasika Name
                  </label>
                  <input
                    id="demo-library"
                    type="text"
                    required
                    value={libraryName}
                    onChange={(e) => setLibraryName(e.target.value)}
                    placeholder="e.g. Sankalp Study Hall"
                    className="w-full min-h-11 lg:min-h-10 px-3.5 rounded-control border border-line-strong bg-surface text-base sm:text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent"
                  />
                </div>
                <div>
                  <label
                    htmlFor="demo-city"
                    className="block text-secondary font-semibold text-fg mb-1.5"
                  >
                    City
                  </label>
                  <input
                    id="demo-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Pune / Delhi / Jaipur"
                    className="w-full min-h-11 lg:min-h-10 px-3.5 rounded-control border border-line-strong bg-surface text-base sm:text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="demo-seats"
                    className="block text-secondary font-semibold text-fg mb-1.5"
                  >
                    Total Seat Capacity
                  </label>
                  <SelectDropdown
                    id="demo-seats"
                    fullWidth
                    value={seatCount}
                    onChange={(e) => setSeatCount(e.target.value)}
                    className="min-h-11 lg:min-h-10 text-base sm:text-sm"
                  >
                    <option value="1-50">1 to 50 seats</option>
                    <option value="51-150">51 to 150 seats</option>
                    <option value="151-350">151 to 350 seats</option>
                    <option value="350+">350+ seats / Multi-branch</option>
                  </SelectDropdown>
                </div>
                <div>
                  <label
                    htmlFor="demo-plan"
                    className="block text-secondary font-semibold text-fg mb-1.5"
                  >
                    Plan / Service Interest
                  </label>
                  <SelectDropdown
                    id="demo-plan"
                    fullWidth
                    value={planInterest}
                    onChange={(e) => setPlanInterest(e.target.value as PlanInterestCode)}
                    className="min-h-11 lg:min-h-10 text-base sm:text-sm"
                  >
                    {Object.entries(PLAN_LABELS).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </SelectDropdown>
                </div>
              </div>

              <div>
                <label
                  htmlFor="demo-notes"
                  className="block text-secondary font-semibold text-fg mb-1.5"
                >
                  Additional Service Needs (Optional)
                </label>
                <input
                  id="demo-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Excel data import, biometric hardware, multi-branch"
                  className="w-full min-h-11 lg:min-h-10 px-3.5 rounded-control border border-line-strong bg-surface text-base sm:text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent"
                />
              </div>

              <div className="sticky bottom-0 z-30 -mx-5 px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-surface/95 backdrop-blur-sm border-t border-line shadow-lift sm:static sm:mx-0 sm:px-0 sm:py-0 sm:pt-2 sm:bg-transparent sm:backdrop-blur-none sm:border-t-0 sm:shadow-none">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={isSubmitting}
                  className="w-full justify-center"
                >
                  <span>{isSubmitting ? "Submitting..." : "Request Guided Demo"}</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
              <div className="text-center">
                <Link
                  href="/start-trial"
                  className={buttonClasses({ variant: "link", size: "md" })}
                >
                  Want to start right away? Create your workspace
                </Link>
              </div>
            </form>

            <div className="flex items-center justify-center gap-2 text-secondary text-fg-2">
              <ShieldCheck className="w-4 h-4 text-brand" />
              <span>Your contact stays private | Free migration walkthrough</span>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function RequestDemoPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-page flex items-center justify-center text-sm text-fg-2">
          Loading demo request form...
        </div>
      }
    >
      <RequestDemoContent />
    </Suspense>
  );
}
