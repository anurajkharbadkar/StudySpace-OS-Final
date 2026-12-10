"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Check,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { PaymentMethod } from "@/types";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { validateMinorGuardianConsent, CURRENT_PRIVACY_NOTICE_VERSION } from "@/lib/domain/dpdp";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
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
  const initialMode = searchParams.get("mode") === "quick" ? "quick" : "wizard";

  const {
    students,
    seats,
    shifts,
    plans,
    admitNewStudent,
    getSeatForShift,
    hasUserPermission,
    isAuthReady,
    sessionUser,
  } = useStudySpace();
  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";

  const canAdmitStudent = hasUserPermission("ADMISSION_CREATE");

  const [admissionMode, setAdmissionMode] = useState<"wizard" | "quick">(initialMode);
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [allowSharedFamilyPhone, setAllowSharedFamilyPhone] = useState<boolean>(false);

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

  // Form State: Step 2 (Plan & Shift)
  const [selectedPlanId, setSelectedPlanId] = useState<string>(plans[0]?.id || "");
  const [selectedShiftId, setSelectedShiftId] = useState<string>(
    preselectShiftId || shifts[0]?.id || ""
  );
  const [startDate, setStartDate] = useState<string>(new Date().toISOString().split("T")[0]);

  useEffect(() => {
    if (plans.length > 0 && !plans.some((p) => p.id === selectedPlanId)) {
      setSelectedPlanId(plans[0].id);
    }
  }, [plans, selectedPlanId]);

  useEffect(() => {
    if (shifts.length > 0 && !shifts.some((s) => s.id === selectedShiftId)) {
      setSelectedShiftId(shifts[0].id);
    }
  }, [shifts, selectedShiftId]);

  // Form State: Step 3 (Seat)
  const [selectedSeatId, setSelectedSeatId] = useState<string>(preselectSeatId || "");
  const [seatFloor, setSeatFloor] = useState<number>(() => {
    if (preselectSeatId) {
      const target = seats.find((s) => s.id === preselectSeatId);
      if (target) return target.floor;
    }
    return 1;
  });

  // Form State: Step 4 (Commercials)
  const [deposit, setDeposit] = useState<number>(200);
  const [customPaidAmount, setCustomPaidAmount] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("UPI");
  const [paymentRef, setPaymentRef] = useState<string>("");

  // Resolving selected objects
  const plan = plans.find((p) => p.id === selectedPlanId) || plans[0];
  const shift = shifts.find((s) => s.id === selectedShiftId) || shifts[0];
  const totalCharge = (plan?.basePrice ?? 0) + deposit;
  const paidAmount = customPaidAmount !== null ? customPaidAmount : totalCharge;

  // Shift-aware seats for the picker
  const shiftAwareSeats = seats.map((s) => getSeatForShift(s, selectedShiftId));
  const selectedSeat = shiftAwareSeats.find((s) => s.id === selectedSeatId);

  // Compute End Date
  const computeEndDate = () => {
    const d = new Date(startDate || new Date().toISOString().split("T")[0]);
    d.setDate(d.getDate() + (plan?.durationDays ?? 30));
    return d.toISOString().split("T")[0];
  };

  // Step 1 Validation
  const validateStep1 = () => {
    const errors: Record<string, string> = {};
    if (!kycData.fullName.trim() || kycData.fullName.trim().length < 2) {
      errors.fullName = "Please enter student's full name (minimum 2 characters).";
    }
    const cleanPhone = kycData.phone.replace(/\D/g, "");
    if (cleanPhone.length < 10) {
      errors.phone = "Please enter a valid 10-digit mobile number.";
    }
    if (!kycData.emergencyContact.trim()) {
      errors.emergencyContact = "Please provide an emergency contact / guardian phone number.";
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
      errors.privacyNotice = "Member must accept Library Rules & Privacy Notice before admission.";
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
    if (!seatObj || seatObj.status !== "AVAILABLE") {
      return `Seat ${seatObj?.seatCode || selectedSeatId} is not available. Please choose an open station.`;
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
    if (!plan || !shift) {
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

      const res = await admitNewStudent({
        fullName: kycData.fullName.trim(),
        phone: cleanPhone,
        email: generatedEmail,
        kycType: kycData.kycType,
        kycDocNumber: kycData.kycDocNumber?.trim() || undefined,
        emergencyContact: kycData.emergencyContact,
        dateOfBirth: kycData.dateOfBirth || undefined,
        gender: kycData.gender || undefined,
        address: kycData.address?.trim() || undefined,
        examTarget: kycData.academicGoal || undefined,
        avatarUrl: kycData.avatarUrl || undefined,
        guardianName: kycData.guardianName?.trim() || undefined,
        guardianPhone: kycData.guardianPhone?.trim() || undefined,
        guardianConsentGiven: Boolean(kycData.guardianConsentGiven),
        allowSharedFamilyPhone,
        privacyNoticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
        planId: plan.id,
        shiftId: shift.id,
        seatId: selectedSeatId,
        startDate,
        fee: plan.basePrice,
        deposit,
        paidAmount,
        paymentMethod,
        paymentRef: paymentRef.trim() || undefined,
        notes: notesWithGoal,
      });

      if (res.success) {
        router.push("/students");
      } else {
        setValidationError(res.message || "Failed to commit admission.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const stepperItems = [
    { num: 1, label: "Student & KYC" },
    { num: 2, label: "Plan & Shift" },
    { num: 3, label: "Seat Locking" },
    { num: 4, label: "Commercials" },
    { num: 5, label: "Review & Enact" },
  ];

  if (!authReady) {
    return (
      <div
        data-testid="loading-skeleton"
        aria-busy="true"
        className="max-w-5xl mx-auto space-y-4 animate-pulse"
      >
        <div className="h-7 w-48 rounded-lg bg-slate-200/80" />
        <div className="h-48 rounded-2xl bg-slate-100 border border-slate-200/60" />
      </div>
    );
  }

  if (isPlatformAdmin) {
    return (
      <div className="max-w-xl mx-auto mt-10 bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4 text-center">
        <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-[#0D2137]">
            Platform Admin Console Scope
          </h1>
          <p className="text-xs text-[#64748B]">
            Platform Admin accounts manage SaaS tenants from the Platform Console rather than admitting library students.
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.push("/admin")}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Platform Console
        </button>
      </div>
    );
  }

  if (!canAdmitStudent) {
    return (
      <div className="max-w-xl mx-auto mt-10 bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4 text-center">
        <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-[#0D2137]">
            Admission Access Restricted
          </h1>
          <p className="text-xs text-[#64748B]">
            Your role does not currently have the ADMISSION_CREATE permission. Ask a Library Owner or Manager to enable it in Settings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.push("/dashboard")}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Title & Mode Switcher (Quick Walk-In < 2m vs 5-Step Guided Wizard) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="hidden lg:block min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-[#0D2137]">
            {admissionMode === "quick" ? "Quick Walk-In Admission" : "New Student Intake Wizard"}
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            {admissionMode === "quick"
              ? "Single-screen desk flow designed to finish a walk-in admission in under 2 minutes."
              : "Atomic 5-step guided admission workflow with conflict-free seat locking and thermal receipt generation."}
          </p>
        </div>
        <div className="flex items-center gap-2 ml-auto">
          <SegmentedControl
            value={admissionMode}
            onChange={(val) => {
              setValidationError(null);
              setAdmissionMode(val as "wizard" | "quick");
            }}
            options={[
              { value: "quick", label: "Quick Walk-In" },
              { value: "wizard", label: "5-Step Wizard" },
            ]}
          />
          {admissionMode === "wizard" && (
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#E6F7F5] text-[#00877A] border border-[#99E2D8] whitespace-nowrap shrink-0">
              Step {currentStep} of 5
            </span>
          )}
        </div>
      </div>

      {/* Stepper Progress Bar (Wizard Mode only) */}
      {admissionMode === "wizard" && (
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5">
        <div className="flex items-center justify-between relative">
          <div className="absolute left-6 right-6 top-1/2 -translate-y-1/2 h-0.5 bg-slate-200 z-0" />
          <div
            className="absolute left-6 top-1/2 -translate-y-1/2 h-0.5 bg-[#00A896] transition-all duration-300 z-0"
            style={{ width: `${((currentStep - 1) / 4) * 100}%` }}
          />

          {stepperItems.map((step) => {
            const isCompleted = currentStep > step.num;
            const isCurrent = currentStep === step.num;
            return (
              <div key={step.num} className="relative z-10 flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => {
                    if (step.num < currentStep) setCurrentStep(step.num);
                  }}
                  disabled={step.num > currentStep}
                  className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                    isCompleted
                      ? "bg-[#00A896] text-white shadow-sm cursor-pointer"
                      : isCurrent
                      ? "bg-[#00A896] text-white ring-4 ring-[#E6F7F5]"
                      : "bg-white border-2 border-slate-300 text-slate-500 cursor-not-allowed"
                  }`}
                >
                  {isCompleted ? <Check className="w-4 h-4 inline" /> : step.num}
                </button>
                <span
                  className={`text-[11px] font-bold mt-1.5 hidden sm:block ${
                    isCurrent ? "text-[#0D2137]" : "text-[#64748B]"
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
      {validationError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Step Form Container (8 Cols) */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 space-y-6">
          {/* STEP 1 (or all sections stacked in Quick Walk-In Mode) */}
          {(admissionMode === "quick" || currentStep === 1) && (
            <Step1StudentKYC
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
            <div className={admissionMode === "quick" ? "pt-6 border-t border-[#E2E8F0]" : ""}>
              <Step2PlanShift
                plans={plans}
                shifts={shifts}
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
            <div className={admissionMode === "quick" ? "pt-6 border-t border-[#E2E8F0]" : ""}>
              <Step3SeatPicker
                seats={shiftAwareSeats}
                shift={shift}
                floor={seatFloor}
                onSelectFloor={setSeatFloor}
                selectedSeatId={selectedSeatId}
                onSelectSeat={setSelectedSeatId}
                error={validationError || undefined}
              />
            </div>
          )}

          {/* STEP 4 */}
          {(admissionMode === "quick" || currentStep === 4) && (
            <div className={admissionMode === "quick" ? "pt-6 border-t border-[#E2E8F0]" : ""}>
              <Step4Commercials
                plan={plan}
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
              onConfirmAdmission={handleFinalSubmit}
              isSubmitting={isSubmitting}
            />
          )}

          {/* Stepper / Quick Submit Navigation Buttons */}
          <div className="pt-4 border-t border-[#E2E8F0] flex justify-between items-center">
            {admissionMode === "wizard" && currentStep > 1 ? (
              <button
                type="button"
                data-testid="admissions-back-btn"
                onClick={handleBack}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
            ) : (
              <div />
            )}

            {admissionMode === "wizard" && currentStep < 5 ? (
              <button
                type="button"
                data-testid="admissions-continue-btn"
                onClick={handleNext}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                data-testid="admissions-submit-btn"
                disabled={isSubmitting}
                onClick={handleFinalSubmit}
                className="min-h-[44px] w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isSubmitting ? "Committing Admission..." : "Commit Admission & Print Receipt"}
              </button>
            )}
          </div>
        </div>

        {/* Live Summary Sidebar (4 Cols) */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4 self-start">
          <h3 className="text-xs font-bold text-[#0D2137] uppercase tracking-wider pb-2 border-b border-slate-100">
            Intake Summary
          </h3>

          <div className="space-y-3 text-xs">
            <div>
              <span className="text-[#64748B] block text-[11px] font-medium">Candidate</span>
              <span className="font-bold text-[#0D2137] text-sm">
                {kycData.fullName || "—"}
              </span>
              <span className="font-mono text-[#64748B] block">{kycData.phone || "—"}</span>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <span className="text-[#64748B] block text-[11px] font-medium">Plan & Shift</span>
              <span className="font-semibold text-[#0D2137]">{plan.name}</span>
              <span className="text-slate-500 block">
                {shift.name} ({shift.startTime} – {shift.endTime})
              </span>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <span className="text-[#64748B] block text-[11px] font-medium">Allocated Desk</span>
              <span className="font-bold text-[#00A896] text-sm font-mono">
                {selectedSeat
                  ? `Seat ${selectedSeat.seatCode} (Floor ${selectedSeat.floor})`
                  : "Not Selected"}
              </span>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <span className="text-[#64748B] block text-[11px] font-medium">Active Validity</span>
              <span className="font-mono text-slate-700">
                {startDate} to {computeEndDate()}
              </span>
              <span className="text-[10px] text-slate-400 block font-medium">
                ({plan.durationDays} days)
              </span>
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-1.5 font-medium">
              <div className="flex justify-between">
                <span className="text-slate-500">Plan Fee:</span>
                <span className="font-bold text-slate-800 font-mono">{formatPaise(plan.basePricePaise ?? rupeesToPaise(plan.basePrice))}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Security Deposit:</span>
                <span className="font-bold text-slate-800 font-mono">{formatPaise(rupeesToPaise(deposit))}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-[#0D2137] pt-1 border-t border-slate-200">
                <span>Total Payable:</span>
                <span className="num-tabular font-mono">{formatPaise(rupeesToPaise(totalCharge))}</span>
              </div>
              <div className="flex justify-between text-xs font-bold text-[#00A896] pt-1">
                <span>Paying Now:</span>
                <span className="num-tabular font-mono">{formatPaise(rupeesToPaise(paidAmount))}</span>
              </div>
              {totalCharge - paidAmount > 0 && (
                <div className="flex justify-between text-xs font-bold text-amber-700 pt-0.5">
                  <span>Balance Due:</span>
                  <span className="num-tabular font-mono">{formatPaise(rupeesToPaise(totalCharge - paidAmount))}</span>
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
        <div className="p-12 text-center text-slate-500 font-medium">
          Loading admission wizard...
        </div>
      }
    >
      <NewAdmissionContent />
    </Suspense>
  );
}
