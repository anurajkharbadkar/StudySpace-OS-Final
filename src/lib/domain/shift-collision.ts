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

export interface ShiftIntervalLike {
  id: string;
  code: string;
  name?: string;
  startTime: string;
  endTime: string;
  crossesMidnight?: boolean;
  isActive?: boolean;
}

export interface SeatShiftValidationOptions {
  excludeMembershipId?: string;
  excludeStudentId?: string;
  seats?: { id: string; seatCode: string; status: string; type?: string; blockedReason?: string }[];
  shifts?: ReadonlyArray<ShiftIntervalLike>;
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

export function tryNormalizeShiftCode(input: string): ShiftCode | null {
  try {
    return normalizeShiftCode(input);
  } catch {
    return null;
  }
}

/**
 * Parses 12-hour ("06:00 AM") or 24-hour ("14:00") clock strings to minutes since midnight (0..1439).
 */
export function parseWallClockToMinutes(timeStr: string): number {
  const trimmed = typeof timeStr === "string" ? timeStr.trim() : "";
  if (!trimmed) {
    throw new Error("Time string is required");
  }

  const twelve = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (twelve) {
    const rawHours = Number(twelve[1]);
    const mins = Number(twelve[2]);
    const meridiem = twelve[4].toUpperCase();
    if (
      !Number.isInteger(rawHours) ||
      rawHours < 1 ||
      rawHours > 12 ||
      !Number.isInteger(mins) ||
      mins < 0 ||
      mins > 59
    ) {
      throw new Error(`Invalid 12-hour time string: "${timeStr}"`);
    }
    let hours24 = rawHours % 12;
    if (meridiem === "PM") hours24 += 12;
    return hours24 * 60 + mins;
  }

  const twentyFour = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (twentyFour) {
    const hours = Number(twentyFour[1]);
    const mins = Number(twentyFour[2]);
    if (
      !Number.isInteger(hours) ||
      hours < 0 ||
      hours > 23 ||
      !Number.isInteger(mins) ||
      mins < 0 ||
      mins > 59
    ) {
      throw new Error(`Invalid 24-hour time string: "${timeStr}"`);
    }
    return hours * 60 + mins;
  }

  throw new Error(`Unrecognized time format: "${timeStr}"`);
}

function buildMinuteSegments(
  startMin: number,
  endMin: number,
  crossesMidnight?: boolean
): Array<[number, number]> {
  const isOvernight = Boolean(crossesMidnight) || endMin <= startMin;
  if (!isOvernight) {
    return [[startMin, endMin]];
  }
  if (endMin === startMin) {
    return [[0, 1440]];
  }
  const segs: Array<[number, number]> = [[startMin, 1440]];
  if (endMin > 0) segs.push([0, endMin]);
  return segs;
}

function resolveShiftSegments(
  shiftRef: string,
  shifts?: ReadonlyArray<ShiftIntervalLike>
): Array<[number, number]> | null {
  const refTrimmed = typeof shiftRef === "string" ? shiftRef.trim() : "";
  if (!refTrimmed) return null;

  const refLower = refTrimmed.toLowerCase();
  const matched = shifts?.find(
    (s) =>
      s.id === refTrimmed ||
      s.code.toLowerCase() === refLower ||
      (s.name ? s.name.toLowerCase() === refLower : false)
  );

  if (matched) {
    const normCode = tryNormalizeShiftCode(matched.code);
    if (normCode === "FULL") {
      return [[0, 1440]];
    }
    try {
      const startMin = parseWallClockToMinutes(matched.startTime);
      const endMin = parseWallClockToMinutes(matched.endTime);
      return buildMinuteSegments(startMin, endMin, matched.crossesMidnight);
    } catch {
      // Fall back to canonical definition if available
    }
  }

  const canonicalCode = tryNormalizeShiftCode(refTrimmed);
  if (!canonicalCode) return null;
  if (canonicalCode === "FULL") return [[0, 1440]];
  const canonical = CANONICAL_SHIFTS[canonicalCode];
  return buildMinuteSegments(
    parseWallClockToMinutes(canonical.startTime),
    parseWallClockToMinutes(canonical.endTime),
    canonical.crossesMidnight
  );
}

/**
 * Chronologically sorts shift schedules by start time (00:00..23:59), placing
 * Full Day passes at the end for intuitive reading-room presentation.
 */
export function sortShiftsChronologically<
  T extends Pick<ShiftIntervalLike, "id" | "code" | "startTime" | "endTime">,
>(shifts: ReadonlyArray<T>): T[] {
  return [...shifts].sort((a, b) => {
    const aFull = tryNormalizeShiftCode(a.code) === "FULL" ? 1 : 0;
    const bFull = tryNormalizeShiftCode(b.code) === "FULL" ? 1 : 0;
    if (aFull !== bFull) return aFull - bFull;
    let aMin = 1440;
    let bMin = 1440;
    try {
      aMin = parseWallClockToMinutes(a.startTime);
    } catch {
      // leave fallback at end
    }
    try {
      bMin = parseWallClockToMinutes(b.startTime);
    } catch {
      // leave fallback at end
    }
    if (aMin !== bMin) return aMin - bMin;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Determines whether two shifts overlap daily. Supports both the canonical 5-shift
 * truth matrix and dynamic custom shifts via minute-interval overlap evaluation.
 */
export function doesShiftOverlap(
  shiftA: ShiftCode | string,
  shiftB: ShiftCode | string,
  shifts?: ReadonlyArray<ShiftIntervalLike>
): boolean {
  if (!shiftA || !shiftB) {
    throw new Error("Shift identifier is required");
  }
  if (shiftA.trim().toLowerCase() === shiftB.trim().toLowerCase()) {
    return true;
  }

  // If custom shifts are supplied, evaluate real configured intervals (supporting arbitrary shift codes)
  const segsA = resolveShiftSegments(shiftA, shifts);
  const segsB = resolveShiftSegments(shiftB, shifts);

  if (segsA && segsB) {
    for (const [s1, e1] of segsA) {
      for (const [s2, e2] of segsB) {
        if (Math.max(s1, s2) < Math.min(e1, e2)) {
          return true;
        }
      }
    }
    return false;
  }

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
  // 1. Validate shift identifier (canonical or defined in options.shifts)
  const hasCanonical = Boolean(tryNormalizeShiftCode(shift));
  const hasDefinedShift = Boolean(
    options?.shifts?.some(
      (s) =>
        s.id === shift ||
        s.code.trim().toLowerCase() === shift.trim().toLowerCase()
    )
  );
  if (!shift || (!hasCanonical && !hasDefinedShift)) {
    return {
      available: false,
      conflictReason: shift ? `Unrecognized shift identifier: "${shift}"` : "Shift identifier is required",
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
    if (seatObj && seatObj.type === "ROTATIONAL") {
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

    let shiftsCollide = true;
    try {
      shiftsCollide = doesShiftOverlap(shift, mem.shiftId, options?.shifts);
    } catch {
      shiftsCollide = true;
    }
    if (shiftsCollide) {
      const occupantLabel = mem.studentName || mem.studentId || "an active student";
      const shiftLabel = mem.shiftName || mem.shiftId;
      const seatLabel = mem.seatCode || seatId;
      const targetCode = tryNormalizeShiftCode(shift);
      const memShiftCode = tryNormalizeShiftCode(mem.shiftId);

      let conflictDetail = `Seat ${seatLabel} is already reserved by ${occupantLabel} for shift ${shiftLabel} between ${mem.startDate} and ${mem.endDate}.`;
      if (targetCode === "FULL") {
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
