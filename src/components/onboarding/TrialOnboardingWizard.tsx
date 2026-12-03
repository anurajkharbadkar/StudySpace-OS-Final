"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { PlanInterestCode } from "@/components/landing/LeadCaptureModal";

interface TrialOnboardingWizardProps {
  initialPlan?: PlanInterestCode;
  initialMode?: "TRIAL" | "CALLBACK";
}

const POPULAR_CITIES = ["Pune", "Delhi", "Jaipur", "Patna", "Hyderabad", "Bengaluru"];

const CAPACITY_OPTIONS = [
  { id: "1-50", label: "1 to 50", sub: "Compact" },
  { id: "51-150", label: "51 to 150", sub: "Popular" },
  { id: "151-300", label: "151 to 300", sub: "Multi-hall" },
  { id: "300+", label: "300+", sub: "Franchise" },
] as const;

const SHIFT_OPTIONS = [
  { id: "2_SHIFTS", label: "2 Shifts", sub: "Morning + Evening" },
  { id: "3_SHIFTS", label: "3 Shifts", sub: "M / A / Evening" },
  { id: "24X7", label: "24x7 Open", sub: "Full-day access" },
] as const;

const BRANCH_OPTIONS = ["1 Branch", "2-3 Branches", "4+ Branches"] as const;

const CURRENT_SYSTEM_OPTIONS = [
  "Paper Register",
  "Excel / Sheets",
  "Other Software",
  "Starting Fresh",
] as const;

const PLAN_OPTIONS: Array<{
  code: PlanInterestCode;
  name: string;
  price: string;
  caption: string;
}> = [
  {
    code: "DEMO",
    name: "14-Day Free Trial",
    price: "₹0 today",
    caption: "Full access, decide later",
  },
  {
    code: "STARTER_499",
    name: "Starter",
    price: "₹499/mo",
    caption: "Up to 100 seats",
  },
  {
    code: "GROWTH_999",
    name: "Growth",
    price: "₹999/mo",
    caption: "Up to 300 seats + WhatsApp",
  },
  {
    code: "SCALE_1999",
    name: "Scale",
    price: "₹1,999/mo",
    caption: "Up to 1,000 seats, multi-branch",
  },
  {
    code: "ENTERPRISE_CUSTOM",
    name: "Enterprise",
    price: "Custom",
    caption: "Franchise & custom SLA",
  },
];

const QUICK_NOTES = [
  "Migrating from Excel / register",
  "Need WhatsApp fee reminders",
  "Multi-branch setup",
];

function deriveLibraryCode(libraryName: string): string {
  const letters = libraryName
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, "")
    .trim();
  const words = letters.split(/\s+/).filter(Boolean);
  if (words.length >= 3) {
    return `${words[0][0]}${words[1][0]}${words[2][0]}`.slice(0, 4);
  }
  const compact = letters.replace(/\s+/g, "");
  return (compact.slice(0, 3) || "LIB").padEnd(3, "X");
}

