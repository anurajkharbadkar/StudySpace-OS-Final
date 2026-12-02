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

  const floors = Array.from(new Set(tenantSeats.map((s) => s.floor))).sort(
    (a, b) => a - b
  );
  const layouts: RoomLayout[] = floors.map((floor) => {
    const existing = savedLayouts.find((l) => l.floor === floor);
    if (existing) return existing;
    return deriveDefaultRoomLayoutFromSeats(
      tenantSeats.filter((s) => s.floor === floor),
      floor,
      sec.tenantId
    );
  });

  return NextResponse.json({
    tenantId: sec.tenantId,
    layouts,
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
    const body = (await request.json()) as {
      action?: "GENERATE_RANGE" | "SAVE_LAYOUT";
      roomName?: string;
      floor?: number;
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
        zone?: SeatZone;
        type?: SeatingType;
        isActive?: boolean;
      }>;
      newSeats?: Seat[];
    };

    const db = await getDatabase();

    if (body.action === "GENERATE_RANGE") {
      const floor = Number(body.floor ?? 1);
      const occupiedOnFloor = db.seats.filter(
        (s) =>
          (!s.tenantId || s.tenantId === sec.tenantId) &&
          s.floor === floor &&
          s.isActive !== false &&
          (s.status === "OCCUPIED" || s.status === "EXPIRING")
      );

      if (occupiedOnFloor.length > 0) {
        return NextResponse.json(
          {
            error: `Cannot regenerate Floor ${floor} while ${occupiedOnFloor.length} seat(s) are occupied. Reassign or vacate occupied seats first.`,
          },
          { status: 409 }
        );
      }

      const generated = generateRoomLayoutByRange({
        tenantId: sec.tenantId,
        roomName: body.roomName || `Floor ${floor} Study Hall`,
        floor,
        rowStartChar: body.rowStartChar || "A",
        rowCount: Number(body.rowCount ?? 5),
        seatsPerRow: Number(body.seatsPerRow ?? 10),
        aisleAfterCols: body.aisleAfterCols ?? [5],
        zone: body.zone || "AC_SILENT",
        seatingType: body.seatingType || "DEDICATED",
        codePrefix: body.codePrefix || "",
      });

      // Keep seats from other tenants & other floors; soft-deactivate old unoccupied seats on this floor
      const otherSeats = db.seats.filter(
        (s) =>
          (s.tenantId && s.tenantId !== sec.tenantId) || s.floor !== floor
      );

      // Ensure no duplicate seatCode across other floors of same tenant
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
            error: `Seat code '${duplicateCode.seatCode}' already exists on another floor. Add a prefix such as 'F${floor}-'.`,
          },
          { status: 409 }
        );
      }

      db.seats = [...otherSeats, ...generated.seats];
      const remainingLayouts = (db.roomLayouts ?? []).filter(
        (l) => !(l.tenantId === sec.tenantId && l.floor === floor)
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

      // Guard against deactivating occupied seats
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
          ...body.newSeats.map((ns) => ({ ...ns, tenantId: sec.tenantId })),
        ];
      }

      const remainingLayouts = (db.roomLayouts ?? []).filter(
        (l) => !(l.tenantId === sec.tenantId && l.floor === targetLayout.floor)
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
      { error: "Invalid layout action. Expected GENERATE_RANGE or SAVE_LAYOUT." },
      { status: 400 }
    );
  });
}
