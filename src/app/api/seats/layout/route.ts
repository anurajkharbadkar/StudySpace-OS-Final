import { NextResponse } from "next/server";
import {
  authorizeRequest,
  contextHasPermission,
  type RequestSecurityContext,
} from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  buildBranchBlueprint,
  deriveDefaultRoomLayoutFromSeats,
  generateRoomLayoutByRange,
  type FloorBlueprintInput,
  type NumberingMode,
} from "@/lib/domain/seat-layout";
import { checkSeatQuotaLimit } from "@/lib/domain/subscription-plans";
import { getCashfreeConfig } from "@/lib/domain/cashfree";
import type {
  AuditLog,
  DoorClockPosition,
  RoomLayout,
  Seat,
  SeatZone,
  SeatingType,
  StudySpaceDatabase,
} from "@/types";

const OCCUPYING_MEMBERSHIP_STATUSES = new Set([
  "ACTIVE",
  "EXPIRING",
  "GRACE",
  "PENDING",
]);

function resolveBranchScope(params: {
  db: StudySpaceDatabase;
  sec: RequestSecurityContext;
  requestedBranchId?: string | null;
}):
  | {
      ok: true;
      branchId: string;
      defaultBranchId: string;
      isAllBranches: boolean;
    }
  | { ok: false; status: number; error: string } {
  const tenantBranches = (params.db.branches ?? []).filter(
    (b) => b.tenantId === params.sec.tenantId && b.isActive !== false
  );
  const defaultBranchId =
    tenantBranches.find((b) => b.isDefault)?.id || tenantBranches[0]?.id || "";

  if (
    params.sec.branchAccessMode === "LOCKED" &&
    params.sec.defaultBranchId
  ) {
    if (
      params.requestedBranchId &&
      params.requestedBranchId !== "ALL" &&
      params.requestedBranchId !== params.sec.defaultBranchId
    ) {
      return {
        ok: false,
        status: 403,
        error: "Forbidden: your account is locked to your assigned branch.",
      };
    }
    return {
      ok: true,
      branchId: params.sec.defaultBranchId,
      defaultBranchId,
      isAllBranches: false,
    };
  }

  const reqId = (params.requestedBranchId || "").trim();
  if (reqId === "ALL" || (!reqId && tenantBranches.length === 0)) {
    return {
      ok: true,
      branchId: defaultBranchId,
      defaultBranchId,
      isAllBranches: reqId === "ALL" || tenantBranches.length === 0,
    };
  }

  if (reqId) {
    const matched = tenantBranches.find((b) => b.id === reqId);
    if (!matched && tenantBranches.length > 0) {
      return {
        ok: false,
        status: 403,
        error: "Forbidden or invalid branchId for this tenant.",
      };
    }
    return {
      ok: true,
      branchId: reqId,
      defaultBranchId,
      isAllBranches: false,
    };
  }

  const fallback =
    (params.sec.defaultBranchId &&
    tenantBranches.some((b) => b.id === params.sec.defaultBranchId)
      ? params.sec.defaultBranchId
      : defaultBranchId) || "";

  return {
    ok: true,
    branchId: fallback,
    defaultBranchId,
    isAllBranches: !fallback,
  };
}

function itemMatchesBranch(
  itemBranchId: string | undefined,
  targetBranchId: string,
  defaultBranchId: string,
  isAllBranches: boolean
): boolean {
  if (isAllBranches || !targetBranchId) return true;
  const effective = itemBranchId || defaultBranchId;
  return effective === targetBranchId;
}

function getOccupiedSeatIdsForTenant(
  db: StudySpaceDatabase,
  tenantId: string,
  tenantSeats: Seat[]
): Set<string> {
  const occupied = new Set<string>();
  const seatByCode = new Map(
    tenantSeats.map((s) => [s.seatCode.toUpperCase(), s.id])
  );

  for (const s of tenantSeats) {
    if (s.status === "OCCUPIED" || s.status === "EXPIRING") {
      occupied.add(s.id);
    }
  }

  for (const m of db.memberships ?? []) {
    const mTenantId = (m as { tenantId?: string }).tenantId;
    if (mTenantId && mTenantId !== tenantId) continue;
    const status = String((m as { status?: string }).status ?? "");
    const seatId = (m as { seatId?: string }).seatId;
    if (seatId && OCCUPYING_MEMBERSHIP_STATUSES.has(status)) {
      occupied.add(seatId);
    }
  }

  for (const st of db.students ?? []) {
    if (st.tenantId && st.tenantId !== tenantId) continue;
    const am = st.activeMembership;
    if (am?.seatId && OCCUPYING_MEMBERSHIP_STATUSES.has(String(am.status))) {
      occupied.add(am.seatId);
    }
  }

  for (const sess of db.activeSessions ?? []) {
    if (sess.tenantId && sess.tenantId !== tenantId) continue;
    const sid = seatByCode.get(String(sess.seatCode || "").toUpperCase());
    if (sid) occupied.add(sid);
  }

  return occupied;
}

