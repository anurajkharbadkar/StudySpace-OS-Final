"use client";

import React, { useState } from "react";
import { Seat } from "@/types";
import { Button } from "@/components/ui/Button";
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-overlay">
      <div className="bg-surface rounded-container max-w-md w-full p-5 sm:p-6 elevation-2 border border-line space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-line">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-control ${isCurrentlyBlocked ? "bg-ok-tint text-ok" : "bg-warn-tint text-warn"}`}>
              {isCurrentlyBlocked ? <CheckCircle2 className="w-5 h-5" /> : <Wrench className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-sheet-title font-semibold text-fg">
                {isCurrentlyBlocked ? "Unblock Desk from Maintenance" : "Hold Desk for Maintenance"}
              </h3>
              <p className="text-caption text-fg-3">
                Seat <span className="font-mono">{seat.seatCode}</span> | Floor {seat.floor}
              </p>
            </div>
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

        {isCurrentlyBlocked ? (
          <div className="space-y-4">
            <div className="p-3.5 rounded-control bg-sunken border border-line text-caption space-y-2">
              <span className="text-fg-3 font-medium">Current recorded reason:</span>
              <p className="font-medium text-fg bg-surface p-2.5 rounded-tag border border-line">
                {seat.blockedReason || "Maintenance & repair in progress."}
              </p>
            </div>
            <p className="text-caption text-fg-2">
              Unblocking this desk will immediately restore it to <strong className="text-ok">Available</strong> status, making it open for new student admissions and seat reassignments.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-3 rounded-control bg-warn-tint border border-line text-warn text-caption flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-warn mt-0.5" />
              <span>
                Blocking a desk prevents all new admissions and locks the desk across all shifts until unblocked.
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="block text-overline font-semibold text-fg-2 uppercase tracking-wider">
                Reason for Maintenance Block <span className="text-bad">*</span>
              </label>
              <input
                type="text"
                data-testid="maintenance-reason-input"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. AC duct condensation drip, socket repair, chair replacement"
                className="w-full min-h-11 lg:min-h-10 px-3.5 rounded-control border border-line-strong bg-surface text-fg focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25 text-base lg:text-sm"
              />
            </div>
          </div>
        )}

        {/* Buttons */}
        <div className="flex gap-2.5 pt-2">
          <Button variant="secondary" onClick={onClose} className="flex-1">
            Cancel
          </Button>
          <Button
            data-testid="confirm-maintenance-btn"
            variant={isCurrentlyBlocked ? "primary" : "danger"}
            onClick={handleConfirm}
            className="flex-1"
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
          </Button>
        </div>
      </div>
    </div>
  );
}
