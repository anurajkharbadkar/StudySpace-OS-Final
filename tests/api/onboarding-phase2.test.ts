import { beforeEach, describe, expect, it } from "vitest";
import { getDatabase, resetDatabase } from "@/lib/db";
import { computeDashboardPayload } from "@/lib/domain/dashboard-engine";
import { computeSystemCashBreakdownPaise } from "@/lib/domain/daily-closing";
import { resolvePublicBranchShowcase } from "@/lib/domain/public-branch";
import { clearRateLimit } from "@/lib/domain/rate-limit";
import { POST as signupTrialPost } from "@/app/api/auth/signup-trial/route";
import {
  GET as guidesGetHandler,
  DELETE as guidesDeleteHandler,
} from "@/app/api/guides/route";
import { POST as guideProgressPostHandler } from "@/app/api/guides/[id]/progress/route";
import {
  POST as samplePostHandler,
  DELETE as sampleDeleteHandler,
} from "@/app/api/onboarding/sample/route";
import { GET as reportsGetHandler } from "@/app/api/reports/route";

describe("Phase 2 Onboarding — Per-User Guides & Isolated Sample Library Mode", () => {
  beforeEach(async () => {
    clearRateLimit();
    await resetDatabase();
  });

  it("scopes guides by role, persists progress per userId, and exposes First-Day jobs for Front Desk", async () => {
    const deskRes = await guidesGetHandler(
      new Request("http://localhost:3000/api/guides", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "RECEPTIONIST",
          "x-user-id": "usr-desk-a",
        },
      })
    );
    expect(deskRes.status).toBe(200);
    const deskJson = (await deskRes.json()) as {
      guides: Array<{ id: string; showIntro: boolean }>;
      deskFirstDay?: Array<{ id: string }>;
    };
    expect(deskJson.guides.some((g) => g.id === "settings")).toBe(false);
    expect(deskJson.guides.some((g) => g.id === "reports")).toBe(false);
    expect(deskJson.deskFirstDay).toHaveLength(5);

    // Dismiss 'dashboard' guide for user A only
    const markRes = await guideProgressPostHandler(
      new Request("http://localhost:3000/api/guides/dashboard/progress", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "RECEPTIONIST",
          "x-user-id": "usr-desk-a",
        },
        body: JSON.stringify({ status: "seen" }),
      }),
      { params: Promise.resolve({ id: "dashboard" }) }
    );
    expect(markRes.status).toBe(200);

    // User A no longer sees intro; User B still sees it
    const deskResAfter = await guidesGetHandler(
      new Request("http://localhost:3000/api/guides?module=dashboard", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "RECEPTIONIST",
          "x-user-id": "usr-desk-a",
        },
      })
    );
    const deskAfterJson = (await deskResAfter.json()) as {
      guides: Array<{ id: string; showIntro: boolean }>;
    };
    expect(deskAfterJson.guides[0]?.showIntro).toBe(false);

    const otherUserRes = await guidesGetHandler(
      new Request("http://localhost:3000/api/guides?module=dashboard", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
          "x-user-id": "usr-owner-b",
        },
      })
    );
    const otherUserJson = (await otherUserRes.json()) as {
      guides: Array<{ id: string; showIntro: boolean }>;
    };
    expect(otherUserJson.guides[0]?.showIntro).toBe(true);
  });

  it("creates 12 sample students with zero leakage into Daily Closings, Reports, Public Showcase, or real checklist, and deletes cleanly", async () => {
    const signupRes = await signupTrialPost(
      new Request("http://localhost:3000/api/auth/signup-trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Meera Nair",
          libraryName: "Vidya Sample Hub",
          city: "Pune",
          email: `meera.${Date.now()}@vidyasample.in`,
          phone: "9888011223",
          password: "Password@123",
          seatCount: "51-150",
          shiftPattern: "3_SHIFTS",
          planInterest: "DEMO",
        }),
      })
    );
    expect(signupRes.status).toBe(201);
    const { tenantId } = (await signupRes.json()) as { tenantId: string };

    // Front desk blocked from generating sample batch
    const deskSample = await samplePostHandler(
      new Request("http://localhost:3000/api/onboarding/sample", {
        method: "POST",
        headers: { "x-tenant-id": tenantId, "x-user-role": "RECEPTIONIST" },
      })
    );
    expect(deskSample.status).toBe(403);

    const ownerHeaders = {
      "x-tenant-id": tenantId,
      "x-user-role": "OWNER",
    };

    const createRes = await samplePostHandler(
      new Request("http://localhost:3000/api/onboarding/sample", {
        method: "POST",
        headers: ownerHeaders,
      })
    );
    expect(createRes.status).toBe(201);
    const createJson = (await createRes.json()) as {
      sampleBatch: { recordCounts: { students: number; payments: number; attendance: number; leads: number } };
    };
    expect(createJson.sampleBatch.recordCounts.students).toBe(12);
    expect(createJson.sampleBatch.recordCounts.payments).toBe(8);

    // Duplicate sample batch prevented
    const dupRes = await samplePostHandler(
      new Request("http://localhost:3000/api/onboarding/sample", {
        method: "POST",
        headers: ownerHeaders,
      })
    );
    expect(dupRes.status).toBe(409);

    const db = await getDatabase();
    const todayIso = new Date().toISOString().slice(0, 10);

    // 1. Zero leakage into Daily Cash Closing
    const cash = computeSystemCashBreakdownPaise(db.payments, tenantId, todayIso);
    expect(cash.systemCashPaise).toBe(0);

    // 2. Zero leakage into Financial Reports
    const reportsRes = await reportsGetHandler(
      new Request("http://localhost:3000/api/reports", {
        headers: ownerHeaders,
      })
    );
    expect(reportsRes.status).toBe(200);
    const reportsJson = (await reportsRes.json()) as {
      metrics: { totalCollections: number };
      csvExports: { students: string; payments: string; attendance: string };
    };
    expect(reportsJson.metrics.totalCollections).toBe(0);
    expect(reportsJson.csvExports.students).not.toContain("smp-");
    expect(reportsJson.csvExports.payments).not.toContain("SMP-");
    expect(reportsJson.csvExports.attendance).not.toContain("smp-");

    // 3. Zero leakage into real setup checklist completion
    const dash = computeDashboardPayload({
      db,
      securityContext: {
        tenantId,
        userId: `usr-${tenantId}-owner`,
        userName: "Meera Nair",
        role: "OWNER",
        canonicalRole: "LIBRARY_OWNER",
        isOwnerOrAdmin: true,
        isAuthorized: true,
      },
    });
    expect(dash.setupChecklist?.steps.find((s) => s.id === "add_student")?.completed).toBe(false);
    expect(dash.setupChecklist?.steps.find((s) => s.id === "first_payment")?.completed).toBe(false);

    // 4. Zero leakage into Public Branch Showcase availability (if published)
    const bIdx = db.branches!.findIndex((b) => b.tenantId === tenantId);
    db.branches![bIdx] = { ...db.branches![bIdx], publicStatus: "PUBLISHED" };
    const pub = resolvePublicBranchShowcase({
      db,
      slugOrCode: db.branches![bIdx].code,
      includeAvailability: true,
    });
    expect(pub.ok).toBe(true);
    if (pub.ok) {
      expect(pub.showcase.branch.availableSeats).toBeNull();
    }

    // 5. One-tap removal cleans up only sample records
    const delRes = await sampleDeleteHandler(
      new Request("http://localhost:3000/api/onboarding/sample", {
        method: "DELETE",
        headers: ownerHeaders,
      })
    );
    expect(delRes.status).toBe(200);
    const delJson = (await delRes.json()) as { removed: { students: number; payments: number } };
    expect(delJson.removed.students).toBe(12);
    expect(delJson.removed.payments).toBe(8);

    const dbAfter = await getDatabase();
    expect(dbAfter.students.filter((s) => s.tenantId === tenantId)).toHaveLength(0);
    expect(dbAfter.payments.filter((p) => p.tenantId === tenantId)).toHaveLength(0);
    expect(dbAfter.shifts.filter((sh) => sh.tenantId === tenantId).length).toBeGreaterThan(0);
  });

  it("supports startWithSample on signup-trial and DELETE /api/guides to reset per-user page tours", async () => {
    const res = await signupTrialPost(
      new Request("http://localhost:3000/api/auth/signup-trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Kabir Sen",
          libraryName: "Pragya Guided Hub",
          city: "Delhi",
          email: `kabir.${Date.now()}@pragyaguided.in`,
          phone: "9811122233",
          password: "Password@123",
          seatCount: "51-150",
          shiftPattern: "3_SHIFTS",
          planInterest: "DEMO",
          startWithSample: true,
        }),
      })
    );
    expect(res.status).toBe(201);
    const { tenantId } = (await res.json()) as { tenantId: string };

    const headers = {
      "x-tenant-id": tenantId,
      "x-user-role": "OWNER",
      "x-user-id": `usr-${tenantId}-owner`,
    };

    const g1 = await guidesGetHandler(
      new Request("http://localhost:3000/api/guides?module=dashboard", { headers })
    );
    const g1Json = (await g1.json()) as {
      sampleBatch?: { recordCounts: { students: number } } | null;
      guides: Array<{ showIntro: boolean }>;
    };
    expect(g1Json.sampleBatch?.recordCounts.students).toBe(12);
    expect(g1Json.guides[0]?.showIntro).toBe(true);

    await guideProgressPostHandler(
      new Request("http://localhost:3000/api/guides/dashboard/progress", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ status: "completed" }),
      }),
      { params: Promise.resolve({ id: "dashboard" }) }
    );

    const gAfterMark = await guidesGetHandler(
      new Request("http://localhost:3000/api/guides?module=dashboard", { headers })
    );
    expect(
      ((await gAfterMark.json()) as { guides: Array<{ showIntro: boolean }> }).guides[0]?.showIntro
    ).toBe(false);

    const resetRes = await guidesDeleteHandler(
      new Request("http://localhost:3000/api/guides", {
        method: "DELETE",
        headers,
      })
    );
    expect(resetRes.status).toBe(200);

    const gAfterReset = await guidesGetHandler(
      new Request("http://localhost:3000/api/guides?module=dashboard", { headers })
    );
    expect(
      ((await gAfterReset.json()) as { guides: Array<{ showIntro: boolean }> }).guides[0]?.showIntro
    ).toBe(true);
  });
});