function getTenantLayoutsAndFloors(
  tenantSeats: Seat[],
  savedLayouts: RoomLayout[],
  tenantId: string,
  branchId?: string
): { layouts: RoomLayout[]; floors: number[] } {
  const floorSet = new Set<number>([1]);
  for (const s of tenantSeats) floorSet.add(s.floor);
  for (const l of savedLayouts) floorSet.add(l.floor);

  const floors = Array.from(floorSet).sort((a, b) => a - b);
  const layouts: RoomLayout[] = [];

  for (const floor of floors) {
    const floorRooms = savedLayouts
      .filter((l) => l.floor === floor)
      .sort(
        (a, b) =>
          (a.displayOrder ?? 0) - (b.displayOrder ?? 0) ||
          a.id.localeCompare(b.id)
      );
    if (floorRooms.length > 0) {
      layouts.push(...floorRooms);
    } else {
      const floorSeats = tenantSeats.filter((s) => s.floor === floor);
      if (floorSeats.length > 0 || floor === 1) {
        const derived = deriveDefaultRoomLayoutFromSeats(
          floorSeats,
          floor,
          tenantId
        );
        layouts.push(branchId ? { ...derived, branchId } : derived);
      }
    }
  }

  return { layouts, floors };
}

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const url = new URL(request.url);
  const requestedBranchId = url.searchParams.get("branchId");

  const db = await getDatabase({ readonly: true });
  const branchScope = resolveBranchScope({
    db,
    sec,
    requestedBranchId,
  });
  if (!branchScope.ok) {
    return NextResponse.json(
      { error: branchScope.error },
      { status: branchScope.status }
    );
  }

  const tenantSeats = db.seats.filter(
    (s) =>
      (!s.tenantId || s.tenantId === sec.tenantId) &&
      s.isActive !== false &&
      itemMatchesBranch(
        s.branchId,
        branchScope.branchId,
        branchScope.defaultBranchId,
        branchScope.isAllBranches
      )
  );
  const savedLayouts = (db.roomLayouts ?? []).filter(
    (l) =>
      l.tenantId === sec.tenantId &&
      itemMatchesBranch(
        l.branchId,
        branchScope.branchId,
        branchScope.defaultBranchId,
        branchScope.isAllBranches
      )
  );

  const { layouts, floors } = getTenantLayoutsAndFloors(
    tenantSeats,
    savedLayouts,
    sec.tenantId,
    branchScope.branchId || undefined
  );

  const occupiedSeatIds = getOccupiedSeatIdsForTenant(
    db,
    sec.tenantId,
    tenantSeats
  );
  const occupiedSeatCountsByRoom: Record<string, number> = {};
  for (const room of layouts) {
    const roomSeatIds = new Set(
      room.cells.filter((c) => c.cellType === "SEAT" && c.seatId).map((c) => c.seatId!)
    );
    let count = 0;
    for (const s of tenantSeats) {
      if ((s.roomId === room.id || roomSeatIds.has(s.id)) && occupiedSeatIds.has(s.id)) {
        count++;
      }
    }
    if (count > 0) {
      occupiedSeatCountsByRoom[room.id] = count;
    }
  }

  return NextResponse.json({
    tenantId: sec.tenantId,
    branchId: branchScope.branchId || null,
    layouts,
    floors,
    seatsCount: tenantSeats.length,
    occupiedRoomIds: Object.keys(occupiedSeatCountsByRoom),
    occupiedSeatCountsByRoom,
    occupiedSeatCodes: tenantSeats
      .filter((s) => occupiedSeatIds.has(s.id))
      .map((s) => s.seatCode),
  });
}

