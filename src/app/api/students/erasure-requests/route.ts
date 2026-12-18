import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, getTenantDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest, requireRole } from "@/lib/auth";
import { resetAllRegisteredStudentDevicesInDb } from "@/lib/student-auth";
import { rupeesToPaise } from "@/lib/money";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request, "STUDENT_APP_VIEW");
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const db = await getTenantDatabase(sec.tenantId);

  const requests = (db.erasureRequests || []).sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );
  return NextResponse.json({ success: true, requests });
}

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    const auth = await authorizeRequest(request);
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const sec = auth.context;
    const roleCheck = requireRole(sec, ["LIBRARY_OWNER", "LIBRARY_MANAGER", "PLATFORM_ADMIN"]);
    if (!roleCheck.authorized) {
      return NextResponse.json(
        { success: false, error: roleCheck.error || "Forbidden" },
        { status: roleCheck.status }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      requestId?: string;
      action?: "APPROVE" | "DECLINE";
      note?: string;
    } | null;

    if (!body?.requestId || !body.action) {
      return NextResponse.json(
        { success: false, error: "requestId and action required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const idx = (db.erasureRequests || []).findIndex(
      (r) => r.id === body.requestId && r.tenantId === sec.tenantId
    );
    if (idx === -1) {
      return NextResponse.json({ success: false, error: "Erasure request not found." }, { status: 404 });
    }

    const reqItem = db.erasureRequests![idx];
    const nowIso = new Date().toISOString();

    if (body.action === "DECLINE") {
      db.erasureRequests![idx] = {
        ...reqItem,
        status: "DECLINED",
        decidedBy: sec.userName,
        decidedAt: nowIso,
        note: body.note?.trim() || "Declined by owner",
      };
      await saveDatabase(db);
      return NextResponse.json({ success: true, request: db.erasureRequests![idx] });
    }

    // APPROVE -> verify 0 dues and execute PII anonymization while preserving tax receipts
    const sIdx = db.students.findIndex(
      (s) => s.id === reqItem.studentId && (s.tenantId || "tenant-apex") === sec.tenantId
    );
    if (sIdx !== -1) {
      const stu = db.students[sIdx];
      const duePaise =
        stu.activeMembership?.balanceDuePaise ??
        rupeesToPaise(stu.activeMembership?.balanceDue || 0);
      if (duePaise > 0) {
        return NextResponse.json(
          { success: false, error: "Student has pending balance due; cannot complete erasure." },
          { status: 409 }
        );
      }

      const anonymizedLabel = `Erased Member (${stu.studentCode})`;
      db.students[sIdx] = {
        ...stu,
        fullName: anonymizedLabel,
        phone: "0000000000",
        email: `erased-${stu.id}@redacted.local`,
        address: undefined,
        emergencyContact: undefined,
        guardianName: undefined,
        guardianPhone: undefined,
        dateOfBirth: undefined,
        notes: "Personal data erased per DPDP self-service request",
        avatarUrl: undefined,
        documents: [],
        passwordHash: undefined,
        passwordSetAt: undefined,
        appPinHash: undefined,
        maxDevicesAllowed: undefined,
        status: "EXITED",
      };

      for (const p of db.payments) {
        if (p.studentId === stu.id && (p.tenantId || "tenant-apex") === sec.tenantId) {
          p.studentName = anonymizedLabel;
          p.studentPhone = "0000000000";
        }
      }

      resetAllRegisteredStudentDevicesInDb(db, {
        studentId: stu.id,
        tenantId: sec.tenantId,
        revokedBy: sec.userId,
        reason: "DPDP_ERASURE_COMPLETED",
      });
    }

    db.erasureRequests![idx] = {
      ...reqItem,
      status: "COMPLETED",
      decidedBy: sec.userName,
      decidedAt: nowIso,
      note: body.note?.trim() || "PII erased; financial receipts archived",
    };

    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "STUDENT",
      entityId: reqItem.studentId,
      details: `Approved DPDP erasure request for ${reqItem.studentCode}`,
    });

    await saveDatabase(db);
    return NextResponse.json({ success: true, request: db.erasureRequests![idx] });
  });
}
