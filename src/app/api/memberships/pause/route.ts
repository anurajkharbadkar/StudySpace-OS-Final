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

      const todayStr = new Date().toISOString().split("T")[0];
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

      const previousStatus = student.activeMembership.status;
      student.activeMembership.status = "PAUSED";

      const pauseRecord: PauseRecord = {
        id: `pause-${crypto.randomUUID()}`,
        tenantId: student.tenantId || "tenant-apex",
        membershipId: student.activeMembership.id,
        studentId: student.id,
        studentName: student.fullName,
        pauseStartDate: todayStr,
        expectedResumeDate:
          typeof expectedResumeDate === "string" && expectedResumeDate.trim()
            ? expectedResumeDate.trim()
            : todayStr,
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
        tenantId: student.tenantId || "tenant-apex",
        actorId: isolationCheck.context.userId,
        actorName: isolationCheck.context.userName,
        actorRole: isolationCheck.context.role,
        action: "PAUSE",
        entityType: "MEMBERSHIP",
        entityId: student.activeMembership.id,
        details: `Paused membership for ${student.fullName} (${remainingDays} days banked). Reason: ${reason.trim()}`,
        beforeState: { status: previousStatus },
        afterState: { status: "PAUSED", remainingDaysAtPause: remainingDays },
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
