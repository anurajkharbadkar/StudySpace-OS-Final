import { describe, it, expect, beforeEach } from "vitest";
import { resetDatabase, getDatabase } from "@/lib/db";
import {
  GET as getStaff,
  POST as postStaff,
  PATCH as patchStaff,
} from "@/app/api/staff/route";
import { POST as postLogin } from "@/app/api/auth/login/route";
import { GET as getSession } from "@/app/api/auth/session/route";
import { PATCH as patchMe } from "@/app/api/auth/me/route";
import {
  GET as getTenants,
  POST as postTenant,
  PATCH as patchTenant,
  DELETE as deleteTenant,
} from "@/app/api/admin/tenants/route";

describe("Sprint 6: Staff Management & Platform Admin Console", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("enforces RBAC on /api/staff, invites staff, revokes sessions/access, and blocks revoked login", async () => {
    // Receptionist blocked from listing or inviting staff
    const recpGet = await getStaff(
      new Request("http://localhost/api/staff", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
      })
    );
    expect(recpGet.status).toBe(403);

    // Owner invites new staff member by mobile
    const inviteRes = await postStaff(
      new Request("http://localhost/api/staff", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          fullName: "Kiran Kulkarni",
          phone: "9822334455",
          role: "FRONT_DESK_OPERATOR",
          password: "StaffPass#1",
        }),
      })
    );
    expect(inviteRes.status).toBe(201);
    const inviteBody = (await inviteRes.json()) as {
      user: { id: string; email: string; status: string };
    };
    expect(inviteBody.user.status).toBe("ACTIVE");

    // Revoke active sessions
    const revokeSessionsRes = await patchStaff(
      new Request("http://localhost/api/staff", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          userId: inviteBody.user.id,
          revokeSessions: true,
        }),
      })
    );
    expect(revokeSessionsRes.status).toBe(200);
    const revBody = (await revokeSessionsRes.json()) as {
      sessionsRevoked: boolean;
    };
    expect(revBody.sessionsRevoked).toBe(true);

    // Revoke staff access -> login must return 403
    const revokeAccessRes = await patchStaff(
      new Request("http://localhost/api/staff", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          userId: inviteBody.user.id,
          status: "INACTIVE",
        }),
      })
    );
    expect(revokeAccessRes.status).toBe(200);

    const loginRes = await postLogin(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: inviteBody.user.email,
          password: "StaffPass#1",
          tenantId: "tenant-apex",
        }),
      })
    );
    expect(loginRes.status).toBe(403);
  });

  it("restricts /api/admin/tenants to PLATFORM_ADMIN and supports create, suspend, export, and verified delete", async () => {
    const ownerRes = await getTenants(
      new Request("http://localhost/api/admin/tenants", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
      })
    );
    expect(ownerRes.status).toBe(403);

    const adminHeaders = {
      "Content-Type": "application/json",
      "x-tenant-id": "tenant-apex",
      "x-user-role": "PLATFORM_ADMIN",
    };

    const createRes = await postTenant(
      new Request("http://localhost/api/admin/tenants", {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({
          name: "Pune Scholars Hub",
          code: "PSH",
          subscriptionPlan: "PRO",
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { tenant: { id: string } };
    expect(created.tenant.id).toBe("tenant-psh");

    // Suspend tenant
    const suspendRes = await patchTenant(
      new Request("http://localhost/api/admin/tenants", {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify({
          tenantId: "tenant-psh",
          status: "SUSPENDED",
        }),
      })
    );
    expect(suspendRes.status).toBe(200);

    // Export tenant archive
    const exportRes = await getTenants(
      new Request(
        "http://localhost/api/admin/tenants?exportTenantId=tenant-psh",
        {
          headers: {
            "x-tenant-id": "tenant-apex",
            "x-user-role": "PLATFORM_ADMIN",
          },
        }
      )
    );
    expect(exportRes.status).toBe(200);
    const exportBody = (await exportRes.json()) as {
      tenant: { id: string; status: string };
    };
    expect(exportBody.tenant.status).toBe("SUSPENDED");

    // Verified deletion rejects mismatched confirmation
    const badDel = await deleteTenant(
      new Request("http://localhost/api/admin/tenants", {
        method: "DELETE",
        headers: adminHeaders,
        body: JSON.stringify({
          tenantId: "tenant-psh",
          confirmTenantId: "wrong-id",
        }),
      })
    );
    expect(badDel.status).toBe(400);

    // Matching confirmation deletes tenant cleanly
    const goodDel = await deleteTenant(
      new Request("http://localhost/api/admin/tenants", {
        method: "DELETE",
        headers: adminHeaders,
        body: JSON.stringify({
          tenantId: "tenant-psh",
          confirmTenantId: "tenant-psh",
        }),
      })
    );
    expect(goodDel.status).toBe(200);

    const db = await getDatabase();
    expect(db.tenants?.some((t) => t.id === "tenant-psh")).toBe(false);
  });

  it("supports custom initial password on staff invite, mobile login, and mandatory first-login password change", async () => {
    const inviteRes = await postStaff(
      new Request("http://localhost/api/staff", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          fullName: "Ram Sharma",
          phone: "9322036426",
          role: "FRONT_DESK_OPERATOR",
          password: "InitialPass#88",
        }),
      })
    );
    expect(inviteRes.status).toBe(201);
    const inviteBody = (await inviteRes.json()) as {
      mustChangePassword?: boolean;
      user: { id: string; phone?: string | null; mustChangePassword?: boolean };
    };
    expect(inviteBody.mustChangePassword).toBe(true);
    expect(inviteBody.user.mustChangePassword).toBe(true);
    expect(inviteBody.user.phone).toBe("9322036426");

    // Staff can sign in directly using 10-digit mobile number
    const loginRes = await postLogin(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "9322036426",
          password: "InitialPass#88",
        }),
      })
    );
    expect(loginRes.status).toBe(200);
    const loginBody = (await loginRes.json()) as {
      user: { mustChangePassword?: boolean };
    };
    expect(loginBody.user.mustChangePassword).toBe(true);

    const setCookie = loginRes.headers.get("set-cookie") || "";
    const sessionCookie = setCookie.split(";")[0];
    expect(sessionCookie).toContain("studyspace_session=");

    // Session endpoint reports mustChangePassword: true
    const sessionRes1 = await getSession(
      new Request("http://localhost/api/auth/session", {
        headers: { cookie: sessionCookie },
      })
    );
    const sessionBody1 = (await sessionRes1.json()) as {
      user: { mustChangePassword?: boolean };
    };
    expect(sessionBody1.user.mustChangePassword).toBe(true);

    // Reject keeping same initial password
    const samePassRes = await patchMe(
      new Request("http://localhost/api/auth/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: sessionCookie,
        },
        body: JSON.stringify({
          fullName: "Ram Sharma",
          currentPassword: "InitialPass#88",
          newPassword: "InitialPass#88",
        }),
      })
    );
    expect(samePassRes.status).toBe(400);

    // Updating to a strong new password clears mustChangePassword & rotates cookie
    const updateRes = await patchMe(
      new Request("http://localhost/api/auth/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: sessionCookie,
        },
        body: JSON.stringify({
          fullName: "Ram Sharma",
          currentPassword: "InitialPass#88",
          newPassword: "RamStrongPass#99",
        }),
      })
    );
    expect(updateRes.status).toBe(200);
    const updateBody = (await updateRes.json()) as {
      user: { mustChangePassword?: boolean };
    };
    expect(updateBody.user.mustChangePassword).toBe(false);

    const updatedCookie = (updateRes.headers.get("set-cookie") || "").split(";")[0];
    const sessionRes2 = await getSession(
      new Request("http://localhost/api/auth/session", {
        headers: { cookie: updatedCookie },
      })
    );
    const sessionBody2 = (await sessionRes2.json()) as {
      user: { mustChangePassword?: boolean };
    };
    expect(sessionBody2.user.mustChangePassword).toBe(false);
  });
});
