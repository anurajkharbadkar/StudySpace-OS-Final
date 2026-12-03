"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  X,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Sparkles,
  ShieldCheck,
} from "lucide-react";

export type PlanInterestCode =
  | "STARTER_499"
  | "GROWTH_999"
  | "SCALE_1999"
  | "ENTERPRISE_CUSTOM"
  | "DEMO";

interface LeadCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultPlan?: PlanInterestCode;
}

const PLAN_LABELS: Record<PlanInterestCode, string> = {
  DEMO: "Free 14-Day Trial / Live Guided Demo",
  STARTER_499: "Starter — ₹499/mo (Up to 100 Seats)",
  GROWTH_999: "Growth — ₹999/mo (Most Popular, Up to 300 Seats)",
  SCALE_1999: "Scale — ₹1,999/mo (Multi-Branch, Up to 1,000 Seats)",
  ENTERPRISE_CUSTOM: "Franchise / Custom Service Tier",
};

export function LeadCaptureModal({
  isOpen,
  onClose,
  defaultPlan = "DEMO",
}: LeadCaptureModalProps) {
  const [fullName, setFullName] = useState("");
  const [libraryName, setLibraryName] = useState("");
  const [city, setCity] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"TRIAL" | "CALLBACK">(
    defaultPlan === "DEMO" ? "TRIAL" : "CALLBACK"
  );
  const [seatCount, setSeatCount] = useState("51-150");
  const [planInterest, setPlanInterest] = useState<PlanInterestCode>(defaultPlan);
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedLeadId, setSubmittedLeadId] = useState<string | null>(null);

  useEffect(() => {
    setPlanInterest(defaultPlan);
    setMode(defaultPlan === "DEMO" ? "TRIAL" : "CALLBACK");
  }, [defaultPlan]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError("Please enter your full name.");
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
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) {
      setError("Please enter a valid 10-digit WhatsApp or mobile number.");
      return;
    }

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
      setError("Network error while submitting. Please check your connection and retry.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetAndClose = () => {
    setSubmittedLeadId(null);
    setError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0D2137]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-modal-title"
      onClick={handleResetAndClose}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] flex flex-col bg-white dark:bg-[#0F172A] rounded-2xl border border-[#E2E8F0] dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#E6F7F5] dark:bg-[#00A896]/20 text-[#00A896] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="lead-modal-title"
                className="text-base font-bold text-[#0D2137] dark:text-white truncate"
              >
                {submittedLeadId ? "Request Confirmed" : "Start Your Free Trial & Demo"}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400 truncate">
                Setup in 15 mins | Free Excel/Register migration included
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Close modal"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          {submittedLeadId ? (
            <div className="py-4 space-y-5 text-center">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-mono tabular-nums uppercase tracking-wider text-[#00A896] font-bold">
                  Reference ID: {submittedLeadId}
                </p>
                <h3 className="text-lg font-bold text-[#0D2137] dark:text-white">
                  We have received your setup request
                </h3>
                <p className="text-sm text-[#64748B] dark:text-slate-300 max-w-sm mx-auto">
                  Our onboarding specialist will message you on WhatsApp with your private
                  library workspace and walk-through slot.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <Link
                  href="/login"
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-sm font-semibold transition-colors"
                >
                  <span>Open Operator Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <button
                  type="button"
                  onClick={handleResetAndClose}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 text-sm font-semibold text-[#0D2137] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form id="lead-capture-form" onSubmit={handleSubmit} className="space-y-4">
              <div
                role="tablist"
                aria-label="Onboarding mode"
                className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs font-semibold"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "TRIAL"}
                  onClick={() => {
                    setMode("TRIAL");
                    setError(null);
                  }}
                  className={`min-h-[38px] rounded-lg transition-colors cursor-pointer ${
                    mode === "TRIAL"
                      ? "bg-white dark:bg-slate-900 text-[#0D2137] dark:text-white shadow-2xs"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  Instant Free Trial
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "CALLBACK"}
                  onClick={() => {
                    setMode("CALLBACK");
                    setError(null);
                  }}
                  className={`min-h-[38px] rounded-lg transition-colors cursor-pointer ${
                    mode === "CALLBACK"
                      ? "bg-white dark:bg-slate-900 text-[#0D2137] dark:text-white shadow-2xs"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  Request Guided Demo
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 flex items-center gap-2 text-xs text-red-700 dark:text-red-300"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="lead-name"
                    className="block text-xs font-semibold text-[#0D2137] dark:text-slate-200 mb-1"
                  >
                    Your Name
                  </label>
                  <input
                    id="lead-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rajesh Deshmukh"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0D2137] dark:text-white text-base sm:text-sm focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="lead-phone"
                    className="block text-xs font-semibold text-[#0D2137] dark:text-slate-200 mb-1"
                  >
                    WhatsApp / Mobile
                  </label>
                  <input
                    id="lead-phone"
                    type="tel"
                    inputMode="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0D2137] dark:text-white text-base sm:text-sm font-mono tabular-nums focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="lead-library"
                    className="block text-xs font-semibold text-[#0D2137] dark:text-slate-200 mb-1"
                  >
                    Library / Abhyasika Name
                  </label>
                  <input
                    id="lead-library"
                    type="text"
                    required
                    value={libraryName}
                    onChange={(e) => setLibraryName(e.target.value)}
                    placeholder="e.g. Sankalp Study Hall"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0D2137] dark:text-white text-base sm:text-sm focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="lead-city"
                    className="block text-xs font-semibold text-[#0D2137] dark:text-slate-200 mb-1"
                  >
                    City
                  </label>
                  <input
                    id="lead-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Pune / Delhi / Jaipur"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0D2137] dark:text-white text-base sm:text-sm focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="lead-seats"
                    className="block text-xs font-semibold text-[#0D2137] dark:text-slate-200 mb-1"
                  >
                    Total Seat Capacity
                  </label>
                  <select
                    id="lead-seats"
                    value={seatCount}
                    onChange={(e) => setSeatCount(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0D2137] dark:text-white text-base sm:text-sm focus:outline-hidden focus:border-[#00A896]"
                  >
                    <option value="1-50">1 to 50 seats</option>
                    <option value="51-150">51 to 150 seats</option>
                    <option value="151-350">151 to 350 seats</option>
                    <option value="350+">350+ seats / Multi-branch</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="lead-plan"
                    className="block text-xs font-semibold text-[#0D2137] dark:text-slate-200 mb-1"
                  >
                    Plan / Service Interest
                  </label>
                  <select
                    id="lead-plan"
                    value={planInterest}
                    onChange={(e) => setPlanInterest(e.target.value as PlanInterestCode)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0D2137] dark:text-white text-base sm:text-sm focus:outline-hidden focus:border-[#00A896]"
                  >
                    {Object.entries(PLAN_LABELS).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {mode === "TRIAL" ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="lead-email"
                      className="block text-xs font-semibold text-[#0D2137] dark:text-slate-200 mb-1"
                    >
                      Owner Email
                    </label>
                    <input
                      id="lead-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="owner@yourlibrary.com"
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0D2137] dark:text-white text-base sm:text-sm focus:outline-hidden focus:border-[#00A896]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="lead-password"
                      className="block text-xs font-semibold text-[#0D2137] dark:text-slate-200 mb-1"
                    >
                      Create Password
                    </label>
                    <input
                      id="lead-password"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 8 characters"
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0D2137] dark:text-white text-base sm:text-sm focus:outline-hidden focus:border-[#00A896]"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="lead-notes"
                    className="block text-xs font-semibold text-[#0D2137] dark:text-slate-200 mb-1"
                  >
                    Additional Service Needs (Optional)
                  </label>
                  <input
                    id="lead-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Excel data import, biometric hardware, multi-branch"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0D2137] dark:text-white text-base sm:text-sm focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>
              )}

              <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400">
                <ShieldCheck className="w-4 h-4 text-[#00A896] shrink-0" />
                <span>
                  {mode === "TRIAL"
                    ? "Instant workspace setup | 14-day free trial | No card required"
                    : "No credit card required | Your contact stays private"}
                </span>
              </div>
            </form>
          )}
        </div>

        {!submittedLeadId && (
          <div className="px-5 py-3.5 border-t border-[#E2E8F0] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900/60 flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleResetAndClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="lead-capture-form"
              disabled={isSubmitting}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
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
        )}
      </div>
    </div>
  );
}
