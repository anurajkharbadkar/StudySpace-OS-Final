import type { Seat, SeatStatus, Shift, Student } from "@/types";
import { doesShiftOverlap } from "@/lib/domain/shift-collision";
import {
  diffCalendarDays,
  extractIsoDatePart,
  getTodayIstDateString,
} from "@/lib/domain/formatters";
import { rupeesToPaise } from "@/lib/money";

const OCCUPYING_STATUSES = new Set(["ACTIVE", "EXPIRING", "GRACE", "PENDING"]);
const NON_OCCUPYING_STUDENT_STATUSES = new Set(["INACTIVE", "EXITED"]);

export interface SeatOccupancyStudentInput {
  id: string;
  fullName: string;
  phone?: string;
  status?: Student["status"] | string;
  branchId?: string;
  activeMembership?: Student["activeMembership"];
}

export interface DeriveSeatStatusOptions {
  todayIso?: string;
  expiringWindowDays?: number;
}

export interface DerivedSeatInfo {
  status: SeatStatus;
  occupantStudentId?: string;
  occupantName?: string;
  occupantPhone?: string;
  occupantShiftId?: string;
  occupantEndDate?: string;
  occupantBalanceDue?: number;
  occupantBalanceDuePaise?: number;
}

/**
 * Derives seat occupancy and expiring state for a given shift from student memberships
 * rather than trusting a single static `seat.status` column.
 * Matches `/students` expiry rules (`endDate` within `expiringWindowDays` or unpaid dues).
 */
export function deriveSeatStatusForShift(
  seat: Pick<Seat, "id" | "status" | "type">,
  students: ReadonlyArray<SeatOccupancyStudentInput>,
  targetShiftId?: string,
  shifts?: ReadonlyArray<Pick<Shift, "id" | "code" | "name" | "startTime" | "endTime" | "crossesMidnight">>,
  options?: DeriveSeatStatusOptions
): DerivedSeatInfo {
  if (seat.status === "BLOCKED") {
    return { status: "BLOCKED" };
  }

  const todayIso = options?.todayIso || getTodayIstDateString();
  const expiringWindowDays = options?.expiringWindowDays ?? 7;

  for (const student of students) {
    if (
      student.status &&
      NON_OCCUPYING_STUDENT_STATUSES.has(String(student.status))
    ) {
      continue;
    }

    const m = student.activeMembership;
    if (!m || m.seatId !== seat.id) continue;
    const statusStr = String(m.status);
    if (!OCCUPYING_STATUSES.has(statusStr)) continue;

    if (targetShiftId && targetShiftId !== "ALL") {
      try {
        if (!doesShiftOverlap(m.shiftId, targetShiftId, shifts)) {
          continue;
        }
      } catch {
        continue;
      }
    }

    const balanceDuePaise =
      m.balanceDuePaise ?? rupeesToPaise(m.balanceDue || 0);
    const endIso = extractIsoDatePart(m.endDate);
    const daysRemaining = endIso ? diffCalendarDays(endIso, todayIso) : null;
    const isEndingSoon =
      daysRemaining !== null &&
      daysRemaining >= 0 &&
      daysRemaining <= expiringWindowDays;

    const isExpiring =
      balanceDuePaise > 0 ||
      student.status === "EXPIRING" ||
      statusStr === "EXPIRING" ||
      statusStr === "GRACE" ||
      isEndingSoon;

    return {
      status: isExpiring ? "EXPIRING" : "OCCUPIED",
      occupantStudentId: student.id,
      occupantName: student.fullName,
      occupantPhone: student.phone,
      occupantShiftId: m.shiftId,
      occupantEndDate: m.endDate,
      occupantBalanceDue: m.balanceDue ?? Math.round(balanceDuePaise / 100),
      occupantBalanceDuePaise: balanceDuePaise,
    };
  }

  return { status: "AVAILABLE" };
}

export interface ArchivedSeatAssignment {
  student: Student;
  archivedSeatCode: string;
}

/**
 * Finds occupying students whose `activeMembership.seatId` points to a missing
 * or archived (`isActive === false`) reserved seat so staff can reassign them
 * onto the current floor map.
 */
export function findStudentsOnArchivedSeats(
  students: ReadonlyArray<Student>,
  seats: ReadonlyArray<Seat>,
  defaultBranchId?: string,
  targetBranchId?: string
): ArchivedSeatAssignment[] {
  const activeSeatIds = new Set(
    seats.filter((s) => s.isActive !== false).map((s) => s.id)
  );
  const archivedById = new Map(
    seats.filter((s) => s.isActive === false).map((s) => [s.id, s])
  );

  const results: ArchivedSeatAssignment[] = [];
  for (const student of students) {
    if (NON_OCCUPYING_STUDENT_STATUSES.has(String(student.status))) continue;
    if (
      targetBranchId &&
      targetBranchId !== "ALL" &&
      (student.branchId || defaultBranchId) !== targetBranchId
    ) {
      continue;
    }
    const m = student.activeMembership;
    if (!m || !m.seatId || m.seatId === "ROTATIONAL") continue;
    if (!OCCUPYING_STATUSES.has(String(m.status))) continue;
    if (activeSeatIds.has(m.seatId)) continue;

    const archivedSeat = archivedById.get(m.seatId);
    const rawCode =
      archivedSeat?.seatCode || m.seatCode || m.seatId;
    const archivedSeatCode = rawCode.replace(/~A\d+$/, "");

    results.push({
      student,
      archivedSeatCode,
    });
  }

  return results;
}

