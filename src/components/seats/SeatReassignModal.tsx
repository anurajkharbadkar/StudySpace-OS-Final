"use client";

import React, { useState } from "react";
import { Seat, Student } from "@/types";
import { SelectDropdown } from "@/components/ui/Dropdown";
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-[#0D2137]">Reassign Student Seat</h3>
            <p className="text-xs text-[#64748B]">
              Move student to another vacant desk atomically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Current Allocation Snapshot */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
          <div className="flex justify-between items-center">
            <span className="text-slate-500 font-medium">Current Student:</span>
            <span className="font-bold text-[#0D2137]">
              {student?.fullName || currentSeat.currentStudentName || "Assigned Student"}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-500 font-medium">Source Seat:</span>
            <span className="font-mono font-bold text-slate-800">
              Seat {currentSeat.seatCode} (Floor {currentSeat.floor})
            </span>
          </div>
          {currentSeat.expiryDate && (
            <div className="flex justify-between items-center">
              <span className="text-slate-500 font-medium">Membership Expiry:</span>
              <span className="font-mono text-slate-700">{currentSeat.expiryDate}</span>
            </div>
          )}
        </div>

        {/* Target Seat Picker */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-[#0D2137] uppercase tracking-wider">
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
            <p className="text-xs text-red-600 font-medium">
              No vacant seats available on this floor/shift.
            </p>
          )}
        </div>

        {/* Effective Date & Optional Pro-Rata Zone Price Difference (SEAT-06, BR-09) */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-[#0D2137] uppercase tracking-wider mb-1">
              Effective Date
            </label>
            <input
              type="date"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-200 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#0D2137] uppercase tracking-wider mb-1">
              Period Diff (₹)
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={zoneDiffRupees}
              onChange={(e) => setZoneDiffRupees(e.target.value)}
              placeholder="0"
              className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-200 text-xs font-mono"
            />
          </div>
        </div>
        {proRataPreviewPaise !== 0 && (
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex justify-between text-xs">
            <span className="text-slate-600">
              Pro-rata ({remainingDays}/{totalDays}d remaining)
            </span>
            <span className="font-mono font-bold text-[#0D2137]">
              {proRataPreviewPaise > 0 ? "+" : ""}
              {formatPaise(proRataPreviewPaise)}
            </span>
          </div>
        )}

        {/* Action Preview */}
        {selectedTargetSeat && (
          <div className="p-3 bg-[#E6F7F5] border border-[#99E2D8] rounded-xl text-xs text-[#00877A] flex items-center justify-between font-semibold">
            <span>Seat {currentSeat.seatCode}</span>
            <ArrowRight className="w-4 h-4 text-[#00A896]" />
            <span>Seat {selectedTargetSeat.seatCode} (Floor {selectedTargetSeat.floor})</span>
          </div>
        )}

        {/* Buttons */}
        <div className="flex gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="confirm-reassign-btn"
            disabled={!targetSeatId}
            onClick={handleReassign}
            className="flex-1 py-2.5 rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-50 text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            Confirm Reassignment
          </button>
        </div>
      </div>
    </div>
  );
}
