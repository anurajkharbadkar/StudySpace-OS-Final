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
    "bg-surface border-line-strong text-fg hover:border-accent hover:bg-accent-soft";
  let statusText = "Vacant";

  if (isSelected) {
    heatStyles = "bg-accent border-accent text-on-accent ring-2 ring-accent ring-offset-1";
    statusText = isOccupied
      ? `Occupied (${seat.currentStudentName || "Selected"})`
      : "Selected";
  } else if (isOccupied) {
    heatStyles =
      "bg-info-tint border-info/30 text-info hover:brightness-95";
    statusText = seat.currentStudentName
      ? `Occupied (${seat.currentStudentName})`
      : "Occupied";
  } else if (isExpiring) {
    heatStyles =
      "bg-warn-tint border-warn/30 text-warn hover:brightness-95";
    statusText = seat.currentStudentName
      ? `Expiring (${seat.currentStudentName})`
      : "Expiring";
  } else if (isBlocked) {
    heatStyles =
      "bg-neutral-tint border-line-strong text-fg-3";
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
      style={
        isBlocked && !isSelected
          ? {
              backgroundImage:
                "repeating-linear-gradient(-45deg, transparent, transparent 4px, var(--border) 4px, var(--border) 5px)",
            }
          : undefined
      }
      className={`relative w-11 h-11 rounded-control border ${borderStyle} flex items-center justify-center text-caption font-semibold tabular-nums transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 ${heatStyles}`}
    >
      <span className="leading-none">{displayNum}</span>
    </button>
  );
}
