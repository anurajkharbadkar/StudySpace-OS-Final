import { describe, it, expect } from "vitest";
import { assertTenantIsolation } from "@/lib/auth";
import { GET as getHealth } from "@/app/api/health/route";

describe("Sprint 4 Hardening: Tenant Isolation & Health Readiness", () => {
  it("blocks cross-tenant access when tenant-zenith requests a tenant-apex resource", async () => {
    const req = new Request("http://localhost/api/students/stu-1", {
      headers: {
        "x-tenant-id": "tenant-zenith",
        "x-user-role": "LIBRARY_OWNER",
      },
    });

    const result = assertTenantIsolation(req, "tenant-apex");
    expect(result.authorized).toBe(false);
    expect(result.error).toBeTruthy();
  });

  it("allows same-tenant access for authorized roles", () => {
    const req = new Request("http://localhost/api/students/stu-1", {
      headers: {
        "x-tenant-id": "tenant-apex",
        "x-user-role": "LIBRARY_OWNER",
      },
    });

    const result = assertTenantIsolation(req, "tenant-apex");
    expect(result.authorized).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it("returns 200 OK with database and memory telemetry on GET /api/health", async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: string;
      database: { status: string; seatsCount: number };
      memory: { rssMb: number; heapUsedMb: number };
    };
    expect(body.status).toBe("ok");
    expect(body.database.status).toBe("connected");
    expect(body.database.seatsCount).toBeGreaterThan(0);
    expect(body.memory.heapUsedMb).toBeGreaterThan(0);
  });

  it("handles 50 concurrent health checks cleanly within latency bounds", async () => {
    const start = Date.now();
    const responses = await Promise.all(
      Array.from({ length: 50 }, () => getHealth())
    );
    const elapsedMs = Date.now() - start;

    expect(responses.every((r) => r.status === 200)).toBe(true);
    expect(elapsedMs).toBeLessThan(3000);
  });
});
