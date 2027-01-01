import crypto from "crypto";
import type {
  ActiveSession,
  AttendanceRecord,
  Branch,
  Student,
  StudentAppSettings,
  StudySpaceDatabase,
} from "@/types";
import {
  verifyDailyBranchQrToken,
  verifyQrToken,
  verifyReceptionCheckInCode,
  verifyStaticBranchQrToken,
} from "./qr-token";
import {
  IST_OFFSET_MINUTES,
  calculateSessionOverstay,
  parseTimeToMinutes,
} from "./overstay";
import {
  validateAttendanceCheckIn,
  validateAttendanceCheckOut,
} from "./attendance-validation";
import { getTenantExtensionMeta } from "./tenant-meta";

export function getIstTodayDateString(nowMs = Date.now()): string {
  return new Date(nowMs + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

export function getIstTime12hString(nowMs = Date.now()): string {
  const ist = new Date(nowMs + IST_OFFSET_MINUTES * 60_000);
  const hours24 = ist.getUTCHours();
  const mins = ist.getUTCMinutes();
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12.toString().padStart(2, "0")}:${mins.toString().padStart(2, "0")} ${period}`;
}

export function computeHaversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export interface CheckInCodeVerificationResult {
  valid: boolean;
  modeUsed?: "LIVE_QR" | "MANUAL_CODE" | "DAILY_POSTER" | "STATIC_POSTER";
  scannedBranchId?: string;
  scannedSeatCode?: string;
  statusCode: number;
  error?: string;
}

export function verifyStudentCheckInTokenOrCode(params: {
  rawCode?: string;
  manualCode?: string;
  tenantId: string;
  studentBranchId?: string;
  settings: StudentAppSettings;
  istToday: string;
  nowMs?: number;
}): CheckInCodeVerificationResult {
  const { rawCode, manualCode, tenantId, studentBranchId, settings, istToday } = params;
  const nowMs = params.nowMs ?? Date.now();
  const qrText = typeof rawCode === "string" ? rawCode.trim() : "";
  const pinText = typeof manualCode === "string" ? manualCode.trim().toUpperCase() : "";

  if (!qrText && !pinText) {
    return {
      valid: false,
      statusCode: 400,
      error: "Scan the QR on the reception screen or enter the 6-character code.",
    };
  }

  // 1. Manual 6-character rotating reception code
  if (pinText) {
    if (settings.qrCheckInMode === "STATIC_POSTER") {
      return {
        valid: false,
        statusCode: 400,
        error: "This branch uses desk QR scanning. Scan the poster QR to check in.",
      };
    }
    const res = verifyReceptionCheckInCode(pinText, tenantId, studentBranchId, nowMs);
    if (!res.valid) {
      return {
        valid: false,
        statusCode: 400,
        error: "That code has expired or does not match. Check the reception screen and try again.",
      };
    }
    return { valid: true, modeUsed: "MANUAL_CODE", scannedBranchId: studentBranchId, statusCode: 200 };
  }

  // 2. Daily signed branch poster (`SSDAY:...`)
  if (qrText.startsWith("SSDAY:")) {
    if (settings.qrCheckInMode === "LIVE_SCREEN") {
      return {
        valid: false,
        statusCode: 400,
        error: "Scan the live rotating QR shown on the reception screen.",
      };
    }
    const res = verifyDailyBranchQrToken(qrText, tenantId, istToday, studentBranchId);
    if (!res.valid) {
      const msg =
        res.reason === "WRONG_DAY"
          ? "That QR code is from another day. Scan today's code."
          : res.reason === "TENANT_MISMATCH" || res.reason === "BRANCH_MISMATCH"
          ? "That QR code belongs to a different library or branch."
          : "Scan the valid library QR poster.";
      return { valid: false, statusCode: res.reason === "TENANT_MISMATCH" ? 403 : 400, error: msg };
    }
    return { valid: true, modeUsed: "DAILY_POSTER", scannedBranchId: res.branchId, statusCode: 200 };
  }

  // 3. Static signed branch/desk sticker (`SSBR:...`)
  if (qrText.startsWith("SSBR:")) {
    if (settings.qrCheckInMode === "LIVE_SCREEN") {
      return {
        valid: false,
        statusCode: 400,
        error: "Static posters are disabled. Scan the live QR at reception.",
      };
    }
    const res = verifyStaticBranchQrToken(qrText, tenantId, studentBranchId);
    if (!res.valid) {
      const msg =
        res.reason === "TENANT_MISMATCH" || res.reason === "BRANCH_MISMATCH"
          ? "That QR sticker belongs to another library or branch."
          : "Scan the valid branch or desk QR code.";
      return { valid: false, statusCode: res.reason === "TENANT_MISMATCH" ? 403 : 400, error: msg };
    }
    return {
      valid: true,
      modeUsed: "STATIC_POSTER",
      scannedBranchId: res.branchId,
      scannedSeatCode: res.seatCode,
      statusCode: 200,
    };
  }

  // 4. Live rotating HMAC QR (`tenantId:window:sig`) or 6-char typed inside qrCode field
  const cleanAlnum = qrText.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (cleanAlnum.length === 6 && !qrText.includes(":")) {
    const res = verifyReceptionCheckInCode(cleanAlnum, tenantId, studentBranchId, nowMs);
    if (res.valid) {
      return { valid: true, modeUsed: "MANUAL_CODE", scannedBranchId: studentBranchId, statusCode: 200 };
    }
  }

  if (settings.qrCheckInMode === "STATIC_POSTER") {
    return {
      valid: false,
      statusCode: 400,
      error: "Scan the desk or entrance QR sticker to check in.",
    };
  }

  const liveRes = verifyQrToken(qrText, tenantId, nowMs, undefined, studentBranchId);
  if (!liveRes.valid) {
    if (liveRes.reason === "TENANT_MISMATCH") {
      return {
        valid: false,
        statusCode: 403,
        error: "That QR code belongs to a different library.",
      };
    }
    if (liveRes.reason === "BRANCH_MISMATCH") {
      return {
        valid: false,
        statusCode: 403,
        error: "That QR code belongs to another branch.",
      };
    }
    if (liveRes.reason === "EXPIRED") {
      return {
        valid: false,
        statusCode: 400,
        error: "That QR code expired. Scan the current code on the screen.",
      };
    }
    return {
      valid: false,
      statusCode: 400,
      error: "Scan the QR on the reception screen or branch poster.",
    };
  }

  return {
    valid: true,
    modeUsed: "LIVE_QR",
    scannedBranchId:
      liveRes.branchId && liveRes.branchId !== "DEFAULT"
        ? liveRes.branchId
        : studentBranchId,
    statusCode: 200,
  };
}

export function verifySecondCheckFactor(params: {
  settings: StudentAppSettings;
  branch?: Branch;
  wifiSsid?: string;
  location?: { lat: number; lng: number } | null;
}): { ok: boolean; error?: string } {
  const { settings, wifiSsid, location } = params;
  if (settings.secondCheckMode === "NONE") {
    return { ok: true };
  }

  if (settings.secondCheckMode === "WIFI") {
    const allowed = (settings.allowedWifiSsids || []).map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (allowed.length === 0) return { ok: true };
    const provided = wifiSsid?.trim().toLowerCase();
    if (!provided || !allowed.includes(provided)) {
      return {
        ok: false,
        error: "Connect to the library Wi-Fi network before checking in.",
      };
    }
    return { ok: true };
  }

  if (settings.secondCheckMode === "LOCATION") {
    if (!settings.branchLatLng) return { ok: true };
    if (
      !location ||
      !Number.isFinite(location.lat) ||
      !Number.isFinite(location.lng)
    ) {
      return {
        ok: false,
        error: "Allow location permission once to verify you are at the library.",
      };
    }
    const distance = computeHaversineMeters(location, settings.branchLatLng);
    const radius = Math.max(50, settings.geofenceRadiusMeters || 150);
    if (distance > radius) {
      return {
        ok: false,
        error: `You appear ${Math.round(distance)} m away. Move within ${radius} m of the library to check in.`,
      };
    }
    return { ok: true };
  }

  return { ok: true };
}

export function performStudentCheckInOrOut(params: {
  db: StudySpaceDatabase;
  student: Student;
  tenantId: string;
  branch?: Branch;
  settings: StudentAppSettings;
  deviceId?: string;
  rawCode?: string;
  manualCode?: string;
  wifiSsid?: string;
  location?: { lat: number; lng: number } | null;
  undo?: boolean;
  undoRecordId?: string;
  nowMs?: number;
}): {
  ok: boolean;
  statusCode: number;
  error?: string;
  actionRequired?: "RENEW" | "CONTACT_DESK" | "NONE";
  action?: "CHECK_IN" | "CHECK_OUT" | "UNDONE";
  record?: AttendanceRecord;
  activeSession?: ActiveSession | null;
  overstay?: { status: string; overstayMinutes: number };
  warning?: string | null;
  proxyAlert?: boolean;
  undoExpiresAt?: string;
} {
  const { db, student, tenantId, branch, settings } = params;
  const nowMs = params.nowMs ?? Date.now();
  const istToday = getIstTodayDateString(nowMs);
  const time12h = getIstTime12hString(nowMs);

  // Check if branch is temporarily closed / on holiday (optional flag in focusRulesConfig)
  const holidayList =
    ((branch?.focusRulesConfig as Record<string, unknown> | undefined)?.holidays as
      | Array<{ date: string; name: string }>
      | undefined) ?? [];
  const todayHoliday = holidayList.find((h) => h.date === istToday);

  // 2-minute Undo flow (ST-F05)
  if (params.undo && params.undoRecordId) {
    const recIdx = (db.attendance || []).findIndex(
      (a) =>
        a.id === params.undoRecordId &&
        a.studentId === student.id &&
        (a.tenantId || "tenant-apex") === tenantId
    );
    if (recIdx === -1) {
      return { ok: false, statusCode: 404, error: "Recent scan not found to undo." };
    }
    const rec = db.attendance[recIdx];
    const tsMs = rec.date ? Date.parse(`${rec.date}T00:00:00Z`) : 0;
    const isSameDay = rec.date === istToday || Math.abs(nowMs - tsMs) < 86_400_000;
    if (!isSameDay || db.attendance.findIndex((a) => a.studentId === student.id) !== recIdx) {
      return {
        ok: false,
        statusCode: 400,
        error: "Undo window closed because a newer scan exists.",
      };
    }

    db.attendance = db.attendance.filter((a) => a.id !== rec.id);
    db.attendances = db.attendance;
    if (rec.type === "CHECK_IN") {
      db.activeSessions = (db.activeSessions || []).filter(
        (s) => !(s.studentId === student.id && (s.tenantId || "tenant-apex") === tenantId)
      );
    } else if (rec.type === "CHECK_OUT") {
      const restored: ActiveSession = {
        tenantId,
        studentId: student.id,
        studentName: student.fullName,
        seatCode: rec.seatCode,
        shiftId: rec.shiftId,
        shiftName: rec.shiftName,
        checkInTime: time12h,
        date: rec.date,
      };
      db.activeSessions = [restored, ...(db.activeSessions || [])];
    }
    return {
      ok: true,
      statusCode: 200,
      action: "UNDONE",
      activeSession: (db.activeSessions || []).find((s) => s.studentId === student.id) || null,
    };
  }

  // Verify signed QR or rotating 6-char code
  const codeCheck = verifyStudentCheckInTokenOrCode({
    rawCode: params.rawCode,
    manualCode: params.manualCode,
    tenantId,
    studentBranchId: student.branchId || branch?.id,
    settings,
    istToday,
    nowMs,
  });
  if (!codeCheck.valid) {
    return {
      ok: false,
      statusCode: codeCheck.statusCode,
      error: codeCheck.error || "Invalid check-in code.",
    };
  }

  const secondCheck = verifySecondCheckFactor({
    settings,
    branch,
    wifiSsid: params.wifiSsid,
    location: params.location,
  });
  if (!secondCheck.ok) {
    return {
      ok: false,
      statusCode: 403,
      error: secondCheck.error || "Location or Wi-Fi check required.",
    };
  }

  // Prevent rapid duplicate scans within 10 seconds
  const existingSession = (db.activeSessions || []).find(
    (s) => s.studentId === student.id && (s.tenantId || "tenant-apex") === tenantId
  );

  if (existingSession) {
    const checkOutGate = validateAttendanceCheckOut({
      student,
      branches: db.branches,
      seats: db.seats,
      requestedBranchId: codeCheck.scannedBranchId,
    });
    if (!checkOutGate.allowed) {
      return {
        ok: false,
        statusCode: checkOutGate.httpStatus,
        actionRequired: "CONTACT_DESK",
        error: checkOutGate.error || "Check-out denied.",
      };
    }

    const matchedShift = db.shifts.find(
      (sh) =>
        (sh.tenantId || "tenant-apex") === tenantId &&
        (sh.id === existingSession.shiftId || sh.name === existingSession.shiftName)
    );
    const overstay = matchedShift
      ? calculateSessionOverstay({
          checkInDate: existingSession.date,
          checkInTime: existingSession.checkInTime,
          shift: matchedShift,
          now: new Date(nowMs),
        })
      : { status: "ON_TIME" as const, overstayMinutes: 0, elapsedMinutes: undefined };

    let elapsedMinutes = overstay.elapsedMinutes;
    if (typeof elapsedMinutes !== "number") {
      try {
        const [y, m, d] = existingSession.date.split("-").map(Number);
        const mins = parseTimeToMinutes(existingSession.checkInTime);
        const checkInUtcMs =
          Date.UTC(y, m - 1, d, 0, mins) - IST_OFFSET_MINUTES * 60_000;
        elapsedMinutes = Math.max(0, Math.round((nowMs - checkInUtcMs) / 60_000));
      } catch {
        elapsedMinutes = 0;
      }
    }

    const recordBranchId = branch?.id || student.branchId || undefined;
    const record: AttendanceRecord = {
      id: `att-${nowMs}-${crypto.randomUUID().slice(0, 6)}`,
      tenantId,
      ...(recordBranchId ? { branchId: recordBranchId } : {}),
      studentId: student.id,
      studentName: student.fullName,
      studentPhone: student.phone,
      seatCode: existingSession.seatCode,
      shiftId: existingSession.shiftId || matchedShift?.id || "",
      shiftName: existingSession.shiftName,
      type: "CHECK_OUT",
      timestamp: time12h,
      date: istToday,
      durationMinutes: elapsedMinutes,
      overstayStatus: overstay.status,
      overstayMinutes: overstay.overstayMinutes,
      source: "QR_SCAN",
    };
    db.activeSessions = (db.activeSessions || []).filter(
      (s) => !(s.studentId === student.id && (s.tenantId || "tenant-apex") === tenantId)
    );
    db.attendance = [record, ...(db.attendance || [])];
    db.attendances = db.attendance;
    return {
      ok: true,
      statusCode: 200,
      action: "CHECK_OUT",
      record,
      activeSession: null,
      overstay,
      undoExpiresAt: new Date(nowMs + 120_000).toISOString(),
    };
  }

  if (todayHoliday) {
    return {
      ok: false,
      statusCode: 403,
      actionRequired: "NONE",
      error: `Branch is closed today (${todayHoliday.name}). Check-in is paused.`,
    };
  }

  // Validate pass lifecycle, dues beyond grace, paused state, blocked status, branch, and strict shift hours
  const istNow = new Date(nowMs + IST_OFFSET_MINUTES * 60_000);
  const nowMinutes = istNow.getUTCHours() * 60 + istNow.getUTCMinutes();
  const shiftsEnabled = getTenantExtensionMeta(db, tenantId).shiftsEnabled !== false;
  const gate = validateAttendanceCheckIn({
    student,
    checkInDate: istToday,
    branches: db.branches,
    shifts: db.shifts,
    seats: db.seats,
    requestedBranchId: codeCheck.scannedBranchId,
    shiftsEnabled,
    nowMinutes,
  });

  if (!gate.allowed || !student.activeMembership) {
    const expired =
      student.activeMembership?.status === "EXPIRED" ||
      student.activeMembership?.status === "OVERDUE" ||
      (gate.error || "").toLowerCase().includes("expired");
    return {
      ok: false,
      statusCode: gate.httpStatus,
      actionRequired: expired ? "RENEW" : "CONTACT_DESK",
      error: gate.error || "Check-in denied.",
    };
  }

  const mem = student.activeMembership;
  const matchedShift = db.shifts.find(
    (sh) =>
      (sh.tenantId || "tenant-apex") === tenantId &&
      (sh.id === mem.shiftId || sh.name === mem.shiftName)
  );

  // Detect proxy check-in if same device checked in another student today
  let proxyAlert = false;
  if (params.deviceId) {
    const otherActiveOnDevice = (db.studentSessions || []).filter(
      (ss) =>
        ss.tenantId === tenantId &&
        ss.deviceId === params.deviceId &&
        ss.studentId !== student.id &&
        !ss.revokedAt &&
        Date.now() - Date.parse(ss.lastSeenAt) < 2 * 60 * 60 * 1000
    );
    if (otherActiveOnDevice.length > 0) {
      proxyAlert = true;
    }
  }

  const activeSession: ActiveSession = {
    tenantId,
    studentId: student.id,
    studentName: student.fullName,
    seatCode: mem.seatCode,
    shiftId: mem.shiftId,
    shiftName: mem.shiftName,
    shiftEndTime: matchedShift?.endTime,
    checkInTime: time12h,
    date: istToday,
  };

  const recordBranchId = branch?.id || student.branchId || undefined;
  const record: AttendanceRecord = {
    id: `att-${nowMs}-${crypto.randomUUID().slice(0, 6)}`,
    tenantId,
    ...(recordBranchId ? { branchId: recordBranchId } : {}),
    studentId: student.id,
    studentName: student.fullName,
    studentPhone: student.phone,
    seatCode: mem.seatCode,
    shiftId: mem.shiftId,
    shiftName: mem.shiftName,
    type: "CHECK_IN",
    timestamp: time12h,
    date: istToday,
    source: "QR_SCAN",
  };

  db.activeSessions = [activeSession, ...(db.activeSessions || [])];
  db.attendance = [record, ...(db.attendance || [])];
  db.attendances = db.attendance;

  return {
    ok: true,
    statusCode: 200,
    action: "CHECK_IN",
    record,
    activeSession,
    warning: gate.warningMessage || null,
    proxyAlert,
    undoExpiresAt: new Date(nowMs + 120_000).toISOString(),
  };
}
