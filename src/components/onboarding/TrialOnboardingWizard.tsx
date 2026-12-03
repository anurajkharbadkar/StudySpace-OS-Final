"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import {
  LeadCaptureModal,
  type PlanInterestCode,
} from "@/components/landing/LeadCaptureModal";

interface TrialOnboardingWizardProps {
  initialPlan?: PlanInterestCode;
}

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
  { id: "OTHER", label: "Other", sub: "Custom schedule" },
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

function parseContact(raw: string): { email: string; phone: string; valid: boolean } {
  const trimmed = raw.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return { email: trimmed.toLowerCase(), phone: "", valid: true };
  }
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length >= 10 && digits.length <= 15) {
    return { email: "", phone: digits, valid: true };
  }
  return { email: "", phone: "", valid: false };
}

export function TrialOnboardingWizard({
  initialPlan = "DEMO",
}: TrialOnboardingWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [showDemoModal, setShowDemoModal] = useState(false);

  // Step 1: Owner Account & Library
  const [libraryName, setLibraryName] = useState("");
  const [city, setCity] = useState("");
  const [fullName, setFullName] = useState("");
  const [contact, setContact] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Step 2: Operational Setup
  const [seatCount, setSeatCount] = useState("51-150");
  const [shiftPattern, setShiftPattern] = useState<string>("3_SHIFTS");
  const [customShiftText, setCustomShiftText] = useState("");
  const [branchCount, setBranchCount] = useState<string>("1 Branch");
  const [currentSystem, setCurrentSystem] = useState<string>("Paper Register");

  // Step 3: Plan Selection (Last Page)
  const [planInterest, setPlanInterest] = useState<PlanInterestCode>(initialPlan);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewName = libraryName.trim() || "Your Study Library";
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
      setError("Please enter your city.");
      return false;
    }
    if (fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return false;
    }
    if (!parseContact(contact).valid) {
      setError("Please enter a valid 10-digit mobile number or email address.");
      return false;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return false;
    }
    return true;
  };

  const handleNextFromStep1 = () => {
    if (validateStep1()) setStep(2);
  };

  const handleNextFromStep2 = () => {
    if (shiftPattern === "OTHER" && customShiftText.trim().length < 2) {
      setError("Please specify your shift schedule.");
      return;
    }
    setError(null);
    setStep(3);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep1()) {
      setStep(1);
      return;
    }

    const parsedContact = parseContact(contact);
    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/signup-trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          libraryName: libraryName.trim(),
          city: city.trim(),
          email: parsedContact.email,
          phone: parsedContact.phone,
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
    } catch {
      setError("Network error while connecting. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const stepItems = [
    { num: 1 as const, label: "Account" },
    { num: 2 as const, label: "Setup" },
    { num: 3 as const, label: "Plan & Launch" },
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
                14-Day Free Trial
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
        <div className="space-y-6">
          {/* Title */}
          <div className="text-center space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0D2137]">
              Create your library workspace
            </h1>
            <p className="text-sm text-[#64748B]">
              14-day full access, zero credit card required.
            </p>
          </div>

          {/* Minimal Visual Step Indicator */}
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

            {/* STEP 1: Library + Owner Account Credentials */}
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="trial-full-name"
                      className="block text-xs font-semibold text-[#0D2137] mb-1.5"
                    >
                      Your Name (Owner)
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
                      htmlFor="trial-contact"
                      className="block text-xs font-semibold text-[#0D2137] mb-1.5"
                    >
                      Mobile / Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="trial-contact"
                        type="text"
                        value={contact}
                        onChange={(e) => setContact(e.target.value)}
                        placeholder="9876543210 or owner@library.com"
                        className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm text-[#0D2137] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A896]/25 focus:border-[#00A896]"
                      />
                    </div>
                  </div>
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
                    <button
                      type="button"
                      onClick={() => setShowDemoModal(true)}
                      className="min-h-[36px] text-xs font-semibold text-[#00A896] hover:text-[#008f80] transition-colors cursor-pointer"
                    >
                      Need a walkthrough first? Request Guided Demo
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: Operational Setup */}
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

                <div className="space-y-2.5">
                  <span className="block text-xs font-semibold text-[#0D2137]">
                    Daily Shift Schedule
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                  {shiftPattern === "OTHER" && (
                    <input
                      type="text"
                      aria-label="Custom shift schedule"
                      value={customShiftText}
                      onChange={(e) => setCustomShiftText(e.target.value)}
                      placeholder="Specify your shift timings (e.g. 4 shifts or flexible slots)"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm text-[#0D2137] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A896]/25 focus:border-[#00A896]"
                    />
                  )}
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
                    <span>Continue to Plan &amp; Launch</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: Plan Selection (Last Page for Payment Gateway Readiness) */}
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {PLAN_OPTIONS.map((plan) => {
                      const selected = planInterest === plan.code;
                      return (
                        <button
                          key={plan.code}
                          type="button"
                          onClick={() => setPlanInterest(plan.code)}
                          className={`min-h-[62px] p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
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

                <div className="p-3.5 rounded-xl bg-slate-50 border border-[#E2E8F0] text-xs text-[#475569] space-y-1">
                  <div className="font-semibold text-[#0D2137]">
                    Ready to launch: {previewName} ({previewCode})
                  </div>
                  <div>
                    Owner: <span className="font-medium">{fullName || "Owner"}</span> |{" "}
                    <span className="font-mono">{seatCount} seats</span> |{" "}
                    <span>{branchCount}</span>
                  </div>
                </div>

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
                        ? "Creating Workspace..."
                        : `Launch ${previewCode} Workspace`}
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
      </main>

      {/* Simple Guided Demo Popup Modal */}
      <LeadCaptureModal
        isOpen={showDemoModal}
        onClose={() => setShowDemoModal(false)}
        defaultPlan={planInterest}
      />
    </div>
  );
}
