import { beforeEach, describe, expect, it } from "vitest";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import { clearRateLimit } from "@/lib/domain/rate-limit";
import { POST as signupPost } from "@/app/api/auth/signup-trial/route";
import { GET as dataGet } from "@/app/api/data/route";
import { GET as settingsGet, POST as settingsPost } from "@/app/api/settings/route";
import { GET as onboardingGet } from "@/app/api/onboarding/state/route";
import { GET as dashboardGet } from "@/app/api/dashboard/route";
import { GET as attendanceGet } from "@/app/api/attendance/route";
import { POST as checkInPost } from "@/app/api/attendance/check-in/route";
import { GET as qrTokenGet } from "@/app/api/attendance/qr-token/route";
import { GET as lockersGet, POST as lockersPost } from "@/app/api/lockers/route";
import { GET as expensesGet, POST as expensesPost } from "@/app/api/expenses/route";
import { GET as helpdeskGet, POST as helpdeskPost } from "@/app/api/helpdesk/route";
import { GET as waitlistGet, POST as waitlistPost } from "@/app/api/waitlist/route";
import { GET as leadsGet, POST as leadsPost } from "@/app/api/student-leads/route";
import { GET as noticesGet, POST as noticesPost } from "@/app/api/notices/route";
import { POST as broadcastPost } from "@/app/api/students/broadcast/route";
import { GET as publicBranchGet } from "@/app/api/public/branches/[slug]/route";
import { getAppNavItems } from "@/lib/domain/app-nav";
import { resolveDisabledModuleForPath, type TenantModulesConfig } from "@/lib/domain/workspace-modules";

