import { describe, it, expect, beforeEach, vi } from "vitest";
import { GET, POST } from "@/app/api/seats/layout/route";
import type { RoomLayout, Seat } from "@/types";

const mockDb = {
  tenants: [{ id: "tenant-apex", name: "Apex", code: "APX", status: "ACTIVE" }],
  branches: [],
  users: [],
  seats: [
    {
      id: "seat-occ",
      tenantId: "tenant-apex",
      roomId: "room-1",
      seatCode: "A-01",
      floor: 1,
      type: "DEDICATED",
      status: "OCCUPIED",
      isActive: true,
    },
  ] as Seat[],
  roomLayouts: [
    {
      id: "room-1",
      tenantId: "tenant-apex",
      name: "Main Hall",
      floor: 1,
      rows: 4,
      cols: 6,
      cells: [{ row: 0, col: 0, cellType: "SEAT", seatId: "seat-occ" }],
      updatedAt: "2026-12-03T00:00:00Z",
    },
  ] as RoomLayout[],
  shifts: [],
  plans: [],
  students: [],
  memberships: [],
  payments: [],
  expenses: [],
  attendanceLogs: [],
  lockers: [],
  waitlist: [],
  dailyClosings: [],
  auditLogs: [],
  leadRequests: [],
};

vi.mock("@/lib/auth", () => ({
  authorizeRequest: vi.fn(async () => ({
    authorized: true,
    context: {
      userId: "usr-owner",
      tenantId: "tenant-apex",
      role: "LIBRARY_OWNER",
      userName: "Owner",
      permissions: ["SETTINGS_MODIFY", "SEAT_LAYOUT_EDIT"],
    },
  })),
  contextHasPermission: vi.fn(() => true),
}));

vi.mock("@/lib/db", () => ({
  getDatabase: vi.fn(async () => mockDb),
  saveDatabase: vi.fn(async (next: typeof mockDb) => {
    Object.assign(mockDb, next);
  }),
}));

describe("/api/seats/layout Multi-Room & Multi-Floor CRUD", () => {
  beforeEach(() => {
    mockDb.roomLayouts = [
      {
        id: "room-1",
        tenantId: "tenant-apex",
        name: "Main Hall",
        floor: 1,
        rows: 4,
        cols: 6,
        cells: [{ row: 0, col: 0, cellType: "SEAT", seatId: "seat-occ" }],
        updatedAt: "2026-12-03T00:00:00Z",
      },
    ];
    mockDb.seats = [
      {
        id: "seat-occ",
        tenantId: "tenant-apex",
        roomId: "room-1",
        seatCode: "A-01",
        floor: 1,
        type: "DEDICATED",
        status: "OCCUPIED",
        isActive: true,
      },
    ];
  });

  it("supports adding and deleting rooms on a floor and adding/deleting floors", async () => {
    // 1. Add Room 2 on Floor 1
    const addRoomReq = new Request("http://localhost:3002/api/seats/layout", {
      method: "POST",
      body: JSON.stringify({
        action: "ADD_ROOM",
        floor: 1,
        roomName: "Girls Silent Room",
        rows: 3,
        cols: 5,
      }),
    });
    const addRoomRes = await POST(addRoomReq);
    expect(addRoomRes.status).toBe(201);
    const addedRoom = (await addRoomRes.json()) as { layout: RoomLayout };

    // GET returns both rooms on Floor 1
    const getRes = await GET(new Request("http://localhost:3002/api/seats/layout"));
    const getData = (await getRes.json()) as { layouts: RoomLayout[]; floors: number[] };
    expect(getData.layouts.filter((l) => l.floor === 1)).toHaveLength(2);

    // 2. Delete Room 2 succeeds; Delete Room 1 with occupied seat fails 409
    const delOccupiedRes = await POST(
      new Request("http://localhost:3002/api/seats/layout", {
        method: "POST",
        body: JSON.stringify({ action: "DELETE_ROOM", floor: 1, roomId: "room-1" }),
      })
    );
    expect(delOccupiedRes.status).toBe(409);

    const delRoom2Res = await POST(
      new Request("http://localhost:3002/api/seats/layout", {
        method: "POST",
        body: JSON.stringify({
          action: "DELETE_ROOM",
          floor: 1,
          roomId: addedRoom.layout.id,
        }),
      })
    );
    expect(delRoom2Res.status).toBe(200);

    // 3. Add Floor 2 and Delete Floor 2
    const addFloorRes = await POST(
      new Request("http://localhost:3002/api/seats/layout", {
        method: "POST",
        body: JSON.stringify({ action: "ADD_FLOOR" }),
      })
    );
    expect(addFloorRes.status).toBe(201);
    const addedFloor = (await addFloorRes.json()) as { floor: number };
    expect(addedFloor.floor).toBe(2);

    const delFloorRes = await POST(
      new Request("http://localhost:3002/api/seats/layout", {
        method: "POST",
        body: JSON.stringify({ action: "DELETE_FLOOR", floor: 2 }),
      })
    );
    expect(delFloorRes.status).toBe(200);
  });
});
