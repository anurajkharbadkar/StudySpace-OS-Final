"use client";

import React from "react";
import Link from "next/link";
import { Seat, Shift, Student } from "@/types";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { SearchBar } from "@/components/ui/SearchBar";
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
  ChevronDown,
  Minus,
  UserPlus,
  AlertCircle,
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
  shift?: Shift;
  occupantStudent?: Student;
  students?: Student[];
  getSeatForShift?: (seat: Seat, shiftId?: string) => Seat;
  onOpenReassign: () => void;
  onAssignExisting?: (
    studentId: string,
    seatId: string,
    options?: { reason?: string }
  ) =>
    | { success: boolean; message: string }
    | Promise<{ success: boolean; message: string }>;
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
  students: studentsProp,
  getSeatForShift: getSeatForShiftProp,
  onOpenReassign,
  onAssignExisting,
  onOpenMaintenance,
}: SeatDetailModalProps) {
  const studySpace = useOptionalStudySpace();
  const attendance = studySpace?.attendance ?? [];
  const activeSessions = studySpace?.activeSessions ?? [];
  const allStudents = studentsProp ?? studySpace?.students ?? [];
  const resolveSeatForShift = getSeatForShiftProp ?? studySpace?.getSeatForShift;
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
  const [memberSearch, setMemberSearch] = React.useState("");
  const [selectedAssignee, setSelectedAssignee] = React.useState<string>("");
  const [assignBusy, setAssignBusy] = React.useState(false);
  const [assignError, setAssignError] = React.useState<string | null>(null);
  const [amenitiesOpen, setAmenitiesOpen] = React.useState(false);

  React.useEffect(() => {
    setAmenitiesOpen(false);
  }, [isOpen, seat?.id]);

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

  const eligibleMembers = React.useMemo(() => {
    if (!seat || seat.status !== "AVAILABLE") return [];
    const q = memberSearch.trim().toLowerCase();
    return allStudents
      .filter((s) => {
        if (!s.activeMembership) return false;
        if (seat.branchId && s.branchId && s.branchId !== seat.branchId) return false;
        if (s.activeMembership.seatId === seat.id) return false;
        if (resolveSeatForShift) {
          const view = resolveSeatForShift(seat, s.activeMembership.shiftId);
          if (view.status !== "AVAILABLE") return false;
        }
        if (!q) return true;
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.studentCode.toLowerCase().includes(q) ||
          (s.activeMembership.seatCode || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aFloat =
          !a.activeMembership?.seatId ||
          a.activeMembership.seatId === "ROTATIONAL" ||
          a.activeMembership.seatCode === "ROTATIONAL"
            ? 0
            : 1;
        const bFloat =
          !b.activeMembership?.seatId ||
          b.activeMembership.seatId === "ROTATIONAL" ||
          b.activeMembership.seatCode === "ROTATIONAL"
            ? 0
            : 1;
        if (aFloat !== bFloat) return aFloat - bFloat;
        return a.fullName.localeCompare(b.fullName);
      });
  }, [seat, allStudents, memberSearch, resolveSeatForShift]);

  React.useEffect(() => {
    if (!isOpen || !seat || seat.status !== "AVAILABLE") return;
    setAssignError(null);
    if (eligibleMembers.length > 0 && canAllocateSeat && onAssignExisting) {
      setSelectedAssignee((prev) =>
        eligibleMembers.some((m) => m.id === prev) || (canAdmitStudent && prev === "__NEW__")
          ? prev
          : eligibleMembers[0].id
      );
    } else if (canAdmitStudent) {
      setSelectedAssignee("__NEW__");
    } else {
      setSelectedAssignee("");
    }
  }, [isOpen, seat, eligibleMembers, canAllocateSeat, canAdmitStudent, onAssignExisting]);

  if (!seat) return null;

  const handleAssignSubmit = async () => {
    if (!selectedAssignee || selectedAssignee === "__NEW__" || !onAssignExisting) {
      return;
    }
    setAssignError(null);
    setAssignBusy(true);
    try {
      const res = await onAssignExisting(selectedAssignee, seat.id, {
        reason: "Assigned from Seat Matrix",
      });
      if (!res.success) {
        setAssignError(res.message || "Could not assign seat.");
      }
    } finally {
      setAssignBusy(false);
    }
  };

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

  const amenityItems = [
    { key: "power", label: "Power Socket", enabled: hasPowerSocket, Icon: Zap, iconTone: "text-warn" },
    { key: "lamp", label: "Desk Lamp", enabled: hasDeskLamp, Icon: Lamp, iconTone: "text-info" },
    { key: "chair", label: "Ergonomic Chair", enabled: hasErgonomicChair, Icon: Armchair, iconTone: "text-ok" },
    { key: "locker", label: "Attached Locker", enabled: hasLockerAttached, Icon: Archive, iconTone: "text-accent" },
  ] as const;
  const availableAmenityCount = amenityItems.filter((item) => item.enabled).length;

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
              {shift ? "Viewing Shift" : "Seating Mode"}
            </span>
            <span className="font-semibold text-fg">
              {shift ? shift.name : "All-day seating"}
            </span>
          </div>
          {shift && (
            <div className="flex items-center justify-between gap-2 text-fg-2">
              <span>Shift Hours</span>
              <span className="tabular-nums font-semibold text-fg">
                {shift.startTime} – {shift.endTime}
              </span>
            </div>
          )}
        </div>

        {/* Station Amenities (collapsed by default) */}
        <div className="space-y-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-testid="toggle-desk-amenities"
            aria-expanded={amenitiesOpen}
            aria-controls="seat-desk-amenities"
            onClick={() => setAmenitiesOpen((prev) => !prev)}
            className="!w-full !justify-between !px-2 !-mx-2 !py-1.5 !border-0 !rounded-tag !text-fg-3 hover:!bg-sunken/70"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <span className="text-overline font-semibold text-fg-3 uppercase tracking-wider">
                Desk Amenities
              </span>
              <span className="text-caption font-medium text-fg-3 tabular-nums">
                {availableAmenityCount}/{amenityItems.length}
              </span>
            </span>
            <ChevronDown
              strokeWidth={1.75}
              className={`w-4 h-4 shrink-0 text-fg-3 transition-transform duration-[120ms] ${
                amenitiesOpen ? "rotate-180" : ""
              }`}
            />
          </Button>
          {amenitiesOpen && (
            <div id="seat-desk-amenities" className="grid grid-cols-2 gap-2 text-caption">
              {amenityItems.map(({ key, label, enabled, Icon, iconTone }) => (
                <div
                  key={key}
                  className={`p-2.5 rounded-control border flex items-center gap-2 ${
                    enabled
                      ? "bg-sunken border-line text-fg"
                      : "bg-sunken/50 border-line text-fg-3 opacity-60"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${enabled ? iconTone : "text-fg-3"}`}
                  />
                  <span className="font-medium">{label}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Occupant Information if Occupied or Expiring */}
        {(isOccupied || isExpiring) && studentName ? (
          <div className="space-y-4">
            <div className="p-4 rounded-card border border-line space-y-3 bg-surface">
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
          <div className="p-4 rounded-card bg-sunken border border-line space-y-4">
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
            <div className="p-4 rounded-card bg-ok-bg border border-line text-caption text-ok space-y-1">
              <p className="font-semibold text-sm">Desk is Vacant</p>
              <p className="text-fg-2">
                {shift
                  ? `Ready for assignment in ${shift.name} (${shift.startTime} – ${shift.endTime}).`
                  : "Ready for all-day seat assignment."}
              </p>
            </div>

            {((canAllocateSeat && onAssignExisting) || canAdmitStudent) && (
              <div className="space-y-2.5">
                <p className="text-overline uppercase font-semibold text-fg-3">
                  Assign to Member
                </p>
                {canAllocateSeat && onAssignExisting && (
                  <SearchBar
                    variant="default"
                    size="sm"
                    surface="outline"
                    value={memberSearch}
                    onChange={setMemberSearch}
                    placeholder="Filter active members..."
                    ariaLabel="Filter active members"
                  />
                )}
                <SelectDropdown
                  fullWidth
                  data-testid="assign-seat-member-select"
                  aria-label="Select member or add new student"
                  value={selectedAssignee}
                  onChange={(e) => {
                    setSelectedAssignee(e.target.value);
                    setAssignError(null);
                  }}
                >
                  {eligibleMembers.map((st) => {
                    const seatHint =
                      !st.activeMembership?.seatId ||
                      st.activeMembership.seatId === "ROTATIONAL" ||
                      st.activeMembership.seatCode === "ROTATIONAL"
                        ? "Rotational"
                        : st.activeMembership.seatCode;
                    return (
                      <option key={st.id} value={st.id}>
                        {st.fullName} ({st.studentCode}) | {seatHint}
                      </option>
                    );
                  })}
                  {canAdmitStudent && (
                    <option value="__NEW__">+ Add new student (New admission)</option>
                  )}
                  {eligibleMembers.length === 0 && !canAdmitStudent && (
                    <option value="">No eligible members available</option>
                  )}
                </SelectDropdown>

                {assignError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-control bg-bad-tint border border-line text-bad text-caption font-medium flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 text-bad" />
                    <span>{assignError}</span>
                  </div>
                )}

                {selectedAssignee === "__NEW__" ? (
                  <Link
                    href={`/admissions/new?preselectSeat=${encodeURIComponent(
                      seat.id
                    )}&preselectShift=${encodeURIComponent(shift?.id || "")}`}
                    onClick={onClose}
                    data-testid="assign-seat-confirm-btn"
                    className={buttonClasses({
                      variant: "primary",
                      size: "lg",
                      className: "w-full",
                    })}
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>
                      Admit New Student to Seat <span className="font-mono">{seat.seatCode}</span>
                    </span>
                  </Link>
                ) : (
                  <Button
                    size="lg"
                    loading={assignBusy}
                    disabled={!selectedAssignee}
                    data-testid="assign-seat-confirm-btn"
                    onClick={() => void handleAssignSubmit()}
                    className="w-full"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>
                      Assign Seat <span className="font-mono">{seat.seatCode}</span>
                    </span>
                  </Button>
                )}
              </div>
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
