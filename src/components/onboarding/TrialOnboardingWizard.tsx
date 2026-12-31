"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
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
  Mail,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { load } from "@cashfreepayments/cashfree-js";
import { type PlanInterestCode } from "@/components/landing/LeadCaptureModal";
import { safeFetchJson } from "@/lib/http/parse-api-response";
import { BrandMark } from "@/components/ui/BrandMark";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { ExtraSeatSliderControl } from "@/components/subscription/ExtraSeatSliderControl";
import {
  SAAS_PLANS,
  calculateExtraSeatsMonthlyPaise,
  computeCheckoutOrderBreakdown,
  getBillingCycleMonths,
  getBillingCycleShortSuffix,
  getPlanMonthlyEquivalentPaise,
  getSaasPlanByTier,
  getStarterModulesForTier,
  mapPlanInterestToTier,
  type BillingCycle,
} from "@/lib/domain/subscription-plans";
import { formatPaise, formatWholeRupees } from "@/lib/money";

interface TrialOnboardingWizardProps {
  initialPlan?: PlanInterestCode;
  initialCycle?: BillingCycle;
  initialExtraSeats?: number;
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
  { id: "NO_SHIFTS", label: "No shifts", sub: "All-day seating" },
  { id: "OTHER", label: "Other", sub: "Custom schedule" },
] as const;

const BRANCH_OPTIONS = ["1 Branch", "2-3 Branches", "4+ Branches"] as const;

