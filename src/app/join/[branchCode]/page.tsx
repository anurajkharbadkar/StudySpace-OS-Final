"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { BookOpen, CheckCircle2, MapPin, Clock } from "lucide-react";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { Button, buttonClasses } from "@/components/ui/Button";
import { formatPaise } from "@/lib/money";
import { computePlanAdmissionCharge } from "@/lib/domain/billing-rules";
import type { MembershipPlan, Shift } from "@/types";

interface PublicBranchPayload {
  libraryName: string;
  branch: {
    id: string;
    name: string;
    code: string;
    address: string;
    openingHours: string;
    availableSeats: number;
    totalSeats: number;
  };
  plans: MembershipPlan[];
  shifts: Shift[];
}

export default function PublicBranchJoinPage() {
  const params = useParams();
  const branchCode = String(params?.branchCode || "");

  const [info, setInfo] = useState<PublicBranchPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [examTarget, setExamTarget] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [planId, setPlanId] = useState("");
  const [shiftId, setShiftId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [submittedHandoffToken, setSubmittedHandoffToken] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/join/${encodeURIComponent(branchCode)}`)
      .then(async (res) => {
        const json = (await res.json()) as PublicBranchPayload & { error?: string };
        if (!res.ok) throw new Error(json.error || "Branch not found.");
        if (!active) return;
        setInfo(json);
        if (json.plans[0]) {
          setPlanId(json.plans[0].id);
          if (json.plans[0].shiftId) {
            setShiftId(json.plans[0].shiftId);
          } else if (json.shifts[0]) {
            setShiftId(json.shifts[0].id);
          }
        } else if (json.shifts[0]) {
          setShiftId(json.shifts[0].id);
        }
      })
      .catch((err: unknown) => {
        if (active) setLoadError(err instanceof Error ? err.message : "Failed to load branch.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [branchCode]);

  const isMinor = (() => {
    if (!dateOfBirth) return false;
    const dob = new Date(`${dateOfBirth}T00:00:00Z`);
    if (Number.isNaN(dob.getTime())) return false;
    const today = new Date();
    let age = today.getUTCFullYear() - dob.getUTCFullYear();
    const m = today.getUTCMonth() - dob.getUTCMonth();
    if (m < 0 || (m === 0 && today.getUTCDate() < dob.getUTCDate())) age--;
    return age < 18;
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/join/${encodeURIComponent(branchCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          phone,
          email,
          examTarget,
          dateOfBirth: dateOfBirth || undefined,
          guardianName: isMinor ? guardianName : undefined,
          guardianPhone: isMinor ? guardianPhone : undefined,
          guardianConsentGiven: isMinor ? guardianConsent : undefined,
          privacyAccepted,
          planId,
          shiftId,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        studentCode?: string;
        activationToken?: string;
        error?: string;
      };
      if (!res.ok || !json.success) {
        setSubmitError(json.error || "Registration failed.");
        return;
      }
      setSubmittedCode(json.studentCode || "PENDING");
      if (json.activationToken) {
        setSubmittedHandoffToken(json.activationToken);
      }
    } catch {
      setSubmitError("Network error while submitting registration.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-page p-4 max-w-xl mx-auto">
        <div className="h-40 rounded-container bg-sunken animate-pulse" />
      </div>
    );
  }

  if (loadError || !info) {
    return (
      <div className="min-h-screen bg-page p-4 flex items-center justify-center">
        <div className="bg-surface rounded-container border border-line p-6 max-w-md w-full text-center space-y-3">
          <p className="text-section font-semibold text-fg">Branch Not Found</p>
          <p className="text-secondary text-fg-2">{loadError}</p>
          <Link
            href="/"
            className={buttonClasses({ variant: "primary", size: "lg" })}
          >
            Back Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-page py-6 px-4">
      <div className="max-w-xl mx-auto space-y-5">
        <div className="bg-surface rounded-container border border-line p-5 space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-control bg-brand text-white flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-section font-semibold text-fg">{info.libraryName}</h1>
              <p className="text-secondary font-medium text-accent">{info.branch.name}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 text-secondary text-fg-2 pt-1">
            {info.branch.address && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-fg-3" />
                {info.branch.address}
              </span>
            )}
            {info.branch.openingHours && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-fg-3" />
                {info.branch.openingHours}
              </span>
            )}
          </div>
          <p className="text-secondary tabular-nums text-ok font-semibold">
            {info.branch.availableSeats} of {info.branch.totalSeats} seats currently open
          </p>
        </div>

        {submittedCode ? (
          <div className="bg-surface rounded-container border border-ok/30 p-6 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-ok mx-auto" />
            <h2 className="text-section font-semibold text-fg">Registration Submitted</h2>
            <p className="text-secondary text-fg-2">
              Your provisional Student Code is{" "}
              <strong className="font-mono text-fg">{submittedCode}</strong>. Please visit the
              reception desk to select your seat and complete fee payment.
            </p>
            <Link
              href={
                submittedHandoffToken
                  ? `/student/login?handoff=${encodeURIComponent(submittedHandoffToken)}`
                  : "/student/login"
              }
              className={buttonClasses({ variant: "primary", size: "lg" })}
            >
              Open my app
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-surface rounded-container border border-line p-5 space-y-4 text-secondary">
            <h2 className="text-section font-semibold text-fg">Self-Registration Form</h2>

            {submitError && (
              <div role="alert" className="p-3 rounded-container bg-bad-tint border border-bad/30 text-bad">
                {submitError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-fg mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block font-semibold text-fg mb-1">Mobile (10 digits) *</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block font-semibold text-fg mb-1">Email</label>
                <input
                  type="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block font-semibold text-fg mb-1">Exam / Goal</label>
                <input
                  type="text"
                  placeholder="UPSC / CA / NEET"
                  value={examTarget}
                  onChange={(e) => setExamTarget(e.target.value)}
                  className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block font-semibold text-fg mb-1">Date of Birth</label>
                <input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block font-semibold text-fg mb-1">Preferred Plan</label>
                <SelectDropdown
                  className="w-full"
                  value={planId}
                  onChange={(e) => {
                    const nextPlanId = e.target.value;
                    setPlanId(nextPlanId);
                    const matched = info.plans.find((pl) => pl.id === nextPlanId);
                    if (matched?.shiftId) {
                      setShiftId(matched.shiftId);
                    }
                  }}
                  options={info.plans.map((p) => {
                    const charge = computePlanAdmissionCharge({
                      plan: p,
                      startDate: new Date().toISOString().split("T")[0],
                    });
                    return {
                      value: p.id,
                      label: `${p.name} (${formatPaise(charge.feePaise)})`,
                    };
                  })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-fg mb-1">
                  Preferred Shift
                  {(() => {
                    const selected = info.plans.find((pl) => pl.id === planId);
                    if (selected?.shiftId) {
                      return (
                        <span className="ml-2 text-caption font-normal text-accent">
                          Included with plan
                        </span>
                      );
                    }
                    return null;
                  })()}
                </label>
                <SelectDropdown
                  className="w-full"
                  disabled={Boolean(info.plans.find((pl) => pl.id === planId)?.shiftId)}
                  value={shiftId}
                  onChange={(e) => setShiftId(e.target.value)}
                  options={info.shifts.map((s) => ({
                    value: s.id,
                    label: `${s.name} (${s.startTime} - ${s.endTime})`,
                  }))}
                />
              </div>
              {(() => {
                const selectedPlan = info.plans.find((pl) => pl.id === planId);
                if (!selectedPlan) return null;
                const charge = computePlanAdmissionCharge({
                  plan: selectedPlan,
                  startDate: new Date().toISOString().split("T")[0],
                });
                const totalIntakePaise =
                  charge.feePaise + (charge.registrationFeePaise ?? 0) + (charge.depositPaise ?? 0);
                return (
                  <div className="sm:col-span-2 p-3 rounded-control bg-sunken border border-line text-caption flex flex-wrap items-center justify-between gap-2">
                    <div className="text-fg-2 space-x-2">
                      <span>{selectedPlan.seatType === "FLEXIBLE" ? "Floating Pool" : "Dedicated Desk"}</span>
                      <span className="tabular-nums">
                        {charge.isProRated ? `Pro-rated (${charge.daysCovered}d)` : `${charge.daysCovered} days`}
                      </span>
                      {(charge.registrationFeePaise ?? 0) > 0 && (
                        <span className="tabular-nums">+{formatPaise(charge.registrationFeePaise ?? 0)} reg.</span>
                      )}
                      {(charge.depositPaise ?? 0) > 0 && (
                        <span className="tabular-nums">+{formatPaise(charge.depositPaise ?? 0)} deposit</span>
                      )}
                    </div>
                    <span className="font-semibold text-fg tabular-nums">
                      Est. due at intake: {formatPaise(totalIntakePaise)}
                    </span>
                  </div>
                );
              })()}
            </div>

            {isMinor && (
              <div className="p-3.5 rounded-container bg-warn-tint border border-warn/30 space-y-2.5">
                <p className="font-semibold text-warn">Guardian Consent Required (Under 18)</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Guardian Full Name"
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-warn/40 bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
                  />
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    placeholder="Guardian Mobile"
                    value={guardianPhone}
                    onChange={(e) => setGuardianPhone(e.target.value)}
                    className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-warn/40 bg-surface text-fg tabular-nums text-base lg:text-sm outline-none focus:border-accent"
                  />
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-warn">
                  <input
                    type="checkbox"
                    checked={guardianConsent}
                    onChange={(e) => setGuardianConsent(e.target.checked)}
                    className="w-4 h-4 accent-accent"
                  />
                  <span>Guardian consents to admission and DPDP privacy terms</span>
                </label>
              </div>
            )}

            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={privacyAccepted}
                onChange={(e) => setPrivacyAccepted(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-accent"
              />
              <span className="text-fg-2">
                I accept the library rules and{" "}
                <Link href="/privacy" className="text-accent underline">
                  DPDP Privacy Notice
                </Link>
                .
              </span>
            </label>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={submitting}
              className="w-full justify-center"
            >
              {submitting ? "Submitting..." : "Submit Self-Registration"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
