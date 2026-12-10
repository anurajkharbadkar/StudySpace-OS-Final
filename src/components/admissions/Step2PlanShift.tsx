"use client";

import React from "react";
import { Calendar, Clock, Check } from "lucide-react";
import { MembershipPlan, Shift } from "@/types";
import { formatPaise, rupeesToPaise } from "@/lib/money";

interface Step2PlanShiftProps {
  plans: MembershipPlan[];
  shifts: Shift[];
  selectedPlanId: string;
  onSelectPlan: (planId: string) => void;
  selectedShiftId: string;
  onSelectShift: (shiftId: string) => void;
  startDate: string;
  onChangeStartDate: (date: string) => void;
}

export function Step2PlanShift({
  plans,
  shifts,
  selectedPlanId,
  onSelectPlan,
  selectedShiftId,
  onSelectShift,
  startDate,
  onChangeStartDate,
}: Step2PlanShiftProps) {
  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || plans[0];

  // Auto-compute expiry date
  const computeEndDate = () => {
    const d = new Date(startDate || new Date().toISOString().split("T")[0]);
    d.setDate(d.getDate() + selectedPlan.durationDays);
    return d.toISOString().split("T")[0];
  };

  return (
    <div className="space-y-6 animate-in fade-in" data-testid="admissions-step-2">
      <div className="border-b border-slate-100 pb-3">
        <h2 className="text-base font-bold text-[#0D2137] flex items-center gap-2">
          <Calendar className="w-5 h-5 text-[#00A896]" />
          Membership Plan & Operating Shift
        </h2>
        <p className="text-xs text-[#64748B] mt-0.5">
          Step 2: Choose subscription duration and operational shift slot.
        </p>
      </div>

      {/* Plan Selection */}
      <div className="space-y-3">
        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
          Choose Duration Pass
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {plans.map((p) => {
            const isSelected = selectedPlanId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                data-testid={`plan-card-${p.id}`}
                onClick={() => {
                  onSelectPlan(p.id);
                  if (p.shiftId) {
                    onSelectShift(p.shiftId);
                  }
                }}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer relative ${
                  isSelected
                    ? "border-[#00A896] bg-[#E6F7F5] shadow-xs ring-2 ring-[#00A896]/20"
                    : "border-slate-200 hover:border-slate-300 bg-white"
                }`}
              >
                {isSelected && (
                  <span className="absolute top-3 right-3 w-5 h-5 rounded-full bg-[#00A896] text-white flex items-center justify-center">
                    <Check className="w-3 h-3" />
                  </span>
                )}
                <div className="flex items-center gap-1.5 flex-wrap pr-6">
                  <span className="font-bold text-sm text-[#0D2137]">{p.name}</span>
                  {p.savePercent && (
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800">
                      SAVE {p.savePercent}%
                    </span>
                  )}
                  {p.popular && (
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800">
                      POPULAR
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#64748B] mt-1">{p.durationDays} Days validity</p>
                <p className="text-base font-bold text-[#00A896] mt-2 num-tabular">
                  {p.basePricePaise !== undefined ? formatPaise(p.basePricePaise) : formatPaise(rupeesToPaise(p.basePrice))}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Shift Selection */}
      <div className="space-y-3">
        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
          Operational Shift Slot
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {shifts.map((sh) => {
            const isSelected = selectedShiftId === sh.id;
            return (
              <button
                key={sh.id}
                type="button"
                data-testid={`shift-card-${sh.id}`}
                onClick={() => onSelectShift(sh.id)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                  isSelected
                    ? "border-[#00A896] bg-[#E6F7F5] ring-2 ring-[#00A896]/20"
                    : "border-slate-200 hover:border-slate-300 bg-white"
                }`}
              >
                <div>
                  <p className="font-bold text-xs text-[#0D2137]">{sh.name}</p>
                  <p className="text-xs text-[#64748B] mt-0.5 flex items-center gap-1 font-mono">
                    <Clock className="w-3.5 h-3.5 text-[#00A896]" />
                    {sh.startTime} – {sh.endTime}
                  </p>
                </div>
                {isSelected && (
                  <span className="w-5 h-5 rounded-full bg-[#00A896] text-white flex items-center justify-center">
                    <Check className="w-3 h-3" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Start Date and Calculated Expiry */}
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
            Membership Effective Start Date
          </label>
          <input
            type="date"
            data-testid="input-start-date"
            value={startDate}
            onChange={(e) => onChangeStartDate(e.target.value)}
            className="px-3.5 py-2 bg-white rounded-xl border border-slate-300 text-xs font-medium outline-none focus:border-[#00A896]"
          />
        </div>

        <div className="text-right sm:border-l sm:border-slate-200 sm:pl-6">
          <span className="text-[11px] text-[#64748B] block font-medium">Computed Expiration Date:</span>
          <span
            data-testid="computed-end-date"
            className="text-sm font-bold text-[#0D2137] font-mono block mt-0.5"
          >
            {computeEndDate()}
          </span>
          <span className="text-[10px] text-emerald-700 font-semibold">
            ({selectedPlan.durationDays} active consecutive days)
          </span>
        </div>
      </div>
    </div>
  );
}
