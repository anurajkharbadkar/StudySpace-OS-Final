"use client";

import React from "react";
import type { Seat, SeatZone } from "@/types";
import { Button } from "@/components/ui/Button";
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
    "!bg-accent-soft !border-accent/25 !text-accent hover:!border-accent hover:!bg-accent-soft/80";
  let statusText = "Vacant";

  if (isSelected) {
    heatStyles = "!bg-accent !border-accent !text-on-accent hover:!bg-accent ring-2 ring-accent ring-offset-1";
    statusText = isOccupied
      ? `Occupied (${seat.currentStudentName || "Selected"})`
      : "Selected";
  } else if (isOccupied) {
    heatStyles =
      "!bg-sunken !border-line !text-ink-3 hover:!border-line-strong hover:!bg-sunken";
    statusText = seat.currentStudentName
      ? `Occupied (${seat.currentStudentName})`
      : "Occupied";
  } else if (isExpiring) {
    heatStyles =
      "!bg-warn-bg !border-warn/30 !text-warn hover:!bg-warn-bg hover:brightness-95";
    statusText = seat.currentStudentName
      ? `Expiring (${seat.currentStudentName})`
      : "Expiring";
  } else if (isBlocked) {
    heatStyles =
      "!bg-sunken !border-line-strong !text-ink-3 hover:!bg-sunken seat-blocked-pattern";
    statusText = seat.blockedReason
      ? `Blocked (${seat.blockedReason})`
      : "Blocked";
  }

  const borderStyle = isFlexible ? "border-dashed" : "border-solid";
  const displayNum = formatCompactSeatNumber(seat.seatCode);

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      data-testid={`seat-card-${seat.seatCode}`}
      data-seat-id={seat.id}
      data-seat-status={seat.status}
      data-seat-type={seat.type}
      aria-label={`Seat ${seat.seatCode}, ${seat.type}, ${statusText}`}
      title={`${seat.seatCode} | ${seat.type} | ${zoneName} | ${statusText}`}
      onClick={() => onClick(seat)}
      className={`relative !min-w-[40px] !min-h-[40px] !w-11 !h-11 !p-0 !rounded-seat border ${borderStyle} !text-caption !font-semibold tabular-nums ${heatStyles}`}
    >
      {isExpiring && !isSelected && (
        <span
          aria-hidden="true"
          className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-lamp"
        />
      )}
      <span className="leading-none">{displayNum}</span>
    </Button>
  );
}
