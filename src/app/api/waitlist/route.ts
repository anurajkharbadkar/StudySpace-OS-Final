import { NextResponse } from "next/server";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { maskLeadPhone } from "@/lib/domain/student-leads";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import {
  ensureFullDayShiftForTenant,
  isShiftsEnabled,
} from "@/lib/domain/tenant-meta";
import { normalizeIndianPhone } from "@/lib/domain/bulk-import";
import type { AuditLog, SeatZone, WaitlistEntry, WaitlistStatus } from "@/types";

const VALID_WAITLIST_STATUSES: WaitlistStatus[] = [
  "WAITING",
  "OFFERED",
  "CONVERTED",
  "CANCELLED",
];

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
  const statusFilter = searchParams.get("status")?.trim().toUpperCase() || null;

  const db = await getDatabase({ readonly: true });
  const modBlocked = requireModuleEnabled(db, sec.tenantId, "waitlist");
  if (modBlocked) return modBlocked;

  const shiftsEnabled = isShiftsEnabled(db, sec.tenantId);
  const branchFilter =
    sec.branchAccessMode === "LOCKED" && sec.defaultBranchId
      ? sec.defaultBranchId
      : requestedBranchId && requestedBranchId !== "ALL"
      ? requestedBranchId
      : null;

  const canUnmask = contextHasPermission(sec, "STUDENT_PII_UNMASK");
  const rawEntries = (db.waitlist ?? []).filter((w) => {
    if (w.tenantId !== sec.tenantId) return false;
    if (branchFilter && w.branchId && w.branchId !== branchFilter) return false;
    if (statusFilter && statusFilter !== "ALL" && w.status !== statusFilter) return false;
    return true;
  });
  const entries = canUnmask
    ? rawEntries
    : rawEntries.map((w) => ({
        ...w,
        phone: w.phone ? maskLeadPhone(w.phone) : "",
      }));

  return NextResponse.json({
    tenantId: sec.tenantId,
    shiftsEnabled,
    waitlist: entries,
  });
}

export async function POST(request: Request) {
  const auth = await authorizeRequest(request, ["LOCKER_MANAGE", "ADMISSION_CREATE"]);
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
      studentName?: string;
      phone?: string;
      preferredShiftId?: string;
      preferredFloor?: number;
      preferredZone?: SeatZone;
      notes?: string;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }

    const studentName = body.studentName?.trim();
    const normalizedPhone = normalizeIndianPhone(body.phone || "");

    if (!studentName || studentName.length < 2 || !/^[6-9]\d{9}$/.test(normalizedPhone)) {
      return NextResponse.json(
        { error: "Valid student name and 10-digit Indian mobile are required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const modBlocked = requireModuleEnabled(db, sec.tenantId, "waitlist");
    if (modBlocked) return modBlocked;

    const defaultBranchId = (db.branches ?? []).find(
      (b) => b.tenantId === sec.tenantId && b.isDefault
    )?.id;
    const branchId =
      sec.branchAccessMode === "LOCKED" && sec.defaultBranchId
        ? sec.defaultBranchId
        : body.branchId && body.branchId !== "ALL"
        ? body.branchId.trim()
        : defaultBranchId;

    const shiftsEnabled = isShiftsEnabled(db, sec.tenantId);
    const preferredShiftId = shiftsEnabled
      ? body.preferredShiftId?.trim() ||
        db.shifts.find((s) => (s.tenantId || "") === sec.tenantId)?.id ||
        db.shifts[0]?.id ||
        ""
      : body.preferredShiftId?.trim() ||
        ensureFullDayShiftForTenant(db, sec.tenantId).id;
    if (!preferredShiftId) {
      return NextResponse.json(
        { error: "Preferred shift is required." },
        { status: 400 }
      );
    }

    const waitlist = db.waitlist ?? [];
    const duplicate = waitlist.find(
      (w) =>
        w.tenantId === sec.tenantId &&
        normalizeIndianPhone(w.phone) === normalizedPhone &&
        w.preferredShiftId === preferredShiftId &&
        (w.status === "WAITING" || w.status === "OFFERED")
    );
    if (duplicate) {
      return NextResponse.json(
        { error: "This student is already on the waitlist for this shift." },
        { status: 409 }
      );
    }

    const preferredFloor =
      typeof body.preferredFloor === "number" && Number.isFinite(body.preferredFloor) && body.preferredFloor >= 1
        ? Math.floor(body.preferredFloor)
        : undefined;

    const entry: WaitlistEntry = {
      id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: sec.tenantId,
      ...(branchId ? { branchId } : {}),
      studentName,
      phone: `+91 ${normalizedPhone.slice(0, 5)} ${normalizedPhone.slice(5)}`,
      preferredShiftId,
      ...(preferredFloor ? { preferredFloor } : {}),
      ...(body.preferredZone ? { preferredZone: body.preferredZone } : {}),
      status: "WAITING",
      ...(body.notes?.trim() ? { notes: body.notes.trim().slice(0, 400) } : {}),
      createdAt: new Date().toISOString(),
    };

    db.waitlist = [entry, ...waitlist];
    await saveDatabase(db);

    return NextResponse.json({ success: true, entry }, { status: 201 });
  });
}

