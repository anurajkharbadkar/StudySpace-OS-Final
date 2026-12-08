import { NextResponse } from "next/server";
import crypto from "crypto";
import { getDatabase, saveDatabase, logAuditEvent } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest, assertTenantIsolation } from "@/lib/auth";
import type { PauseRecord } from "@/types";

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

      const { studentId, reason, expectedResumeDate } = body;
      if (!studentId || typeof studentId !== "string") {
        return NextResponse.json(
          { success: false, error: "studentId is required" },
          { status: 400 }
        );
      }
      if (!reason || typeof reason !== "string" || reason.trim().length < 3) {
        return NextResponse.json(
          { success: false, error: "A valid reason for pause is required (min 3 chars)" },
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
          { success: false, error: "Student has no active membership to pause" },
          { status: 400 }
        );
      }

      if (student.activeMembership.status === "PAUSED") {
        return NextResponse.json(
          { success: false, error: "Membership is already paused" },
          { status: 400 }
        );
      }

      const effectiveTenantId = student.tenantId || "tenant-apex";
      const todayStr = new Date().toISOString().split("T")[0];
      const pauseStart =
        typeof body.pauseStartDate === "string" && body.pauseStartDate.trim()
          ? body.pauseStartDate.trim().slice(0, 10)
          : todayStr;
      const resumeTarget =
        typeof expectedResumeDate === "string" && expectedResumeDate.trim()
          ? expectedResumeDate.trim().slice(0, 10)
          : pauseStart;

      const plan = (db.plans || []).find((p) => p.id === student.activeMembership?.planId);
      const maxPauseDays = plan?.maxPauseDays ?? 30;
      const requestedDurationDays = Math.max(
        0,
        Math.ceil(
          (new Date(`${resumeTarget}T00:00:00Z`).getTime() -
            new Date(`${pauseStart}T00:00:00Z`).getTime()) /
            (1000 * 60 * 60 * 24)
        )
      );
      if (requestedDurationDays > maxPauseDays) {
        return NextResponse.json(
          {
            success: false,
            error: `Pause duration (${requestedDurationDays} days) exceeds plan limit of ${maxPauseDays} days.`,
          },
          { status: 400 }
        );
      }

      const endDate = new Date(student.activeMembership.endDate);
      const today = new Date(todayStr);

      const diffTime = endDate.getTime() - today.getTime();
      const remainingDays = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));

      if (remainingDays <= 0) {
        return NextResponse.json(
          { success: false, error: "Cannot pause an already expired membership" },
          { status: 400 }
        );
      }

      const isRequestOnly = body.requestOnly === true;
      if (isRequestOnly) {
        const requestRecord: PauseRecord = {
          id: `pause-${crypto.randomUUID()}`,
          tenantId: effectiveTenantId,
          membershipId: student.activeMembership.id,
          studentId: student.id,
          studentName: student.fullName,
          pauseStartDate: pauseStart,
          expectedResumeDate: resumeTarget,
          reason: reason.trim(),
          remainingDaysAtPause: remainingDays,
          status: "REQUESTED",
          requestedBy: isolationCheck.context.userName,
          approvedBy: "",
          createdAt: new Date().toISOString(),
        };
        if (!db.pauseRecords) db.pauseRecords = [];
        db.pauseRecords.unshift(requestRecord);
        await saveDatabase(db);
        await logAuditEvent({
          tenantId: effectiveTenantId,
          actorId: isolationCheck.context.userId,
          actorName: isolationCheck.context.userName,
          actorRole: isolationCheck.context.role,
          action: "PAUSE_REQUEST",
          entityType: "MEMBERSHIP",
          entityId: student.activeMembership.id,
          details: `Requested membership pause for ${student.fullName} until ${resumeTarget}. Reason: ${reason.trim()}`,
          reason: reason.trim(),
        });
        return NextResponse.json(
          {
            success: true,
            requestSubmitted: true,
            message: `Pause request submitted for ${student.fullName} awaiting manager/owner approval.`,
            pauseRecord: requestRecord,
          },
          { status: 202 }
        );
      }

      const previousStatus = student.activeMembership.status;
      student.activeMembership.status = "PAUSED";
      db.memberships = (db.memberships || []).map((m) =>
        m.id === student.activeMembership?.id ? { ...student.activeMembership } : m
      );

      // Honor pauseSeatPolicy (HOLD_SEAT by default; RELEASE_SEAT frees seat while paused)
      const tenantRec = (db.tenants || []).find((t) => t.id === effectiveTenantId);
      const branchRec = (db.branches || []).find(
        (b) => b.tenantId === effectiveTenantId && b.isDefault
      );
      const seatPolicy = branchRec?.pauseSeatPolicy || tenantRec?.pauseSeatPolicy || "HOLD_SEAT";
      if (seatPolicy === "RELEASE_SEAT" && student.activeMembership.seatId) {
        const seat = (db.seats || []).find((s) => s.id === student.activeMembership?.seatId);
        if (seat && seat.status !== "BLOCKED") {
          seat.status = "AVAILABLE";
          seat.currentStudentId = undefined;
          seat.currentStudentName = undefined;
          seat.currentStudentPhone = undefined;
        }
      }

      const pauseRecord: PauseRecord = {
        id: `pause-${crypto.randomUUID()}`,
        tenantId: effectiveTenantId,
        membershipId: student.activeMembership.id,
        studentId: student.id,
        studentName: student.fullName,
        pauseStartDate: pauseStart,
        expectedResumeDate: resumeTarget,
        reason: reason.trim(),
        remainingDaysAtPause: remainingDays,
        status: "ACTIVE",
        approvedBy: isolationCheck.context.userName,
        createdAt: new Date().toISOString(),
      };

      if (!db.pauseRecords) db.pauseRecords = [];
      db.pauseRecords.unshift(pauseRecord);

      await saveDatabase(db);

      await logAuditEvent({
        tenantId: effectiveTenantId,
        actorId: isolationCheck.context.userId,
        actorName: isolationCheck.context.userName,
        actorRole: isolationCheck.context.role,
        action: "PAUSE",
        entityType: "MEMBERSHIP",
        entityId: student.activeMembership.id,
        details: `Paused membership for ${student.fullName} (${remainingDays} days banked, ${seatPolicy}). Reason: ${reason.trim()}`,
        beforeState: { status: previousStatus },
        afterState: { status: "PAUSED", remainingDaysAtPause: remainingDays, seatPolicy },
        reason: reason.trim(),
      });

      return NextResponse.json({
        success: true,
        message: `Membership paused successfully. ${remainingDays} days preserved.`,
        remainingDays,
        pauseRecord,
      });
    } catch (err: unknown) {
      return NextResponse.json(
        {
          success: false,
          error: err instanceof Error ? err.message : "Failed to pause membership",
        },
        { status: 500 }
      );
    }
  });
}
