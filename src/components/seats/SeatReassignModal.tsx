"use client";

import React, { useState } from "react";
import { Seat, Student } from "@/types";
import { ArrowRight, CheckCircle2, AlertCircle, X } from "lucide-react";

interface SeatReassignModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSeat: Seat;
  student?: Student;
  availableSeats: Seat[];
  onConfirmReassign: (studentId: string, newSeatId: string) => { success: boolean; message: string };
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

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

    const res = onConfirmReassign(studentId, targetSeatId);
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
          <select
            data-testid="reassign-seat-select"
            value={targetSeatId}
            onChange={(e) => {
              setTargetSeatId(e.target.value);
              setErrorMsg(null);
            }}
            className="w-full px-3.5 py-2.5 bg-white rounded-xl border border-slate-300 text-xs font-medium outline-none focus:border-[#00A896]"
          >
            <option value="">Select an available seat...</option>
            {availableSeats.map((s) => (
              <option key={s.id} value={s.id}>
                Seat {s.seatCode} | Floor {s.floor} (Available)
              </option>
            ))}
          </select>
          {availableSeats.length === 0 && (
            <p className="text-xs text-red-600 font-medium">
              No vacant seats available on this floor/shift.
            </p>
          )}
        </div>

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
