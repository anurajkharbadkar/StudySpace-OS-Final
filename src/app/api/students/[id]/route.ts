import { NextResponse } from "next/server";
import {
  authorizeRequest,
  contextHasPermission,
  requireRole,
} from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { revokeAllStudentSessionsInDb } from "@/lib/student-auth";
import { normalizeImageInputUrl } from "@/lib/domain/public-branch-catalog";
import { getTodayIstDateString } from "@/lib/domain/formatters";
import { rupeesToPaise } from "@/lib/money";
import type { AuditLog, PastMembership, Student } from "@/types";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

function maskPhone(phone?: string): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "******";
  return `******${digits.slice(-4)}`;
}

function maskStudentPii(student: Student): Student {
  return {
    ...student,
    phone: maskPhone(student.phone),
    emergencyContact: student.emergencyContact
      ? maskPhone(student.emergencyContact)
      : "",
    guardianPhone: student.guardianPhone
      ? maskPhone(student.guardianPhone)
      : undefined,
    address: student.address ? "Masked (tap Unmask to view)" : "",
    kycDocType: student.kycDocType ? "Masked (tap Unmask)" : undefined,
  };
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const { id } = await context.params;
  const studentId = decodeURIComponent(id).trim();

  const { searchParams } = new URL(request.url);
  const wantsUnmask = searchParams.get("unmask") === "1";

  const canUnmaskPii = contextHasPermission(sec, "STUDENT_PII_UNMASK");
  const canViewAudit = contextHasPermission(sec, "AUDIT_VIEW");

  const db = await getDatabase();
  const student = db.students.find(
    (s) =>
      s.id === studentId && (s.tenantId || "tenant-apex") === sec.tenantId
  );

  // Strict tenant isolation: cross-tenant or missing IDs always return 404, never 403.
  if (!student) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }

  let isUnmasked = false;
  if (wantsUnmask) {
    if (!canUnmaskPii) {
      return NextResponse.json(
        { error: "Forbidden: STUDENT_PII_UNMASK permission required." },
        { status: 403 }
      );
    }
    isUnmasked = true;
    const auditEntry: AuditLog = {
      id: `aud-pii-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "VIEW_STUDENT_PII",
      entityType: "STUDENT",
      entityId: student.id,
      details: `Unmasked PII on student detail page for ${student.studentCode}`,
      timestamp: new Date().toISOString(),
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);
  }

  const payments = (db.payments ?? []).filter(
    (p) =>
      p.studentId === student.id &&
      (p.tenantId || "tenant-apex") === sec.tenantId
  );
  const attendances = (db.attendances ?? []).filter(
    (a) =>
      a.studentId === student.id &&
      (a.tenantId || "tenant-apex") === sec.tenantId
  );
  const activeSessions = (db.activeSessions ?? []).filter(
    (s) =>
      s.studentId === student.id &&
      (s.tenantId || "tenant-apex") === sec.tenantId
  );
  const locker =
    (db.lockers ?? []).find(
      (l) =>
        l.tenantId === sec.tenantId && l.assignedStudentId === student.id
    ) ?? null;

  const cleanPhone = student.phone.replace(/\D/g, "");
  const waitlist = (db.waitlist ?? []).filter(
    (w) =>
      w.tenantId === sec.tenantId &&
      (w.phone.replace(/\D/g, "") === cleanPhone ||
        w.studentName.toLowerCase() === student.fullName.toLowerCase())
  );
  const consents = (db.consentRecords ?? []).filter(
    (c) => c.tenantId === sec.tenantId && c.studentId === student.id
  );
  const pauseRecords = (db.pauseRecords ?? []).filter(
    (pr) =>
      pr.studentId === student.id &&
      (pr.tenantId || "tenant-apex") === sec.tenantId
  );
  const seatAssignments = (db.seatAssignments ?? []).filter(
    (sa) =>
      sa.studentId === student.id &&
      (sa.tenantId || "tenant-apex") === sec.tenantId
  );
  const auditLogs = canViewAudit
    ? (db.auditLogs ?? []).filter(
        (a) =>
          (a.tenantId || "tenant-apex") === sec.tenantId &&
          (a.entityId === student.id ||
            a.details?.includes(student.studentCode))
      )
    : [];

  return NextResponse.json({
    success: true,
    isUnmasked,
    canUnmaskPii,
    canViewAudit,
    student: isUnmasked ? student : maskStudentPii(student),
    payments,
    attendances,
    activeSessions,
    locker,
    waitlist,
    consents,
    pauseRecords,
    seatAssignments,
    auditLogs,
  });
}

export async function PATCH(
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
      fullName?: string;
      phone?: string;
      email?: string;
      address?: string;
      emergencyContact?: string;
      kycDocType?: string;
      examTarget?: string;
      dateOfBirth?: string;
      gender?: string;
      notes?: string;
      guardianName?: string;
      guardianPhone?: string;
      avatarUrl?: string;
      kycDocUrl?: string;
      restore?: boolean;
      markLeft?: boolean;
      leftReason?: string;
      blockMember?: boolean;
      blockReason?: string;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400 }
      );
    }

    let nextAvatarUrl: string | undefined = undefined;
    let shouldUpdateAvatar = false;
    if (body.avatarUrl !== undefined) {
      shouldUpdateAvatar = true;
      const trimmedAvatar = String(body.avatarUrl).trim();
      if (!trimmedAvatar) {
        nextAvatarUrl = "";
      } else {
        const normalizedAvatar = normalizeImageInputUrl(trimmedAvatar, {
          maxBytes: MAX_AVATAR_BYTES,
        });
        if (!normalizedAvatar) {
          return NextResponse.json(
            {
              error:
                "Avatar must be a Google Drive file link, HTTPS image URL, or PNG/JPEG/WebP under 2 MB.",
            },
            { status: 400 }
          );
        }
        nextAvatarUrl = normalizedAvatar;
      }
    }

    let nextKycDocUrl: string | undefined = undefined;
    let shouldUpdateKycDoc = false;
    if (body.kycDocUrl !== undefined) {
      shouldUpdateKycDoc = true;
      const trimmedDoc = String(body.kycDocUrl).trim();
      if (!trimmedDoc) {
        nextKycDocUrl = "";
      } else {
        const normalizedDoc = normalizeImageInputUrl(trimmedDoc, {
          allowPdfDataUrl: true,
          maxBytes: MAX_AVATAR_BYTES,
        });
        if (!normalizedDoc) {
          return NextResponse.json(
            {
              error:
                "Document must be a Google Drive file link, HTTPS link, or PNG/JPEG/WebP/PDF under 2 MB.",
            },
            { status: 400 }
          );
        }
        nextKycDocUrl = normalizedDoc;
      }
    }

    const db = await getDatabase();
    const idx = db.students.findIndex(
      (s) =>
        s.id === studentId && (s.tenantId || "tenant-apex") === sec.tenantId
    );
    if (idx === -1) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }

    if (body.blockMember && !body.blockReason?.trim()) {
      return NextResponse.json(
        { error: "A recorded reason is required to block a member." },
        { status: 400 }
      );
    }

    const before = { ...db.students[idx] };
    const todayIso = getTodayIstDateString();
    let releasedMembership = false;
    let nextMembership =
      body.blockMember && before.activeMembership
        ? { ...before.activeMembership, status: "BLOCKED" as const }
        : body.restore && before.activeMembership && before.activeMembership.status === "BLOCKED"
          ? { ...before.activeMembership, status: "ACTIVE" as const }
          : before.activeMembership;
    let nextPastMemberships = before.pastMemberships;

    if (body.markLeft) {
      if (before.activeMembership) {
        const m = before.activeMembership;
        const pastEntry: PastMembership = {
          id: m.id,
          planName: m.planName,
          shiftName: m.shiftName,
          seatCode: m.seatCode,
          period: `${m.startDate} – ${todayIso}`,
          fee: m.fee,
          feePaise: m.feePaise ?? rupeesToPaise(m.fee || 0),
          status: "CANCELLED",
        };
        nextPastMemberships = [...(before.pastMemberships ?? []), pastEntry];
        db.memberships = (db.memberships ?? []).filter((mem) => mem.id !== m.id);
        nextMembership = undefined;
        releasedMembership = true;
      }
      for (let i = 0; i < db.seats.length; i++) {
        const seat = db.seats[i];
        if (
          (seat.tenantId || "tenant-apex") === sec.tenantId &&
          seat.currentStudentId === before.id
        ) {
          db.seats[i] = {
            ...seat,
            status: seat.status === "BLOCKED" ? "BLOCKED" : "AVAILABLE",
            currentStudentId: undefined,
            currentStudentName: undefined,
            currentStudentPhone: undefined,
            currentShiftId: undefined,
            expiryDate: undefined,
            balanceDue: 0,
            balanceDuePaise: 0,
          };
        }
      }
      db.lockers = (db.lockers ?? []).map((l) => {
        if (l.tenantId === sec.tenantId && l.assignedStudentId === before.id) {
          return {
            ...l,
            status: "AVAILABLE" as const,
            keyStatus: "AT_DESK" as const,
            assignedStudentId: undefined,
            assignedStudentName: undefined,
            assignedAt: undefined,
          };
        }
        return l;
      });
      db.activeSessions = (db.activeSessions ?? []).filter(
        (s) =>
          !(
            s.studentId === before.id &&
            (s.tenantId || "tenant-apex") === sec.tenantId
          )
      );
    }

    const updated: Student = {
      ...before,
      fullName:
        body.fullName !== undefined && body.fullName.trim()
          ? body.fullName.trim()
          : before.fullName,
      phone:
        body.phone !== undefined && body.phone.trim()
          ? body.phone.trim()
          : before.phone,
      email:
        body.email !== undefined ? body.email.trim().toLowerCase() : before.email,
      address: body.address !== undefined ? body.address.trim() : before.address,
      emergencyContact:
        body.emergencyContact !== undefined
          ? body.emergencyContact.trim()
          : before.emergencyContact,
      kycDocType:
        body.kycDocType !== undefined
          ? body.kycDocType.trim()
          : before.kycDocType,
      examTarget:
        body.examTarget !== undefined
          ? body.examTarget.trim()
          : before.examTarget,
      dateOfBirth:
        body.dateOfBirth !== undefined
          ? body.dateOfBirth.trim() || undefined
          : before.dateOfBirth,
      gender:
        body.gender !== undefined ? body.gender.trim() || undefined : before.gender,
      notes: body.blockMember
        ? `${before.notes ? `${before.notes} | ` : ""}[Blocked: ${body.blockReason!.trim()}]`
        : body.markLeft && body.leftReason?.trim()
          ? `${before.notes ? `${before.notes} | ` : ""}[Left: ${body.leftReason.trim()}]`
          : body.notes !== undefined
            ? body.notes.trim()
            : before.notes,
      guardianName:
        body.guardianName !== undefined
          ? body.guardianName.trim()
          : before.guardianName,
      guardianPhone:
        body.guardianPhone !== undefined
          ? body.guardianPhone.trim()
          : before.guardianPhone,
      avatarUrl: shouldUpdateAvatar
        ? nextAvatarUrl || undefined
        : before.avatarUrl,
      documents: shouldUpdateKycDoc
        ? nextKycDocUrl
          ? [
              {
                id: `sdoc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                kind: "ID_PROOF" as const,
                fileName: `${
                  (body.kycDocType !== undefined
                    ? body.kycDocType.trim()
                    : before.kycDocType) || "ID Proof"
                } (Desk)`,
                mimeType: nextKycDocUrl.startsWith("data:application/pdf")
                  ? "application/pdf"
                  : "image/jpeg",
                dataUrl: nextKycDocUrl,
                uploadedAt: new Date().toISOString(),
                verified: true,
              },
              ...(before.documents ?? []).filter((d) => d.kind !== "ID_PROOF"),
            ].slice(0, 6)
          : (before.documents ?? []).filter((d) => d.kind !== "ID_PROOF")
        : before.documents,
      activeMembership: nextMembership,
      pastMemberships: nextPastMemberships,
      status: body.markLeft
        ? "EXITED"
        : body.blockMember
          ? "BLOCKED"
          : body.restore
            ? "ACTIVE"
            : before.status,
    };

    db.students[idx] = updated;
    if (
      body.markLeft ||
      body.blockMember ||
      (body.phone !== undefined && body.phone.trim() && body.phone.trim() !== before.phone)
    ) {
      revokeAllStudentSessionsInDb(db, updated.id, {
        revokedBy: sec.userId,
        reason: body.markLeft
          ? "STAFF_MARKED_LEFT"
          : body.blockMember
            ? "STAFF_BLOCKED_MEMBER"
            : "STAFF_CHANGED_PHONE",
      });
    }
    if (nextMembership && !releasedMembership) {
      db.memberships = db.memberships.map((m) =>
        m.id === nextMembership.id ? nextMembership : m
      );
    }

    const auditEntry: AuditLog = {
      id: `aud-stu-edit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "STUDENT",
      entityId: updated.id,
      reason: body.blockMember
        ? body.blockReason?.trim()
        : body.markLeft
          ? body.leftReason?.trim()
          : undefined,
      details: body.markLeft
        ? `Marked student ${updated.studentCode} as left${
            body.leftReason?.trim() ? `: ${body.leftReason.trim()}` : ""
          }`
        : body.blockMember
          ? `Blocked student ${updated.studentCode}: ${body.blockReason!.trim()}`
          : body.restore
            ? `Restored / unblocked student ${updated.studentCode}`
            : `Updated profile details for ${updated.studentCode}`,
      beforeState: {
        fullName: before.fullName,
        notes: before.notes,
        status: before.status,
      },
      afterState: {
        fullName: updated.fullName,
        notes: updated.notes,
        status: updated.status,
      },
      timestamp: new Date().toISOString(),
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({ success: true, student: updated });
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeRequest(request, "ADMISSION_CREATE");
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const roleCheck = requireRole(sec, ["LIBRARY_OWNER", "PLATFORM_ADMIN"]);
  if (!roleCheck.authorized) {
    return NextResponse.json(
      { error: roleCheck.error ?? "Only library owners can archive students." },
      { status: roleCheck.status }
    );
  }

  const { id } = await context.params;
  const studentId = decodeURIComponent(id).trim();

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      reason?: string;
    } | null;

    const db = await getDatabase();
    const idx = db.students.findIndex(
      (s) =>
        s.id === studentId && (s.tenantId || "tenant-apex") === sec.tenantId
    );
    if (idx === -1) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }

    const before = { ...db.students[idx] };
    db.students[idx] = {
      ...before,
      status: "INACTIVE",
    };

    // Release active seat if assigned
    for (let i = 0; i < db.seats.length; i++) {
      const seat = db.seats[i];
      if (
        (seat.tenantId || "tenant-apex") === sec.tenantId &&
        seat.currentStudentId === before.id
      ) {
        db.seats[i] = {
          ...seat,
          status: "AVAILABLE",
          currentStudentId: undefined,
          currentStudentName: undefined,
          currentStudentPhone: undefined,
          currentShiftId: undefined,
          expiryDate: undefined,
          balanceDue: 0,
          balanceDuePaise: 0,
        };
      }
    }

    db.activeSessions = (db.activeSessions ?? []).filter(
      (s) =>
        !(
          s.studentId === before.id &&
          (s.tenantId || "tenant-apex") === sec.tenantId
        )
    );

    const auditEntry: AuditLog = {
      id: `aud-stu-archive-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "STUDENT",
      entityId: before.id,
      details: `Archived student ${before.studentCode}. Reason: ${body?.reason?.trim() || "Owner action"}`,
      beforeState: { status: before.status },
      afterState: { status: "INACTIVE" },
      timestamp: new Date().toISOString(),
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({
      success: true,
      student: db.students[idx],
    });
  });
}
