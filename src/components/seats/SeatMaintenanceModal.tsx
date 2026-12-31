"use client";

import React, { useState } from "react";
import { Seat } from "@/types";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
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
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={isCurrentlyBlocked ? "Unblock Desk from Maintenance" : "Hold Desk for Maintenance"}
      subtitle={`Seat ${seat.seatCode} | Floor ${seat.floor}`}
      width="max-w-[480px]"
    >
      <div className="space-y-5">

        {isCurrentlyBlocked ? (
          <div className="space-y-4">
            <div className="p-3.5 rounded-control bg-sunken border border-line text-caption space-y-2">
              <span className="text-fg-3 font-medium">Current recorded reason:</span>
              <p className="font-medium text-fg bg-surface p-2.5 rounded-tag border border-line">
                {seat.blockedReason || "Maintenance & repair in progress."}
              </p>
            </div>
            <p className="text-caption text-fg-2">
              Unblocking this desk will immediately restore it to <strong className="text-ok">Available</strong> status, making it open for new student enrollments and seat reassignments.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-3 rounded-control bg-warn-tint border border-line text-warn text-caption flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-warn mt-0.5" />
              <span>
                Blocking a desk prevents all new enrollments and locks the desk across all shifts until unblocked.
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
    </Drawer>
  );
}
