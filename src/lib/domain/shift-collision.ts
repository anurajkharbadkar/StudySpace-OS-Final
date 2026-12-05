/**
 * src/lib/domain/shift-collision.ts
 * 
 * StudySpace OS - Pure Domain Shift Collision & Seat Availability Engine
 * Enforces server-side multi-shift conflict prevention, date-range overlap math,
 * and canonical 5-shift truth table matrix.
 */

import type { ShiftCode } from "@/types";
export type { ShiftCode };

export interface ShiftTimeWindow {
  code: ShiftCode;
  startTime: string; // 24-hour "HH:MM" format
  endTime: string;   // 24-hour "HH:MM" format
  crossesMidnight?: boolean;
}

export interface SeatShiftValidationResult {
  available: boolean;
  conflictReason?: string;
  conflictingMembershipId?: string;
  conflictingStudentName?: string;
}

export interface SeatShiftValidationOptions {
  excludeMembershipId?: string;
  excludeStudentId?: string;
  seats?: { id: string; seatCode: string; status: string; type?: string; blockedReason?: string }[];
}

export const CANONICAL_SHIFTS: Record<ShiftCode, ShiftTimeWindow> = {
  MORN: { code: "MORN", startTime: "06:00", endTime: "14:00", crossesMidnight: false },
  AFTN: { code: "AFTN", startTime: "14:00", endTime: "18:00", crossesMidnight: false },
  EVEN: { code: "EVEN", startTime: "16:00", endTime: "22:00", crossesMidnight: false },
  NIGHT: { code: "NIGHT", startTime: "22:00", endTime: "06:00", crossesMidnight: true },
  FULL: { code: "FULL", startTime: "06:00", endTime: "23:59", crossesMidnight: false },
};

/**
 * Complete 25-cell collision truth table.
 * 
 * Symmetry: doesShiftOverlap(A, B) === doesShiftOverlap(B, A)
 * Reflexivity: doesShiftOverlap(X, X) === true
 * Disjointness: Adjacent half-open shifts [s1, e1) and [e1, e2) do NOT collide.
 */
export const SHIFT_COLLISION_MATRIX: Record<ShiftCode, Record<ShiftCode, boolean>> = {
  MORN: { MORN: true,  AFTN: false, EVEN: false, NIGHT: false, FULL: true  },
  AFTN: { MORN: false, AFTN: true,  EVEN: true,  NIGHT: false, FULL: true  },
  EVEN: { MORN: false, AFTN: true,  EVEN: true,  NIGHT: false, FULL: true  },
  NIGHT: { MORN: false, AFTN: false, EVEN: false, NIGHT: true,  FULL: true  },
  FULL: { MORN: true,  AFTN: true,  EVEN: true,  NIGHT: true,  FULL: true  },
};

/**
 * Normalizes any legacy string shift identifier or modern code into canonical ShiftCode.
 * 
 * Examples:
 * 'shift-morning' -> 'MORN'
 * 'morning' -> 'MORN'
 * 'MORN' -> 'MORN'
 * 'shift-fullday' -> 'FULL'
 */
export function normalizeShiftCode(input: ShiftCode | string): ShiftCode {
  if (!input || typeof input !== "string") {
    throw new Error("Shift identifier is required");
  }
  const clean = input.trim().toUpperCase().replace(/[\s_-]+/g, "");
  if (clean === "MORN" || clean.startsWith("SHIFTMORNING") || clean === "MORNING") return "MORN";
  if (clean === "AFTN" || clean.startsWith("SHIFTAFTERNOON") || clean === "AFTERNOON") return "AFTN";
  if (clean === "EVEN" || clean.startsWith("SHIFTEVENING") || clean === "EVENING") return "EVEN";
  if (clean === "NIGHT" || clean.startsWith("SHIFTNIGHT") || clean === "NIGHTOWL") return "NIGHT";
  if (clean === "FULL" || clean.startsWith("SHIFTFULLDAY") || clean === "FULLDAY" || clean === "FULLDAYPASS") return "FULL";

  throw new Error(`Unrecognized shift identifier: "${input}"`);
}

/**
 * Determines whether two shifts overlap daily.
 */
export function doesShiftOverlap(shiftA: ShiftCode | string, shiftB: ShiftCode | string): boolean {
  const codeA = normalizeShiftCode(shiftA);
  const codeB = normalizeShiftCode(shiftB);
  return SHIFT_COLLISION_MATRIX[codeA][codeB];
}

