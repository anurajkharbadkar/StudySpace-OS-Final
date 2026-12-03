"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";
import type { PlanInterestCode } from "@/components/landing/LeadCaptureModal";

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
      const res = await fetch("/api/leads", {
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
      const data = (await res.json()) as {
        success?: boolean;
        leadId?: string;
        error?: string;
      };
      if (!res.ok || !data.success) {
        setError(data.error || "Unable to submit request. Please try again.");
        return;
      }
      setSubmittedLeadId(data.leadId || "LD-CONFIRMED");
    } catch {
      setError("Network error while submitting. Please check your connection and retry.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0D2137] flex flex-col">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-[#E2E8F0]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 min-h-[44px]">
            <div className="w-9 h-9 rounded-xl bg-[#0D2137] text-white flex items-center justify-center font-bold text-sm tracking-tight">
              SS
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold text-[#0D2137] tracking-tight">
                StudySpace OS
              </div>
              <div className="text-[11px] font-medium text-[#64748B]">
                Guided Demo Request
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/start-trial"
              className="hidden sm:inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              Start Free Trial
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl border border-[#CBD5E1] bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-[#0D2137] transition-colors"
            >
              Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {submittedLeadId ? (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-6 sm:p-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200 font-mono tabular-nums">
                Reference ID: {submittedLeadId}
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-[#0D2137]">
                Demo Request Confirmed
              </h1>
              <p className="text-sm text-[#64748B]">
                Our onboarding specialist will message you on WhatsApp shortly to
                confirm your 15-minute live walkthrough.
              </p>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                href="/start-trial"
                className="min-h-[44px] px-5 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2"
              >
                <span>Or Launch Instant 14-Day Trial</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/"
                className="min-h-[44px] px-5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-slate-50 text-[#0D2137] text-sm font-semibold transition-colors inline-flex items-center justify-center"
              >
                Back to Website
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="text-center space-y-2">
              <div className="w-11 h-11 rounded-xl bg-[#E6F7F5] text-[#00A896] flex items-center justify-center mx-auto">
                <CalendarClock className="w-5 h-5" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0D2137]">
                Request a Guided Demo
              </h1>
              <p className="text-sm text-[#64748B]">
                15-minute live walkthrough with free Excel or paper register migration.
              </p>
            </div>

            <form
              onSubmit={handleSubmit}
              className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-5 sm:p-7 space-y-4"
            >
              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-center gap-2 text-xs text-red-700"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="demo-name"
                    className="block text-xs font-semibold text-[#0D2137] mb-1.5"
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
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm text-[#0D2137] focus:outline-none focus:ring-2 focus:ring-[#00A896]/25 focus:border-[#00A896]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="demo-phone"
                    className="block text-xs font-semibold text-[#0D2137] mb-1.5"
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
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm font-mono tabular-nums text-[#0D2137] focus:outline-none focus:ring-2 focus:ring-[#00A896]/25 focus:border-[#00A896]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="demo-library"
                    className="block text-xs font-semibold text-[#0D2137] mb-1.5"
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
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm text-[#0D2137] focus:outline-none focus:ring-2 focus:ring-[#00A896]/25 focus:border-[#00A896]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="demo-city"
                    className="block text-xs font-semibold text-[#0D2137] mb-1.5"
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
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm text-[#0D2137] focus:outline-none focus:ring-2 focus:ring-[#00A896]/25 focus:border-[#00A896]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="demo-seats"
                    className="block text-xs font-semibold text-[#0D2137] mb-1.5"
                  >
                    Total Seat Capacity
                  </label>
                  <select
                    id="demo-seats"
                    value={seatCount}
                    onChange={(e) => setSeatCount(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm text-[#0D2137] focus:outline-none focus:ring-2 focus:ring-[#00A896]/25 focus:border-[#00A896]"
                  >
                    <option value="1-50">1 to 50 seats</option>
                    <option value="51-150">51 to 150 seats</option>
                    <option value="151-350">151 to 350 seats</option>
                    <option value="350+">350+ seats / Multi-branch</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="demo-plan"
                    className="block text-xs font-semibold text-[#0D2137] mb-1.5"
                  >
                    Plan / Service Interest
                  </label>
                  <select
                    id="demo-plan"
                    value={planInterest}
                    onChange={(e) => setPlanInterest(e.target.value as PlanInterestCode)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm text-[#0D2137] focus:outline-none focus:ring-2 focus:ring-[#00A896]/25 focus:border-[#00A896]"
                  >
                    {Object.entries(PLAN_LABELS).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="demo-notes"
                  className="block text-xs font-semibold text-[#0D2137] mb-1.5"
                >
                  Additional Service Needs (Optional)
                </label>
                <input
                  id="demo-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Excel data import, biometric hardware, multi-branch"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm text-[#0D2137] focus:outline-none focus:ring-2 focus:ring-[#00A896]/25 focus:border-[#00A896]"
                />
              </div>

              <div className="pt-2 space-y-3">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[44px] px-6 rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>{isSubmitting ? "Submitting..." : "Request Guided Demo"}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="text-center">
                  <Link
                    href="/start-trial"
                    className="inline-flex items-center justify-center min-h-[36px] text-xs font-semibold text-[#00A896] hover:text-[#008f80] transition-colors"
                  >
                    Want to start right away? Launch 14-Day Free Trial
                  </Link>
                </div>
              </div>
            </form>

            <div className="flex items-center justify-center gap-2 text-xs text-[#64748B]">
              <ShieldCheck className="w-4 h-4 text-[#00A896]" />
              <span>No credit card required | Your contact stays private</span>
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
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-sm text-[#64748B]">
          Loading demo request form...
        </div>
      }
    >
      <RequestDemoContent />
    </Suspense>
  );
}
