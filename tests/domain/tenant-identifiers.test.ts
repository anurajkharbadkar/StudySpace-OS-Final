import { beforeEach, describe, expect, it } from "vitest";
import { POST as signupTrialHandler } from "@/app/api/auth/signup-trial/route";
import { POST as branchesPostHandler } from "@/app/api/branches/route";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import { findBranchAndRedirectBySlugOrCode } from "@/lib/domain/public-branch";
import {
  allocateReceiptNumberInDb,
  allocateStudentCodeInDb,
} from "@/lib/domain/receipt-sequence";
import {
  allocateUniqueBranchSlug,
  allocateUniqueTenantCode,
  allocateUniqueTenantSlug,
  resolveBranchTenantIdsScope,
  resolveTenantBySlugOrCode,
} from "@/lib/domain/tenant-identifiers";
import type { Branch, Tenant } from "@/types";

function makeTenant(overrides: Partial<Tenant> & { id: string; name: string }): Tenant {
  return {
    code: "APX",
    status: "ACTIVE",
    subscriptionPlan: "PRO",
    timezone: "Asia/Kolkata",
    receiptPrefix: "APX",
    createdAt: "2027-01-01",
    ...overrides,
  };
}

function makeBranch(overrides: Partial<Branch> & { id: string; tenantId: string }): Branch {
  return {
    name: "Main Branch",
    code: "APX-01",
    receiptPrefix: "APX",
    gracePeriodDays: 3,
    expiringWindowDays: 7,
    seatHoldMinutes: 10,
    isDefault: true,
    isActive: true,
    createdAt: "2027-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("Scale-Safe Unique Slugs, Codes & Tenant Lookups", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("allocates globally unique tenant slugs and codes even for identical library names", () => {
    const existing: Tenant[] = [
      makeTenant({ id: "t-1", name: "Apex Study Library", slug: "apex-study-library", code: "APX" }),
    ];

    const slug2 = allocateUniqueTenantSlug(existing, "Apex Study Library", "Pune");
    expect(slug2).toBe("apex-study-library-pune");

    const code2 = allocateUniqueTenantCode(existing, "APX");
    expect(code2).toBe("APX2");

    existing.push(
      makeTenant({ id: "t-2", name: "Apex Study Library", slug: slug2, code: code2 })
    );

    const slug3 = allocateUniqueTenantSlug(existing, "Apex Study Library", "Pune");
    expect(slug3).toBe("apex-study-library-2");

    const code3 = allocateUniqueTenantCode(existing, "APX");
    expect(code3).toBe("APX3");

    // Avoids reserved platform routes like "login" or "dashboard"
    const reservedSlug = allocateUniqueTenantSlug([], "Login");
    expect(reservedSlug).not.toBe("login");
  });

  it("allocates unique branch slugs scoped by tenantSlug and respects previousSlugs history", () => {
    const branches: Branch[] = [
      makeBranch({
        id: "b-1",
        tenantId: "t-1",
        code: "MAIN",
        slug: "apex-study-library-main",
        previousSlugs: [
          { slug: "apex-study-library-pune-main", changedAt: new Date().toISOString() },
        ],
      }),
    ];

    const slugForSecondTenant = allocateUniqueBranchSlug({
      branches,
      tenantSlug: "apex-study-library-pune",
      branchNameOrCode: "main",
    });
    expect(slugForSecondTenant).toBe("apex-study-library-pune-main-2");
  });

  it("fails closed in findBranchAndRedirectBySlugOrCode when legacy branch.code collides across tenants", async () => {
    const db = await getDatabase();
    db.branches = [
      makeBranch({
        id: "b-a",
        tenantId: "tenant-apex",
        code: "APX-01",
        slug: "apex-jaipur-main",
        receiptPrefix: "APX",
      }),
      makeBranch({
        id: "b-b",
        tenantId: "tenant-apex-2",
        code: "APX-01",
        slug: "apex-pune-main",
        receiptPrefix: "APX",
      }),
    ];

    // Unique slugs always resolve cleanly to their exact branch
    expect(findBranchAndRedirectBySlugOrCode(db, "apex-jaipur-main").branch?.id).toBe("b-a");
    expect(findBranchAndRedirectBySlugOrCode(db, "apex-pune-main").branch?.id).toBe("b-b");

    // Shared branch code or receiptPrefix refuses silent wrong-tenant resolution
    const codeCollision = findBranchAndRedirectBySlugOrCode(db, "apx-01");
    expect(codeCollision.branch).toBeUndefined();
    expect(codeCollision.ambiguous).toBe(true);

    const prefixCollision = findBranchAndRedirectBySlugOrCode(db, "apx");
    expect(prefixCollision.branch).toBeUndefined();
    expect(prefixCollision.ambiguous).toBe(true);
  });

  it("fails closed in resolveTenantBySlugOrCode on shared receiptPrefix while resolving unique code/slug", () => {
    const tenants: Tenant[] = [
      makeTenant({ id: "t-1", name: "Apex Study Library", slug: "apex-jaipur", code: "APX", receiptPrefix: "APX" }),
      makeTenant({ id: "t-2", name: "Apex Study Library", slug: "apex-pune", code: "APX2", receiptPrefix: "APX" }),
    ];

    expect(resolveTenantBySlugOrCode(tenants, "apex-pune").tenant?.id).toBe("t-2");
    expect(resolveTenantBySlugOrCode(tenants, "APX2").tenant?.id).toBe("t-2");

    // Unique tenant.code APX still resolves even though receiptPrefix is shared
    expect(resolveTenantBySlugOrCode(tenants, "APX").tenant?.id).toBe("t-1");

    // Shared name without unique slug/code flags ambiguous
    const byName = resolveTenantBySlugOrCode(tenants, "apex-study-library", {
      allowNameMatch: true,
    });
    expect(byName.tenant).toBeUndefined();
    expect(byName.ambiguous).toBe(true);
  });

  it("narrows student branchCode scope by unique slug and allows shared codes across matching tenants", () => {
    const branches: Branch[] = [
      makeBranch({ id: "b-1", tenantId: "t-1", code: "APX-01", slug: "apex-jaipur-main" }),
      makeBranch({ id: "b-2", tenantId: "t-2", code: "APX-01", slug: "apex-pune-main" }),
    ];

    const bySlug = resolveBranchTenantIdsScope(branches, "apex-pune-main");
    expect(Array.from(bySlug ?? [])).toEqual(["t-2"]);

    const bySharedCode = resolveBranchTenantIdsScope(branches, "APX-01");
    expect(Array.from(bySharedCode ?? []).sort()).toEqual(["t-1", "t-2"]);
  });

  it("isolates receipt and student code counters per tenantId even when receiptPrefix matches", () => {
    const db = {
      payments: [] as Array<{ receiptNo: string; tenantId?: string }>,
      students: [] as Array<{ studentCode: string; tenantId?: string }>,
      counters: { receipts: {}, studentCodes: {} },
    };

    const r1 = allocateReceiptNumberInDb(db, "APX", 2027, "t-1");
    const r2 = allocateReceiptNumberInDb(db, "APX", 2027, "t-2");
    const r3 = allocateReceiptNumberInDb(db, "APX", 2027, "t-1");
    expect(r1).toBe("APX-2027-0001");
    expect(r2).toBe("APX-2027-0001");
    expect(r3).toBe("APX-2027-0002");

    const s1 = allocateStudentCodeInDb(db, "APX", "t-1");
    const s2 = allocateStudentCodeInDb(db, "APX", "t-2");
    expect(s1).toBe("APX-1001");
    expect(s2).toBe("APX-1001");
  });

  it("provisions non-colliding slugs & codes on duplicate trial signups and branch creations", async () => {
    const req1 = new Request("http://localhost:3000/api/auth/signup-trial", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.11" },
      body: JSON.stringify({
        fullName: "Owner One",
        libraryName: "Apex Study Library",
        city: "Jaipur",
        email: "owner1@apex-test.com",
        phone: "9800000011",
        password: "Password123!",
      }),
    });
    const res1 = await signupTrialHandler(req1);
    const json1 = (await res1.json()) as {
      success: boolean;
      tenantId: string;
      tenantSlug: string;
      tenantCode: string;
    };
    expect(res1.status).toBe(201);
    expect(json1.success).toBe(true);

    const req2 = new Request("http://localhost:3000/api/auth/signup-trial", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.12" },
      body: JSON.stringify({
        fullName: "Owner Two",
        libraryName: "Apex Study Library",
        city: "Delhi",
        email: "owner2@apex-test.com",
        phone: "9800000012",
        password: "Password123!",
      }),
    });
    const res2 = await signupTrialHandler(req2);
    const json2 = (await res2.json()) as {
      success: boolean;
      tenantId: string;
      tenantSlug: string;
      tenantCode: string;
    };
    expect(res2.status).toBe(201);
    expect(json2.success).toBe(true);
    expect(json2.tenantSlug).not.toBe(json1.tenantSlug);
    expect(json2.tenantCode).not.toBe(json1.tenantCode);

    // Ensure both tenants can create a branch with code "SOUTH" without omitting slug causing a 409 conflict
    const db = await getDatabase();
    const b1 = await branchesPostHandler(
      new Request("http://localhost:3000/api/branches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": json1.tenantId,
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({ name: "South Branch", code: "SOUTH" }),
      })
    );
    const b2 = await branchesPostHandler(
      new Request("http://localhost:3000/api/branches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": json2.tenantId,
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({ name: "South Branch", code: "SOUTH" }),
      })
    );
    expect(b1.status).toBe(201);
    expect(b2.status).toBe(201);
    const bj1 = (await b1.json()) as { branch: Branch };
    const bj2 = (await b2.json()) as { branch: Branch };
    expect(bj1.branch.slug).toBeTruthy();
    expect(bj2.branch.slug).toBeTruthy();
    expect(bj1.branch.slug).not.toBe(bj2.branch.slug);
    await saveDatabase(db);
  });
});
