import { describe, it, expect, beforeEach } from "vitest";
import { resetDatabase, getDatabase, saveDatabase } from "@/lib/db";
import { computeDashboardPayload } from "@/lib/domain/dashboard-engine";
import { computeDuesAgeing } from "@/lib/domain/dues-ageing";
import { GET as dashboardGetHandler } from "@/app/api/dashboard/route";
import { POST as dashboardPrefsHandler } from "@/app/api/dashboard/preferences/route";
import { POST as focusEventHandler } from "@/app/api/dashboard/focus-event/route";
import { POST as cronLifecycleHandler } from "@/app/api/cron/lifecycle/route";
import { POST as settingsPostHandler } from "@/app/api/settings/route";
import type { DashboardPayload } from "@/lib/domain/dashboard-engine";

describe("StudySpace — Dashboard (Home) Engine, API, RBAC & Personalisation", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("omits financial blocks and money amounts for Front Desk while honoring per-user overrides", async () => {
    // 1. Standard Front Desk Operator (no financial permissions)
    const fdRes = await dashboardGetHandler(
      new Request("http://localhost:3000/api/dashboard", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "RECEPTIONIST",
          "x-user-id": "usr-apex-desk",
        },
      })
    );
    expect(fdRes.status).toBe(200);
    const fdData = (await fdRes.json()) as DashboardPayload;

    expect(fdData.permissions.canViewFinancials).toBe(false);
    expect(fdData.tiles?.some((t) => t.id === "collection_today")).toBe(false);
    expect(fdData.tiles?.some((t) => t.id === "dues_outstanding")).toBe(false);
    expect(fdData.availableTileIds).not.toContain("collection_today");
    expect(fdData.availableTileIds).not.toContain("dues_outstanding");
    expect(fdData.trend?.allowedMetrics).toEqual(["attendance"]);
    expect(fdData.focus.some((f) => f.rule === "collect_dues")).toBe(false);
    expect(fdData.focus.every((f) => f.amountPaise === undefined)).toBe(true);
    expect(fdData.monthEndSummary).toBeUndefined();
    expect(fdData.todaySummary).toBeUndefined();
    expect(fdData.moduleStats?.payments).toBeUndefined();
    expect(fdData.moduleStats?.expenses).toBeUndefined();
    expect(fdData.moduleStats?.financeControls).toBeUndefined();
    expect(fdData.moduleStats?.subscription).toBeUndefined();
    expect(fdData.moduleStats?.dailyClosing.todayCashPaise).toBeUndefined();
    expect(fdData.moduleStats?.seats.totalCount).toBeGreaterThan(0);
    expect(fdData.analytics?.paymentMixByRange).toBeUndefined();
    expect(fdData.analytics?.duesAgeingSummary).toBeUndefined();
    expect(fdData.analytics?.seatTypeBreakdown).toBeDefined();

    // 2. Owner sees financial tiles and staff names in activity
    const ownerRes = await dashboardGetHandler(
      new Request("http://localhost:3000/api/dashboard", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
          "x-user-id": "usr-apex-owner",
        },
      })
    );
    expect(ownerRes.status).toBe(200);
    const ownerData = (await ownerRes.json()) as DashboardPayload;
    expect(ownerData.permissions.canViewFinancials).toBe(true);
    expect(ownerData.tiles?.some((t) => t.id === "collection_today")).toBe(true);
    expect(ownerData.tiles?.some((t) => t.id === "dues_outstanding")).toBe(true);
    expect(ownerData.todaySummary).toBeDefined();
    expect(ownerData.trend?.allowedMetrics).toEqual(["attendance", "collection"]);
    expect(ownerData.moduleStats?.payments?.collectionByRangePaise["30d"]).toBeGreaterThanOrEqual(0);
    expect(ownerData.moduleStats?.subscription?.maxSeats).toBeGreaterThan(0);
    expect(ownerData.analytics?.paymentMixByRange?.["30d"]).toBeDefined();
    expect(ownerData.analytics?.duesAgeingSummary).toBeDefined();
    expect(ownerData.analytics?.attendanceHeatmap?.byRange["7d"].matrix.length).toBe(7);

    // 3. Custom per-user override granting financial view to a Front Desk user unlocks money tiles
    const db = await getDatabase();
    const overridePayload = computeDashboardPayload({
      db,
      securityContext: {
        tenantId: "tenant-apex",
        userId: "usr-apex-desk",
        userName: "Front Desk",
        role: "RECEPTIONIST",
        canonicalRole: "FRONT_DESK_OPERATOR",
        isOwnerOrAdmin: false,
        isAuthorized: true,
        permissionOverrides: { REPORTS_FINANCIAL_VIEW: true },
      },
    });
    expect(overridePayload.permissions.canViewFinancials).toBe(true);
    expect(overridePayload.tiles?.some((t) => t.id === "collection_today")).toBe(true);
  });

  it("isolates tenant & branch scope on the server", async () => {
    const zenithRes = await dashboardGetHandler(
      new Request("http://localhost:3000/api/dashboard", {
        headers: {
          "x-tenant-id": "tenant-zenith",
          "x-user-role": "OWNER",
          "x-user-id": "usr-zenith-owner",
        },
      })
    );
    expect(zenithRes.status).toBe(200);
    const zenithData = (await zenithRes.json()) as DashboardPayload;

    const apexRes = await dashboardGetHandler(
      new Request("http://localhost:3000/api/dashboard", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
          "x-user-id": "usr-apex-owner",
        },
      })
    );
    const apexData = (await apexRes.json()) as DashboardPayload;
    expect(zenithData.branchName).not.toBe(apexData.branchName);
    expect(zenithData.live.capacity).not.toBe(apexData.live.capacity);
  });

  it("shows Setup Checklist for brand-new library and hides empty metrics until setup completes", async () => {
    const db = await getDatabase();
    const emptyTenantDb = {
      ...db,
      tenants: [
        {
          id: "tenant-fresh",
          name: "Fresh Hall",
          code: "FRH",
          status: "ACTIVE" as const,
          subscriptionPlan: "PRO" as const,
          timezone: "Asia/Kolkata",
          receiptPrefix: "FRH",
          createdAt: new Date().toISOString(),
        },
      ],
      branches: [
        {
          id: "branch-fresh",
          tenantId: "tenant-fresh",
          name: "Main Hall",
          code: "MAIN",
          receiptPrefix: "FRH",
          gracePeriodDays: 3,
          expiringWindowDays: 7,
          seatHoldMinutes: 10,
          isDefault: true,
          isActive: true,
          createdAt: new Date().toISOString(),
        },
      ],
      plans: [],
      seats: [],
      students: [],
      payments: [],
      attendances: [],
      attendance: [],
      activeSessions: [],
      dailyClosings: [],
      expenses: [],
      waitlist: [],
    };

    const payload = computeDashboardPayload({
      db: emptyTenantDb,
      securityContext: {
        tenantId: "tenant-fresh",
        userId: "usr-fresh",
        userName: "Founder",
        role: "OWNER",
        canonicalRole: "LIBRARY_OWNER",
        isOwnerOrAdmin: true,
        isAuthorized: true,
      },
    });

    expect(payload.setupChecklist?.completedCount).toBe(1);
    expect(payload.setupChecklist?.totalCount).toBe(12);
    expect(payload.setupChecklist?.percentComplete).toBe(20);
    expect(payload.setupChecklist?.requiredCompletedCount).toBe(0);
    expect(payload.setupChecklist?.requiredTotalCount).toBe(3);
    expect(payload.setupChecklist?.roleMode).toBe("OWNER");
    expect(payload.tiles).toBeUndefined();
    expect(payload.trend).toBeUndefined();
    expect(payload.focus[0]?.rule).toBe("setup_incomplete");

    // Front desk never sees setup checklist
    const deskPayload = computeDashboardPayload({
      db: emptyTenantDb,
      securityContext: {
        tenantId: "tenant-fresh",
        userId: "usr-desk",
        userName: "Front Desk",
        role: "RECEPTIONIST",
        canonicalRole: "FRONT_DESK_OPERATOR",
        isOwnerOrAdmin: false,
        isAuthorized: true,
      },
    });
    expect(deskPayload.setupChecklist).toBeUndefined();
    expect(deskPayload.focus.some((f) => f.rule === "setup_incomplete")).toBe(
      false
    );
    expect(
      deskPayload.allFocus.some((f) => f.rule === "setup_incomplete")
    ).toBe(false);
  });

  it("applies IST time-of-day re-ranking and month-end dues ageing summary", async () => {
    const db = await getDatabase();
    // 2026-12-29 23:15 IST -> 17:45 UTC (after 11:00 PM branch closing + last 5 days of Dec)
    const afterClosingMonthEnd = new Date("2026-12-29T17:45:00Z");

    const payload = computeDashboardPayload({
      db,
      securityContext: {
        tenantId: "tenant-apex",
        userId: "usr-apex-owner",
        userName: "Anuraj",
        role: "OWNER",
        canonicalRole: "LIBRARY_OWNER",
        isOwnerOrAdmin: true,
        isAuthorized: true,
      },
      now: afterClosingMonthEnd,
    });

    expect(payload.timeOfDayPhase).toBe("AFTER_CLOSING");
    expect(payload.isMonthEndWeek).toBe(true);
    expect(payload.monthEndSummary).toBeDefined();
    expect(payload.monthEndSummary?.standardBuckets).toHaveProperty("0-30d");
    expect(payload.monthEndSummary?.standardBuckets).toHaveProperty("90+d");
    expect(payload.focus.some((f) => f.rule === "daily_closing_pending")).toBe(true);
  });

  it("computes standard 0-30 / 31-60 / 61-90 / 90+ ageing buckets cleanly", async () => {
    const db = await getDatabase();
    const ageing = computeDuesAgeing(db.students, "2026-12-31");
    expect(ageing.standardBuckets).toHaveProperty("0-30d");
    expect(ageing.standardBuckets).toHaveProperty("31-60d");
    expect(ageing.standardBuckets).toHaveProperty("61-90d");
    expect(ageing.standardBuckets).toHaveProperty("90+d");
  });

  it("persists per-user tile choices, blocks unauthorized tiles and high-priority dismiss/snooze", async () => {
    const db = await getDatabase();
    const expiredStudent = db.students.find(
      (s) => s.tenantId === "tenant-apex" && s.activeMembership
    );
    if (expiredStudent?.activeMembership) {
      const threeDaysAgo = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
      expiredStudent.activeMembership.endDate = threeDaysAgo;
      const membershipRow = db.memberships?.find(
        (m) => m.id === expiredStudent.activeMembership!.id
      );
      if (membershipRow && "endDate" in membershipRow) {
        membershipRow.endDate = threeDaysAgo;
      }
      await saveDatabase(db);
    }

    // Front Desk tries saving money tile -> 403
    const forbiddenTileRes = await dashboardPrefsHandler(
      new Request("http://localhost:3000/api/dashboard/preferences", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "RECEPTIONIST",
          "x-user-id": "usr-apex-desk",
        },
        body: JSON.stringify({
          action: "set_tiles",
          tileIds: ["collection_today", "active_students", "occupancy"],
        }),
      })
    );
    expect(forbiddenTileRes.status).toBe(403);

    // Owner tries dismissing high-priority collect_dues -> 400
    const highDismissRes = await dashboardPrefsHandler(
      new Request("http://localhost:3000/api/dashboard/preferences", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
          "x-user-id": "usr-apex-owner",
        },
        body: JSON.stringify({
          action: "dismiss_rule",
          ruleId: "collect_dues",
        }),
      })
    );
    expect(highDismissRes.status).toBe(400);

    // Owner saves custom tile selection & dismisses medium rule
    const saveTilesRes = await dashboardPrefsHandler(
      new Request("http://localhost:3000/api/dashboard/preferences", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
          "x-user-id": "usr-apex-owner",
        },
        body: JSON.stringify({
          action: "set_tiles",
          tileIds: ["inside_now", "occupancy", "renewal_rate", "new_admissions"],
        }),
      })
    );
    expect(saveTilesRes.status).toBe(200);

    const snoozeRes = await dashboardPrefsHandler(
      new Request("http://localhost:3000/api/dashboard/preferences", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
          "x-user-id": "usr-apex-owner",
        },
        body: JSON.stringify({
          action: "snooze_rule",
          ruleId: "ended_not_renewed",
          days: 7,
        }),
      })
    );
    expect(snoozeRes.status).toBe(200);

    const verifyRes = await dashboardGetHandler(
      new Request("http://localhost:3000/api/dashboard", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
          "x-user-id": "usr-apex-owner",
        },
      })
    );
    const verified = (await verifyRes.json()) as DashboardPayload;
    expect(verified.selectedTileIds).toEqual([
      "inside_now",
      "occupancy",
      "renewal_rate",
      "new_admissions",
    ]);
    expect(verified.allFocus.some((f) => f.rule === "ended_not_renewed")).toBe(false);
    expect(verified.snoozedOrDismissedRules).toContain("ended_not_renewed");
  });

  it("logs focus recommendation events, respects Settings rule toggles, and writes nightly DailyBranchSummary", async () => {
    const evtRes = await focusEventHandler(
      new Request("http://localhost:3000/api/dashboard/focus-event", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
          "x-user-id": "usr-apex-owner",
        },
        body: JSON.stringify({
          ruleId: "collect_dues",
          eventType: "ACTIONED",
          countAtTime: 2,
        }),
      })
    );
    expect(evtRes.status).toBe(201);

    // Owner switches off ended_not_renewed in Settings
    const settingsRes = await settingsPostHandler(
      new Request("http://localhost:3000/api/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({
          focusRulesConfig: {
            enabledRules: { ended_not_renewed: false },
          },
        }),
      })
    );
    expect(settingsRes.status).toBe(200);

    // Cron writes DailyBranchSummary
    const cronRes = await cronLifecycleHandler(
      new Request("http://localhost:3000/api/cron/lifecycle", {
        method: "POST",
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "PLATFORM_ADMIN",
        },
      })
    );
    expect(cronRes.status).toBe(200);
    const cronJson = (await cronRes.json()) as { summariesWritten: number };
    expect(cronJson.summariesWritten).toBeGreaterThan(0);

    const dbAfter = await getDatabase();
    expect((dbAfter.dailySummaries ?? []).length).toBeGreaterThan(0);
    expect((dbAfter.focusEvents ?? []).length).toBeGreaterThan(0);

    // Lead/seat-hold rules are accepted by both focus-event and preferences endpoints
    const leadEvtRes = await focusEventHandler(
      new Request("http://localhost:3000/api/dashboard/focus-event", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({
          ruleId: "leads_new_uncontacted",
          eventType: "ACTIONED",
          countAtTime: 1,
        }),
      })
    );
    expect(leadEvtRes.status).toBe(201);

    const coldSnoozeRes = await dashboardPrefsHandler(
      new Request("http://localhost:3000/api/dashboard/preferences", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({
          action: "snooze_rule",
          ruleId: "leads_going_cold",
          days: 1,
        }),
      })
    );
    expect(coldSnoozeRes.status).toBe(200);
  });
});
