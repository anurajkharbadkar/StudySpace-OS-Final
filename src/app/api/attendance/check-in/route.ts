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
import type { AttendanceRecord, ActiveSession } from "@/types";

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

      const { studentId, timestamp, date } = body;

      if (!studentId || typeof studentId !== "string" || studentId.trim().length === 0) {
        return NextResponse.json(
          { success: false, error: "studentId is required and must be a string." },
          { status: 400 }
        );
      }

      const db = await getDatabase();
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

      // Duplicate session guard (checked before membership status)
      const existingSession = (db.activeSessions || []).find(
        (s) => s.studentId === student.id && (s.tenantId || "tenant-apex") === effectiveTenantId
      );
      if (existingSession) {
        return NextResponse.json(
          {
            success: false,
            error: `Student ${student.fullName} is already checked in.`,
            existingSession,
          },
          { status: 409 }
        );
      }

      if (student.status === "INACTIVE") {
        return NextResponse.json(
          { success: false, error: "Cannot check in: Student account is INACTIVE." },
          { status: 400 }
        );
      }

      if (!student.activeMembership) {
        return NextResponse.json(
          { success: false, error: "No active membership found for this student." },
          { status: 400 }
        );
      }

      const membership = student.activeMembership;
      const invalidStatuses = ["EXPIRED", "PAUSED", "CANCELLED"];
      if (invalidStatuses.includes(membership.status)) {
        return NextResponse.json(
          { success: false, error: `Cannot check in: Membership status is ${membership.status}.` },
          { status: 400 }
        );
      }

      const currentDate =
        typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())
          ? date.trim()
          : getIstTodayDate();
      if (membership.endDate && membership.endDate < currentDate) {
        return NextResponse.json(
          { success: false, error: `Cannot check in: Membership expired on ${membership.endDate}.` },
          { status: 400 }
        );
      }

      const currentTime =
        typeof timestamp === "string" && timestamp.trim().length > 0
          ? timestamp.trim()
          : getIstCurrentTime12h();

      const matchedShift = db.shifts.find(
        (sh) =>
          (sh.tenantId || "tenant-apex") === effectiveTenantId &&
          (sh.id === membership.shiftId || sh.name === membership.shiftName)
      );
      let shiftWindow = { startTime: "06:00 AM", endTime: "02:00 PM" };
      let overstayResult = {
        status: "ON_TIME" as ActiveSession["overstayStatus"],
        overstayMinutes: 0,
        scheduledEndIso: undefined as string | undefined,
        elapsedMinutes: 0,
        isOverstaying: false,
      };
      try {
        shiftWindow = resolveShiftWindow(
          membership.shiftId || membership.shiftName,
          db.shifts
        );
        const calc = calculateSessionOverstay({
          checkInDate: currentDate,
          checkInTime: currentTime,
          shift: shiftWindow,
        });
        overstayResult = {
          status: calc.status,
          overstayMinutes: calc.overstayMinutes,
          scheduledEndIso: calc.scheduledEndIso,
          elapsedMinutes: calc.elapsedMinutes,
          isOverstaying: calc.isOverstaying,
        };
      } catch {
        // Fallback to ON_TIME if custom test timestamp format is non-standard
      }

      const membershipSeat = db.seats.find((s) => s.id === membership.seatId);
      let assignedSeatCode = membership.seatCode;
      if (membershipSeat?.type === "FLEXIBLE") {
        const occupiedCodes = new Set(
          (db.activeSessions || [])
            .filter((s) => (s.tenantId || "tenant-apex") === effectiveTenantId)
            .map((s) => s.seatCode)
        );
        const openFlexibleSeat = db.seats.find(
          (s) =>
            (s.tenantId || "tenant-apex") === effectiveTenantId &&
            s.type === "FLEXIBLE" &&
            s.isActive !== false &&
            s.status !== "BLOCKED" &&
            !occupiedCodes.has(s.seatCode)
        );
        if (openFlexibleSeat) {
          assignedSeatCode = openFlexibleSeat.seatCode;
        }
      }

      const record: AttendanceRecord = {
        id: `att-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
        tenantId: effectiveTenantId,
        studentId: student.id,
        studentName: student.fullName,
        studentPhone: student.phone,
        seatCode: assignedSeatCode,
        shiftId: membership.shiftId,
        shiftName: membership.shiftName,
        type: "CHECK_IN",
        timestamp: currentTime,
        date: currentDate,
        overstayStatus: overstayResult.status,
        overstayMinutes: overstayResult.overstayMinutes,
        source: "MANUAL",
      };

      const session: ActiveSession = {
        tenantId: effectiveTenantId,
        studentId: student.id,
        studentName: student.fullName,
        seatCode: assignedSeatCode,
        shiftId: membership.shiftId,
        shiftName: membership.shiftName,
        shiftEndTime: matchedShift?.endTime || shiftWindow.endTime,
        scheduledEndIso: overstayResult.scheduledEndIso,
        checkInTime: currentTime,
        date: currentDate,
        elapsedMinutes: overstayResult.elapsedMinutes,
        isOverstaying: overstayResult.isOverstaying,
        overstayStatus: overstayResult.status,
        overstayMinutes: overstayResult.overstayMinutes,
      };

      db.attendance = [record, ...(db.attendance || [])];
      db.attendances = db.attendance;
      db.activeSessions = [session, ...(db.activeSessions || [])];

      appendAuditLog(db, {
        tenantId: effectiveTenantId,
        actorId: context.userId,
        actorName: context.userName,
        actorRole: context.role,
        action: "CHECK_IN",
        entityType: "ATTENDANCE",
        entityId: student.id,
        details: `Manual check-in for ${student.fullName} at Seat ${membership.seatCode} (${membership.shiftName})`,
        beforeState: { activeSession: null },
        afterState: {
          recordId: record.id,
          seatCode: membership.seatCode,
          shiftId: membership.shiftId,
          overstayStatus: overstayResult.status,
        },
        reason: "Manual attendance check-in",
      });

      await saveDatabase(db);

      return NextResponse.json(
        {
          success: true,
          message: `Checked in ${student.fullName} at Seat ${membership.seatCode}`,
          session,
          record,
        },
        { status: 200 }
      );
    } catch (error: unknown) {
      return NextResponse.json(
        {
          success: false,
          error: error instanceof Error ? error.message : "Failed to check in",
        },
        { status: 500 }
      );
    }
  });
}