export async function PATCH(request: Request) {
  const auth = await authorizeRequest(request, ["LOCKER_MANAGE", "ADMISSION_CREATE"]);
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      id?: string;
      status?: WaitlistStatus;
      preferredShiftId?: string;
      preferredFloor?: number | null;
      preferredZone?: SeatZone | null;
      notes?: string;
    } | null;

    if (!body?.id) {
      return NextResponse.json(
        { error: "Waitlist id is required." },
        { status: 400 }
      );
    }

    if (body.status && !VALID_WAITLIST_STATUSES.includes(body.status)) {
      return NextResponse.json(
        { error: "Invalid waitlist status." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const modBlocked = requireModuleEnabled(db, sec.tenantId, "waitlist");
    if (modBlocked) return modBlocked;

    const waitlist = db.waitlist ?? [];
    const idx = waitlist.findIndex(
      (w) => w.id === body.id && w.tenantId === sec.tenantId
    );

    if (idx === -1) {
      return NextResponse.json(
        { error: "Waitlist entry not found." },
        { status: 404 }
      );
    }

    const current = waitlist[idx];
    if (
      sec.branchAccessMode === "LOCKED" &&
      sec.defaultBranchId &&
      current.branchId &&
      current.branchId !== sec.defaultBranchId
    ) {
      return NextResponse.json({ error: "Forbidden for this branch." }, { status: 403 });
    }

    const nextStatus = body.status ?? current.status;
    const updated: WaitlistEntry = {
      ...current,
      status: nextStatus,
      ...(body.preferredShiftId ? { preferredShiftId: body.preferredShiftId.trim() } : {}),
      ...(body.preferredFloor !== undefined
        ? {
            preferredFloor:
              body.preferredFloor && body.preferredFloor >= 1
                ? Math.floor(body.preferredFloor)
                : undefined,
          }
        : {}),
      ...(body.preferredZone !== undefined
        ? { preferredZone: body.preferredZone || undefined }
        : {}),
      ...(body.notes !== undefined ? { notes: body.notes.trim().slice(0, 400) } : {}),
      offeredAt:
        nextStatus === "OFFERED"
          ? new Date().toISOString()
          : nextStatus === "WAITING"
          ? undefined
          : current.offeredAt,
    };

    waitlist[idx] = updated;
    db.waitlist = waitlist;

    const auditEntry: AuditLog = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "STUDENT",
      entityId: updated.id,
      details: `Waitlist entry ${updated.studentName} updated (${updated.status})`,
      timestamp: new Date().toISOString(),
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({ success: true, entry: updated });
  });
}

export async function DELETE(request: Request) {
  const auth = await authorizeRequest(request, ["LOCKER_MANAGE", "ADMISSION_CREATE"]);
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Waitlist id is required." }, { status: 400 });
  }

  return withRouteMutex(async () => {
    const db = await getDatabase();
    const modBlocked = requireModuleEnabled(db, sec.tenantId, "waitlist");
    if (modBlocked) return modBlocked;

    const waitlist = db.waitlist ?? [];
    const target = waitlist.find(
      (w) => w.id === id && w.tenantId === sec.tenantId
    );
    if (!target) {
      return NextResponse.json(
        { error: "Waitlist entry not found." },
        { status: 404 }
      );
    }

    db.waitlist = waitlist.filter((w) => w.id !== target.id);
    const auditEntry: AuditLog = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "STUDENT",
      entityId: target.id,
      details: `Removed waitlist entry for ${target.studentName}`,
      timestamp: new Date().toISOString(),
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({ success: true });
  });
}
