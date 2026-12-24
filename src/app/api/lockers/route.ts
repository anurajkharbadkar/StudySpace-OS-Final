import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import { rupeesToPaise } from "@/lib/money";
import type { AuditLog, Locker, LockerKeyStatus } from "@/types";

function resolveEffectiveBranchFilter(
  sec: { branchAccessMode?: string; defaultBranchId?: string | null },
  requestedBranchId: string | null,
  fallbackDefaultBranchId?: string
): string | null {
  if (sec.branchAccessMode === "LOCKED" && sec.defaultBranchId) {
    return sec.defaultBranchId;
  }
  if (!requestedBranchId || requestedBranchId === "ALL") {
    return null;
  }
  return requestedBranchId || fallbackDefaultBranchId || null;
}

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;
  const { searchParams } = new URL(request.url);
  const requestedBranchId = searchParams.get("branchId")?.trim() || null;

  const db = await getDatabase({ readonly: true });
  const modBlocked = requireModuleEnabled(db, sec.tenantId, "lockers");
  if (modBlocked) return modBlocked;

  const defaultBranchId = (db.branches ?? []).find(
    (b) => b.tenantId === sec.tenantId && b.isDefault
  )?.id;
  const branchFilter = resolveEffectiveBranchFilter(sec, requestedBranchId, defaultBranchId);

  const lockers = (db.lockers ?? []).filter((l) => {
    if (l.tenantId !== sec.tenantId) return false;
    if (!branchFilter) return true;
    return !l.branchId || l.branchId === branchFilter;
  });

  return NextResponse.json({ tenantId: sec.tenantId, lockers });
}

