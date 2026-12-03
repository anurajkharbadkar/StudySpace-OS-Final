"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Users,
  AlertTriangle,
} from "lucide-react";
import type { PlanInterestCode } from "@/components/landing/LeadCaptureModal";

interface TrialOnboardingWizardProps {
  initialPlan?: PlanInterestCode;
  initialMode?: "TRIAL" | "CALLBACK";
}

const POPULAR_CITIES = ["Pune", "Delhi", "Jaipur", "Patna", "Hyderabad", "Bengaluru"];

const CAPACITY_OPTIONS = [
  { id: "1-50", label: "Compact Hall", range: "1 to 50 seats", previewSeats: 12 },
  { id: "51-150", label: "Standard Library", range: "51 to 150 seats", previewSeats: 18, badge: "Popular" },
  { id: "151-300", label: "Multi-Hall Center", range: "151 to 300 seats", previewSeats: 24 },
  { id: "300+", label: "Large / Franchise", range: "300+ seats", previewSeats: 24 },
] as const;

const PLAN_OPTIONS: Array<{
  code: PlanInterestCode;
  name: string;
  price: string;
  caption: string;
  badge?: string;
}> = [
  {
    code: "DEMO",
    name: "14-Day Full Trial",
    price: "₹0 today",
    caption: "Explore every feature before picking a plan",
    badge: "Recommended",
  },
  {
    code: "STARTER_499",
    name: "Starter",
    price: "₹499/mo",
    caption: "Up to 100 seats, single branch",
  },
  {
    code: "GROWTH_999",
    name: "Growth",
    price: "₹999/mo",
    caption: "Up to 300 seats, WhatsApp & reports",
    badge: "Most Popular",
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
    caption: "Franchise groups & custom onboarding",
  },
];