export async function POST(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;

  if (
    !contextHasPermission(sec, "SETTINGS_MODIFY") &&
    !contextHasPermission(sec, "SEAT_LAYOUT_EDIT")
  ) {
    return NextResponse.json(
      { error: "Forbidden: insufficient permissions to modify floor layouts." },
      { status: 403 }
    );
  }

  return withRouteMutex(async () => {
    try {
      const body = (await request.json()) as {
      action?:
        | "APPLY_BLUEPRINT"
        | "GENERATE_RANGE"
        | "SAVE_LAYOUT"
        | "ADD_ROOM"
        | "DELETE_ROOM"
        | "ADD_FLOOR"
        | "DELETE_FLOOR";
      branchId?: string;
      numberingMode?: NumberingMode;
      sequentialPrefix?: string;
      floors?: FloorBlueprintInput[];
      roomId?: string;
      roomName?: string;
      floor?: number;
      rows?: number;
      cols?: number;
      rowStartChar?: string;
      rowCount?: number;
      seatsPerRow?: number;
      aisleAfterCols?: number[];
      zone?: SeatZone;
      seatingType?: SeatingType;
      codePrefix?: string;
      layout?: RoomLayout;
      seatUpdates?: Array<{
        id: string;
        seatCode?: string;
        rowLabel?: string;
        rowIndex?: number;
        colIndex?: number;
        zone?: SeatZone;
        type?: SeatingType;
        isActive?: boolean;
      }>;
      newSeats?: Seat[];
    };

    const db = await getDatabase();
    const branchScope = resolveBranchScope({
      db,
      sec,
      requestedBranchId: body.branchId,
    });
    if (!branchScope.ok) {
      return NextResponse.json(
        { error: branchScope.error },
        { status: branchScope.status }
      );
    }

    const targetBranchId = branchScope.branchId;
    const isScopedSingleBranch = Boolean(targetBranchId) && !branchScope.isAllBranches;

    const tenantLayouts = (db.roomLayouts ?? []).filter(
      (l) =>
        l.tenantId === sec.tenantId &&
        itemMatchesBranch(
          l.branchId,
          targetBranchId,
          branchScope.defaultBranchId,
          branchScope.isAllBranches
        )
    );
    const tenantSeats = db.seats.filter(
      (s) =>
        (!s.tenantId || s.tenantId === sec.tenantId) &&
        s.isActive !== false &&
        itemMatchesBranch(
          s.branchId,
          targetBranchId,
          branchScope.defaultBranchId,
          branchScope.isAllBranches
        )
    );
    const occupiedSeatIds = getOccupiedSeatIdsForTenant(
      db,
      sec.tenantId,
      tenantSeats
    );

    if (body.action === "APPLY_BLUEPRINT") {
      if (!Array.isArray(body.floors) || body.floors.length === 0) {
        return NextResponse.json(
          { error: "At least 1 floor is required to build a library map." },
          { status: 400 }
        );
      }
      if (body.floors.length > 10) {
        return NextResponse.json(
          { error: "Maximum 10 floors per branch are supported in one blueprint." },
          { status: 400 }
        );
      }

      const floorNumSet = new Set<number>();
      for (const fl of body.floors) {
        const fn = Math.floor(Number(fl.floorNumber));
        if (!Number.isFinite(fn) || fn < 1 || fn > 20) {
          return NextResponse.json(
            { error: "Floor numbers must be between 1 and 20." },
            { status: 400 }
          );
        }
        if (floorNumSet.has(fn)) {
          return NextResponse.json(
            { error: `Duplicate floor number ${fn} in blueprint.` },
            { status: 400 }
          );
        }
        floorNumSet.add(fn);
        if (!Array.isArray(fl.rooms) || fl.rooms.length === 0 || fl.rooms.length > 12) {
          return NextResponse.json(
            { error: `Floor ${fn} must contain between 1 and 12 rooms.` },
            { status: 400 }
          );
        }
        for (const rm of fl.rooms) {
          if (!rm.name || !rm.name.trim()) {
            return NextResponse.json(
              { error: `Every room on Floor ${fn} must have a name.` },
              { status: 400 }
            );
          }
          if (rm.sizingMode === "COUNT") {
            const cnt = Number(rm.targetSeatCount ?? 0);
            if (!Number.isFinite(cnt) || cnt < 1 || cnt > 500) {
              return NextResponse.json(
                { error: `Room "${rm.name}" seat count must be between 1 and 500.` },
                { status: 400 }
              );
            }
          } else if (rm.sizingMode === "DIMENSIONS") {
            const rows = Number(rm.rows ?? 0);
            const cols = Number(rm.cols ?? 0);
            if (!Number.isFinite(rows) || rows < 1 || rows > 26 || !Number.isFinite(cols) || cols < 1 || cols > 24) {
              return NextResponse.json(
                { error: `Room "${rm.name}" dimensions must be 1–26 rows and 1–24 columns.` },
                { status: 400 }
              );
            }
          }
        }
      }

      // Guard: every existing room/floor that currently holds occupied seats must remain in payload
      const incomingRoomIds = new Set(
        body.floors.flatMap((fl) =>
          fl.rooms.map((r) => r.roomId).filter((id): id is string => Boolean(id))
        )
      );
      for (const existingLayout of tenantLayouts) {
        const roomSeatIds = new Set(
          existingLayout.cells.filter((c) => c.seatId).map((c) => c.seatId!)
        );
        const occupiedInRoom = tenantSeats.filter(
          (s) =>
            (s.roomId === existingLayout.id || roomSeatIds.has(s.id)) &&
            occupiedSeatIds.has(s.id)
        );
        if (occupiedInRoom.length > 0 && !incomingRoomIds.has(existingLayout.id)) {
          return NextResponse.json(
            {
              error: `Cannot remove "${existingLayout.name}" (Floor ${existingLayout.floor}) while ${occupiedInRoom.length} seat(s) are occupied. Keep it in the blueprint or reassign students first.`,
            },
            { status: 409 }
          );
        }
      }
      // Also guard legacy seats without a saved RoomLayout
      if (tenantLayouts.length === 0) {
        for (const s of tenantSeats) {
          if (occupiedSeatIds.has(s.id) && !floorNumSet.has(s.floor)) {
            return NextResponse.json(
              {
                error: `Floor ${s.floor} has occupied seats and cannot be removed from the blueprint.`,
              },
              { status: 409 }
            );
          }
        }
      }

      const numberingMode: NumberingMode =
        body.numberingMode === "SEQUENTIAL" ? "SEQUENTIAL" : "ROW_COL";

      const sanitizedFloors: FloorBlueprintInput[] = body.floors.map((fl) => ({
        floorNumber: Math.floor(Number(fl.floorNumber)),
        ...(fl.label ? { label: fl.label.trim() } : {}),
        rooms: fl.rooms.map((r) => ({
          ...(r.roomId ? { roomId: r.roomId.trim() } : {}),
          name: r.name.trim(),
          zone: (r.zone || "AC_SILENT").trim(),
          seatingType: r.seatingType === "ROTATIONAL" ? "ROTATIONAL" : "RESERVED",
          sizingMode: r.sizingMode === "DIMENSIONS" ? "DIMENSIONS" : "COUNT",
          ...(r.targetSeatCount !== undefined
            ? { targetSeatCount: Number(r.targetSeatCount) }
            : {}),
          ...(r.rows !== undefined ? { rows: Number(r.rows) } : {}),
          ...(r.cols !== undefined ? { cols: Number(r.cols) } : {}),
          ...(r.aislePreset ? { aislePreset: r.aislePreset } : {}),
          ...(Array.isArray(r.aisleAfterCols)
            ? { aisleAfterCols: r.aisleAfterCols }
            : {}),
          doorPosition:
            r.doorPosition === 12 ||
            r.doorPosition === 3 ||
            r.doorPosition === 6 ||
            r.doorPosition === 9
              ? (r.doorPosition as DoorClockPosition)
              : null,
          includeReceptionDesk: Boolean(r.includeReceptionDesk),
          ...(r.codePrefix ? { codePrefix: r.codePrefix.trim() } : {}),
          preserveExisting: Boolean(r.preserveExisting),
        })),
      }));

      let blueprintResult;
      try {
        blueprintResult = buildBranchBlueprint({
          tenantId: sec.tenantId,
          branchId: targetBranchId,
          floors: sanitizedFloors,
          numberingMode,
          sequentialPrefix: body.sequentialPrefix,
          existingLayouts: tenantLayouts,
          existingSeats: tenantSeats,
          occupiedSeatIds,
        });
      } catch (err) {
        return NextResponse.json(
          {
            error:
              err instanceof Error
                ? err.message
                : "Could not compile library blueprint.",
          },
          { status: 409 }
        );
      }

      // Preserve FK integrity for historical seats referenced by memberships/assignments
      const referencedSeatIds = new Set<string>();
      for (const m of db.memberships ?? []) {
        const sid = (m as { seatId?: string }).seatId;
        if (sid) referencedSeatIds.add(sid);
      }
      for (const sa of db.seatAssignments ?? []) {
        if (sa.seatId) referencedSeatIds.add(sa.seatId);
      }

      const branchLayoutIdSet = new Set(tenantLayouts.map((l) => l.id));
      const newSeatIds = new Set(blueprintResult.seats.map((s) => s.id));
      const newSeatCodesInBranch = new Set(
        blueprintResult.seats.map((s) => s.seatCode.toUpperCase())
      );

      // Keep seats from other tenants/branches; retain referenced deactivated seats (renaming archived code if colliding)
      const archiveStamp = Date.now().toString(36).slice(-4).toUpperCase();
      const keptOtherOrArchivedSeats: Seat[] = [];
      for (const existingSeat of db.seats) {
        const isCurrentTenant = !existingSeat.tenantId || existingSeat.tenantId === sec.tenantId;
        const isCurrentBranch = itemMatchesBranch(
          existingSeat.branchId,
          targetBranchId,
          branchScope.defaultBranchId,
          branchScope.isAllBranches
        );
        if (!isCurrentTenant || !isCurrentBranch) {
          keptOtherOrArchivedSeats.push(existingSeat);
          continue;
        }
        if (newSeatIds.has(existingSeat.id)) {
          // Will be included from blueprintResult.seats
          continue;
        }
        if (referencedSeatIds.has(existingSeat.id)) {
          const upper = existingSeat.seatCode.toUpperCase();
          const archivedCode = newSeatCodesInBranch.has(upper)
            ? `${existingSeat.seatCode}~A${archiveStamp}`
            : existingSeat.seatCode;
          keptOtherOrArchivedSeats.push({
            ...existingSeat,
            seatCode: archivedCode,
            isActive: false,
          });
        }
      }

      const activeOtherTenantSeats = keptOtherOrArchivedSeats.filter(
        (s) => (!s.tenantId || s.tenantId === sec.tenantId) && s.isActive !== false
      ).length;
      const activeNewSeats = blueprintResult.seats.filter((s) => s.isActive !== false).length;
      const tenantRecord = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
      if (
        sec.role !== "PLATFORM_ADMIN" &&
        (tenantRecord?.subscriptionPlan === "BASIC" ||
          getCashfreeConfig().configured ||
          process.env.NODE_ENV !== "test")
      ) {
        const seatQuota = checkSeatQuotaLimit({
          tier: tenantRecord?.subscriptionPlan,
          projectedActiveSeatsCount: activeOtherTenantSeats + activeNewSeats,
        });
        if (!seatQuota.allowed) {
          return NextResponse.json(
            { error: seatQuota.reason, code: "PLAN_QUOTA_EXCEEDED" },
            { status: 402 }
          );
        }
      }

      db.seats = [...keptOtherOrArchivedSeats, ...blueprintResult.seats];

      const keptOtherLayouts = (db.roomLayouts ?? []).filter((l) => {
        if (l.tenantId !== sec.tenantId) return true;
        if (branchLayoutIdSet.has(l.id)) return false;
        return !itemMatchesBranch(
          l.branchId,
          targetBranchId,
          branchScope.defaultBranchId,
          branchScope.isAllBranches
        );
      });
      db.roomLayouts = [...keptOtherLayouts, ...blueprintResult.layouts];

      const totalRooms = blueprintResult.layouts.length;
      const totalFloors = sanitizedFloors.length;
      const totalSeatsCreated = blueprintResult.seats.length;

      db.auditLogs = [
        {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          tenantId: sec.tenantId,
          ...(isScopedSingleBranch ? { branchId: targetBranchId } : {}),
          actorId: sec.userId,
          actorName: sec.userName,
          actorRole: sec.role,
          action: "SETTINGS_UPDATE",
          entityType: "SEAT",
          entityId: targetBranchId || sec.tenantId,
          details: `Built seat map: ${totalFloors} floor(s), ${totalRooms} room(s), ${totalSeatsCreated} seat(s) (${numberingMode})`,
          afterState: {
            branchId: targetBranchId || null,
            floors: totalFloors,
            rooms: totalRooms,
            seatsCount: totalSeatsCreated,
            numberingMode,
          },
          timestamp: new Date().toISOString(),
        },
        ...(db.auditLogs ?? []),
      ];

      await saveDatabase(db);

      const finalFloors = blueprintResult.layouts
        .map((l) => l.floor)
        .filter((v, i, arr) => arr.indexOf(v) === i)
        .sort((a, b) => a - b);

      return NextResponse.json(
        {
          success: true,
          branchId: targetBranchId || null,
          layouts: blueprintResult.layouts,
          seats: blueprintResult.seats,
          floors: finalFloors,
          seatsCount: totalSeatsCreated,
          preservedRoomIds: blueprintResult.preservedRoomIds,
        },
        { status: 201 }
      );
    }

    if (body.action === "ADD_FLOOR") {
      const { floors } = getTenantLayoutsAndFloors(
        tenantSeats,
        tenantLayouts,
        sec.tenantId,
        targetBranchId || undefined
      );
      const nextFloor =
        typeof body.floor === "number" && body.floor > 0
          ? Math.floor(body.floor)
          : (floors.length > 0 ? Math.max(...floors) : 0) + 1;

      if (floors.includes(nextFloor)) {
        return NextResponse.json(
          { error: `Floor ${nextFloor} already exists.` },
          { status: 409 }
        );
      }

      const newRoom: RoomLayout = {
        id: `room-${sec.tenantId}-f${nextFloor}-${Date.now().toString(36)}`,
        tenantId: sec.tenantId,
        ...(isScopedSingleBranch ? { branchId: targetBranchId } : {}),
        name: body.roomName?.trim() || `Floor ${nextFloor} Hall`,
        floor: nextFloor,
        zone: body.zone?.trim() || "AC_SILENT",
        displayOrder: 0,
        rows: Math.max(2, Math.min(20, Number(body.rows ?? 4))),
        cols: Math.max(2, Math.min(24, Number(body.cols ?? 6))),
        cells: [],
        updatedAt: new Date().toISOString(),
      };

      db.roomLayouts = [...(db.roomLayouts ?? []), newRoom];
      db.auditLogs = [
        {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          tenantId: sec.tenantId,
          ...(isScopedSingleBranch ? { branchId: targetBranchId } : {}),
          actorId: sec.userId,
          actorName: sec.userName,
          actorRole: sec.role,
          action: "SETTINGS_UPDATE",
          entityType: "SEAT",
          entityId: newRoom.id,
          details: `Added Floor ${nextFloor} (${newRoom.name})`,
          timestamp: new Date().toISOString(),
        },
        ...(db.auditLogs ?? []),
      ];
      await saveDatabase(db);

      return NextResponse.json(
        { success: true, floor: nextFloor, layout: newRoom },
        { status: 201 }
      );
    }

    if (body.action === "DELETE_FLOOR") {
      const floor = Number(body.floor);
      if (!Number.isFinite(floor) || floor < 1) {
        return NextResponse.json({ error: "Invalid floor number." }, { status: 400 });
      }

      const { floors } = getTenantLayoutsAndFloors(
        tenantSeats,
        tenantLayouts,
        sec.tenantId,
        targetBranchId || undefined
      );
      if (floors.length <= 1) {
        return NextResponse.json(
          { error: "Cannot delete the last remaining floor." },
          { status: 409 }
        );
      }

      const occupiedOnFloor = tenantSeats.filter(
        (s) => s.floor === floor && occupiedSeatIds.has(s.id)
      );
      if (occupiedOnFloor.length > 0) {
        return NextResponse.json(
          {
            error: `Cannot delete Floor ${floor} while ${occupiedOnFloor.length} seat(s) are occupied.`,
          },
          { status: 409 }
        );
      }

      db.seats = db.seats.map((s) =>
        (!s.tenantId || s.tenantId === sec.tenantId) &&
        s.floor === floor &&
        itemMatchesBranch(
          s.branchId,
          targetBranchId,
          branchScope.defaultBranchId,
          branchScope.isAllBranches
        )
          ? { ...s, isActive: false }
          : s
      );
      db.roomLayouts = (db.roomLayouts ?? []).filter(
        (l) =>
          !(
            l.tenantId === sec.tenantId &&
            l.floor === floor &&
            itemMatchesBranch(
              l.branchId,
              targetBranchId,
              branchScope.defaultBranchId,
              branchScope.isAllBranches
            )
          )
      );
      db.auditLogs = [
        {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          tenantId: sec.tenantId,
          ...(isScopedSingleBranch ? { branchId: targetBranchId } : {}),
          actorId: sec.userId,
          actorName: sec.userName,
          actorRole: sec.role,
          action: "SETTINGS_UPDATE",
          entityType: "SEAT",
          entityId: `floor-${floor}`,
          details: `Deleted Floor ${floor}`,
          timestamp: new Date().toISOString(),
        },
        ...(db.auditLogs ?? []),
      ];
      await saveDatabase(db);

      return NextResponse.json({ success: true, deletedFloor: floor });
    }

    if (body.action === "ADD_ROOM") {
      const floor = Number(body.floor ?? 1);
      const roomCountOnFloor = tenantLayouts.filter((l) => l.floor === floor).length;
      const roomId = `room-${sec.tenantId}-f${floor}-${Date.now().toString(36)}`;
      const newRoom: RoomLayout = {
        id: roomId,
        tenantId: sec.tenantId,
        ...(isScopedSingleBranch ? { branchId: targetBranchId } : {}),
        name: body.roomName?.trim() || `Room ${roomCountOnFloor + 1}`,
        floor,
        zone: body.zone?.trim() || "AC_SILENT",
        displayOrder: roomCountOnFloor,
        rows: Math.max(2, Math.min(20, Number(body.rows ?? 4))),
        cols: Math.max(2, Math.min(24, Number(body.cols ?? 6))),
        cells: [],
        updatedAt: new Date().toISOString(),
      };

      const existingFloorLayouts = tenantLayouts.filter((l) => l.floor === floor);
      const materializedDerived =
        existingFloorLayouts.length === 0
          ? [
              {
                ...deriveDefaultRoomLayoutFromSeats(
                  tenantSeats.filter((s) => s.floor === floor),
                  floor,
                  sec.tenantId
                ),
                ...(isScopedSingleBranch ? { branchId: targetBranchId } : {}),
              },
            ]
          : [];

      db.roomLayouts = [...(db.roomLayouts ?? []), ...materializedDerived, newRoom];
      db.auditLogs = [
        {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          tenantId: sec.tenantId,
          ...(isScopedSingleBranch ? { branchId: targetBranchId } : {}),
          actorId: sec.userId,
          actorName: sec.userName,
          actorRole: sec.role,
          action: "SETTINGS_UPDATE",
          entityType: "SEAT",
          entityId: roomId,
          details: `Added room '${newRoom.name}' on Floor ${floor}`,
          timestamp: new Date().toISOString(),
        },
        ...(db.auditLogs ?? []),
      ];
      await saveDatabase(db);

      return NextResponse.json(
        { success: true, layout: newRoom },
        { status: 201 }
      );
    }

    if (body.action === "DELETE_ROOM") {
      const roomId = body.roomId?.trim();
      const floor = Number(body.floor ?? 1);
      if (!roomId) {
        return NextResponse.json({ error: "roomId is required." }, { status: 400 });
      }

      const targetLayout = tenantLayouts.find((l) => l.id === roomId);
      const roomSeatIds = new Set(
        (targetLayout?.cells ?? [])
          .filter((c) => c.seatId)
          .map((c) => c.seatId as string)
      );

      const occupiedInRoom = tenantSeats.filter(
        (s) =>
          (s.roomId === roomId || roomSeatIds.has(s.id)) &&
          occupiedSeatIds.has(s.id)
      );
      if (occupiedInRoom.length > 0) {
        return NextResponse.json(
          {
            error: `Cannot delete room while ${occupiedInRoom.length} seat(s) are occupied.`,
          },
          { status: 409 }
        );
      }

      const remainingOnFloor = tenantLayouts.filter(
        (l) => l.floor === floor && l.id !== roomId
      );
      if (remainingOnFloor.length === 0) {
        return NextResponse.json(
          { error: "Each floor must keep at least 1 room." },
          { status: 409 }
        );
      }

      db.seats = db.seats.map((s) =>
        (!s.tenantId || s.tenantId === sec.tenantId) &&
        (s.roomId === roomId || roomSeatIds.has(s.id))
          ? { ...s, isActive: false }
          : s
      );
      db.roomLayouts = (db.roomLayouts ?? []).filter(
        (l) => !(l.tenantId === sec.tenantId && l.id === roomId)
      );
      db.auditLogs = [
        {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          tenantId: sec.tenantId,
          ...(isScopedSingleBranch ? { branchId: targetBranchId } : {}),
          actorId: sec.userId,
          actorName: sec.userName,
          actorRole: sec.role,
          action: "SETTINGS_UPDATE",
          entityType: "SEAT",
          entityId: roomId,
          details: `Deleted room '${targetLayout?.name || roomId}' from Floor ${floor}`,
          timestamp: new Date().toISOString(),
        },
        ...(db.auditLogs ?? []),
      ];
      await saveDatabase(db);

      return NextResponse.json({ success: true, deletedRoomId: roomId });
    }

    if (body.action === "GENERATE_RANGE") {
      const floor = Number(body.floor ?? 1);
      const targetRoomId = body.roomId?.trim() || `room-${sec.tenantId}-f${floor}`;
      const existingTarget = tenantLayouts.find((l) => l.id === targetRoomId);
      const existingSeatIdsInRoom = new Set(
        (existingTarget?.cells ?? []).filter((c) => c.seatId).map((c) => c.seatId!)
      );

      const floorRoomsCount = tenantLayouts.filter((l) => l.floor === floor).length;
      const isSingleRoomFloor = floorRoomsCount <= 1;

      const occupiedInTarget = tenantSeats.filter(
        (s) =>
          s.floor === floor &&
          (isSingleRoomFloor || s.roomId === targetRoomId || existingSeatIdsInRoom.has(s.id)) &&
          occupiedSeatIds.has(s.id)
      );

      if (occupiedInTarget.length > 0) {
        return NextResponse.json(
          {
            error: `Cannot regenerate room while ${occupiedInTarget.length} seat(s) are occupied. Reassign or vacate occupied seats first.`,
          },
          { status: 409 }
        );
      }

      const generated = generateRoomLayoutByRange({
        tenantId: sec.tenantId,
        roomId: targetRoomId,
        roomName: body.roomName || existingTarget?.name || `Floor ${floor} Study Hall`,
        floor,
        rowStartChar: body.rowStartChar || "A",
        rowCount: Number(body.rowCount ?? 5),
        seatsPerRow: Number(body.seatsPerRow ?? 10),
        aisleAfterCols: body.aisleAfterCols ?? [5],
        zone: body.zone || "AC_SILENT",
        seatingType: body.seatingType || "RESERVED",
        codePrefix: body.codePrefix || "",
      });

      const generatedLayout: RoomLayout = {
        ...generated.layout,
        ...(isScopedSingleBranch ? { branchId: targetBranchId } : {}),
        zone: body.zone || existingTarget?.zone || "AC_SILENT",
      };
      const generatedSeats = generated.seats.map((s) => ({
        ...s,
        ...(isScopedSingleBranch ? { branchId: targetBranchId } : {}),
      }));

      const otherSeats = db.seats.filter((s) => {
        if (s.tenantId && s.tenantId !== sec.tenantId) return true;
        if (
          !itemMatchesBranch(
            s.branchId,
            targetBranchId,
            branchScope.defaultBranchId,
            branchScope.isAllBranches
          )
        ) {
          return true;
        }
        if (s.floor !== floor) return true;
        if (!isSingleRoomFloor) {
          return s.roomId !== targetRoomId && !existingSeatIdsInRoom.has(s.id);
        }
        return false;
      });

      const otherBranchCodes = new Set(
        otherSeats
          .filter(
            (s) =>
              (!s.tenantId || s.tenantId === sec.tenantId) &&
              s.isActive !== false &&
              itemMatchesBranch(
                s.branchId,
                targetBranchId,
                branchScope.defaultBranchId,
                branchScope.isAllBranches
              )
          )
          .map((s) => s.seatCode.toUpperCase())
      );
      const duplicateCode = generatedSeats.find((s) =>
        otherBranchCodes.has(s.seatCode.toUpperCase())
      );

      const tenantRecord = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
      if (
        sec.role !== "PLATFORM_ADMIN" &&
        (tenantRecord?.subscriptionPlan === "BASIC" ||
          getCashfreeConfig().configured ||
          process.env.NODE_ENV !== "test")
      ) {
        const remainingTenantSeats = otherSeats.filter(
          (s) => (!s.tenantId || s.tenantId === sec.tenantId) && s.isActive !== false
        ).length;
        const addedActiveSeats = generatedSeats.filter((s) => s.isActive !== false).length;
        const seatQuota = checkSeatQuotaLimit({
          tier: tenantRecord?.subscriptionPlan,
          projectedActiveSeatsCount: remainingTenantSeats + addedActiveSeats,
        });
        if (!seatQuota.allowed) {
          return NextResponse.json(
            { error: seatQuota.reason, code: "PLAN_QUOTA_EXCEEDED" },
            { status: 402 }
          );
        }
      }
      if (duplicateCode) {
        return NextResponse.json(
          {
            error: `Seat code '${duplicateCode.seatCode}' already exists in another room/floor. Add a prefix such as 'R2-'.`,
          },
          { status: 409 }
        );
      }

      db.seats = [...otherSeats, ...generatedSeats];
      const remainingLayouts = (db.roomLayouts ?? []).filter(
        (l) => !(l.tenantId === sec.tenantId && l.id === generatedLayout.id)
      );
      db.roomLayouts = [...remainingLayouts, generatedLayout];

      const auditEntry: AuditLog = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tenantId: sec.tenantId,
        ...(isScopedSingleBranch ? { branchId: targetBranchId } : {}),
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "SETTINGS_UPDATE",
        entityType: "SEAT",
        entityId: generatedLayout.id,
        details: `Generated ${generatedSeats.length} seats on Floor ${floor} (${generatedLayout.name})`,
        afterState: {
          floor,
          rows: generatedLayout.rows,
          cols: generatedLayout.cols,
          seatsCount: generatedSeats.length,
        },
        timestamp: new Date().toISOString(),
      };
      db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
      await saveDatabase(db);

      return NextResponse.json(
        {
          success: true,
          layout: generatedLayout,
          seats: generatedSeats,
        },
        { status: 201 }
      );
    }

    if (body.action === "SAVE_LAYOUT" && body.layout) {
      const targetLayout: RoomLayout = {
        ...body.layout,
        tenantId: sec.tenantId,
        ...(isScopedSingleBranch
          ? { branchId: body.layout.branchId || targetBranchId }
          : {}),
        updatedAt: new Date().toISOString(),
      };

      const updatesMap = new Map(
        (body.seatUpdates ?? []).map((u) => [u.id, u])
      );

      for (const s of db.seats) {
        const upd = updatesMap.get(s.id);
        if (upd && upd.isActive === false && occupiedSeatIds.has(s.id)) {
          return NextResponse.json(
            {
              error: `Cannot remove or deactivate occupied seat ${s.seatCode}. Reassign the student first.`,
            },
            { status: 409 }
          );
        }
      }

      db.seats = db.seats.map((s) => {
        if (s.tenantId && s.tenantId !== sec.tenantId) return s;
        const upd = updatesMap.get(s.id);
        if (!upd) return s;
        return {
          ...s,
          seatCode: upd.seatCode?.trim().toUpperCase() || s.seatCode,
          rowLabel: upd.rowLabel ?? s.rowLabel,
          rowIndex: upd.rowIndex ?? s.rowIndex,
          colIndex: upd.colIndex ?? s.colIndex,
          zone: upd.zone ?? s.zone,
          type: upd.type ?? s.type,
          isActive: upd.isActive ?? s.isActive,
        };
      });

      if (Array.isArray(body.newSeats) && body.newSeats.length > 0) {
        const existingCodes = new Set(
          db.seats
            .filter(
              (s) =>
                (!s.tenantId || s.tenantId === sec.tenantId) &&
                s.isActive !== false &&
                itemMatchesBranch(
                  s.branchId,
                  targetLayout.branchId || targetBranchId,
                  branchScope.defaultBranchId,
                  branchScope.isAllBranches
                )
            )
            .map((s) => s.seatCode.toUpperCase())
        );
        for (const ns of body.newSeats) {
          if (existingCodes.has(ns.seatCode.toUpperCase())) {
            return NextResponse.json(
              { error: `Duplicate seat code '${ns.seatCode}'.` },
              { status: 409 }
            );
          }
          existingCodes.add(ns.seatCode.toUpperCase());
        }
        db.seats = [
          ...db.seats,
          ...body.newSeats.map((ns) => ({
            ...ns,
            tenantId: sec.tenantId,
            ...(isScopedSingleBranch
              ? { branchId: ns.branchId || targetLayout.branchId || targetBranchId }
              : {}),
            roomId: ns.roomId || targetLayout.id,
          })),
        ];
      }

      const remainingLayouts = (db.roomLayouts ?? []).filter(
        (l) => !(l.tenantId === sec.tenantId && l.id === targetLayout.id)
      );
      db.roomLayouts = [...remainingLayouts, targetLayout];

      const auditEntry: AuditLog = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tenantId: sec.tenantId,
        ...(isScopedSingleBranch ? { branchId: targetBranchId } : {}),
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "SETTINGS_UPDATE",
        entityType: "SEAT",
        entityId: targetLayout.id,
        details: `Updated visual floor layout for ${targetLayout.name} (Floor ${targetLayout.floor})`,
        timestamp: new Date().toISOString(),
      };
      db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
      await saveDatabase(db);

      return NextResponse.json({
        success: true,
        layout: targetLayout,
      });
    }

    return NextResponse.json(
      {
        error:
          "Invalid layout action. Expected APPLY_BLUEPRINT, GENERATE_RANGE, SAVE_LAYOUT, ADD_ROOM, DELETE_ROOM, ADD_FLOOR, or DELETE_FLOOR.",
      },
      { status: 400 }
    );
    } catch (error) {
      return NextResponse.json(
        {
          error:
            error instanceof Error
              ? error.message
              : "Unexpected server error while updating layout.",
        },
        { status: 500 }
      );
    }
  });
}