export async function POST(request: Request) {
  const auth = await authorizeRequest(request, "SETTINGS_MODIFY");
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      branchId?: string;
      floor?: number;
      count?: number;
      startNumber?: number;
      prefix?: string;
      rentRupees?: number;
      depositRupees?: number;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }

    const floor = Math.min(20, Math.max(1, Math.floor(Number(body.floor ?? 1))));
    const count = Math.min(100, Math.max(1, Math.floor(Number(body.count ?? 10))));
    const prefix = (body.prefix || "L-").trim().toUpperCase().slice(0, 12) || "L-";
    const rentRupees = Number(body.rentRupees ?? 150);
    const depositRupees = Number(body.depositRupees ?? 200);
    if (!Number.isFinite(rentRupees) || rentRupees < 0 || !Number.isFinite(depositRupees) || depositRupees < 0) {
      return NextResponse.json(
        { error: "Rent and deposit must be valid non-negative rupee amounts." },
        { status: 400 }
      );
    }

    const rentPaise = rupeesToPaise(rentRupees);
    const depositPaise = rupeesToPaise(depositRupees);

    const db = await getDatabase();
    const modBlocked = requireModuleEnabled(db, sec.tenantId, "lockers");
    if (modBlocked) return modBlocked;

    const defaultBranchId = (db.branches ?? []).find(
      (b) => b.tenantId === sec.tenantId && b.isDefault
    )?.id;
    const requestedBranchId =
      body.branchId && body.branchId !== "ALL" ? body.branchId.trim() : undefined;
    const branchId =
      sec.branchAccessMode === "LOCKED" && sec.defaultBranchId
        ? sec.defaultBranchId
        : requestedBranchId || defaultBranchId;

    const existing = (db.lockers ?? []).filter(
      (l) => l.tenantId === sec.tenantId
    );
    const existingCodes = new Set(existing.map((l) => l.lockerCode.toUpperCase()));

    let cursor =
      typeof body.startNumber === "number" && Number.isFinite(body.startNumber) && body.startNumber >= 1
        ? Math.floor(body.startNumber)
        : existing.length + 1;

    const created: Locker[] = [];
    const baseTs = Date.now();
    let guard = 0;

    while (created.length < count && guard < 1000) {
      const code = `${prefix}${String(cursor).padStart(2, "0")}`;
      cursor++;
      guard++;
      if (existingCodes.has(code.toUpperCase())) continue;
      existingCodes.add(code.toUpperCase());

      created.push({
        id: `locker-${sec.tenantId}-${baseTs}-${cursor}`,
        tenantId: sec.tenantId,
        ...(branchId ? { branchId } : {}),
        lockerCode: code,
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
      details: `Generated ${created.length} lockers on Floor ${floor} (${prefix})`,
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
  const auth = await authorizeRequest(request, "LOCKER_MANAGE");
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      lockerId?: string;
      action?: "ASSIGN" | "RELEASE" | "MAINTENANCE" | "REPLACE_KEY" | "UPDATE_PRICING";
      studentId?: string;
      keyStatus?: LockerKeyStatus;
      rentRupees?: number;
      depositRupees?: number;
    } | null;

    if (!body?.lockerId || !body.action) {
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
    if (
      sec.branchAccessMode === "LOCKED" &&
      sec.defaultBranchId &&
      target.branchId &&
      target.branchId !== sec.defaultBranchId
    ) {
      return NextResponse.json({ error: "Forbidden for this branch." }, { status: 403 });
    }

    let updated: Locker = { ...target };

    if (body.action === "ASSIGN") {
      if (target.status !== "AVAILABLE") {
        return NextResponse.json(
          { error: `Locker ${target.lockerCode} is not available.` },
          { status: 409 }
        );
      }
      if (target.keyStatus === "LOST") {
        return NextResponse.json(
          { error: `Locker ${target.lockerCode} key is marked lost. Replace key before assigning.` },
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
      if (
        student.status === "EXITED" ||
        student.status === "INACTIVE" ||
        student.status === "BLOCKED"
      ) {
        return NextResponse.json(
          { error: `Cannot assign locker to ${student.status.toLowerCase()} member ${student.fullName}.` },
          { status: 409 }
        );
      }
      const existingHolder = lockers.find(
        (l) =>
          l.tenantId === sec.tenantId &&
          l.id !== target.id &&
          l.status === "ASSIGNED" &&
          l.assignedStudentId === student.id
      );
      if (existingHolder) {
        return NextResponse.json(
          {
            error: `${student.fullName} already holds locker ${existingHolder.lockerCode}. Release it first.`,
          },
          { status: 409 }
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
      const lostKey = body.keyStatus === "LOST";
      updated = {
        ...target,
        status: lostKey ? "MAINTENANCE" : "AVAILABLE",
        keyStatus: lostKey ? "LOST" : "AT_DESK",
        assignedStudentId: undefined,
        assignedStudentName: undefined,
        assignedAt: undefined,
      };
    } else if (body.action === "REPLACE_KEY") {
      if (target.status === "ASSIGNED") {
        return NextResponse.json(
          { error: "Release assigned locker before replacing key." },
          { status: 409 }
        );
      }
      updated = {
        ...target,
        status: "AVAILABLE",
        keyStatus: "AT_DESK",
      };
    } else if (body.action === "MAINTENANCE") {
      if (target.status === "ASSIGNED") {
        return NextResponse.json(
          { error: "Release assigned locker before marking maintenance." },
          { status: 409 }
        );
      }
      if (target.status === "MAINTENANCE" && target.keyStatus === "LOST") {
        return NextResponse.json(
          { error: "Replace lost key before returning this locker to Available." },
          { status: 409 }
        );
      }
      updated = {
        ...target,
        status: target.status === "MAINTENANCE" ? "AVAILABLE" : "MAINTENANCE",
      };
    } else if (body.action === "UPDATE_PRICING") {
      if (!auth.context.role || !["OWNER", "LIBRARY_OWNER", "MANAGER", "LIBRARY_MANAGER"].includes(auth.context.role)) {
        const settingsAuth = await authorizeRequest(request, "SETTINGS_MODIFY");
        if (!settingsAuth.authorized) {
          return NextResponse.json({ error: settingsAuth.error }, { status: settingsAuth.status });
        }
      }
      const rent =
        typeof body.rentRupees === "number" && Number.isFinite(body.rentRupees) && body.rentRupees >= 0
          ? rupeesToPaise(body.rentRupees)
          : target.rentPaise;
      const deposit =
        typeof body.depositRupees === "number" && Number.isFinite(body.depositRupees) && body.depositRupees >= 0
          ? rupeesToPaise(body.depositRupees)
          : target.depositPaise;
      updated = {
        ...target,
        rentPaise: rent,
        depositPaise: deposit,
      };
    } else {
      return NextResponse.json({ error: "Unsupported locker action." }, { status: 400 });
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

export async function DELETE(request: Request) {
  const auth = await authorizeRequest(request, "SETTINGS_MODIFY");
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;
  const { searchParams } = new URL(request.url);
  const lockerId = searchParams.get("lockerId")?.trim();
  if (!lockerId) {
    return NextResponse.json({ error: "lockerId is required." }, { status: 400 });
  }

  return withRouteMutex(async () => {
    const db = await getDatabase();
    const lockers = db.lockers ?? [];
    const target = lockers.find(
      (l) => l.id === lockerId && l.tenantId === sec.tenantId
    );
    if (!target) {
      return NextResponse.json({ error: "Locker not found." }, { status: 404 });
    }
    if (target.status === "ASSIGNED") {
      return NextResponse.json(
        { error: `Release ${target.lockerCode} before deleting it.` },
        { status: 409 }
      );
    }

    db.lockers = lockers.filter((l) => l.id !== target.id);
    const auditEntry: AuditLog = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "SEAT",
      entityId: target.id,
      details: `Deleted locker ${target.lockerCode} (Floor ${target.floor})`,
      timestamp: new Date().toISOString(),
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({ success: true });
  });
}
