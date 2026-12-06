"use client";

import React from "react";
import type { Seat, SeatZone } from "@/types";
import { formatZoneLabel } from "@/lib/domain/seat-layout";

export interface SeatCardProps {
  seat: Seat;
  isSelected?: boolean;
  onClick: (seat: Seat) => void;
}

export function formatCompactSeatNumber(seatCode: string): string {
  const match = seatCode.match(/^(?:[A-Z0-9]+-)*0*(\d+)$/i);
  if (match) return match[1];
  return seatCode;
}

export function getSeatZoneAndAmenities(
  seatCode: string,
  floor: number,
  explicitZone?: SeatZone
) {
  if (explicitZone && explicitZone.trim()) {
    return {
      zoneName: formatZoneLabel(explicitZone),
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
 * Compact square heatmap seat tile: displays only the seat number
 * with crisp green-outline vacant, solid-green selected, and muted-gray occupied styling.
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
    "bg-white border-[#22C55E] text-[#16A34A] hover:bg-[#F0FDF4]";
  let statusText = "Vacant";

  if (isSelected) {
    heatStyles = "bg-[#16A34A] border-[#16A34A] text-white";
    statusText = isOccupied
      ? `Occupied (${seat.currentStudentName || "Selected"})`
      : "Selected";
  } else if (isOccupied) {
    heatStyles =
      "bg-[#E2E8F0] border-[#CBD5E1] text-[#475569] hover:bg-[#CBD5E1] dark:bg-slate-700 dark:border-slate-600 dark:text-slate-200";
    statusText = seat.currentStudentName
      ? `Occupied (${seat.currentStudentName})`
      : "Occupied";
  } else if (isExpiring) {
    heatStyles =
      "bg-[#FEF3C7] border-[#F59E0B] text-[#B45309] hover:bg-[#FDE68A]";
    statusText = seat.currentStudentName
      ? `Expiring (${seat.currentStudentName})`
      : "Expiring";
  } else if (isBlocked) {
    heatStyles =
      "bg-[#F1F5F9] border-[#CBD5E1] text-[#64748B] dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400";
    statusText = seat.blockedReason
      ? `Blocked (${seat.blockedReason})`
      : "Blocked";
  }

  const borderStyle = isFlexible ? "border-dashed" : "border-solid";
  const displayNum = formatCompactSeatNumber(seat.seatCode);

  return (
    <button
      type="button"
      data-testid={`seat-card-${seat.seatCode}`}
      data-seat-id={seat.id}
      data-seat-status={seat.status}
      data-seat-type={seat.type}
      aria-label={`Seat ${seat.seatCode}, ${seat.type}, ${statusText}`}
      title={`${seat.seatCode} | ${seat.type} | ${zoneName} | ${statusText}`}
      onClick={() => onClick(seat)}
      className={`relative w-8 h-8 rounded-[4px] border ${borderStyle} flex items-center justify-center text-[11px] font-medium tabular-nums transition-colors cursor-pointer after:content-[''] after:absolute after:-inset-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A] ${heatStyles}`}
    >
      <span className="leading-none">{displayNum}</span>
    </button>
  );
}
