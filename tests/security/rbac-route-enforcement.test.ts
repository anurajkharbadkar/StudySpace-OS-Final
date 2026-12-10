import { describe, it, expect } from "vitest";
import { GET as getDataHandler, POST as postDataHandler } from "@/app/api/data/route";
import { POST as postResetHandler } from "@/app/api/reset/route";
import { POST as postMaintenanceHandler } from "@/app/api/seats/maintenance/route";
import { GET as getReportsHandler } from "@/app/api/reports/route";
import { GET as getStudentsExportHandler } from "@/app/api/reports/students/export/route";
import { GET as getAttendanceExportHandler } from "@/app/api/reports/attendance/export/route";
import { GET as getPrivacyHandler } from "@/app/api/students/privacy/route";
import { POST as postBranchesHandler } from "@/app/api/branches/route";
import { GET as getAdminTenantsHandler } from "@/app/api/admin/tenants/route";
import { GET as getAttendanceHandler } from "@/app/api/attendance/route";
import { GET as getLockersHandler, PATCH as patchLockersHandler } from "@/app/api/lockers/route";
import { POST as postStaffHandler } from "@/app/api/staff/route";
import { GET as getMeHandler, PATCH as patchMeHandler } from "@/app/api/auth/me/route";
import { POST as signupTrialHandler } from "@/app/api/auth/signup-trial/route";
import { GET as getLeadsHandler, PATCH as patchLeadsHandler } from "@/app/api/leads/route";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";

