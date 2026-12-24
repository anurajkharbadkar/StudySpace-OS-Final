import { beforeEach, describe, expect, it } from "vitest";
import { getDatabase, resetDatabase } from "@/lib/db";
import { clearRateLimit } from "@/lib/domain/rate-limit";
import { POST as signupPost } from "@/app/api/auth/signup-trial/route";
import { GET as dataGet } from "@/app/api/data/route";
import { GET as settingsGet, POST as settingsPost } from "@/app/api/settings/route";
import {
  GET as onboardingGet,
  PATCH as onboardingPatch,
} from "@/app/api/onboarding/state/route";
import { POST as plansPost } from "@/app/api/plans/route";
import { POST as admissionsPost } from "@/app/api/admissions/route";
import { GET as dashboardGet } from "@/app/api/dashboard/route";
import { GET as publicBranchGet } from "@/app/api/public/branches/[slug]/route";
import { GET as joinGet, POST as joinPost } from "@/app/api/join/[branchCode]/route";
import { POST as waitlistPost } from "@/app/api/waitlist/route";

describe("Tenant Shift Functionality Toggle (shiftsEnabled)", () => {
  beforeEach(async () => {
    clearRateLimit();
    await resetDatabase();
  });

  it("cuts off shifts across APIs, allows shiftless plans/admissions/waitlists, prevents double-booking, and restores cleanly", async () => {
    const uniqueEmail = `noshifts.${Date.now()}@studyspace.in`;
    const signupRes = await signupPost(
      new Request("http://localhost:3000/api/auth/signup-trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Neha Kulkarni",
          libraryName: "Open Desk Reading Room",
          city: "Pune",
          email: uniqueEmail,
          phone: "9822011223",
          password: "Password@123",
          seatCount: "1-50",
          shiftPattern: "NO_SHIFTS",
          branchCount: "1 Branch",
          currentSystem: "Starting Fresh",
        }),
      })
    );
    expect(signupRes.status).toBe(201);
    const created = (await signupRes.json()) as {
      tenantId: string;
      receiptPrefix: string;
    };

    const ownerHeaders = {
      "Content-Type": "application/json",
      "x-tenant-id": created.tenantId,
      "x-user-role": "OWNER",
    };

    // 1. /api/data cuts off shifts & strips shift links from plans
    const dataRes = await dataGet(
      new Request("http://localhost:3000/api/data", { headers: ownerHeaders })
    );
    expect(dataRes.status).toBe(200);
    const dataJson = (await dataRes.json()) as {
      tenantMeta: { shiftsEnabled?: boolean };
      shifts: unknown[];
      plans: Array<{ id: string; shiftId?: string; shiftIds?: string[] }>;
      branches: Array<{ id: string; code: string; slug?: string }>;
      seats: Array<{ id: string }>;
    };
    expect(dataJson.tenantMeta.shiftsEnabled).toBe(false);
    expect(dataJson.shifts).toEqual([]);
    expect(dataJson.plans.every((p) => !p.shiftId && !p.shiftIds)).toBe(true);

    const branchId = dataJson.branches[0].id;
    const branchCode = dataJson.branches[0].code;
    const branchSlug = dataJson.branches[0].slug || branchCode.toLowerCase();

    const dbSeed = await getDatabase();
    const firstSeatId = `seat-${created.tenantId}-01`;
    const secondSeatId = `seat-${created.tenantId}-02`;
    dbSeed.seats.push(
      {
        id: firstSeatId,
        tenantId: created.tenantId,
        branchId,
        seatCode: "A1",
        floor: 1,
        zone: "General",
        type: "DEDICATED",
        status: "AVAILABLE",
        isActive: true,
      },
      {
        id: secondSeatId,
        tenantId: created.tenantId,
        branchId,
        seatCode: "A2",
        floor: 1,
        zone: "General",
        type: "DEDICATED",
        status: "AVAILABLE",
        isActive: true,
      }
    );
    const { saveDatabase } = await import("@/lib/db");
    await saveDatabase(dbSeed);

    await onboardingPatch(
      new Request("http://localhost:3000/api/onboarding/state", {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({ publicStatus: "PUBLISHED" }),
      })
    );

    // 2. /api/onboarding/state & /api/dashboard cut off shifts and show "Confirm plan rates"
    const obRes = await onboardingGet(
      new Request("http://localhost:3000/api/onboarding/state", {
        headers: ownerHeaders,
      })
    );
    const obJson = (await obRes.json()) as {
      shiftsEnabled: boolean;
      summary: { shifts: unknown[] };
    };
    expect(obJson.shiftsEnabled).toBe(false);
    expect(obJson.summary.shifts).toEqual([]);

    const dashRes = await dashboardGet(
      new Request("http://localhost:3000/api/dashboard", { headers: ownerHeaders })
    );
    expect(dashRes.status).toBe(200);
    const dashJson = (await dashRes.json()) as {
      live: { shifts: unknown[] };
      setupChecklist?: {
        shiftsEnabled?: boolean;
        steps: Array<{ id: string; label: string }>;
      };
    };
    expect(dashJson.live.shifts).toEqual([]);
    expect(dashJson.setupChecklist?.shiftsEnabled).toBe(false);
    expect(
      dashJson.setupChecklist?.steps.find((s) => s.id === "shifts_plans")?.label
    ).toBe("Confirm plan rates");

    // 3. /api/settings hides shifts and rejects creating a custom shift while disabled
    const setRes = await settingsGet(
      new Request("http://localhost:3000/api/settings", { headers: ownerHeaders })
    );
    const setJson = (await setRes.json()) as {
      shiftsEnabled: boolean;
      shifts: unknown[];
    };
    expect(setJson.shiftsEnabled).toBe(false);
    expect(setJson.shifts).toEqual([]);

    const blockShiftRes = await settingsPost(
      new Request("http://localhost:3000/api/settings", {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({
          customShift: {
            name: "Late Night",
            code: "LATE",
            startTime: "10:00 PM",
            endTime: "05:00 AM",
          },
        }),
      })
    );
    expect(blockShiftRes.status).toBe(409);

    // 4. Creating a plan without shiftIds succeeds when shiftsEnabled is false
    const createPlanRes = await plansPost(
      new Request("http://localhost:3000/api/plans", {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({
          name: "All-Day 45 Days",
          durationDays: 45,
          basePrice: 1800,
        }),
      })
    );
    expect(createPlanRes.status).toBe(201);
    const planJson = (await createPlanRes.json()) as {
      plan: { id: string; shiftId?: string };
    };
    expect(planJson.plan.shiftId).toBeUndefined();

    // 5. Public branch & self-join APIs cut off shifts
    const pubRes = await publicBranchGet(
      new Request(`http://localhost:3000/api/public/branches/${branchSlug}`),
      { params: Promise.resolve({ slug: branchSlug }) }
    );
    expect(pubRes.status).toBe(200);
    const pubJson = (await pubRes.json()) as {
      showcase: {
        shiftsEnabled: boolean;
        shifts: unknown[];
        shiftAvailability: unknown[];
      };
    };
    expect(pubJson.showcase.shiftsEnabled).toBe(false);
    expect(pubJson.showcase.shifts).toEqual([]);
    expect(pubJson.showcase.shiftAvailability).toEqual([]);

    const joinMetaRes = await joinGet(
      new Request(`http://localhost:3000/api/join/${branchCode}`),
      { params: Promise.resolve({ branchCode }) }
    );
    expect(joinMetaRes.status).toBe(200);
    const joinMetaJson = (await joinMetaRes.json()) as {
      shiftsEnabled: boolean;
      shifts: unknown[];
    };
    expect(joinMetaJson.shiftsEnabled).toBe(false);
    expect(joinMetaJson.shifts).toEqual([]);

    // 6. Staff admission without shiftId succeeds, and prevents double-booking the same seat
    const admitRes = await admissionsPost(
      new Request("http://localhost:3000/api/admissions", {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({
          fullName: "Rohan Joshi",
          phone: "9811122233",
          email: "rohan.joshi@example.com",
          planId: planJson.plan.id,
          seatId: firstSeatId,
          paidAmount: 1800,
          paymentMethod: "UPI",
        }),
      })
    );
    expect(admitRes.status).toBe(201);

    const collideRes = await admissionsPost(
      new Request("http://localhost:3000/api/admissions", {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({
          fullName: "Kavita Sharma",
          phone: "9811122244",
          email: "kavita.sharma@example.com",
          planId: planJson.plan.id,
          seatId: firstSeatId,
          paidAmount: 1800,
          paymentMethod: "UPI",
        }),
      })
    );
    expect(collideRes.status).toBe(409);

    // 7. Self-join & Waitlist succeed without shiftId
    const selfJoinRes = await joinPost(
      new Request(`http://localhost:3000/api/join/${branchCode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Sneha Deshmukh",
          phone: "9811122255",
          emergencyContact: "9811122200",
          privacyAccepted: true,
          planId: planJson.plan.id,
          seatId: secondSeatId,
          paymentOption: "PAY_AT_DESK",
        }),
      }),
      { params: Promise.resolve({ branchCode }) }
    );
    expect(selfJoinRes.status).toBe(201);

    const wlRes = await waitlistPost(
      new Request("http://localhost:3000/api/waitlist", {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({
          studentName: "Pranav Nair",
          phone: "9811122266",
          notes: "Wants front row",
        }),
      })
    );
    expect(wlRes.status).toBe(201);

    // 8. Re-enabling shifts via onboarding or settings restores shift functionality
    const toggleOnRes = await onboardingPatch(
      new Request("http://localhost:3000/api/onboarding/state", {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({ shiftsEnabled: true }),
      })
    );
    expect(toggleOnRes.status).toBe(200);
    const toggleOnJson = (await toggleOnRes.json()) as { shiftsEnabled: boolean };
    expect(toggleOnJson.shiftsEnabled).toBe(true);

    const dbAfterToggle = await getDatabase();
    expect(
      dbAfterToggle.shifts.some((s) => s.tenantId === created.tenantId)
    ).toBe(true);
  });
});
