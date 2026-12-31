"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Calendar, Clock, Check, Lock } from "lucide-react";
import { MembershipPlan, Shift } from "@/types";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FilterChips } from "@/components/ui/FilterChips";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { computePlanAdmissionCharge } from "@/lib/domain/billing-rules";

function getPlanShiftIds(plan?: MembershipPlan | null): string[] {
  if (!plan) return [];
  if (plan.shiftIds && plan.shiftIds.length > 0) return plan.shiftIds;
  return plan.shiftId ? [plan.shiftId] : [];
}

interface Step2PlanShiftProps {
  plans: MembershipPlan[];
  shifts: Shift[];
  shiftsEnabled?: boolean;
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
  shiftsEnabled = shifts.length > 0,
  selectedPlanId,
  onSelectPlan,
  selectedShiftId,
  onSelectShift,
  startDate,
  onChangeStartDate,
}: Step2PlanShiftProps) {
  const [shiftFilter, setShiftFilter] = useState<string>("ALL");

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || plans[0];
  const boundShiftIds = getPlanShiftIds(selectedPlan);
  const boundShifts = shifts.filter((s) => boundShiftIds.includes(s.id));

  const filteredPlans = useMemo(() => {
    if (shiftFilter === "ALL") return plans;
    const matching = plans.filter((p) => getPlanShiftIds(p).includes(shiftFilter));
    return matching.length > 0 ? matching : plans;
  }, [plans, shiftFilter]);

  const effectiveStartDate = startDate || new Date().toISOString().split("T")[0];
  const selectedCharge = selectedPlan
    ? computePlanAdmissionCharge({ plan: selectedPlan, startDate: effectiveStartDate })
    : null;

  if (plans.length === 0 || (shiftsEnabled && shifts.length === 0)) {
    return (
      <div className="p-6 rounded-card border border-line bg-sunken text-center space-y-2" data-testid="admissions-step-2">
        <p className="text-sm font-semibold text-fg">
          {shiftsEnabled
            ? "No active membership plans or shifts configured"
            : "No active membership plans configured"}
        </p>
        <p className="text-caption text-fg-3">
          {shiftsEnabled
            ? "Configure at least one active shift and plan before admitting students."
            : "Configure at least one active plan before admitting students."}
        </p>
        <Link
          href="/settings?section=plans"
          className="inline-flex items-center justify-center min-h-10 px-4 rounded-control bg-accent text-on-accent text-caption font-semibold"
        >
          {shiftsEnabled ? "Configure Shifts & Plans" : "Configure Plans"}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="admissions-step-2">
      <div className="border-b border-line pb-3">
        <h2 className="text-base font-semibold text-fg flex items-center gap-2">
          <Calendar className="w-5 h-5 text-accent" />
          {shiftsEnabled ? "Membership Plan & Operating Shift" : "Membership Plan"}
        </h2>
        <p className="text-caption text-fg-3 mt-0.5">
          {shiftsEnabled
            ? "Step 2: Choose subscription duration and operational shift slot."
            : "Step 2: Choose subscription duration pass."}
        </p>
      </div>

      {/* Plan Selection */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="block text-overline font-semibold text-fg-2 uppercase tracking-wider">
            Choose Duration Pass
          </label>
          {shifts.length > 1 && (
            <FilterChips
              ariaLabel="Filter plans by shift"
              wrap
              value={shiftFilter}
              onChange={(val) => {
                const next = String(val);
                setShiftFilter(next);
                if (next !== "ALL") {
                  onSelectShift(next);
                  const firstMatching = plans.find((p) =>
                    getPlanShiftIds(p).includes(next)
                  );
                  if (firstMatching) onSelectPlan(firstMatching.id);
                }
              }}
              options={[
                { value: "ALL", label: "All Shifts" },
                ...shifts.map((sh) => ({ value: sh.id, label: sh.name })),
              ]}
            />
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredPlans.map((p) => {
            const isSelected = selectedPlanId === p.id;
            const charge = computePlanAdmissionCharge({
              plan: p,
              startDate: effectiveStartDate,
            });
            const planShiftIds = getPlanShiftIds(p);
            const planShiftLabels = shifts
              .filter((s) => planShiftIds.includes(s.id))
              .map((s) => s.name)
              .join(", ");
            return (
              <Button
                key={p.id}
                type="button"
                variant="ghost"
                data-testid={`plan-card-${p.id}`}
                onClick={() => {
                  onSelectPlan(p.id);
                  if (
                    planShiftIds.length > 0 &&
                    !planShiftIds.includes(selectedShiftId)
                  ) {
                    onSelectShift(planShiftIds[0]);
                  }
                }}
                className={`!h-full !min-h-0 !p-4 !rounded-control !border !flex !flex-col !items-stretch !justify-between !gap-3 !text-left !font-normal ${
                  isSelected
                    ? "!border-accent !bg-accent-soft ring-2 ring-accent/20"
                    : "!border-line hover:!border-line-strong !bg-surface"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-sm text-fg leading-snug">
                      {p.name}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                        isSelected
                          ? "bg-accent text-on-accent"
                          : "border border-transparent"
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" />}
                    </span>
                  </div>

                  <p className="text-caption text-fg-3 flex flex-wrap items-center gap-x-1.5">
                    <span>{p.durationDays} days</span>
                    <span>|</span>
                    <span>{p.seatType === "ROTATIONAL" ? "Rotational" : "Reserved"}</span>
                    {p.billingMode === "CALENDAR_MONTH" && (
                      <>
                        <span>|</span>
                        <span>Calendar month</span>
                      </>
                    )}
                  </p>

                  {planShiftLabels && (
                    <p className="text-overline text-fg-3 leading-snug line-clamp-2">
                      {planShiftLabels}
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-line/60 flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1.5 flex-wrap">
                      <span className="text-base font-semibold text-accent tabular-nums">
                        {formatPaise(charge.feePaise)}
                      </span>
                      {charge.isProRated && (
                        <span className="text-overline text-fg-3 line-through tabular-nums">
                          {formatPaise(charge.baseFeePaise)}
                        </span>
                      )}
                      {(p.registrationFeePaise ?? 0) > 0 && (
                        <span className="text-overline text-fg-3 tabular-nums">
                          +{formatPaise(p.registrationFeePaise ?? 0)} reg.
                        </span>
                      )}
                    </div>
                    {(p.depositPaise ?? 0) > 0 && (
                      <p className="text-overline text-fg-3 tabular-nums mt-0.5">
                        Deposit: {formatPaise(p.depositPaise ?? 0)}
                      </p>
                    )}
                  </div>

                  {(p.savePercent || p.popular) && (
                    <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                      {p.savePercent ? (
                        <Badge variant="active">SAVE {p.savePercent}%</Badge>
                      ) : null}
                      {p.popular ? (
                        <Badge variant="expiring">POPULAR</Badge>
                      ) : null}
                    </div>
                  )}
                </div>
              </Button>
            );
          })}
        </div>
      </div>

      {/* Shift Selection */}
      {shiftsEnabled && shifts.length > 0 && (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label className="block text-overline font-semibold text-fg-2 uppercase tracking-wider">
            Operational Shift Slot
          </label>
          {boundShifts.length > 0 && (
            <span className="inline-flex items-center gap-1 text-caption text-accent font-medium">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              Included with {selectedPlan?.name}:{" "}
              {boundShifts.map((s) => s.name).join(", ")}
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {shifts.map((sh) => {
            const isSelected = selectedShiftId === sh.id;
            const isLockedOut =
              boundShiftIds.length > 0 && !boundShiftIds.includes(sh.id);
            return (
              <Button
                key={sh.id}
                type="button"
                variant="ghost"
                disabled={isLockedOut}
                data-testid={`shift-card-${sh.id}`}
                onClick={() => !isLockedOut && onSelectShift(sh.id)}
                className={`!h-auto !p-3.5 !rounded-control !border !flex !items-center !justify-between !text-left !font-normal ${
                  isSelected
                    ? "!border-accent !bg-accent-soft ring-2 ring-accent/20"
                    : isLockedOut
                    ? "!border-line !bg-sunken opacity-50"
                    : "!border-line hover:!border-line-strong !bg-surface"
                }`}
              >
                <div>
                  <p className="font-semibold text-caption text-fg">{sh.name}</p>
                  <p className="text-caption text-fg-3 mt-0.5 flex items-center gap-1 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-accent" />
                    {sh.startTime} – {sh.endTime}
                  </p>
                </div>
                {isSelected && (
                  <span className="w-5 h-5 rounded-full bg-accent text-on-accent flex items-center justify-center">
                    <Check className="w-3 h-3" />
                  </span>
                )}
              </Button>
            );
          })}
        </div>
      </div>
      )}

      {/* Start Date and Calculated Expiry */}
      <div className="p-4 rounded-control bg-sunken border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <label className="block text-overline font-semibold text-fg-2 uppercase tracking-wider mb-1">
            Membership Effective Start Date
          </label>
          <input
            type="date"
            data-testid="input-start-date"
            value={startDate}
            onChange={(e) => onChangeStartDate(e.target.value)}
            className="min-h-11 lg:min-h-10 px-3.5 py-2 bg-surface rounded-control border border-line-strong text-base lg:text-sm text-fg tabular-nums focus:outline-none focus:border-accent"
          />
        </div>

        <div className="text-left sm:text-right sm:border-l sm:border-line sm:pl-6">
          <span className="text-overline text-fg-3 block font-medium">Computed Expiration Date:</span>
          <span
            data-testid="computed-end-date"
            className="text-sm font-semibold text-fg tabular-nums block mt-0.5"
          >
            {selectedCharge?.endDate ?? effectiveStartDate}
          </span>
          <span className="text-overline text-ok font-semibold">
            {selectedCharge?.isProRated
              ? `Pro-rated ${selectedCharge.daysCovered} days (${formatPaise(selectedCharge.feePaise)})`
              : selectedPlan?.billingMode === "CALENDAR_MONTH"
              ? `Calendar month end (${selectedCharge?.daysCovered ?? selectedPlan.durationDays} days)`
              : `(${selectedPlan?.durationDays ?? 30} active consecutive days)`}
          </span>
        </div>
      </div>
    </div>
  );
}
