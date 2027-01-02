import { beforeEach, describe, expect, it } from "vitest";
import { getDatabase, resetDatabase } from "@/lib/db";
import { GET as reportsWorkspaceGet } from "@/app/api/reports/workspace/route";
import {
  computePreviousPeriodRange,
  computeReportDateRange,
  computeReportsPayload,
} from "@/lib/domain/reports-engine";

describe("Reports Workspace (/api/reports/workspace & reports-engine)", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("computes IST preset windows and equal-length comparison ranges cleanly", () => {
    expect(computeReportDateRange("today", "2027-01-15")).toEqual({
      from: "2027-01-15",
      to: "2027-01-15",
    });
    expect(computeReportDateRange("last_month", "2027-01-15")).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(computeReportDateRange("fy", "2027-01-15")).toEqual({
      from: "2026-04-01",
      to: "2027-01-15",
    });
    expect(computeReportDateRange("fy", "2027-05-10")).toEqual({
      from: "2027-04-01",
      to: "2027-05-10",
    });
    expect(computePreviousPeriodRange("2027-01-01", "2027-01-10")).toEqual({
      compareFrom: "2026-12-22",
      compareTo: "2026-12-31",
    });
  });

  it("validates date filters and enforces RBAC on GET /api/reports/workspace", async () => {
    const staffRes = await reportsWorkspaceGet(
      new Request("http://localhost:3000/api/reports/workspace", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "STAFF" },
      })
    );
    expect(staffRes.status).toBe(403);

    const badRange = await reportsWorkspaceGet(
      new Request(
        "http://localhost:3000/api/reports/workspace?from=2027-02-10&to=2027-02-01",
        { headers: { "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" } }
      )
    );
    expect(badRange.status).toBe(400);

    const ownerRes = await reportsWorkspaceGet(
      new Request("http://localhost:3000/api/reports/workspace", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
      })
    );
    expect(ownerRes.status).toBe(200);
    const json = await ownerRes.json();
    expect(json.success).toBe(true);
    expect(json.capabilities.canViewFinancials).toBe(true);
    expect(json.businessSummary.collections).not.toBeNull();
    expect(json.duesReport).not.toBeNull();
    expect(json.collectionsReport).not.toBeNull();
    expect(json.expensesReport).not.toBeNull();
  });

  it("strips all money fields server-side when canViewFinancials is false", async () => {
    const db = await getDatabase();
    const payload = computeReportsPayload({
      db,
      tenantId: "tenant-apex",
      todayIso: new Date().toISOString().slice(0, 10),
      libraryName: "Apex Study Library",
      canViewFinancials: false,
      attendanceEnabled: true,
    });

    expect(payload.capabilities.canViewFinancials).toBe(false);
    expect(payload.businessSummary.collections).toBeNull();
    expect(payload.businessSummary.expenses).toBeNull();
    expect(payload.businessSummary.profit).toBeNull();
    expect(payload.businessSummary.pendingDuesPaise).toBeNull();
    expect(payload.collectionsReport).toBeNull();
    expect(payload.duesReport).toBeNull();
    expect(payload.expensesReport).toBeNull();
    expect(payload.taxReport).toBeNull();
    if (payload.studentStatement) {
      expect(payload.studentStatement.totalPaidPaise).toBeNull();
      expect(payload.studentStatement.balanceDuePaise).toBeNull();
      expect(payload.studentStatement.payments).toBeNull();
    }
    expect(payload.occupancyReport.totalSeats).toBeGreaterThanOrEqual(0);
    expect(payload.renewalsReport.renewalRatePercent).toBeGreaterThanOrEqual(0);
  });
});
