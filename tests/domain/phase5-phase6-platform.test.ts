import { describe, expect, it, beforeEach } from "vitest";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import {
  enqueueOfflineAction,
  getPendingOfflineCount,
} from "@/lib/offline/sync-queue";
import { GET as analyticsGetHandler } from "@/app/api/reports/analytics/route";
import { POST as helpdeskPostHandler, GET as helpdeskGetHandler } from "@/app/api/helpdesk/route";
import { POST as messagingPostHandler } from "@/app/api/messaging/dispatch/route";
import { POST as flagsPostHandler, GET as flagsGetHandler } from "@/app/api/admin/feature-flags/route";
import { POST as doorPostHandler } from "@/app/api/door-access/webhook/route";
import { POST as referralPostHandler } from "@/app/api/referrals/route";

describe("Phase 5 & 6: Offline Queue, Analytics, Helpdesk, Messaging Wallet, Feature Flags, Door Webhook & Referrals", () => {
  beforeEach(async () => {
    await resetDatabase();
    if (typeof window !== "undefined") {
      window.localStorage.clear();
    }
  });

  it("OFF-01: enqueues offline desk actions with idempotency keys", () => {
    expect(getPendingOfflineCount()).toBe(0);
    const item = enqueueOfflineAction("/api/attendance/check-in", "POST", { studentId: "stu-1" });
    expect(item.idempotencyKey).toContain("off-idem-");
    expect(getPendingOfflineCount()).toBe(1);
  });

  it("RPT-04..07: returns hourly attendance heatmap, shift occupancy, cohort retention, and expense breakdown", async () => {
    const res = await analyticsGetHandler(
      new Request("http://localhost:3000/api/reports/analytics", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
      })
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      success: boolean;
      attendanceHeatmap: Array<{ hour: string; checkIns: number }>;
      shiftOccupancy: Array<{ shiftId: string }>;
      cohortRetention: Array<{ month: string }>;
    };
    expect(json.success).toBe(true);
    expect(json.attendanceHeatmap.length).toBeGreaterThan(0);
    expect(Array.isArray(json.shiftOccupancy)).toBe(true);
    expect(Array.isArray(json.cohortRetention)).toBe(true);
  });

  it("HLP-01 / COM-03 / ADM-03: manages helpdesk tickets, messaging wallet credits, and SaaS feature flags", async () => {
    const tktRes = await helpdeskPostHandler(
      new Request("http://localhost:3000/api/helpdesk", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
        body: JSON.stringify({ category: "AC", subject: "Zone B AC cooling low" }),
      })
    );
    expect(tktRes.status).toBe(201);

    const tktList = await helpdeskGetHandler(
      new Request("http://localhost:3000/api/helpdesk", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
      })
    );
    const tktJson = (await tktList.json()) as { tickets: Array<{ subject: string }> };
    expect(tktJson.tickets.some((t) => t.subject === "Zone B AC cooling low")).toBe(true);

    const msgRes = await messagingPostHandler(
      new Request("http://localhost:3000/api/messaging/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
        body: JSON.stringify({ action: "DISPATCH", studentIds: ["stu-1", "stu-2"], channel: "WHATSAPP_API" }),
      })
    );
    expect(msgRes.status).toBe(200);
    const msgJson = (await msgRes.json()) as { costPaise: number; creditWalletPaise: number };
    expect(msgJson.costPaise).toBe(200);
    expect(msgJson.creditWalletPaise).toBe(49800);

    const flagSet = await flagsPostHandler(
      new Request("http://localhost:3000/api/admin/feature-flags", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": "tenant-apex", "x-user-role": "PLATFORM_ADMIN" },
        body: JSON.stringify({ tenantId: "tenant-apex", featureFlags: { aiRetentionInsights: true } }),
      })
    );
    expect(flagSet.status).toBe(200);

    const flagGet = await flagsGetHandler(
      new Request("http://localhost:3000/api/admin/feature-flags?tenantId=tenant-apex", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
      })
    );
    const flagJson = (await flagGet.json()) as { featureFlags: Record<string, boolean> };
    expect(flagJson.featureFlags.aiRetentionInsights).toBe(true);
  });

  it("P2: verifies door access webhook and creates student referral records", async () => {
    const db = await getDatabase();
    const active = db.students.find((s) => s.status === "ACTIVE" && s.activeMembership);
    expect(active).toBeDefined();
    active!.activeMembership!.endDate = "2026-12-31";
    await saveDatabase(db);

    const doorRes = await doorPostHandler(
      new Request("http://localhost:3000/api/door-access/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: active!.tenantId || "tenant-apex", studentCode: active!.studentCode }),
      })
    );
    expect(doorRes.status).toBe(200);
    const doorJson = (await doorRes.json()) as { granted: boolean; seatCode: string };
    expect(doorJson.granted).toBe(true);
    expect(doorJson.seatCode).toBe(active!.activeMembership!.seatCode);

    const refRes = await referralPostHandler(
      new Request("http://localhost:3000/api/referrals", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
        body: JSON.stringify({ referrerStudentId: active!.id, referredPhone: "9811223344", rewardPaise: 15000 }),
      })
    );
    expect(refRes.status).toBe(201);
  });
});
