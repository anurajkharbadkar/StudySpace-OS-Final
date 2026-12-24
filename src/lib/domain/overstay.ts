import type { ActiveSession, OverstayStatus, Shift, Student } from "@/types";
import { STARTER_SHIFTS } from "./starter-catalog";
import { CANONICAL_SHIFTS, normalizeShiftCode } from "./shift-collision";

export type { OverstayStatus };

export const IST_OFFSET_MINUTES = 330;

export interface OverstayShiftInput {
  startTime: string;
  endTime: string;
  crossesMidnight?: boolean;
}

export interface CalculateSessionOverstayParams {
  checkInDate: string;
  checkInTime: string;
  shift: OverstayShiftInput;
  now?: Date;
  timezoneOffsetMinutes?: number;
}

export interface OverstayCalculationResult {
  status: OverstayStatus;
  overstayMinutes: number;
  scheduledEndIso: string;
  elapsedMinutes: number;
  isOverstaying: boolean;
}

export interface OverstaySummary {
  totalActive: number;
  graceCount: number;
  overstayCount: number;
  criticalCount: number;
}

/**
 * Parses 12-hour ("06:00 AM", "02:00 PM") or 24-hour ("06:00", "22:00", "23:59:00")
 * wall-clock time strings into integer minutes since 00:00 (0..1439).
 */
export function parseTimeToMinutes(timeStr: string): number {
  if (typeof timeStr !== "string" || timeStr.trim().length === 0) {
    throw new Error("Time string is required.");
  }

  const trimmed = timeStr.trim();

  // 12-hour format: hh:mm AM/PM (optional :ss)
  const twelveHourMatch = trimmed.match(
    /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i
  );
  if (twelveHourMatch) {
    const rawHours = Number(twelveHourMatch[1]);
    const minutes = Number(twelveHourMatch[2]);
    const seconds = twelveHourMatch[3] ? Number(twelveHourMatch[3]) : 0;
    const meridiem = twelveHourMatch[4].toUpperCase();

    if (
      !Number.isInteger(rawHours) ||
      rawHours < 1 ||
      rawHours > 12 ||
      !Number.isInteger(minutes) ||
      minutes < 0 ||
      minutes > 59 ||
      !Number.isInteger(seconds) ||
      seconds < 0 ||
      seconds > 59
    ) {
      throw new Error(`Invalid 12-hour time string: "${timeStr}"`);
    }

    let hours24 = rawHours % 12;
    if (meridiem === "PM") {
      hours24 += 12;
    }
    return hours24 * 60 + minutes;
  }

  // 24-hour format: HH:MM (optional :SS)
  const twentyFourHourMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (twentyFourHourMatch) {
    const hours = Number(twentyFourHourMatch[1]);
    const minutes = Number(twentyFourHourMatch[2]);
    const seconds = twentyFourHourMatch[3] ? Number(twentyFourHourMatch[3]) : 0;

    if (
      !Number.isInteger(hours) ||
      hours < 0 ||
      hours > 23 ||
      !Number.isInteger(minutes) ||
      minutes < 0 ||
      minutes > 59 ||
      !Number.isInteger(seconds) ||
      seconds < 0 ||
      seconds > 59
    ) {
      throw new Error(`Invalid 24-hour time string: "${timeStr}"`);
    }

    return hours * 60 + minutes;
  }

  throw new Error(`Unrecognized time format: "${timeStr}"`);
}

