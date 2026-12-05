import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { normalizeIndianPhone } from "@/lib/domain/bulk-import";
import type { AuditLog, SeatZone, WaitlistEntry, WaitlistStatus } from "@/types";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;

  const db = await getDatabase();
  const entries = (db.waitlist ?? []).filter(
    (w) => w.tenantId === sec.tenantId
  );
  return NextResponse.json({ tenantId: sec.tenantId, waitlist: entries });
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
    const body = (await request.json()) as {
      studentName?: string;
      phone?: string;
      preferredShiftId?: string;
      preferredFloor?: number;
      preferredZone?: SeatZone;
      notes?: string;
    };

    const studentName = body.studentName?.trim();
    const normalizedPhone = normalizeIndianPhone(body.phone || "");

    if (!studentName || !/^[6-9]\d{9}$/.test(normalizedPhone)) {
      return NextResponse.json(
        { error: "Valid student name and 10-digit Indian mobile are required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const preferredShiftId =
      body.preferredShiftId?.trim() ||
      db.shifts.find((s) => (s.tenantId || "") === sec.tenantId)?.id ||
      db.shifts[0]?.id ||
      "";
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

    const entry: WaitlistEntry = {
      id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: sec.tenantId,
      studentName,
      phone: `+91 ${normalizedPhone.slice(0, 5)} ${normalizedPhone.slice(5)}`,
      preferredShiftId,
      preferredFloor: body.preferredFloor,
      preferredZone: body.preferredZone,
      status: "WAITING",
      notes: body.notes?.trim(),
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
    const body = (await request.json()) as {
      id?: string;
      status?: WaitlistStatus;
    };

    if (!body.id || !body.status) {
      return NextResponse.json(
        { error: "Waitlist id and status are required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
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

    const updated: WaitlistEntry = {
      ...waitlist[idx],
      status: body.status,
      offeredAt:
        body.status === "OFFERED"
          ? new Date().toISOString()
          : waitlist[idx].offeredAt,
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
      details: `Waitlist entry ${updated.studentName} marked ${updated.status}`,
      timestamp: new Date().toISOString(),
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({ success: true, entry: updated });
  });
}
