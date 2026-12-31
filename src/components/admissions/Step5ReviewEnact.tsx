"use client";

import React, { useState } from "react";
import { CheckCircle2, ShieldCheck, User, Calendar, MapPin, CreditCard } from "lucide-react";
import { MembershipPlan, Shift, Seat, PaymentMethod } from "@/types";
import { Button } from "@/components/ui/Button";
import { StudentKYCData, ACADEMIC_GOALS } from "./Step1StudentKYC";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { computePlanAdmissionCharge } from "@/lib/domain/billing-rules";

interface Step5ReviewEnactProps {
  kycData: StudentKYCData;
  plan: MembershipPlan;
  shift?: Shift;
  seat: Seat;
  startDate: string;
  deposit: number;
  paidAmount: number;
  paymentMethod: PaymentMethod;
  paymentRef: string;
  onConfirmAdmission: () => void;
  isSubmitting?: boolean;
}

export function Step5ReviewEnact({
  kycData,
  plan,
  shift,
  seat,
  startDate,
  deposit,
  paidAmount,
  paymentMethod,
  paymentRef,
  onConfirmAdmission,
  isSubmitting = false,
}: Step5ReviewEnactProps) {
  const [rulesAccepted, setRulesAccepted] = useState(true);

  const planCharge = computePlanAdmissionCharge({ plan, startDate });
  const registrationFeePaise = planCharge.registrationFeePaise ?? 0;
  const depositPaise = rupeesToPaise(deposit);
  const totalChargePaise = planCharge.feePaise + registrationFeePaise + depositPaise;
  const paidPaise = rupeesToPaise(paidAmount);
  const balanceDuePaise = Math.max(0, totalChargePaise - paidPaise);

  const goalObj = ACADEMIC_GOALS.find((g) => g.value === kycData.academicGoal);
  const goalLabel = goalObj ? goalObj.label : kycData.academicGoal || "Competitive Exam Aspirant";

  return (
    <div className="space-y-6" data-testid="admissions-step-5">
      <div className="border-b border-line pb-3">
        <h2 className="text-base font-semibold text-fg flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-accent" />
          Review Details &amp; Complete Enrollment
        </h2>
        <p className="text-caption text-fg-3 mt-0.5">
          Step 5: Verify intake dossier, lock target station, and generate printable thermal receipt.
        </p>
      </div>

      {/* Review Dossier Card */}
      <div className="rounded-card border border-line overflow-hidden bg-surface divide-y divide-line text-caption">
        {/* Section 1: Student Demographics */}
        <div className="p-4 bg-sunken flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-sunken border border-line text-fg-2 font-semibold text-sm flex items-center justify-center shrink-0">
              {kycData.fullName.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-accent" />
                <h3 className="text-sm font-semibold text-fg">{kycData.fullName}</h3>
              </div>
              <p className="text-fg-3 tabular-nums mt-0.5">{kycData.phone}</p>
            </div>
          </div>
          <div className="text-right">
            <span className="text-overline text-fg-3 block">Academic Goal:</span>
            <span className="font-semibold text-accent">{goalLabel}</span>
          </div>
        </div>

        {/* Section 2: Seat & Schedule */}
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <span className="text-fg-3 font-medium flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-accent" />
              Allocated Desk:
            </span>
            <p className="font-semibold text-sm text-fg font-mono">
              Seat {seat.seatCode} (Floor {seat.floor})
            </p>
            <p className="text-fg-3">
              {seat.type === "ROTATIONAL" ? "Rotational Pool" : "Reserved Desk"}
            </p>
          </div>

          <div className="space-y-1">
            <span className="text-fg-3 font-medium flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-accent" />
              {shift ? "Plan & Operating Shift:" : "Membership Plan:"}
            </span>
            <p className="font-semibold text-fg">
              {shift ? `${plan.name} | ${shift.name}` : plan.name}
            </p>
            <p className="text-fg-3 tabular-nums">
              {startDate} to {planCharge.endDate} ({planCharge.daysCovered} days)
            </p>
          </div>
        </div>

        {/* Section 3: Commercials */}
        <div className="p-4 space-y-2 bg-sunken/50">
          <div className="flex items-center gap-1.5 font-semibold text-fg pb-1 border-b border-line">
            <CreditCard className="w-3.5 h-3.5 text-accent" />
            <span>Commercial Breakdown</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-fg-2">
              Plan Fee{planCharge.isProRated ? " (Pro-rated)" : ""}:
            </span>
            <span className="tabular-nums font-medium text-fg">
              {formatPaise(planCharge.feePaise)}
            </span>
          </div>
          {registrationFeePaise > 0 && (
            <div className="flex justify-between items-center">
              <span className="text-fg-2">Registration Fee:</span>
              <span className="tabular-nums font-medium text-fg">
                {formatPaise(registrationFeePaise)}
              </span>
            </div>
          )}
          <div className="flex justify-between items-center">
            <span className="text-fg-2">Refundable Deposit:</span>
            <span className="tabular-nums font-medium text-fg">{formatPaise(depositPaise)}</span>
          </div>
          <div className="flex justify-between items-center pt-2 border-t border-line font-semibold text-sm text-fg">
            <span>Total Payable:</span>
            <span className="tabular-nums">{formatPaise(totalChargePaise)}</span>
          </div>
          <div className="flex justify-between items-center font-semibold text-accent text-sm">
            <span>Collected Funds:</span>
            <span className="tabular-nums">
              {formatPaise(paidPaise)} ({paymentMethod})
            </span>
          </div>
          {paymentRef && (
            <div className="flex justify-between items-center text-fg-3 text-overline pt-1">
              <span>Payment Reference:</span>
              <span className="font-mono font-semibold text-fg">{paymentRef}</span>
            </div>
          )}
          {balanceDuePaise > 0 && (
            <div className="flex justify-between items-center text-warn font-semibold">
              <span>Remaining Balance Due:</span>
              <span className="tabular-nums">{formatPaise(balanceDuePaise)}</span>
            </div>
          )}
        </div>
      </div>

      {/* Rules acceptance */}
      <div className="flex items-start gap-2.5 p-3.5 rounded-control bg-sunken border border-line">
        <input
          type="checkbox"
          id="rules"
          data-testid="rules-checkbox"
          checked={rulesAccepted}
          onChange={(e) => setRulesAccepted(e.target.checked)}
          className="mt-0.5 rounded accent-accent focus:ring-accent cursor-pointer"
        />
        <label htmlFor="rules" className="text-caption text-fg-2 cursor-pointer">
          Student has reviewed facility rules, silent study protocols, and deposit refund terms.
        </label>
      </div>

      {/* Enactment Action Banner */}
      <div className="p-4 rounded-control bg-accent-soft border border-accent/25 text-caption text-accent space-y-1">
        <p className="font-semibold flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-accent" />
          Atomic Enactment Contract:
        </p>
        <p className="text-fg-2">
          Clicking below auto-generates student code <strong className="font-mono text-fg">APX-XXXX</strong>, locks Seat <strong className="font-mono text-fg">{seat.seatCode}</strong> to OCCUPIED, appends receipt <strong className="font-mono text-fg">APX-2026-XXX</strong>, and syncs to repository database.
        </p>
      </div>

      {/* Enactment Submit Button inside Step 5 */}
      {onConfirmAdmission && (
        <div className="pt-2">
          <Button
            data-testid="enact-admission-btn"
            size="lg"
            disabled={!rulesAccepted || isSubmitting}
            onClick={onConfirmAdmission}
            className="w-full"
          >
            <CheckCircle2 className="w-4 h-4" />
            {isSubmitting ? "Completing Enrollment..." : "Confirm & Complete Enrollment"}
          </Button>
        </div>
      )}
    </div>
  );
}
