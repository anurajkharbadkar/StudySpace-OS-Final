import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, getTenantDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { getStudentAppSettings } from "@/lib/domain/tenant-meta";
import { requiresFreshOtpStepUp, validateStudentSessionInDb } from "@/lib/student-auth";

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

    if (!auth.dbSession?.lastOtpAt || requiresFreshOtpStepUp(auth.dbSession, 600)) {
      return NextResponse.json(
        {
          success: false,
          code: "STEP_UP_OTP_REQUIRED",
          error: "Verify a fresh OTP within the last 10 minutes before downloading your personal data export.",
        },
        { status: 403 }
      );
    }

    const tenantId = auth.cookiePayload.tenantId;
    const tDb = await getTenantDatabase(tenantId);
    const student = auth.student;
    const settings = getStudentAppSettings(db, tenantId);

    const safeProfile = {
      studentCode: student.studentCode,
      fullName: student.fullName,
      phone: student.phone,
      email: student.email,
      status: student.status,
      joinDate: student.joinDate,
      dateOfBirth: student.dateOfBirth || null,
      examTarget: student.examTarget || null,
      address: student.address || null,
      guardianName: student.guardianName || null,
      guardianPhone: student.guardianPhone || null,
      preferredLocale: student.preferredLocale || settings.languages.defaultLocale,
      lastActivatedAt: student.lastActivatedAt || null,
      lastSignedInAt: student.lastSignedInAt || null,
    };

    const payload = {
      exportedAt: new Date().toISOString(),
      dataFiduciary: settings.retention.dataFiduciaryName || "StudySpace Library",
      profile: safeProfile,
      activeMembership: student.activeMembership || null,
      pastMemberships: student.pastMemberships || [],
      payments: (tDb.payments || []).filter((p) => p.studentId === student.id),
      attendance: (tDb.attendance || []).filter((a) => a.studentId === student.id),
      consentRecords: (tDb.consentRecords || []).filter((c) => c.studentId === student.id),
      requests: (tDb.studentRequests || []).filter((r) => r.studentId === student.id),
    };

    appendAuditLog(db, {
      tenantId,
      actorId: student.id,
      actorName: `${student.fullName} (Student App)`,
      actorRole: "FRONT_DESK_OPERATOR",
      action: "VIEW_STUDENT_PII",
      entityType: "STUDENT",
      entityId: student.id,
      details: `Student self-service DPDP JSON export for ${student.studentCode}`,
    });
    await saveDatabase(db);

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${student.studentCode}-my-data.json"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
