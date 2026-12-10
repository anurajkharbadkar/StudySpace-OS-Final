"use client";

import React, { useState } from "react";
import { Drawer } from "@/components/ui/Drawer";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { paiseToRupees, formatPaise } from "@/lib/money";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
import type {
  Locker,
  MembershipPlan,
  PaymentMethod,
  Seat,
  Shift,
  Student,
} from "@/types";

export function CollectDuesModal({
  isOpen,
  onClose,
  student,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  student: Student;
  onSubmit: (amount: number, method: PaymentMethod, refId: string) => Promise<void>;
}) {
  const dueRupees = paiseToRupees(
    student.activeMembership?.balanceDuePaise ??
      Math.round((student.activeMembership?.balanceDue || 0) * 100)
  );
  const [amount, setAmount] = useState(String(dueRupees || ""));
  const [method, setMethod] = useState<PaymentMethod>("UPI");
  const [refId, setRefId] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Collect Pending Dues"
      subtitle={`${student.fullName} (${student.studentCode})`}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const amt = Number(amount);
          if (!Number.isFinite(amt) || amt <= 0) return;
          setBusy(true);
          try {
            await onSubmit(amt, method, refId);
            onClose();
          } finally {
            setBusy(false);
          }
        }}
        className="space-y-4 text-xs"
      >
        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Amount (₹)
          </label>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={dueRupees > 0 ? dueRupees : undefined}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Payment Method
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
        {method !== "CASH" && (
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Reference / UTR (optional)
            </label>
            <input
              type="text"
              value={refId}
              onChange={(e) => setRefId(e.target.value)}
              placeholder="UTR or transaction ref"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
            />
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
            className="min-h-[44px] px-4 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white font-semibold cursor-pointer disabled:opacity-60"
          >
            {busy ? "Recording..." : "Record Payment"}
          </button>
        </div>
      </form>
    </Drawer>
  );
}

export function RenewPlanModal({
  isOpen,
  onClose,
  student,
  students = [],
  plans,
  shifts,
  seats,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  student: Student;
  students?: Student[];
  plans: MembershipPlan[];
  shifts: Shift[];
  seats: Seat[];
  onSubmit: (
    planId: string,
    shiftId: string,
    seatId: string,
    paidAmount: number,
    method: PaymentMethod,
    refId: string
  ) => Promise<void>;
}) {
  const defaultPlan =
    plans.find((p) => p.id === student.activeMembership?.planId) || plans[0];
  const [planId, setPlanId] = useState(defaultPlan?.id || "");
  const [shiftId, setShiftId] = useState(
    student.activeMembership?.shiftId || shifts[0]?.id || ""
  );
  const selectableSeats = seats.filter(
    (s) =>
      s.id === student.activeMembership?.seatId ||
      (students.length > 0
        ? deriveSeatStatusForShift(s, students, shiftId).status === "AVAILABLE"
        : s.status === "AVAILABLE")
  );
  const [seatId, setSeatId] = useState(
    student.activeMembership?.seatId || selectableSeats[0]?.id || ""
  );
  const selectedPlan = plans.find((p) => p.id === planId) || defaultPlan;
  const planPriceRupees = selectedPlan
    ? paiseToRupees(
        selectedPlan.basePricePaise ?? Math.round((selectedPlan.basePrice || 0) * 100)
      )
    : 0;
  const [paidAmount, setPaidAmount] = useState(String(planPriceRupees || ""));
  const [method, setMethod] = useState<PaymentMethod>("UPI");
  const [refId, setRefId] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Renew / Change Plan"
      subtitle={`${student.fullName} (${student.studentCode})`}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await onSubmit(
              planId,
              shiftId,
              seatId,
              Number(paidAmount) || 0,
              method,
              refId
            );
            onClose();
          } finally {
            setBusy(false);
          }
        }}
        className="space-y-4 text-xs"
      >
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Plan</label>
          <SelectDropdown
            value={planId}
            onChange={(e) => {
              const val = e.target.value;
              setPlanId(val);
              const next = plans.find((p) => p.id === val);
              if (next) {
                setPaidAmount(
                  String(
                    paiseToRupees(
                      next.basePricePaise ?? Math.round((next.basePrice || 0) * 100)
                    )
                  )
                );
              }
            }}
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} —{" "}
                {formatPaise(
                  p.basePricePaise ?? Math.round((p.basePrice || 0) * 100)
                )}
              </option>
            ))}
          </SelectDropdown>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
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
            <label className="block font-semibold text-slate-700 mb-1">
              Seat
            </label>
            <SelectDropdown value={seatId} onChange={(e) => setSeatId(e.target.value)}>
              {selectableSeats.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.seatCode} (Floor {s.floor})
                  </option>
                ))}
            </SelectDropdown>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Amount Collected (₹)
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              required
              value={paidAmount}
              onChange={(e) => setPaidAmount(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Payment Method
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
        {method !== "CASH" && (
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Reference / UTR (optional)
            </label>
            <input
              type="text"
              value={refId}
              onChange={(e) => setRefId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
            />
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
            disabled={busy || !planId || !shiftId || !seatId}
            className="min-h-[44px] px-4 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white font-semibold cursor-pointer disabled:opacity-60"
          >
            {busy ? "Processing..." : "Confirm Renewal"}
          </button>
        </div>
      </form>
    </Drawer>
  );
}

export function TransferSeatModal({
  isOpen,
  onClose,
  student,
  students = [],
  seats,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  student: Student;
  students?: Student[];
  seats: Seat[];
  onSubmit: (newSeatId: string) => Promise<void>;
}) {
  const availableSeats = seats.filter((s) => {
    if (s.id === student.activeMembership?.seatId) return false;
    if (students.length > 0 && student.activeMembership?.shiftId) {
      return (
        deriveSeatStatusForShift(s, students, student.activeMembership.shiftId).status ===
        "AVAILABLE"
      );
    }
    return s.status === "AVAILABLE";
  });
  const [newSeatId, setNewSeatId] = useState(availableSeats[0]?.id || "");
  const [busy, setBusy] = useState(false);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Transfer Seat"
      subtitle={`Current: ${student.activeMembership?.seatCode || "Unassigned"}`}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!newSeatId) return;
          setBusy(true);
          try {
            await onSubmit(newSeatId);
            onClose();
          } finally {
            setBusy(false);
          }
        }}
        className="space-y-4 text-xs"
      >
        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Target Available Seat
          </label>
          <SelectDropdown value={newSeatId} onChange={(e) => setNewSeatId(e.target.value)}>
            {availableSeats.length === 0 ? (
              <option value="">No vacant seats available</option>
            ) : (
              availableSeats.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.seatCode} · Floor {s.floor} · {s.type}
                </option>
              ))
            )}
          </SelectDropdown>
        </div>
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
            disabled={busy || !newSeatId}
            className="min-h-[44px] px-4 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white font-semibold cursor-pointer disabled:opacity-60"
          >
            {busy ? "Transferring..." : "Transfer Seat"}
          </button>
        </div>
      </form>
    </Drawer>
  );
}

