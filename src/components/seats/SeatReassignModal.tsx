"use client";

import React, { useState } from "react";
import { Seat, Student } from "@/types";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { Button } from "@/components/ui/Button";
import { ArrowRight, CheckCircle2, AlertCircle, X } from "lucide-react";

import { getTodayIstDateString } from "@/lib/domain/formatters";
import { formatPaise, rupeesToPaise } from "@/lib/money";

interface SeatReassignModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSeat: Seat;
  student?: Student;
  availableSeats: Seat[];
  onConfirmReassign: (
    studentId: string,
    newSeatId: string,
    options?: { effectiveDate?: string; zonePriceDeltaPaise?: number; reason?: string }
  ) => { success: boolean; message: string };
}

export function SeatReassignModal({
  isOpen,
  onClose,
  currentSeat,
  student,
  availableSeats,
  onConfirmReassign,
}: SeatReassignModalProps) {
  const [targetSeatId, setTargetSeatId] = useState<string>("");
  const [effectiveDate, setEffectiveDate] = useState<string>(() => getTodayIstDateString());
  const [zoneDiffRupees, setZoneDiffRupees] = useState<string>("0");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const endDate = student?.activeMembership?.endDate || currentSeat.expiryDate;
  const startDate = student?.activeMembership?.startDate;
  const totalDays =
    startDate && endDate
      ? Math.max(
          1,
          Math.round((Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000)
        )
      : 30;
  const remainingDays = endDate
    ? Math.max(
        0,
        Math.round((Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${effectiveDate}T00:00:00Z`)) / 86_400_000)
      )
    : 0;
  const parsedDeltaPaise = rupeesToPaise(Number(zoneDiffRupees) || 0);
  const proRataPreviewPaise =
    parsedDeltaPaise !== 0 && remainingDays > 0
      ? Math.round((parsedDeltaPaise * remainingDays) / totalDays)
      : 0;

  const handleReassign = () => {
    setErrorMsg(null);
    if (!targetSeatId) {
      setErrorMsg("Please choose an available target seat.");
      return;
    }
    const studentId = student?.id || currentSeat.currentStudentId;
    if (!studentId) {
      setErrorMsg("No student is currently assigned to this seat.");
      return;
    }

    const defaultToday = getTodayIstDateString();
    const hasOptions = effectiveDate !== defaultToday || parsedDeltaPaise !== 0;
    const res = hasOptions
      ? onConfirmReassign(studentId, targetSeatId, {
          effectiveDate,
          ...(parsedDeltaPaise !== 0 ? { zonePriceDeltaPaise: parsedDeltaPaise } : {}),
        })
      : onConfirmReassign(studentId, targetSeatId);
    if (res.success) {
      onClose();
    } else {
      setErrorMsg(res.message);
    }
  };

  const selectedTargetSeat = availableSeats.find((s) => s.id === targetSeatId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-overlay">
      <div className="bg-surface rounded-container max-w-md w-full p-5 sm:p-6 elevation-2 border border-line space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-line">
          <div>
            <h3 className="text-sheet-title font-semibold text-fg">Reassign Student Seat</h3>
            <p className="text-caption text-fg-3">
              Move student to another vacant desk atomically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-control hover:bg-sunken text-fg-3 hover:text-fg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-control bg-bad-tint border border-line text-bad text-caption font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-bad" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Current Allocation Snapshot */}
        <div className="p-3.5 rounded-control bg-sunken border border-line space-y-2 text-caption">
          <div className="flex justify-between items-center">
            <span className="text-fg-3 font-medium">Current Student:</span>
            <span className="font-semibold text-fg">
              {student?.fullName || currentSeat.currentStudentName || "Assigned Student"}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-fg-3 font-medium">Source Seat:</span>
            <span className="font-semibold text-fg">
              Seat <span className="font-mono">{currentSeat.seatCode}</span> (Floor {currentSeat.floor})
            </span>
          </div>
          {currentSeat.expiryDate && (
            <div className="flex justify-between items-center">
              <span className="text-fg-3 font-medium">Membership Expiry:</span>
              <span className="tabular-nums text-fg-2">{currentSeat.expiryDate}</span>
            </div>
          )}
        </div>

        {/* Target Seat Picker */}
        <div className="space-y-2">
          <label className="block text-overline font-semibold text-fg-2 uppercase tracking-wider">
            Select Target Vacant Desk
          </label>
          <SelectDropdown
            fullWidth
            data-testid="reassign-seat-select"
            aria-label="Select Target Vacant Desk"
            value={targetSeatId}
            onChange={(e) => {
              setTargetSeatId(e.target.value);
              setErrorMsg(null);
            }}
          >
            <option value="">Select an available seat...</option>
            {availableSeats.map((s) => (
              <option key={s.id} value={s.id}>
                Seat {s.seatCode} | Floor {s.floor} (Available)
              </option>
            ))}
          </SelectDropdown>
          {availableSeats.length === 0 && (
            <p className="text-caption text-bad font-medium">
              No vacant seats available on this floor/shift.
            </p>
          )}
        </div>

        {/* Effective Date & Optional Pro-Rata Zone Price Difference (SEAT-06, BR-09) */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-overline font-semibold text-fg-2 uppercase tracking-wider mb-1">
              Effective Date
            </label>
            <input
              type="date"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              className="w-full min-h-11 lg:min-h-10 px-2.5 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm tabular-nums focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
            />
          </div>
          <div>
            <label className="block text-overline font-semibold text-fg-2 uppercase tracking-wider mb-1">
              Period Diff (₹)
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={zoneDiffRupees}
              onChange={(e) => setZoneDiffRupees(e.target.value)}
              placeholder="0"
              className="w-full min-h-11 lg:min-h-10 px-2.5 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm tabular-nums focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
            />
          </div>
        </div>
        {proRataPreviewPaise !== 0 && (
          <div className="p-2.5 rounded-control bg-sunken border border-line flex justify-between text-caption">
            <span className="text-fg-2 tabular-nums">
              Pro-rata ({remainingDays}/{totalDays}d remaining)
            </span>
            <span className="tabular-nums font-semibold text-fg">
              {proRataPreviewPaise > 0 ? "+" : ""}
              {formatPaise(proRataPreviewPaise)}
            </span>
          </div>
        )}

        {/* Action Preview */}
        {selectedTargetSeat && (
          <div className="p-3 bg-accent-soft border border-accent/25 rounded-control text-caption text-accent flex items-center justify-between font-semibold">
            <span className="font-mono">Seat {currentSeat.seatCode}</span>
            <ArrowRight className="w-4 h-4 text-accent" />
            <span className="font-mono">
              Seat {selectedTargetSeat.seatCode} (Floor {selectedTargetSeat.floor})
            </span>
          </div>
        )}

        {/* Buttons */}
        <div className="flex gap-2.5 pt-2">
          <Button variant="secondary" onClick={onClose} className="flex-1">
            Cancel
          </Button>
          <Button
            data-testid="confirm-reassign-btn"
            disabled={!targetSeatId}
            onClick={handleReassign}
            className="flex-1"
          >
            <CheckCircle2 className="w-4 h-4" />
            Confirm Reassignment
          </Button>
        </div>
      </div>
    </div>
  );
}
