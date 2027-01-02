import { describe, expect, it, beforeEach } from "vitest";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import { GET as analyticsGet } from "@/app/api/analytics/route";
import { GET as legacyReportsAnalyticsGet } from "@/app/api/reports/analytics/route";
import { computeAnalyticsPayload } from "@/lib/domain/analytics-engine";
import { DEFAULT_LEADS_CONFIG } from "@/lib/domain/student-leads";

describe("Analytics Module (/api/analytics & analytics-engine)", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("validates date query bounds cleanly and rejects reversed ranges with HTTP 400", async () => {
    const badFormat = await analyticsGet(
      new Request("http://localhost:3000/api/analytics?from=2026-13-01", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
      })
    );
    expect(badFormat.status).toBe(400);

    const reversed = await analyticsGet(
      new Request(
        "http://localhost:3000/api/analytics?from=2026-12-20&to=2026-12-01",
        {
          headers: { "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
        }
      )
    );
    expect(reversed.status).toBe(400);
  });

  it("computes full 06:00-23:00 heatmap (18 hours), floor/zone yield, lifecycle, and anonymized silent churn without raw PII", async () => {
    const db = await getDatabase();
    const todayIso = new Date().toISOString().slice(0, 10);
    const oldCheckIn = new Date(Date.now() - 20 * 86_400_000)
      .toISOString()
      .slice(0, 10);

    const target = db.students.find(
      (s) => (s.tenantId || "tenant-apex") === "tenant-apex" && s.status === "ACTIVE"
    )!;
    target.joinDate = oldCheckIn;
    target.phone = "+919876543210";
    target.email = "private-member@example.com";

    // Add an evening check-in (19:30 -> hour 19) to ensure hours >= 18:00 are retained
    db.attendance = [
      {
        id: "att-evening-1",
        tenantId: "tenant-apex",
        studentId: target.id,
        studentName: target.fullName,
        studentPhone: target.phone,
        seatCode: target.activeMembership?.seatCode || "A-1",
        shiftId: target.activeMembership?.shiftId || "shift-evening",
        shiftName: target.activeMembership?.shiftName || "Evening",
        date: todayIso,
        timestamp: "07:30 PM",
        type: "CHECK_IN",
        source: "QR_SCAN",
      },
      {
        id: "att-evening-out",
        tenantId: "tenant-apex",
        studentId: target.id,
        studentName: target.fullName,
        studentPhone: target.phone,
        seatCode: target.activeMembership?.seatCode || "A-1",
        shiftId: target.activeMembership?.shiftId || "shift-evening",
        shiftName: target.activeMembership?.shiftName || "Evening",
        date: todayIso,
        timestamp: "09:00 PM",
        type: "CHECK_OUT",
        durationMinutes: 90,
        overstayStatus: "ON_TIME",
        overstayMinutes: 0,
      },
    ];
    await saveDatabase(db);

    const payload = computeAnalyticsPayload({
      db,
      todayIso,
      filters: { from: oldCheckIn, to: todayIso },
      permissions: {
        canViewFinancials: true,
        canViewLeads: true,
        attendanceEnabled: true,
      },
      leadsConfig: DEFAULT_LEADS_CONFIG,
    });

    expect(payload.spaceUtilization.attendanceHeatmap).toHaveLength(18);
    const eveningSlot = payload.spaceUtilization.attendanceHeatmap.find(
      (h) => h.hour === "19:00"
    );
    expect(eveningSlot?.checkIns).toBe(1);
    expect(payload.attendancePatterns?.avgSessionMinutes).toBe(90);
    expect(payload.attendancePatterns?.sourceBreakdown[0]?.source).toBe("QR_SCAN");
    expect(payload.retentionAndChurn.monthlyLifecycle).toHaveLength(6);

    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain("+919876543210");
    expect(serialized).not.toContain("private-member@example.com");
  });

  it("strips financial intelligence for non-financial roles while keeping funnel & legacy /api/reports/analytics working", async () => {
    const db = await getDatabase();
    const todayIso = new Date().toISOString().slice(0, 10);

    const restricted = computeAnalyticsPayload({
      db,
      todayIso,
      filters: {},
      permissions: {
        canViewFinancials: false,
        canViewLeads: true,
        attendanceEnabled: true,
      },
      leadsConfig: DEFAULT_LEADS_CONFIG,
    });
    expect(restricted.headline.collectionsPaise).toBeNull();
    expect(restricted.headline.arpsPaise).toBeNull();
    expect(restricted.revenueIntelligence).toBeNull();
    expect(restricted.leadFunnel).not.toBeNull();

    const legacyRes = await legacyReportsAnalyticsGet(
      new Request("http://localhost:3000/api/reports/analytics", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
      })
    );
    expect(legacyRes.status).toBe(200);
    const legacyJson = (await legacyRes.json()) as {
      success: boolean;
      attendanceHeatmap: unknown[];
      shiftOccupancy: unknown[];
      cohortRetention: unknown[];
    };
    expect(legacyJson.success).toBe(true);
    expect(legacyJson.attendanceHeatmap).toHaveLength(18);
    expect(Array.isArray(legacyJson.shiftOccupancy)).toBe(true);
    expect(Array.isArray(legacyJson.cohortRetention)).toBe(true);
  });
});
