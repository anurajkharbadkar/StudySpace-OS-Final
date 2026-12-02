import { describe, it, expect } from "vitest";
import {
  backfillDefaultBranches,
  captureFinancialSnapshot,
  reconcileSnapshots,
} from "@/lib/domain/reconciliation";
import { createInitialDatabase } from "@/lib/db";
import {
  GET as branchesGetHandler,
  POST as branchesPostHandler,
} from "@/app/api/branches/route";

describe("Branch Model & Migration Reconciliation (SET-01, Step 2)", () => {
  it("backfills a default branch per tenant with zero financial discrepancy", () => {
    const db = createInitialDatabase();
    // Simulate legacy unbranched records
    db.branches = [];
    for (const s of db.students) {
      delete (s as { branchId?: string }).branchId;
    }

    const beforeApex = captureFinancialSnapshot(db, "tenant-apex");
    const { branchesCreated, recordsBackfilled } = backfillDefaultBranches(db);
    const afterApex = captureFinancialSnapshot(db, "tenant-apex");

    expect(branchesCreated).toBeGreaterThanOrEqual(1);
    expect(recordsBackfilled).toBeGreaterThanOrEqual(1);

    const rec = reconcileSnapshots(beforeApex, afterApex);
    expect(rec.matched).toBe(true);
    expect(rec.discrepancies).toEqual([]);
  });

  it("allows LIBRARY_OWNER to create a second branch while blocking FRONT_DESK_OPERATOR", async () => {
    const forbiddenRes = await branchesPostHandler(
      new Request("http://localhost:3000/api/branches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({ name: "Kothrud Branch", code: "KTH" }),
      })
    );
    expect(forbiddenRes.status).toBe(403);

    const createRes = await branchesPostHandler(
      new Request("http://localhost:3000/api/branches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          name: "Kothrud Branch",
          code: "KTH",
          gracePeriodDays: 5,
        }),
      })
    );
    expect(createRes.status).toBe(201);

    // Tenant Zenith must NOT see Apex's branches
    const zenithListRes = await branchesGetHandler(
      new Request("http://localhost:3000/api/branches", {
        headers: {
          "x-tenant-id": "tenant-zenith",
          "x-user-role": "LIBRARY_OWNER",
        },
      })
    );
    const zenithBody = (await zenithListRes.json()) as {
      branches: Array<{ code: string }>;
    };
    expect(zenithBody.branches.some((b) => b.code === "KTH")).toBe(false);
  });
});
