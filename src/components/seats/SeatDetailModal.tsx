"use client";

import React from "react";
import Link from "next/link";
import { Seat, Shift, Student } from "@/types";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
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
import {
  formatRelativeMembershipEnd,
  formatShortDate,
} from "@/lib/domain/formatters";

interface SeatDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  seat: Seat | null;
  shift: Shift;
  occupantStudent?: Student;
  onOpenReassign: () => void;
  onOpenMaintenance: () => void;
}

const STATUS_LABELS: Record<Seat["status"], string> = {
  AVAILABLE: "Vacant",
  OCCUPIED: "Occupied",
  EXPIRING: "Expiring soon",
  BLOCKED: "Maintenance",
};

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
  const activeSessions = studySpace?.activeSessions ?? [];
  const canAllocateSeat = studySpace
    ? studySpace.hasUserPermission("SEAT_ALLOCATE")
    : true;
  const canEditLayout = studySpace
    ? studySpace.hasUserPermission("SEAT_LAYOUT_EDIT")
    : true;
  const canAdmitStudent = studySpace
    ? studySpace.hasUserPermission("ADMISSION_CREATE")
    : true;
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
  } = getSeatZoneAndAmenities(seat.seatCode, seat.floor, seat.zone);

  const studentName = occupantStudent?.fullName || seat.currentStudentName;
  const studentPhone = occupantStudent?.phone || seat.currentStudentPhone;
  const planName =
    occupantStudent?.activeMembership?.planName || "Active Membership";
  const occupantId = occupantStudent?.id || seat.currentStudentId;
  const isLiveCheckedIn = Boolean(
    occupantId && activeSessions.some((sess) => sess.studentId === occupantId)
  );

  const last7Days = referenceNowMs
    ? Array.from({ length: 7 }, (_, idx) => {
        const offsetDays = idx - 6;
        const d = new Date(
          referenceNowMs +
            IST_OFFSET_MINUTES * 60_000 +
            offsetDays * 86_400_000
        );
        const iso = d.toISOString().slice(0, 10);
        const label = d.toLocaleDateString("en-US", {
          weekday: "short",
          timeZone: "UTC",
        });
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
      subtitle={`Floor ${seat.floor} | ${zoneName} | ${seat.type}`}
    >
      <div className="space-y-5">
        {/* Status Summary Header */}
        <div className="p-4 rounded-control bg-sunken border border-line flex items-center justify-between gap-3">
          <div>
            <span className="text-overline text-fg-3 uppercase font-semibold tracking-wider">
              Desk Status
            </span>
            <div className="flex items-center gap-2 mt-0.5">
              <p className="text-base font-semibold text-fg">
                {STATUS_LABELS[seat.status]}
              </p>
              {isLiveCheckedIn && (
                <Badge variant="active">In hall now</Badge>
              )}
            </div>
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
            {STATUS_LABELS[seat.status]}
          </Badge>
        </div>

        {/* Shift Details */}
        <div className="p-3.5 rounded-control border border-line bg-surface space-y-2 text-caption">
          <div className="flex items-center justify-between gap-2">
            <span className="text-fg-3 flex items-center gap-1.5 font-medium">
              <Clock className="w-3.5 h-3.5 text-accent" />
              Viewing Shift
            </span>
            <span className="font-semibold text-fg">
              {shift.name}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-fg-2">
            <span>Shift Hours</span>
            <span className="tabular-nums font-semibold text-fg">
              {shift.startTime} – {shift.endTime}
            </span>
          </div>
        </div>

        {/* Station Amenities */}
        <div className="space-y-2">
          <h4 className="text-overline font-semibold text-fg-3 uppercase tracking-wider">
            Desk Amenities
          </h4>
          <div className="grid grid-cols-2 gap-2 text-caption">
            <div
              className={`p-2.5 rounded-control border flex items-center gap-2 ${
                hasPowerSocket
                  ? "bg-sunken border-line text-fg"
                  : "bg-sunken/50 border-line text-fg-3 opacity-60"
              }`}
            >
              <Zap className={`w-4 h-4 shrink-0 ${hasPowerSocket ? "text-warn" : "text-fg-3"}`} />
              <span className="font-medium">Power Socket</span>
            </div>

            <div
              className={`p-2.5 rounded-control border flex items-center gap-2 ${
                hasDeskLamp
                  ? "bg-sunken border-line text-fg"
                  : "bg-sunken/50 border-line text-fg-3 opacity-60"
              }`}
            >
              <Lamp className={`w-4 h-4 shrink-0 ${hasDeskLamp ? "text-info" : "text-fg-3"}`} />
              <span className="font-medium">Desk Lamp</span>
            </div>

            <div
              className={`p-2.5 rounded-control border flex items-center gap-2 ${
                hasErgonomicChair
                  ? "bg-sunken border-line text-fg"
                  : "bg-sunken/50 border-line text-fg-3 opacity-60"
              }`}
            >
              <Armchair className={`w-4 h-4 shrink-0 ${hasErgonomicChair ? "text-ok" : "text-fg-3"}`} />
              <span className="font-medium">Ergonomic Chair</span>
            </div>

            <div
              className={`p-2.5 rounded-control border flex items-center gap-2 ${
                hasLockerAttached
                  ? "bg-sunken border-line text-fg"
                  : "bg-sunken/50 border-line text-fg-3 opacity-60"
              }`}
            >
              <Archive className={`w-4 h-4 shrink-0 ${hasLockerAttached ? "text-accent" : "text-fg-3"}`} />
              <span className="font-medium">Attached Locker</span>
            </div>
          </div>
        </div>

        {/* Occupant Information if Occupied or Expiring */}
        {(isOccupied || isExpiring) && studentName ? (
          <div className="space-y-4">
            <div className="p-4 rounded-container border border-line space-y-3 bg-surface">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-sunken text-fg-2 font-semibold text-sm flex items-center justify-center shrink-0">
                  {studentName.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h4 className="text-base font-semibold text-fg truncate">
                    {studentName}
                  </h4>
                  <p className="text-caption text-fg-3 flex items-center gap-1 tabular-nums">
                    <Phone className="w-3 h-3 shrink-0" />
                    {studentPhone || "Not provided"}
                  </p>
                </div>
              </div>

              <div className="pt-2.5 border-t border-line text-caption space-y-2">
                <div className="flex justify-between gap-2">
                  <span className="text-fg-3">
                    Membership Plan
                  </span>
                  <span className="font-semibold text-fg">
                    {planName}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-fg-3">
                    Valid Until
                  </span>
                  <span className="font-semibold text-fg tabular-nums">
                    {seat.expiryDate
                      ? `${formatShortDate(seat.expiryDate)} (${
                          formatRelativeMembershipEnd(seat.expiryDate).summaryText
                        })`
                      : "Active"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-fg-3">
                    Outstanding Balance
                  </span>
                  <span
                    className={`font-semibold tabular-nums ${
                      seat.balanceDue ? "text-bad" : "text-ok"
                    }`}
                  >
                    {seat.balanceDuePaise !== undefined
                      ? formatPaise(seat.balanceDuePaise)
                      : formatPaise(rupeesToPaise(seat.balanceDue || 0))}
                  </span>
                </div>
              </div>
              {seat.currentStudentId && (
                <Link
                  href={`/students/${encodeURIComponent(seat.currentStudentId)}`}
                  onClick={onClose}
                  className={buttonClasses({
                    variant: "secondary",
                    size: "md",
                    className: "mt-3 w-full",
                  })}
                >
                  Open Student Profile
                </Link>
              )}
            </div>

            {/* Attendance Snapshot */}
            <div>
              <h4 className="text-overline font-semibold text-fg-3 uppercase tracking-wider mb-2">
                Past 7 Days Presence
              </h4>
              <div className="p-3 rounded-control bg-sunken border border-line">
                <div className="grid grid-cols-7 gap-1.5 text-center text-overline text-fg-3 tabular-nums mb-1.5">
                  {last7Days.map((day) => (
                    <span key={day.iso}>{day.label}</span>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {last7Days.map((day) => (
                    <div
                      key={day.iso}
                      title={day.iso}
                      className={`h-7 rounded-tag flex items-center justify-center text-caption font-semibold ${
                        day.attended
                          ? "bg-ok-dot text-white"
                          : "bg-surface border border-line text-fg-3"
                      }`}
                    >
                      {day.attended ? (
                        <Check className="w-3.5 h-3.5 text-white" />
                      ) : (
                        <Minus className="w-3.5 h-3.5 text-fg-3" />
                      )}
                    </div>
                  ))}
                </div>
                <p className="text-caption text-fg-2 mt-2 font-medium tabular-nums">
                  {presentDaysCount} / 7 days present ({attendancePercent}% attendance)
                </p>
              </div>
            </div>

            {/* Occupied Actions */}
            {(canAllocateSeat || canEditLayout) && (
              <div className="space-y-2 pt-2 border-t border-line">
                {canAllocateSeat && (
                  <Button
                    data-testid="reassign-seat-action-btn"
                    onClick={onOpenReassign}
                    size="lg"
                    className="w-full"
                  >
                    <ArrowRightLeft className="w-4 h-4" />
                    Reassign Student to Another Seat
                  </Button>
                )}

                {canEditLayout && (
                  <Button
                    variant="secondary"
                    onClick={onOpenMaintenance}
                    size="lg"
                    className="w-full"
                  >
                    <Wrench className="w-4 h-4 text-fg-3" />
                    Hold / Block for Maintenance
                  </Button>
                )}
              </div>
            )}
          </div>
        ) : isBlocked ? (
          /* Maintenance Blocked View */
          <div className="p-4 rounded-container bg-sunken border border-line space-y-4">
            <div className="flex items-center gap-2 text-fg text-caption font-semibold">
              <Lock className="w-4 h-4 text-fg-3" />
              <span>Blocked from Student Admissions</span>
            </div>
            <div className="space-y-1">
              <span className="text-overline font-semibold text-fg-3 uppercase tracking-wider">
                Maintenance Reason
              </span>
              <p className="text-caption text-fg bg-surface p-3 rounded-control border border-line font-medium">
                {seat.blockedReason || "Maintenance & repair work in progress."}
              </p>
            </div>
            {canEditLayout && (
              <Button
                data-testid="unblock-seat-action-btn"
                onClick={onOpenMaintenance}
                size="lg"
                className="w-full"
              >
                <CheckCircle2 className="w-4 h-4" />
                Release / Unblock Seat for Assignment
              </Button>
            )}
          </div>
        ) : (
          /* Vacant / Available View */
          <div className="space-y-3">
            <div className="p-4 rounded-container bg-ok-tint border border-line text-caption text-ok space-y-1">
              <p className="font-semibold text-sm">Desk is Vacant</p>
              <p className="text-fg-2">
                Ready for assignment in {shift.name} ({shift.startTime} –{" "}
                {shift.endTime}).
              </p>
            </div>

            {canAdmitStudent && (
              <Link
                href={`/admissions/new?preselectSeat=${encodeURIComponent(
                  seat.id
                )}&preselectShift=${encodeURIComponent(shift.id)}`}
                className={buttonClasses({
                  variant: "primary",
                  size: "lg",
                  className: "w-full",
                })}
              >
                <CheckCircle2 className="w-4 h-4" />
                Admit Student to Seat <span className="font-mono">{seat.seatCode}</span>
              </Link>
            )}

            {canEditLayout && (
              <Button
                data-testid="block-seat-action-btn"
                variant="secondary"
                onClick={onOpenMaintenance}
                size="lg"
                className="w-full"
              >
                <Wrench className="w-4 h-4 text-fg-3" />
                Hold / Block for Maintenance
              </Button>
            )}
          </div>
        )}
      </div>
    </Drawer>
  );
}
