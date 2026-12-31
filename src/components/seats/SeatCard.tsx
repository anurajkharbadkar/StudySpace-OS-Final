"use client";

import React from "react";
import type { Seat, SeatZone } from "@/types";
import { Button } from "@/components/ui/Button";
import { formatZoneLabel } from "@/lib/domain/seat-layout";
import type { SeatMultiShiftSummary } from "@/lib/domain/seat-occupancy";

export interface SeatCardProps {
  seat: Seat;
  isSelected?: boolean;
  multiShiftSummary?: Pick<SeatMultiShiftSummary, "distinctStudentCount" | "tooltipSummary">;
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
      zoneName: "Reserved Study Pod",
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
export function SeatCard({
  seat,
  isSelected,
  multiShiftSummary,
  onClick,
}: SeatCardProps) {
  const isOccupied = seat.status === "OCCUPIED";
  const isExpiring = seat.status === "EXPIRING";
  const isBlocked = seat.status === "BLOCKED";
  const isFlexible = seat.type === "ROTATIONAL";
  const isSharedAcrossShifts = (multiShiftSummary?.distinctStudentCount ?? 0) >= 2;

  const { zoneName } = getSeatZoneAndAmenities(
    seat.seatCode,
    seat.floor,
    seat.zone
  );

  let heatStyles =
    "!bg-surface !border-ok/70 !text-ok hover:!border-ok hover:!bg-ok-bg/40";
  let statusText = "Vacant";

  if (isSelected) {
    heatStyles =
      "!bg-accent !border-accent !text-on-accent hover:!bg-accent-hover ring-2 ring-accent/35 ring-offset-1";
    statusText = isOccupied
      ? `Occupied (${seat.currentStudentName || "Selected"})`
      : "Selected";
  } else if (isOccupied) {
    heatStyles =
      "!bg-line !border-line-strong !text-ink hover:!border-ink-3 hover:!bg-line";
    statusText = seat.currentStudentName
      ? `Occupied (${seat.currentStudentName})`
      : "Occupied";
  } else if (isExpiring) {
    heatStyles =
      "!bg-warn-bg !border-warn/70 !text-warn hover:!border-warn hover:brightness-95";
    statusText = seat.currentStudentName
      ? `Expiring (${seat.currentStudentName})`
      : "Expiring";
  } else if (isBlocked) {
    heatStyles =
      "!bg-surface !border-line-strong !text-ink-3 hover:!bg-sunken seat-blocked-pattern";
    statusText = seat.blockedReason
      ? `Blocked (${seat.blockedReason})`
      : "Blocked";
  }

  const borderStyle = isFlexible ? "border-dashed" : "border-solid";
  const displayNum = formatCompactSeatNumber(seat.seatCode);
  const sharedAriaText = isSharedAcrossShifts
    ? `, shared by ${multiShiftSummary!.distinctStudentCount} students (${multiShiftSummary!.tooltipSummary})`
    : "";
  const sharedTitleText = isSharedAcrossShifts
    ? ` | Shared (${multiShiftSummary!.distinctStudentCount}): ${multiShiftSummary!.tooltipSummary}`
    : "";

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      data-testid={`seat-card-${seat.seatCode}`}
      data-seat-id={seat.id}
      data-seat-status={seat.status}
      data-seat-type={seat.type}
      data-seat-shared={isSharedAcrossShifts ? "true" : undefined}
      aria-label={`Seat ${seat.seatCode}, ${seat.type}, ${statusText}${sharedAriaText}`}
      title={`${seat.seatCode} | ${seat.type} | ${zoneName} | ${statusText}${sharedTitleText}`}
      onClick={() => onClick(seat)}
      className={`relative !min-w-8 !min-h-8 !w-8 !h-8 !p-0 !rounded-seat border-[1.5px] ${borderStyle} !text-caption !font-semibold tabular-nums after:content-[""] after:absolute after:-inset-1 lg:after:hidden ${heatStyles}`}
    >
      {isExpiring && !isSelected && (
        <span
          aria-hidden="true"
          className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-warn"
        />
      )}
      {isSharedAcrossShifts && (
        <span
          aria-hidden="true"
          data-testid={`seat-shared-indicator-${seat.seatCode}`}
          className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 w-3 h-0.5 rounded-pill ${
            isSelected ? "bg-on-accent/90" : "bg-accent"
          }`}
        />
      )}
      <span className="leading-none">{displayNum}</span>
    </Button>
  );
}