export interface SeatShiftSlotAllocation {
  shiftId: string;
  shiftName: string;
  startTime: string;
  endTime: string;
  status: "AVAILABLE" | "OCCUPIED" | "EXPIRING" | "BLOCKED";
  occupantStudentId?: string;
  occupantName?: string;
  occupantEndDate?: string;
  sourceShiftId?: string;
  sourceShiftName?: string;
  isDirectMatch: boolean;
}

export interface SeatMultiShiftSummary {
  distinctStudentCount: number;
  occupants: Array<{
    studentId: string;
    studentName: string;
    shiftId: string;
    shiftName: string;
  }>;
  tooltipSummary: string;
  allocations: SeatShiftSlotAllocation[];
}

/**
 * Computes the complete per-shift schedule and distinct occupant summary for a
 * single reserved seat so operators immediately see multi-shift desk sharing.
 */
export function getSeatShiftAllocations(
  seat: Pick<Seat, "id" | "status" | "type">,
  students: ReadonlyArray<SeatOccupancyStudentInput>,
  shifts: ReadonlyArray<Pick<Shift, "id" | "code" | "name" | "startTime" | "endTime" | "crossesMidnight">>,
  options?: DeriveSeatStatusOptions
): SeatMultiShiftSummary {
  const seatStudents = students.filter((s) => {
    if (s.status && NON_OCCUPYING_STUDENT_STATUSES.has(String(s.status))) {
      return false;
    }
    const m = s.activeMembership;
    if (!m || m.seatId !== seat.id) return false;
    return OCCUPYING_STATUSES.has(String(m.status));
  });

  const shiftNameById = new Map(shifts.map((sh) => [sh.id, sh.name]));
  const distinctOccupantsMap = new Map<
    string,
    { studentId: string; studentName: string; shiftId: string; shiftName: string }
  >();
  for (const s of seatStudents) {
    const m = s.activeMembership!;
    if (!distinctOccupantsMap.has(s.id)) {
      distinctOccupantsMap.set(s.id, {
        studentId: s.id,
        studentName: s.fullName,
        shiftId: m.shiftId,
        shiftName: m.shiftName || shiftNameById.get(m.shiftId) || "Assigned shift",
      });
    }
  }

  const allocations: SeatShiftSlotAllocation[] = shifts.map((sh) => {
    if (seat.status === "BLOCKED") {
      return {
        shiftId: sh.id,
        shiftName: sh.name,
        startTime: sh.startTime,
        endTime: sh.endTime,
        status: "BLOCKED",
        isDirectMatch: false,
      };
    }

    // Prefer a direct assignment to `sh.id` before checking overlapping shifts
    const directStudent = seatStudents.find(
      (s) => s.activeMembership?.shiftId === sh.id
    );
    const derived = directStudent
      ? deriveSeatStatusForShift(seat, [directStudent], sh.id, shifts, options)
      : deriveSeatStatusForShift(seat, seatStudents, sh.id, shifts, options);

    if (derived.status === "AVAILABLE") {
      return {
        shiftId: sh.id,
        shiftName: sh.name,
        startTime: sh.startTime,
        endTime: sh.endTime,
        status: "AVAILABLE",
        isDirectMatch: false,
      };
    }

    const srcShiftId = derived.occupantShiftId;
    return {
      shiftId: sh.id,
      shiftName: sh.name,
      startTime: sh.startTime,
      endTime: sh.endTime,
      status: derived.status,
      occupantStudentId: derived.occupantStudentId,
      occupantName: derived.occupantName,
      occupantEndDate: derived.occupantEndDate,
      sourceShiftId: srcShiftId,
      sourceShiftName: srcShiftId ? shiftNameById.get(srcShiftId) : undefined,
      isDirectMatch: srcShiftId === sh.id,
    };
  });

  const occupants = Array.from(distinctOccupantsMap.values());
  const tooltipSummary = occupants
    .map((o) => `${o.shiftName}: ${o.studentName}`)
    .join(", ");

  return {
    distinctStudentCount: occupants.length,
    occupants,
    tooltipSummary,
    allocations,
  };
}

/**
 * Builds a lookup map of seats shared by 2+ distinct students across shifts.
 */
export function getSeatMultiShiftSummaryMap(
  seats: ReadonlyArray<Pick<Seat, "id" | "status" | "type">>,
  students: ReadonlyArray<SeatOccupancyStudentInput>,
  shifts: ReadonlyArray<Pick<Shift, "id" | "code" | "name" | "startTime" | "endTime" | "crossesMidnight">>,
  options?: DeriveSeatStatusOptions
): Map<string, SeatMultiShiftSummary> {
  const map = new Map<string, SeatMultiShiftSummary>();
  if (shifts.length <= 1) return map;

  for (const seat of seats) {
    if (seat.type === "ROTATIONAL") continue;
    const summary = getSeatShiftAllocations(seat, students, shifts, options);
    if (summary.distinctStudentCount >= 2) {
      map.set(seat.id, summary);
    }
  }
  return map;
}
