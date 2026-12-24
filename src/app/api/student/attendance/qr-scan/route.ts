import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { validateStudentSessionInDb } from "@/lib/student-auth";
import { getStudentAppSettings } from "@/lib/domain/tenant-meta";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import { performStudentCheckInOrOut } from "@/lib/domain/student-checkin";

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    const db = await getDatabase();
    const auth = validateStudentSessionInDb(request, db);
    if (!auth.valid || !auth.cookiePayload || !auth.student) {
      return NextResponse.json(
        { success: false, error: auth.error || "Unauthorized" },
        { status: auth.statusCode }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      qrCode?: string;
      manualCode?: string;
      wifiSsid?: string;
      location?: { lat: number; lng: number } | null;
      undo?: boolean;
      undoRecordId?: string;
    } | null;

    const tenantId = auth.cookiePayload.tenantId;
    const modBlocked = requireModuleEnabled(db, tenantId, "attendance");
    if (modBlocked) return modBlocked;
    const student = auth.student;
    const branch =
      (db.branches || []).find((b) => b.tenantId === tenantId && b.id === student.branchId) ||
      (db.branches || []).find((b) => b.tenantId === tenantId && b.isDefault) ||
      (db.branches || []).find((b) => b.tenantId === tenantId);
    const settings = getStudentAppSettings(db, tenantId);

    const result = performStudentCheckInOrOut({
      db,
      student,
      tenantId,
      branch,
      settings,
      deviceId: auth.dbSession?.deviceId,
      rawCode: body?.qrCode,
      manualCode: body?.manualCode,
      wifiSsid: body?.wifiSsid,
      location: body?.location,
      undo: body?.undo,
      undoRecordId: body?.undoRecordId,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          success: false,
          error: result.error,
          actionRequired: result.actionRequired || "NONE",
        },
        { status: result.statusCode }
      );
    }

    if (result.action === "CHECK_IN" || result.action === "CHECK_OUT") {
      appendAuditLog(db, {
        tenantId,
        actorId: student.id,
        actorName: student.fullName,
        actorRole: "FRONT_DESK_OPERATOR",
        action: result.action === "CHECK_IN" ? "QR_SCAN_CHECK_IN" : "QR_SCAN_CHECK_OUT",
        entityType: "ATTENDANCE",
        entityId: result.record!.id,
        details:
          result.action === "CHECK_IN"
            ? `Student verified check-in (${student.activeMembership?.seatCode || "DESK"})`
            : `Student verified check-out (${result.record!.seatCode})`,
      });
    }

    if (result.proxyAlert) {
      appendAuditLog(db, {
        tenantId,
        actorId: student.id,
        actorName: student.fullName,
        actorRole: "FRONT_DESK_OPERATOR",
        action: "SECURITY_PROXY_CHECKIN_SUSPECTED",
        entityType: "ATTENDANCE",
        entityId: result.record?.id || student.id,
        details: `Same device checked in multiple students within 2h (${student.studentCode})`,
      });
    }

    await saveDatabase(db);

    return NextResponse.json({
      success: true,
      action: result.action,
      record: result.record,
      activeSession: result.activeSession,
      overstay: result.overstay,
      warning: result.warning || null,
      undoExpiresAt: result.undoExpiresAt,
    });
  });
}
