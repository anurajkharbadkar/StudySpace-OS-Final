"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Dropdown } from "@/components/ui/Dropdown";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Section } from "@/components/ui/Section";
import { QrBlock } from "@/components/ui/QrBlock";
import { fieldControlClasses } from "@/components/ui/Field";
import {
  PublicBranchHeader,
  type PublicPageLocale,
} from "@/components/public/PublicBranchHeader";
import { formatPaise } from "@/lib/money";
import { computePlanAdmissionCharge } from "@/lib/domain/billing-rules";
import { renderQrSvg } from "@/lib/domain/qr-svg";
import type { PublicBranchShowcase } from "@/lib/domain/public-branch";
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
  showcase?: PublicBranchShowcase;
  verifiedPhoneMasked?: string | null;
}

interface SeatHoldState {
  id: string;
  seatId: string;
  seatCode: string;
  shiftId: string;
  expiresAt: string;
}

interface ActivePassMatch {
  studentCode: string;
  fullName: string;
  status: string;
}

function JoinBranchInner({ branchCodeOrSlug }: { branchCodeOrSlug: string }) {
  const searchParams = useSearchParams();
  const branchCode = branchCodeOrSlug;
  const queryPlanId = searchParams.get("planId") || "";
  const queryShiftId = searchParams.get("shiftId") || "";
  const querySource = searchParams.get("source") || "web_join";

  const [info, setInfo] = useState<PublicBranchPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [locale, setLocale] = useState<PublicPageLocale>("en");

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  // Profile & Mobile OTP state
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [activePassMatches, setActivePassMatches] = useState<ActivePassMatch[]>([]);
  const [allowFamilyMember, setAllowFamilyMember] = useState(false);

  const [email, setEmail] = useState("");
  const [examTarget, setExamTarget] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);

  // Plan, Shift & Seat Hold state
  const [planId, setPlanId] = useState("");
  const [shiftId, setShiftId] = useState("");
  const [heldSeat, setHeldSeat] = useState<SeatHoldState | null>(null);
  const [holdsRemainingToday, setHoldsRemainingToday] = useState<number | null>(null);
  const [holdBusy, setHoldBusy] = useState(false);
  const [seatsLoading, setSeatsLoading] = useState(false);
  const [holdError, setHoldError] = useState<string | null>(null);
  const [holdSecondsLeft, setHoldSecondsLeft] = useState<number>(0);

  // Payment & Password setup
  const [paymentOption, setPaymentOption] = useState<
    "PAY_AT_DESK" | "ONLINE_SANDBOX" | "UPI_DIRECT"
  >("PAY_AT_DESK");
  const [utrNumber, setUtrNumber] = useState("");
  const [upiQrSvg, setUpiQrSvg] = useState("");
  const [portalPassword, setPortalPassword] = useState("");

  // Submission & Waitlist state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    studentCode: string;
    seatCode: string;
    paymentStatus: string;
    pendingExpiresAt?: string;
    receiptNo?: string;
    activationToken?: string;
    message: string;
  } | null>(null);

  const [waitlistMsg, setWaitlistMsg] = useState<string | null>(null);

  const fetchBranchPayload = useCallback(async () => {
    const res = await fetch(`/api/join/${encodeURIComponent(branchCode)}`, {
      cache: "no-store",
    });
    const json = (await res.json()) as PublicBranchPayload & { error?: string };
    if (!res.ok) throw new Error(json.error || "Branch unavailable.");
    return json;
  }, [branchCode]);

  useEffect(() => {
    let active = true;
    fetchBranchPayload()
      .then((json) => {
        if (!active) return;
        setInfo(json);
        if (json.verifiedPhoneMasked) {
          setPhoneVerified(true);
        }

        const matchedPlan =
          (queryPlanId ? json.plans.find((pl) => pl.id === queryPlanId) : undefined) ||
          json.plans[0];
        if (matchedPlan) {
          setPlanId(matchedPlan.id);
          if (matchedPlan.shiftId) {
            setShiftId(matchedPlan.shiftId);
          } else if (queryShiftId && json.shifts.some((s) => s.id === queryShiftId)) {
            setShiftId(queryShiftId);
          } else if (json.shifts[0]) {
            setShiftId(json.shifts[0].id);
          }
        } else if (queryShiftId && json.shifts.some((s) => s.id === queryShiftId)) {
          setShiftId(queryShiftId);
        } else if (json.shifts[0]) {
          setShiftId(json.shifts[0].id);
        }

        const sc = json.showcase;
        if (sc && sc.branch.selfAdmissionMode === "ONLINE_PAYMENT") {
          if (sc.paymentOptions.onlineEnabled && sc.paymentOptions.provider === "SANDBOX") {
            setPaymentOption("ONLINE_SANDBOX");
          } else if (sc.paymentOptions.upiQrDirectEnabled && sc.paymentOptions.upiId) {
            setPaymentOption("UPI_DIRECT");
          }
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
  }, [fetchBranchPayload, queryPlanId, queryShiftId]);

  useEffect(() => {
    if (!heldSeat) {
      setHoldSecondsLeft(0);
      return;
    }
    const updateTick = () => {
      const diff = Math.max(0, Math.floor((Date.parse(heldSeat.expiresAt) - Date.now()) / 1000));
      setHoldSecondsLeft(diff);
      if (diff <= 0) setHeldSeat(null);
    };
    updateTick();
    const timer = setInterval(updateTick, 1000);
    return () => clearInterval(timer);
  }, [heldSeat]);

  const selectedPlan = info?.plans.find((pl) => pl.id === planId);
  const charge = selectedPlan
    ? computePlanAdmissionCharge({
        plan: selectedPlan,
        startDate: new Date().toISOString().split("T")[0],
      })
    : null;
  const totalIntakePaise = charge
    ? charge.feePaise + (charge.registrationFeePaise ?? 0) + (charge.depositPaise ?? 0)
    : 0;

  useEffect(() => {
    const upiId = info?.showcase?.paymentOptions.upiId;
    if (paymentOption !== "UPI_DIRECT" || !upiId || totalIntakePaise <= 0) {
      setUpiQrSvg("");
      return;
    }
    const amountRupees = (totalIntakePaise / 100).toFixed(2);
    const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
      info?.libraryName || "StudySpace Library"
    )}&am=${amountRupees}&cu=INR&tn=${encodeURIComponent(
      `${info?.branch.code || "LIB"} Seat Admission`
    )}`;
    let active = true;
    renderQrSvg(upiUri, { width: 176 })
      .then((svg) => {
        if (active) setUpiQrSvg(svg);
      })
      .catch(() => {
        if (active) setUpiQrSvg("");
      });
    return () => {
      active = false;
    };
  }, [paymentOption, totalIntakePaise, info]);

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

  const handleSendOtp = async () => {
    setOtpError(null);
    setDevOtpHint(null);
    setOtpBusy(true);
    try {
      const res = await fetch(`/api/join/${encodeURIComponent(branchCode)}/otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SEND", phone }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        devOtpHint?: string;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        setOtpError(json?.error || "Could not send code.");
        return;
      }
      if (json.devOtpHint) setDevOtpHint(json.devOtpHint);
      setOtpSent(true);
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setOtpError(null);
    setOtpBusy(true);
    try {
      const res = await fetch(`/api/join/${encodeURIComponent(branchCode)}/otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "VERIFY", phone, otp: otpCode }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        activePassMatches?: ActivePassMatch[];
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        setOtpError(json?.error || "Incorrect verification code.");
        return;
      }
      setPhoneVerified(true);
      setOtpSent(false);
      setDevOtpHint(null);
      if (Array.isArray(json.activePassMatches)) {
        setActivePassMatches(json.activePassMatches);
      }
      // Re-fetch join payload now that OTP cookie is active so freeSeats unlocks (PP-V04)
      setSeatsLoading(true);
      const refreshed = await fetchBranchPayload().catch(() => null);
      if (refreshed) setInfo(refreshed);
      setSeatsLoading(false);
    } finally {
      setOtpBusy(false);
    }
  };

  const handleHoldSeat = async (seatId: string) => {
    if (!shiftId) return;
    setHoldError(null);
    setHoldBusy(true);
    try {
      const res = await fetch(`/api/join/${encodeURIComponent(branchCode)}/hold`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seatId, shiftId }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        holdsRemainingToday?: number;
        hold?: SeatHoldState;
        error?: string;
      } | null;
      if (!res.ok || !json?.success || !json.hold) {
        setHoldError(json?.error || "Could not hold seat.");
        return;
      }
      setHeldSeat(json.hold);
      if (typeof json.holdsRemainingToday === "number") {
        setHoldsRemainingToday(json.holdsRemainingToday);
      }
    } finally {
      setHoldBusy(false);
    }
  };

  const handleReleaseHold = async () => {
    setHeldSeat(null);
    await fetch(`/api/join/${encodeURIComponent(branchCode)}/hold`, { method: "DELETE" }).catch(
      () => undefined
    );
  };

  const handleJoinWaitlist = async () => {
    setSubmitError(null);
    setWaitlistMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/join/${encodeURIComponent(branchCode)}/waitlist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentName: fullName.trim(),
          phone: phone.trim(),
          preferredShiftId: shiftId,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        message?: string;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        setSubmitError(json?.error || "Could not join waitlist.");
        return;
      }
      setWaitlistMsg(json.message || "Added to the shift waitlist.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (portalPassword && portalPassword.trim().length < 6) {
      setSubmitError("Student App password must be at least 6 characters.");
      return;
    }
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
          seatId: heldSeat?.seatId || undefined,
          paymentOption,
          utrNumber: paymentOption === "UPI_DIRECT" ? utrNumber.trim() : undefined,
          portalPassword: portalPassword.trim() || undefined,
          allowFamilyMember,
          source: querySource,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        studentCode?: string;
        seatCode?: string;
        paymentStatus?: string;
        pendingExpiresAt?: string;
        receiptNo?: string;
        activationToken?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !json.success) {
        setSubmitError(json.error || "Registration failed.");
        return;
      }
      setHeldSeat(null);
      setResult({
        studentCode: json.studentCode || "PENDING",
        seatCode: json.seatCode || "TBD",
        paymentStatus: json.paymentStatus || "PENDING_DESK",
        pendingExpiresAt: json.pendingExpiresAt,
        receiptNo: json.receiptNo,
        activationToken: json.activationToken,
        message: json.message || "Registration submitted.",
      });
    } catch {
      setSubmitError("Network error while submitting registration.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-page p-4 max-w-[640px] mx-auto">
        <div className="h-44 rounded-card bg-sunken animate-pulse" />
      </div>
    );
  }

  if (loadError || !info) {
    return (
      <div className="min-h-screen bg-page p-4 flex items-center justify-center">
        <div className="bg-surface rounded-card border border-line p-6 max-w-md w-full text-center space-y-3">
          <p className="text-section font-semibold text-fg">Self-Registration Unavailable</p>
          <p className="text-secondary text-fg-2">{loadError}</p>
          <Link href="/" className={buttonClasses({ variant: "primary", size: "lg" })}>
            Back Home
          </Link>
        </div>
      </div>
    );
  }

  const sc = info.showcase;
  const activeShiftAvailability = sc?.shiftAvailability.find((s) => s.shiftId === shiftId);
  const freeSeatsFromCatalog = (sc?.freeSeats || [])
    .filter(
      (seat) =>
        (!selectedPlan?.seatType || seat.seatType === selectedPlan.seatType) &&
        (!activeShiftAvailability?.freeSeatIds ||
          activeShiftAvailability.freeSeatIds.includes(seat.id))
    )
    .map((seat) => ({
      seatId: seat.id,
      seatCode: seat.seatCode,
      zone: seat.zone,
    }));
  const freeSeatsFromRooms = (sc?.rooms || []).flatMap((room) =>
    room.cells
      .filter(
        (c) =>
          c.cellType === "SEAT" &&
          c.seatId &&
          (!selectedPlan?.seatType || c.seatType === selectedPlan.seatType) &&
          (!activeShiftAvailability?.freeSeatIds
            ? c.state === "FREE"
            : activeShiftAvailability.freeSeatIds.includes(c.seatId))
      )
      .map((c) => ({
        seatId: c.seatId!,
        seatCode: c.seatCode || c.seatId!,
        zone: c.zone || room.name,
      }))
  );
  const uniqueFreeSeats = Array.from(
    new Map(
      (freeSeatsFromCatalog.length > 0 ? freeSeatsFromCatalog : freeSeatsFromRooms).map((s) => [
        s.seatId,
        s,
      ])
    ).values()
  );

  const branchSlug = sc?.branch.slug || info.branch.code.toLowerCase();
  const isPausedOrEnquiryOnly =
    sc &&
    (sc.branch.publicStatus !== "PUBLISHED" ||
      sc.branch.selfAdmissionMode === "ENQUIRY_ONLY" ||
      sc.otpLiveReady === false);

  return (
    <div className="min-h-screen bg-page py-5 px-3.5 sm:px-6 pb-12">
      <div className="max-w-[640px] mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={`/b/${encodeURIComponent(branchSlug)}`}
            className={buttonClasses({ variant: "ghost", size: "sm" })}
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate max-w-52 sm:max-w-none">Back to {info.branch.name}</span>
          </Link>
        </div>

        {sc ? (
          <PublicBranchHeader
            showcase={sc}
            locale={locale}
            onLocaleChange={setLocale}
            showDirectory={false}
          />
        ) : null}

        {isPausedOrEnquiryOnly ? (
          <Section variant="card" className="p-6 text-center space-y-3">
            <p className="text-section font-semibold text-fg">
              Online Admissions Temporarily Paused
            </p>
            <p className="text-secondary text-fg-2">
              Submit an enquiry or visit the desk for current seat availability.
            </p>
            <Link
              href={`/b/${encodeURIComponent(branchSlug)}/enquire`}
              className={buttonClasses({ variant: "primary", size: "lg" })}
            >
              Send Enquiry to Desk
            </Link>
          </Section>
        ) : result ? (
          <Section variant="card" className="p-6 text-center space-y-4 border-ok/30">
            <CheckCircle2 className="w-11 h-11 text-ok mx-auto" />
            <div className="space-y-1">
              <h2 className="text-section font-semibold text-fg">
                {result.paymentStatus === "PAID"
                  ? "Admission Confirmed"
                  : "Self-Registration Submitted"}
              </h2>
              <p className="text-secondary text-fg-2">{result.message}</p>
            </div>
            <div className="p-4 rounded-control bg-sunken border border-line grid grid-cols-2 sm:grid-cols-3 gap-3 text-left text-caption">
              <div>
                <p className="text-fg-3">Student Code</p>
                <p className="font-mono font-semibold text-fg">{result.studentCode}</p>
              </div>
              <div>
                <p className="text-fg-3">Assigned Seat</p>
                <p className="font-mono font-semibold text-fg">{result.seatCode}</p>
              </div>
              <div>
                <p className="text-fg-3">
                  {result.receiptNo ? "Receipt No" : "Admission Status"}
                </p>
                <p className="font-mono font-semibold text-accent">
                  {result.receiptNo ||
                    (result.paymentStatus === "PAID"
                      ? "Paid"
                      : result.paymentStatus === "PENDING_DESK"
                        ? "Pending Cash at Desk"
                        : result.paymentStatus === "PENDING_VERIFICATION"
                          ? "UPI Verification Pending"
                          : result.paymentStatus)}
                </p>
              </div>
            </div>
            {result.pendingExpiresAt && (
              <p className="text-caption text-fg-3">
                Pending hold expires on{" "}
                <strong className="text-fg">
                  {new Date(result.pendingExpiresAt).toLocaleString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </strong>
                . Confirm payment at the desk before expiry.
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              <Link
                href={
                  result.activationToken
                    ? `/student/login?handoff=${encodeURIComponent(result.activationToken)}`
                    : "/student/login"
                }
                className={buttonClasses({ variant: "primary", size: "lg" })}
              >
                Open Student App (/student)
              </Link>
            </div>
          </Section>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-secondary">
            {submitError && (
              <div
                role="alert"
                className="p-3.5 rounded-card bg-bad-bg border border-bad/30 text-bad font-medium"
              >
                {submitError}
              </div>
            )}

            {/* Step 1: Student Profile & OTP Verification */}
            <Section variant="card" className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-section font-semibold text-fg">
                  1. Student Details &amp; Mobile Verification
                </h2>
                {phoneVerified && (
                  <Badge variant="active">
                    <ShieldCheck className="w-3 h-3" />
                    <span>Mobile Verified</span>
                  </Badge>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-caption font-semibold text-fg mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block text-caption font-semibold text-fg mb-1">
                    Mobile Number (10 digits) *
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      inputMode="numeric"
                      required
                      disabled={phoneVerified}
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        setPhoneVerified(false);
                      }}
                      placeholder="9876543210"
                      className="flex-1 min-w-0 min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface disabled:bg-sunken text-fg tabular-nums text-base lg:text-sm outline-none focus:border-accent"
                    />
                    {!phoneVerified && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        loading={otpBusy}
                        disabled={phone.replace(/\D/g, "").length < 10 || otpBusy}
                        onClick={() => void handleSendOtp()}
                      >
                        {otpSent ? "Resend OTP" : "Send OTP"}
                      </Button>
                    )}
                  </div>
                </div>

                {otpSent && !phoneVerified && (
                  <div className="sm:col-span-2 p-3 rounded-control bg-sunken border border-line space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-caption font-semibold text-fg">
                        Enter 6-digit OTP to unlock seat hold &amp; password setup
                      </label>
                      {devOtpHint && (
                        <span className="text-caption text-ok font-mono">
                          Sandbox OTP: {devOtpHint}
                        </span>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="6-digit OTP"
                        className="flex-1 min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg font-mono tabular-nums text-base lg:text-sm"
                      />
                      <Button
                        type="button"
                        variant="primary"
                        size="md"
                        loading={otpBusy}
                        onClick={() => void handleVerifyOtp()}
                      >
                        Confirm OTP
                      </Button>
                    </div>
                    {otpError && <p className="text-caption text-bad">{otpError}</p>}
                  </div>
                )}

                {!otpSent && otpError && (
                  <p className="sm:col-span-2 text-caption text-bad">{otpError}</p>
                )}

                {phoneVerified && activePassMatches.length > 0 && (
                  <div className="sm:col-span-2 p-3.5 rounded-control bg-warn-bg border border-warn/30 space-y-2">
                    <p className="text-caption font-semibold text-warn">
                      Active pass already exists for this phone ({activePassMatches[0].studentCode} -{" "}
                      {activePassMatches[0].fullName})
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <Link
                        href="/student/login"
                        className={buttonClasses({ variant: "secondary", size: "sm" })}
                      >
                        Sign In to Student App Instead
                      </Link>
                      <label className="inline-flex items-center gap-2 text-caption text-fg cursor-pointer">
                        <input
                          type="checkbox"
                          checked={allowFamilyMember}
                          onChange={(e) => setAllowFamilyMember(e.target.checked)}
                          className="w-4 h-4 accent-accent"
                        />
                        <span>Registering another family member</span>
                      </label>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-caption font-semibold text-fg mb-1">
                    Email (optional)
                  </label>
                  <input
                    type="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@example.com"
                    className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block text-caption font-semibold text-fg mb-1">
                    Exam / Study Goal
                  </label>
                  <input
                    type="text"
                    placeholder="UPSC / CA / NEET / JEE"
                    value={examTarget}
                    onChange={(e) => setExamTarget(e.target.value)}
                    className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block text-caption font-semibold text-fg mb-1">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm outline-none focus:border-accent"
                  />
                </div>
              </div>

              {isMinor && (
                <div className="p-3.5 rounded-card bg-warn-bg border border-warn/30 space-y-2.5">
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
                  <label className="flex items-center gap-2 cursor-pointer text-warn text-caption">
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
            </Section>

            {/* Step 2: Plan, Shift & Seat Hold Picker */}
            <Section variant="card" className="p-5 space-y-4">
              <h2 className="text-section font-semibold text-fg">
                2. Select Plan, Shift &amp; Seat
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                <div className="min-w-0">
                  <label className="block text-caption font-semibold text-fg mb-1">
                    Study Plan
                  </label>
                  <Dropdown
                    fullWidth
                    triggerVariant="field"
                    value={planId}
                    onChange={(nextPlanId) => {
                      setPlanId(nextPlanId);
                      const matched = info.plans.find((pl) => pl.id === nextPlanId);
                      if (matched?.shiftId) {
                        setShiftId(matched.shiftId);
                      }
                      if (heldSeat) void handleReleaseHold();
                    }}
                    options={info.plans.map((p) => {
                      const c = computePlanAdmissionCharge({
                        plan: p,
                        startDate: new Date().toISOString().split("T")[0],
                      });
                      return {
                        value: p.id,
                        label: `${p.name} (${formatPaise(c.feePaise)})`,
                      };
                    })}
                  />
                </div>

                <div className="min-w-0">
                  <label className="block text-caption font-semibold text-fg mb-1">
                    Shift Timing
                  </label>
                  <Dropdown
                    fullWidth
                    triggerVariant="field"
                    disabled={Boolean(selectedPlan?.shiftId)}
                    value={shiftId}
                    onChange={(val) => {
                      setShiftId(val);
                      if (heldSeat) void handleReleaseHold();
                    }}
                    options={info.shifts.map((s) => ({
                      value: s.id,
                      label: `${s.name} (${s.startTime} - ${s.endTime})`,
                    }))}
                  />
                </div>
              </div>

              {selectedPlan && charge && (
                <div className="p-3 rounded-control bg-sunken border border-line text-caption flex flex-wrap items-center justify-between gap-2">
                  <div className="text-fg-2 space-x-2">
                    <span>
                      {selectedPlan.seatType === "FLEXIBLE" ? "Floating Pool" : "Dedicated Desk"}
                    </span>
                    <span className="tabular-nums">{charge.daysCovered} days</span>
                    {(charge.registrationFeePaise ?? 0) > 0 && (
                      <span className="tabular-nums">
                        +{formatPaise(charge.registrationFeePaise ?? 0)} reg.
                      </span>
                    )}
                    {(charge.depositPaise ?? 0) > 0 && (
                      <span className="tabular-nums">
                        +{formatPaise(charge.depositPaise ?? 0)} deposit
                      </span>
                    )}
                  </div>
                  <span className="font-semibold text-fg tabular-nums">
                    Total due: {formatPaise(totalIntakePaise)}
                  </span>
                </div>
              )}

              {selectedPlan?.seatType !== "FLEXIBLE" && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-caption font-semibold text-fg">
                      Reserve Specific Desk (Optional — {sc?.branch.seatHoldMinutes ?? 10}-Min Hold)
                    </p>
                    <div className="flex items-center gap-2">
                      {holdsRemainingToday !== null && (
                        <span className="text-overline text-fg-3 tabular-nums">
                          {holdsRemainingToday} holds left today
                        </span>
                      )}
                      {heldSeat && (
                        <div className="flex items-center gap-2">
                          <Badge variant="active">
                            <Clock className="w-3 h-3" />
                            <span className="tabular-nums">
                              Held {heldSeat.seatCode} ({Math.floor(holdSecondsLeft / 60)}:
                              {String(holdSecondsLeft % 60).padStart(2, "0")})
                            </span>
                          </Badge>
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            onClick={() => void handleReleaseHold()}
                            className="!min-h-0 !h-auto !p-0 !text-caption !text-fg-3 underline"
                          >
                            Release
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>

                  {holdError && <p className="text-caption text-bad">{holdError}</p>}

                  {!phoneVerified ? (
                    <p className="text-caption text-fg-3">
                      Verify your mobile via OTP above to view free seat numbers and lock a desk for{" "}
                      {sc?.branch.seatHoldMinutes ?? 10} minutes.
                    </p>
                  ) : seatsLoading ? (
                    <p className="text-caption text-fg-3">Loading available seat numbers...</p>
                  ) : uniqueFreeSeats.length === 0 ? (
                    <div className="p-3 rounded-control bg-warn-bg border border-warn/30 space-y-2">
                      <p className="text-caption text-warn font-medium">
                        No dedicated seats free in this shift right now.
                      </p>
                      {waitlistMsg ? (
                        <p className="text-caption text-ok font-semibold">{waitlistMsg}</p>
                      ) : (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={submitting}
                          onClick={() => void handleJoinWaitlist()}
                        >
                          Join Shift Waitlist Instead
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-1">
                      {uniqueFreeSeats.slice(0, 36).map((s) => {
                        const selected = heldSeat?.seatId === s.seatId;
                        return (
                          <Button
                            key={s.seatId}
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={holdBusy}
                            onClick={() => void handleHoldSeat(s.seatId)}
                            className={`!min-w-[40px] !min-h-[40px] !px-2.5 !rounded-seat !text-caption !font-mono tabular-nums ${
                              selected
                                ? "!bg-accent !text-on-accent !border-accent !font-semibold hover:!bg-accent"
                                : "!bg-accent-soft !border-accent/25 !text-accent hover:!border-accent"
                            }`}
                          >
                            {s.seatCode}
                          </Button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </Section>

            {/* Step 3: Payment Option, App Password & Submit */}
            <Section variant="card" className="p-5 space-y-4">
              <h2 className="text-section font-semibold text-fg">
                3. Payment Method &amp; Student App Access
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {sc?.branch.selfAdmissionMode === "ONLINE_PAYMENT" &&
                  sc.paymentOptions.onlineEnabled &&
                  sc.paymentOptions.provider === "SANDBOX" && (
                    <Button
                      type="button"
                      variant={paymentOption === "ONLINE_SANDBOX" ? "secondary" : "ghost"}
                      size="md"
                      onClick={() => setPaymentOption("ONLINE_SANDBOX")}
                      className={`!min-h-11 !px-3 !py-2 !rounded-control !justify-start !text-left !text-caption !font-semibold ${
                        paymentOption === "ONLINE_SANDBOX"
                          ? "!bg-accent-soft !border-accent/40 !text-accent"
                          : "!bg-surface !border-line !text-fg-2"
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>Pay Online Now</span>
                    </Button>
                  )}

                {sc?.branch.selfAdmissionMode === "ONLINE_PAYMENT" &&
                  sc.paymentOptions.upiQrDirectEnabled &&
                  sc.paymentOptions.upiId && (
                    <Button
                      type="button"
                      variant={paymentOption === "UPI_DIRECT" ? "secondary" : "ghost"}
                      size="md"
                      onClick={() => setPaymentOption("UPI_DIRECT")}
                      className={`!min-h-11 !px-3 !py-2 !rounded-control !justify-start !text-left !text-caption !font-semibold ${
                        paymentOption === "UPI_DIRECT"
                          ? "!bg-accent-soft !border-accent/40 !text-accent"
                          : "!bg-surface !border-line !text-fg-2"
                      }`}
                    >
                      Scan UPI QR
                    </Button>
                  )}

                <Button
                  type="button"
                  variant={paymentOption === "PAY_AT_DESK" ? "secondary" : "ghost"}
                  size="md"
                  onClick={() => setPaymentOption("PAY_AT_DESK")}
                  className={`!min-h-11 !px-3 !py-2 !rounded-control !justify-start !text-left !text-caption !font-semibold ${
                    paymentOption === "PAY_AT_DESK"
                      ? "!bg-accent-soft !border-accent/40 !text-accent"
                      : "!bg-surface !border-line !text-fg-2"
                  }`}
                >
                  Pay Cash at Desk
                </Button>
              </div>

              {paymentOption === "UPI_DIRECT" && sc?.paymentOptions.upiId && (
                <div className="space-y-3">
                  <QrBlock
                    qrSvg={upiQrSvg}
                    payeeName={info.libraryName}
                    amountText={formatPaise(totalIntakePaise)}
                    upiId={sc.paymentOptions.upiId}
                  />
                  <p className="text-caption text-fg-2">
                    Enter your 12-digit UTR / UPI reference number below after paying. Desk staff will verify and activate your pass.
                  </p>
                  <input
                    type="text"
                    required
                    value={utrNumber}
                    onChange={(e) => setUtrNumber(e.target.value.toUpperCase())}
                    placeholder="Enter 12-digit UPI UTR / Reference No"
                    className={fieldControlClasses({ className: "font-mono uppercase" })}
                  />
                </div>
              )}

              {phoneVerified && (
                <div className="pt-2 border-t border-line space-y-1.5">
                  <label className="flex items-center gap-1.5 text-caption font-semibold text-fg">
                    <KeyRound className="w-3.5 h-3.5 text-accent" />
                    <span>Set Student App Password (Optional, min 6 characters)</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      minLength={6}
                      value={portalPassword}
                      onChange={(e) => setPortalPassword(e.target.value)}
                      placeholder="Set password for daily login on your phone"
                      className="w-full min-h-11 lg:min-h-10 pl-9 pr-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm"
                    />
                  </div>
                </div>
              )}

              <label className="flex items-start gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={privacyAccepted}
                  onChange={(e) => setPrivacyAccepted(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-accent"
                />
                <span className="text-fg-2 text-caption">
                  I accept the library house rules, deposit refund policy, and{" "}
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
                {submitting
                  ? "Submitting..."
                  : paymentOption === "ONLINE_SANDBOX"
                  ? `Pay ${formatPaise(totalIntakePaise)} & Confirm Seat`
                  : "Complete Self-Registration"}
              </Button>
            </Section>
          </form>
        )}
      </div>
    </div>
  );
}

export function JoinBranchClient({ branchCodeOrSlug }: { branchCodeOrSlug: string }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-page" />}>
      <JoinBranchInner branchCodeOrSlug={branchCodeOrSlug} />
    </Suspense>
  );
}