export function TrialOnboardingWizard({
  initialPlan = "DEMO",
  initialMode = "TRIAL",
}: TrialOnboardingWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [mode, setMode] = useState<"TRIAL" | "CALLBACK">(initialMode);

  // Step 1: Library & Contact
  const [libraryName, setLibraryName] = useState("");
  const [city, setCity] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");

  // Step 2: Operational Setup (3 compact details)
  const [seatCount, setSeatCount] = useState("51-150");
  const [shiftPattern, setShiftPattern] = useState<string>("3_SHIFTS");
  const [branchCount, setBranchCount] = useState<string>("1 Branch");
  const [currentSystem, setCurrentSystem] = useState<string>("Paper Register");

  // Step 3: Plan + Owner Login / Demo Confirm
  const [planInterest, setPlanInterest] = useState<PlanInterestCode>(initialPlan);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [notes, setNotes] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedLeadId, setSubmittedLeadId] = useState<string | null>(null);

  const previewName = libraryName.trim() || "Your Study Library";
  const previewCity = city.trim() || "Your City";
  const previewCode = useMemo(
    () => deriveLibraryCode(libraryName.trim() || "StudySpace"),
    [libraryName]
  );

  const validateStep1 = (): boolean => {
    setError(null);
    if (libraryName.trim().length < 2) {
      setError("Please enter your study library or reading room name.");
      return false;
    }
    if (city.trim().length < 2) {
      setError("Please enter or tap your city.");
      return false;
    }
    if (fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return false;
    }
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) {
      setError("Please enter a valid 10-digit WhatsApp or mobile number.");
      return false;
    }
    return true;
  };

  const handleNextFromStep1 = () => {
    if (validateStep1()) setStep(2);
  };

  const handleNextFromStep2 = () => {
    setError(null);
    setStep(3);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep1()) {
      setStep(1);
      return;
    }

    const digits = phone.replace(/\D/g, "");

    if (mode === "TRIAL") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError("Please enter a valid email address for your owner login.");
        return;
      }
      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }
    }

    setIsSubmitting(true);
    setError(null);
    try {
      if (mode === "TRIAL") {
        const res = await fetch("/api/auth/signup-trial", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: fullName.trim(),
            libraryName: libraryName.trim(),
            city: city.trim(),
            email: email.trim(),
            phone: digits,
            password,
            seatCount,
            planInterest,
          }),
        });
        const data = (await res.json()) as {
          success?: boolean;
          redirectTo?: string;
          error?: string;
        };
        if (!res.ok || !data.success) {
          setError(data.error || "Unable to launch free trial. Please try again.");
          return;
        }
        if (typeof window !== "undefined") {
          window.location.assign(data.redirectTo || "/dashboard");
        }
        return;
      }

      const setupSummary = `Shifts: ${shiftPattern} | Branches: ${branchCount} | Current: ${currentSystem}`;
      const combinedNotes = notes.trim()
        ? `${notes.trim()} (${setupSummary})`
        : setupSummary;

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
          notes: combinedNotes,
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
      setError("Network error while connecting. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const stepItems = [
    { num: 1 as const, label: "Library" },
    { num: 2 as const, label: "Setup" },
    { num: 3 as const, label: mode === "TRIAL" ? "Plan & Launch" : "Plan & Demo" },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0D2137] flex flex-col">
      {/* Top Bar */}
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
                {mode === "TRIAL" ? "14-Day Free Trial" : "Guided Demo Request"}
              </div>
            </div>
          </Link>

          <Link
            href="/login"
            className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl border border-[#CBD5E1] bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-[#0D2137] transition-colors"
          >
            Sign In
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {submittedLeadId ? (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-6 sm:p-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200 font-mono tabular-nums">
                Reference ID: {submittedLeadId}
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-[#0D2137]">
                Guided Demo Confirmed
              </h1>
              <p className="text-sm text-[#64748B]">
                Our onboarding specialist will reach out on WhatsApp for{" "}
                <span className="font-semibold text-[#0D2137]">{previewName}</span>{" "}
                ({previewCity}) within 15 minutes during business hours.
              </p>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={() => {
                  setSubmittedLeadId(null);
                  setMode("TRIAL");
                  setStep(3);
                }}
                className="min-h-[44px] px-5 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Launch Instant Workspace Now</span>
              </button>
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
            {/* Title */}
            <div className="text-center space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0D2137]">
                {mode === "TRIAL"
                  ? "Launch your reading room workspace"
                  : "Book a 15-minute guided walkthrough"}
              </h1>
              <p className="text-sm text-[#64748B]">
                {mode === "TRIAL"
                  ? "14-day full access, zero credit card required."
                  : "See how StudySpace OS handles shifts, seats, and fee receipts."}
              </p>
            </div>

            {/* Minimal Visual Step Indicator (Not heavy buttons) */}
            <nav
              aria-label="Onboarding progress"
              className="flex items-center justify-between max-w-md mx-auto px-2"
            >
              {stepItems.map((item, idx) => {
                const isActive = step === item.num;
                const isDone = step > item.num;
                return (
                  <React.Fragment key={item.num}>
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-6 h-6 rounded-full text-xs font-bold font-mono tabular-nums flex items-center justify-center transition-colors ${
                          isDone
                            ? "bg-[#00A896] text-white"
                            : isActive
                            ? "bg-[#0D2137] text-white ring-4 ring-[#0D2137]/10"
                            : "bg-slate-200 text-[#64748B]"
                        }`}
                      >
                        {isDone ? <Check className="w-3.5 h-3.5" /> : item.num}
                      </span>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${
                          isActive
                            ? "text-[#0D2137]"
                            : isDone
                            ? "text-[#008F80]"
                            : "text-[#64748B]"
                        }`}
                      >
                        {item.label}
                      </span>
                    </div>
                    {idx < stepItems.length - 1 && (
                      <div
                        className={`flex-1 h-0.5 mx-3 rounded-full transition-colors ${
                          step > item.num ? "bg-[#00A896]" : "bg-slate-200"
                        }`}
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </nav>

            {/* Main Form Card */}
            <form
              onSubmit={handleSubmit}
              className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-5 sm:p-7 space-y-5"
            >
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* STEP 1: Library & Contact */}
              {step === 1 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="trial-library-name"
                        className="block text-xs font-semibold text-[#0D2137] mb-1.5"
                      >
                        Library / Abhyasika Name
                      </label>
                      <div className="relative">
                        <Building2 className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="trial-library-name"
                          type="text"
                          value={libraryName}
                          onChange={(e) => setLibraryName(e.target.value)}
                          placeholder="e.g. Sankalp Study Hall"
                          className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm text-[#0D2137] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A896]/25 focus:border-[#00A896]"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="trial-city"
                        className="block text-xs font-semibold text-[#0D2137] mb-1.5"
                      >
                        City
                      </label>
                      <div className="relative">
                        <MapPin className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="trial-city"
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="e.g. Pune / Delhi / Jaipur"
                          className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm text-[#0D2137] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A896]/25 focus:border-[#00A896]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Quick City Chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {POPULAR_CITIES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCity(c)}
                        className={`min-h-[44px] px-3.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                          city.trim().toLowerCase() === c.toLowerCase()
                            ? "bg-[#0D2137] text-white border-[#0D2137]"
                            : "bg-slate-50 text-[#475569] border-[#E2E8F0] hover:border-[#CBD5E1]"
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="trial-full-name"
                        className="block text-xs font-semibold text-[#0D2137] mb-1.5"
                      >
                        Your Name
                      </label>
                      <input
                        id="trial-full-name"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Rajesh Deshmukh"
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm text-[#0D2137] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A896]/25 focus:border-[#00A896]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="trial-phone"
                        className="block text-xs font-semibold text-[#0D2137] mb-1.5"
                      >
                        WhatsApp / Mobile
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="trial-phone"
                          type="tel"
                          inputMode="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="9876543210"
                          className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm font-mono tabular-nums text-[#0D2137] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A896]/25 focus:border-[#00A896]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 space-y-3">
                    <button
                      type="button"
                      onClick={handleNextFromStep1}
                      className="w-full min-h-[44px] px-6 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Continue to Library Setup</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <div className="text-center">
                      {mode === "TRIAL" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setMode("CALLBACK");
                            setError(null);
                          }}
                          className="min-h-[36px] text-xs font-semibold text-[#00A896] hover:text-[#008f80] transition-colors cursor-pointer"
                        >
                          Need a walkthrough first? Request Guided Demo
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setMode("TRIAL");
                            setError(null);
                          }}
                          className="min-h-[36px] text-xs font-semibold text-[#00A896] hover:text-[#008f80] transition-colors cursor-pointer"
                        >
                          Want instant access? Switch to 14-Day Free Trial
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: Operational Setup (Side-by-side / Grid, not stacked) */}
              {step === 2 && (
                <div className="space-y-5">
                  <div>
                    <span className="block text-xs font-semibold text-[#0D2137] mb-2">
                      Total Seat Capacity
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {CAPACITY_OPTIONS.map((cap) => {
                        const selected = seatCount === cap.id;
                        return (
                          <button
                            key={cap.id}
                            type="button"
                            onClick={() => setSeatCount(cap.id)}
                            className={`min-h-[56px] p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                              selected
                                ? "border-[#00A896] bg-teal-50/60 ring-2 ring-[#00A896]/15"
                                : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1]"
                            }`}
                          >
                            <div className="text-xs font-bold font-mono tabular-nums text-[#0D2137]">
                              {cap.label}
                            </div>
                            <div className="text-[11px] text-[#64748B]">{cap.sub}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-[#0D2137] mb-2">
                      Daily Shift Schedule
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {SHIFT_OPTIONS.map((shift) => {
                        const selected = shiftPattern === shift.id;
                        return (
                          <button
                            key={shift.id}
                            type="button"
                            onClick={() => setShiftPattern(shift.id)}
                            className={`min-h-[54px] p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                              selected
                                ? "border-[#00A896] bg-teal-50/60 ring-2 ring-[#00A896]/15"
                                : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1]"
                            }`}
                          >
                            <div className="text-xs font-bold text-[#0D2137]">
                              {shift.label}
                            </div>
                            <div className="text-[11px] text-[#64748B]">{shift.sub}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <span className="block text-xs font-semibold text-[#0D2137] mb-2">
                        Branches
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {BRANCH_OPTIONS.map((branch) => {
                          const selected = branchCount === branch;
                          return (
                            <button
                              key={branch}
                              type="button"
                              onClick={() => setBranchCount(branch)}
                              className={`min-h-[44px] px-2 rounded-xl border text-[11px] font-semibold transition-all cursor-pointer ${
                                selected
                                  ? "border-[#00A896] bg-teal-50/60 text-[#0D2137]"
                                  : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1]"
                              }`}
                            >
                              {branch}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-semibold text-[#0D2137] mb-2">
                        Current Workflow
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {CURRENT_SYSTEM_OPTIONS.map((sys) => {
                          const selected = currentSystem === sys;
                          return (
                            <button
                              key={sys}
                              type="button"
                              onClick={() => setCurrentSystem(sys)}
                              className={`min-h-[44px] px-2 rounded-xl border text-[11px] font-semibold transition-all cursor-pointer ${
                                selected
                                  ? "border-[#00A896] bg-teal-50/60 text-[#0D2137]"
                                  : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1]"
                              }`}
                            >
                              {sys}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 flex flex-col-reverse sm:flex-row justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="min-h-[44px] px-4 rounded-xl border border-[#CBD5E1] bg-white hover:bg-slate-50 text-sm font-semibold text-[#0D2137] inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleNextFromStep2}
                      className="min-h-[44px] px-6 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Continue to Plan &amp; {mode === "TRIAL" ? "Launch" : "Confirm"}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: Plan Selection (Last Page for Future Payment Gateway) + Owner Login / Demo Confirm */}
              {step === 3 && (
                <div className="space-y-5">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-[#0D2137]">
                        Select Your Plan
                      </span>
                      <span className="text-[11px] text-[#64748B]">
                        14-day trial free, upgrade anytime
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {PLAN_OPTIONS.map((plan) => {
                        const selected = planInterest === plan.code;
                        return (
                          <button
                            key={plan.code}
                            type="button"
                            onClick={() => setPlanInterest(plan.code)}
                            className={`min-h-[58px] p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                              selected
                                ? "border-[#00A896] bg-teal-50/60 ring-2 ring-[#00A896]/15"
                                : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1]"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-semibold text-[#0D2137]">
                                {plan.name}
                              </div>
                              <div className="text-[11px] text-[#64748B] truncate">
                                {plan.caption}
                              </div>
                            </div>
                            <span className="text-xs font-bold font-mono tabular-nums text-[#008F80] shrink-0">
                              {plan.price}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {mode === "TRIAL" ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E2E8F0]">
                      <div>
                        <label
                          htmlFor="trial-email"
                          className="block text-xs font-semibold text-[#0D2137] mb-1.5"
                        >
                          Owner Email
                        </label>
                        <input
                          id="trial-email"
                          type="email"
                          inputMode="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="owner@yourlibrary.com"
                          className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm text-[#0D2137] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A896]/25 focus:border-[#00A896]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="trial-password"
                          className="block text-xs font-semibold text-[#0D2137] mb-1.5"
                        >
                          Create Password
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="trial-password"
                            type={showPassword ? "text" : "password"}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Min 8 characters"
                            className="w-full min-h-[44px] pl-10 pr-11 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm text-[#0D2137] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A896]/25 focus:border-[#00A896]"
                          />
                          <button
                            type="button"
                            aria-label={showPassword ? "Hide password" : "Show password"}
                            onClick={() => setShowPassword((prev) => !prev)}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#0D2137] cursor-pointer"
                          >
                            {showPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-2 border-t border-[#E2E8F0]">
                      <label
                        htmlFor="trial-notes"
                        className="block text-xs font-semibold text-[#0D2137] mb-1.5"
                      >
                        Setup &amp; Migration Notes (Optional)
                      </label>
                      <textarea
                        id="trial-notes"
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Anything specific you want us to cover on the call..."
                        className="w-full p-3 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm text-[#0D2137] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A896]/25 focus:border-[#00A896]"
                      />
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {QUICK_NOTES.map((snippet) => (
                          <button
                            key={snippet}
                            type="button"
                            onClick={() =>
                              setNotes((prev) =>
                                prev.trim() ? `${prev.trim()}; ${snippet}` : snippet
                              )
                            }
                            className="min-h-[44px] px-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-[#E2E8F0] text-xs font-medium text-[#475569] cursor-pointer"
                          >
                            + {snippet}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-2 flex flex-col-reverse sm:flex-row justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="min-h-[44px] px-4 rounded-xl border border-[#CBD5E1] bg-white hover:bg-slate-50 text-sm font-semibold text-[#0D2137] inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="min-h-[44px] px-6 rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-60 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>
                        {isSubmitting
                          ? mode === "TRIAL"
                            ? "Creating Workspace..."
                            : "Submitting..."
                          : mode === "TRIAL"
                          ? `Launch ${previewCode} Workspace`
                          : "Book Free Setup & Demo"}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </form>

            {/* Subtle Footer Trust Strip */}
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[#64748B]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#00A896]" />
                14-day full access
              </span>
              <span>No credit card required</span>
              <span>Free Excel/Register migration</span>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
