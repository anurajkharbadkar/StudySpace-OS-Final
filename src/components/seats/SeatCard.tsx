"use client";

import React from "react";
import type { Seat, SeatZone } from "@/types";
import { ZONE_LABELS } from "@/lib/domain/seat-layout";

export interface SeatCardProps {
  seat: Seat;
  isSelected?: boolean;
  onClick: (seat: Seat) => void;
}

export function getSeatZoneAndAmenities(
  seatCode: string,
  floor: number,
  explicitZone?: SeatZone
) {
  if (explicitZone && ZONE_LABELS[explicitZone]) {
    return {
      zoneName: ZONE_LABELS[explicitZone],
      zoneCode: explicitZone,
      hasPowerSocket: true,
      hasDeskLamp: explicitZone !== "NON_AC" && explicitZone !== "DISCUSSION",
      hasErgonomicChair: true,
      hasLockerAttached: explicitZone === "PREMIUM_CUBICLE",
    };
  }

  const num = parseInt(seatCode.replace(/\D/g, ""), 10);
  if (floor === 1) {
    if (num >= 25 && num <= 36) {
      return {
        zoneName: "Premium Cubicle",
        zoneCode: "PREMIUM_CUBICLE",
        hasPowerSocket: true,
        hasDeskLamp: true,
        hasErgonomicChair: true,
        hasLockerAttached: true,
      };
    }
    if (num >= 37) {
      return {
        zoneName: "Group Discussion",
        zoneCode: "DISCUSSION",
        hasPowerSocket: true,
        hasDeskLamp: false,
        hasErgonomicChair: true,
        hasLockerAttached: false,
      };
    }
    return {
      zoneName: "Silent Study Hall",
      zoneCode: "AC_SILENT",
      hasPowerSocket: true,
      hasDeskLamp: true,
      hasErgonomicChair: true,
      hasLockerAttached: false,
    };
  }

  if (num >= 65) {
    return {
      zoneName: "Dedicated Aspirant Pod",
      zoneCode: "POD",
      hasPowerSocket: true,
      hasDeskLamp: true,
      hasErgonomicChair: true,
      hasLockerAttached: true,
    };
  }

  return {
    zoneName: "Reading Room",
    zoneCode: "NON_AC",
    hasPowerSocket: true,
    hasDeskLamp: false,
    hasErgonomicChair: true,
    hasLockerAttached: false,
  };
}

/**
 * Pure BookMyShow-style heatmap seat tile: displays only the seat number
 * with color-coded status (and dashed border for FLEXIBLE seats).
 */
export function SeatCard({ seat, isSelected, onClick }: SeatCardProps) {
  const isOccupied = seat.status === "OCCUPIED";
  const isExpiring = seat.status === "EXPIRING";
  const isBlocked = seat.status === "BLOCKED";
  const isFlexible = seat.type === "FLEXIBLE";

  const { zoneName } = getSeatZoneAndAmenities(
    seat.seatCode,
    seat.floor,
    seat.zone
  );

  let heatStyles =
    "bg-white dark:bg-slate-900 border-[#10B981] text-[#065F46] dark:text-emerald-300 hover:bg-[#ECFDF5] dark:hover:bg-emerald-950/40";
  let statusText = "Vacant";

  if (isOccupied) {
    heatStyles =
      "bg-[#00A896] border-[#008F80] text-white hover:bg-[#008F80]";
    statusText = seat.currentStudentName
      ? `Occupied (${seat.currentStudentName})`
      : "Occupied";
  } else if (isExpiring) {
    heatStyles =
      "bg-[#FEF3C7] dark:bg-amber-950/60 border-[#F59E0B] text-[#92400E] dark:text-amber-300 hover:bg-[#FDE68A]";
    statusText = seat.currentStudentName
      ? `Expiring (${seat.currentStudentName})`
      : "Expiring";
  } else if (isBlocked) {
    heatStyles =
      "bg-[#E2E8F0] dark:bg-slate-800 border-[#CBD5E1] dark:border-slate-700 text-[#64748B] dark:text-slate-400";
    statusText = seat.blockedReason
      ? `Blocked (${seat.blockedReason})`
      : "Blocked";
  }

  const borderStyle = isFlexible ? "border-dashed" : "border-solid";
  const selectedRing = isSelected
    ? "ring-2 ring-offset-1 ring-[#0D2137] dark:ring-white"
    : "";

  return (
    <button
      type="button"
      data-testid={`seat-card-${seat.seatCode}`}
      data-seat-id={seat.id}
      data-seat-status={seat.status}
      data-seat-type={seat.type}
      aria-label={`Seat ${seat.seatCode}, ${seat.type}, ${statusText}`}
      title={`${seat.seatCode} • ${seat.type} • ${zoneName} • ${statusText}`}
      onClick={() => onClick(seat)}
      className={`w-full min-h-[46px] h-[46px] rounded-lg border ${borderStyle} flex items-center justify-center px-1.5 font-mono text-xs font-bold tabular-nums tracking-tight transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A896] ${heatStyles} ${selectedRing}`}
    >
      <span className="truncate">{seat.seatCode}</span>
    </button>
  );
}
