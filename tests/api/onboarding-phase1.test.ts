import { beforeEach, describe, expect, it } from "vitest";
import { getDatabase, resetDatabase } from "@/lib/db";
import { computeDashboardPayload } from "@/lib/domain/dashboard-engine";
import { clearRateLimit } from "@/lib/domain/rate-limit";
import { POST as signupTrialPost } from "@/app/api/auth/signup-trial/route";
import {
  GET as onboardingGet,
  PATCH as onboardingPatch,
} from "@/app/api/onboarding/state/route";

describe("Phase 1 Onboarding — Trial Answers, OnboardingState API & Weighted Checklist", () => {
  beforeEach(async () => {
    clearRateLimit();
    await resetDatabase();
  });

  it("persists step-2 trial answers, tailors starter shifts by pattern, and drives Launch + Home checklist", async () => {
    const signupRes = await signupTrialPost(
      new Request("http://localhost:3000/api/auth/signup-trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Kiran Patil",
          libraryName: "Nalanda 24x7 Library",
          city: "Nagpur",
          email: `kiran.${Date.now()}@nalandastudy.in`,
          phone: "9890011223",
          password: "Password@123",
          seatCount: "51-150",
          shiftPattern: "24X7",
          branchCount: "2-3 Branches",
          currentSystem: "Excel / Sheets",
          planInterest: "DEMO",
        }),
      })
    );
    expect(signupRes.status).toBe(201);
    const created = (await signupRes.json()) as { tenantId: string };

    let db = await getDatabase();
    const tenantShifts = db.shifts.filter((s) => s.tenantId === created.tenantId);
    const tenantBranch = db.branches!.find((b) => b.tenantId === created.tenantId)!;
    expect(tenantShifts.some((s) => s.code === "NIGHT" && s.crossesMidnight)).toBe(true);
    expect(tenantBranch.openingHours).toBe("24x7");
    expect(tenantBranch.publicStatus).toBe("DRAFT");

    const ownerHeaders = {
      "Content-Type": "application/json",
      "x-tenant-id": created.tenantId,
      "x-user-role": "OWNER",
    };

    const getRes = await onboardingGet(
      new Request("http://localhost:3000/api/onboarding/state", { headers: ownerHeaders })
    );
    expect(getRes.status).toBe(200);
    const getJson = (await getRes.json()) as {
      onboarding: {
        shiftPattern?: string;
        currentSystem?: string;
        branchCountPreset?: string;
      };
    };
    expect(getJson.onboarding.shiftPattern).toBe("24X7");
    expect(getJson.onboarding.currentSystem).toBe("Excel / Sheets");
    expect(getJson.onboarding.branchCountPreset).toBe("2-3 Branches");

    // Front desk cannot mutate onboarding state
    const deskPatch = await onboardingPatch(
      new Request("http://localhost:3000/api/onboarding/state", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": created.tenantId,
          "x-user-role": "RECEPTIONIST",
        },
        body: JSON.stringify({ confirmBranchDetails: true }),
      })
    );
    expect(deskPatch.status).toBe(403);

    // Confirm Launch Step 1 (Branch details) and Step 3 (Shifts & UPI) + dismiss checklist 14d
    const ownerPatch = await onboardingPatch(
      new Request("http://localhost:3000/api/onboarding/state", {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({
          confirmBranchDetails: true,
          branchDetails: {
            address: "2nd Floor, Dharampeth, Nagpur",
            phone: "9890011223",
            openingHours: "24x7",
          },
          confirmShiftsAndFees: true,
          upiId: "nalanda@okicici",
          dismissChecklistDays: 14,
        }),
      })
    );
    expect(ownerPatch.status).toBe(200);

    db = await getDatabase();
    const payload = computeDashboardPayload({
      db,
      securityContext: {
        tenantId: created.tenantId,
        userId: `usr-${created.tenantId}-owner`,
        userName: "Kiran Patil",
        role: "OWNER",
        canonicalRole: "LIBRARY_OWNER",
        isOwnerOrAdmin: true,
        isAuthorized: true,
      },
    });

    // Account (20) + Branch (10) + Shifts/Plans (10) + UPI (5) = 45%
    expect(payload.setupChecklist?.percentComplete).toBe(45);
    expect(payload.setupChecklist?.requiredCompletedCount).toBe(2);
    expect(payload.setupChecklist?.isDismissed).toBe(true);
    // Next required action is add_seats (since seats = 0), and Excel users get /students?import=1 on add_student
    expect(payload.setupChecklist?.nextAction?.id).toBe("add_seats");
    const addStuStep = payload.setupChecklist?.steps.find((s) => s.id === "add_student");
    expect(addStuStep?.href).toBe("/students?import=1");
  });

  it("exposes opted plan details in GET /api/onboarding/state and gates out-of-plan modules in PATCH", async () => {
    const starterRes = await signupTrialPost(
      new Request("http://localhost:3000/api/auth/signup-trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Neha Gupta",
          libraryName: "Starter Reading Hall",
          city: "Lucknow",
          email: `neha.${Date.now()}@starterhall.in`,
          phone: "9891122334",
          password: "Password@123",
          seatCount: "1-50",
          shiftPattern: "2_SHIFTS",
          planInterest: "STARTER_499",
        }),
      })
    );
    expect(starterRes.status).toBe(201);
    const starter = (await starterRes.json()) as { tenantId: string };
    const starterHeaders = {
      "Content-Type": "application/json",
      "x-tenant-id": starter.tenantId,
      "x-user-role": "OWNER",
    };

    const obGetRes = await onboardingGet(
      new Request("http://localhost:3000/api/onboarding/state", { headers: starterHeaders })
    );
    expect(obGetRes.status).toBe(200);
    const obGetJson = (await obGetRes.json()) as {
      subscription: {
        tier: string;
        planName: string;
        maxSeats: number;
        maxBranches: number;
      };
      modules: Record<string, boolean>;
    };
    expect(obGetJson.subscription.tier).toBe("BASIC");
    expect(obGetJson.subscription.planName).toBe("Starter");
    expect(obGetJson.subscription.maxSeats).toBe(100);
    expect(obGetJson.subscription.maxBranches).toBe(1);
    expect(obGetJson.modules.publicPage).toBe(false);

    // Starter cannot turn on Growth+ lockers module or publish Showcase
    const blockedLocker = await onboardingPatch(
      new Request("http://localhost:3000/api/onboarding/state", {
        method: "PATCH",
        headers: starterHeaders,
        body: JSON.stringify({ modules: { lockers: true } }),
      })
    );
    expect(blockedLocker.status).toBe(402);

    const blockedPublish = await onboardingPatch(
      new Request("http://localhost:3000/api/onboarding/state", {
        method: "PATCH",
        headers: starterHeaders,
        body: JSON.stringify({ publicStatus: "PUBLISHED" }),
      })
    );
    expect(blockedPublish.status).toBe(402);
  });
});
