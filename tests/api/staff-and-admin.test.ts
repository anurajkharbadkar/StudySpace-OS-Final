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
import { GET as exportOwnTenant } from "@/app/api/tenants/export/route";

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

  it("blocks interactive PLATFORM_ADMIN login on hosted app and restricts /api/tenants/export to own LIBRARY_OWNER", async () => {
    const adminLoginRes = await postLogin(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "admin@studyspaceos.com",
          password: process.env.PLATFORM_ADMIN_PASSWORD || "studyspace123",
        }),
      })
    );
    expect(adminLoginRes.status).toBe(401);

    const ownExportRes = await exportOwnTenant(
      new Request("http://localhost/api/tenants/export", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
      })
    );
    expect(ownExportRes.status).toBe(200);

    const crossTenantRes = await exportOwnTenant(
      new Request("http://localhost/api/tenants/export?tenantId=tenant-zenith", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
      })
    );
    expect(crossTenantRes.status).toBe(403);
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
