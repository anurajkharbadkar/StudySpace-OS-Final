"use client";

import React from "react";
import Link from "next/link";
import { Seat, Shift, Student } from "@/types";
import { Badge } from "@/components/ui/Badge";
import { Drawer } from "@/components/ui/Drawer";
import { getSeatZoneAndAmenities } from "./SeatCard";
import {
  Phone,
  CheckCircle2,
  Lock,
  Wrench,
  ArrowRightLeft,
  Zap,
  Lamp,
  Archive,
  Armchair,
  Clock,
  Check,
  Minus,
} from "lucide-react";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { useOptionalStudySpace } from "@/context/StudySpaceContext";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";

interface SeatDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  seat: Seat | null;
  shift: Shift;
  occupantStudent?: Student;
  onOpenReassign: () => void;
  onOpenMaintenance: () => void;
}

export function SeatDetailModal({
  isOpen,
  onClose,
  seat,
  shift,
  occupantStudent,
  onOpenReassign,
  onOpenMaintenance,
}: SeatDetailModalProps) {
  const studySpace = useOptionalStudySpace();
  const attendance = studySpace?.attendance ?? [];
  const canAllocateSeat = studySpace ? studySpace.hasUserPermission("SEAT_ALLOCATE") : true;
  const canEditLayout = studySpace ? studySpace.hasUserPermission("SEAT_LAYOUT_EDIT") : true;
  const canAdmitStudent = studySpace ? studySpace.hasUserPermission("ADMISSION_CREATE") : true;
  const [referenceNowMs, setReferenceNowMs] = React.useState<number>(0);

  React.useEffect(() => {
    if (!isOpen) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        setReferenceNowMs(Date.now());
      }
    });
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!seat) return null;

  const isOccupied = seat.status === "OCCUPIED";
  const isExpiring = seat.status === "EXPIRING";
  const isBlocked = seat.status === "BLOCKED";
  const isAvailable = seat.status === "AVAILABLE";

  const {
    zoneName,
    hasPowerSocket,
    hasDeskLamp,
    hasErgonomicChair,
    hasLockerAttached,
  } = getSeatZoneAndAmenities(seat.seatCode, seat.floor);

  const studentName = occupantStudent?.fullName || seat.currentStudentName;
  const studentPhone = occupantStudent?.phone || seat.currentStudentPhone;
  const planName = occupantStudent?.activeMembership?.planName || "Active Membership";
  const occupantId = occupantStudent?.id || seat.currentStudentId;

  const last7Days = referenceNowMs
    ? Array.from({ length: 7 }, (_, idx) => {
        const offsetDays = idx - 6;
        const d = new Date(referenceNowMs + IST_OFFSET_MINUTES * 60_000 + offsetDays * 86_400_000);
        const iso = d.toISOString().slice(0, 10);
        const label = d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
        const attended = occupantId
          ? attendance.some((a) => a.studentId === occupantId && a.date === iso)
          : false;
        return { iso, label, attended };
      })
    : [];
  const presentDaysCount = last7Days.filter((d) => d.attended).length;
  const attendancePercent = Math.round((presentDaysCount / 7) * 100);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={`Seat ${seat.seatCode}`}
      subtitle={`Floor ${seat.floor} | ${zoneName}`}
    >
      <div className="space-y-6">
        {/* Status Badge & Zone Overview */}
        <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between">
          <div>
            <span className="text-xs text-[#64748B] uppercase font-bold tracking-wider">
              Desk Status
            </span>
            <p className="text-base font-bold text-[#0D2137] mt-0.5">{seat.status}</p>
          </div>
          <Badge
            variant={
              isAvailable
                ? "available"
                : isOccupied
                ? "occupied"
                : isExpiring
                ? "expiring"
                : "blocked"
            }
            size="md"
          >
            {seat.status}
          </Badge>
        </div>

        {/* Shift Details */}
        <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[#64748B] flex items-center gap-1.5 font-medium">
              <Clock className="w-3.5 h-3.5 text-[#00A896]" />
              Operating Shift:
            </span>
            <span className="font-bold text-[#0D2137]">{shift.name}</span>
          </div>
          <div className="flex items-center justify-between text-slate-600">
            <span>Shift Hours:</span>
            <span className="font-mono font-semibold">
              {shift.startTime} – {shift.endTime}
            </span>
          </div>
        </div>

        {/* Amenities Checklist */}
        <div className="space-y-2.5">
          <h4 className="text-xs font-bold text-[#0D2137] uppercase tracking-wider">
            Station Amenities & Specifications
          </h4>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div
              className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                hasPowerSocket
                  ? "bg-amber-50/60 border-amber-200 text-amber-900"
                  : "bg-slate-50 border-slate-200 text-slate-400"
              }`}
            >
              <Zap className="w-4 h-4 text-amber-600" />
              <span className="font-medium">Power Socket</span>
            </div>

            <div
              className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                hasDeskLamp
                  ? "bg-blue-50/60 border-blue-200 text-blue-900"
                  : "bg-slate-50 border-slate-200 text-slate-400"
              }`}
            >
              <Lamp className="w-4 h-4 text-blue-600" />
              <span className="font-medium">Desk Lamp</span>
            </div>

            <div
              className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                hasErgonomicChair
                  ? "bg-emerald-50/60 border-emerald-200 text-emerald-900"
                  : "bg-slate-50 border-slate-200 text-slate-400"
              }`}
            >
              <Armchair className="w-4 h-4 text-emerald-600" />
              <span className="font-medium">Ergonomic Chair</span>
            </div>

            <div
              className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                hasLockerAttached
                  ? "bg-purple-50/60 border-purple-200 text-purple-900"
                  : "bg-slate-50 border-slate-200 text-slate-400"
              }`}
            >
              <Archive className="w-4 h-4 text-purple-600" />
              <span className="font-medium">Attached Locker</span>
            </div>
          </div>
        </div>

        {/* Occupant Information if Occupied or Expiring */}
        {(isOccupied || isExpiring) && studentName ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl border border-[#E2E8F0] space-y-3 bg-white">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#E6F7F5] text-[#00A896] font-bold text-sm flex items-center justify-center shrink-0 border border-[#99E2D8]">
                  {studentName.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h4 className="text-base font-bold text-[#0D2137]">{studentName}</h4>
                  <p className="text-xs text-[#64748B] flex items-center gap-1 font-mono">
                    <Phone className="w-3 h-3" />
                    {studentPhone || "+91 98765 43210"}
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-[#F1F5F9] text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Membership Plan:</span>
                  <span className="font-semibold text-[#0D2137]">{planName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Expiration Date:</span>
                  <span className="font-bold text-amber-700 font-mono">
                    {seat.expiryDate || "Active"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Outstanding Balance:</span>
                  <span
                    className={`font-bold font-mono ${
                      seat.balanceDue ? "text-red-600" : "text-emerald-600"
                    }`}
                  >
                    {seat.balanceDuePaise !== undefined
                      ? formatPaise(seat.balanceDuePaise)
                      : formatPaise(rupeesToPaise(seat.balanceDue || 0))}
                  </span>
                </div>
              </div>
            </div>

            {/* Attendance Snapshot */}
            <div>
              <h4 className="text-xs font-bold text-[#0D2137] uppercase tracking-wider mb-2">
                Past 7 Days Presence
              </h4>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] text-slate-500 font-mono tabular-nums mb-1.5">
                  {last7Days.map((day) => (
                    <span key={day.iso}>{day.label}</span>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {last7Days.map((day) => (
                    <div
                      key={day.iso}
                      title={day.iso}
                      className={`h-7 rounded flex items-center justify-center text-xs font-bold ${
                        day.attended ? "bg-[#10B981] text-white" : "bg-slate-200 text-slate-400"
                      }`}
                    >
                      {day.attended ? (
                        <Check className="w-3.5 h-3.5 text-white" />
                      ) : (
                        <Minus className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-600 mt-2 font-medium font-mono tabular-nums">
                  {presentDaysCount} / 7 days present ({attendancePercent}% attendance)
                </p>
              </div>
            </div>

            {/* Occupied Actions */}
            {(canAllocateSeat || canEditLayout) && (
              <div className="space-y-2 pt-2 border-t border-slate-200">
                {canAllocateSeat && (
                  <button
                    type="button"
                    data-testid="reassign-seat-action-btn"
                    onClick={onOpenReassign}
                    className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                  >
                    <ArrowRightLeft className="w-4 h-4 text-white" />
                    Reassign Student to Another Seat
                  </button>
                )}

                {canEditLayout && (
                  <button
                    type="button"
                    onClick={onOpenMaintenance}
                    className="w-full min-h-[44px] py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Wrench className="w-4 h-4 text-slate-500" />
                    Hold / Block for Maintenance
                  </button>
                )}
              </div>
            )}
          </div>
        ) : isBlocked ? (
          /* Maintenance Blocked View */
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
            <div className="flex items-center gap-2 text-slate-700 text-xs font-bold">
              <Lock className="w-4 h-4 text-slate-500" />
              <span>Blocked from Student Admissions</span>
            </div>
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-slate-500 uppercase">
                Maintenance Reason:
              </span>
              <p className="text-xs text-slate-700 bg-white p-3 rounded-lg border border-slate-200 font-medium">
                {seat.blockedReason || "Maintenance & repair work in progress."}
              </p>
            </div>
            {canEditLayout && (
              <button
                type="button"
                data-testid="unblock-seat-action-btn"
                onClick={onOpenMaintenance}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4" />
                Release / Unblock Seat for Assignment
              </button>
            )}
          </div>
        ) : (
          /* Vacant / Available View */
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 space-y-1">
              <p className="font-bold text-sm">Desk is Vacant</p>
              <p>Ready for dedicated assignment in {shift.name}.</p>
            </div>

            {canAdmitStudent && (
              <Link
                href={`/admissions/new?preselectSeat=${seat.id}`}
                className="w-full min-h-[44px] py-3 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                Admit Student to Seat {seat.seatCode}
              </Link>
            )}

            {canEditLayout && (
              <button
                type="button"
                data-testid="block-seat-action-btn"
                onClick={onOpenMaintenance}
                className="w-full min-h-[44px] py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Wrench className="w-4 h-4 text-slate-500" />
                Hold / Block for Maintenance
              </button>
            )}
          </div>
        )}
      </div>
    </Drawer>
  );
}