const CURRENT_SYSTEM_OPTIONS = [
  "Paper Register",
  "Excel / Sheets",
  "Other Software",
  "Starting Fresh",
] as const;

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
  initialPlan = "GROWTH_999",
  initialCycle = "MONTHLY",
  initialExtraSeats = 0,
}: TrialOnboardingWizardProps) {
  const searchParams = useSearchParams();
  const isGoogleReturn = searchParams.get("google") === "1";
  const googleUrlError = searchParams.get("error");

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Owner Account & Library
  const [libraryName, setLibraryName] = useState("");
  const [city, setCity] = useState("");
  const [fullName, setFullName] = useState("");
  const [contact, setContact] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [googleVerifiedEmail, setGoogleVerifiedEmail] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  // Step 2: Operational Setup
  const [seatCount, setSeatCount] = useState("51-150");
  const [shiftPattern, setShiftPattern] = useState<string>("NO_SHIFTS");
  const [customShiftText, setCustomShiftText] = useState("");
  const [branchCount, setBranchCount] = useState<string>("1 Branch");
  const [currentSystem, setCurrentSystem] = useState<string>("Paper Register");

  // Step 3: Paid Plan Selection & Billing Cycle
  const resolvedInitialPlan: Exclude<PlanInterestCode, "DEMO" | "ENTERPRISE_CUSTOM"> =
    initialPlan === "STARTER_499" || initialPlan === "SCALE_1999"
      ? initialPlan
      : "GROWTH_999";
  const [planInterest, setPlanInterest] =
    useState<Exclude<PlanInterestCode, "DEMO" | "ENTERPRISE_CUSTOM">>(resolvedInitialPlan);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(initialCycle);
  const [extraSeats, setExtraSeats] = useState<number>(
    initialExtraSeats >= 10 ? initialExtraSeats : 0
  );

  const selectedPlanDef = useMemo(
    () => getSaasPlanByTier(mapPlanInterestToTier(planInterest)),
    [planInterest]
  );

  const selectedPlanBreakdown = useMemo(
    () =>
      computeCheckoutOrderBreakdown({
        intent: "CHANGE_PLAN",
        targetTier: mapPlanInterestToTier(planInterest),
        targetCycle: billingCycle,
        targetAddons: [],
        targetExtraSeats: extraSeats,
      }),
    [planInterest, billingCycle, extraSeats]
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(googleUrlError);

  useEffect(() => {
    if (googleUrlError) {
      setError(googleUrlError);
    }
  }, [googleUrlError]);

  useEffect(() => {
    if (!isGoogleReturn) return;
    let active = true;
    setGoogleLoading(true);
    safeFetchJson<{
      active?: boolean;
      email?: string;
      name?: string;
      error?: string;
    }>("/api/auth/google/context?kind=signup")
      .then((res) => {
        if (!active) return;
        if (!res.ok || !res.data?.active || !res.data.email) {
          setError(
            res.errorMessage ||
              "Google verification expired. Please continue with Google again or enter details below."
          );
          return;
        }
        const verifiedEmail = res.data.email.trim().toLowerCase();
        setGoogleVerifiedEmail(verifiedEmail);
        setContact(verifiedEmail);
        if (res.data.name) {
          setFullName((prev) => prev || res.data?.name || "");
        }
      })
      .finally(() => {
        if (active) setGoogleLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isGoogleReturn]);

  const handleDisconnectGoogle = async () => {
    await fetch("/api/auth/google/context", { method: "DELETE" }).catch(() => null);
    setGoogleVerifiedEmail(null);
    setContact("");
  };

  const isPasswordSatisfiedByGoogle = Boolean(
    googleVerifiedEmail && parseContact(contact).email === googleVerifiedEmail
  );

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
    if (password.length > 0 && password.length < 8) {
      setError("Password must be at least 8 characters.");
      return false;
    }
    if (!isPasswordSatisfiedByGoogle && password.length < 8) {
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
      const result = await safeFetchJson<{
        success?: boolean;
        requiresPayment?: boolean;
        mode?: "sandbox" | "production";
        orderId?: string;
        paymentSessionId?: string;
        redirectTo?: string;
        error?: string;
      }>("/api/auth/signup-trial", {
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
          shiftPattern,
          customShiftText: shiftPattern === "OTHER" ? customShiftText.trim() : "",
          branchCount,
          currentSystem,
          planInterest,
          billingCycle,
          extraSeats,
          startWithSample: false,
          modules: getStarterModulesForTier(
            mapPlanInterestToTier(planInterest),
            shiftPattern
          ),
        }),
      });
      if (!result.ok || !result.data?.success) {
        setError(
          result.errorMessage || "Unable to create library workspace. Please try again."
        );
        return;
      }

      if (
        result.data.requiresPayment &&
        result.data.paymentSessionId &&
        result.data.orderId
      ) {
        const cashfree = await load({
          mode: result.data.mode === "production" ? "production" : "sandbox",
        });
        if (!cashfree) {
          if (typeof window !== "undefined") {
            window.location.assign("/subscription");
          }
          return;
        }
        const checkoutResult = await cashfree.checkout({
          paymentSessionId: result.data.paymentSessionId,
          redirectTarget: "_modal",
        });
        if (checkoutResult?.error) {
          setError(
            checkoutResult.error.message ||
              "Payment was cancelled before completion. Redirecting to Billing..."
          );
          if (typeof window !== "undefined") {
            window.location.assign("/subscription");
          }
          return;
        }
        const verifyRes = await safeFetchJson<{
          success?: boolean;
          settled?: boolean;
          error?: string;
        }>("/api/subscription/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId: result.data.orderId }),
        });
        if (typeof window !== "undefined") {
          window.location.assign(
            verifyRes.ok && verifyRes.data?.settled ? "/setup" : "/subscription"
          );
        }
        return;
      }

      if (typeof window !== "undefined") {
        window.location.assign(result.data.redirectTo || "/setup");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const stepItems = [
    { num: 1 as const, label: "Account" },
    { num: 2 as const, label: "Library" },
    { num: 3 as const, label: "Plan" },
  ];

  return (
    <div className="min-h-screen bg-page text-fg flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-surface border-b border-line">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 min-h-11">
            <BrandMark size="md" />
            <div className="leading-tight">
              <div className="text-sm font-semibold text-fg tracking-tight">
                StudySpace
              </div>
              <div className="text-caption text-fg-3">
                New Library Setup
              </div>
            </div>
          </Link>

          <Link
            href="/login"
            className={buttonClasses({ variant: "secondary", size: "md" })}
          >
            Sign In
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <div className="space-y-6">
          {/* Night Hero Welcome Block (Directive 6.1) */}
          <div className="rounded-card bg-gradient-to-br from-night to-night-2 text-white p-5 sm:p-6 space-y-1.5">
            <h1 className="font-display text-welcome font-extrabold tracking-tight text-white">
              Create your library workspace
            </h1>
            <p className="text-row text-white/80">
              Configure your reading room, select a plan, and activate live in minutes.
            </p>
          </div>

          {/* Minimal Visual Step Indicator */}
          <nav
            aria-label="Onboarding progress"
            className="flex items-center justify-between max-w-lg mx-auto px-1 sm:px-2"
          >
            {stepItems.map((item, idx) => {
              const isActive = step === item.num;
              const isDone = step > item.num;
              return (
                <React.Fragment key={item.num}>
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-6 h-6 rounded-full text-secondary font-semibold tabular-nums flex items-center justify-center transition-colors ${
                        isDone
                          ? "bg-accent text-on-accent"
                          : isActive
                          ? "bg-navy text-white ring-4 ring-navy/15"
                          : "bg-sunken text-fg-2"
                      }`}
                    >
                      {isDone ? <Check className="w-3.5 h-3.5" /> : item.num}
                    </span>
                    <span
                      className={`text-secondary font-semibold whitespace-nowrap ${
                        isActive
                          ? "text-fg"
                          : isDone
                          ? "text-accent"
                          : "text-fg-2"
                      }`}
                    >
                      {item.label}
                    </span>
                  </div>
                  {idx < stepItems.length - 1 && (
                    <div
                      className={`flex-1 h-0.5 mx-3 rounded-full transition-colors ${
                        step > item.num ? "bg-accent" : "bg-line"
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
            className="bg-surface rounded-container border border-line p-5 sm:p-7 space-y-5"
          >
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-container bg-bad-tint border border-bad/30 text-bad text-secondary sm:text-sm"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* STEP 1: Library + Owner Account Credentials */}
            {step === 1 && (
              <div className="space-y-4">
                {googleLoading ? (
                  <div className="p-3 rounded-control bg-sunken border border-line text-secondary text-fg-2">
                    Loading your Google account details...
                  </div>
                ) : googleVerifiedEmail ? (
                  <div className="p-3 rounded-control bg-accent-soft border border-accent/25 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-accent shrink-0" />
                      <div className="text-secondary text-fg min-w-0 truncate">
                        Verified with Google:{" "}
                        <span className="font-semibold">{googleVerifiedEmail}</span>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="shrink-0"
                      onClick={handleDisconnectGoogle}
                    >
                      Change account
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <GoogleSignInButton
                      mode="signup"
                      planInterest={planInterest}
                      label="Continue with Google"
                    />
                    <div className="relative flex items-center justify-center">
                      <div className="absolute inset-x-0 top-1/2 border-t border-line" />
                      <span className="relative bg-surface px-3 text-caption font-medium text-fg-3">
                        or enter details manually
                      </span>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="trial-library-name"
                      className="block text-secondary font-semibold text-fg mb-1.5"
                    >
                      Library / Abhyasika Name
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-fg-3 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="trial-library-name"
                        type="text"
                        value={libraryName}
                        onChange={(e) => setLibraryName(e.target.value)}
                        placeholder="e.g. Sankalp Study Hall"
                        className="w-full min-h-11 lg:min-h-10 pl-10 pr-3.5 rounded-control border border-line-strong bg-surface text-base sm:text-sm text-fg placeholder:text-fg-3 focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="trial-city"
                      className="block text-secondary font-semibold text-fg mb-1.5"
                    >
                      City
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-fg-3 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="trial-city"
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="e.g. Pune / Delhi / Jaipur"
                        className="w-full min-h-11 lg:min-h-10 pl-10 pr-3.5 rounded-control border border-line-strong bg-surface text-base sm:text-sm text-fg placeholder:text-fg-3 focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="trial-full-name"
                      className="block text-secondary font-semibold text-fg mb-1.5"
                    >
                      Your Name (Owner)
                    </label>
                    <input
                      id="trial-full-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Rajesh Deshmukh"
                      className="w-full min-h-11 lg:min-h-10 px-3.5 rounded-control border border-line-strong bg-surface text-base sm:text-sm text-fg placeholder:text-fg-3 focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="trial-contact"
                      className="block text-secondary font-semibold text-fg mb-1.5"
                    >
                      Mobile / Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-fg-3 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="trial-contact"
                        type="text"
                        value={contact}
                        readOnly={isPasswordSatisfiedByGoogle}
                        onChange={(e) => setContact(e.target.value)}
                        placeholder="9876543210 or owner@library.com"
                        className={`w-full min-h-11 lg:min-h-10 pl-10 pr-3.5 rounded-control border border-line-strong text-base sm:text-sm text-fg placeholder:text-fg-3 focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent ${
                          isPasswordSatisfiedByGoogle ? "bg-sunken" : "bg-surface"
                        }`}
                      />
                    </div>
                  </div>
                </div>

                {!isPasswordSatisfiedByGoogle && (
                  <div>
                    <label
                      htmlFor="trial-password"
                      className="block text-secondary font-semibold text-fg mb-1.5"
                    >
                      Create Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-fg-3 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="trial-password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min 8 characters"
                        className="w-full min-h-11 lg:min-h-10 pl-10 pr-11 rounded-control border border-line-strong bg-surface text-base sm:text-sm text-fg placeholder:text-fg-3 focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-1 top-1/2 -translate-y-1/2 text-fg-2 hover:text-fg"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                )}

                <div className="sticky bottom-0 z-30 -mx-5 sm:-mx-7 px-5 sm:px-7 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-surface/95 backdrop-blur-sm border-t border-line shadow-lift sm:static sm:mx-0 sm:px-0 sm:py-0 sm:pt-2 sm:bg-transparent sm:backdrop-blur-none sm:border-t-0 sm:shadow-none">
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    onClick={handleNextFromStep1}
                    className="w-full justify-center"
                  >
                    <span>Continue to Library Setup</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
                <div className="text-center">
                  <Link
                    href="/request-demo"
                    className={buttonClasses({ variant: "link", size: "md" })}
                  >
                    Need a walkthrough first? Request Guided Demo
                  </Link>
                </div>
              </div>
            )}

            {/* STEP 2: Operational Setup */}
            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <span className="block text-secondary font-semibold text-fg mb-2">
                    Total Seat Capacity
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {CAPACITY_OPTIONS.map((cap) => {
                      const selected = seatCount === cap.id;
                      return (
                        <Button
                          key={cap.id}
                          type="button"
                          variant={selected ? "ghost" : "secondary"}
                          size="md"
                          onClick={() => setSeatCount(cap.id)}
                          className={`!min-h-14 !p-3 !rounded-card !border-[1.5px] !flex-col !items-start !justify-start !gap-0.5 !text-left ${
                            selected
                              ? "!border-accent !bg-accent-soft !text-accent"
                              : "!border-line-strong !bg-surface !text-ink"
                          }`}
                        >
                          <div className="text-secondary font-semibold tabular-nums text-ink">
                            {cap.label}
                          </div>
                          <div className="text-caption text-ink-2">{cap.sub}</div>
                        </Button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <span className="block text-secondary font-semibold text-ink">
                    Daily Shift Schedule
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {SHIFT_OPTIONS.map((shift) => {
                      const selected = shiftPattern === shift.id;
                      return (
                        <Button
                          key={shift.id}
                          type="button"
                          variant={selected ? "ghost" : "secondary"}
                          size="md"
                          onClick={() => setShiftPattern(shift.id)}
                          className={`!min-h-14 !p-3 !rounded-card !border-[1.5px] !flex-col !items-start !justify-start !gap-0.5 !text-left ${
                            selected
                              ? "!border-accent !bg-accent-soft !text-accent"
                              : "!border-line-strong !bg-surface !text-ink"
                          }`}
                        >
                          <div className="text-secondary font-semibold text-ink">
                            {shift.label}
                          </div>
                          <div className="text-caption text-ink-2">{shift.sub}</div>
                        </Button>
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
                      className="w-full min-h-12 px-3.5 rounded-control border-[1.5px] border-line-strong bg-surface text-input font-medium text-ink placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent"
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <span className="block text-secondary font-semibold text-ink mb-2">
                      Branches
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {BRANCH_OPTIONS.map((branch) => {
                        const selected = branchCount === branch;
                        return (
                          <Button
                            key={branch}
                            type="button"
                            variant={selected ? "ghost" : "secondary"}
                            size="sm"
                            onClick={() => setBranchCount(branch)}
                            className={`!min-h-11 !px-2 !rounded-control !border-[1.5px] !text-caption !font-semibold ${
                              selected
                                ? "!border-accent !bg-accent-soft !text-accent"
                                : "!border-line-strong !bg-surface !text-ink-2"
                            }`}
                          >
                            {branch}
                          </Button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="block text-secondary font-semibold text-ink mb-2">
                      Current Workflow
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {CURRENT_SYSTEM_OPTIONS.map((sys) => {
                        const selected = currentSystem === sys;
                        return (
                          <Button
                            key={sys}
                            type="button"
                            variant={selected ? "ghost" : "secondary"}
                            size="sm"
                            onClick={() => setCurrentSystem(sys)}
                            className={`!min-h-11 !px-2 !rounded-control !border-[1.5px] !text-caption !font-semibold ${
                              selected
                                ? "!border-accent !bg-accent-soft !text-accent"
                                : "!border-line-strong !bg-surface !text-ink-2"
                            }`}
                          >
                            {sys}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="sticky bottom-0 z-30 -mx-5 sm:-mx-7 px-5 sm:px-7 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-surface/95 backdrop-blur-sm border-t border-line shadow-lift sm:static sm:mx-0 sm:px-0 sm:py-0 sm:pt-4 sm:bg-transparent sm:backdrop-blur-none sm:shadow-none flex items-center justify-between gap-2.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={() => setStep(1)}
                    className="shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    onClick={handleNextFromStep2}
                    className="flex-1 sm:flex-initial justify-center"
                  >
                    <span>Continue to Plan &amp; Launch</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 3: Plan Selection & Cashfree Checkout */}
            {step === 3 && (
              <div className="space-y-5">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-secondary font-semibold text-fg">
                      Select Your Plan
                    </span>
                    <SegmentedControl<BillingCycle>
                      ariaLabel="Billing cycle"
                      value={billingCycle}
                      onChange={setBillingCycle}
                      options={[
                        { value: "MONTHLY", label: "Monthly" },
                        { value: "QUARTERLY", label: "Quarterly (-10%)" },
                        { value: "ANNUAL", label: "Annual (-20%)" },
                      ]}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3">
                    {SAAS_PLANS.map((plan) => {
                      const selected = planInterest === plan.code;
                      const baseMonthlyPaise = getPlanMonthlyEquivalentPaise(
                        plan,
                        billingCycle
                      );
                      const extraMonthlyPaise = selected
                        ? calculateExtraSeatsMonthlyPaise(extraSeats)
                        : 0;
                      const displayPaise = baseMonthlyPaise + extraMonthlyPaise;
                      const cycleMonths = getBillingCycleMonths(billingCycle);
                      const cycleSuffix = getBillingCycleShortSuffix(billingCycle);
                      return (
                        <Button
                          key={plan.code}
                          type="button"
                          variant={selected ? "ghost" : "secondary"}
                          size="md"
                          aria-pressed={selected}
                          onClick={() => setPlanInterest(plan.code)}
                          className={`!h-auto !p-4 !rounded-card !border-[1.5px] !flex-col !items-stretch !justify-start !gap-3 !text-left ${
                            selected
                              ? "!border-accent !bg-accent-soft !text-ink"
                              : "!border-line-strong !bg-surface !text-ink"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3 w-full">
                            <div className="min-w-0 text-left">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-row font-semibold text-ink">
                                  {plan.name}
                                </span>
                                {plan.popular && (
                                  <Badge variant="active" size="sm">
                                    Popular
                                  </Badge>
                                )}
                              </div>
                              <p className="text-caption text-ink-2 whitespace-normal leading-snug mt-0.5 font-normal">
                                {plan.tagline}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="font-display text-price font-bold tabular-nums text-accent block">
                                {formatWholeRupees(displayPaise)}
                                <span className="text-caption font-normal text-fg-3">
                                  /mo
                                </span>
                              </span>
                              {cycleMonths > 1 && (
                                <span className="text-overline text-fg-3 font-normal tabular-nums block">
                                  {formatWholeRupees(displayPaise * cycleMonths)}
                                  {cycleSuffix}
                                </span>
                              )}
                            </div>
                          </div>

                          <ul
                            className={`w-full pt-2.5 border-t space-y-1.5 text-caption font-normal text-ink-2 ${
                              selected ? "border-accent/20" : "border-line"
                            }`}
                          >
                            {plan.highlights.map((feat) => (
                              <li
                                key={feat}
                                className="flex items-start gap-2 whitespace-normal leading-snug"
                              >
                                <Check
                                  className="w-3.5 h-3.5 text-ok shrink-0 mt-0.5"
                                  strokeWidth={2}
                                  aria-hidden="true"
                                />
                                <span>{feat}</span>
                              </li>
                            ))}
                          </ul>
                        </Button>
                      );
                    })}
                  </div>
                  <ExtraSeatSliderControl
                    baseSeats={selectedPlanDef.maxSeats}
                    planName={selectedPlanDef.name}
                    extraSeats={extraSeats}
                    onChangeExtraSeats={setExtraSeats}
                  />
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-caption text-fg-3">
                    <span>
                      Top up more seats anytime inside Subscription Billing.
                    </span>
                    <span className="shrink-0">
                      6+ branches?{" "}
                      <Link
                        href="/request-demo?plan=ENTERPRISE_CUSTOM"
                        className="text-accent font-semibold hover:underline"
                      >
                        Request a Franchise quote
                      </Link>
                    </span>
                  </div>
                </div>

                <div className="p-3.5 rounded-container bg-sunken border border-line text-secondary text-fg-2 space-y-1">
                  <div className="font-semibold text-fg flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {previewName} (<span className="font-mono">{previewCode}</span>)
                    </span>
                    <span className="tabular-nums text-accent">
                      Total payable: {formatPaise(selectedPlanBreakdown.totalPaise)}
                    </span>
                  </div>
                  <div>
                    <span>{selectedPlanBreakdown.periodLabel}</span> |{" "}
                    <span className="tabular-nums">
                      All taxes included (incl. 18% GST {formatPaise(selectedPlanBreakdown.gstPaise)})
                    </span>
                  </div>
                </div>

                <div className="sticky bottom-0 z-30 -mx-5 sm:-mx-7 px-5 sm:px-7 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-surface/95 backdrop-blur-sm border-t border-line shadow-lift sm:static sm:mx-0 sm:px-0 sm:py-0 sm:pt-4 sm:bg-transparent sm:backdrop-blur-none sm:shadow-none flex items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={() => setStep(2)}
                    className="shrink-0 !px-3 sm:!px-4"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    loading={isSubmitting}
                    className="flex-1 sm:flex-initial justify-center !px-3.5 sm:!px-5 !text-secondary sm:!text-row"
                  >
                    <span>
                      {isSubmitting
                        ? "Opening Cashfree Checkout..."
                        : `Pay ${formatPaise(selectedPlanBreakdown.totalPaise)} & Launch ${previewCode}`}
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </Button>
                </div>
              </div>
            )}
          </form>

          {/* Subtle Footer Trust Strip */}
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-secondary text-fg-2">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-brand" />
              UPI, Card &amp; NetBanking via Cashfree
            </span>
            <span>GST tax invoice included</span>
            <span>Free Excel/Register migration</span>
          </div>
        </div>
      </main>
    </div>
  );
}
