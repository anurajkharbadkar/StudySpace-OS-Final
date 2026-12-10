"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Drawer } from "@/components/ui/Drawer";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { computeProRataPlanChange } from "@/lib/domain/membership-metrics";
import { getTodayIstDateString } from "@/lib/domain/formatters";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
import { formatPaise, paiseToRupees, rupeesToPaise } from "@/lib/money";
import type {
  MembershipPlan,
  PaymentMethod,
  PaymentTransaction,
  Seat,
  Shift,
  Student,
} from "@/types";

export function CreatePassSheet({
  isOpen,
  onClose,
  students,
  plans,
  shifts,
  seats,
  canOverridePrice,
  canCollect,
  isOwner,
  onSuccess,
  onNotify,
}: {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  plans: MembershipPlan[];
  shifts: Shift[];
  seats: Seat[];
  canOverridePrice: boolean;
  canCollect: boolean;
  isOwner: boolean;
  onSuccess: (receipt?: PaymentTransaction | null) => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error" | "info" | "warning") => void;
}) {
  const defaultPlan = plans[0];
  const [studentId, setStudentId] = useState(
    () => students.find((s) => !s.activeMembership)?.id || students[0]?.id || ""
  );
  const [planId, setPlanId] = useState(defaultPlan?.id || "");
  const [shiftId, setShiftId] = useState(shifts[0]?.id || "");
  const [seatId, setSeatId] = useState(
    () =>
      seats.find(
        (s) =>
          s.isActive !== false &&
          deriveSeatStatusForShift(s, students, shifts[0]?.id).status === "AVAILABLE"
      )?.id ||
      seats[0]?.id ||
      ""
  );
  const [startDate, setStartDate] = useState(() => getTodayIstDateString());
  const [customFeeRupees, setCustomFeeRupees] = useState<string>("");
  const [discountRupees, setDiscountRupees] = useState<string>("0");
  const [paidRupees, setPaidRupees] = useState<string>(() =>
    String(
      defaultPlan
        ? paiseToRupees(defaultPlan.basePricePaise ?? rupeesToPaise(defaultPlan.basePrice))
        : 0
    )
  );
  const [method, setMethod] = useState<PaymentMethod>("UPI");
  const [busy, setBusy] = useState(false);

  const selectedPlan = plans.find((p) => p.id === planId) || defaultPlan;
  const baseFeePaise = selectedPlan
    ? selectedPlan.basePricePaise ?? rupeesToPaise(selectedPlan.basePrice)
    : 0;
  const effectiveBasePaise =
    canOverridePrice && customFeeRupees.trim() !== ""
      ? Math.max(0, rupeesToPaise(Number(customFeeRupees) || 0))
      : baseFeePaise;
  const discountPaise = canOverridePrice
    ? Math.max(0, rupeesToPaise(Number(discountRupees) || 0))
    : 0;
  const finalFeePaise = Math.max(0, effectiveBasePaise - Math.min(effectiveBasePaise, discountPaise));

  const availableSeats = useMemo(
    () =>
      seats.filter(
        (s) =>
          s.isActive !== false &&
          s.status !== "BLOCKED" &&
          (s.type === "FLEXIBLE" ||
            deriveSeatStatusForShift(s, students, shiftId).status === "AVAILABLE")
      ),
    [seats, students, shiftId]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId || !planId || !shiftId || !seatId) return;
    setBusy(true);
    try {
      const paidAmountPaise = canCollect
        ? Math.max(0, rupeesToPaise(Number(paidRupees) || 0))
        : 0;
      const res = await fetch("/api/memberships/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          planId,
          shiftId,
          seatId,
          startDate,
          customFeePaise:
            canOverridePrice && customFeeRupees.trim() !== "" ? effectiveBasePaise : undefined,
          discountPaise: discountPaise > 0 ? discountPaise : undefined,
          paidAmountPaise,
          method,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        message?: string;
        receipt?: PaymentTransaction | null;
      };
      if (!res.ok || !data.success) {
        onNotify(data.error || "Failed to create membership pass.", "error");
        return;
      }
      onNotify(data.message || "Membership pass created.", "success");
      await onSuccess(data.receipt);
      onClose();
    } catch {
      onNotify("Network error while creating pass.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Create Membership Pass"
      subtitle="Assign plan, shift, seat, and optional initial payment"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="flex items-center justify-between gap-2 bg-[#F8FAFC] dark:bg-slate-800/70 px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700">
          <span className="text-[#5E7279] dark:text-slate-400">New walk-in student?</span>
          <Link
            href="/admissions/new"
            className="font-semibold text-[#008F80] hover:underline"
          >
            Full Admission Form
          </Link>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Student
          </label>
          <SelectDropdown value={studentId} onChange={(e) => setStudentId(e.target.value)}>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({s.studentCode})
                {s.activeMembership ? ` - ${s.activeMembership.seatCode}` : " - No pass"}
              </option>
            ))}
          </SelectDropdown>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Plan
            </label>
            <SelectDropdown
              value={planId}
              onChange={(e) => {
                const nextId = e.target.value;
                setPlanId(nextId);
                const nextPlan = plans.find((p) => p.id === nextId);
                if (nextPlan) {
                  const pRupees = paiseToRupees(
                    nextPlan.basePricePaise ?? rupeesToPaise(nextPlan.basePrice)
                  );
                  setPaidRupees(String(pRupees));
                }
              }}
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({formatPaise(p.basePricePaise ?? rupeesToPaise(p.basePrice))})
                </option>
              ))}
            </SelectDropdown>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Start Date
            </label>
            <input
              type="date"
              value={startDate}
              min={isOwner ? undefined : getTodayIstDateString()}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Shift
            </label>
            <SelectDropdown value={shiftId} onChange={(e) => setShiftId(e.target.value)}>
              {shifts.map((sh) => (
                <option key={sh.id} value={sh.id}>
                  {sh.name} ({sh.startTime})
                </option>
              ))}
            </SelectDropdown>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Seat
            </label>
            <SelectDropdown value={seatId} onChange={(e) => setSeatId(e.target.value)}>
              {availableSeats.map((s) => {
                const derivedStatus = deriveSeatStatusForShift(s, students, shiftId).status;
                return (
                  <option key={s.id} value={s.id}>
                    {s.seatCode} (Floor {s.floor}, {s.type === "FLEXIBLE" ? "FLEXIBLE" : derivedStatus})
                  </option>
                );
              })}
            </SelectDropdown>
          </div>
        </div>

        {canOverridePrice && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Custom Price (₹)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                placeholder={String(paiseToRupees(baseFeePaise))}
                value={customFeeRupees}
                onChange={(e) => setCustomFeeRupees(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Discount (₹)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={discountRupees}
                onChange={(e) => setDiscountRupees(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
              />
            </div>
          </div>
        )}

        {canCollect && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Paid Now (₹) — Net {formatPaise(finalFeePaise)}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={paiseToRupees(finalFeePaise)}
                value={paidRupees}
                onChange={(e) => setPaidRupees(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Mode
              </label>
              <SelectDropdown
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              >
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
              </SelectDropdown>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 font-semibold text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !studentId || !planId || !shiftId || !seatId}
            className="min-h-[44px] px-4 rounded-xl bg-[#00A896] hover:bg-[#008F80] text-white font-semibold cursor-pointer disabled:opacity-60"
          >
            {busy ? "Creating..." : "Create Pass"}
          </button>
        </div>
      </form>
    </Drawer>
  );
}

export function ChangePlanSheet({
  isOpen,
  onClose,
  student,
  students = [],
  plans,
  shifts,
  seats,
  canCollect,
  onSuccess,
  onNotify,
}: {
  isOpen: boolean;
  onClose: () => void;
  student: Student;
  students?: Student[];
  plans: MembershipPlan[];
  shifts: Shift[];
  seats: Seat[];
  canCollect: boolean;
  onSuccess: (receipt?: PaymentTransaction | null) => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error" | "info" | "warning") => void;
}) {
  const m = student.activeMembership;
  const [newPlanId, setNewPlanId] = useState(m?.planId || plans[0]?.id || "");
  const [newShiftId, setNewShiftId] = useState(m?.shiftId || shifts[0]?.id || "");
  const [newSeatId, setNewSeatId] = useState(m?.seatId || "");
  const [paidRupees, setPaidRupees] = useState("0");
  const [method, setMethod] = useState<PaymentMethod>("UPI");
  const [busy, setBusy] = useState(false);

  const selectedPlan = plans.find((p) => p.id === newPlanId) || plans[0];
  const proRata = useMemo(() => {
    if (!m || !selectedPlan) return null;
    return computeProRataPlanChange({
      currentFeePaise: m.feePaise ?? rupeesToPaise(m.fee || 0),
      currentPaidPaise: m.paidAmountPaise ?? rupeesToPaise(m.paidAmount || 0),
      currentStartDate: m.startDate,
      currentEndDate: m.endDate,
      newPlanPricePaise: selectedPlan.basePricePaise ?? rupeesToPaise(selectedPlan.basePrice),
      asOfDate: getTodayIstDateString(),
    });
  }, [m, selectedPlan]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlanId) return;
    setBusy(true);
    try {
      const paidAmountPaise = canCollect
        ? Math.max(0, rupeesToPaise(Number(paidRupees) || 0))
        : 0;
      const res = await fetch("/api/memberships/change-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: student.id,
          newPlanId,
          newShiftId,
          newSeatId,
          paidAmountPaise,
          method,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        message?: string;
        receipt?: PaymentTransaction | null;
      };
      if (!res.ok || !data.success) {
        onNotify(data.error || "Failed to change plan.", "error");
        return;
      }
      onNotify(data.message || "Plan updated with pro-rata adjustment.", "success");
      await onSuccess(data.receipt);
      onClose();
    } catch {
      onNotify("Network error while changing plan.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Change Plan / Shift / Seat"
      subtitle={`${student.fullName} (${student.studentCode})`}
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">New Plan</label>
          <SelectDropdown value={newPlanId} onChange={(e) => setNewPlanId(e.target.value)}>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {formatPaise(p.basePricePaise ?? rupeesToPaise(p.basePrice))}
              </option>
            ))}
          </SelectDropdown>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Shift</label>
            <SelectDropdown value={newShiftId} onChange={(e) => setNewShiftId(e.target.value)}>
              {shifts.map((sh) => (
                <option key={sh.id} value={sh.id}>
                  {sh.name}
                </option>
              ))}
            </SelectDropdown>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Seat</label>
            <SelectDropdown value={newSeatId} onChange={(e) => setNewSeatId(e.target.value)}>
              {seats
                .filter(
                  (s) =>
                    s.id === m?.seatId ||
                    (students.length > 0
                      ? deriveSeatStatusForShift(s, students, newShiftId).status === "AVAILABLE"
                      : s.status === "AVAILABLE")
                )
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.seatCode} (Floor {s.floor})
                  </option>
                ))}
            </SelectDropdown>
          </div>
        </div>

        {proRata && (
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-1 tabular-nums">
            <div className="flex justify-between">
              <span className="text-slate-500">Unused credit ({proRata.remainingDays}d left)</span>
              <span className="font-mono font-semibold text-emerald-700">
                -{formatPaise(proRata.unusedCreditPaise)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Adjusted balance due</span>
              <span className="font-mono font-bold text-[#0D2137]">
                {formatPaise(proRata.newBalanceDuePaise)}
              </span>
            </div>
          </div>
        )}

        {canCollect && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Collect Difference (₹)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={paidRupees}
                onChange={(e) => setPaidRupees(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Mode</label>
              <SelectDropdown
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              >
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
              </SelectDropdown>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 font-semibold text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] px-4 rounded-xl bg-[#00A896] hover:bg-[#008F80] text-white font-semibold cursor-pointer disabled:opacity-60"
          >
            {busy ? "Saving..." : "Apply Plan Change"}
          </button>
        </div>
      </form>
    </Drawer>
  );
}

export function CancelPassSheet({
  isOpen,
  onClose,
  student,
  onSuccess,
  onNotify,
}: {
  isOpen: boolean;
  onClose: () => void;
  student: Student;
  onSuccess: () => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error" | "info" | "warning") => void;
}) {
  const m = student.activeMembership;
  const maxRefundPaise =
    (m?.paidAmountPaise ?? rupeesToPaise(m?.paidAmount || 0)) +
    (student.depositPaise ?? rupeesToPaise(student.deposit || 0));

  const [reason, setReason] = useState("");
  const [refundRupees, setRefundRupees] = useState("0");
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) {
      onNotify("Please provide a cancellation reason (min 3 characters).", "warning");
      return;
    }
    setBusy(true);
    try {
      const refundAmountPaise = Math.max(0, rupeesToPaise(Number(refundRupees) || 0));
      const res = await fetch("/api/memberships/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: student.id,
          reason: reason.trim(),
          refundAmountPaise,
          method,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.success) {
        onNotify(data.error || "Failed to cancel membership.", "error");
        return;
      }
      onNotify(data.message || "Membership cancelled and seat released.", "success");
      await onSuccess();
      onClose();
    } catch {
      onNotify("Network error while cancelling membership.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Cancel Pass & Optional Refund"
      subtitle={`${student.fullName} (${m?.seatCode || "FLEX"})`}
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]">
          Cancelling ends the membership immediately, releases seat{" "}
          <strong>{m?.seatCode || "FLEX"}</strong>, and logs an immutable cancellation event.
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Cancellation Reason (Required)
          </label>
          <input
            type="text"
            required
            minLength={3}
            placeholder="e.g. Relocating, exam completed"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Refund Amount (₹) — Max {formatPaise(maxRefundPaise)}
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={paiseToRupees(maxRefundPaise)}
              value={refundRupees}
              onChange={(e) => setRefundRupees(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Refund Mode</label>
            <SelectDropdown
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
            >
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
            </SelectDropdown>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 font-semibold text-slate-700 cursor-pointer"
          >
            Keep Pass
          </button>
          <button
            type="submit"
            disabled={busy || reason.trim().length < 3}
            className="min-h-[44px] px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold cursor-pointer disabled:opacity-60"
          >
            {busy ? "Cancelling..." : "Confirm Cancel Pass"}
          </button>
        </div>
      </form>
    </Drawer>
  );
}
