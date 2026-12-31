"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Drawer } from "@/components/ui/Drawer";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { Button } from "@/components/ui/Button";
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
  preselectedStudentId,
  plans,
  shifts,
  shiftsEnabled = shifts.length > 0,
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
  preselectedStudentId?: string;
  plans: MembershipPlan[];
  shifts: Shift[];
  shiftsEnabled?: boolean;
  seats: Seat[];
  canOverridePrice: boolean;
  canCollect: boolean;
  isOwner: boolean;
  onSuccess: (receipt?: PaymentTransaction | null) => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error" | "info" | "warning") => void;
}) {
  const defaultPlan = plans[0];
  const [studentId, setStudentId] = useState(
    () =>
      preselectedStudentId ||
      students.find((s) => !s.activeMembership)?.id ||
      students[0]?.id ||
      ""
  );
  useEffect(() => {
    if (!isOpen) return;
    if (preselectedStudentId) {
      setStudentId(preselectedStudentId);
    }
  }, [isOpen, preselectedStudentId]);
  const [planId, setPlanId] = useState(defaultPlan?.id || "");
  const [shiftId, setShiftId] = useState(shifts[0]?.id || "");
  const [seatId, setSeatId] = useState(
    () =>
      seats.find(
        (s) =>
          s.isActive !== false &&
          deriveSeatStatusForShift(s, students, shifts[0]?.id, shifts).status === "AVAILABLE"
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
          (s.type === "ROTATIONAL" ||
            deriveSeatStatusForShift(s, students, shiftId, shifts).status === "AVAILABLE")
      ),
    [seats, students, shiftId]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId || !planId || (shiftsEnabled && !shiftId) || !seatId) return;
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
        onNotify(data.error || "Failed to assign member plan.", "error");
        return;
      }
      onNotify(data.message || "Member plan assigned.", "success");
      await onSuccess(data.receipt);
      onClose();
    } catch {
      onNotify("Network error while assigning plan.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Start a Plan"
      subtitle={
        shiftsEnabled
          ? "Select plan, shift, seat, and optional initial payment"
          : "Select plan, seat, and optional initial payment"
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-secondary">
        <div className="flex items-center justify-between gap-2 bg-sunken px-3 py-2.5 rounded-control border border-line">
          <span className="text-fg-3">New walk-in member?</span>
          <Link
            href="/admissions/new"
            className="font-semibold text-accent hover:underline"
          >
            Full Enrollment Form
          </Link>
        </div>

        <div>
          <label className="block font-medium text-fg mb-1.5">
            Member
          </label>
          <SelectDropdown value={studentId} onChange={(e) => setStudentId(e.target.value)}>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({s.studentCode})
                {s.activeMembership ? ` - ${s.activeMembership.seatCode}` : " - No plan yet"}
              </option>
            ))}
          </SelectDropdown>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-fg mb-1.5">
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
            <label className="block font-medium text-fg mb-1.5">
              Start Date
            </label>
            <input
              type="date"
              value={startDate}
              min={isOwner ? undefined : getTodayIstDateString()}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
            />
          </div>
        </div>

        <div className={`grid grid-cols-1 ${shiftsEnabled ? "sm:grid-cols-2" : ""} gap-3`}>
          {shiftsEnabled && (
            <div>
              <label className="block font-medium text-fg mb-1.5">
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
          )}
          <div>
            <label className="block font-medium text-fg mb-1.5">
              Seat
            </label>
            <SelectDropdown value={seatId} onChange={(e) => setSeatId(e.target.value)}>
              {availableSeats.map((s) => {
                const derivedStatus = deriveSeatStatusForShift(
                  s,
                  students,
                  shiftId,
                  shifts
                ).status;
                return (
                  <option key={s.id} value={s.id}>
                    {s.seatCode} (Floor {s.floor}, {s.type === "ROTATIONAL" ? "Rotational" : derivedStatus})
                  </option>
                );
              })}
            </SelectDropdown>
          </div>
        </div>

        {canOverridePrice && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-fg mb-1.5">
                Custom Price (₹)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                placeholder={String(paiseToRupees(baseFeePaise))}
                value={customFeeRupees}
                onChange={(e) => setCustomFeeRupees(e.target.value)}
                className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block font-medium text-fg mb-1.5">
                Discount (₹)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={discountRupees}
                onChange={(e) => setDiscountRupees(e.target.value)}
                className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
              />
            </div>
          </div>
        )}

        {canCollect && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-fg mb-1.5">
                Paid Now (₹) — Net {formatPaise(finalFeePaise)}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={paiseToRupees(finalFeePaise)}
                value={paidRupees}
                onChange={(e) => setPaidRupees(e.target.value)}
                className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block font-medium text-fg mb-1.5">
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
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={busy || !studentId || !planId || (shiftsEnabled && !shiftId) || !seatId}
          >
            {busy ? "Starting..." : "Start Plan"}
          </Button>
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
  shiftsEnabled = shifts.length > 0,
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
  shiftsEnabled?: boolean;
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
      <form onSubmit={handleSubmit} className="space-y-4 text-secondary">
        <div>
          <label className="block font-semibold text-fg mb-1">New Plan</label>
          <SelectDropdown value={newPlanId} onChange={(e) => setNewPlanId(e.target.value)}>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {formatPaise(p.basePricePaise ?? rupeesToPaise(p.basePrice))}
              </option>
            ))}
          </SelectDropdown>
        </div>

        <div className={`grid ${shiftsEnabled ? "grid-cols-2" : "grid-cols-1"} gap-3`}>
          {shiftsEnabled && (
            <div>
              <label className="block font-medium text-fg mb-1.5">Shift</label>
              <SelectDropdown value={newShiftId} onChange={(e) => setNewShiftId(e.target.value)}>
                {shifts.map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    {sh.name}
                  </option>
                ))}
              </SelectDropdown>
            </div>
          )}
          <div>
            <label className="block font-medium text-fg mb-1.5">Seat</label>
            <SelectDropdown value={newSeatId} onChange={(e) => setNewSeatId(e.target.value)}>
              {seats
                .filter(
                  (s) =>
                    s.id === m?.seatId ||
                    (students.length > 0
                      ? deriveSeatStatusForShift(s, students, newShiftId, shifts).status ===
                        "AVAILABLE"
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

        {proRata && selectedPlan && (
          <div className="rounded-control bg-sunken border border-line p-3 space-y-1.5 tabular-nums text-secondary">
            <div className="flex justify-between">
              <span className="text-fg-3">New plan fee</span>
              <span className="font-medium text-fg">
                {formatPaise(
                  selectedPlan.basePricePaise ?? rupeesToPaise(selectedPlan.basePrice)
                )}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-fg-3">Unused credit ({proRata.remainingDays}d left)</span>
              <span className="font-semibold text-ok">
                -{formatPaise(proRata.unusedCreditPaise)}
              </span>
            </div>
            <div className="pt-1.5 border-t border-line flex justify-between">
              <span className="text-fg-2 font-medium">Difference in amount</span>
              <span
                className={`font-semibold ${
                  proRata.netAdjustmentPaise > 0
                    ? "text-warn"
                    : proRata.netAdjustmentPaise < 0
                    ? "text-ok"
                    : "text-fg"
                }`}
              >
                {proRata.netAdjustmentPaise > 0
                  ? `+${formatPaise(proRata.netAdjustmentPaise)}`
                  : proRata.netAdjustmentPaise < 0
                  ? `-${formatPaise(Math.abs(proRata.netAdjustmentPaise))} credit`
                  : formatPaise(0)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-fg-3">Adjusted balance due</span>
              <span className="font-semibold text-fg">
                {formatPaise(proRata.newBalanceDuePaise)}
              </span>
            </div>
          </div>
        )}

        {canCollect && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-fg mb-1.5">
                Collect Difference (₹)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={paidRupees}
                onChange={(e) => setPaidRupees(e.target.value)}
                className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block font-medium text-fg mb-1.5">Mode</label>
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
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="md" disabled={busy}>
            {busy ? "Saving..." : "Apply Plan Change"}
          </Button>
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
        onNotify(data.error || "Failed to cancel member plan.", "error");
        return;
      }
      onNotify(data.message || "Member plan cancelled and seat released.", "success");
      await onSuccess();
      onClose();
    } catch {
      onNotify("Network error while cancelling plan.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Cancel Plan & Optional Refund"
      subtitle={`${student.fullName} (${m?.seatCode || "FLEX"})`}
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-secondary">
        <div className="p-3.5 rounded-control bg-bad-tint border border-bad/25 text-bad">
          Cancelling ends the member plan immediately, releases seat{" "}
          <strong className="font-mono">{m?.seatCode || "FLEX"}</strong>, and logs an immutable cancellation event.
        </div>

        <div>
          <label className="block font-medium text-fg mb-1.5">
            Cancellation Reason
          </label>
          <input
            type="text"
            required
            minLength={3}
            placeholder="e.g. Relocating, exam completed"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-fg mb-1.5">
              Refund Amount (₹) — Max {formatPaise(maxRefundPaise)}
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={paiseToRupees(maxRefundPaise)}
              value={refundRupees}
              onChange={(e) => setRefundRupees(e.target.value)}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block font-medium text-fg mb-1.5">Refund Mode</label>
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
          <Button variant="secondary" size="md" onClick={onClose}>
            Keep Plan
          </Button>
          <Button
            type="submit"
            variant="danger"
            size="md"
            disabled={busy || reason.trim().length < 3}
          >
            {busy ? "Cancelling..." : "Confirm Cancel Plan"}
          </Button>
        </div>
      </form>
    </Drawer>
  );
}

export function PausePlanDrawer({
  isOpen,
  onClose,
  student,
  requestOnly,
  onNotify,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  student: Student | null;
  requestOnly: boolean;
  onNotify: (
    msg: string,
    type?: "success" | "error" | "info" | "warning",
    action?: { label: string; onClick: () => void }
  ) => void;
  onSuccess: () => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [pauseStartDate, setPauseStartDate] = useState(() => getTodayIstDateString());
  const [expectedResumeDate, setExpectedResumeDate] = useState(() => {
    const start = getTodayIstDateString();
    const d = new Date(`${start}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const start = getTodayIstDateString();
    setReason("");
    setPauseStartDate(start);
    const d = new Date(`${start}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 7);
    setExpectedResumeDate(d.toISOString().slice(0, 10));
  }, [isOpen, student?.id]);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student) return;
    if (reason.trim().length < 3) {
      onNotify("Please enter a pause reason (min 3 chars).", "warning");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/memberships/pause", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: student.id,
          reason: reason.trim(),
          pauseStartDate,
          expectedResumeDate,
          requestOnly,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        message?: string;
        requestSubmitted?: boolean;
      } | null;
      if (!res.ok || !data?.success) {
        onNotify(data?.error || "Failed to pause plan.", "error");
        return;
      }
      const targetId = student.id;
      const targetName = student.fullName;
      onClose();
      await onSuccess();
      if (data.requestSubmitted) {
        onNotify(data.message || "Pause request submitted.", "info");
      } else {
        onNotify(data.message || `Paused plan for ${targetName}.`, "success", {
          label: "Undo",
          onClick: () => {
            void fetch("/api/memberships/resume", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ studentId: targetId, reason: "Undo pause" }),
            }).then(() => onSuccess());
          },
        });
      }
    } catch {
      onNotify("Network error while pausing plan.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen && Boolean(student)}
      onClose={onClose}
      title={
        student
          ? requestOnly
            ? `Request Pause for ${student.fullName}`
            : `Pause Plan for ${student.fullName}`
          : "Pause Plan"
      }
      width="max-w-[480px]"
    >
      {student && (
        <form onSubmit={handleConfirm} className="space-y-4">
          <p className="text-secondary text-fg-3">
            Freezing pauses remaining validity days (up to plan pause limit) and extends the end date automatically on resume.
          </p>

          <div className="space-y-4">
            <div>
              <label className="block text-secondary font-medium text-fg mb-1.5">
                Reason for Pause
              </label>
              <input
                type="text"
                placeholder="e.g. Exam trip, family emergency"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full min-h-11 lg:min-h-10 px-3 text-base lg:text-sm rounded-control border border-line-strong bg-surface text-fg focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-secondary font-medium text-fg mb-1.5">
                  Pause Start Date
                </label>
                <input
                  type="date"
                  value={pauseStartDate}
                  onChange={(e) => setPauseStartDate(e.target.value)}
                  className="w-full min-h-11 lg:min-h-10 px-3 text-base lg:text-sm rounded-control border border-line-strong bg-surface text-fg focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
                />
              </div>
              <div>
                <label className="block text-secondary font-medium text-fg mb-1.5">
                  Expected Resume Date
                </label>
                <input
                  type="date"
                  value={expectedResumeDate}
                  min={pauseStartDate || undefined}
                  onChange={(e) => setExpectedResumeDate(e.target.value)}
                  className="w-full min-h-11 lg:min-h-10 px-3 text-base lg:text-sm rounded-control border border-line-strong bg-surface text-fg focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="md" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" disabled={busy}>
              {busy ? "Saving..." : requestOnly ? "Submit Request" : "Confirm Pause"}
            </Button>
          </div>
        </form>
      )}
    </Drawer>
  );
}