function parseIsoDateParts(dateStr: string): { year: number; month: number; day: number } {
  if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error(`Invalid checkInDate "${dateStr}": expected YYYY-MM-DD.`);
  }

  const [yearStr, monthStr, dayStr] = dateStr.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date "${dateStr}".`);
  }

  return { year, month, day };
}

function parseCheckInMinutes(checkInTime: string, offsetMinutes: number): number {
  if (typeof checkInTime !== "string" || checkInTime.trim().length === 0) {
    throw new Error("checkInTime is required.");
  }

  const trimmed = checkInTime.trim();
  if (trimmed.includes("T")) {
    const parsedMs = Date.parse(trimmed);
    if (Number.isNaN(parsedMs)) {
      throw new Error(`Invalid ISO checkInTime "${checkInTime}".`);
    }
    const shifted = new Date(parsedMs + offsetMinutes * 60_000);
    return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
  }

  return parseTimeToMinutes(trimmed);
}

/**
 * Resolves a shift ID, code, or name into a shift time window.
 * Checks provided shifts (or STARTER_SHIFTS) first, then falls back to CANONICAL_SHIFTS.
 */
export function resolveShiftWindow(
  shiftIdOrName?: string,
  shifts: Shift[] = STARTER_SHIFTS
): OverstayShiftInput {
  if (!shiftIdOrName || typeof shiftIdOrName !== "string" || !shiftIdOrName.trim()) {
    throw new Error("Shift identifier or name is required.");
  }

  const clean = shiftIdOrName.trim();
  const cleanLower = clean.toLowerCase();

  const matched = shifts.find(
    (s) =>
      s.id === clean ||
      s.code.toLowerCase() === cleanLower ||
      s.name.toLowerCase() === cleanLower
  );

  if (matched) {
    return {
      startTime: matched.startTime,
      endTime: matched.endTime,
      crossesMidnight: matched.crossesMidnight,
    };
  }

  const canonicalCode = normalizeShiftCode(clean);
  const canonical = CANONICAL_SHIFTS[canonicalCode];
  return {
    startTime: canonical.startTime,
    endTime: canonical.endTime,
    crossesMidnight: canonical.crossesMidnight,
  };
}

/**
 * Calculates shift overstay status and exact elapsed/overstay minutes using
 * deterministic timezone-offset epoch arithmetic (defaulting to IST +05:30).
 */
export function calculateSessionOverstay(
  params: CalculateSessionOverstayParams
): OverstayCalculationResult {
  const { year, month, day } = parseIsoDateParts(params.checkInDate);
  const offsetMinutes = params.timezoneOffsetMinutes ?? IST_OFFSET_MINUTES;
  if (!Number.isFinite(offsetMinutes)) {
    throw new Error("timezoneOffsetMinutes must be a finite number.");
  }

  const startMinutes = parseTimeToMinutes(params.shift.startTime);
  const endMinutes = parseTimeToMinutes(params.shift.endTime);
  const checkInMinutes = parseCheckInMinutes(params.checkInTime, offsetMinutes);

  const checkInMs =
    Date.UTC(
      year,
      month - 1,
      day,
      Math.floor(checkInMinutes / 60),
      checkInMinutes % 60
    ) -
    offsetMinutes * 60_000;

  const isMidnightCrossing =
    params.shift.crossesMidnight === true || endMinutes <= startMinutes;

  const endDateOffsetDays = !isMidnightCrossing
    ? 0
    : checkInMinutes < endMinutes
      ? 0
      : 1;

  const scheduledEndMs =
    Date.UTC(
      year,
      month - 1,
      day + endDateOffsetDays,
      Math.floor(endMinutes / 60),
      endMinutes % 60
    ) -
    offsetMinutes * 60_000;

  const scheduledEndIso = new Date(scheduledEndMs).toISOString();

  const nowDate = params.now ?? new Date();
  const nowMs = nowDate.getTime();
  if (Number.isNaN(nowMs)) {
    throw new Error("Invalid `now` Date provided.");
  }

  const elapsedMinutes = Math.max(0, Math.floor((nowMs - checkInMs) / 60_000));

  if (nowMs <= scheduledEndMs) {
    return {
      status: "ON_TIME",
      overstayMinutes: 0,
      scheduledEndIso,
      elapsedMinutes,
      isOverstaying: false,
    };
  }

  const overstayMinutes = Math.ceil((nowMs - scheduledEndMs) / 60_000);

  if (overstayMinutes <= 15) {
    return {
      status: "GRACE_PERIOD",
      overstayMinutes,
      scheduledEndIso,
      elapsedMinutes,
      isOverstaying: false,
    };
  }

  if (overstayMinutes <= 45) {
    return {
      status: "OVERSTAY",
      overstayMinutes,
      scheduledEndIso,
      elapsedMinutes,
      isOverstaying: true,
    };
  }

  return {
    status: "CRITICAL_OVERSTAY",
    overstayMinutes,
    scheduledEndIso,
    elapsedMinutes,
    isOverstaying: true,
  };
}

/**
 * Aggregates overstay counts across active sessions.
 * `overstayCount` includes both `OVERSTAY` and `CRITICAL_OVERSTAY` (all sessions where `isOverstaying === true`).
 */
export function summarizeOverstayStatuses(
  results: readonly Pick<OverstayCalculationResult, "status">[]
): OverstaySummary {
  let graceCount = 0;
  let overstayCount = 0;
  let criticalCount = 0;

  for (const item of results) {
    if (item.status === "GRACE_PERIOD") {
      graceCount += 1;
    } else if (item.status === "OVERSTAY") {
      overstayCount += 1;
    } else if (item.status === "CRITICAL_OVERSTAY") {
      overstayCount += 1;
      criticalCount += 1;
    }
  }

  return {
    totalActive: results.length,
    graceCount,
    overstayCount,
    criticalCount,
  };
}

function isFullDayShift(shift: Shift): boolean {
  const code = (shift.code || "").trim().toUpperCase();
  const id = (shift.id || "").trim().toLowerCase();
  const name = (shift.name || "").trim().toLowerCase();
  return (
    code === "FULL" ||
    code === "FULL_DAY" ||
    code === "FULLDAY" ||
    id === "shift-fullday" ||
    id.startsWith("shift-fullday-") ||
    name.includes("full day")
  );
}

function getSafeStartMinutes(shift: Shift): number {
  try {
    return parseTimeToMinutes(shift.startTime);
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
}

/**
 * Sorts shifts chronologically by start time, keeping Full-Day shifts after
 * time-bounded shifts so dropdown selectors read naturally morning-to-night.
 */
export function sortShiftsChronologically(shifts: readonly Shift[]): Shift[] {
  return [...shifts].sort((a, b) => {
    const aFull = isFullDayShift(a);
    const bFull = isFullDayShift(b);
    if (aFull !== bFull) return aFull ? 1 : -1;
    const diff = getSafeStartMinutes(a) - getSafeStartMinutes(b);
    return diff !== 0 ? diff : a.name.localeCompare(b.name);
  });
}

/**
 * Selects the shift active at `nowMinutes` (defaults to current IST wall-clock minutes).
 * Falls back to the next upcoming shift, a FULL-day shift, or the first configured shift.
 */
export function pickActiveShiftForClock(
  shifts: readonly Shift[],
  nowMinutes?: number
): Shift | undefined {
  if (shifts.length === 0) return undefined;
  const sorted = sortShiftsChronologically(shifts);
  const clockMinutes =
    typeof nowMinutes === "number" && Number.isFinite(nowMinutes)
      ? ((Math.floor(nowMinutes) % 1440) + 1440) % 1440
      : (() => {
          const ist = new Date(Date.now() + IST_OFFSET_MINUTES * 60_000);
          return ist.getUTCHours() * 60 + ist.getUTCMinutes();
        })();

  const activeTimedMatches: Array<{ shift: Shift; duration: number }> = [];
  let nextUpcoming: { shift: Shift; waitMinutes: number } | null = null;

  for (const shift of sorted) {
    if (isFullDayShift(shift)) continue;
    try {
      const start = parseTimeToMinutes(shift.startTime);
      const end = parseTimeToMinutes(shift.endTime);
      const spansMidnight = Boolean(shift.crossesMidnight) || end <= start;
      const duration = spansMidnight ? 1440 - start + end : end - start;
      const isActive = spansMidnight
        ? clockMinutes >= start || clockMinutes < end
        : clockMinutes >= start && clockMinutes < end;
      if (isActive) {
        activeTimedMatches.push({ shift, duration });
      }
      const waitMinutes = (start - clockMinutes + 1440) % 1440;
      if (!nextUpcoming || waitMinutes < nextUpcoming.waitMinutes) {
        nextUpcoming = { shift, waitMinutes };
      }
    } catch {
      // Skip malformed time entries gracefully
    }
  }

  if (activeTimedMatches.length > 0) {
    activeTimedMatches.sort((a, b) => a.duration - b.duration);
    return activeTimedMatches[0].shift;
  }

  return (
    nextUpcoming?.shift ||
    sorted.find((s) => isFullDayShift(s)) ||
    sorted[0]
  );
}

/**
 * Enriches active attendance sessions with shift end times, elapsed duration,
 * and overstay summary counters using shared server clock evaluation.
 */
export function computeEnrichedAttendanceState(params: {
  tenantId: string;
  rawSessions: ActiveSession[];
  students: Student[];
  shifts: Shift[];
  now?: Date;
}): {
  activeSessions: ActiveSession[];
  overstaySummary: OverstaySummary;
} {
  const now = params.now ?? new Date();
  const activeSessions: ActiveSession[] = params.rawSessions.map((session) => {
    const student = params.students.find((s) => s.id === session.studentId);
    const shiftLookupKey =
      session.shiftId || student?.activeMembership?.shiftId || session.shiftName;
    const matchedShift = params.shifts.find(
      (sh) =>
        sh.id === shiftLookupKey ||
        sh.code.toLowerCase() === shiftLookupKey.toLowerCase() ||
        sh.name.toLowerCase() === shiftLookupKey.toLowerCase()
    );

    try {
      const shiftWindow = resolveShiftWindow(shiftLookupKey, params.shifts);
      const calc = calculateSessionOverstay({
        checkInDate: session.date,
        checkInTime: session.checkInTime,
        shift: shiftWindow,
        now,
      });

      return {
        ...session,
        tenantId: session.tenantId || params.tenantId,
        shiftId: matchedShift?.id || session.shiftId || student?.activeMembership?.shiftId,
        shiftEndTime: matchedShift?.endTime || shiftWindow.endTime,
        scheduledEndIso: calc.scheduledEndIso,
        elapsedMinutes: calc.elapsedMinutes,
        isOverstaying: calc.isOverstaying,
        overstayStatus: calc.status,
        overstayMinutes: calc.overstayMinutes,
      };
    } catch {
      return {
        ...session,
        tenantId: session.tenantId || params.tenantId,
        shiftId: matchedShift?.id || session.shiftId,
        shiftEndTime: matchedShift?.endTime || session.shiftEndTime,
        elapsedMinutes: session.elapsedMinutes ?? 0,
        isOverstaying: session.isOverstaying ?? false,
        overstayStatus: session.overstayStatus ?? "ON_TIME",
        overstayMinutes: session.overstayMinutes ?? 0,
      };
    }
  });

  const overstaySummary = summarizeOverstayStatuses(
    activeSessions.map((s) => ({ status: s.overstayStatus ?? "ON_TIME" }))
  );

  return { activeSessions, overstaySummary };
}
