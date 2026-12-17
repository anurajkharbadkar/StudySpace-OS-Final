import type { Seat, SeatStatus, Shift, Student } from "@/types";
import { doesShiftOverlap } from "@/lib/domain/shift-collision";

const OCCUPYING_STATUSES = new Set(["ACTIVE", "EXPIRING", "GRACE", "PENDING"]);

export interface DerivedSeatInfo {
  status: SeatStatus;
  occupantStudentId?: string;
  occupantName?: string;
  occupantEndDate?: string;
}

/**
 * Derives seat occupancy for a given shift from student memberships rather than
 * trusting a single static `seat.status` column.
 * `BLOCKED` (maintenance) on the seat itself always takes precedence.
 */
export function deriveSeatStatusForShift(
  seat: Pick<Seat, "id" | "status" | "type">,
  students: ReadonlyArray<Pick<Student, "id" | "fullName" | "activeMembership">>,
  targetShiftId?: string,
  shifts?: ReadonlyArray<Pick<Shift, "id" | "code" | "name" | "startTime" | "endTime" | "crossesMidnight">>
): DerivedSeatInfo {
  if (seat.status === "BLOCKED") {
    return { status: "BLOCKED" };
  }

  for (const student of students) {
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

    const derivedStatus: SeatStatus =
      statusStr === "EXPIRING" || statusStr === "GRACE" ? "EXPIRING" : "OCCUPIED";

    return {
      status: derivedStatus,
      occupantStudentId: student.id,
      occupantName: student.fullName,
      occupantEndDate: m.endDate,
    };
  }

  return { status: "AVAILABLE" };
}
