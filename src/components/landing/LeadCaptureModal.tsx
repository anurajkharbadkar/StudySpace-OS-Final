"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  X,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  ShieldCheck,
} from "lucide-react";
import { safeFetchJson } from "@/lib/http/parse-api-response";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { Button, buttonClasses } from "@/components/ui/Button";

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
  const [seatCount, setSeatCount] = useState("51-150");
  const [planInterest, setPlanInterest] = useState<PlanInterestCode>(defaultPlan);
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedLeadId, setSubmittedLeadId] = useState<string | null>(null);

  useEffect(() => {
    setPlanInterest(defaultPlan);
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

  const handleResetAndClose = () => {
    setSubmittedLeadId(null);
    setError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-overlay backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-modal-title"
      onClick={handleResetAndClose}
    >
      <div
        className="w-full max-w-lg max-h-[88dvh] flex flex-col bg-surface rounded-container border border-line elevation-2 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-control bg-accent-soft text-brand flex items-center justify-center shrink-0">
              <CalendarClock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="lead-modal-title"
                className="text-section font-semibold text-fg truncate"
              >
                {submittedLeadId ? "Demo Request Confirmed" : "Request a Guided Demo"}
              </h2>
              <p className="text-secondary text-fg-2 truncate">
                15-min live walkthrough | Free Excel/Register migration included
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleResetAndClose}
            aria-label="Close modal"
            className="text-fg-2 hover:text-fg shrink-0"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          {submittedLeadId ? (
            <div className="py-4 space-y-5 text-center">
              <div className="w-12 h-12 rounded-container bg-ok-tint border border-ok/30 text-ok flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <p className="text-overline font-mono tabular-nums uppercase tracking-wider text-accent font-semibold">
                  Reference ID: {submittedLeadId}
                </p>
                <h3 className="text-section font-semibold text-fg">
                  We have received your demo request
                </h3>
                <p className="text-sm text-fg-2 max-w-sm mx-auto">
                  Our onboarding specialist will message you on WhatsApp shortly to
                  confirm your walkthrough slot.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <Link
                  href="/start-trial"
                  className={buttonClasses({ variant: "primary", size: "lg", className: "flex-1 justify-center" })}
                >
                  <span>Or Launch Instant Trial</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={handleResetAndClose}
                >
                  Done
                </Button>
              </div>
            </div>
          ) : (
            <form id="lead-capture-form" onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-container bg-bad-tint border border-bad/30 flex items-center gap-2 text-secondary text-bad"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="lead-name"
                    className="block text-secondary font-semibold text-fg mb-1"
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
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label
                    htmlFor="lead-phone"
                    className="block text-secondary font-semibold text-fg mb-1"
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
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm tabular-nums focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="lead-library"
                    className="block text-secondary font-semibold text-fg mb-1"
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
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label
                    htmlFor="lead-city"
                    className="block text-secondary font-semibold text-fg mb-1"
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
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="lead-seats"
                    className="block text-secondary font-semibold text-fg mb-1"
                  >
                    Total Seat Capacity
                  </label>
                  <SelectDropdown
                    id="lead-seats"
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
                    htmlFor="lead-plan"
                    className="block text-secondary font-semibold text-fg mb-1"
                  >
                    Plan / Service Interest
                  </label>
                  <SelectDropdown
                    id="lead-plan"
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
                  htmlFor="lead-notes"
                  className="block text-secondary font-semibold text-fg mb-1"
                >
                  Additional Service Needs (Optional)
                </label>
                <input
                  id="lead-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Excel data import, biometric hardware, multi-branch"
                  className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm focus:outline-none focus:border-accent"
                />
              </div>

              <div className="flex items-center gap-2 text-secondary text-fg-2">
                <ShieldCheck className="w-4 h-4 text-brand shrink-0" />
                <span>No credit card required | Your contact stays private</span>
              </div>
            </form>
          )}
        </div>

        {!submittedLeadId && (
          <div className="px-5 py-3.5 border-t border-line bg-page flex items-center justify-end gap-2.5 shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={handleResetAndClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="lead-capture-form"
              variant="primary"
              size="md"
              loading={isSubmitting}
            >
              <span>{isSubmitting ? "Submitting..." : "Request Guided Demo"}</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