describe("Workspace Module Toggles (Attendance & Optional Modules)", () => {
  beforeEach(async () => {
    clearRateLimit();
    await resetDatabase();
  });

  it("cuts off attendance and toggled-off optional modules across APIs, dashboard, nav, and restores cleanly when turned back On", async () => {
    const signupRes = await signupPost(
      new Request("http://localhost:3000/api/auth/signup-trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Ritu Sharma",
          libraryName: "Minimal Study Space",
          city: "Indore",
          email: `ritu.${Date.now()}@studyspace.in`,
          phone: "9893011223",
          password: "Password@123",
          seatCount: "1-50",
          shiftPattern: "NO_SHIFTS",
          modules: {
            shifts: false,
            attendance: false,
            lockers: false,
            waitlist: false,
            expenses: false,
            financeControls: false,
            helpdesk: false,
            leads: false,
            notices: false,
            publicPage: false,
          },
        }),
      })
    );
    expect(signupRes.status).toBe(201);
    const created = (await signupRes.json()) as { tenantId: string };

    const ownerHeaders = {
      "Content-Type": "application/json",
      "x-tenant-id": created.tenantId,
      "x-user-role": "OWNER",
    };

    // Seed a branch slug check, seat, plan, & active student for attendance gate + tile filtering tests
    const db = await getDatabase();
    const branch = (db.branches ?? []).find((b) => b.tenantId === created.tenantId)!;
    branch.address = "12 MG Road, Indore";
    branch.phone = "9893011223";
    branch.openingHours = "06:00 AM - 10:00 PM";
    const seatId = `seat-${created.tenantId}-01`;
    const planId = `plan-${created.tenantId}-01`;
    db.seats.push({
      id: seatId,
      tenantId: created.tenantId,
      branchId: branch.id,
      seatCode: "S-01",
      floor: 1,
      type: "DEDICATED",
      status: "OCCUPIED",
    });
    db.plans.push({
      id: planId,
      tenantId: created.tenantId,
      branchId: branch.id,
      name: "Monthly Pass",
      durationDays: 30,
      basePrice: 1200,
      basePricePaise: 120000,
      isActive: true,
    });
    const stuId = `stu-${created.tenantId}-01`;
    db.students.push({
      id: stuId,
      tenantId: created.tenantId,
      branchId: branch.id,
      studentCode: "MSS-1001",
      fullName: "Amit Verma",
      phone: "9893011299",
      email: "amit@example.com",
      status: "ACTIVE",
      joinDate: "2026-12-01",
      deposit: 0,
      depositPaise: 0,
      kycDocType: "Aadhaar Card",
      activeMembership: {
        id: `mem-${created.tenantId}-01`,
        planId,
        planName: "Monthly Pass",
        shiftId: "shift-open",
        shiftName: "Full Day",
        seatId,
        seatCode: "S-01",
        startDate: "2026-12-01",
        endDate: "2027-12-31",
        fee: 1200,
        feePaise: 120000,
        paidAmount: 1200,
        paidAmountPaise: 120000,
        balanceDue: 0,
        balanceDuePaise: 0,
        status: "ACTIVE",
      },
    });
    await saveDatabase(db);

    // 1. /api/data & /api/settings & /api/onboarding/state reflect disabled modules
    const dataRes = await dataGet(
      new Request("http://localhost:3000/api/data", { headers: ownerHeaders })
    );
    const dataJson = (await dataRes.json()) as {
      tenantMeta: { modules?: TenantModulesConfig; shiftsEnabled?: boolean };
      shifts: unknown[];
      attendance: unknown[];
      lockers: unknown[];
      waitlist: unknown[];
      expenses: unknown[];
    };
    expect(dataJson.tenantMeta.modules?.attendance).toBe(false);
    expect(dataJson.tenantMeta.modules?.shifts).toBe(false);
    expect(dataJson.attendance).toEqual([]);
    expect(dataJson.lockers).toEqual([]);
    expect(dataJson.waitlist).toEqual([]);
    expect(dataJson.expenses).toEqual([]);

    const obRes = await onboardingGet(
      new Request("http://localhost:3000/api/onboarding/state", { headers: ownerHeaders })
    );
    const obJson = (await obRes.json()) as { modules: TenantModulesConfig };
    expect(obJson.modules.attendance).toBe(false);
    expect(obJson.modules.lockers).toBe(false);

    // 2. Dashboard strips attendance tiles/rules/steps and lead/check-in quick actions
    const dashRes = await dashboardGet(
      new Request("http://localhost:3000/api/dashboard", { headers: ownerHeaders })
    );
    expect(dashRes.status).toBe(200);
    const dashJson = (await dashRes.json()) as {
      modules?: TenantModulesConfig;
      live: { inside: number; overstayCount: number };
      quickActions: Array<{ id: string }>;
      setupChecklist?: { steps: Array<{ id: string }> };
      availableTileIds?: string[];
    };
    expect(dashJson.modules?.attendance).toBe(false);
    expect(dashJson.live.inside).toBe(0);
    if (dashJson.availableTileIds) {
      expect(dashJson.availableTileIds).not.toContain("inside_now");
    }
    expect(dashJson.quickActions.some((a) => a.id === "check_in")).toBe(false);
    expect(dashJson.quickActions.some((a) => a.id === "add_lead")).toBe(false);
    expect(dashJson.setupChecklist?.steps.some((s) => s.id === "first_checkin")).toBe(false);
    expect(dashJson.setupChecklist?.steps.some((s) => s.id === "gate_qr")).toBe(false);
    expect(dashJson.setupChecklist?.steps.some((s) => s.id === "reminders")).toBe(false);
    expect(dashJson.setupChecklist?.steps.some((s) => s.id === "public_page")).toBe(false);

    // 3. Attendance & all disabled module routes fail closed cleanly (403 / empty read for attendance hydration)
    const attGetRes = await attendanceGet(
      new Request("http://localhost:3000/api/attendance", { headers: ownerHeaders })
    );
    const attGetJson = (await attGetRes.json()) as { attendanceEnabled?: boolean };
    expect(attGetJson.attendanceEnabled).toBe(false);

    expect(
      (
        await checkInPost(
          new Request("http://localhost:3000/api/attendance/check-in", {
            method: "POST",
            headers: ownerHeaders,
            body: JSON.stringify({ studentId: stuId }),
          })
        )
      ).status
    ).toBe(403);
    expect(
      (
        await qrTokenGet(
          new Request("http://localhost:3000/api/attendance/qr-token", { headers: ownerHeaders })
        )
      ).status
    ).toBe(403);
    expect(
      (await lockersGet(new Request("http://localhost:3000/api/lockers", { headers: ownerHeaders }))).status
    ).toBe(403);
    expect(
      (
        await lockersPost(
          new Request("http://localhost:3000/api/lockers", {
            method: "POST",
            headers: ownerHeaders,
            body: JSON.stringify({ count: 2 }),
          })
        )
      ).status
    ).toBe(403);
    expect(
      (
        await expensesPost(
          new Request("http://localhost:3000/api/expenses", {
            method: "POST",
            headers: ownerHeaders,
            body: JSON.stringify({ category: "OTHER", amount: 500, description: "Paper" }),
          })
        )
      ).status
    ).toBe(403);
    expect(
      (await expensesGet(new Request("http://localhost:3000/api/expenses", { headers: ownerHeaders }))).status
    ).toBe(403);
    expect(
      (await helpdeskGet(new Request("http://localhost:3000/api/helpdesk", { headers: ownerHeaders }))).status
    ).toBe(403);
    expect(
      (
        await helpdeskPost(
          new Request("http://localhost:3000/api/helpdesk", {
            method: "POST",
            headers: ownerHeaders,
            body: JSON.stringify({ subject: "Wi-Fi slow" }),
          })
        )
      ).status
    ).toBe(403);
    expect(
      (await waitlistGet(new Request("http://localhost:3000/api/waitlist", { headers: ownerHeaders }))).status
    ).toBe(403);
    expect(
      (
        await waitlistPost(
          new Request("http://localhost:3000/api/waitlist", {
            method: "POST",
            headers: ownerHeaders,
            body: JSON.stringify({ studentName: "Rani", phone: "9893011224" }),
          })
        )
      ).status
    ).toBe(403);
    expect(
      (await leadsGet(new Request("http://localhost:3000/api/student-leads", { headers: ownerHeaders }))).status
    ).toBe(403);
    expect(
      (
        await leadsPost(
          new Request("http://localhost:3000/api/student-leads", {
            method: "POST",
            headers: ownerHeaders,
            body: JSON.stringify({ fullName: "Rani", phone: "9893011224" }),
          })
        )
      ).status
    ).toBe(403);
    expect(
      (await noticesGet(new Request("http://localhost:3000/api/notices", { headers: ownerHeaders }))).status
    ).toBe(403);
    const branchSlug = branch.slug || branch.code.toLowerCase();
    expect(
      (
        await publicBranchGet(
          new Request(`http://localhost:3000/api/public/branches/${branchSlug}`),
          { params: Promise.resolve({ slug: branchSlug }) }
        )
      ).status
    ).toBe(404);

    // 4. Nav filtering & path guards hide disabled modules cleanly
    const disabledMods = dataJson.tenantMeta.modules!;
    const navHrefs = getAppNavItems({
      isPlatformAdmin: false,
      locale: "en",
      labels: {
        home: "Dashboard",
        members: "Students",
        seats: "Seat Map",
        attendance: "Attendance",
        money: "Payments",
        reports: "Reports",
        settings: "Settings",
      },
      hasPermission: () => true,
      modules: disabledMods,
      expiringMembershipsCount: 0,
      leadsDueCount: 0,
      currentlyInsideCount: 0,
      duesOutstandingCount: 0,
    }).map((i) => i.href);
    expect(navHrefs).not.toContain("/attendance");
    expect(navHrefs).not.toContain("/lockers");
    expect(navHrefs).not.toContain("/waitlist");
    expect(navHrefs).not.toContain("/expenses");
    expect(navHrefs).not.toContain("/helpdesk");
    expect(navHrefs).not.toContain("/leads");
    expect(navHrefs).not.toContain("/notices");
    expect(navHrefs).not.toContain("/public-page");
    expect(resolveDisabledModuleForPath("/attendance", disabledMods)?.key).toBe("attendance");

    // 5. Turning modules back On in Settings restores access immediately
    const enableRes = await settingsPost(
      new Request("http://localhost:3000/api/settings", {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({
          modules: {
            attendance: true,
            lockers: true,
            expenses: true,
          },
        }),
      })
    );
    expect(enableRes.status).toBe(200);
    const setAfterRes = await settingsGet(
      new Request("http://localhost:3000/api/settings", { headers: ownerHeaders })
    );
    const setAfterJson = (await setAfterRes.json()) as { modules: TenantModulesConfig };
    expect(setAfterJson.modules.attendance).toBe(true);
    expect(setAfterJson.modules.lockers).toBe(true);
    expect(setAfterJson.modules.expenses).toBe(true);
    expect(setAfterJson.modules.helpdesk).toBe(false);

    expect(
      (await lockersGet(new Request("http://localhost:3000/api/lockers", { headers: ownerHeaders }))).status
    ).toBe(200);
    expect(
      (
        await checkInPost(
          new Request("http://localhost:3000/api/attendance/check-in", {
            method: "POST",
            headers: ownerHeaders,
            body: JSON.stringify({ studentId: stuId }),
          })
        )
      ).status
    ).toBe(200);
  });

  it("enforces plan and add-on entitlements for In-App notices and WhatsApp broadcasts", async () => {
    const ownerHeaders = {
      "Content-Type": "application/json",
      "x-tenant-id": "tenant-apex",
      "x-user-role": "OWNER",
    };

    const db = await getDatabase();
    const tenant = (db.tenants ?? []).find((t) => t.id === "tenant-apex")!;
    tenant.subscriptionPlan = "PRO";
    const { setTenantSubscriptionState } = await import("@/lib/domain/tenant-meta");
    setTenantSubscriptionState(db, "tenant-apex", (prev) => ({
      billingCycle: prev?.billingCycle ?? "MONTHLY",
      addons: [],
      autoRenew: true,
    }));
    await saveDatabase(db);

    // Growth (PRO) without add-ons blocks both IN_APP noticeboard and WHATSAPP broadcast
    const blockedNotice = await noticesPost(
      new Request("http://localhost:3000/api/notices", {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({ title: "Holiday", body: "Closed tomorrow" }),
      })
    );
    expect(blockedNotice.status).toBe(403);

    const blockedWa = await broadcastPost(
      new Request("http://localhost:3000/api/students/broadcast", {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({
          filter: "ALL",
          channel: "WHATSAPP",
          title: "Fee Reminder",
          message: "Please pay fees",
        }),
      })
    );
    expect(blockedWa.status).toBe(403);

    // Scale (ENTERPRISE) without WHATSAPP_PACK allows IN_APP but blocks WHATSAPP
    const db2 = await getDatabase();
    (db2.tenants ?? []).find((t) => t.id === "tenant-apex")!.subscriptionPlan = "ENTERPRISE";
    await saveDatabase(db2);

    const allowedNotice = await noticesPost(
      new Request("http://localhost:3000/api/notices", {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({ title: "Holiday", body: "Closed tomorrow" }),
      })
    );
    expect(allowedNotice.status).toBe(201);

    const stillBlockedWa = await broadcastPost(
      new Request("http://localhost:3000/api/students/broadcast", {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({
          filter: "ALL",
          channel: "WHATSAPP",
          title: "Fee Reminder",
          message: "Please pay fees",
        }),
      })
    );
    expect(stillBlockedWa.status).toBe(403);

    // Adding WHATSAPP_PACK unlocks WHATSAPP broadcast
    const db3 = await getDatabase();
    setTenantSubscriptionState(db3, "tenant-apex", (prev) => ({
      billingCycle: prev?.billingCycle ?? "MONTHLY",
      addons: ["WHATSAPP_PACK"],
      autoRenew: true,
    }));
    await saveDatabase(db3);

    const unlockedWa = await broadcastPost(
      new Request("http://localhost:3000/api/students/broadcast", {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({
          filter: "ALL",
          channel: "WHATSAPP",
          title: "Fee Reminder",
          message: "Please pay fees",
        }),
      })
    );
    expect(unlockedWa.status).toBe(200);
  });
});
