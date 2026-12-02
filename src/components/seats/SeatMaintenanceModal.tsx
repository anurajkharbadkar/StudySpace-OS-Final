"use client";

import React, { useState } from "react";
import { Seat } from "@/types";
import { Wrench, CheckCircle2, X, AlertTriangle } from "lucide-react";

interface SeatMaintenanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  seat: Seat;
  onToggleMaintenance: (seatId: string, reason?: string) => void;
}

export function SeatMaintenanceModal({
  isOpen,
  onClose,
  seat,
  onToggleMaintenance,
}: SeatMaintenanceModalProps) {
  const isCurrentlyBlocked = seat.status === "BLOCKED";
  const [reason, setReason] = useState<string>(seat.blockedReason || "");

  if (!isOpen) return null;

  const handleConfirm = () => {
    onToggleMaintenance(seat.id, reason.trim() || "Maintenance & repair inspection");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl ${isCurrentlyBlocked ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600"}`}>
              {isCurrentlyBlocked ? <CheckCircle2 className="w-5 h-5" /> : <Wrench className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0D2137]">
                {isCurrentlyBlocked ? "Unblock Desk from Maintenance" : "Hold Desk for Maintenance"}
              </h3>
              <p className="text-xs text-[#64748B]">Seat {seat.seatCode} | Floor {seat.floor}</p>
            </div>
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

        {isCurrentlyBlocked ? (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
              <span className="text-slate-500 font-medium">Current recorded reason:</span>
              <p className="font-semibold text-slate-800 bg-white p-2.5 rounded-lg border border-slate-200">
                {seat.blockedReason || "Maintenance & repair in progress."}
              </p>
            </div>
            <p className="text-xs text-slate-600">
              Unblocking this desk will immediately restore it to <strong className="text-emerald-700">AVAILABLE</strong> status, making it open for new student admissions and seat reassignments.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
              <span>
                Blocking a desk prevents all new admissions and locks the desk across all shifts until unblocked.
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#0D2137] uppercase tracking-wider">
                Reason for Maintenance Block <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                data-testid="maintenance-reason-input"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. AC duct condensation drip, socket repair, chair replacement"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-[#00A896] outline-none text-xs font-medium"
              />
            </div>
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
            data-testid="confirm-maintenance-btn"
            onClick={handleConfirm}
            className={`flex-1 py-2.5 rounded-xl text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-sm cursor-pointer ${
              isCurrentlyBlocked
                ? "bg-[#00A896] hover:bg-[#008f80]"
                : "bg-red-600 hover:bg-red-700"
            }`}
          >
            {isCurrentlyBlocked ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                Unblock Desk
              </>
            ) : (
              <>
                <Wrench className="w-4 h-4" />
                Confirm Block
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
