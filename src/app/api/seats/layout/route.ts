import { NextResponse } from "next/server";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  deriveDefaultRoomLayoutFromSeats,
  generateRoomLayoutByRange,
} from "@/lib/domain/seat-layout";
import type {
  AuditLog,
  RoomLayout,
  Seat,
  SeatZone,
  SeatingType,
} from "@/types";

function getTenantLayoutsAndFloors(
  tenantSeats: Seat[],
  savedLayouts: RoomLayout[],
  tenantId: string
): { layouts: RoomLayout[]; floors: number[] } {
  const floorSet = new Set<number>([1]);
  for (const s of tenantSeats) floorSet.add(s.floor);
  for (const l of savedLayouts) floorSet.add(l.floor);

  const floors = Array.from(floorSet).sort((a, b) => a - b);
  const layouts: RoomLayout[] = [];

  for (const floor of floors) {
    const floorRooms = savedLayouts.filter((l) => l.floor === floor);
    if (floorRooms.length > 0) {
      layouts.push(...floorRooms);
    } else {
      const floorSeats = tenantSeats.filter((s) => s.floor === floor);
      if (floorSeats.length > 0 || floor === 1) {
        layouts.push(
          deriveDefaultRoomLayoutFromSeats(floorSeats, floor, tenantId)
        );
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

  const db = await getDatabase();
  const tenantSeats = db.seats.filter(
    (s) => (!s.tenantId || s.tenantId === sec.tenantId) && s.isActive !== false
  );
  const savedLayouts = (db.roomLayouts ?? []).filter(
    (l) => l.tenantId === sec.tenantId
  );

  const { layouts, floors } = getTenantLayoutsAndFloors(
    tenantSeats,
    savedLayouts,
    sec.tenantId
  );

  return NextResponse.json({
    tenantId: sec.tenantId,
    layouts,
    floors,
    seatsCount: tenantSeats.length,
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
        | "GENERATE_RANGE"
        | "SAVE_LAYOUT"
        | "ADD_ROOM"
        | "DELETE_ROOM"
        | "ADD_FLOOR"
        | "DELETE_FLOOR";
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
    const tenantLayouts = (db.roomLayouts ?? []).filter(
      (l) => l.tenantId === sec.tenantId
    );
    const tenantSeats = db.seats.filter(
      (s) => (!s.tenantId || s.tenantId === sec.tenantId) && s.isActive !== false
    );

    if (body.action === "ADD_FLOOR") {
      const { floors } = getTenantLayoutsAndFloors(
        tenantSeats,
        tenantLayouts,
        sec.tenantId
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
        name: body.roomName?.trim() || `Floor ${nextFloor} Hall`,
        floor: nextFloor,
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
        sec.tenantId
      );
      if (floors.length <= 1) {
        return NextResponse.json(
          { error: "Cannot delete the last remaining floor." },
          { status: 409 }
        );
      }

      const occupiedOnFloor = tenantSeats.filter(
        (s) => s.floor === floor && (s.status === "OCCUPIED" || s.status === "EXPIRING")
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
        (!s.tenantId || s.tenantId === sec.tenantId) && s.floor === floor
          ? { ...s, isActive: false }
          : s
      );
      db.roomLayouts = (db.roomLayouts ?? []).filter(
        (l) => !(l.tenantId === sec.tenantId && l.floor === floor)
      );
      db.auditLogs = [
        {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          tenantId: sec.tenantId,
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
        name: body.roomName?.trim() || `Room ${roomCountOnFloor + 1}`,
        floor,
        rows: Math.max(2, Math.min(20, Number(body.rows ?? 4))),
        cols: Math.max(2, Math.min(24, Number(body.cols ?? 6))),
        cells: [],
        updatedAt: new Date().toISOString(),
      };

      // If this floor previously only had a derived layout, materialize it too so we don't lose its seats
      const existingFloorLayouts = tenantLayouts.filter((l) => l.floor === floor);
      const materializedDerived =
        existingFloorLayouts.length === 0
          ? [
              deriveDefaultRoomLayoutFromSeats(
                tenantSeats.filter((s) => s.floor === floor),
                floor,
                sec.tenantId
              ),
            ]
          : [];

      db.roomLayouts = [...(db.roomLayouts ?? []), ...materializedDerived, newRoom];
      db.auditLogs = [
        {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          tenantId: sec.tenantId,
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
          (s.status === "OCCUPIED" || s.status === "EXPIRING")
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

      const occupiedInTarget = db.seats.filter(
        (s) =>
          (!s.tenantId || s.tenantId === sec.tenantId) &&
          s.floor === floor &&
          s.isActive !== false &&
          (isSingleRoomFloor || s.roomId === targetRoomId || existingSeatIdsInRoom.has(s.id)) &&
          (s.status === "OCCUPIED" || s.status === "EXPIRING")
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
        seatingType: body.seatingType || "DEDICATED",
        codePrefix: body.codePrefix || "",
      });

      const otherSeats = db.seats.filter((s) => {
        if (s.tenantId && s.tenantId !== sec.tenantId) return true;
        if (s.floor !== floor) return true;
        if (!isSingleRoomFloor) {
          return s.roomId !== targetRoomId && !existingSeatIdsInRoom.has(s.id);
        }
        return false;
      });

      const otherTenantCodes = new Set(
        otherSeats
          .filter((s) => (!s.tenantId || s.tenantId === sec.tenantId) && s.isActive !== false)
          .map((s) => s.seatCode.toUpperCase())
      );
      const duplicateCode = generated.seats.find((s) =>
        otherTenantCodes.has(s.seatCode.toUpperCase())
      );
      if (duplicateCode) {
        return NextResponse.json(
          {
            error: `Seat code '${duplicateCode.seatCode}' already exists in another room/floor. Add a prefix such as 'R2-'.`,
          },
          { status: 409 }
        );
      }

      db.seats = [...otherSeats, ...generated.seats];
      const remainingLayouts = (db.roomLayouts ?? []).filter(
        (l) => !(l.tenantId === sec.tenantId && l.id === generated.layout.id)
      );
      db.roomLayouts = [...remainingLayouts, generated.layout];

      const auditEntry: AuditLog = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "SETTINGS_UPDATE",
        entityType: "SEAT",
        entityId: generated.layout.id,
        details: `Generated ${generated.seats.length} seats on Floor ${floor} (${generated.layout.name})`,
        afterState: {
          floor,
          rows: generated.layout.rows,
          cols: generated.layout.cols,
          seatsCount: generated.seats.length,
        },
        timestamp: new Date().toISOString(),
      };
      db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
      await saveDatabase(db);

      return NextResponse.json(
        {
          success: true,
          layout: generated.layout,
          seats: generated.seats,
        },
        { status: 201 }
      );
    }

    if (body.action === "SAVE_LAYOUT" && body.layout) {
      const targetLayout: RoomLayout = {
        ...body.layout,
        tenantId: sec.tenantId,
        updatedAt: new Date().toISOString(),
      };

      const updatesMap = new Map(
        (body.seatUpdates ?? []).map((u) => [u.id, u])
      );

      for (const s of db.seats) {
        const upd = updatesMap.get(s.id);
        if (
          upd &&
          upd.isActive === false &&
          (s.status === "OCCUPIED" || s.status === "EXPIRING")
        ) {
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
            .filter((s) => (!s.tenantId || s.tenantId === sec.tenantId) && s.isActive !== false)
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
          "Invalid layout action. Expected GENERATE_RANGE, SAVE_LAYOUT, ADD_ROOM, DELETE_ROOM, ADD_FLOOR, or DELETE_FLOOR.",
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
