import { NextResponse } from "next/server";
import { getSecurityContext } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/session";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { rupeesToPaise } from "@/lib/money";
import type { AuditLog, Locker, LockerKeyStatus } from "@/types";

export async function GET(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json(
      { error: sec.authError ?? "Unauthorized" },
      { status: 401 }
    );
  }

  const db = await getDatabase();
  const lockers = (db.lockers ?? []).filter(
    (l) => l.tenantId === sec.tenantId
  );

  return NextResponse.json({ tenantId: sec.tenantId, lockers });
}

export async function POST(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json(
      { error: sec.authError ?? "Unauthorized" },
      { status: 401 }
    );
  }

  if (!hasPermission(sec.canonicalRole, "SETTINGS_MODIFY")) {
    return NextResponse.json(
      { error: "Forbidden: only owners can generate lockers." },
      { status: 403 }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json()) as {
      floor?: number;
      count?: number;
      prefix?: string;
      rentRupees?: number;
      depositRupees?: number;
    };

    const floor = Number(body.floor ?? 1);
    const count = Math.min(100, Math.max(1, Math.floor(Number(body.count ?? 10))));
    const prefix = (body.prefix || "L-").trim().toUpperCase();
    const rentPaise = rupeesToPaise(Number(body.rentRupees ?? 150));
    const depositPaise = rupeesToPaise(Number(body.depositRupees ?? 200));

    const db = await getDatabase();
    const existing = (db.lockers ?? []).filter(
      (l) => l.tenantId === sec.tenantId
    );
    const startIdx = existing.length + 1;
    const created: Locker[] = [];

    for (let i = 0; i < count; i++) {
      const num = startIdx + i;
      const lockerCode = `${prefix}${String(num).padStart(2, "0")}`;
      created.push({
        id: `locker-${sec.tenantId}-${Date.now()}-${num}`,
        tenantId: sec.tenantId,
        lockerCode,
        floor,
        rentPaise,
        depositPaise,
        status: "AVAILABLE",
        keyStatus: "AT_DESK",
      });
    }

    const auditEntry: AuditLog = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "SEAT",
      entityId: sec.tenantId,
      details: `Generated ${created.length} lockers on Floor ${floor}`,
      timestamp: new Date().toISOString(),
    };

    db.lockers = [...(db.lockers ?? []), ...created];
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json(
      { success: true, createdCount: created.length, lockers: created },
      { status: 201 }
    );
  });
}

export async function PATCH(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json(
      { error: sec.authError ?? "Unauthorized" },
      { status: 401 }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json()) as {
      lockerId?: string;
      action?: "ASSIGN" | "RELEASE" | "MAINTENANCE";
      studentId?: string;
      keyStatus?: LockerKeyStatus;
    };

    if (!body.lockerId || !body.action) {
      return NextResponse.json(
        { error: "lockerId and action are required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const lockers = db.lockers ?? [];
    const idx = lockers.findIndex(
      (l) => l.id === body.lockerId && l.tenantId === sec.tenantId
    );

    if (idx === -1) {
      return NextResponse.json({ error: "Locker not found." }, { status: 404 });
    }

    const target = lockers[idx];
    let updated: Locker = { ...target };

    if (body.action === "ASSIGN") {
      if (target.status !== "AVAILABLE") {
        return NextResponse.json(
          { error: `Locker ${target.lockerCode} is not available.` },
          { status: 409 }
        );
      }
      const student = db.students.find(
        (s) =>
          s.id === body.studentId &&
          (!s.tenantId || s.tenantId === sec.tenantId)
      );
      if (!student) {
        return NextResponse.json(
          { error: "Valid student is required to assign locker." },
          { status: 404 }
        );
      }
      updated = {
        ...target,
        status: "ASSIGNED",
        keyStatus: "WITH_STUDENT",
        assignedStudentId: student.id,
        assignedStudentName: student.fullName,
        assignedAt: new Date().toISOString(),
      };
    } else if (body.action === "RELEASE") {
      updated = {
        ...target,
        status: "AVAILABLE",
        keyStatus: body.keyStatus === "LOST" ? "LOST" : "AT_DESK",
        assignedStudentId: undefined,
        assignedStudentName: undefined,
        assignedAt: undefined,
      };
    } else if (body.action === "MAINTENANCE") {
      if (target.status === "ASSIGNED") {
        return NextResponse.json(
          { error: "Release assigned locker before marking maintenance." },
          { status: 409 }
        );
      }
      updated = {
        ...target,
        status: target.status === "MAINTENANCE" ? "AVAILABLE" : "MAINTENANCE",
      };
    }

    lockers[idx] = updated;
    db.lockers = lockers;

    const auditEntry: AuditLog = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "SEAT",
      entityId: updated.id,
      details: `Locker ${updated.lockerCode} ${body.action} -> ${updated.status} (key: ${updated.keyStatus})`,
      timestamp: new Date().toISOString(),
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({ success: true, locker: updated });
  });
}
