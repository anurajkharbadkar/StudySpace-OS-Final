"use client";

import React, { useState } from "react";
import { Drawer } from "@/components/ui/Drawer";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { Button } from "@/components/ui/Button";
import { GuidingDot } from "@/components/ui/GuidingDot";
import { DriveMediaInput } from "@/components/ui/DriveMediaInput";
import { ACADEMIC_GOALS } from "@/components/admissions/Step1StudentKYC";
import { paiseToRupees, formatPaise } from "@/lib/money";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
import { getMissingStudentDetails } from "@/lib/domain/profile-completeness";
import { useActionGuide } from "@/lib/hooks/useActionGuide";
import type {
  Locker,
  MembershipPlan,
  PaymentMethod,
  Seat,
  Shift,
  Student,
} from "@/types";

export type ModalSubmitResult =
  | void
  | boolean
  | { success: boolean; error?: string };

function didModalSubmitSucceed(result: ModalSubmitResult): {
  ok: boolean;
  error?: string;
} {
  if (result === false) return { ok: false };
  if (typeof result === "object" && result !== null && "success" in result) {
    return { ok: result.success, error: result.error };
  }
  return { ok: true };
}

async function runModalSubmit(
  action: () => Promise<ModalSubmitResult>,
  setBusy: (value: boolean) => void,
  setSubmitError: (msg: string | null) => void,
  onClose: () => void,
  fallbackError: string,
  networkError: string
) {
  setSubmitError(null);
  setBusy(true);
  try {
    const outcome = didModalSubmitSucceed(await action());
    if (!outcome.ok) {
      setSubmitError(outcome.error || fallbackError);
      return;
    }
    onClose();
  } catch (err) {
    setSubmitError(err instanceof Error ? err.message : networkError);
  } finally {
    setBusy(false);
  }
}

function InlineSubmitError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="px-3.5 py-2.5 rounded-control bg-bad-tint border border-bad/25 text-caption text-bad"
    >
      {error}
    </div>
  );
}

export function CollectDuesModal({
  isOpen,
  onClose,
  student,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  student: Student;
  onSubmit: (
    amount: number,
    method: PaymentMethod,
    refId: string
  ) => Promise<ModalSubmitResult>;
}) {
  const dueRupees = paiseToRupees(
    student.activeMembership?.balanceDuePaise ??
      Math.round((student.activeMembership?.balanceDue || 0) * 100)
  );
  const [amount, setAmount] = useState(String(dueRupees || ""));
  const [method, setMethod] = useState<PaymentMethod>("UPI");
  const [refId, setRefId] = useState("");
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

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
          await runModalSubmit(
            () => onSubmit(amt, method, refId),
            setBusy,
            setSubmitError,
            onClose,
            "Could not record payment.",
            "Network error — payment was not recorded."
          );
        }}
        className="space-y-4 text-secondary"
      >
        <InlineSubmitError error={submitError} />
        <div>
          <label className="block font-medium text-fg mb-1.5">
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
            className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
          />
        </div>
        <div>
          <label className="block font-medium text-fg mb-1.5">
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
            <label className="block font-medium text-fg mb-1.5">
              Reference / UTR (optional)
            </label>
            <input
              type="text"
              value={refId}
              onChange={(e) => setRefId(e.target.value)}
              placeholder="UTR or transaction ref"
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg font-mono text-base lg:text-sm focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
            />
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="md" disabled={busy}>
            {busy ? "Recording..." : "Record Payment"}
          </Button>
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
  shiftsEnabled = shifts.length > 0,
  seats,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  student: Student;
  students?: Student[];
  plans: MembershipPlan[];
  shifts: Shift[];
  shiftsEnabled?: boolean;
  seats: Seat[];
  onSubmit: (
    planId: string,
    shiftId: string,
    seatId: string,
    paidAmount: number,
    method: PaymentMethod,
    refId: string
  ) => Promise<ModalSubmitResult>;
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
        ? deriveSeatStatusForShift(s, students, shiftId, shifts).status === "AVAILABLE"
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
  const [submitError, setSubmitError] = useState<string | null>(null);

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
          await runModalSubmit(
            () =>
              onSubmit(
                planId,
                shiftId,
                seatId,
                Number(paidAmount) || 0,
                method,
                refId
              ),
            setBusy,
            setSubmitError,
            onClose,
            "Could not renew plan.",
            "Network error — plan renewal was not saved."
          );
        }}
        className="space-y-4 text-secondary"
      >
        <InlineSubmitError error={submitError} />
        <div>
          <label className="block font-medium text-fg mb-1.5">Plan</label>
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
            <label className="block font-medium text-fg mb-1.5">
              Amount Collected (₹)
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              required
              value={paidAmount}
              onChange={(e) => setPaidAmount(e.target.value)}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
            />
          </div>
          <div>
            <label className="block font-medium text-fg mb-1.5">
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
            <label className="block font-medium text-fg mb-1.5">
              Reference / UTR (optional)
            </label>
            <input
              type="text"
              value={refId}
              onChange={(e) => setRefId(e.target.value)}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg font-mono text-base lg:text-sm focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
            />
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
            disabled={busy || !planId || (shiftsEnabled && !shiftId) || !seatId}
          >
            {busy ? "Processing..." : "Confirm Renewal"}
          </Button>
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
  shifts = [],
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  student: Student;
  students?: Student[];
  seats: Seat[];
  shifts?: Shift[];
  onSubmit: (newSeatId: string) => Promise<ModalSubmitResult>;
}) {
  const availableSeats = seats.filter((s) => {
    if (s.id === student.activeMembership?.seatId) return false;
    if (students.length > 0 && student.activeMembership?.shiftId) {
      return (
        deriveSeatStatusForShift(
          s,
          students,
          student.activeMembership.shiftId,
          shifts
        ).status === "AVAILABLE"
      );
    }
    return s.status === "AVAILABLE";
  });
  const [newSeatId, setNewSeatId] = useState(availableSeats[0]?.id || "");
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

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
          await runModalSubmit(
            () => onSubmit(newSeatId),
            setBusy,
            setSubmitError,
            onClose,
            "Could not transfer seat.",
            "Network error — seat was not transferred."
          );
        }}
        className="space-y-4 text-secondary"
      >
        <InlineSubmitError error={submitError} />
        <div>
          <label className="block font-medium text-fg mb-1.5">
            Target Available Seat
          </label>
          <SelectDropdown value={newSeatId} onChange={(e) => setNewSeatId(e.target.value)}>
            {availableSeats.length === 0 ? (
              <option value="">No vacant seats available</option>
            ) : (
              availableSeats.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.seatCode} (Floor {s.floor}, {s.type})
                </option>
              ))
            )}
          </SelectDropdown>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={busy || !newSeatId}
          >
            {busy ? "Transferring..." : "Transfer Seat"}
          </Button>
        </div>
      </form>
    </Drawer>
  );
}

