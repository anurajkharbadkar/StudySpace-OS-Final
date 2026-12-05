"use client";

import React from "react";
import { Lock } from "lucide-react";
import type { Seat, SeatZone } from "@/types";
import { ZONE_LABELS } from "@/lib/domain/seat-layout";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { formatRelativeMembershipEnd } from "@/lib/domain/formatters";

export interface SeatCardProps {
  seat: Seat;
  isSelected?: boolean;
  isLiveCheckedIn?: boolean;
  isDimmed?: boolean;
  onClick: (seat: Seat) => void;
}

const SHORT_ZONE_LABELS: Record<SeatZone, string> = {
  AC_SILENT: "AC Silent",
  NON_AC: "Non-AC",
  PREMIUM_CUBICLE: "Cabin",
  DISCUSSION: "Discussion",
  WOMEN_ONLY: "Women-Only",
};

export function getSeatZoneAndAmenities(
  seatCode: string,
  floor: number,
  explicitZone?: SeatZone
) {
  if (explicitZone && ZONE_LABELS[explicitZone]) {
    return {
      zoneName: ZONE_LABELS[explicitZone],
      shortZoneName: SHORT_ZONE_LABELS[explicitZone],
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
        shortZoneName: "Cabin",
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
        shortZoneName: "Discussion",
        zoneCode: "DISCUSSION",
        hasPowerSocket: true,
        hasDeskLamp: false,
        hasErgonomicChair: true,
        hasLockerAttached: false,
      };
    }
    return {
      zoneName: "Silent Study Hall",
      shortZoneName: "AC Silent",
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
      shortZoneName: "Pod",
      zoneCode: "POD",
      hasPowerSocket: true,
      hasDeskLamp: true,
      hasErgonomicChair: true,
      hasLockerAttached: true,
    };
  }

  return {
    zoneName: "Reading Room",
    shortZoneName: "Non-AC",
    zoneCode: "NON_AC",
    hasPowerSocket: true,
    hasDeskLamp: false,
    hasErgonomicChair: true,
    hasLockerAttached: false,
  };
}

function formatShortOccupantName(fullName?: string): string {
  const trimmed = fullName?.trim();
  if (!trimmed) return "Occupied";
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1][0]}.`;
}

export function SeatCard({
  seat,
  isSelected,
  isLiveCheckedIn = false,
  isDimmed = false,
  onClick,
}: SeatCardProps) {
  const isOccupied = seat.status === "OCCUPIED";
  const isExpiring = seat.status === "EXPIRING";
  const isBlocked = seat.status === "BLOCKED";
  const isAvailable = seat.status === "AVAILABLE";

  const { zoneName, shortZoneName } = getSeatZoneAndAmenities(
    seat.seatCode,
    seat.floor,
    seat.zone
  );

  const duePaise =
    seat.balanceDuePaise ?? (seat.balanceDue ? rupeesToPaise(seat.balanceDue) : 0);

  let containerStyles =
    "bg-white dark:bg-slate-900 border-[#CBD5E1] dark:border-slate-700 hover:border-[#00A896] hover:bg-[#F0FDFA]/60 dark:hover:bg-teal-950/30";
  let dotColor = "bg-[#10B981]";
  let primaryLine = "Vacant";
  let primaryClass = "text-[#13633F] dark:text-emerald-300";
  let secondaryLine =
    seat.type === "FLEXIBLE" ? "Flexible" : shortZoneName;
  let secondaryClass = "text-[#64748B] dark:text-slate-400";

  if (isOccupied) {
    containerStyles =
      "bg-[#E6F7F5] dark:bg-teal-950/50 border-[#5EEAD4] dark:border-teal-700 text-[#0D2137] dark:text-slate-100 hover:border-[#00A896]";
    dotColor = "bg-[#00A896]";
    primaryLine = formatShortOccupantName(seat.currentStudentName);
    primaryClass = "text-[#0D2137] dark:text-slate-100";
    if (isLiveCheckedIn) {
      secondaryLine = "In hall now";
      secondaryClass = "text-[#006B60] dark:text-teal-300 font-semibold";
    } else if (seat.expiryDate) {
      secondaryLine = formatRelativeMembershipEnd(seat.expiryDate).summaryText;
      secondaryClass = "text-[#006B60]/85 dark:text-teal-300/85";
    } else {
      secondaryLine = shortZoneName;
    }
  } else if (isExpiring) {
    containerStyles =
      "bg-[#FFFBEB] dark:bg-amber-950/40 border-[#FCD34D] dark:border-amber-700 text-[#0D2137] dark:text-slate-100 hover:border-[#F59E0B]";
    dotColor = "bg-[#F59E0B]";
    primaryLine = seat.currentStudentName
      ? formatShortOccupantName(seat.currentStudentName)
      : "Expiring";
    primaryClass = "text-[#0D2137] dark:text-slate-100";
    if (duePaise > 0) {
      secondaryLine = `${formatPaise(duePaise)} due`;
      secondaryClass = "text-[#92400E] dark:text-amber-300 font-mono tabular-nums font-semibold";
    } else if (seat.expiryDate) {
      secondaryLine = formatRelativeMembershipEnd(seat.expiryDate).summaryText;
      secondaryClass = "text-[#92400E] dark:text-amber-300";
    } else {
      secondaryLine = "Action needed";
      secondaryClass = "text-[#92400E] dark:text-amber-300";
    }
  } else if (isBlocked) {
    containerStyles =
      "bg-[#F1F5F9] dark:bg-slate-800/70 border-[#CBD5E1] dark:border-slate-700 text-[#475569] dark:text-slate-400";
    dotColor = "bg-[#94A3B8]";
    primaryLine = "Blocked";
    primaryClass = "text-[#475569] dark:text-slate-300";
    secondaryLine = seat.blockedReason?.trim() || "Maintenance";
    secondaryClass = "text-[#64748B] dark:text-slate-400";
  }

  if (isSelected) {
    containerStyles += " ring-2 ring-[#00A896] border-[#00A896]";
  }

  return (
    <button
      type="button"
      data-testid={`seat-card-${seat.seatCode}`}
      data-seat-id={seat.id}
      data-seat-status={seat.status}
      onClick={() => onClick(seat)}
      className={`group relative w-full min-h-[68px] flex flex-col justify-between px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A896] ${containerStyles} ${
        isDimmed ? "opacity-30" : ""
      }`}
      title={`Seat ${seat.seatCode} (${zoneName}) — ${primaryLine}`}
    >
      {/* 1. Desk Code + Status/Presence Dot */}
      <div className="w-full flex items-center justify-between gap-1">
        <span className="text-xs font-bold font-mono tabular-nums tracking-tight text-[#0D2137] dark:text-slate-100 truncate">
          {seat.seatCode}
        </span>
        <span className="inline-flex items-center gap-1 shrink-0">
          {isLiveCheckedIn && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-emerald-500 ring-2 ring-emerald-500/25"
              title="Student currently checked in"
            />
          )}
          {isBlocked ? (
            <Lock className="w-3 h-3 text-[#64748B] dark:text-slate-400" />
          ) : (
            <span className={`w-2 h-2 rounded-full ${dotColor}`} />
          )}
        </span>
      </div>

      {/* 2. Occupant Name or Calm Status + 3. Micro Metadata */}
      <div className="w-full min-w-0 space-y-0.5 mt-1">
        <span
          className={`text-[11px] font-semibold block truncate leading-tight ${primaryClass}`}
        >
          {primaryLine}
        </span>
        <span
          className={`text-[11px] block truncate leading-tight ${secondaryClass}`}
        >
          {secondaryLine}
        </span>
      </div>
    </button>
  );
}