const QUICK_NOTES = [
  "Migrating from Excel / register",
  "Need WhatsApp fee reminders",
  "Multiple shifts (Morning/Evening)",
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

  const [libraryName, setLibraryName] = useState("");
  const [city, setCity] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");

  const [seatCount, setSeatCount] = useState("51-150");
  const [planInterest, setPlanInterest] = useState<PlanInterestCode>(initialPlan);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [notes, setNotes] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedLeadId, setSubmittedLeadId] = useState<string | null>(null);

  const previewName = libraryName.trim() || "Sankalp Study Hall";
  const previewCity = city.trim() || "Pune";
  const previewCode = useMemo(() => deriveLibraryCode(previewName), [previewName]);
  const activeCapacity = useMemo(
    () => CAPACITY_OPTIONS.find((c) => c.id === seatCount) || CAPACITY_OPTIONS[1],
    [seatCount]
  );
  const activePlan = useMemo(
    () => PLAN_OPTIONS.find((p) => p.code === planInterest) || PLAN_OPTIONS[0],
    [planInterest]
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
      setError("Network error while connecting. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0D2137] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-[#E2E8F0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 min-h-[44px]">
            <div className="w-9 h-9 rounded-xl bg-[#0D2137] text-white flex items-center justify-center font-bold text-sm tracking-tight">
              SS
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold text-[#0D2137] tracking-tight">
                StudySpace OS
              </div>
              <div className="text-[11px] font-medium text-[#64748B]">
                14-Day Free Trial Setup
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/login"
              className="inline-flex items-center justify-center min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-[#0D2137] transition-colors"
            >
              Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {submittedLeadId ? (
          <div className="max-w-xl mx-auto bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-6 sm:p-8 text-center space-y-5">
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
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left Column: 3-Step Interactive Wizard */}
            <div className="lg:col-span-7 space-y-5">
              {/* Header + Mode Switcher */}
              <div className="space-y-3">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 text-[#008F80] border border-teal-200 text-xs font-semibold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Setup in 60 seconds, zero credit card required</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0D2137]">
                  Launch your reading room workspace
                </h1>
                <p className="text-sm text-[#64748B]">
                  Answer 3 quick steps to preview your live seat map and open your library desk.
                </p>

                {/* Mode Switcher */}
                <div
                  role="tablist"
                  aria-label="Onboarding mode"
                  className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 border border-[#E2E8F0] gap-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "TRIAL"}
                    onClick={() => {
                      setMode("TRIAL");
                      setError(null);
                    }}
                    className={`min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                      mode === "TRIAL"
                        ? "bg-white text-[#0D2137] shadow-sm border border-[#E2E8F0]"
                        : "text-[#64748B] hover:text-[#0D2137]"
                    }`}
                  >
                    <Sparkles className="w-4 h-4 text-[#00A896]" />
                    <span>Instant Free Trial</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "CALLBACK"}
                    onClick={() => {
                      setMode("CALLBACK");
                      setError(null);
                    }}
                    className={`min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                      mode === "CALLBACK"
                        ? "bg-white text-[#0D2137] shadow-sm border border-[#E2E8F0]"
                        : "text-[#64748B] hover:text-[#0D2137]"
                    }`}
                  >
                    <CalendarClock className="w-4 h-4 text-[#0D2137]" />
                    <span>Request Guided Demo</span>
                  </button>
                </div>
              </div>

              {/* 3-Step Progress Bar */}
              <nav aria-label="Onboarding steps" className="grid grid-cols-3 gap-2">
                {[
                  { num: 1 as const, label: "1. Library" },
                  { num: 2 as const, label: "2. Capacity" },
                  {
                    num: 3 as const,
                    label: mode === "TRIAL" ? "3. Launch" : "3. Confirm",
                  },
                ].map((item) => {
                  const isActive = step === item.num;
                  const isDone = step > item.num;
                  return (
                    <button
                      key={item.num}
                      type="button"
                      onClick={() => {
                        if (item.num < step || (item.num === 2 && validateStep1())) {
                          setStep(item.num);
                        }
                      }}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        isActive
                          ? "bg-white border-[#00A896] text-[#0D2137] shadow-xs"
                          : isDone
                          ? "bg-teal-50/70 border-teal-200 text-[#008F80]"
                          : "bg-white/60 border-[#E2E8F0] text-[#64748B]"
                      }`}
                    >
                      <span className="text-xs font-semibold truncate">{item.label}</span>
                      {isDone && <Check className="w-3.5 h-3.5 shrink-0 text-[#00A896]" />}
                    </button>
                  );
                })}
              </nav>

              {/* Form Card */}
              <form
                onSubmit={handleSubmit}
                className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-5 sm:p-6 space-y-5"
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

                {step === 1 && (
                  <div className="space-y-4">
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
                      <div className="flex flex-wrap gap-1.5 mt-2">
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

                    <div className="pt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={handleNextFromStep1}
                        className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>Continue to Size & Plan</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-5">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-[#0D2137]">
                          Total Seat Capacity
                        </span>
                        <span className="text-xs text-[#64748B]">
                          We pre-configure your floor map
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {CAPACITY_OPTIONS.map((cap) => {
                          const selected = seatCount === cap.id;
                          return (
                            <button
                              key={cap.id}
                              type="button"
                              onClick={() => setSeatCount(cap.id)}
                              className={`min-h-[60px] p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                selected
                                  ? "border-[#00A896] bg-teal-50/50 ring-2 ring-[#00A896]/15"
                                  : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1]"
                              }`}
                            >
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold text-[#0D2137]">
                                    {cap.label}
                                  </span>
                                  {"badge" in cap && cap.badge && (
                                    <span className="px-1.5 py-0.5 rounded bg-teal-100 text-[#008F80] text-[11px] font-semibold">
                                      {cap.badge}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-[#64748B] font-mono tabular-nums mt-0.5">
                                  {cap.range}
                                </div>
                              </div>
                              <Users
                                className={`w-4 h-4 shrink-0 ${
                                  selected ? "text-[#00A896]" : "text-slate-400"
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="trial-plan-select"
                        className="block text-xs font-semibold text-[#0D2137] mb-2"
                      >
                        Plan / Service Interest
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {PLAN_OPTIONS.map((plan) => {
                          const selected = planInterest === plan.code;
                          return (
                            <button
                              key={plan.code}
                              type="button"
                              onClick={() => setPlanInterest(plan.code)}
                              className={`min-h-[64px] p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                                selected
                                  ? "border-[#00A896] bg-teal-50/50 ring-2 ring-[#00A896]/15"
                                  : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1]"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 w-full">
                                <span className="text-sm font-semibold text-[#0D2137]">
                                  {plan.name}
                                </span>
                                <span className="text-xs font-bold font-mono tabular-nums text-[#008F80]">
                                  {plan.price}
                                </span>
                              </div>
                              <span className="text-xs text-[#64748B] mt-1">
                                {plan.caption}
                              </span>
                            </button>
                          );
                        })}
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
                        <span>
                          {mode === "TRIAL" ? "Continue to Owner Login" : "Continue to Confirm"}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div className="space-y-4">
                    {mode === "TRIAL" ? (
                      <>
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
                          <p
                            className={`text-xs mt-1.5 ${
                              password.length >= 8 ? "text-emerald-700 font-medium" : "text-[#64748B]"
                            }`}
                          >
                            {password.length >= 8
                              ? "Password length looks good (8+ characters)."
                              : "Use at least 8 characters for your owner account."}
                          </p>
                        </div>

                        <div className="p-3.5 rounded-xl bg-slate-50 border border-[#E2E8F0] space-y-1 text-xs text-[#475569]">
                          <div className="font-semibold text-[#0D2137]">
                            Ready to provision: {previewName} ({previewCode})
                          </div>
                          <div>
                            Plan: <span className="font-medium">{activePlan.name}</span> | Capacity:{" "}
                            <span className="font-mono">{activeCapacity.range}</span>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <label
                            htmlFor="trial-notes"
                            className="block text-xs font-semibold text-[#0D2137] mb-1.5"
                          >
                            Setup & Migration Notes (Optional)
                          </label>
                          <textarea
                            id="trial-notes"
                            rows={3}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Tell us about your shifts, Excel register migration, or branches..."
                            className="w-full p-3.5 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm text-[#0D2137] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A896]/25 focus:border-[#00A896]"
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
                      </>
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
                            ? "Launch My Library Now"
                            : "Book Free Setup & Trial"}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </form>
            </div>

            {/* Right Column: Live Interactive Workspace Preview */}
            <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                <div className="px-4 py-3 bg-[#0D2137] text-white flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="px-2 py-0.5 rounded-md bg-white/15 text-xs font-mono font-bold tracking-wider shrink-0">
                      {previewCode}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{previewName}</div>
                      <div className="text-[11px] text-slate-300 truncate">
                        {previewCity} | {activeCapacity.range}
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 text-[11px] font-semibold shrink-0">
                    Live Preview
                  </span>
                </div>

                <div className="p-4 space-y-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#0D2137]">
                      Floor Map Preview
                    </span>
                    <span className="text-[#64748B] font-mono tabular-nums">
                      {activePlan.name} ({activePlan.price})
                    </span>
                  </div>

                  <div className="grid grid-cols-6 gap-1.5">
                    {Array.from({ length: activeCapacity.previewSeats }).map((_, idx) => {
                      const seatNum = `S-${String(idx + 1).padStart(2, "0")}`;
                      const isOccupied = idx % 3 === 0 || idx % 5 === 0;
                      const isExpiring = idx === 4 || idx === 11;
                      return (
                        <div
                          key={seatNum}
                          className={`h-9 rounded-lg border text-[11px] font-mono tabular-nums font-semibold flex items-center justify-center ${
                            isExpiring
                              ? "bg-amber-50 border-amber-200 text-amber-800"
                              : isOccupied
                              ? "bg-teal-50 border-teal-200 text-[#008F80]"
                              : "bg-slate-50 border-[#E2E8F0] text-[#64748B]"
                          }`}
                        >
                          {seatNum}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[#64748B] border-t border-[#E2E8F0]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#00A896]" />
                      Active
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-amber-500" />
                      Expiring
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-slate-300" />
                      Available
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-2.5 text-xs text-[#475569]">
                <div className="flex items-center gap-2 font-semibold text-[#0D2137]">
                  <ShieldCheck className="w-4 h-4 text-[#00A896]" />
                  <span>Included in your 14-day trial</span>
                </div>
                <ul className="space-y-1.5 pl-6 list-disc">
                  <li>Multi-shift seat grid with zero double-booking</li>
                  <li>Instant ₹ UPI &amp; cash receipt numbering ({previewCode}-0001)</li>
                  <li>Free Excel or register migration support</li>
                </ul>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
