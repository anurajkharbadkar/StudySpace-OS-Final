import { describe, it, expect, beforeEach } from "vitest";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import { POST as createPassPost } from "@/app/api/memberships/create/route";
import { POST as changePlanPost } from "@/app/api/memberships/change-plan/route";
import { POST as cancelPassPost } from "@/app/api/memberships/cancel/route";
import { POST as pausePost } from "@/app/api/memberships/pause/route";
import { POST as resumePost } from "@/app/api/memberships/resume/route";
import { POST as plansPost } from "@/app/api/plans/route";
import { GET as exportMembershipsGet } from "@/app/api/reports/memberships/export/route";
import { POST as remindersPost } from "@/app/api/reminders/route";
import { POST as cronPost } from "@/app/api/cron/lifecycle/route";
import {
  computeMembershipMetrics,
  computeProRataPlanChange,
} from "@/lib/domain/membership-metrics";

describe("Memberships Lifecycle Full Suite (Phases 1-4)", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("computes integer-paise pro-rata adjustments and membership KPIs", () => {
    const proRata = computeProRataPlanChange({
      currentFeePaise: 100000,
      currentPaidPaise: 100000,
      currentStartDate: "2026-12-01",
      currentEndDate: "2026-12-31",
      newPlanPricePaise: 250000,
      asOfDate: "2026-12-16",
    });
    expect(proRata.totalDays).toBe(30);
    expect(proRata.remainingDays).toBe(15);
    expect(proRata.unusedCreditPaise).toBe(50000);
    expect(proRata.newBalanceDuePaise).toBe(200000);
  });

  it("enforces PRICE_OVERRIDE and back-date RBAC on /api/memberships/create", async () => {
    const db = await getDatabase();
    const targetStudent = db.students[0];
    targetStudent.activeMembership = undefined;
    targetStudent.status = "PENDING";
    const freeSeat = db.seats.find((s) => s.status === "AVAILABLE")!;
    await saveDatabase(db);

    const frontDeskDiscount = await createPassPost(
      new Request("http://localhost/api/memberships/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({
          studentId: targetStudent.id,
          planId: db.plans[0].id,
          shiftId: db.shifts[0].id,
          seatId: freeSeat.id,
          discountPaise: 10000,
        }),
      })
    );
    expect(frontDeskDiscount.status).toBe(403);

    const ownerOk = await createPassPost(
      new Request("http://localhost/api/memberships/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          studentId: targetStudent.id,
          planId: db.plans[0].id,
          shiftId: db.shifts[0].id,
          seatId: freeSeat.id,
          discountPaise: 10000,
          paidAmountPaise: 50000,
          method: "UPI",
        }),
      })
    );
    expect(ownerOk.status).toBe(200);
    const json = (await ownerOk.json()) as {
      membership: { feePaise: number; balanceDuePaise: number };
      receipt?: { receiptNo: string };
    };
    expect(json.receipt?.receiptNo).toBeTruthy();
    expect(json.membership.balanceDuePaise).toBeGreaterThanOrEqual(0);
  });

  it("handles mid-term pro-rata change-plan and RBAC-gated cancel + refund", async () => {
    const db = await getDatabase();
    const student = db.students.find((s) => s.activeMembership)!;
    const altPlan = db.plans[db.plans.length - 1];

    const changeRes = await changePlanPost(
      new Request("http://localhost/api/memberships/change-plan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          studentId: student.id,
          newPlanId: altPlan.id,
          paidAmountPaise: 10000,
          method: "UPI",
        }),
      })
    );
    expect(changeRes.status).toBe(200);

    const frontDeskCancel = await cancelPassPost(
      new Request("http://localhost/api/memberships/cancel", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({
          studentId: student.id,
          reason: "Student leaving early",
        }),
      })
    );
    expect(frontDeskCancel.status).toBe(403);

    const ownerCancel = await cancelPassPost(
      new Request("http://localhost/api/memberships/cancel", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          studentId: student.id,
          reason: "Relocated to home city",
          refundAmountPaise: 10000,
          method: "CASH",
        }),
      })
    );
    expect(ownerCancel.status).toBe(200);

    const after = await getDatabase();
    const updated = after.students.find((s) => s.id === student.id)!;
    expect(updated.activeMembership).toBeUndefined();
    expect(updated.status).toBe("EXITED");
  });

  it("enforces maxPauseDays, supports pause requests, and auto-resumes overdue pauses in cron", async () => {
    const db = await getDatabase();
    const s1 = db.students.find((s) => s.activeMembership)!;
    const future = new Date();
    future.setDate(future.getDate() + 25);
    s1.activeMembership!.endDate = future.toISOString().slice(0, 10);
    s1.activeMembership!.status = "ACTIVE";
    await saveDatabase(db);

    const overLimit = await pausePost(
      new Request("http://localhost/api/memberships/pause", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          studentId: s1.id,
          reason: "Extended break",
          pauseStartDate: "2026-12-01",
          expectedResumeDate: "2027-02-15",
        }),
      })
    );
    expect(overLimit.status).toBe(400);

    const pauseOk = await pausePost(
      new Request("http://localhost/api/memberships/pause", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          studentId: s1.id,
          reason: "Exam week leave",
          pauseStartDate: "2026-11-01",
          expectedResumeDate: "2026-11-05",
        }),
      })
    );
    expect(pauseOk.status).toBe(200);

    const cronRes = await cronPost(
      new Request("http://localhost/api/cron/lifecycle", {
        method: "POST",
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "PLATFORM_ADMIN",
        },
      })
    );
    expect(cronRes.status).toBe(200);

    const dbAfter = await getDatabase();
    expect(dbAfter.students.find((s) => s.id === s1.id)?.activeMembership?.status).toBe(
      "ACTIVE"
    );

    // Direct resume check for clean paused state error
    const resumeAlreadyActive = await resumePost(
      new Request("http://localhost/api/memberships/resume", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ studentId: s1.id }),
      })
    );
    expect(resumeAlreadyActive.status).toBe(400);
  });

  it("gates plan catalogue & memberships CSV export, and logs WhatsApp reminders + KPIs", async () => {
    const managerPlanAttempt = await plansPost(
      new Request("http://localhost/api/plans", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_MANAGER",
        },
        body: JSON.stringify({
          name: "Night Owl",
          durationDays: 30,
          basePrice: 899,
        }),
      })
    );
    expect(managerPlanAttempt.status).toBe(403);

    const ownerPlanOk = await plansPost(
      new Request("http://localhost/api/plans", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          name: "Day Pass",
          durationDays: 1,
          basePrice: 120,
          maxPauseDays: 0,
          seatType: "ROTATIONAL",
          shiftId: "shift-morning",
        }),
      })
    );
    expect(ownerPlanOk.status).toBe(201);

    const deskExportDenied = await exportMembershipsGet(
      new Request("http://localhost/api/reports/memberships/export", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
      })
    );
    expect(deskExportDenied.status).toBe(403);

    const ownerExportOk = await exportMembershipsGet(
      new Request("http://localhost/api/reports/memberships/export", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
      })
    );
    expect(ownerExportOk.status).toBe(200);
    expect(await ownerExportOk.text()).toContain("StudentCode,StudentName");

    const remRes = await remindersPost(
      new Request("http://localhost/api/reminders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          entries: [{ studentId: "stu-1", studentName: "Arjun Kumar", kind: "EXPIRY" }],
        }),
      })
    );
    expect(remRes.status).toBe(200);

    const db = await getDatabase();
    const kpis = computeMembershipMetrics({
      students: db.students,
      payments: db.payments,
      shifts: db.shifts,
      seats: db.seats,
      plans: db.plans,
      todayIso: "2026-12-08",
    });
    expect(kpis.occupancyByShift.length).toBeGreaterThan(0);
  });
});
