import { NextResponse } from "next/server";
import crypto from "crypto";
import {
  getDatabase,
  saveDatabase,
  appendAuditLog,
  logAuditEvent,
  extractIdempotencyKey,
  findIdempotencyRecord,
  upsertIdempotencyRecord,
} from "@/lib/db";
import { getFastPostgresIdempotentResponse } from "@/lib/db/idempotency";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest, assertTenantIsolation } from "@/lib/auth";
import { verifyQrToken } from "@/lib/domain/qr-token";
import {
  calculateSessionOverstay,
  resolveShiftWindow,
  IST_OFFSET_MINUTES,
} from "@/lib/domain/overstay";
import {
  validateAttendanceCheckIn,
  validateAttendanceCheckOut,
} from "@/lib/domain/attendance-validation";
import { getTenantExtensionMeta } from "@/lib/domain/tenant-meta";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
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

      const idempotencyKey = extractIdempotencyKey(request, body);
      if (idempotencyKey) {
        const fastCached = await getFastPostgresIdempotentResponse(
          context.tenantId,
          "QR_SCAN",
          idempotencyKey
        );
        if (fastCached) {
          return NextResponse.json(fastCached.responseBody, { status: fastCached.statusCode });
        }
      }
      const db = await getDatabase();
      const modBlocked = requireModuleEnabled(db, context.tenantId, "attendance");
      if (modBlocked) return modBlocked;

      if (idempotencyKey) {
        const cached = findIdempotencyRecord(db, context.tenantId, "QR_SCAN", idempotencyKey);
        if (cached) {
          return NextResponse.json(cached.responseBody, { status: cached.statusCode });
        }
      }

      const effectiveRequestedBranchId =
        context.branchAccessMode === "LOCKED" && context.defaultBranchId
          ? context.defaultBranchId
          : typeof body.branchId === "string" &&
            body.branchId.trim().length > 0 &&
            body.branchId.trim() !== "ALL"
          ? body.branchId.trim()
          : undefined;

      const rawToken = typeof body.token === "string" ? body.token : "";
      const verification = verifyQrToken(
        rawToken,
        context.tenantId,
        Date.now(),
        undefined,
        effectiveRequestedBranchId
      );

      if (!verification.valid) {
        if (
          verification.reason === "TENANT_MISMATCH" ||
          verification.reason === "BRANCH_MISMATCH"
        ) {
          return NextResponse.json(
            {
              success: false,
              error:
                verification.reason === "BRANCH_MISMATCH"
                  ? "Forbidden: QR token belongs to another branch."
                  : "Forbidden: QR token belongs to another tenant.",
              reason: verification.reason,
            },
            { status: 403 }
          );
        }

        return NextResponse.json(
          {
            success: false,
            error: `Invalid QR token (${verification.reason || "INVALID"}).`,
            reason: verification.reason,
          },
          { status: 400 }
        );
      }

      const rawStudentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
      const rawStudentCode = typeof body.studentCode === "string" ? body.studentCode.trim() : "";

      if (!rawStudentId && !rawStudentCode) {
        return NextResponse.json(
          { success: false, error: "studentId or studentCode is required." },
          { status: 400 }
        );
      }

      const student = db.students.find((s) => {
        if (rawStudentId && s.id === rawStudentId) return true;
        if (rawStudentCode && s.studentCode.toLowerCase() === rawStudentCode.toLowerCase()) {
          return true;
        }
        return false;
      });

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
      const requestedAction =
        typeof body.action === "string" ? body.action.trim().toUpperCase() : "CHECK_IN";

      if (
        requestedAction !== "CHECK_IN" &&
        requestedAction !== "CHECK_OUT" &&
        requestedAction !== "AUTO"
      ) {
        return NextResponse.json(
          { success: false, error: "Invalid action. Must be CHECK_IN, CHECK_OUT, or AUTO." },
          { status: 400 }
        );
      }

      const existingSession = (db.activeSessions || []).find(
        (s) => s.studentId === student.id && (s.tenantId || "tenant-apex") === effectiveTenantId
      );

      const resolvedAction: "CHECK_IN" | "CHECK_OUT" =
        requestedAction === "AUTO"
          ? existingSession
            ? "CHECK_OUT"
            : "CHECK_IN"
          : requestedAction;

      const todayIst = getIstTodayDate();
      const nowTime12h = getIstCurrentTime12h();

      if (resolvedAction === "CHECK_IN") {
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

        const resolvedBranchCheckId =
          verification.branchId && verification.branchId !== "DEFAULT"
            ? verification.branchId
            : effectiveRequestedBranchId;
        const shiftsEnabled =
          getTenantExtensionMeta(db, effectiveTenantId).shiftsEnabled !== false;

        const gate = validateAttendanceCheckIn({
          student,
          checkInDate: todayIst,
          branches: db.branches,
          shifts: db.shifts,
          seats: db.seats,
          requestedBranchId: resolvedBranchCheckId,
          shiftsEnabled,
        });
        if (!gate.allowed || !student.activeMembership) {
          return NextResponse.json(
            { success: false, error: gate.error || "Check-in denied." },
            { status: gate.httpStatus }
          );
        }

        const membership = student.activeMembership;

        const matchedShift = db.shifts.find(
          (sh) =>
            (sh.tenantId || "tenant-apex") === effectiveTenantId &&
            (sh.id === membership.shiftId || sh.name === membership.shiftName)
        );
        let shiftEndTime = matchedShift?.endTime;
        let overstayCalc = {
          status: "ON_TIME" as ActiveSession["overstayStatus"],
          overstayMinutes: 0,
          scheduledEndIso: undefined as string | undefined,
          elapsedMinutes: 0,
          isOverstaying: false,
        };
        try {
          const shiftWindow = resolveShiftWindow(
            membership.shiftId || membership.shiftName,
            db.shifts
          );
          shiftEndTime = shiftEndTime || shiftWindow.endTime;
          const calc = calculateSessionOverstay({
            checkInDate: todayIst,
            checkInTime: nowTime12h,
            shift: shiftWindow,
          });
          overstayCalc = {
            status: calc.status,
            overstayMinutes: calc.overstayMinutes,
            scheduledEndIso: calc.scheduledEndIso,
            elapsedMinutes: calc.elapsedMinutes,
            isOverstaying: calc.isOverstaying,
          };
        } catch {
          // Graceful fallback
        }

        const record: AttendanceRecord = {
          id: `att-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
          tenantId: effectiveTenantId,
          ...(student.branchId ? { branchId: student.branchId } : {}),
          studentId: student.id,
          studentName: student.fullName,
          studentPhone: student.phone,
          seatCode: membership.seatCode,
          shiftId: membership.shiftId,
          shiftName: membership.shiftName,
          type: "CHECK_IN",
          timestamp: nowTime12h,
          date: todayIst,
          overstayStatus: overstayCalc.status,
          overstayMinutes: overstayCalc.overstayMinutes,
          source: "QR_SCAN",
          operatorId: context.userId,
          idempotencyKey: idempotencyKey || undefined,
        };

        const session: ActiveSession = {
          tenantId: effectiveTenantId,
          studentId: student.id,
          studentName: student.fullName,
          seatCode: membership.seatCode,
          shiftId: membership.shiftId,
          shiftName: membership.shiftName,
          shiftEndTime,
          scheduledEndIso: overstayCalc.scheduledEndIso,
          checkInTime: nowTime12h,
          date: todayIst,
          elapsedMinutes: overstayCalc.elapsedMinutes,
          isOverstaying: overstayCalc.isOverstaying,
          overstayStatus: overstayCalc.status,
          overstayMinutes: overstayCalc.overstayMinutes,
        };

        db.attendance = [record, ...(db.attendance || [])];
        db.attendances = db.attendance;
        db.activeSessions = [session, ...(db.activeSessions || [])];

        const responseBody: Record<string, unknown> = {
          success: true,
          action: "CHECK_IN",
          message: `QR Checked in ${student.fullName} at Seat ${membership.seatCode}`,
          session,
          record,
          graceDueWarning: gate.graceDueWarning,
          graceDaysLeft: gate.graceDaysLeft,
          balanceDuePaise: gate.balanceDuePaise,
          shiftMismatchWarning: gate.shiftMismatchWarning,
          warningMessage: gate.warningMessage,
        };

        if (idempotencyKey) {
          upsertIdempotencyRecord(db, {
            key: idempotencyKey,
            tenantId: effectiveTenantId,
            scope: "QR_SCAN",
            statusCode: 200,
            responseBody,
          });
        }

        await saveDatabase(db);

        await logAuditEvent({
          tenantId: effectiveTenantId,
          actorId: context.userId,
          actorName: context.userName,
          actorRole: context.role,
          action: "QR_SCAN_CHECK_IN",
          entityType: "ATTENDANCE",
          entityId: student.id,
          details: `QR check-in for ${student.fullName} (${student.studentCode}) at Seat ${membership.seatCode}`,
          beforeState: { activeSession: null },
          afterState: {
            recordId: record.id,
            seatCode: membership.seatCode,
            windowUsed: verification.windowUsed,
          },
          reason: "Dynamic QR attendance check-in",
        });

        return NextResponse.json(responseBody, { status: 200 });
      }

      // CHECK_OUT branch
      if (!existingSession) {
        return NextResponse.json(
          { success: false, error: "No active check-in session found for this student." },
          { status: 404 }
        );
      }

      const resolvedBranchCheckOutId =
        verification.branchId && verification.branchId !== "DEFAULT"
          ? verification.branchId
          : effectiveRequestedBranchId;
      const checkOutGate = validateAttendanceCheckOut({
        student,
        branches: db.branches,
        seats: db.seats,
        requestedBranchId: resolvedBranchCheckOutId,
      });
      if (!checkOutGate.allowed) {
        return NextResponse.json(
          { success: false, error: checkOutGate.error || "Check-out denied." },
          { status: checkOutGate.httpStatus }
        );
      }

      let elapsedMinutes = 0;
      let finalOverstayStatus: AttendanceRecord["overstayStatus"] = "ON_TIME";
      let finalOverstayMinutes = 0;

      try {
        const shiftWindow = resolveShiftWindow(
          existingSession.shiftId ||
            student.activeMembership?.shiftId ||
            existingSession.shiftName,
          db.shifts
        );
        const calc = calculateSessionOverstay({
          checkInDate: existingSession.date,
          checkInTime: existingSession.checkInTime,
          shift: shiftWindow,
        });
        elapsedMinutes = calc.elapsedMinutes;
        finalOverstayStatus = calc.status;
        finalOverstayMinutes = calc.overstayMinutes;
      } catch {
        // Graceful fallback
      }

      const record: AttendanceRecord = {
        id: `att-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
        tenantId: effectiveTenantId,
        ...(student.branchId ? { branchId: student.branchId } : {}),
        studentId: student.id,
        studentName: student.fullName,
        studentPhone: student.phone,
        seatCode: existingSession.seatCode || student.activeMembership?.seatCode || "FLEX",
        shiftId:
          existingSession.shiftId || student.activeMembership?.shiftId || "",
        shiftName:
          existingSession.shiftName || student.activeMembership?.shiftName || "",
        type: "CHECK_OUT",
        timestamp: nowTime12h,
        date: todayIst,
        durationMinutes: elapsedMinutes,
        overstayStatus: finalOverstayStatus,
        overstayMinutes: finalOverstayMinutes,
        source: "QR_SCAN",
        operatorId: context.userId,
        idempotencyKey: idempotencyKey || undefined,
      };

      db.attendance = [record, ...(db.attendance || [])];
      db.attendances = db.attendance;
      db.activeSessions = (db.activeSessions || []).filter(
        (s) => !(s.studentId === student.id && (s.tenantId || "tenant-apex") === effectiveTenantId)
      );

      const responseBody: Record<string, unknown> = {
        success: true,
        action: "CHECK_OUT",
        message: `QR Checked out ${student.fullName} from Seat ${record.seatCode}`,
        sessionDurationMinutes: elapsedMinutes,
        overstayStatus: finalOverstayStatus,
        overstayMinutes: finalOverstayMinutes,
        record,
      };

      if (idempotencyKey) {
        upsertIdempotencyRecord(db, {
          key: idempotencyKey,
          tenantId: effectiveTenantId,
          scope: "QR_SCAN",
          statusCode: 200,
          responseBody,
        });
      }

      appendAuditLog(db, {
        tenantId: effectiveTenantId,
        actorId: context.userId,
        actorName: context.userName,
        actorRole: context.role,
        action: "QR_SCAN_CHECK_OUT",
        entityType: "ATTENDANCE",
        entityId: student.id,
        details: `QR check-out for ${student.fullName} (${student.studentCode}) from Seat ${record.seatCode} (${elapsedMinutes}m)`,
        beforeState: {
          seatCode: existingSession.seatCode,
          checkInTime: existingSession.checkInTime,
          date: existingSession.date,
        },
        afterState: {
          recordId: record.id,
          sessionDurationMinutes: elapsedMinutes,
          overstayStatus: finalOverstayStatus,
          overstayMinutes: finalOverstayMinutes,
        },
        reason: "Dynamic QR attendance check-out",
      });

      await saveDatabase(db);

      return NextResponse.json(responseBody, { status: 200 });
    } catch (error: unknown) {
      return NextResponse.json(
        {
          success: false,
          error: error instanceof Error ? error.message : "Failed to process QR scan",
        },
        { status: 500 }
      );
    }
  });
}
