import { NextResponse } from "next/server";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { getStudentSession } from "@/lib/student-auth";
import { createConsentRecord, CURRENT_PRIVACY_NOTICE_VERSION } from "@/lib/domain/dpdp";

export async function POST(request: Request) {
  const session = getStudentSession(request);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      purpose?: "WHATSAPP_SERVICE" | "WHATSAPP_MARKETING";
      optIn?: boolean;
    } | null;

    const purpose =
      body?.purpose === "WHATSAPP_MARKETING" ? "WHATSAPP_MARKETING" : "WHATSAPP_SERVICE";
    const optIn = Boolean(body?.optIn);

    const db = await getDatabase();
    const student = db.students.find(
      (s) => s.id === session.studentId && (s.tenantId || "tenant-apex") === session.tenantId
    );
    if (!student) {
      return NextResponse.json({ success: false, error: "Student not found" }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    const others = (db.consentRecords || []).filter(
      (c) => !(c.studentId === student.id && c.purpose === purpose)
    );

    const nextRecord = createConsentRecord({
      tenantId: session.tenantId,
      studentId: student.id,
      purpose,
      noticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
      givenBy: student.fullName,
      isGuardian: false,
    });
    if (!optIn) {
      nextRecord.withdrawnAt = nowIso;
    }

    db.consentRecords = [nextRecord, ...others];
    await saveDatabase(db);

    return NextResponse.json({
      success: true,
      purpose,
      optIn,
    });
  });
}
