"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { BookOpen, CheckCircle2, MapPin, Clock } from "lucide-react";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { formatPaise, rupeesToPaise } from "@/lib/money";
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

  useEffect(() => {
    let active = true;
    fetch(`/api/join/${encodeURIComponent(branchCode)}`)
      .then(async (res) => {
        const json = (await res.json()) as PublicBranchPayload & { error?: string };
        if (!res.ok) throw new Error(json.error || "Branch not found.");
        if (!active) return;
        setInfo(json);
        if (json.plans[0]) setPlanId(json.plans[0].id);
        if (json.shifts[0]) setShiftId(json.shifts[0].id);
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
        error?: string;
      };
      if (!res.ok || !json.success) {
        setSubmitError(json.error || "Registration failed.");
        return;
      }
      setSubmittedCode(json.studentCode || "PENDING");
    } catch {
      setSubmitError("Network error while submitting registration.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] p-4 max-w-xl mx-auto">
        <div className="h-40 rounded-2xl bg-slate-200 animate-pulse" />
      </div>
    );
  }

  if (loadError || !info) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] p-4 flex items-center justify-center">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 max-w-md w-full text-center space-y-3">
          <p className="text-sm font-bold text-[#0D2137]">Branch Not Found</p>
          <p className="text-xs text-slate-600">{loadError}</p>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center px-4 rounded-xl bg-[#00A896] text-white text-xs font-semibold"
          >
            Back Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] py-6 px-4">
      <div className="max-w-xl mx-auto space-y-5">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#00A896] text-white flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#0D2137]">{info.libraryName}</h1>
              <p className="text-xs font-medium text-[#008F80]">{info.branch.name}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 text-xs text-slate-600 pt-1">
            {info.branch.address && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                {info.branch.address}
              </span>
            )}
            {info.branch.openingHours && (
              <span className="inline-flex items-center gap-1 font-mono">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                {info.branch.openingHours}
              </span>
            )}
          </div>
          <p className="text-xs font-mono text-emerald-700 font-semibold">
            {info.branch.availableSeats} of {info.branch.totalSeats} seats currently open
          </p>
        </div>

        {submittedCode ? (
          <div className="bg-white rounded-2xl border border-emerald-200 p-6 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <h2 className="text-base font-bold text-[#0D2137]">Registration Submitted</h2>
            <p className="text-xs text-slate-600">
              Your provisional Student Code is{" "}
              <strong className="font-mono text-[#0D2137]">{submittedCode}</strong>. Please visit the
              reception desk to select your seat and complete fee payment.
            </p>
            <Link
              href="/student/login"
              className="inline-flex min-h-[44px] items-center px-5 rounded-xl bg-[#00A896] text-white text-xs font-semibold"
            >
              Open Student Portal
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4 text-xs">
            <h2 className="text-sm font-bold text-[#0D2137]">Self-Registration Form</h2>

            {submitError && (
              <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700">
                {submitError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mobile (10 digits) *</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Exam / Goal</label>
                <input
                  type="text"
                  placeholder="UPSC / CA / NEET"
                  value={examTarget}
                  onChange={(e) => setExamTarget(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Date of Birth</label>
                <input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Preferred Plan</label>
                <SelectDropdown
                  className="w-full"
                  value={planId}
                  onChange={(e) => setPlanId(e.target.value)}
                  options={info.plans.map((p) => ({
                    value: p.id,
                    label: `${p.name} (${formatPaise(p.basePricePaise ?? rupeesToPaise(p.basePrice))})`,
                  }))}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Preferred Shift</label>
                <SelectDropdown
                  className="w-full"
                  value={shiftId}
                  onChange={(e) => setShiftId(e.target.value)}
                  options={info.shifts.map((s) => ({
                    value: s.id,
                    label: `${s.name} (${s.startTime} - ${s.endTime})`,
                  }))}
                />
              </div>
            </div>

            {isMinor && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
                <p className="font-bold text-amber-900">Guardian Consent Required (Under 18)</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Guardian Full Name"
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-amber-300 bg-white text-base sm:text-xs"
                  />
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    placeholder="Guardian Mobile"
                    value={guardianPhone}
                    onChange={(e) => setGuardianPhone(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-amber-300 bg-white font-mono text-base sm:text-xs"
                  />
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={guardianConsent}
                    onChange={(e) => setGuardianConsent(e.target.checked)}
                    className="w-4 h-4 accent-[#00A896]"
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
                className="w-4 h-4 mt-0.5 accent-[#00A896]"
              />
              <span className="text-slate-700">
                I accept the library rules and{" "}
                <Link href="/privacy" className="text-[#008F80] underline">
                  DPDP Privacy Notice
                </Link>
                .
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-50 text-white font-semibold cursor-pointer"
            >
              {submitting ? "Submitting..." : "Submit Self-Registration"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
