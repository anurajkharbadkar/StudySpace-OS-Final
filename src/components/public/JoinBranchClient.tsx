"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  Grid3X3,
  Sparkles,
} from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Section } from "@/components/ui/Section";
import { QrBlock } from "@/components/ui/QrBlock";
import { fieldControlClasses } from "@/components/ui/Field";
import {
  Step1StudentKYC,
  ACADEMIC_GOALS,
  type StudentKYCData,
} from "@/components/admissions/Step1StudentKYC";
import { Step2PlanShift } from "@/components/admissions/Step2PlanShift";
import {
  VisualSeatMapPicker,
  type VisualMapRoom,
  type VisualMapSeat,
} from "@/components/seats/VisualSeatMapPicker";
import type { PublicPageLocale } from "@/components/public/PublicBranchHeader";
import { validateMinorGuardianConsent } from "@/lib/domain/dpdp";
import { formatPaise } from "@/lib/money";
import { computePlanAdmissionCharge } from "@/lib/domain/billing-rules";
import { LIBRARY_SAC_CODE, computeGstBreakupPaise } from "@/lib/domain/gst-invoice";
import { renderQrSvg } from "@/lib/domain/qr-svg";
import type { PublicBranchShowcase } from "@/lib/domain/public-branch";
import type { MembershipPlan, SeatingType, Shift } from "@/types";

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
  shiftsEnabled?: boolean;
  showcase?: PublicBranchShowcase;
}

interface SeatHoldState {
  id: string;
  seatId: string;
  seatCode: string;
  shiftId: string;
  expiresAt: string;
}

