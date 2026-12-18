import { NextResponse } from "next/server";
import { authorizeRequest, requireRole } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { resetAllRegisteredStudentDevicesInDb, revokeAllStudentSessionsInDb } from "@/lib/student-auth";
import type { AuditLog } from "@/types";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request, "STUDENT_PII_UNMASK");
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;

  const { searchParams } = new URL(request.url);
  const studentId = searchParams.get("studentId")?.trim();
  if (!studentId) {
    return NextResponse.json(
      { error: "studentId query parameter is required." },
      { status: 400 }
    );
  }

  const db = await getDatabase();
  const student = db.students.find(
    (s) => s.id === studentId && (s.tenantId || "tenant-apex") === sec.tenantId
  );
  if (!student) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }

  const payments = db.payments.filter(
    (p) => p.studentId === student.id && (p.tenantId || "tenant-apex") === sec.tenantId
  );
  const attendances = db.attendances.filter(
    (a) => a.studentId === student.id && (a.tenantId || "tenant-apex") === sec.tenantId
  );
  const consents = (db.consentRecords ?? []).filter(
    (c) => c.studentId === student.id && c.tenantId === sec.tenantId
  );

  return NextResponse.json({
    success: true,
    exportedAt: new Date().toISOString(),
    student,
    payments,
    attendances,
    consents,
  });
}

export async function PATCH(request: Request) {
  const auth = await authorizeRequest(request, "ADMISSION_CREATE");
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;
  const roleCheck = requireRole(sec, [
    "LIBRARY_OWNER",
    "LIBRARY_MANAGER",
    "FRONT_DESK_OPERATOR",
    "PLATFORM_ADMIN",
  ]);
  if (!roleCheck.authorized) {
    return NextResponse.json(
      { error: roleCheck.error ?? "Forbidden" },
      { status: roleCheck.status }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      studentId?: string;
      fullName?: string;
      phone?: string;
      email?: string;
      address?: string;
      examTarget?: string;
      emergencyContact?: string;
    } | null;

    if (!body?.studentId) {
      return NextResponse.json(
        { error: "studentId is required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const idx = db.students.findIndex(
      (s) =>
        s.id === body.studentId &&
        (s.tenantId || "tenant-apex") === sec.tenantId
    );
    if (idx === -1) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }

    const before = { ...db.students[idx] };
    const updated = {
      ...before,
      fullName: body.fullName?.trim() || before.fullName,
      phone: body.phone?.trim() || before.phone,
      email: body.email?.trim().toLowerCase() || before.email,
      address: body.address !== undefined ? body.address.trim() : before.address,
      examTarget: body.examTarget !== undefined ? body.examTarget.trim() : before.examTarget,
      emergencyContact:
        body.emergencyContact !== undefined
          ? body.emergencyContact.trim()
          : before.emergencyContact,
    };
    db.students[idx] = updated;
    if (body.phone && body.phone.trim() !== before.phone) {
      revokeAllStudentSessionsInDb(db, updated.id, {
        revokedBy: sec.userId,
        reason: "DPDP_PHONE_CORRECTION",
      });
    }

    const auditEntry: AuditLog = {
      id: `aud-privacy-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "STUDENT",
      entityId: updated.id,
      details: `DPDP personal data correction for ${updated.studentCode}`,
      beforeState: {
        fullName: before.fullName,
        phone: before.phone,
        email: before.email,
      },
      afterState: {
        fullName: updated.fullName,
        phone: updated.phone,
        email: updated.email,
      },
      timestamp: new Date().toISOString(),
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({ success: true, student: updated });
  });
}

export async function DELETE(request: Request) {
  const auth = await authorizeRequest(request, "ADMISSION_CREATE");
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;
  const roleCheck = requireRole(sec, [
    "LIBRARY_OWNER",
    "LIBRARY_MANAGER",
    "PLATFORM_ADMIN",
  ]);
  if (!roleCheck.authorized) {
    return NextResponse.json(
      { error: roleCheck.error ?? "Forbidden" },
      { status: roleCheck.status }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      studentId?: string;
      reason?: string;
    } | null;

    if (!body?.studentId) {
      return NextResponse.json(
        { error: "studentId is required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const idx = db.students.findIndex(
      (s) =>
        s.id === body.studentId &&
        (s.tenantId || "tenant-apex") === sec.tenantId
    );
    if (idx === -1) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }

    const student = db.students[idx];
    const anonymizedLabel = `Erased Member (${student.studentCode})`;

    // Anonymize PII while retaining immutable financial receipts & audit trail (DPDP + Tax)
    db.students[idx] = {
      ...student,
      fullName: anonymizedLabel,
      phone: "0000000000",
      email: `erased-${student.id}@redacted.local`,
      address: undefined,
      emergencyContact: undefined,
      guardianName: undefined,
      guardianPhone: undefined,
      dateOfBirth: undefined,
      notes: "Personal data erased under DPDP request",
      avatarUrl: undefined,
      documents: [],
      passwordHash: undefined,
      passwordSetAt: undefined,
      appPinHash: undefined,
      maxDevicesAllowed: undefined,
      status: "EXITED",
    };
    resetAllRegisteredStudentDevicesInDb(db, {
      studentId: student.id,
      tenantId: sec.tenantId,
      revokedBy: sec.userId,
      reason: "DPDP_ERASURE",
    });

    for (const p of db.payments) {
      if (p.studentId === student.id && (p.tenantId || "tenant-apex") === sec.tenantId) {
        p.studentName = anonymizedLabel;
        p.studentPhone = "0000000000";
      }
    }

    const auditEntry: AuditLog = {
      id: `aud-erasure-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "STUDENT",
      entityId: student.id,
      details: `DPDP data erasure executed for ${student.studentCode}. Reason: ${body.reason || "Member request"}`,
      timestamp: new Date().toISOString(),
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({
      success: true,
      erasedStudentId: student.id,
      retainedFinancialReceipts: true,
    });
  });
}
