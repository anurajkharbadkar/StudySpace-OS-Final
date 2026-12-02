import { describe, it, expect } from "vitest";
import {
  hasPermission,
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
} from "@/lib/auth/session";
import { createTenantPrismaClient } from "@/lib/db/prisma-tenant";
import { GET as getAuditLogs } from "@/app/api/audit/route";

describe("Sprint 3 Security: Session, RBAC & Tenant Isolation", () => {
  it("hashes and verifies passwords with scrypt timing-safe comparison", () => {
    const hash = hashPassword("StrongPass#2026");
    expect(hash).toContain(":");
    expect(verifyPassword("StrongPass#2026", hash)).toBe(true);
    expect(verifyPassword("WrongPass", hash)).toBe(false);
  });

  it("signs, verifies, and rejects tampered or expired session tokens", () => {
    const now = 1_700_000_000;
    const token = signSessionToken(
      {
        userId: "usr-1",
        tenantId: "tenant-apex",
        role: "LIBRARY_OWNER",
        userName: "Anuraj",
      },
      now
    );

    const decoded = verifySessionToken(token, now + 60);
    expect(decoded).not.toBeNull();
    expect(decoded?.tenantId).toBe("tenant-apex");
    expect(decoded?.role).toBe("LIBRARY_OWNER");

    // Tampered token
    const tampered = `${token.slice(0, -2)}xx`;
    expect(verifySessionToken(tampered, now + 60)).toBeNull();

    // Expired token
    expect(verifySessionToken(token, now + 60 * 60 * 24 * 8)).toBeNull();
  });

  it("enforces RBAC permissions matrix across roles", () => {
    expect(hasPermission("LIBRARY_OWNER", "SETTINGS_MODIFY")).toBe(true);
    expect(hasPermission("LIBRARY_OWNER", "DUES_WAIVE")).toBe(true);
    expect(hasPermission("LIBRARY_MANAGER", "AUDIT_VIEW")).toBe(true);
    expect(hasPermission("LIBRARY_MANAGER", "SETTINGS_MODIFY")).toBe(false);
    expect(hasPermission("FRONT_DESK_OPERATOR", "PAYMENT_COLLECT")).toBe(true);
    expect(hasPermission("FRONT_DESK_OPERATOR", "DAILY_CLOSING_BLIND")).toBe(true);
    expect(hasPermission("FRONT_DESK_OPERATOR", "AUDIT_VIEW")).toBe(false);
    expect(hasPermission("FRONT_DESK_OPERATOR", "DUES_WAIVE")).toBe(false);
  });

  it("blocks FRONT_DESK_OPERATOR from GET /api/audit with 403 and scopes LIBRARY_OWNER to tenantId", async () => {
    const operatorReq = new Request("http://localhost/api/audit", {
      headers: {
        "x-tenant-id": "tenant-apex",
        "x-user-role": "FRONT_DESK_OPERATOR",
      },
    });
    const operatorRes = await getAuditLogs(operatorReq);
    expect(operatorRes.status).toBe(403);

    const ownerReq = new Request("http://localhost/api/audit", {
      headers: {
        "x-tenant-id": "tenant-zenith",
        "x-user-role": "LIBRARY_OWNER",
      },
    });
    const ownerRes = await getAuditLogs(ownerReq);
    expect(ownerRes.status).toBe(200);
    const body = (await ownerRes.json()) as { tenantId: string };
    expect(body.tenantId).toBe("tenant-zenith");
  });

  it("rejects empty tenantId in createTenantPrismaClient", () => {
    expect(() => createTenantPrismaClient("")).toThrow();
    expect(() => createTenantPrismaClient("   ")).toThrow();
  });
});
