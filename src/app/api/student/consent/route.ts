import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { validateStudentSessionInDb } from "@/lib/student-auth";
import { createConsentRecord, CURRENT_PRIVACY_NOTICE_VERSION } from "@/lib/domain/dpdp";
import type { ConsentRecord } from "@/types";

const ALLOWED_PURPOSES = new Set<ConsentRecord["purpose"]>([
  "WHATSAPP_SERVICE",
  "WHATSAPP_MARKETING",
  "PRIVACY_NOTICE",
  "ATTENDANCE_LOCATION",
  "PHOTO_DOCUMENTS",
]);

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
      purpose?: ConsentRecord["purpose"];
      optIn?: boolean;
    } | null;

    const purpose: ConsentRecord["purpose"] =
      body?.purpose && ALLOWED_PURPOSES.has(body.purpose)
        ? body.purpose
        : "WHATSAPP_SERVICE";
    const optIn = Boolean(body?.optIn);

    const student = auth.student;
    // DPDP minor rule (ST-S02): promotional marketing messages cannot be turned on for minors
    if (student.isMinor && purpose === "WHATSAPP_MARKETING" && optIn) {
      return NextResponse.json(
        {
          success: false,
          error: "Promotional messages stay off for students under 18 under DPDP rules.",
        },
        { status: 403 }
      );
    }

    const nowIso = new Date().toISOString();
    const others = (db.consentRecords || []).filter(
      (c) => !(c.studentId === student.id && c.purpose === purpose)
    );

    const nextRecord = createConsentRecord({
      tenantId: auth.cookiePayload.tenantId,
      studentId: student.id,
      purpose,
      noticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
      givenBy: auth.isGuardian ? auth.guardianLink?.name || "Guardian" : student.fullName,
      isGuardian: Boolean(auth.isGuardian),
      guardianPhone: auth.isGuardian ? auth.guardianLink?.phone : undefined,
    });
    if (!optIn) {
      nextRecord.withdrawnAt = nowIso;
    }

    db.consentRecords = [nextRecord, ...others];

    appendAuditLog(db, {
      tenantId: auth.cookiePayload.tenantId,
      actorId: student.id,
      actorName: student.fullName,
      actorRole: "FRONT_DESK_OPERATOR",
      action: "SETTINGS_UPDATE",
      entityType: "STUDENT",
      entityId: student.id,
      details: `DPDP consent ${optIn ? "granted" : "withdrawn"} for ${purpose}`,
    });

    await saveDatabase(db);

    return NextResponse.json({
      success: true,
      purpose,
      optIn,
    });
  });
}
