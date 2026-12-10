import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { CURRENT_PRIVACY_NOTICE_VERSION } from "@/lib/domain/dpdp";
import type { AuditLog, ConsentRecord } from "@/types";

const VALID_PURPOSES = new Set<ConsentRecord["purpose"]>([
  "ADMISSION_RULES",
  "PRIVACY_NOTICE",
  "GUARDIAN_CONSENT",
  "WHATSAPP_SERVICE",
  "WHATSAPP_MARKETING",
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeRequest(request, "ADMISSION_CREATE");
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const { id } = await context.params;
  const studentId = decodeURIComponent(id).trim();

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      action?: "GRANT" | "WITHDRAW";
      purpose?: ConsentRecord["purpose"];
      givenBy?: string;
    } | null;

    if (
      !body?.action ||
      !body.purpose ||
      !VALID_PURPOSES.has(body.purpose)
    ) {
      return NextResponse.json(
        { error: "Valid action (GRANT | WITHDRAW) and purpose are required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const student = db.students.find(
      (s) =>
        s.id === studentId && (s.tenantId || "tenant-apex") === sec.tenantId
    );
    if (!student) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }

    const now = new Date().toISOString();
    const records = db.consentRecords ?? [];
    const existingIdx = records.findIndex(
      (c) =>
        c.tenantId === sec.tenantId &&
        c.studentId === student.id &&
        c.purpose === body.purpose
    );

    let updatedRecord: ConsentRecord;
    if (body.action === "WITHDRAW") {
      if (existingIdx !== -1) {
        updatedRecord = {
          ...records[existingIdx],
          withdrawnAt: now,
        };
        records[existingIdx] = updatedRecord;
      } else {
        updatedRecord = {
          id: `consent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          tenantId: sec.tenantId,
          studentId: student.id,
          purpose: body.purpose,
          noticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
          givenBy: body.givenBy?.trim() || student.fullName,
          isGuardian: Boolean(student.isMinor),
          guardianPhone: student.guardianPhone,
          givenAt: now,
          withdrawnAt: now,
        };
        records.unshift(updatedRecord);
      }
    } else {
      updatedRecord = {
        id:
          existingIdx !== -1
            ? records[existingIdx].id
            : `consent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tenantId: sec.tenantId,
        studentId: student.id,
        purpose: body.purpose,
        noticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
        givenBy: body.givenBy?.trim() || student.fullName,
        isGuardian: Boolean(student.isMinor),
        guardianPhone: student.guardianPhone,
        givenAt: now,
        withdrawnAt: undefined,
      };
      if (existingIdx !== -1) {
        records[existingIdx] = updatedRecord;
      } else {
        records.unshift(updatedRecord);
      }
    }

    db.consentRecords = records;

    const auditEntry: AuditLog = {
      id: `aud-consent-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "STUDENT",
      entityId: student.id,
      details: `${body.action === "WITHDRAW" ? "Withdrew" : "Recorded"} ${body.purpose} consent for ${student.studentCode}`,
      timestamp: now,
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({
      success: true,
      consent: updatedRecord,
      consents: records.filter(
        (c) => c.tenantId === sec.tenantId && c.studentId === student.id
      ),
    });
  });
}
