"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ArrowLeft,
  Building2,
  CheckCircle2,
  AlertCircle,
  Check,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { PaymentMethod, type RoomLayout } from "@/types";
import { formatPaise, paiseToRupees, rupeesToPaise } from "@/lib/money";
import { computePlanAdmissionCharge } from "@/lib/domain/billing-rules";
import { validateMinorGuardianConsent, CURRENT_PRIVACY_NOTICE_VERSION } from "@/lib/domain/dpdp";
import { SubpageHeader } from "@/components/ui/SubpageHeader";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { Step1StudentKYC, StudentKYCData } from "@/components/admissions/Step1StudentKYC";
import { Step2PlanShift } from "@/components/admissions/Step2PlanShift";
import { Step3SeatPicker } from "@/components/admissions/Step3SeatPicker";
import { Step4Commercials } from "@/components/admissions/Step4Commercials";
import { Step5ReviewEnact } from "@/components/admissions/Step5ReviewEnact";

function NewAdmissionContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectSeatId = searchParams.get("preselectSeat");
  const preselectShiftId = searchParams.get("preselectShift");
  const preselectLeadId = searchParams.get("leadId");
  const preselectWaitlistId = searchParams.get("waitlistId");
  const admissionMode: "wizard" | "quick" =
    searchParams.get("mode") === "quick" ? "quick" : "wizard";

  const {
    students,
    seats,
    shifts,
    shiftsEnabled,
    plans,
    admitNewStudent,
    getSeatForShift,
    hasUserPermission,
    isAuthReady,
    isHydrating,
    sessionUser,
    currentBranchId,
    branches,
  } = useStudySpace();
  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const canAdmitStudent = hasUserPermission("ADMISSION_CREATE");

  const [currentStep, setCurrentStep] = useState<number>(1);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [rulesAccepted, setRulesAccepted] = useState<boolean>(true);
  const [allowSharedFamilyPhone, setAllowSharedFamilyPhone] = useState<boolean>(false);
  const [convertingLead, setConvertingLead] = useState<{
    id: string;
    leadCode: string;
    source: string;
    fullName: string;
  } | null>(null);

  // Form State: Step 1 (KYC)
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

  const phoneDigits = kycData.phone.replace(/\D/g, "").slice(-10);
  const duplicateStudentMatch = React.useMemo(() => {
    if (phoneDigits.length < 10) return null;
    const match = students.find((s) => {
      const activeStatus =
        s.status === "ACTIVE" || s.status === "EXPIRING" || s.status === "OVERDUE" || s.status === "GRACE";
      return activeStatus && s.phone.replace(/\D/g, "").slice(-10) === phoneDigits;
    });
    return match ? { id: match.id, fullName: match.fullName, studentCode: match.studentCode } : null;
  }, [students, phoneDigits]);

  const activeBranches = React.useMemo(() => {
    const filtered = branches.filter((b) => b.isActive !== false);
    return filtered.length > 0 ? filtered : branches;
  }, [branches]);
  const defaultBranchIdForCatalog =
    activeBranches.find((b) => b.isDefault)?.id || activeBranches[0]?.id || "";
  const preselectedSeatBranchId = preselectSeatId
    ? seats.find((s) => s.id === preselectSeatId)?.branchId
    : undefined;
  const [selectedTargetBranchId, setSelectedTargetBranchId] = useState<string>("");
  const showBranchSelector =
    activeBranches.length > 1 && (!currentBranchId || currentBranchId === "ALL");
  const activeBranchCatalogId =
    currentBranchId && currentBranchId !== "ALL" && activeBranches.length > 0
      ? currentBranchId
      : selectedTargetBranchId && activeBranches.some((b) => b.id === selectedTargetBranchId)
      ? selectedTargetBranchId
      : preselectedSeatBranchId || defaultBranchIdForCatalog;

  const availablePlans = React.useMemo(
    () =>
      plans.filter(
        (p) =>
          p.isActive !== false &&
          (!p.branchId || !activeBranchCatalogId || p.branchId === activeBranchCatalogId)
      ),
    [plans, activeBranchCatalogId]
  );

  const availableShifts = React.useMemo(
    () =>
      shifts.filter(
        (s) =>
          s.isActive !== false &&
          (!s.branchId || !activeBranchCatalogId || s.branchId === activeBranchCatalogId)
      ),
    [shifts, activeBranchCatalogId]
  );

  // Form State: Step 2 (Plan & Shift)
  const [selectedPlanId, setSelectedPlanId] = useState<string>(availablePlans[0]?.id || "");
  const [selectedShiftId, setSelectedShiftId] = useState<string>(
    preselectShiftId || availableShifts[0]?.id || ""
  );
  const [startDate, setStartDate] = useState<string>(new Date().toISOString().split("T")[0]);

  useRegisterMobileActions({ chromeMode: "focused-mobile" }, []);

  useEffect(() => {
    if (availablePlans.length > 0 && !availablePlans.some((p) => p.id === selectedPlanId)) {
      setSelectedPlanId(availablePlans[0].id);
    }
  }, [availablePlans, selectedPlanId]);

  useEffect(() => {
    if (availableShifts.length > 0 && !availableShifts.some((s) => s.id === selectedShiftId)) {
      setSelectedShiftId(availableShifts[0].id);
    }
  }, [availableShifts, selectedShiftId]);

  // Prefill admission intake when converting from a Lead (?leadId=...)
  useEffect(() => {
    if (!preselectLeadId || !authReady) return;
    let cancelled = false;
    fetch(`/api/student-leads/${encodeURIComponent(preselectLeadId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(async (data) => {
        if (cancelled || !data?.lead) return;
        const l = data.lead as {
          id: string;
          leadCode: string;
          branchId?: string;
          fullName: string;
          phone: string;
          phoneMasked?: boolean;
          email?: string;
          source: string;
          examGoal?: string;
          notes?: string;
          preferredShiftId?: string;
        };
        let resolvedPhone = l.phone;
        if (l.phoneMasked) {
          const uRes = await fetch(
            `/api/student-leads/${encodeURIComponent(l.id)}/unmask`,
            { method: "POST" }
          );
          if (uRes.ok) {
            const uData = await uRes.json().catch(() => ({}));
            if (uData.phone) resolvedPhone = uData.phone;
          }
        }
        if (cancelled) return;
        setConvertingLead({
          id: l.id,
          leadCode: l.leadCode,
          source: l.source,
          fullName: l.fullName,
        });
        setKycData((prev) => ({
          ...prev,
          fullName: prev.fullName || l.fullName,
          phone: prev.phone || (resolvedPhone.includes("*") ? "" : resolvedPhone),
          email: prev.email || l.email || "",
          academicGoal: l.examGoal || prev.academicGoal,
          notes: prev.notes || l.notes || `Converted from enquiry ${l.leadCode} (${l.source})`,
        }));
        if (l.branchId && (!currentBranchId || currentBranchId === "ALL")) {
          setSelectedTargetBranchId(l.branchId);
        }
        if (l.preferredShiftId) {
          setSelectedShiftId(l.preferredShiftId);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [preselectLeadId, authReady]);

  // Prefill admission intake when converting from a Waitlist entry (?waitlistId=...)
  useEffect(() => {
    if (!preselectWaitlistId || !authReady) return;
    let cancelled = false;
    fetch("/api/waitlist")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !Array.isArray(data?.waitlist)) return;
        const entry = (data.waitlist as Array<{
          id: string;
          studentName: string;
          phone: string;
          preferredShiftId?: string;
          preferredFloor?: number;
          preferredZone?: string;
          notes?: string;
          leadId?: string;
        }>).find((w) => w.id === preselectWaitlistId);
        if (!entry) return;
        setKycData((prev) => ({
          ...prev,
          fullName: prev.fullName || entry.studentName,
          phone: prev.phone || entry.phone,
          notes:
            prev.notes ||
            entry.notes ||
            `Converted from waitlist${entry.preferredFloor ? ` (Floor ${entry.preferredFloor})` : ""}`,
        }));
        if (entry.preferredShiftId) {
          setSelectedShiftId(entry.preferredShiftId);
        }
        if (entry.preferredFloor) {
          setSeatFloor(entry.preferredFloor);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [preselectWaitlistId, authReady]);

  // Form State: Step 3 (Seat)
  const [roomLayouts, setRoomLayouts] = useState<RoomLayout[]>([]);
  const [loadedLayoutKey, setLoadedLayoutKey] = useState<string | null>(null);
  const [selectedSeatId, setSelectedSeatId] = useState<string>(preselectSeatId || "");
  const [seatFloor, setSeatFloor] = useState<number>(() => {
    if (preselectSeatId) {
      const target = seats.find((s) => s.id === preselectSeatId);
      if (target) return target.floor;
    }
    return 1;
  });

  const layoutTargetKey = `${sessionUser?.tenantId || "default"}:${activeBranchCatalogId || "default"}`;
  const isLoadingLayouts = !authReady || loadedLayoutKey !== layoutTargetKey;
  const effectiveRoomLayouts = loadedLayoutKey === layoutTargetKey ? roomLayouts : [];

  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    const branchParam = activeBranchCatalogId
      ? `?branchId=${encodeURIComponent(activeBranchCatalogId)}`
      : "";
    fetch(`/api/seats/layout${branchParam}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.layouts)) {
          setRoomLayouts(data.layouts);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          setLoadedLayoutKey(layoutTargetKey);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, activeBranchCatalogId, layoutTargetKey]);

  // Form State: Step 4 (Commercials)
  const [deposit, setDeposit] = useState<number>(200);
  const [customPaidAmount, setCustomPaidAmount] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("UPI");
  const [paymentRef, setPaymentRef] = useState<string>("");

  // Resolving selected objects
  const plan = availablePlans.find((p) => p.id === selectedPlanId) || availablePlans[0];
  const shift = availableShifts.find((s) => s.id === selectedShiftId) || availableShifts[0];
  const prevPlanIdRef = React.useRef<string>("");

  useEffect(() => {
    if (!plan) return;
    if (plan.shiftId && availableShifts.some((s) => s.id === plan.shiftId) && selectedShiftId !== plan.shiftId) {
      setSelectedShiftId(plan.shiftId);
    }
    if (prevPlanIdRef.current !== plan.id) {
      prevPlanIdRef.current = plan.id;
      if (plan.depositPaise !== undefined) {
        setDeposit(paiseToRupees(plan.depositPaise));
      } else {
        setDeposit(200);
      }
    }
  }, [plan, availableShifts, selectedShiftId]);

  const planCharge = plan ? computePlanAdmissionCharge({ plan, startDate }) : null;
  const effectivePlanFeePaise = planCharge?.feePaise ?? 0;
  const registrationFeePaise = planCharge?.registrationFeePaise ?? 0;
  const depositPaise = rupeesToPaise(deposit);
  const totalChargePaise = effectivePlanFeePaise + registrationFeePaise + depositPaise;
  const totalCharge = paiseToRupees(totalChargePaise);
  const paidAmountPaise =
    customPaidAmount !== null ? rupeesToPaise(customPaidAmount) : totalChargePaise;
  const paidAmount = paiseToRupees(paidAmountPaise);
  const balanceDuePaise = Math.max(0, totalChargePaise - paidAmountPaise);

  // Shift-aware seats for the picker (always scoped to the active target branch)
  const branchScopedSeats =
    activeBranchCatalogId && branches.length > 0
      ? seats.filter((s) => (s.branchId || defaultBranchIdForCatalog) === activeBranchCatalogId)
      : seats;
  const shiftAwareSeats = branchScopedSeats.map((s) =>
    getSeatForShift(s, selectedShiftId)
  );
  const selectedSeat = shiftAwareSeats.find((s) => s.id === selectedSeatId);

  useEffect(() => {
    if (plan?.seatType && selectedSeat && selectedSeat.type !== plan.seatType) {
      setSelectedSeatId("");
    }
  }, [plan?.seatType, selectedSeat]);

  // Compute End Date
  const computeEndDate = () => {
    if (planCharge) return planCharge.endDate;
    const d = new Date(startDate || new Date().toISOString().split("T")[0]);
    d.setDate(d.getDate() + (plan?.durationDays ?? 30));
    return d.toISOString().split("T")[0];
  };

  // Step 1 Validation
  const validateStep1 = () => {
    const errors: Record<string, string> = {};
    if (!kycData.fullName.trim() || kycData.fullName.trim().length < 2) {
      errors.fullName = "Please enter member's full name (minimum 2 characters).";
    }
    const cleanPhone = kycData.phone.replace(/\D/g, "");
    if (cleanPhone.length < 10) {
      errors.phone = "Please enter a valid 10-digit mobile number.";
    }
    if (admissionMode !== "quick") {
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
    }
    if (kycData.privacyNoticeAccepted === false) {
      errors.privacyNotice = "Member must accept Library Rules & Privacy Notice before enrollment.";
    }
    if (duplicateStudentMatch && !allowSharedFamilyPhone) {
      errors.phone = `Mobile number already active for ${duplicateStudentMatch.fullName} (${duplicateStudentMatch.studentCode}). Confirm shared family number to continue.`;
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return Object.values(errors)[0];
    }
    return null;
  };

  // Step 3 Validation
  const validateStep3 = () => {
    if (!selectedSeatId) {
      return "Please select an available seat from the floor grid.";
    }
    const seatObj = shiftAwareSeats.find((s) => s.id === selectedSeatId);
    if (!seatObj || (seatObj.status !== "AVAILABLE" && seatObj.type !== "ROTATIONAL") || seatObj.status === "BLOCKED") {
      return `Seat ${seatObj?.seatCode || selectedSeatId} is not available. Please choose an open station.`;
    }
    if (plan?.seatType && seatObj.type !== plan.seatType) {
      return `Seat ${seatObj.seatCode} is ${seatObj.type === "ROTATIONAL" ? "Rotational Pool" : "Reserved"}, which does not match ${plan.name}.`;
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
    if (currentStep === 3) {
      const err = validateStep3();
      if (err) {
        setValidationError(err);
        return;
      }
    }
    setCurrentStep((prev) => Math.min(prev + 1, 5));
  };

  const handleBack = () => {
    setValidationError(null);
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  const handleFinalSubmit = async () => {
    setValidationError(null);
    const err1 = validateStep1();
    if (err1) {
      setValidationError(err1);
      setCurrentStep(1);
      return;
    }
    if (!plan || (shiftsEnabled && !shift)) {
      setValidationError("Plans and shifts are still loading from the database. Please try again.");
      setCurrentStep(2);
      return;
    }
    const err3 = validateStep3();
    if (err3) {
      setValidationError(err3);
      setCurrentStep(3);
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanPhone = kycData.phone.trim();
      const cleanDigits = cleanPhone.replace(/\D/g, "");
      const generatedEmail = kycData.email.trim() || `${cleanDigits}@studyspace.local`;

      const notesWithGoal = kycData.notes?.trim() || undefined;

      if (!plan || (shiftsEnabled && !shift)) {
        setValidationError("Select a plan and shift (or configure them in Settings) before admitting.");
        setIsSubmitting(false);
        return;
      }

      const isQuick = admissionMode === "quick";
      const res = await admitNewStudent({
        fullName: kycData.fullName.trim(),
        phone: cleanPhone,
        email: generatedEmail,
        kycType: isQuick && !kycData.kycDocNumber?.trim() && !kycData.kycDocUrl ? "" : kycData.kycType,
        kycDocNumber: isQuick ? undefined : kycData.kycDocNumber?.trim() || undefined,
        kycDocUrl: isQuick ? undefined : kycData.kycDocUrl?.trim() || undefined,
        emergencyContact: isQuick ? "" : kycData.emergencyContact.trim(),
        dateOfBirth: isQuick ? undefined : kycData.dateOfBirth || undefined,
        gender: isQuick ? undefined : kycData.gender || undefined,
        address: isQuick ? undefined : kycData.address?.trim() || undefined,
        examTarget: isQuick ? undefined : kycData.academicGoal || undefined,
        avatarUrl: isQuick ? undefined : kycData.avatarUrl || undefined,
        guardianName: isQuick ? undefined : kycData.guardianName?.trim() || undefined,
        guardianPhone: isQuick ? undefined : kycData.guardianPhone?.trim() || undefined,
        guardianConsentGiven: isQuick ? false : Boolean(kycData.guardianConsentGiven),
        allowSharedFamilyPhone,
        privacyNoticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
        planId: plan.id,
        shiftId: shift?.id || "",
        seatId: selectedSeatId,
        startDate,
        fee: paiseToRupees(effectivePlanFeePaise + registrationFeePaise),
        feePaise: effectivePlanFeePaise + registrationFeePaise,
        deposit,
        depositPaise,
        paidAmount,
        paidAmountPaise,
        paymentMethod,
        paymentRef: paymentRef.trim() || undefined,
        notes: isQuick ? undefined : notesWithGoal,
        ...(convertingLead
          ? {
              leadId: convertingLead.id,
              acquisitionSource: convertingLead.source,
            }
          : {}),
        ...(preselectWaitlistId ? { waitlistId: preselectWaitlistId } : {}),
      });

      if (res.success) {
        router.push("/students");
      } else {
        setValidationError(res.message || "Failed to complete enrollment.");
      }
    } catch (err) {
      setValidationError(
        err instanceof Error && err.message
          ? err.message
          : "Network error — could not complete enrollment. Your entries are preserved."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const stepperItems = [
    { num: 1, label: "Member & KYC" },
    { num: 2, label: shiftsEnabled ? "Plan & Shift" : "Plan" },
    { num: 3, label: "Seat Locking" },
    { num: 4, label: "Commercials" },
    { num: 5, label: "Review & Enact" },
  ];

  if (!authReady || (Boolean(isHydrating) && plans.length === 0 && shifts.length === 0)) {
    return (
      <div
        data-testid="loading-skeleton"
        aria-busy="true"
        className="max-w-5xl mx-auto space-y-4 animate-pulse"
      >
        <div className="h-7 w-48 rounded-control bg-sunken" />
        <div className="h-48 rounded-container bg-surface border border-line" />
      </div>
    );
  }

  if (isPlatformAdmin) {
    return (
      <div className="max-w-xl mx-auto mt-10 bg-surface rounded-container border border-line p-6 space-y-4 text-center">
        <AlertCircle className="w-10 h-10 text-warn mx-auto" />
        <div className="space-y-1">
          <h1 className="text-sheet-title font-semibold text-fg">
            Platform Admin Console Scope
          </h1>
          <p className="text-caption text-fg-3">
            Platform Admin accounts manage SaaS tenants from the Platform Console rather than admitting library students.
          </p>
        </div>
        <Button onClick={() => router.push("/settings")}>
          <ArrowLeft className="w-4 h-4" />
          Open Settings
        </Button>
      </div>
    );
  }

  if (!canAdmitStudent) {
    return (
      <div className="max-w-xl mx-auto mt-10 bg-surface rounded-container border border-line p-6 space-y-4 text-center">
        <AlertCircle className="w-10 h-10 text-warn mx-auto" />
        <div className="space-y-1">
          <h1 className="text-sheet-title font-semibold text-fg">
            Enrollment Access Restricted
          </h1>
          <p className="text-caption text-fg-3">
            Your role does not currently have the ADMISSION_CREATE permission. Ask a Library Owner or Manager to enable it in Settings.
          </p>
        </div>
        <Button onClick={() => router.push("/dashboard")}>
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5 lg:space-y-6">
      <SubpageHeader
        bleed="mobile-only"
        backHref={preselectLeadId ? `/leads/${preselectLeadId}` : "/students"}
        backAriaLabel="Back"
        title={admissionMode === "quick" ? "Walk-In Enrollment" : "New Enrollment"}
        rightActions={
          admissionMode === "wizard" ? (
            <Badge variant="active">Step {currentStep} of 5</Badge>
          ) : undefined
        }
      />

      {/* Desktop Module Title */}
      <div className="hidden lg:flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl leading-7 font-semibold tracking-tight text-fg truncate">
          {admissionMode === "quick" ? "Quick Walk-In Enrollment" : "New Member Enrollment"}
        </h1>
        {admissionMode === "wizard" && (
          <Badge variant="active">Step {currentStep} of 5</Badge>
        )}
      </div>

      {/* Multi-Branch Target Selector when top header is on All Branches */}
      {showBranchSelector && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-control border border-line bg-surface">
          <span className="inline-flex items-center gap-2 text-caption font-medium text-fg-2">
            <Building2 className="w-4 h-4 text-accent shrink-0" />
            <span>Enrolling at Branch</span>
          </span>
          <SelectDropdown
            aria-label="Enrolling at Branch"
            data-testid="admissions-branch-select"
            variant="compact"
            value={activeBranchCatalogId}
            onChange={(e) => {
              setSelectedTargetBranchId(e.target.value);
              setSelectedSeatId("");
              setSeatFloor(1);
              setValidationError(null);
            }}
            options={activeBranches.map((b) => ({
              value: b.id,
              label: `${b.name} (${b.code})`,
            }))}
          />
        </div>
      )}

      {/* Stepper Progress Bar (Wizard Mode only) */}
      {admissionMode === "wizard" && (
      <div className="bg-surface rounded-container border border-line p-4 sm:p-5">
        <div className="flex items-center justify-between relative">
          <div className="absolute left-6 right-6 top-1/2 -translate-y-1/2 h-0.5 bg-line z-0" />
          <div
            className="absolute left-6 top-1/2 -translate-y-1/2 h-0.5 bg-accent transition-all duration-300 z-0"
            style={{ width: `${((currentStep - 1) / 4) * 100}%` }}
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
                  className={`!w-11 !h-11 !rounded-full font-semibold text-caption ${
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
      )}

      {/* Validation Error Banner */}
      {convertingLead && (
        <div className="p-3.5 rounded-control bg-accent-soft border border-line text-fg text-caption font-medium flex flex-wrap items-center justify-between gap-2">
          <span>
            Converting Enquiry <strong className="font-mono">{convertingLead.leadCode}</strong> ({convertingLead.source}) for{" "}
            <strong>{convertingLead.fullName}</strong>. Completing enrollment automatically marks this enquiry Won.
          </span>
        </div>
      )}
      {validationError && (
        <div className="p-3.5 rounded-control bg-bad-tint border border-line text-bad text-caption font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-bad shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Step Form Container (8 Cols) */}
        <div className="lg:col-span-8 bg-surface rounded-container border border-line p-4 sm:p-6 space-y-5 sm:space-y-6">
          {/* STEP 1 (or all sections stacked in Quick Walk-In Mode) */}
          {(admissionMode === "quick" || currentStep === 1) && (
            <Step1StudentKYC
              variant={admissionMode === "quick" ? "quick" : "full"}
              formData={kycData}
              duplicateStudent={duplicateStudentMatch}
              allowSharedFamilyPhone={allowSharedFamilyPhone}
              onToggleSharedFamily={setAllowSharedFamilyPhone}
              onChange={(updates) => {
                setKycData((prev) => ({ ...prev, ...updates }));
                if (updates.phone !== undefined) {
                  setAllowSharedFamilyPhone(false);
                }
                setFieldErrors((prev) => {
                  const next = { ...prev };
                  for (const k of Object.keys(updates)) {
                    delete next[k];
                  }
                  return next;
                });
              }}
              errors={fieldErrors}
            />
          )}

          {/* STEP 2 */}
          {(admissionMode === "quick" || currentStep === 2) && (
            <div className={admissionMode === "quick" ? "pt-6 border-t border-line" : ""}>
              <Step2PlanShift
                plans={availablePlans}
                shifts={availableShifts}
                shiftsEnabled={shiftsEnabled}
                selectedPlanId={selectedPlanId}
                onSelectPlan={setSelectedPlanId}
                selectedShiftId={selectedShiftId}
                onSelectShift={setSelectedShiftId}
                startDate={startDate}
                onChangeStartDate={setStartDate}
              />
            </div>
          )}

          {/* STEP 3 */}
          {(admissionMode === "quick" || currentStep === 3) && (
            <div className={admissionMode === "quick" ? "pt-6 border-t border-line" : ""}>
              <Step3SeatPicker
                seats={shiftAwareSeats}
                layouts={effectiveRoomLayouts}
                isLoadingLayouts={isLoadingLayouts}
                shift={shift}
                floor={seatFloor}
                onSelectFloor={setSeatFloor}
                selectedSeatId={selectedSeatId}
                onSelectSeat={setSelectedSeatId}
                requiredSeatType={plan?.seatType}
                error={validationError || undefined}
              />
            </div>
          )}

          {/* STEP 4 */}
          {(admissionMode === "quick" || currentStep === 4) && (
            <div className={admissionMode === "quick" ? "pt-6 border-t border-line" : ""}>
              <Step4Commercials
                plan={plan}
                startDate={startDate}
                deposit={deposit}
                onChangeDeposit={setDeposit}
                paidAmount={paidAmount}
                onChangePaidAmount={setCustomPaidAmount}
                paymentMethod={paymentMethod}
                onChangePaymentMethod={setPaymentMethod}
                paymentRef={paymentRef}
                onChangePaymentRef={setPaymentRef}
              />
            </div>
          )}

          {/* STEP 5 */}
          {admissionMode === "wizard" && currentStep === 5 && (
            <Step5ReviewEnact
              kycData={kycData}
              plan={plan}
              shift={shift}
              seat={selectedSeat || shiftAwareSeats[0]}
              startDate={startDate}
              deposit={deposit}
              paidAmount={paidAmount}
              paymentMethod={paymentMethod}
              paymentRef={paymentRef}
              rulesAccepted={rulesAccepted}
              onChangeRulesAccepted={setRulesAccepted}
              isSubmitting={isSubmitting}
            />
          )}

          {/* Stepper / Quick Submit Navigation Buttons (sticky on mobile/tablet) */}
          <div className="sticky bottom-0 z-30 -mx-4 -mb-4 sm:-mx-6 sm:-mb-6 px-4 sm:px-6 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-surface border-t border-line rounded-b-container lg:static lg:mx-0 lg:mb-0 lg:px-0 lg:py-0 lg:pt-4 lg:rounded-none lg:bg-transparent flex justify-between items-center gap-2.5">
            {admissionMode === "wizard" && currentStep > 1 ? (
              <Button
                variant="secondary"
                size="lg"
                data-testid="admissions-back-btn"
                onClick={handleBack}
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </Button>
            ) : (
              <div />
            )}

            {admissionMode === "wizard" && currentStep < 5 ? (
              <Button
                size="lg"
                data-testid="admissions-continue-btn"
                onClick={handleNext}
                className="flex-1 sm:flex-initial"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </Button>
            ) : (
              <Button
                size="lg"
                data-testid="admissions-submit-btn"
                disabled={
                  isSubmitting ||
                  (admissionMode === "wizard" && currentStep === 5 && !rulesAccepted)
                }
                onClick={handleFinalSubmit}
                className="flex-1 sm:flex-initial"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isSubmitting ? "Saving Enrollment..." : "Complete Enrollment & Print Receipt"}
              </Button>
            )}
          </div>
        </div>

        {/* Live Summary Sidebar (4 Cols) */}
        <div className="lg:col-span-4 bg-surface rounded-container border border-line p-5 space-y-4 self-start">
          <h3 className="text-overline font-semibold text-fg uppercase tracking-wider pb-2 border-b border-line">
            Intake Summary
          </h3>

          <div className="space-y-3 text-caption">
            <div>
              <span className="text-fg-3 block text-overline font-medium">Candidate</span>
              <span className="font-semibold text-fg text-sm">
                {kycData.fullName || "—"}
              </span>
              <span className="tabular-nums text-fg-3 block">{kycData.phone || "—"}</span>
            </div>

            <div className="pt-2 border-t border-line">
              <span className="text-fg-3 block text-overline font-medium">Plan &amp; Shift</span>
              <span className="font-semibold text-fg">{plan?.name || "—"}</span>
              <span className="text-fg-2 block">
                {shift ? `${shift.name} (${shift.startTime} – ${shift.endTime})` : "—"}
              </span>
            </div>

            <div className="pt-2 border-t border-line">
              <span className="text-fg-3 block text-overline font-medium">Allocated Desk</span>
              <span className="font-semibold text-accent text-sm font-mono">
                {selectedSeat
                  ? `Seat ${selectedSeat.seatCode} (Floor ${selectedSeat.floor})`
                  : "Not Selected"}
              </span>
            </div>

            <div className="pt-2 border-t border-line">
              <span className="text-fg-3 block text-overline font-medium">Active Validity</span>
              <span className="tabular-nums text-fg-2">
                {startDate} to {computeEndDate()}
              </span>
              <span className="text-overline text-fg-3 block font-medium">
                ({planCharge?.daysCovered ?? plan?.durationDays ?? 30} days{planCharge?.isProRated ? ", pro-rated" : ""})
              </span>
            </div>

            <div className="pt-3 border-t border-line space-y-1.5 font-medium">
              <div className="flex justify-between">
                <span className="text-fg-3">
                  Plan Fee{planCharge?.isProRated ? " (Pro-rated)" : ""}:
                </span>
                <span className="font-semibold text-fg tabular-nums">
                  {plan ? formatPaise(effectivePlanFeePaise) : "—"}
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
                <span className="font-semibold text-fg tabular-nums">{formatPaise(depositPaise)}</span>
              </div>
              <div className="flex justify-between text-sm font-semibold text-fg pt-1 border-t border-line">
                <span>Total Payable:</span>
                <span className="tabular-nums">{formatPaise(totalChargePaise)}</span>
              </div>
              <div className="flex justify-between text-caption font-semibold text-accent pt-1">
                <span>Paying Now:</span>
                <span className="tabular-nums">{formatPaise(paidAmountPaise)}</span>
              </div>
              {balanceDuePaise > 0 && (
                <div className="flex justify-between text-caption font-semibold text-warn pt-0.5">
                  <span>Balance Due:</span>
                  <span className="tabular-nums">{formatPaise(balanceDuePaise)}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function NewAdmissionPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-fg-3 font-medium">
          Loading enrollment wizard...
        </div>
      }
    >
      <NewAdmissionContent />
    </Suspense>
  );
}