/**
 * Evaluates whether two closed calendar intervals [startA, endA] and [startB, endB] intersect.
 * Dates must be valid ISO YYYY-MM-DD strings.
 */
export function doesDateRangeOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!isoDateRegex.test(startA) || !isoDateRegex.test(endA) || !isoDateRegex.test(startB) || !isoDateRegex.test(endB)) {
    throw new Error("Dates must be in valid ISO YYYY-MM-DD format");
  }
  if (startA > endA || startB > endB) {
    throw new Error("Invalid date range: start date cannot be after end date");
  }

  // Two closed intervals [sA, eA] and [sB, eB] intersect iff sA <= eB and sB <= eA
  return startA <= endB && startB <= endA;
}

/**
 * Atomically validates whether a seat can be allocated for a target shift and subscription period.
 */
export function validateSeatShiftAvailability(
  seatId: string,
  shift: ShiftCode | string,
  startDate: string,
  endDate: string,
  existingMemberships: {
    id: string;
    seatId: string;
    seatCode?: string;
    shiftId: string;
    shiftName?: string;
    startDate: string;
    endDate: string;
    status: string;
    studentId?: string;
    studentName?: string;
  }[],
  options?: SeatShiftValidationOptions
): SeatShiftValidationResult {
  // 1. Normalize shift code
  let targetShiftCode: ShiftCode;
  try {
    targetShiftCode = normalizeShiftCode(shift);
  } catch (err) {
    return {
      available: false,
      conflictReason: err instanceof Error ? err.message : "Invalid shift code provided",
    };
  }

  // 2. Validate date range
  try {
    doesDateRangeOverlap(startDate, endDate, startDate, endDate);
  } catch (err) {
    return {
      available: false,
      conflictReason: err instanceof Error ? err.message : "Invalid subscription dates",
    };
  }

  // 3. Maintenance & floating-pool check if seats array supplied
  if (options?.seats) {
    const seatObj = options.seats.find((s) => s.id === seatId);
    if (seatObj && seatObj.status === "BLOCKED") {
      return {
        available: false,
        conflictReason: `Seat ${seatObj.seatCode || seatId} is blocked for maintenance: ${seatObj.blockedReason || "Scheduled maintenance"}`,
      };
    }
    if (seatObj && seatObj.type === "FLEXIBLE") {
      return { available: true };
    }
  }

  // 4. Filter active memberships on target seat
  // Only ACTIVE, EXPIRING, and OVERDUE are occupying seats. PAUSED, COMPLETED, CANCELLED do not block.
  const activeStatuses = ["ACTIVE", "EXPIRING", "OVERDUE"];
  const relevantMemberships = existingMemberships.filter((mem) => {
    if (mem.seatId !== seatId) return false;
    if (options?.excludeMembershipId && mem.id === options.excludeMembershipId) return false;
    if (options?.excludeStudentId && mem.studentId === options.excludeStudentId) return false;
    return activeStatuses.includes(mem.status);
  });

  // 5. Evaluate collisions
  for (const mem of relevantMemberships) {
    const datesOverlap = doesDateRangeOverlap(startDate, endDate, mem.startDate, mem.endDate);
    if (!datesOverlap) continue;

    const shiftsCollide = doesShiftOverlap(targetShiftCode, mem.shiftId);
    if (shiftsCollide) {
      const occupantLabel = mem.studentName || mem.studentId || "an active student";
      const shiftLabel = mem.shiftName || mem.shiftId;
      const seatLabel = mem.seatCode || seatId;
      const memShiftCode = normalizeShiftCode(mem.shiftId);

      let conflictDetail = `Seat ${seatLabel} is already reserved by ${occupantLabel} for shift ${shiftLabel} between ${mem.startDate} and ${mem.endDate}.`;
      if (targetShiftCode === "FULL") {
        conflictDetail = `Seat ${seatLabel} is already reserved: cannot assign Full Day pass because occupant ${occupantLabel} has an active membership for ${shiftLabel} between ${mem.startDate} and ${mem.endDate}.`;
      } else if (memShiftCode === "FULL") {
        conflictDetail = `Seat ${seatLabel} is already reserved for Full Day pass by ${occupantLabel} between ${mem.startDate} and ${mem.endDate}.`;
      }

      return {
        available: false,
        conflictReason: conflictDetail,
        conflictingMembershipId: mem.id,
        conflictingStudentName: mem.studentName,
      };
    }
  }

  return { available: true };
}
