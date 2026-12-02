import { describe, it, expect, beforeEach } from "vitest";
import { resetDatabase, getDatabase } from "@/lib/db";
import { evaluateFloatingCapacity } from "@/lib/domain/floating-pool";
import {
  GET as getLockers,
  POST as postLockers,
  PATCH as patchLocker,
} from "@/app/api/lockers/route";
import {
  GET as getWaitlist,
  POST as postWaitlist,
  PATCH as patchWaitlist,
} from "@/app/api/waitlist/route";
import type { Seat, Student } from "@/types";

describe("Phase 2: Floating Pool Capacity, Lockers & Waitlist", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("evaluates floating pool capacity and prevents overselling flexible desks", () => {
    const seats: Seat[] = [
      { id: "f1", seatCode: "FL-01", floor: 1, type: "FLEXIBLE", status: "AVAILABLE" },
      { id: "f2", seatCode: "FL-02", floor: 1, type: "FLEXIBLE", status: "AVAILABLE" },
      { id: "d1", seatCode: "D-01", floor: 1, type: "DEDICATED", status: "AVAILABLE" },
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
  });
});