function JoinBranchInner({ branchCodeOrSlug }: { branchCodeOrSlug: string }) {
  const searchParams = useSearchParams();
  const branchCode = branchCodeOrSlug;
  const queryPlanId = searchParams.get("planId") || "";
  const queryShiftId = searchParams.get("shiftId") || "";
  const rawQueryStartDate = searchParams.get("startDate") || "";
  const queryStartDate = /^\d{4}-\d{2}-\d{2}$/.test(rawQueryStartDate)
    ? rawQueryStartDate
    : "";
  const querySource = searchParams.get("source") || "self_join_link";

  const [info, setInfo] = useState<PublicBranchPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [locale, setLocale] = useState<PublicPageLocale>("en");

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const [currentStep, setCurrentStep] = useState<number>(1);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [kycData, setKycData] = useState<StudentKYCData>({
    fullName: "",
    phone: "",
    email: "",
    kycType: "Aadhaar Card",
    kycDocNumber: "",
    emergencyContact: "",
    academicGoal: "UPSC_CIVIL_SERVICES",
    privacyNoticeAccepted: true,
    notes: "",
  });
  const [duplicateConflictCode, setDuplicateConflictCode] = useState<string | null>(null);
  const [allowFamilyMember, setAllowFamilyMember] = useState(false);

  const [planId, setPlanId] = useState("");
  const [shiftId, setShiftId] = useState("");
  const [startDate, setStartDate] = useState(
    () => queryStartDate || new Date().toISOString().split("T")[0]
  );
  const [seatFloor, setSeatFloor] = useState<number>(1);
  const [heldSeat, setHeldSeat] = useState<SeatHoldState | null>(null);
  const [skipSeatAtLibrary, setSkipSeatAtLibrary] = useState<boolean>(false);
  const [holdBusy, setHoldBusy] = useState(false);
  const [holdError, setHoldError] = useState<string | null>(null);

  const [paymentOption, setPaymentOption] = useState<
    "PAY_AT_DESK" | "ONLINE_SANDBOX" | "UPI_DIRECT"
  >("PAY_AT_DESK");
  const [utrNumber, setUtrNumber] = useState("");
  const [upiQrSvg, setUpiQrSvg] = useState("");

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
      return;
    }
    const updateTick = () => {
      const diff = Date.parse(heldSeat.expiresAt) - Date.now();
      if (diff <= 0) setHeldSeat(null);
    };
    updateTick();
    const timer = setInterval(updateTick, 5000);
    return () => clearInterval(timer);
  }, [heldSeat]);

  const selectedPlan = info?.plans.find((pl) => pl.id === planId) || info?.plans[0];
  const shiftsEnabled = info?.shiftsEnabled ?? ((info?.shifts?.length ?? 0) > 0);
  const selectedShift = shiftsEnabled
    ? info?.shifts.find((sh) => sh.id === shiftId) || info?.shifts[0]
    : undefined;
  const charge = selectedPlan
    ? computePlanAdmissionCharge({
        plan: selectedPlan,
        startDate: startDate || new Date().toISOString().split("T")[0],
      })
    : null;
  const effectivePlanFeePaise = charge?.feePaise ?? 0;
  const registrationFeePaise = charge?.registrationFeePaise ?? 0;
  const depositPaise = charge?.depositPaise ?? 0;
  const totalIntakePaise = effectivePlanFeePaise + registrationFeePaise + depositPaise;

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
      `${info?.branch.code || "LIB"} Seat Enrollment`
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

  const sc = info?.showcase;
  const activeShiftAvailability = sc?.shiftAvailability.find((s) => s.shiftId === shiftId);
  const shiftFreeSet = useMemo(
    () =>
      activeShiftAvailability?.freeSeatIds
        ? new Set(activeShiftAvailability.freeSeatIds)
        : null,
    [activeShiftAvailability?.freeSeatIds]
  );

  const { visualRooms, visualSeats, freeSeatCount } = useMemo(() => {
    const rawRooms = sc?.rooms || [];
    const catalog = sc?.freeSeats || [];
    const catalogMap = new Map(catalog.map((c) => [c.id, c]));

    const seatEntries = new Map<string, VisualMapSeat>();
    const roomsOut: VisualMapRoom[] = [];

    for (const room of rawRooms) {
      const validSeatCells = room.cells.filter((c) => c.cellType === "SEAT" && c.seatId);
      if (validSeatCells.length === 0) continue;

      roomsOut.push({
        id: room.id,
        name: room.name,
        floor: room.floor,
        zone: room.zone,
        rows: room.rows,
        cols: room.cols,
        cells: room.cells.map((c) => ({
          row: c.row,
          col: c.col,
          cellType: c.cellType,
          seatId: c.seatId,
          label: c.seatCode,
        })),
      });

      for (const cell of room.cells) {
        if (cell.cellType !== "SEAT" || !cell.seatId) continue;
        const cat = catalogMap.get(cell.seatId);
        const sType: SeatingType =
          (cell.seatType || cat?.seatType || "RESERVED") === "ROTATIONAL"
            ? "ROTATIONAL"
            : "RESERVED";
        const isHeldHere = heldSeat?.seatId === cell.seatId;
        const isFreeForShift = shiftFreeSet
          ? shiftFreeSet.has(cell.seatId)
          : cell.state === "FREE";
        const status: VisualMapSeat["status"] = isHeldHere
          ? "AVAILABLE"
          : cell.state === "BLOCKED"
          ? "BLOCKED"
          : cell.state === "HELD"
          ? "HELD"
          : isFreeForShift
          ? "AVAILABLE"
          : "OCCUPIED";

        seatEntries.set(cell.seatId, {
          id: cell.seatId,
          seatCode: cell.seatCode || cat?.seatCode || cell.seatId,
          type: sType,
          status,
        });
      }
    }

    if (roomsOut.length === 0 && catalog.length > 0) {
      const cols = Math.min(8, Math.max(4, Math.ceil(Math.sqrt(catalog.length))));
      const rows = Math.ceil(catalog.length / cols);
      const cells: VisualMapRoom["cells"] = [];
      catalog.forEach((s, idx) => {
        const isFreeForShift = shiftFreeSet ? shiftFreeSet.has(s.id) : true;
        seatEntries.set(s.id, {
          id: s.id,
          seatCode: s.seatCode,
          type: s.seatType === "ROTATIONAL" ? "ROTATIONAL" : "RESERVED",
          status: heldSeat?.seatId === s.id ? "AVAILABLE" : isFreeForShift ? "AVAILABLE" : "OCCUPIED",
        });
        cells.push({
          row: Math.floor(idx / cols),
          col: idx % cols,
          cellType: "SEAT",
          seatId: s.id,
          label: s.seatCode,
        });
      });
      roomsOut.push({
        id: "default-hall",
        name: "Main Study Hall",
        floor: 1,
        rows,
        cols,
        cells,
      });
    }

    const seatsList = Array.from(seatEntries.values());
    const freeCount = seatsList.filter(
      (s) =>
        s.status === "AVAILABLE" &&
        (!selectedPlan?.seatType || s.type === selectedPlan.seatType)
    ).length;

    return { visualRooms: roomsOut, visualSeats: seatsList, freeSeatCount: freeCount };
  }, [sc?.rooms, sc?.freeSeats, shiftFreeSet, heldSeat?.seatId, selectedPlan?.seatType]);

  const handleHoldSeat = async (seatId: string) => {
    if (shiftsEnabled && !shiftId) return;
    setHoldError(null);
    setSkipSeatAtLibrary(false);
    setHoldBusy(true);
    try {
      const res = await fetch(`/api/join/${encodeURIComponent(branchCode)}/hold`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seatId, shiftId }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        hold?: SeatHoldState;
        error?: string;
      } | null;
      if (!res.ok || !json?.success || !json.hold) {
        setHoldError(
          json?.error || "Could not select seat. You can choose one at the library instead."
        );
        return;
      }
      setHeldSeat(json.hold);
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

  const handleSkipSeatSelection = () => {
    setHoldError(null);
    setSkipSeatAtLibrary(true);
    if (heldSeat) {
      void handleReleaseHold();
    }
    setCurrentStep(4);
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
          studentName: kycData.fullName.trim(),
          phone: kycData.phone.trim(),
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

  const validateStep1 = (): string | null => {
    const errors: Record<string, string> = {};
    if (!kycData.fullName.trim() || kycData.fullName.trim().length < 2) {
      errors.fullName = "Please enter full name (minimum 2 characters).";
    }
    const cleanPhone = kycData.phone.replace(/\D/g, "");
    if (cleanPhone.length < 10) {
      errors.phone = "Please enter a valid 10-digit mobile number.";
    }
    if (kycData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(kycData.email.trim())) {
      errors.email = "Please enter a valid email address.";
    }
    const minorCheck = validateMinorGuardianConsent({
      dateOfBirth: kycData.dateOfBirth,
      guardianName: kycData.guardianName,
      guardianPhone: kycData.guardianPhone,
      guardianConsentGiven: kycData.guardianConsentGiven,
    });
    if (!minorCheck.valid && minorCheck.error) {
      errors.guardian = minorCheck.error;
    }
    if (kycData.privacyNoticeAccepted === false) {
      errors.privacyNotice = "Please accept the Library Rules & Privacy Notice to continue.";
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return Object.values(errors)[0];
    }
    return null;
  };

  const handleNext = () => {
    setValidationError(null);
    if (currentStep === 1) {
      const err = validateStep1();
      if (err) {
        setValidationError(err);
        return;
      }
    }
    setCurrentStep((prev) => Math.min(prev + 1, 4));
  };

  const handleBack = () => {
    setValidationError(null);
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  const handleSubmit = async () => {
    setSubmitError(null);
    setValidationError(null);
    setDuplicateConflictCode(null);

    const err1 = validateStep1();
    if (err1) {
      setValidationError(err1);
      setCurrentStep(1);
      return;
    }

    setSubmitting(true);
    try {
      const cleanPhone = kycData.phone.replace(/^\+91\s*/, "").trim();
      const res = await fetch(`/api/join/${encodeURIComponent(branchCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: kycData.fullName.trim(),
          phone: cleanPhone,
          emergencyContact: kycData.emergencyContact.trim(),
          academicGoal: kycData.academicGoal,
          examTarget:
            ACADEMIC_GOALS.find((g) => g.value === kycData.academicGoal)?.label ||
            kycData.academicGoal,
          email: kycData.email.trim() || undefined,
          avatarUrl: kycData.avatarUrl?.trim() || undefined,
          kycType: kycData.kycType || undefined,
          kycDocNumber: kycData.kycDocNumber?.trim() || undefined,
          kycDocUrl: kycData.kycDocUrl?.trim() || undefined,
          dateOfBirth: kycData.dateOfBirth || undefined,
          gender: kycData.gender || undefined,
          address: kycData.address?.trim() || undefined,
          guardianName: kycData.guardianName?.trim() || undefined,
          guardianPhone: kycData.guardianPhone?.trim() || undefined,
          guardianConsentGiven: Boolean(kycData.guardianConsentGiven),
          notes: kycData.notes?.trim() || undefined,
          privacyAccepted: Boolean(kycData.privacyNoticeAccepted ?? true),
          planId,
          shiftId,
          startDate,
          seatId: heldSeat?.seatId || undefined,
          paymentOption,
          utrNumber: paymentOption === "UPI_DIRECT" ? utrNumber.trim() : undefined,
          allowFamilyMember,
          source: querySource,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        code?: string;
        existingStudentCode?: string;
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
        if (json.code === "DUPLICATE_ACTIVE_STUDENT" && json.existingStudentCode) {
          setDuplicateConflictCode(json.existingStudentCode);
        }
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
        message: json.message || "Application submitted for desk confirmation.",
      });
    } catch {
      setSubmitError("Network error while submitting enrollment form.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto py-8 px-4 space-y-4 animate-pulse">
        <div className="h-8 w-52 rounded-control bg-sunken" />
        <div className="h-20 rounded-container bg-surface border border-line" />
        <div className="h-64 rounded-container bg-surface border border-line" />
      </div>
    );
  }

  if (loadError || !info) {
    return (
      <div className="min-h-screen bg-page p-4 flex items-center justify-center">
        <div className="bg-surface rounded-container border border-line p-6 max-w-md w-full text-center space-y-3">
          <p className="text-section font-semibold text-fg">Self-Registration Unavailable</p>
          <p className="text-secondary text-fg-2">{loadError}</p>
          <Link href="/" className={buttonClasses({ variant: "primary", size: "lg" })}>
            Back Home
          </Link>
        </div>
      </div>
    );
  }

  const branchSlug = sc?.branch.slug || info.branch.code.toLowerCase();
  const isPausedOrEnquiryOnly =
    sc &&
    (sc.branch.publicStatus !== "PUBLISHED" ||
      sc.branch.selfAdmissionMode === "ENQUIRY_ONLY");

  const stepperItems = [
    { num: 1, label: "Student & KYC" },
    { num: 2, label: "Plan & Shift" },
    { num: 3, label: "Seat Map" },
    { num: 4, label: "Fee & Submit" },
  ];

  const headerTitle =
    locale === "hi"
      ? "नामांकन आवेदन"
      : locale === "mr"
      ? "नोंदणी अर्ज"
      : "Student Enrollment";

  return (
    <div className="min-h-screen bg-page py-4 sm:py-5 px-3.5 sm:px-6 pb-24 lg:pb-14">
      <div className="max-w-5xl mx-auto space-y-5 lg:space-y-6">
        {/* Clean Banner-Free Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-line">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href={`/b/${encodeURIComponent(branchSlug)}`}
              className={buttonClasses({ variant: "ghost", size: "sm" })}
              aria-label="Back to branch page"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-7 h-7 rounded-tag bg-accent-soft border border-line text-accent flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </span>
                <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-fg truncate">
                  {info.libraryName}
                </h1>
                <Badge variant="neutral">{info.branch.code}</Badge>
              </div>
              <p className="text-caption text-fg-3 mt-0.5 truncate">
                {headerTitle} — {info.branch.name}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center p-0.5 rounded-control border border-line bg-surface">
            {(
              [
                { id: "en", label: "English" },
                { id: "hi", label: "हिन्दी" },
                { id: "mr", label: "मराठी" },
              ] as const
            ).map((lang) => (
              <Button
                key={lang.id}
                type="button"
                variant={locale === lang.id ? "primary" : "ghost"}
                size="sm"
                onClick={() => setLocale(lang.id)}
                className={`!min-h-8 !px-2.5 !py-1 !rounded-tag !text-caption ${
                  locale === lang.id ? "" : "!border-transparent !text-fg-2"
                }`}
              >
                {lang.label}
              </Button>
            ))}
          </div>
        </header>

        {isPausedOrEnquiryOnly ? (
          <Section variant="card" className="p-6 text-center space-y-3">
            <p className="text-section font-semibold text-fg">
              Online Enrollments Temporarily Paused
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
          <Section variant="card" className="max-w-2xl mx-auto p-6 text-center space-y-4 border-ok/30">
            <CheckCircle2 className="w-11 h-11 text-ok mx-auto" />
            <div className="space-y-1">
              <h2 className="text-section font-semibold text-fg">
                {result.paymentStatus === "PAID"
                  ? "Enrollment Confirmed"
                  : "Application Submitted for Verification"}
              </h2>
              <p className="text-secondary text-fg-2 max-w-lg mx-auto">
                {result.message}
              </p>
            </div>
            <div className="p-4 rounded-control bg-sunken border border-line grid grid-cols-2 sm:grid-cols-3 gap-3 text-left text-caption">
              <div>
                <p className="text-fg-3">Application Code</p>
                <p className="font-mono font-semibold text-fg">{result.studentCode}</p>
              </div>
              <div>
                <p className="text-fg-3">Selected Seat</p>
                <p className="font-mono font-semibold text-fg">
                  {result.seatCode === "TBD" ? "Select at library" : result.seatCode}
                </p>
              </div>
              <div>
                <p className="text-fg-3">
                  {result.receiptNo ? "Receipt No" : "Approval Status"}
                </p>
                <p className="font-mono font-semibold text-accent">
                  {result.receiptNo ||
                    (result.paymentStatus === "PAID"
                      ? "Confirmed"
                      : result.paymentStatus === "UTR_PENDING"
                        ? "UPI Verification Pending"
                        : "Pending Desk Confirmation")}
                </p>
              </div>
            </div>
            {result.pendingExpiresAt && (
              <p className="text-caption text-fg-3">
                Please visit the reception desk before{" "}
                <strong className="text-fg">
                  {new Date(result.pendingExpiresAt).toLocaleString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </strong>{" "}
                to complete verification and fee payment. Once confirmed, your Student App &amp; Digital ID will be unlocked.
              </p>
            )}
            {result.paymentStatus === "PAID" && result.activationToken && (
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <Link
                  href={`/student/login?handoff=${encodeURIComponent(result.activationToken)}`}
                  className={buttonClasses({ variant: "primary", size: "lg" })}
                >
                  Open Student App
                </Link>
              </div>
            )}
          </Section>
        ) : (
          <>
            {/* Identical Stepped Progress Bar */}
            <div className="bg-surface rounded-container border border-line p-4 sm:p-5">
              <div className="flex items-center justify-between relative">
                <div className="absolute left-6 right-6 top-1/2 -translate-y-1/2 h-0.5 bg-line z-0" />
                <div
                  className="absolute left-6 top-1/2 -translate-y-1/2 h-0.5 bg-accent transition-all duration-300 z-0"
                  style={{ width: `${((currentStep - 1) / 3) * 100}%` }}
                />

                {stepperItems.map((step) => {
                  const isCompleted = currentStep > step.num;
                  const isCurrent = currentStep === step.num;
                  return (
                    <div key={step.num} className="relative z-10 flex flex-col items-center">
                      <Button
                        type="button"
                        variant={isCompleted || isCurrent ? "primary" : "ghost"}
                        size="icon"
                        onClick={() => {
                          if (step.num < currentStep) setCurrentStep(step.num);
                        }}
                        disabled={step.num > currentStep}
                        className={`!w-10 !h-10 !rounded-full font-semibold text-caption ${
                          isCompleted
                            ? ""
                            : isCurrent
                            ? "ring-4 ring-accent-soft"
                            : "!bg-surface !border-2 !border-line-strong !text-ink-3"
                        }`}
                      >
                        {isCompleted ? <Check className="w-4 h-4 inline" /> : step.num}
                      </Button>
                      <span
                        className={`text-overline font-semibold mt-1.5 hidden sm:block ${
                          isCurrent ? "text-fg" : "text-fg-3"
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {(validationError || submitError) && (
              <div
                role="alert"
                className="p-3.5 rounded-control bg-bad-bg border border-line text-bad text-caption font-semibold space-y-2"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-bad shrink-0" />
                  <span>{submitError || validationError}</span>
                </div>
                {duplicateConflictCode && (
                  <label className="flex items-center gap-2 text-caption text-fg font-normal cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowFamilyMember}
                      onChange={(e) => setAllowFamilyMember(e.target.checked)}
                      className="w-4 h-4 accent-accent"
                    />
                    <span>
                      Registering another family member sharing this mobile number (active pass{" "}
                      <span className="font-mono font-semibold">{duplicateConflictCode}</span>)
                    </span>
                  </label>
                )}
              </div>
            )}

            {/* Identical Two-Column Stepped Layout (8 Cols Form + 4 Cols Live Summary) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6">
              <div className="lg:col-span-8 bg-surface rounded-container border border-line p-4 sm:p-6 space-y-5 sm:space-y-6">
                {currentStep === 1 && (
                  <Step1StudentKYC
                    variant="full"
                    defaultOptionalOpen={false}
                    formData={kycData}
                    onChange={(updates) => {
                      setKycData((prev) => ({ ...prev, ...updates }));
                      setFieldErrors((prev) => {
                        const next = { ...prev };
                        for (const k of Object.keys(updates)) delete next[k];
                        return next;
                      });
                    }}
                    errors={fieldErrors}
                  />
                )}

                {currentStep === 2 && (
                  <Step2PlanShift
                    plans={info.plans}
                    shifts={info.shifts}
                    shiftsEnabled={shiftsEnabled}
                    selectedPlanId={planId}
                    onSelectPlan={(nextPlanId) => {
                      setPlanId(nextPlanId);
                      const matched = info.plans.find((pl) => pl.id === nextPlanId);
                      if (matched?.shiftId) setShiftId(matched.shiftId);
                      if (heldSeat) void handleReleaseHold();
                    }}
                    selectedShiftId={shiftId}
                    onSelectShift={(val) => {
                      setShiftId(val);
                      if (heldSeat) void handleReleaseHold();
                    }}
                    startDate={startDate}
                    onChangeStartDate={setStartDate}
                  />
                )}

                {currentStep === 3 && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                      <div>
                        <h2 className="text-base font-semibold text-fg flex items-center gap-2">
                          <Grid3X3 className="w-5 h-5 text-accent" />
                          <span>
                            {selectedPlan?.seatType === "ROTATIONAL"
                              ? "Rotational Seating Pass"
                              : shiftsEnabled && selectedShift?.name
                              ? `Choose Your Seat (${selectedShift.name})`
                              : "Choose Your Seat"}
                          </span>
                        </h2>
                        <p className="text-caption text-fg-3 mt-0.5">
                          {selectedPlan?.seatType === "ROTATIONAL"
                            ? "No seat assignment needed for this plan."
                            : "Tap an available seat on the floor map, or skip to choose one at the library."}
                        </p>
                      </div>
                      {heldSeat && (
                        <div className="flex items-center gap-2">
                          <Badge variant="active">
                            <span className="font-mono">Selected: {heldSeat.seatCode}</span>
                          </Badge>
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            onClick={() => void handleReleaseHold()}
                            className="!min-h-8 !px-1 !text-caption !text-fg-3 underline"
                          >
                            Clear
                          </Button>
                        </div>
                      )}
                    </div>

                    {holdError && <p className="text-caption text-bad">{holdError}</p>}

                    {selectedPlan?.seatType === "ROTATIONAL" ? (
                      <div className="p-4 rounded-control bg-sunken border border-line text-caption text-fg-2">
                        This plan includes rotational seating access — no fixed seat selection is needed.
                      </div>
                    ) : (
                      <>
                        {skipSeatAtLibrary && !heldSeat ? (
                          <div className="p-3.5 rounded-control bg-accent-soft border border-accent/25 flex flex-wrap items-center justify-between gap-2.5 text-caption">
                            <span className="font-medium text-fg">
                              Seat selection skipped — you can choose your seat when you visit the library.
                            </span>
                            <Button
                              type="button"
                              variant="link"
                              size="sm"
                              onClick={() => setSkipSeatAtLibrary(false)}
                              className="!min-h-8 !text-caption"
                            >
                              Pick on map instead
                            </Button>
                          </div>
                        ) : (
                          <div className="p-3.5 rounded-control bg-sunken border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="min-w-0">
                              <p className="text-caption font-semibold text-fg">
                                Not sure which seat to pick?
                              </p>
                              <p className="text-caption text-fg-3">
                                Skip for now and select your seat in person at the library desk.
                              </p>
                            </div>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={handleSkipSeatSelection}
                              className="!bg-surface !border !border-line-strong shrink-0 w-full sm:w-auto"
                            >
                              Skip &amp; select at library
                            </Button>
                          </div>
                        )}

                        {freeSeatCount === 0 && visualSeats.length > 0 ? (
                          <div className="p-4 rounded-control bg-warn-bg border border-warn/30 space-y-2">
                            <p className="text-caption text-warn font-medium">
                              {shiftsEnabled
                                ? "No reserved desks are free in this shift right now."
                                : "No reserved desks are free right now."}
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
                                {shiftsEnabled ? "Join Shift Waitlist Instead" : "Join Waitlist Instead"}
                              </Button>
                            )}
                          </div>
                        ) : (
                          <VisualSeatMapPicker
                            rooms={visualRooms}
                            seats={visualSeats}
                            floor={seatFloor}
                            onSelectFloor={setSeatFloor}
                            selectedSeatId={heldSeat?.seatId || ""}
                            onSelectSeat={(sid) => void handleHoldSeat(sid)}
                            requiredSeatType={selectedPlan?.seatType}
                            disabled={holdBusy}
                            studentFacing
                          />
                        )}
                      </>
                    )}
                  </div>
                )}

                {currentStep === 4 && (
                  <div className="space-y-5">
                    <div className="border-b border-line pb-3">
                      <h2 className="text-base font-semibold text-fg flex items-center gap-2">
                        <CreditCard className="w-5 h-5 text-accent" />
                        <span>Fee Payment &amp; Submit</span>
                      </h2>
                      <p className="text-caption text-fg-3 mt-0.5">
                        Step 4: Choose how you will pay. Reception verifies your details and confirms your pass.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
                        Pay at Desk (Cash / UPI)
                      </Button>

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
                          Enter your 12-digit UTR / UPI reference number after paying for desk verification.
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

                    <div className="p-3.5 rounded-control bg-sunken border border-line text-caption text-fg-2">
                      Student App access and your Digital ID Card remain locked until an operator checks your submitted form, accepts fees, and confirms your enrollment.
                    </div>
                  </div>
                )}

                {/* Navigation Footer (sticky on mobile/tablet so handlers stay reachable) */}
                <div className="sticky bottom-0 z-30 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-surface/95 backdrop-blur-sm border-t border-line rounded-b-container shadow-lift lg:static lg:mx-0 lg:px-0 lg:py-0 lg:pt-4 lg:rounded-none lg:bg-transparent lg:backdrop-blur-none lg:shadow-none flex items-center justify-between gap-2.5">
                  {currentStep > 1 ? (
                    <Button type="button" variant="secondary" size="lg" onClick={handleBack}>
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back</span>
                    </Button>
                  ) : (
                    <div />
                  )}

                  {currentStep < 4 ? (
                    <Button
                      type="button"
                      size="lg"
                      onClick={() => {
                        if (
                          currentStep === 3 &&
                          !heldSeat &&
                          selectedPlan?.seatType !== "ROTATIONAL"
                        ) {
                          handleSkipSeatSelection();
                          return;
                        }
                        handleNext();
                      }}
                      className="flex-1 sm:flex-initial"
                    >
                      <span>
                        {currentStep === 3 &&
                        !heldSeat &&
                        selectedPlan?.seatType !== "ROTATIONAL"
                          ? "Skip & Continue"
                          : "Continue"}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="lg"
                      disabled={submitting}
                      loading={submitting}
                      onClick={() => void handleSubmit()}
                      className="flex-1 sm:flex-initial whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {submitting
                          ? "Submitting..."
                          : paymentOption === "ONLINE_SANDBOX"
                          ? `Pay ${formatPaise(totalIntakePaise)} & Confirm`
                          : "Submit Application"}
                      </span>
                    </Button>
                  )}
                </div>
              </div>

              {/* Live Summary Sidebar (4 Cols) */}
              <div className="lg:col-span-4 bg-surface rounded-container border border-line p-5 space-y-4 self-start">
                <h3 className="text-overline font-semibold text-fg uppercase tracking-wider pb-2 border-b border-line">
                  Application Summary
                </h3>

                <div className="space-y-3 text-caption">
                  <div>
                    <span className="text-fg-3 block text-overline font-medium">Applicant</span>
                    <span className="font-semibold text-fg text-sm">
                      {kycData.fullName || "—"}
                    </span>
                    <span className="tabular-nums text-fg-3 block">{kycData.phone || "—"}</span>
                  </div>

                  <div className="pt-2 border-t border-line">
                    <span className="text-fg-3 block text-overline font-medium">
                      {shiftsEnabled ? "Plan & Shift" : "Plan"}
                    </span>
                    <span className="font-semibold text-fg">{selectedPlan?.name || "—"}</span>
                    {shiftsEnabled && (
                      <span className="text-fg-2 block">
                        {selectedShift
                          ? `${selectedShift.name} (${selectedShift.startTime} – ${selectedShift.endTime})`
                          : "—"}
                      </span>
                    )}
                  </div>

                  <div className="pt-2 border-t border-line">
                    <span className="text-fg-3 block text-overline font-medium">Selected Seat</span>
                    <span className="font-semibold text-accent text-sm font-mono">
                      {heldSeat
                        ? `Seat ${heldSeat.seatCode}`
                        : selectedPlan?.seatType === "ROTATIONAL"
                        ? "Rotational Pool"
                        : "Select at library"}
                    </span>
                  </div>

                  {charge && (
                    <div className="pt-2 border-t border-line">
                      <span className="text-fg-3 block text-overline font-medium">Validity</span>
                      <span className="tabular-nums text-fg-2">
                        {startDate} to {charge.endDate}
                      </span>
                      <span className="text-overline text-fg-3 block">
                        ({charge.daysCovered} days)
                      </span>
                    </div>
                  )}

                  <div className="pt-3 border-t border-line space-y-1.5 font-medium">
                    <div className="flex justify-between">
                      <span className="text-fg-3">Plan Fee:</span>
                      <span className="font-semibold text-fg tabular-nums">
                        {formatPaise(effectivePlanFeePaise)}
                      </span>
                    </div>
                    {registrationFeePaise > 0 && (
                      <div className="flex justify-between">
                        <span className="text-fg-3">Registration Fee:</span>
                        <span className="font-semibold text-fg tabular-nums">
                          {formatPaise(registrationFeePaise)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-fg-3">Security Deposit:</span>
                      <span className="font-semibold text-fg tabular-nums">
                        {formatPaise(depositPaise)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm font-semibold text-fg pt-1 border-t border-line">
                      <span>Total Payable:</span>
                      <span className="tabular-nums">{formatPaise(totalIntakePaise)}</span>
                    </div>
                    {sc?.branch.gstin && totalIntakePaise > depositPaise && (() => {
                      const tax = computeGstBreakupPaise({
                        grossTotalPaise: totalIntakePaise,
                        depositPaise,
                        gstin: sc.branch.gstin,
                        sacCode: LIBRARY_SAC_CODE,
                      });
                      return (
                        <div className="pt-1.5 text-overline text-fg-3 space-y-0.5 font-normal">
                          <div className="flex justify-between gap-2 tabular-nums">
                            <span>Includes 18% GST on fees (CGST {tax.cgstRatePercent}% + SGST {tax.sgstRatePercent}%)</span>
                            <span>{formatPaise(tax.totalTaxPaise)}</span>
                          </div>
                          {depositPaise > 0 && (
                            <p>Refundable security deposit is outside GST.</p>
                          )}
                          <p className="font-mono">
                            GSTIN {sc.branch.gstin} | SAC {tax.sacCode}
                          </p>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>
          </>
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
