"use client";

import React from "react";
import { Lock } from "lucide-react";
import { Seat } from "@/types";

export interface SeatCardProps {
  seat: Seat;
  isSelected?: boolean;
  onClick: (seat: Seat) => void;
}

export function getSeatZoneAndAmenities(seatCode: string, floor: number) {
  const num = parseInt(seatCode.replace(/\D/g, ""), 10);
  if (floor === 1) {
    if (num >= 25 && num <= 36) {
      return {
        zoneName: "Premium Cubicle",
        zoneCode: "PREMIUM",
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
      zoneCode: "SILENT",
      hasPowerSocket: true,
      hasDeskLamp: true,
      hasErgonomicChair: true,
      hasLockerAttached: false,
    };
  } else {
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
      zoneCode: "READING",
      hasPowerSocket: true,
      hasDeskLamp: false,
      hasErgonomicChair: true,
      hasLockerAttached: false,
    };
  }
}

export function SeatCard({ seat, isSelected, onClick }: SeatCardProps) {
  const isOccupied = seat.status === "OCCUPIED";
  const isExpiring = seat.status === "EXPIRING";
  const isBlocked = seat.status === "BLOCKED";
  const isAvailable = seat.status === "AVAILABLE";

  const { zoneName } = getSeatZoneAndAmenities(
    seat.seatCode,
    seat.floor
  );

  let bgStyles = "bg-white border-[#E2E8F0] hover:border-[#00A896] hover:shadow-md";
  let dotColor = "bg-[#10B981]";
  let statusText = "VACANT";

  const firstName = seat.currentStudentName?.trim().split(/\s+/)[0];

  if (isOccupied) {
    bgStyles = "bg-[#E6F7F5] border-[#99E2D8] text-[#0D2137] hover:shadow-md";
    dotColor = "bg-[#3B82F6]";
    statusText = firstName ? firstName.toUpperCase() : "OCCUPIED";
  } else if (isExpiring) {
    bgStyles = "bg-[#FFFBEB] border-[#FDE68A] text-[#0D2137] hover:shadow-md";
    dotColor = "bg-[#F59E0B]";
    statusText = firstName ? firstName.toUpperCase() : "EXPIRING";
  } else if (isBlocked) {
    bgStyles = "bg-[#F1F5F9] border-[#CBD5E1] text-[#94A3B8] opacity-80";
    dotColor = "bg-[#94A3B8]";
    statusText = "HOLD";
  }

  if (isSelected) {
    bgStyles += " ring-2 ring-[#00A896] border-[#00A896]";
  }

  return (
    <button
      type="button"
      data-testid={`seat-card-${seat.seatCode}`}
      data-seat-id={seat.id}
      data-seat-status={seat.status}
      onClick={() => onClick(seat)}
      className={`group relative w-full h-[56px] flex flex-col justify-between p-2 rounded-xl border text-left transition-all cursor-pointer ${bgStyles}`}
      title={`Seat ${seat.seatCode} | ${zoneName} (${seat.status})`}
    >
      {/* Top Header: Seat Code and Status Icon */}
      <div className="w-full flex justify-between items-center">
        <span className="text-[11px] font-bold font-mono tracking-tight text-slate-800">
          {seat.seatCode.replace("S-", "")}
        </span>
        {isBlocked ? (
          <Lock className="w-3 h-3 text-[#94A3B8]" />
        ) : (
          <span className={`w-2 h-2 rounded-full ${dotColor}`} />
        )}
      </div>

      {/* Bottom: Occupant name or Status label */}
      <div className="w-full">
        <span
          className={`text-[10px] font-semibold block truncate max-w-full ${
            isAvailable
              ? "text-emerald-700"
              : isBlocked
              ? "text-slate-500"
              : "text-[#0D2137]"
          }`}
        >
          {statusText}
        </span>
      </div>
    </button>
  );
}