describe("Comprehensive API RBAC & Session Revocation Enforcement", () => {
  it("locks down /api/data GET (no users/secrets) and restricts POST to PLATFORM_ADMIN (403 for others)", async () => {
    const getRes = await getDataHandler(
      new Request("http://localhost:3000/api/data", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "RECEPTIONIST" },
      })
    );
    expect(getRes.status).toBe(200);
    const getJson = (await getRes.json()) as {
      data?: { students?: Array<Record<string, unknown>>; users?: unknown; tenants?: unknown };
    };
    expect(getJson.data?.users).toBeUndefined();
    expect(getJson.data?.tenants).toBeUndefined();
    const withEmergency = (getJson.data?.students ?? []).filter((s) => s.emergencyContact);
    for (const s of withEmergency) {
      expect(s.emergencyContact).toBe("******");
    }
    const withGuardian = (getJson.data?.students ?? []).filter((s) => s.guardianPhone);
    for (const s of withGuardian) {
      expect(s.guardianPhone).toBe("******");
    }

    for (const role of ["RECEPTIONIST", "LIBRARY_MANAGER", "OWNER"]) {
      const postRes = await postDataHandler(
        new Request("http://localhost:3000/api/data", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-tenant-id": "tenant-apex",
            "x-user-role": role,
          },
          body: JSON.stringify({ data: {} }),
        })
      );
      expect(postRes.status).toBe(403);
    }

    const resetOwnerRes = await postResetHandler(
      new Request("http://localhost:3000/api/reset", {
        method: "POST",
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
      })
    );
    expect(resetOwnerRes.status).toBe(403);
  });

  it("returns 403 when FRONT_DESK_OPERATOR calls restricted endpoints", async () => {
    const headers = {
      "Content-Type": "application/json",
      "x-tenant-id": "tenant-apex",
      "x-user-role": "FRONT_DESK_OPERATOR",
    };

    const maintRes = await postMaintenanceHandler(
      new Request("http://localhost:3000/api/seats/maintenance", {
        method: "POST",
        headers,
        body: JSON.stringify({ seatId: "seat-1", action: "BLOCK" }),
      })
    );
    expect(maintRes.status).toBe(403);

    const studentsExportRes = await getStudentsExportHandler(
      new Request("http://localhost:3000/api/reports/students/export", { headers })
    );
    expect(studentsExportRes.status).toBe(403);

    const attExportRes = await getAttendanceExportHandler(
      new Request("http://localhost:3000/api/reports/attendance/export", { headers })
    );
    expect(attExportRes.status).toBe(403);

    const reportsRes = await getReportsHandler(
      new Request("http://localhost:3000/api/reports", { headers })
    );
    expect(reportsRes.status).toBe(403);

    const privacyRes = await getPrivacyHandler(
      new Request("http://localhost:3000/api/students/privacy?studentId=stu-1", {
        headers,
      })
    );
    expect(privacyRes.status).toBe(403);

    const branchesRes = await postBranchesHandler(
      new Request("http://localhost:3000/api/branches", {
        method: "POST",
        headers,
        body: JSON.stringify({ name: "Branch X", code: "BRX" }),
      })
    );
    expect(branchesRes.status).toBe(403);

    const adminRes = await getAdminTenantsHandler(
      new Request("http://localhost:3000/api/admin/tenants", { headers })
    );
    expect(adminRes.status).toBe(403);
  });

  it("blocks LIBRARY_MANAGER from tenant management, branch creation, and privilege escalation", async () => {
    const headers = {
      "Content-Type": "application/json",
      "x-tenant-id": "tenant-apex",
      "x-user-role": "LIBRARY_MANAGER",
    };

    const branchRes = await postBranchesHandler(
      new Request("http://localhost:3000/api/branches", {
        method: "POST",
        headers,
        body: JSON.stringify({ name: "Branch M", code: "BRM" }),
      })
    );
    expect(branchRes.status).toBe(403);

    const staffRes = await postStaffHandler(
      new Request("http://localhost:3000/api/staff", {
        method: "POST",
        headers,
        body: JSON.stringify({
          fullName: "Escalate Test",
          email: "esc@apexstudy.com",
          role: "FRONT_DESK_OPERATOR",
          permissionOverrides: { SETTINGS_MODIFY: true },
        }),
      })
    );
    expect(staffRes.status).toBe(403);
  });

  it("enforces verifyActiveSession revocation on attendance, lockers, reports, and admin routes", async () => {
    const staleToken = signSessionToken({
      userId: "usr-apex-owner",
      tenantId: "tenant-apex",
      role: "PLATFORM_ADMIN",
      userName: "Anuraj",
      tokenVersion: 9999,
    });
    const cookieHeaders = {
      cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(staleToken)}`,
    };

    const attRes = await getAttendanceHandler(
      new Request("http://localhost:3000/api/attendance", { headers: cookieHeaders })
    );
    expect(attRes.status).toBe(401);

    const lockRes = await getLockersHandler(
      new Request("http://localhost:3000/api/lockers", { headers: cookieHeaders })
    );
    expect(lockRes.status).toBe(401);

    const repRes = await getReportsHandler(
      new Request("http://localhost:3000/api/reports", { headers: cookieHeaders })
    );
    expect(repRes.status).toBe(401);

    const admRes = await getAdminTenantsHandler(
      new Request("http://localhost:3000/api/admin/tenants", { headers: cookieHeaders })
    );
    expect(admRes.status).toBe(401);

    // Also verify LOCKER_MANAGE is enforced on PATCH /api/lockers when revoked via override
    const db = await getDatabase();
    const recp = (db.users ?? []).find((u) => u.id === "usr-apex-recp");
    expect(recp).toBeDefined();
    const deniedLockerToken = signSessionToken({
      userId: "usr-apex-recp",
      tenantId: "tenant-apex",
      role: "FRONT_DESK_OPERATOR",
      userName: "Rahul Staff",
      tokenVersion: recp?.tokenVersion ?? 0,
      permissionOverrides: { LOCKER_MANAGE: false },
    });
    const patchLockerRes = await patchLockersHandler(
      new Request("http://localhost:3000/api/lockers", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(deniedLockerToken)}`,
        },
        body: JSON.stringify({ lockerId: "l-1", action: "RELEASE" }),
      })
    );
    expect(patchLockerRes.status).toBe(403);
  });

  it("supports /api/auth/me GET and displayName PATCH with fail-closed auth", async () => {
    const getRes = await getMeHandler(
      new Request("http://localhost:3000/api/auth/me", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-id": "usr-apex-owner", "x-user-role": "OWNER" },
      })
    );
    expect(getRes.status).toBe(200);
    const meJson = (await getRes.json()) as { user: { fullName: string } };
    const originalName = meJson.user.fullName;

    const patchRes = await patchMeHandler(
      new Request("http://localhost:3000/api/auth/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-id": "usr-apex-owner",
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({ fullName: "Anuraj K." }),
      })
    );
    expect(patchRes.status).toBe(200);
    const updatedJson = (await patchRes.json()) as { user: { fullName: string } };
    expect(updatedJson.user.fullName).toBe("Anuraj K.");

    // Restore original name
    await patchMeHandler(
      new Request("http://localhost:3000/api/auth/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-id": "usr-apex-owner",
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({ fullName: originalName }),
      })
    );
  });

  it("provisions instant self-serve free trial and exposes leads only to PLATFORM_ADMIN", async () => {
    const uniqueEmail = `trial-${Date.now()}@newlib.in`;
    const signupRes = await signupTrialHandler(
      new Request("http://localhost:3000/api/auth/signup-trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Meera Nair",
          libraryName: "Saraswati Study Hub",
          city: "Jaipur",
          email: uniqueEmail,
          phone: "9876543210",
          password: "password123",
          seatCount: "1-50",
        }),
      })
    );
    expect(signupRes.status).toBe(201);
    const signupJson = (await signupRes.json()) as {
      success: boolean;
      tenantId: string;
      redirectTo: string;
    };
    expect(signupJson.success).toBe(true);
    expect(signupJson.redirectTo).toBe("/dashboard");
    expect(signupRes.headers.get("set-cookie")).toContain(SESSION_COOKIE_NAME);

    // Owner cannot read global leads
    const ownerLeadsRes = await getLeadsHandler(
      new Request("http://localhost:3000/api/leads", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
      })
    );
    expect(ownerLeadsRes.status).toBe(403);

    // PLATFORM_ADMIN sees the trial signup in /api/leads
    const adminLeadsRes = await getLeadsHandler(
      new Request("http://localhost:3000/api/leads", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "PLATFORM_ADMIN" },
      })
    );
    expect(adminLeadsRes.status).toBe(200);
    const adminLeadsJson = (await adminLeadsRes.json()) as {
      leads: Array<{ id: string; email?: string; status: string }>;
    };
    const match = adminLeadsJson.leads.find((l) => l.email === uniqueEmail);
    expect(match).toBeDefined();

    // PLATFORM_ADMIN can update lead status
    const patchLeadRes = await patchLeadsHandler(
      new Request("http://localhost:3000/api/leads", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "PLATFORM_ADMIN",
        },
        body: JSON.stringify({ id: match!.id, status: "CONTACTED" }),
      })
    );
    expect(patchLeadRes.status).toBe(200);
  });
});
