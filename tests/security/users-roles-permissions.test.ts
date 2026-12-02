import { describe, it, expect, beforeEach } from "vitest";
import { resetDatabase } from "@/lib/db";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  hasPermission,
  resolveEffectivePermissions,
} from "@/lib/auth/session";
import { GET as sessionGetHandler } from "@/app/api/auth/session/route";
import {
  POST as staffPostHandler,
  PATCH as staffPatchHandler,
} from "@/app/api/staff/route";
import {
  PUT as ownerPinPutHandler,
  POST as ownerPinPostHandler,
} from "@/app/api/auth/owner-override/route";
import { clearRateLimit } from "@/lib/domain/rate-limit";

describe("Users, Roles, Custom Permissions, Branch Locking & Owner PIN", () => {
  beforeEach(async () => {
    await resetDatabase();
    clearRateLimit();
  });

  it("resolves baseline role permissions + custom overrides while blocking non-admin TENANT_MANAGE escalation", () => {
    const baseOps = resolveEffectivePermissions("FRONT_DESK_OPERATOR");
    expect(baseOps).not.toContain("STUDENT_PII_UNMASK");
    expect(baseOps).not.toContain("TENANT_MANAGE");

    const grantedOps = resolveEffectivePermissions("FRONT_DESK_OPERATOR", {
      STUDENT_PII_UNMASK: true,
      TENANT_MANAGE: true, // Should be ignored for non-PLATFORM_ADMIN
    });
    expect(grantedOps).toContain("STUDENT_PII_UNMASK");
    expect(grantedOps).not.toContain("TENANT_MANAGE");
    expect(
      hasPermission("FRONT_DESK_OPERATOR", "STUDENT_PII_UNMASK", {
        STUDENT_PII_UNMASK: true,
      })
    ).toBe(true);
    expect(
      hasPermission("FRONT_DESK_OPERATOR", "TENANT_MANAGE", {
        TENANT_MANAGE: true,
      })
    ).toBe(false);
  });

  it("invites staff with temp password + branch lock, toggles custom permissions, guards last owner, and revokes old cookies", async () => {
    const inviteRes = await staffPostHandler(
      new Request("http://localhost/api/staff", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          fullName: "Meera Desk",
          email: "meera@apexstudy.com",
          role: "FRONT_DESK_OPERATOR",
          branchAccessMode: "LOCKED",
          permissionOverrides: { STUDENT_PII_UNMASK: true },
        }),
      })
    );
    expect(inviteRes.status).toBe(201);
    const invited = (await inviteRes.json()) as {
      temporaryPassword?: string;
      user: {
        id: string;
        branchAccessMode: string;
        effectivePermissions: string[];
      };
    };
    expect(invited.temporaryPassword).toBeTruthy();
    expect(invited.temporaryPassword).not.toBe("studyspace123");
    expect(invited.user.branchAccessMode).toBe("LOCKED");
    expect(invited.user.effectivePermissions).toContain("STUDENT_PII_UNMASK");

    // Cookie signed at tokenVersion 0 works initially
    const initialCookie = signSessionToken({
      userId: invited.user.id,
      tenantId: "tenant-apex",
      role: "FRONT_DESK_OPERATOR",
      userName: "Meera Desk",
      tokenVersion: 0,
    });
    const sessionOk = await sessionGetHandler(
      new Request("http://localhost/api/auth/session", {
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(initialCookie)}`,
        },
      })
    );
    expect(sessionOk.status).toBe(200);
    const sessionJson = (await sessionOk.json()) as {
      user: { effectivePermissions: string[]; branchAccessMode: string };
    };
    expect(sessionJson.user.effectivePermissions).toContain("STUDENT_PII_UNMASK");
    expect(sessionJson.user.branchAccessMode).toBe("LOCKED");

    // Patching permissionOverrides & branchAccessMode rotates tokenVersion & invalidates old cookie immediately
    const patchRes = await staffPatchHandler(
      new Request("http://localhost/api/staff", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          userId: invited.user.id,
          role: "LIBRARY_MANAGER",
          branchAccessMode: "MULTI_BRANCH",
          permissionOverrides: { DUES_WAIVE: true },
        }),
      })
    );
    expect(patchRes.status).toBe(200);

    const revokedSession = await sessionGetHandler(
      new Request("http://localhost/api/auth/session", {
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(initialCookie)}`,
        },
      })
    );
    expect(revokedSession.status).toBe(401);

    // Manager cannot invite an Owner (escalation guard)
    const escRes = await staffPostHandler(
      new Request("http://localhost/api/staff", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_MANAGER",
        },
        body: JSON.stringify({
          fullName: "Rogue Owner",
          email: "rogue@apexstudy.com",
          role: "LIBRARY_OWNER",
        }),
      })
    );
    expect(escRes.status).toBe(403);

    // Guard against deactivating the last active Owner of tenant-apex
    const lastOwnerRes = await staffPatchHandler(
      new Request("http://localhost/api/staff", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          userId: "usr-apex-owner",
          status: "INACTIVE",
        }),
      })
    );
    expect(lastOwnerRes.status).toBe(400);
  });

  it("configures Owner Security PIN and issues short-lived override tokens", async () => {
    const putRes = await ownerPinPutHandler(
      new Request("http://localhost/api/auth/owner-override", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ newPin: "4829" }),
      })
    );
    expect(putRes.status).toBe(200);

    const badVerify = await ownerPinPostHandler(
      new Request("http://localhost/api/auth/owner-override", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({ pin: "0000", scope: "CASH_OVERRIDE" }),
      })
    );
    expect(badVerify.status).toBe(403);

    const goodVerify = await ownerPinPostHandler(
      new Request("http://localhost/api/auth/owner-override", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({ pin: "4829", scope: "CASH_OVERRIDE" }),
      })
    );
    expect(goodVerify.status).toBe(200);
    const tokenJson = (await goodVerify.json()) as { overrideToken?: string };
    expect(tokenJson.overrideToken).toBeTruthy();
  });
});
