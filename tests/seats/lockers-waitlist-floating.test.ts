import { describe, it, expect, beforeEach } from "vitest";
import { resetDatabase, getDatabase } from "@/lib/db";
import { evaluateFloatingCapacity } from "@/lib/domain/floating-pool";
import {
  GET as getLockers,
  POST as postLockers,
  PATCH as patchLocker,
  DELETE as deleteLocker,
} from "@/app/api/lockers/route";
import {
  GET as getWaitlist,
  POST as postWaitlist,
  PATCH as patchWaitlist,
  DELETE as deleteWaitlist,
} from "@/app/api/waitlist/route";
import type { Seat, Student } from "@/types";

describe("Phase 2: Floating Pool Capacity, Lockers & Waitlist", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("evaluates floating pool capacity and prevents overselling flexible desks", () => {
    const seats: Seat[] = [
      { id: "f1", seatCode: "FL-01", floor: 1, type: "ROTATIONAL", status: "AVAILABLE" },
      { id: "f2", seatCode: "FL-02", floor: 1, type: "ROTATIONAL", status: "AVAILABLE" },
      { id: "d1", seatCode: "D-01", floor: 1, type: "RESERVED", status: "AVAILABLE" },
    ];
    const students: Student[] = [
      {
        id: "s1",
        studentCode: "APX-1001",
        fullName: "A",
        phone: "9800000001",
        email: "a@x.in",
        status: "ACTIVE",
        joinDate: "2026-12-01",
        kycDocType: "Aadhaar",
        activeMembership: {
          id: "m1",
          planId: "p1",
          planName: "Monthly",
          shiftId: "shift-morning",
          shiftName: "Morning",
          seatId: "f1",
          seatCode: "FL-01",
          startDate: "2026-12-01",
          endDate: "2026-12-31",
          fee: 1000,
          paidAmount: 1000,
          balanceDue: 0,
          status: "ACTIVE",
        },
      },
      {
        id: "s2",
        studentCode: "APX-1002",
        fullName: "B",
        phone: "9800000002",
        email: "b@x.in",
        status: "ACTIVE",
        joinDate: "2026-12-01",
        kycDocType: "Aadhaar",
        activeMembership: {
          id: "m2",
          planId: "p1",
          planName: "Monthly",
          shiftId: "shift-morning",
          shiftName: "Morning",
          seatId: "f2",
          seatCode: "FL-02",
          startDate: "2026-12-01",
          endDate: "2026-12-31",
          fee: 1000,
          paidAmount: 1000,
          balanceDue: 0,
          status: "ACTIVE",
        },
      },
    ];

    const full = evaluateFloatingCapacity({
      seats,
      students,
      shiftId: "shift-morning",
    });
    expect(full.totalFlexibleSeats).toBe(2);
    expect(full.activeFloatingMembers).toBe(2);
    expect(full.availableFloatingSlots).toBe(0);
    expect(full.canAdmitFloating).toBe(false);

    const afternoon = evaluateFloatingCapacity({
      seats,
      students,
      shiftId: "shift-afternoon",
    });
    expect(afternoon.availableFloatingSlots).toBe(2);
    expect(afternoon.canAdmitFloating).toBe(true);
  });

  it("manages locker generation, assignment, conflict guard (409), and key release", async () => {
    const recpPost = await postLockers(
      new Request("http://localhost/api/lockers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({ floor: 2, count: 4 }),
      })
    );
    expect(recpPost.status).toBe(403);

    const ownerPost = await postLockers(
      new Request("http://localhost/api/lockers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ floor: 2, count: 4 }),
      })
    );
    expect(ownerPost.status).toBe(201);

    const listRes = await getLockers(
      new Request("http://localhost/api/lockers", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "LIBRARY_OWNER" },
      })
    );
    const listBody = (await listRes.json()) as { lockers: Array<{ id: string }> };
    const lockerId = listBody.lockers[0].id;
    const studentId = (await getDatabase()).students[0].id;

    // Assign locker
    const assignRes = await patchLocker(
      new Request("http://localhost/api/lockers", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ lockerId, action: "ASSIGN", studentId }),
      })
    );
    expect(assignRes.status).toBe(200);
    const assigned = (await assignRes.json()) as {
      locker: { status: string; keyStatus: string };
    };
    expect(assigned.locker.status).toBe("ASSIGNED");
    expect(assigned.locker.keyStatus).toBe("WITH_STUDENT");

    // Double-assign returns 409
    const conflictRes = await patchLocker(
      new Request("http://localhost/api/lockers", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ lockerId, action: "ASSIGN", studentId }),
      })
    );
    expect(conflictRes.status).toBe(409);

    // Release locker
    const releaseRes = await patchLocker(
      new Request("http://localhost/api/lockers", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ lockerId, action: "RELEASE", keyStatus: "AT_DESK" }),
      })
    );
    expect(releaseRes.status).toBe(200);
    const released = (await releaseRes.json()) as {
      locker: { status: string; keyStatus: string };
    };
    expect(released.locker.status).toBe("AVAILABLE");
    expect(released.locker.keyStatus).toBe("AT_DESK");
  });

  it("manages waitlist creation, duplicate rejection (409), offer, and conversion", async () => {
    const addRes = await postWaitlist(
      new Request("http://localhost/api/waitlist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({
          studentName: "Rohan More",
          phone: "9822998877",
          preferredShiftId: "shift-morning",
        }),
      })
    );
    expect(addRes.status).toBe(201);
    const added = (await addRes.json()) as { entry: { id: string } };

    const dupRes = await postWaitlist(
      new Request("http://localhost/api/waitlist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({
          studentName: "Rohan More",
          phone: "9822998877",
          preferredShiftId: "shift-morning",
        }),
      })
    );
    expect(dupRes.status).toBe(409);

    const offerRes = await patchWaitlist(
      new Request("http://localhost/api/waitlist", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({ id: added.entry.id, status: "OFFERED" }),
      })
    );
    expect(offerRes.status).toBe(200);

    const getRes = await getWaitlist(
      new Request("http://localhost/api/waitlist", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "FRONT_DESK_OPERATOR" },
      })
    );
    const list = (await getRes.json()) as {
      waitlist: Array<{ status: string }>;
    };
    expect(list.waitlist[0].status).toBe("OFFERED");

    // Update preferences and verify status validation
    const badStatusRes = await patchWaitlist(
      new Request("http://localhost/api/waitlist", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({ id: added.entry.id, status: "INVALID" }),
      })
    );
    expect(badStatusRes.status).toBe(400);

    const editPrefRes = await patchWaitlist(
      new Request("http://localhost/api/waitlist", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({
          id: added.entry.id,
          preferredFloor: 2,
          preferredZone: "AC_SILENT",
          notes: "Window preference",
        }),
      })
    );
    expect(editPrefRes.status).toBe(200);
    const edited = (await editPrefRes.json()) as {
      entry: { preferredFloor?: number; preferredZone?: string; notes?: string };
    };
    expect(edited.entry.preferredFloor).toBe(2);
    expect(edited.entry.preferredZone).toBe("AC_SILENT");
    expect(edited.entry.notes).toBe("Window preference");

    const delRes = await deleteWaitlist(
      new Request(`http://localhost/api/waitlist?id=${encodeURIComponent(added.entry.id)}`, {
        method: "DELETE",
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "FRONT_DESK_OPERATOR" },
      })
    );
    expect(delRes.status).toBe(200);
  });

  it("handles lost-key locker hold, key replacement, single-locker guard, pricing update, and delete", async () => {
    const createRes = await postLockers(
      new Request("http://localhost/api/lockers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          floor: 1,
          prefix: "CAB-",
          startNumber: 1,
          count: 2,
          rentRupees: 200,
          depositRupees: 300,
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const createdBody = (await createRes.json()) as {
      lockers: Array<{ id: string; lockerCode: string }>;
    };
    expect(createdBody.lockers.map((l) => l.lockerCode)).toEqual(["CAB-01", "CAB-02"]);

    const l1 = createdBody.lockers[0].id;
    const l2 = createdBody.lockers[1].id;
    const stuId = (await getDatabase()).students[0].id;

    // Assign l1
    const a1 = await patchLocker(
      new Request("http://localhost/api/lockers", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ lockerId: l1, action: "ASSIGN", studentId: stuId }),
      })
    );
    expect(a1.status).toBe(200);

    // Prevent assigning 2nd locker to same student
    const a2 = await patchLocker(
      new Request("http://localhost/api/lockers", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ lockerId: l2, action: "ASSIGN", studentId: stuId }),
      })
    );
    expect(a2.status).toBe(409);

    // Release l1 with LOST key -> MAINTENANCE + LOST
    const lostRes = await patchLocker(
      new Request("http://localhost/api/lockers", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ lockerId: l1, action: "RELEASE", keyStatus: "LOST" }),
      })
    );
    expect(lostRes.status).toBe(200);
    const lostBody = (await lostRes.json()) as { locker: { status: string; keyStatus: string } };
    expect(lostBody.locker.status).toBe("MAINTENANCE");
    expect(lostBody.locker.keyStatus).toBe("LOST");

    // Replace lost key -> AVAILABLE + AT_DESK
    const repRes = await patchLocker(
      new Request("http://localhost/api/lockers", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ lockerId: l1, action: "REPLACE_KEY" }),
      })
    );
    expect(repRes.status).toBe(200);
    const repBody = (await repRes.json()) as { locker: { status: string; keyStatus: string } };
    expect(repBody.locker.status).toBe("AVAILABLE");
    expect(repBody.locker.keyStatus).toBe("AT_DESK");

    // Update pricing & delete l2
    const priceRes = await patchLocker(
      new Request("http://localhost/api/lockers", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          lockerId: l1,
          action: "UPDATE_PRICING",
          rentRupees: 250,
          depositRupees: 350,
        }),
      })
    );
    expect(priceRes.status).toBe(200);
    const priceBody = (await priceRes.json()) as { locker: { rentPaise: number; depositPaise: number } };
    expect(priceBody.locker.rentPaise).toBe(25000);
    expect(priceBody.locker.depositPaise).toBe(35000);

    const delRes = await deleteLocker(
      new Request(`http://localhost/api/lockers?lockerId=${encodeURIComponent(l2)}`, {
        method: "DELETE",
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "LIBRARY_OWNER" },
      })
    );
    expect(delRes.status).toBe(200);
  });
});
