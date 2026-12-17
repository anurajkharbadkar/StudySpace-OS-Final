import { describe, it, expect, beforeEach } from "vitest";
import {
  buildBranchBlueprint,
  calculateGridFromSeatCount,
  generateRoomLayoutByRange,
  deriveSeatCodeFromRowCol,
  deriveRoomSeatAssignments,
} from "@/lib/domain/seat-layout";
import { GET as getLayouts, POST as postLayout } from "@/app/api/seats/layout/route";
import { resetDatabase, getDatabase } from "@/lib/db";

describe("Configurable BookMyShow-Style Seat Map & Layout Designer", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("generates a 2D row/column RoomLayout with aisles by range", () => {
    const res = generateRoomLayoutByRange({
      tenantId: "tenant-apex",
      roomName: "Hall A",
      floor: 1,
      rowStartChar: "A",
      rowCount: 4,
      seatsPerRow: 6,
      aisleAfterCols: [3],
      zone: "AC_SILENT",
      seatingType: "DEDICATED",
    });

    expect(res.seats.length).toBe(24);
    expect(res.layout.rows).toBe(4);
    expect(res.layout.cols).toBe(7); // 6 seats + 1 aisle column
    expect(res.seats[0].seatCode).toBe("A-01");
    expect(res.seats[23].seatCode).toBe("D-06");
    expect(res.layout.cells.filter((c) => c.cellType === "AISLE").length).toBe(4);
  });

  it("enforces RBAC (403 for receptionist) and blocks regenerating a floor with occupied seats (409)", async () => {
    const recpRes = await postLayout(
      new Request("http://localhost/api/seats/layout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({ action: "GENERATE_RANGE", floor: 1 }),
      })
    );
    expect(recpRes.status).toBe(403);

    // Floor 1 has occupied seats in initial seed -> must return 409 Conflict
    const conflictRes = await postLayout(
      new Request("http://localhost/api/seats/layout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          action: "GENERATE_RANGE",
          floor: 1,
          rowCount: 3,
          seatsPerRow: 6,
        }),
      })
    );
    expect(conflictRes.status).toBe(409);
  });

  it("generates a new floor layout on an unoccupied floor and persists via GET /api/seats/layout", async () => {
    const createRes = await postLayout(
      new Request("http://localhost/api/seats/layout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          action: "GENERATE_RANGE",
          roomName: "Floor 3 Women-Only Wing",
          floor: 3,
          rowStartChar: "W",
          rowCount: 3,
          seatsPerRow: 6,
          aisleAfterCols: [3],
          zone: "WOMEN_ONLY",
          seatingType: "DEDICATED",
          codePrefix: "F3-",
        }),
      })
    );
    expect(createRes.status).toBe(201);

    const getRes = await getLayouts(
      new Request("http://localhost/api/seats/layout", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "LIBRARY_OWNER" },
      })
    );
    expect(getRes.status).toBe(200);
    const body = (await getRes.json()) as {
      layouts: Array<{ floor: number; name: string; cols: number }>;
    };
    const f3 = body.layouts.find((l) => l.floor === 3);
    expect(f3).toBeDefined();
    expect(f3?.name).toBe("Floor 3 Women-Only Wing");
    expect(f3?.cols).toBe(7);

    const db = await getDatabase();
    expect(
      db.seats.filter((s) => s.floor === 3 && s.zone === "WOMEN_ONLY").length
    ).toBe(18);
  });

  it("saves drag-and-dropped seat coordinates and landmarks via SAVE_LAYOUT", async () => {
    const res = await postLayout(
      new Request("http://localhost/api/seats/layout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          action: "SAVE_LAYOUT",
          layout: {
            id: "room-tenant-apex-f1",
            tenantId: "tenant-apex",
            name: "Custom Dragged Floor 1",
            floor: 1,
            rows: 8,
            cols: 12,
            cells: [
              { row: 0, col: 0, cellType: "DOOR", label: "Door" },
              { row: 2, col: 7, cellType: "SEAT", seatId: "seat-1" },
            ],
            updatedAt: new Date().toISOString(),
          },
        }),
      })
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      layout: { rows: number; cols: number; cells: Array<{ row: number; col: number; cellType: string }> };
    };
    expect(body.layout.rows).toBe(8);
    expect(body.layout.cols).toBe(12);
    expect(body.layout.cells.some((c) => c.row === 2 && c.col === 7 && c.cellType === "SEAT")).toBe(true);
  });

  it("auto-derives seat codes deterministically from row and column", () => {
    expect(deriveSeatCodeFromRowCol({ row: 0, seatOrderInRow: 1, floor: 1 })).toEqual({
      seatCode: "A-01",
      rowLabel: "A",
    });
    expect(
      deriveSeatCodeFromRowCol({ row: 1, seatOrderInRow: 5, floor: 2, roomIndexOnFloor: 2 })
    ).toEqual({
      seatCode: "F2R2-B-05",
      rowLabel: "B",
    });

    const map = deriveRoomSeatAssignments(
      {
        id: "room-1",
        tenantId: "tenant-apex",
        name: "Hall",
        floor: 1,
        rows: 2,
        cols: 4,
        cells: [
          { row: 0, col: 0, cellType: "SEAT", seatId: "s1" },
          { row: 0, col: 1, cellType: "AISLE", label: "Aisle" },
          { row: 0, col: 2, cellType: "SEAT", seatId: "s2" },
          { row: 1, col: 0, cellType: "SEAT", seatId: "s3" },
        ],
        updatedAt: new Date().toISOString(),
      },
      1,
      1
    );

    expect(map.get("s1")?.seatCode).toBe("A-01");
    expect(map.get("s2")?.seatCode).toBe("A-02");
    expect(map.get("s3")?.seatCode).toBe("B-01");
  });

  it("auto-computes clean grid dimensions from seat count with aisle presets", () => {
    const p1 = calculateGridFromSeatCount(40, "CENTER");
    expect(p1.rows * p1.seatsPerRow).toBeGreaterThanOrEqual(40);
    expect(p1.aisleAfterCols.length).toBe(1);
    expect(p1.seatsPerRow).toBe(8);
    expect(p1.rows).toBe(5);

    const p2 = calculateGridFromSeatCount(75, "DOUBLE");
    expect(p2.rows * p2.seatsPerRow).toBeGreaterThanOrEqual(75);
    expect(p2.aisleAfterCols.length).toBe(2);

    const p3 = calculateGridFromSeatCount(5, "NONE");
    expect(p3.rows).toBe(2);
    expect(p3.seatsPerRow).toBe(3);
    expect(p3.aisleAfterCols).toEqual([]);
  });

  it("compiles multi-floor multi-room branch blueprint with ROW_COL or SEQUENTIAL codes and safe expansion", () => {
    const rowColPlan = buildBranchBlueprint({
      tenantId: "tenant-apex",
      branchId: "branch-main",
      numberingMode: "ROW_COL",
      floors: [
        {
          floorNumber: 1,
          rooms: [
            {
              name: "Silent Hall",
              zone: "AC_SILENT",
              seatingType: "DEDICATED",
              sizingMode: "COUNT",
              targetSeatCount: 15,
              aislePreset: "CENTER",
              doorPosition: 6,
              includeReceptionDesk: true,
            },
            {
              name: "Floating Wing",
              zone: "NON_AC",
              seatingType: "FLEXIBLE",
              sizingMode: "DIMENSIONS",
              rows: 2,
              cols: 4,
              aislePreset: "NONE",
            },
          ],
        },
        {
          floorNumber: 2,
          rooms: [
            {
              name: "Upper Pods",
              zone: "PREMIUM_CUBICLE",
              seatingType: "DEDICATED",
              sizingMode: "COUNT",
              targetSeatCount: 10,
              aislePreset: "NONE",
            },
          ],
        },
      ],
      stamp: "test",
    });

    expect(rowColPlan.layouts).toHaveLength(3);
    // Exact seat counts (no phantom extra seats for 15!)
    expect(rowColPlan.seats).toHaveLength(15 + 8 + 10);
    expect(rowColPlan.seats[0].seatCode).toBe("A-01");
    expect(rowColPlan.seats.some((s) => s.seatCode === "R2-A-01")).toBe(true);
    expect(rowColPlan.seats.some((s) => s.seatCode === "F2-A-01")).toBe(true);
    expect(
      rowColPlan.layouts[0].cells.some((c) => c.cellType === "DOOR" && c.label === "6")
    ).toBe(true);
    expect(
      rowColPlan.layouts[0].cells.some((c) => c.cellType === "RECEPTION")
    ).toBe(true);

    // Sequential mode
    const seqPlan = buildBranchBlueprint({
      tenantId: "tenant-apex",
      branchId: "branch-main",
      numberingMode: "SEQUENTIAL",
      sequentialPrefix: "S-",
      floors: [
        {
          floorNumber: 1,
          rooms: [
            {
              name: "Hall A",
              zone: "AC_SILENT",
              seatingType: "DEDICATED",
              sizingMode: "COUNT",
              targetSeatCount: 12,
            },
          ],
        },
      ],
      stamp: "seq",
    });
    expect(seqPlan.seats[0].seatCode).toBe("S-001");
    expect(seqPlan.seats[11].seatCode).toBe("S-012");

    // Occupied room expansion preserves existing seats and appends new capacity
    const occupiedSeatId = rowColPlan.seats[0].id;
    const expanded = buildBranchBlueprint({
      tenantId: "tenant-apex",
      branchId: "branch-main",
      numberingMode: "ROW_COL",
      existingLayouts: [rowColPlan.layouts[0]],
      existingSeats: rowColPlan.seats.filter((s) => s.roomId === rowColPlan.layouts[0].id),
      occupiedSeatIds: new Set([occupiedSeatId]),
      floors: [
        {
          floorNumber: 1,
          rooms: [
            {
              roomId: rowColPlan.layouts[0].id,
              name: "Silent Hall",
              zone: "AC_SILENT",
              seatingType: "DEDICATED",
              sizingMode: "COUNT",
              targetSeatCount: 20,
              preserveExisting: false,
            },
          ],
        },
      ],
      stamp: "exp",
    });
    expect(expanded.seats).toHaveLength(20);
    expect(expanded.seats.some((s) => s.id === occupiedSeatId && s.seatCode === "A-01")).toBe(true);

    // Shrinking an occupied room throws
    expect(() =>
      buildBranchBlueprint({
        tenantId: "tenant-apex",
        branchId: "branch-main",
        numberingMode: "ROW_COL",
        existingLayouts: [rowColPlan.layouts[0]],
        existingSeats: rowColPlan.seats.filter((s) => s.roomId === rowColPlan.layouts[0].id),
        occupiedSeatIds: new Set([occupiedSeatId]),
        floors: [
          {
            floorNumber: 1,
            rooms: [
              {
                roomId: rowColPlan.layouts[0].id,
                name: "Silent Hall",
                zone: "AC_SILENT",
                seatingType: "DEDICATED",
                sizingMode: "COUNT",
                targetSeatCount: 5,
                preserveExisting: false,
              },
            ],
          },
        ],
      })
    ).toThrow(/Cannot shrink/i);
  });
});
