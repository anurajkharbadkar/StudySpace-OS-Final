import { beforeEach, describe, expect, it } from "vitest";
import { GET as getLayouts, POST as postLayout } from "@/app/api/seats/layout/route";
import { POST as signupTrialPost } from "@/app/api/auth/signup-trial/route";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";

describe("Blueprint Seat Map Builder API & Branch Isolation", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("provisions new trial libraries with 0 starter seats so the Map Builder starts clean", async () => {
    const req = new Request("http://localhost:3000/api/auth/signup-trial", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Neha Kulkarni",
        libraryName: "Sankalp Study Hub",
        city: "Pune",
        email: `neha.${Date.now()}@sankalpstudy.in`,
        phone: "9876543211",
        password: "Password@123",
        seatCount: "51-150",
        planInterest: "PRO",
      }),
    });
    const res = await signupTrialPost(req);
    expect(res.status).toBe(201);
    const body = (await res.json()) as { tenantId: string };
    const db = await getDatabase();
    const tenantSeats = db.seats.filter((s) => s.tenantId === body.tenantId);
    expect(tenantSeats).toHaveLength(0);
  });

  it("supports independent APPLY_BLUEPRINT maps across two branches with identical seat codes", async () => {
    const db = await getDatabase();
    const branch2Id = "branch-apex-kothrud";
    db.branches = [
      ...(db.branches ?? []),
      {
        id: branch2Id,
        tenantId: "tenant-apex",
        name: "Kothrud Branch",
        code: "KTH",
        address: "Kothrud",
        phone: "9876500001",
        openingHours: "06:00 AM - 11:00 PM",
        receiptPrefix: "KTH",
        gracePeriodDays: 3,
        expiringWindowDays: 7,
        seatHoldMinutes: 10,
        isDefault: false,
        isActive: true,
        createdAt: new Date().toISOString(),
      },
    ];
    await saveDatabase(db);

    // Unauthenticated / front desk is blocked
    const recpRes = await postLayout(
      new Request("http://localhost:3000/api/seats/layout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "RECEPTIONIST",
        },
        body: JSON.stringify({
          action: "APPLY_BLUEPRINT",
          branchId: branch2Id,
          numberingMode: "ROW_COL",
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
        }),
      })
    );
    expect(recpRes.status).toBe(403);

    // Owner creates 2 floors / 3 rooms on Branch 2 using ROW_COL (A-01.. exists independently of Main Branch)
    const buildRes = await postLayout(
      new Request("http://localhost:3000/api/seats/layout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          action: "APPLY_BLUEPRINT",
          branchId: branch2Id,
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
                  targetSeatCount: 16,
                  aislePreset: "CENTER",
                  doorPosition: 6,
                },
                {
                  name: "Floating Lounge",
                  zone: "NON_AC",
                  seatingType: "FLEXIBLE",
                  sizingMode: "DIMENSIONS",
                  rows: 2,
                  cols: 4,
                },
              ],
            },
            {
              floorNumber: 2,
              rooms: [
                {
                  name: "Reading Room 2",
                  zone: "PREMIUM_CUBICLE",
                  seatingType: "DEDICATED",
                  sizingMode: "COUNT",
                  targetSeatCount: 10,
                },
              ],
            },
          ],
        }),
      })
    );
    expect(buildRes.status).toBe(201);
    const buildData = (await buildRes.json()) as {
      seatsCount: number;
      floors: number[];
      layouts: Array<{ branchId?: string; floor: number; zone?: string }>;
    };
    expect(buildData.seatsCount).toBe(34);
    expect(buildData.floors).toEqual([1, 2]);
    expect(buildData.layouts.every((l) => l.branchId === branch2Id)).toBe(true);

    // GET scoped to branch2Id returns only Branch 2's 3 layouts and 34 seats
    const getB2Res = await getLayouts(
      new Request(`http://localhost:3000/api/seats/layout?branchId=${branch2Id}`, {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "LIBRARY_OWNER" },
      })
    );
    const getB2 = (await getB2Res.json()) as {
      layouts: Array<{ id: string }>;
      seatsCount: number;
    };
    expect(getB2.layouts).toHaveLength(3);
    expect(getB2.seatsCount).toBe(34);
  });

  it("blocks removing or shrinking a room occupied in another shift via 409 Conflict", async () => {
    const db = await getDatabase();
    const branchId = db.branches?.find((b) => b.tenantId === "tenant-apex")?.id || "";
    const layoutsRes = await getLayouts(
      new Request(`http://localhost:3000/api/seats/layout?branchId=${branchId}`, {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "LIBRARY_OWNER" },
      })
    );
    const { occupiedRoomIds } = (await layoutsRes.json()) as {
      occupiedRoomIds: string[];
    };
    expect(occupiedRoomIds.length).toBeGreaterThan(0);

    // Attempting to replace occupied Floor 1 with a fresh unnamed room must return 409
    const wipeRes = await postLayout(
      new Request("http://localhost:3000/api/seats/layout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          action: "APPLY_BLUEPRINT",
          branchId,
          numberingMode: "ROW_COL",
          floors: [
            {
              floorNumber: 1,
              rooms: [
                {
                  name: "Brand New Room",
                  zone: "AC_SILENT",
                  seatingType: "DEDICATED",
                  sizingMode: "COUNT",
                  targetSeatCount: 10,
                },
              ],
            },
          ],
        }),
      })
    );
    expect(wipeRes.status).toBe(409);
  });
});