export function EditStudentModal({
  isOpen,
  onClose,
  student,
  guideMissing = false,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  student: Student;
  guideMissing?: boolean;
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
    kycDocUrl?: string;
  }) => Promise<ModalSubmitResult>;
}) {
  const existingIdDoc = (student.documents ?? []).find((d) => d.kind === "ID_PROOF");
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
  const [kycDocUrl, setKycDocUrl] = useState(existingIdDoc?.dataUrl || "");
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const missingDetails = getMissingStudentDetails({
    ...student,
    fullName,
    phone,
    examTarget,
  });
  const missingKeys = new Set(missingDetails.map((d) => d.key));
  const firstMissingKey = missingDetails[0]?.key ?? null;

  const fullNameGuide = useActionGuide<HTMLDivElement>({
    active: isOpen && guideMissing && firstMissingKey === "fullName",
    delayMs: 180,
  });
  const phoneGuide = useActionGuide<HTMLDivElement>({
    active: isOpen && guideMissing && firstMissingKey === "phone",
    delayMs: 180,
  });
  const examTargetGuide = useActionGuide<HTMLDivElement>({
    active: isOpen && guideMissing && firstMissingKey === "examTarget",
    delayMs: 180,
  });

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Edit Member Details"
      subtitle={student.studentCode}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await runModalSubmit(
            () =>
              onSubmit({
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
                ...(kycDocUrl !== (existingIdDoc?.dataUrl || "") ? { kycDocUrl } : {}),
              }),
            setBusy,
            setSubmitError,
            onClose,
            "Could not update member details.",
            "Network error — changes were not saved."
          );
        }}
        className="space-y-3 text-secondary"
      >
        <InlineSubmitError error={submitError} />
        {guideMissing && missingDetails.length > 0 && (
          <div className="px-3.5 py-2.5 rounded-control bg-warn-bg/50 border border-warn/25 text-caption text-fg">
            Add <strong>{missingDetails.map((d) => d.label.toLowerCase()).join(", ")}</strong> below to finish this profile.
          </div>
        )}
        <DriveMediaInput
          id="edit-student-avatar"
          layout="minimal"
          label="Profile Photo"
          optionalTag="(Optional)"
          value={avatarUrl}
          onChange={setAvatarUrl}
          acceptLocalFile
          previewShape="circle"
        />
        <DriveMediaInput
          id="edit-student-kyc-doc"
          layout="minimal"
          label="ID Proof Document"
          optionalTag="(Optional)"
          value={kycDocUrl}
          onChange={setKycDocUrl}
          acceptLocalFile
          allowPdfLocalFile
          previewShape="square"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div
            ref={fullNameGuide.ref}
            className={`relative ${
              fullNameGuide.highlighted
                ? "p-2 -m-2 rounded-control bg-warn-bg/30 ring-2 ring-warn/50 transition-all"
                : ""
            }`}
          >
            {missingKeys.has("fullName") && (
              <GuidingDot tone="amber" size="xs" placement="top-right" ringSurface="surface" pulse={guideMissing} />
            )}
            <label className="block font-medium text-fg mb-1.5">
              Full Name
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                fullNameGuide.dismissGuide();
              }}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
            />
          </div>
          <div
            ref={phoneGuide.ref}
            className={`relative ${
              phoneGuide.highlighted
                ? "p-2 -m-2 rounded-control bg-warn-bg/30 ring-2 ring-warn/50 transition-all"
                : ""
            }`}
          >
            {missingKeys.has("phone") && (
              <GuidingDot tone="amber" size="xs" placement="top-right" ringSurface="surface" pulse={guideMissing} />
            )}
            <label className="block font-medium text-fg mb-1.5">
              Phone
            </label>
            <input
              type="tel"
              inputMode="tel"
              required
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                phoneGuide.dismissGuide();
              }}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm tabular-nums focus:outline-none focus:border-accent"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-fg mb-1.5">
              Email
            </label>
            <input
              type="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block font-medium text-fg mb-1.5">
              Emergency Contact
            </label>
            <input
              type="text"
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-fg mb-1.5">
              ID Proof Type
            </label>
            <input
              type="text"
              value={kycDocType}
              onChange={(e) => setKycDocType(e.target.value)}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
            />
          </div>
          <div
            ref={examTargetGuide.ref}
            className={`relative ${
              examTargetGuide.highlighted
                ? "p-2 -m-2 rounded-control bg-warn-bg/30 ring-2 ring-warn/50 transition-all"
                : ""
            }`}
          >
            {missingKeys.has("examTarget") && (
              <GuidingDot tone="amber" size="xs" placement="top-right" ringSurface="surface" pulse={guideMissing} />
            )}
            <label htmlFor="edit-student-exam-target" className="block font-medium text-fg mb-1.5">
              Exam Target
            </label>
            <SelectDropdown
              id="edit-student-exam-target"
              value={examTarget}
              onChange={(e) => {
                setExamTarget(e.target.value);
                examTargetGuide.dismissGuide();
              }}
            >
              <option value="">Select exam target</option>
              {examTarget &&
                !ACADEMIC_GOALS.some((g) => g.value === examTarget) && (
                  <option value={examTarget}>{examTarget}</option>
                )}
              {ACADEMIC_GOALS.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </SelectDropdown>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-fg mb-1.5">
              Date of Birth
            </label>
            <input
              type="date"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block font-medium text-fg mb-1.5">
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
          <label className="block font-medium text-fg mb-1.5">
            Address
          </label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
          />
        </div>
        <div>
          <label className="block font-medium text-fg mb-1.5">
            Staff Operational Notes
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full p-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="md" disabled={busy}>
            {busy ? "Saving..." : "Save Changes"}
          </Button>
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
  onAssign: (lockerId: string) => Promise<ModalSubmitResult>;
}) {
  const [lockerId, setLockerId] = useState(availableLockers[0]?.id || "");
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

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
          await runModalSubmit(
            () => onAssign(lockerId),
            setBusy,
            setSubmitError,
            onClose,
            "Could not assign locker.",
            "Network error — locker was not assigned."
          );
        }}
        className="space-y-4 text-secondary"
      >
        <InlineSubmitError error={submitError} />
        <div>
          <label className="block font-medium text-fg mb-1.5">
            Available Locker
          </label>
          <SelectDropdown value={lockerId} onChange={(e) => setLockerId(e.target.value)}>
            {availableLockers.length === 0 ? (
              <option value="">No available lockers</option>
            ) : (
              availableLockers.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.lockerCode} (Floor {l.floor}, Deposit{" "}
                  {formatPaise(l.depositPaise)})
                </option>
              ))
            )}
          </SelectDropdown>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={busy || !lockerId}
          >
            {busy ? "Assigning..." : "Assign Locker"}
          </Button>
        </div>
      </form>
    </Drawer>
  );
}
