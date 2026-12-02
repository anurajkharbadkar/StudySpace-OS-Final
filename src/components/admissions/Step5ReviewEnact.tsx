"use client";

import React, { useState } from "react";
import { CheckCircle2, ShieldCheck, User, Calendar, MapPin, CreditCard } from "lucide-react";
import { MembershipPlan, Shift, Seat, PaymentMethod } from "@/types";
import { StudentKYCData, ACADEMIC_GOALS } from "./Step1StudentKYC";
import { formatPaise, rupeesToPaise } from "@/lib/money";

interface Step5ReviewEnactProps {
  kycData: StudentKYCData;
  plan: MembershipPlan;
  shift: Shift;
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

  // Auto-calculated expiry date
  const computeEndDate = () => {
    const d = new Date(startDate || new Date().toISOString().split("T")[0]);
    d.setDate(d.getDate() + plan.durationDays);
    return d.toISOString().split("T")[0];
  };

  const totalCharge = plan.basePrice + deposit;
  const balanceDue = Math.max(0, totalCharge - paidAmount);

  const goalObj = ACADEMIC_GOALS.find((g) => g.value === kycData.academicGoal);
  const goalLabel = goalObj ? goalObj.label : kycData.academicGoal || "Competitive Exam Aspirant";

  return (
    <div className="space-y-6 animate-in fade-in" data-testid="admissions-step-5">
      <div className="border-b border-slate-100 pb-3">
        <h2 className="text-base font-bold text-[#0D2137] flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-[#00A896]" />
          Review Dossier & Enact Admission
        </h2>
        <p className="text-xs text-[#64748B] mt-0.5">
          Step 5: Verify intake dossier, lock target station, and generate printable thermal receipt.
        </p>
      </div>

      {/* Review Dossier Card */}
      <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-2xs divide-y divide-slate-100 text-xs">
        {/* Section 1: Student Demographics */}
        <div className="p-4 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#E6F7F5] text-[#00A896] font-bold text-sm flex items-center justify-center shrink-0 border border-[#99E2D8]">
              {kycData.fullName.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#00A896]" />
                <h3 className="text-sm font-bold text-[#0D2137]">{kycData.fullName}</h3>
              </div>
              <p className="text-[#64748B] font-mono mt-0.5">{kycData.phone}</p>
            </div>
          </div>
          <div className="text-right">
            <span className="text-[11px] text-[#64748B] block">Academic Goal:</span>
            <span className="font-semibold text-[#00877A]">{goalLabel}</span>
          </div>
        </div>

        {/* Section 2: Seat & Schedule */}
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <span className="text-slate-500 font-medium flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#00A896]" />
              Allocated Desk:
            </span>
            <p className="font-bold text-sm text-[#0D2137] font-mono">
              Seat {seat.seatCode} (Floor {seat.floor})
            </p>
            <p className="text-slate-500">Dedicated Desk</p>
          </div>

          <div className="space-y-1">
            <span className="text-slate-500 font-medium flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#00A896]" />
              Plan & Operating Shift:
            </span>
            <p className="font-bold text-[#0D2137]">
              {plan.name} | {shift.name}
            </p>
            <p className="text-slate-500 font-mono">
              {startDate} to {computeEndDate()} ({plan.durationDays} days)
            </p>
          </div>
        </div>

        {/* Section 3: Commercials */}
        <div className="p-4 space-y-2 bg-slate-50/30">
          <div className="flex items-center gap-1.5 font-bold text-[#0D2137] pb-1 border-b border-slate-100">
            <CreditCard className="w-3.5 h-3.5 text-[#00A896]" />
            <span>Commercial Breakdown</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-600">Plan Fee:</span>
            <span className="font-mono font-medium">{formatPaise(plan.basePricePaise ?? rupeesToPaise(plan.basePrice))}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-600">Refundable Deposit:</span>
            <span className="font-mono font-medium">{formatPaise(rupeesToPaise(deposit))}</span>
          </div>
          <div className="flex justify-between items-center pt-2 border-t border-slate-200 font-bold text-sm text-[#0D2137]">
            <span>Total Payable:</span>
            <span className="font-mono">{formatPaise(rupeesToPaise(totalCharge))}</span>
          </div>
          <div className="flex justify-between items-center font-bold text-[#00A896] text-sm">
            <span>Collected Funds:</span>
            <span className="font-mono">
              {formatPaise(rupeesToPaise(paidAmount))} ({paymentMethod})
            </span>
          </div>
          {paymentRef && (
            <div className="flex justify-between items-center text-slate-500 font-mono text-[11px] pt-1">
              <span>Payment Reference:</span>
              <span className="font-semibold text-slate-700">{paymentRef}</span>
            </div>
          )}
          {balanceDue > 0 && (
            <div className="flex justify-between items-center text-amber-700 font-bold">
              <span>Remaining Balance Due:</span>
              <span className="font-mono">{formatPaise(rupeesToPaise(balanceDue))}</span>
            </div>
          )}
        </div>
      </div>

      {/* Rules acceptance */}
      <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
        <input
          type="checkbox"
          id="rules"
          data-testid="rules-checkbox"
          checked={rulesAccepted}
          onChange={(e) => setRulesAccepted(e.target.checked)}
          className="mt-0.5 rounded text-[#00A896] focus:ring-[#00A896]"
        />
        <label htmlFor="rules" className="text-xs text-slate-700 cursor-pointer">
          Student has reviewed facility rules, silent study protocols, and deposit refund terms.
        </label>
      </div>

      {/* Enactment Action Banner */}
      <div className="p-4 rounded-xl bg-[#E6F7F5] border border-[#99E2D8] text-xs text-[#00877A] space-y-1">
        <p className="font-bold flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#00A896]" />
          Atomic Enactment Contract:
        </p>
        <p>
          Clicking below auto-generates student code <strong className="font-mono">APX-XXXX</strong>, locks Seat <strong className="font-mono">{seat.seatCode}</strong> to OCCUPIED, appends receipt <strong className="font-mono">APX-2026-XXX</strong>, and syncs to repository database.
        </p>
      </div>

      {/* Enactment Submit Button inside Step 5 */}
      {onConfirmAdmission && (
        <div className="pt-2">
          <button
            type="button"
            data-testid="enact-admission-btn"
            disabled={!rulesAccepted || isSubmitting}
            onClick={onConfirmAdmission}
            className="w-full py-3 px-4 rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors shadow-lg shadow-[#00A896]/20 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
            {isSubmitting ? "Enacting Admission..." : "Confirm & Commit Admission"}
          </button>
        </div>
      )}
    </div>
  );
}
