import { NextResponse } from "next/server";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest } from "@/lib/auth";
import {
  createSeatHoldRecord,
  isSeatHeldForShift,
  pruneExpiredHolds,
} from "@/lib/domain/seat-holds";
import {
  ensureFullDayShiftForTenant,
  getTenantExtensionMeta,
  isShiftsEnabled,
  setTenantExtensionMeta,
} from "@/lib/domain/tenant-meta";

export async function POST(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      seatId?: string;
      shiftId?: string;
      holderRef?: string;
    } | null;

    const db = await getDatabase();
    const shiftsEnabled = isShiftsEnabled(db, sec.tenantId);
    const resolvedShiftId = shiftsEnabled
      ? body?.shiftId
      : body?.shiftId || ensureFullDayShiftForTenant(db, sec.tenantId).id;

    if (!body?.seatId || !resolvedShiftId) {
      return NextResponse.json(
        { success: false, error: "seatId and shiftId are required." },
        { status: 400 }
      );
    }

    const branch =
      (db.branches || []).find((b) => b.tenantId === sec.tenantId && b.isDefault) ||
      (db.branches || []).find((b) => b.tenantId === sec.tenantId);
    const holdMinutes = branch?.seatHoldMinutes ?? 10;
    const holderRef = body.holderRef?.trim() || sec.userId;

    const meta = getTenantExtensionMeta(db, sec.tenantId);
    const existing = isSeatHeldForShift(
      meta.seatHolds || [],
      body.seatId,
      resolvedShiftId,
      holderRef
    );
    if (existing) {
      return NextResponse.json(
        {
          success: false,
          error: `Seat is temporarily held until ${existing.expiresAt}.`,
          hold: existing,
        },
        { status: 409 }
      );
    }

    const hold = createSeatHoldRecord({
      tenantId: sec.tenantId,
      seatId: body.seatId,
      shiftId: resolvedShiftId,
      holderRef,
      holdMinutes,
    });

    setTenantExtensionMeta(db, sec.tenantId, (prev) => ({
      ...prev,
      seatHolds: [
        ...pruneExpiredHolds(prev.seatHolds || []).filter(
          (h) => !(h.seatId === body.seatId && h.shiftId === resolvedShiftId)
        ),
        hold,
      ],
    }));
    await saveDatabase(db);

    return NextResponse.json({ success: true, hold }, { status: 201 });
  });
}

export async function DELETE(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const url = new URL(request.url);
  const holdId = url.searchParams.get("holdId") || "";

  return withRouteMutex(async () => {
    const db = await getDatabase();
    setTenantExtensionMeta(db, sec.tenantId, (prev) => ({
      ...prev,
      seatHolds: pruneExpiredHolds(prev.seatHolds || []).filter((h) => h.id !== holdId),
    }));
    await saveDatabase(db);
    return NextResponse.json({ success: true });
  });
}