export function EditStudentModal({
  isOpen,
  onClose,
  student,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  student: Student;
  onSubmit: (payload: {
    fullName: string;
    phone: string;
    email: string;
    emergencyContact: string;
    address: string;
    kycDocType: string;
    examTarget: string;
    dateOfBirth?: string;
    gender?: string;
    notes: string;
    avatarUrl?: string;
  }) => Promise<void>;
}) {
  const [fullName, setFullName] = useState(student.fullName);
  const [phone, setPhone] = useState(student.phone);
  const [email, setEmail] = useState(student.email || "");
  const [emergencyContact, setEmergencyContact] = useState(
    student.emergencyContact || ""
  );
  const [address, setAddress] = useState(student.address || "");
  const [kycDocType, setKycDocType] = useState(
    student.kycDocType || "Aadhaar Card"
  );
  const [examTarget, setExamTarget] = useState(student.examTarget || "");
  const [dateOfBirth, setDateOfBirth] = useState(student.dateOfBirth || "");
  const [gender, setGender] = useState(student.gender || "");
  const [notes, setNotes] = useState(student.notes || "");
  const [avatarUrl, setAvatarUrl] = useState(student.avatarUrl || "");
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadErr(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setUploadErr("Only PNG, JPEG, or WebP images are allowed.");
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      setUploadErr("Photo must be under 1.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setAvatarUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Edit Student Details"
      subtitle={student.studentCode}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await onSubmit({
              fullName,
              phone,
              email,
              emergencyContact,
              address,
              kycDocType,
              examTarget,
              dateOfBirth,
              gender,
              notes,
              ...(avatarUrl !== (student.avatarUrl || "") ? { avatarUrl } : {}),
            });
            onClose();
          } finally {
            setBusy(false);
          }
        }}
        className="space-y-3 text-xs"
      >
        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Photo (PNG/JPEG/WebP, max 1.5 MB)
          </label>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handlePhotoChange}
            className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:font-semibold"
          />
          {uploadErr && <p className="text-red-600 mt-1">{uploadErr}</p>}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Phone
            </label>
            <input
              type="tel"
              inputMode="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Email
            </label>
            <input
              type="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Emergency Contact
            </label>
            <input
              type="text"
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              ID Proof Type
            </label>
            <input
              type="text"
              value={kycDocType}
              onChange={(e) => setKycDocType(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Exam Target
            </label>
            <input
              type="text"
              value={examTarget}
              onChange={(e) => setExamTarget(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Date of Birth
            </label>
            <input
              type="date"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Gender
            </label>
            <SelectDropdown value={gender} onChange={(e) => setGender(e.target.value)}>
              <option value="">Prefer not to say</option>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="OTHER">Other</option>
            </SelectDropdown>
          </div>
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Address
          </label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Staff Operational Notes
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full p-3 rounded-xl border border-slate-300 text-base sm:text-xs"
          />
        </div>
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
            className="min-h-[44px] px-4 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white font-semibold cursor-pointer disabled:opacity-60"
          >
            {busy ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </Drawer>
  );
}

export function AssignLockerModal({
  isOpen,
  onClose,
  availableLockers,
  onAssign,
}: {
  isOpen: boolean;
  onClose: () => void;
  availableLockers: Locker[];
  onAssign: (lockerId: string) => Promise<void>;
}) {
  const [lockerId, setLockerId] = useState(availableLockers[0]?.id || "");
  const [busy, setBusy] = useState(false);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Assign Locker"
      subtitle="Select an available locker"
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!lockerId) return;
          setBusy(true);
          try {
            await onAssign(lockerId);
            onClose();
          } finally {
            setBusy(false);
          }
        }}
        className="space-y-4 text-xs"
      >
        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Available Locker
          </label>
          <SelectDropdown value={lockerId} onChange={(e) => setLockerId(e.target.value)}>
            {availableLockers.length === 0 ? (
              <option value="">No available lockers</option>
            ) : (
              availableLockers.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.lockerCode} · Floor {l.floor} · Deposit{" "}
                  {formatPaise(l.depositPaise)}
                </option>
              ))
            )}
          </SelectDropdown>
        </div>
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
            disabled={busy || !lockerId}
            className="min-h-[44px] px-4 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white font-semibold cursor-pointer disabled:opacity-60"
          >
            {busy ? "Assigning..." : "Assign Locker"}
          </button>
        </div>
      </form>
    </Drawer>
  );
}
