import { NextResponse } from "next/server";
import crypto from "crypto";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest, assertTenantIsolation } from "@/lib/auth";
import {
  calculateSessionOverstay,
  resolveShiftWindow,
  IST_OFFSET_MINUTES,
} from "@/lib/domain/overstay";
import { validateAttendanceCheckOut } from "@/lib/domain/attendance-validation";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import type { AttendanceRecord } from "@/types";

function getIstTodayDate(): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

function getIstCurrentTime12h(): string {
  const ist = new Date(Date.now() + IST_OFFSET_MINUTES * 60_000);
  const hours24 = ist.getUTCHours();
  const mins = ist.getUTCMinutes();
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12.toString().padStart(2, "0")}:${mins.toString().padStart(2, "0")} ${period}`;
}

function parseSessionDateTime(dateStr: string, timeStr: string): Date {
  const matchDate = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const timeRegex = /^(\d{1,2}):(\d{2})(?:\s*([AP]M))?$/i;
  const matchTime = (timeStr || "").trim().match(timeRegex);
  if (matchDate && matchTime) {
    const year = Number(matchDate[1]);
    const month = Number(matchDate[2]);
    const day = Number(matchDate[3]);
    let hours = parseInt(matchTime[1], 10);
    const minutes = parseInt(matchTime[2], 10);
    const ampm = matchTime[3] ? matchTime[3].toUpperCase() : null;
    if (ampm === "PM" && hours < 12) hours += 12;
    if (ampm === "AM" && hours === 12) hours = 0;
    const utcMs =
      Date.UTC(year, month - 1, day, hours, minutes, 0) - IST_OFFSET_MINUTES * 60_000;
    return new Date(utcMs);
  }
  const parsed = new Date(dateStr);
  return isNaN(parsed.getTime()) ? new Date() : parsed;
}

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    try {
      const auth = await authorizeRequest(request, "ATTENDANCE_PUNCH");
      if (!auth.authorized) {
        return NextResponse.json(
          { success: false, error: auth.error },
          { status: auth.status }
        );
      }
      const context = auth.context;

      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body !== "object") {
        return NextResponse.json(
          { success: false, error: "Invalid JSON request body" },
          { status: 400 }
        );
      }

      const { studentId, timestamp, date, branchId } = body;

      if (!studentId || typeof studentId !== "string" || studentId.trim().length === 0) {
        return NextResponse.json(
          { success: false, error: "studentId is required." },
          { status: 400 }
        );
      }

      const db = await getDatabase();
      const modBlocked = requireModuleEnabled(db, context.tenantId, "attendance");
      if (modBlocked) return modBlocked;

      const student = db.students.find((s) => s.id === studentId.trim());

      if (!student) {
        return NextResponse.json(
          { success: false, error: "Student not found." },
          { status: 404 }
        );
      }

      const isolation = assertTenantIsolation(request, student.tenantId);
      if (!isolation.authorized) {
        return NextResponse.json(
          { success: false, error: isolation.error },
          { status: 403 }
        );
      }

      const effectiveTenantId = student.tenantId || context.tenantId;
      const activeSession = (db.activeSessions || []).find(
        (s) => s.studentId === student.id && (s.tenantId || "tenant-apex") === effectiveTenantId
      );
      if (!activeSession) {
        return NextResponse.json(
          { success: false, error: "No active check-in session found for this student." },
          { status: 404 }
        );
      }

      const effectiveRequestedBranchId =
        context.branchAccessMode === "LOCKED" && context.defaultBranchId
          ? context.defaultBranchId
          : typeof branchId === "string" &&
            branchId.trim().length > 0 &&
            branchId.trim() !== "ALL"
          ? branchId.trim()
          : undefined;

      const checkOutGate = validateAttendanceCheckOut({
        student,
        branches: db.branches,
        seats: db.seats,
        requestedBranchId: effectiveRequestedBranchId,
      });
      if (!checkOutGate.allowed) {
        return NextResponse.json(
          { success: false, error: checkOutGate.error || "Check-out denied." },
          { status: checkOutGate.httpStatus }
        );
      }

      const currentDate =
        typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())
          ? date.trim()
          : getIstTodayDate();
      const currentTime =
        typeof timestamp === "string" && timestamp.trim().length > 0
          ? timestamp.trim()
          : getIstCurrentTime12h();

      const checkInDateTime = parseSessionDateTime(activeSession.date, activeSession.checkInTime);
      const checkOutDateTime =
        typeof date === "string" || typeof timestamp === "string"
          ? parseSessionDateTime(currentDate, currentTime)
          : new Date();

      const diffMs = checkOutDateTime.getTime() - checkInDateTime.getTime();
      const elapsedMinutes = Math.max(0, Math.round(diffMs / 60000));

      let finalOverstayStatus: AttendanceRecord["overstayStatus"] = "ON_TIME";
      let finalOverstayMinutes = 0;
      try {
        const shiftWindow = resolveShiftWindow(
          activeSession.shiftId || student.activeMembership?.shiftId || activeSession.shiftName,
          db.shifts
        );
        const calc = calculateSessionOverstay({
          checkInDate: activeSession.date,
          checkInTime: activeSession.checkInTime,
          shift: shiftWindow,
          now: checkOutDateTime,
        });
        finalOverstayStatus = calc.status;
        finalOverstayMinutes = calc.overstayMinutes;
      } catch {
        // Fallback cleanly if legacy session dates are malformed
      }

      const record: AttendanceRecord = {
        id: `att-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
        tenantId: effectiveTenantId,
        ...(student.branchId ? { branchId: student.branchId } : {}),
        studentId: student.id,
        studentName: student.fullName,
        studentPhone: student.phone,
        seatCode: activeSession.seatCode || student.activeMembership?.seatCode || "FLEX",
        shiftId: activeSession.shiftId || student.activeMembership?.shiftId || "",
        shiftName:
          activeSession.shiftName || student.activeMembership?.shiftName || "",
        type: "CHECK_OUT",
        timestamp: currentTime,
        date: currentDate,
        durationMinutes: elapsedMinutes,
        overstayStatus: finalOverstayStatus,
        overstayMinutes: finalOverstayMinutes,
        source: "MANUAL",
        operatorId: context.userId,
      };

      db.attendance = [record, ...(db.attendance || [])];
      db.attendances = db.attendance;
      db.activeSessions = (db.activeSessions || []).filter(
        (s) => !(s.studentId === student.id && (s.tenantId || "tenant-apex") === effectiveTenantId)
      );

      appendAuditLog(db, {
        tenantId: effectiveTenantId,
        actorId: context.userId,
        actorName: context.userName,
        actorRole: context.role,
        action: "CHECK_OUT",
        entityType: "ATTENDANCE",
        entityId: student.id,
        details: `Manual check-out for ${student.fullName} from Seat ${record.seatCode} (${elapsedMinutes}m, ${finalOverstayStatus})`,
        beforeState: {
          seatCode: activeSession.seatCode,
          checkInTime: activeSession.checkInTime,
          date: activeSession.date,
        },
        afterState: {
          recordId: record.id,
          sessionDurationMinutes: elapsedMinutes,
          overstayStatus: finalOverstayStatus,
          overstayMinutes: finalOverstayMinutes,
        },
        reason: "Manual attendance check-out",
      });

      await saveDatabase(db);

      return NextResponse.json(
        {
          success: true,
          message: `Checked out ${student.fullName} successfully.`,
          sessionDurationMinutes: elapsedMinutes,
          overstayStatus: finalOverstayStatus,
          overstayMinutes: finalOverstayMinutes,
          record,
        },
        { status: 200 }
      );
    } catch (error: unknown) {
      return NextResponse.json(
        {
          success: false,
          error: error instanceof Error ? error.message : "Failed to check out",
        },
        { status: 500 }
      );
    }
  });
}
