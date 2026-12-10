import { NextResponse } from "next/server";
import crypto from "crypto";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { getStudentSession } from "@/lib/student-auth";
import { validateAttendanceCheckIn } from "@/lib/domain/attendance-validation";
import {
  IST_OFFSET_MINUTES,
  calculateSessionOverstay,
} from "@/lib/domain/overstay";
import type { ActiveSession, AttendanceRecord } from "@/types";

function getIstToday(): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

function getIstTime12h(): string {
  return new Date().toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export async function POST(request: Request) {
  const session = getStudentSession(request);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as { qrCode?: string } | null;
    const qrCode = typeof body?.qrCode === "string" ? body.qrCode.trim() : "";

    const db = await getDatabase();
    const student = db.students.find(
      (s) => s.id === session.studentId && (s.tenantId || "tenant-apex") === session.tenantId
    );
    if (!student) {
      return NextResponse.json({ success: false, error: "Student not found" }, { status: 404 });
    }

    // Validate branch code or desk token prefix if provided
    if (qrCode) {
      const branch = (db.branches || []).find(
        (b) => b.tenantId === session.tenantId && (b.id === student.branchId || b.isDefault)
      );
      const validPrefixes = [branch?.code, branch?.id, session.tenantId, "STUDYSPACE"].filter(Boolean);
      const upper = qrCode.toUpperCase();
      const matchesBranch = validPrefixes.some((p) => upper.includes(String(p).toUpperCase()));
      if (!matchesBranch && !qrCode.startsWith("SSQR:")) {
        return NextResponse.json(
          { success: false, error: "Invalid branch QR code." },
          { status: 400 }
        );
      }
    }

    const today = getIstToday();
    const time12h = getIstTime12h();

    const existingSession = (db.activeSessions || []).find(
      (s) => s.studentId === student.id && (s.tenantId || "tenant-apex") === session.tenantId
    );

    if (existingSession) {
      // Check out
      const matchedShift = db.shifts.find(
        (sh) =>
          (sh.tenantId || "tenant-apex") === session.tenantId &&
          (sh.id === existingSession.shiftId || sh.name === existingSession.shiftName)
      );
      const overstay = matchedShift
        ? calculateSessionOverstay({
            checkInDate: existingSession.date,
            checkInTime: existingSession.checkInTime,
            shift: matchedShift,
          })
        : { status: "ON_TIME" as const, overstayMinutes: 0 };
      const record: AttendanceRecord = {
        id: `att-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
        tenantId: session.tenantId,
        studentId: student.id,
        studentName: student.fullName,
        studentPhone: student.phone,
        seatCode: existingSession.seatCode,
        shiftId: existingSession.shiftId || matchedShift?.id || "",
        shiftName: existingSession.shiftName,
        type: "CHECK_OUT",
        timestamp: time12h,
        date: today,
        overstayStatus: overstay.status,
        overstayMinutes: overstay.overstayMinutes,
        source: "QR_SCAN",
      };
      db.activeSessions = (db.activeSessions || []).filter(
        (s) => !(s.studentId === student.id && (s.tenantId || "tenant-apex") === session.tenantId)
      );
      db.attendance = [record, ...(db.attendance || [])];
      db.attendances = db.attendance;
      appendAuditLog(db, {
        tenantId: session.tenantId,
        actorId: student.id,
        actorName: student.fullName,
        actorRole: "FRONT_DESK_OPERATOR",
        action: "QR_SCAN_CHECK_OUT",
        entityType: "ATTENDANCE",
        entityId: record.id,
        details: `Student self-checkout via QR (${existingSession.seatCode})`,
      });
      await saveDatabase(db);
      return NextResponse.json({
        success: true,
        action: "CHECK_OUT",
        record,
        overstay,
      });
    }

    const gate = validateAttendanceCheckIn({
      student,
      checkInDate: today,
      branches: db.branches,
      shifts: db.shifts,
      seats: db.seats,
    });
    if (!gate.allowed || !student.activeMembership) {
      return NextResponse.json(
        { success: false, error: gate.error || "Check-in denied." },
        { status: gate.httpStatus }
      );
    }

    const mem = student.activeMembership;
    const matchedShift = db.shifts.find(
      (sh) =>
        (sh.tenantId || "tenant-apex") === session.tenantId &&
        (sh.id === mem.shiftId || sh.name === mem.shiftName)
    );

    const activeSession: ActiveSession = {
      tenantId: session.tenantId,
      studentId: student.id,
      studentName: student.fullName,
      seatCode: mem.seatCode,
      shiftId: mem.shiftId,
      shiftName: mem.shiftName,
      shiftEndTime: matchedShift?.endTime,
      checkInTime: time12h,
      date: today,
    };

    const record: AttendanceRecord = {
      id: `att-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
      tenantId: session.tenantId,
      studentId: student.id,
      studentName: student.fullName,
      studentPhone: student.phone,
      seatCode: mem.seatCode,
      shiftId: mem.shiftId,
      shiftName: mem.shiftName,
      type: "CHECK_IN",
      timestamp: time12h,
      date: today,
      source: "QR_SCAN",
    };

    db.activeSessions = [activeSession, ...(db.activeSessions || [])];
    db.attendance = [record, ...(db.attendance || [])];
    db.attendances = db.attendance;
    appendAuditLog(db, {
      tenantId: session.tenantId,
      actorId: student.id,
      actorName: student.fullName,
      actorRole: "FRONT_DESK_OPERATOR",
      action: "QR_SCAN_CHECK_IN",
      entityType: "ATTENDANCE",
      entityId: record.id,
      details: `Student self-check-in via QR (${mem.seatCode})`,
    });
    await saveDatabase(db);

    return NextResponse.json({
      success: true,
      action: "CHECK_IN",
      record,
      activeSession,
      warning: gate.warningMessage || null,
    });
  });
}
