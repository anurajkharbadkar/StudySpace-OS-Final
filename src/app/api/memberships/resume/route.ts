import { NextResponse } from "next/server";
import { getDatabase, saveDatabase, logAuditEvent } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest, assertTenantIsolation } from "@/lib/auth";
import { validateSeatShiftAvailability } from "@/lib/domain/shift-collision";
import type { ActiveMembership } from "@/types";

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    try {
      const auth = await authorizeRequest(request, "ADMISSION_CREATE");
      if (!auth.authorized) {
        return NextResponse.json(
          { success: false, error: auth.error },
          { status: auth.status }
        );
      }
      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body !== "object") {
        return NextResponse.json(
          { success: false, error: "Invalid JSON request body" },
          { status: 400 }
        );
      }

      const { studentId } = body;
      if (!studentId || typeof studentId !== "string") {
        return NextResponse.json(
          { success: false, error: "studentId is required" },
          { status: 400 }
        );
      }

      const db = await getDatabase();
      const student = db.students.find((s) => s.id === studentId.trim());
      if (!student) {
        return NextResponse.json(
          { success: false, error: "Student not found" },
          { status: 404 }
        );
      }

      const isolationCheck = assertTenantIsolation(request, student.tenantId);
      if (!isolationCheck.authorized) {
        return NextResponse.json(
          { success: false, error: isolationCheck.error },
          { status: 403 }
        );
      }

      if (!student.activeMembership) {
        return NextResponse.json(
          { success: false, error: "Student has no active membership to resume" },
          { status: 400 }
        );
      }

      if (student.activeMembership.status !== "PAUSED") {
        return NextResponse.json(
          { success: false, error: "Membership is not currently in PAUSED status" },
          { status: 400 }
        );
      }

      const pauseRecord = (db.pauseRecords || []).find(
        (p) => p.studentId === student.id && p.status === "ACTIVE"
      );

      const daysToRestore = pauseRecord ? pauseRecord.remainingDaysAtPause : 30;
      const todayStr = new Date().toISOString().split("T")[0];
      const previousEndDate = student.activeMembership.endDate;

      const newEndDate = new Date();
      newEndDate.setDate(newEndDate.getDate() + daysToRestore);
      const newEndDateStr = newEndDate.toISOString().split("T")[0];

      const effectiveTenantId = student.tenantId || "tenant-apex";
      const fallbackSeatId =
        typeof body.fallbackSeatId === "string" ? body.fallbackSeatId.trim() : "";
      const targetSeatId = fallbackSeatId || student.activeMembership.seatId;
      const targetSeat = (db.seats || []).find(
        (s) => s.id === targetSeatId && (!s.tenantId || s.tenantId === effectiveTenantId)
      );

      if (targetSeat) {
        const tenantSeats = (db.seats || []).filter(
          (s) => (s.tenantId || "tenant-apex") === effectiveTenantId
        );
        const activeMemberships = (db.memberships || []).filter(
          (m): m is ActiveMembership =>
            "seatId" in m && "shiftId" in m && "startDate" in m && "endDate" in m
        );
        const tenantShifts = (db.shifts || []).filter(
          (sh) => !sh.tenantId || sh.tenantId === effectiveTenantId
        );
        const collision = validateSeatShiftAvailability(
          targetSeat.id,
          student.activeMembership.shiftId,
          todayStr,
          newEndDateStr,
          activeMemberships,
          {
            excludeStudentId: student.id,
            excludeMembershipId: student.activeMembership.id,
            seats: tenantSeats,
            shifts: tenantShifts,
          }
        );
        if (!collision.available) {
          return NextResponse.json(
            {
              success: false,
              seatConflict: true,
              error:
                collision.conflictReason ||
                "Original seat was assigned or blocked while paused. Please choose an alternate seat.",
            },
            { status: 409 }
          );
        }
        student.activeMembership.seatId = targetSeat.id;
        student.activeMembership.seatCode = targetSeat.seatCode;
        targetSeat.status = "OCCUPIED";
        targetSeat.currentStudentId = student.id;
        targetSeat.currentStudentName = student.fullName;
        targetSeat.currentStudentPhone = student.phone;
        targetSeat.currentShiftId = student.activeMembership.shiftId;
        targetSeat.expiryDate = newEndDateStr;
      }

      student.activeMembership.status = "ACTIVE";
      student.activeMembership.endDate = newEndDateStr;
      if (student.status === "FROZEN") student.status = "ACTIVE";
      db.memberships = (db.memberships || []).map((m) =>
        m.id === student.activeMembership?.id ? { ...student.activeMembership } : m
      );

      if (pauseRecord) {
        pauseRecord.status = "RESUMED";
        pauseRecord.actualResumeDate = todayStr;
      }

      await saveDatabase(db);

      await logAuditEvent({
        tenantId: student.tenantId || "tenant-apex",
        actorId: isolationCheck.context.userId,
        actorName: isolationCheck.context.userName,
        actorRole: isolationCheck.context.role,
        action: "RESUME",
        entityType: "MEMBERSHIP",
        entityId: student.activeMembership.id,
        details: `Resumed membership for ${student.fullName}. Extended validity by ${daysToRestore} days to ${newEndDateStr}.`,
        beforeState: { status: "PAUSED", endDate: previousEndDate },
        afterState: { status: "ACTIVE", endDate: newEndDateStr, restoredDays: daysToRestore },
        reason: "Membership resumed from pause",
      });

      return NextResponse.json({
        success: true,
        message: `Membership resumed! New validity extends to ${newEndDateStr}.`,
        newEndDate: newEndDateStr,
        restoredDays: daysToRestore,
      });
    } catch (err: unknown) {
      return NextResponse.json(
        {
          success: false,
          error: err instanceof Error ? err.message : "Failed to resume membership",
        },
        { status: 500 }
      );
    }
  });
}
