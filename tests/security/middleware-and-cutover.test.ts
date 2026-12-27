import { describe, it, expect, afterEach } from "vitest";
import { evaluateMiddlewareAuth } from "@/middleware";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth/session";
import {
  getPersistenceDriver,
  getTenantRuntimeAdapter,
  isPostgresConfigured,
} from "@/lib/db/adapter";

describe("Sprint 8: Middleware Auth & PostgreSQL Runtime Cutover", () => {
  const originalDbUrl = process.env.DATABASE_URL;

  afterEach(() => {
    if (originalDbUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDbUrl;
    }
  });

  it("locks down /api/data and /api/reset in production with 403", async () => {
    const dataRes = await evaluateMiddlewareAuth(
      new Request("http://localhost/api/data"),
      { nodeEnv: "production", enforceAuth: true }
    );
    expect(dataRes.status).toBe(403);

    const resetRes = await evaluateMiddlewareAuth(
      new Request("http://localhost/api/reset", { method: "POST" }),
      { nodeEnv: "production", enforceAuth: true }
    );
    expect(resetRes.status).toBe(403);
  });

  it("allows public endpoints and PWA assets without session cookie", async () => {
    for (const path of [
      "/",
      "/login",
      "/privacy",
      "/terms",
      "/manifest.webmanifest",
      "/sw.js",
      "/apple-touch-icon.png",
      "/icons/icon-192.png",
      "/api/auth/login",
      "/api/health",
      "/api/leads",
    ]) {
      const res = await evaluateMiddlewareAuth(
        new Request(`http://localhost${path}`),
        { nodeEnv: "production", enforceAuth: true }
      );
      expect(res.status).toBe(200);
    }
  });

  it("rejects unauthenticated protected API with 401 and redirects protected UI to /login", async () => {
    const apiRes = await evaluateMiddlewareAuth(
      new Request("http://localhost/api/admissions", { method: "POST" }),
      { nodeEnv: "production", enforceAuth: true }
    );
    expect(apiRes.status).toBe(401);

    for (const protectedPath of ["/dashboard", "/seats"]) {
      const uiRes = await evaluateMiddlewareAuth(
        new Request(`http://localhost${protectedPath}`),
        { nodeEnv: "production", enforceAuth: true }
      );
      expect(uiRes.status).toBe(307);
      expect(uiRes.headers.get("location")).toBe("http://localhost/login");

      const devUiRes = await evaluateMiddlewareAuth(
        new Request(`http://localhost${protectedPath}`),
        { nodeEnv: "development" }
      );
      expect(devUiRes.status).toBe(307);
      expect(devUiRes.headers.get("location")).toBe("http://localhost/login");
    }
  });

  it("allows authenticated requests carrying a valid signed studyspace_session cookie", async () => {
    const token = signSessionToken({
      userId: "usr-1",
      tenantId: "tenant-apex",
      role: "LIBRARY_OWNER",
      userName: "Anuraj",
    });

    const res = await evaluateMiddlewareAuth(
      new Request("http://localhost/api/admissions", {
        method: "POST",
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
        },
      }),
      { nodeEnv: "production", enforceAuth: true }
    );
    expect(res.status).toBe(200);
  });

  it("switches persistence driver to postgresql via createTenantPrismaClient when DATABASE_URL is set", async () => {
    delete process.env.DATABASE_URL;
    expect(isPostgresConfigured()).toBe(false);
    expect(getPersistenceDriver()).toBe("json-repository");
    const jsonAdapter = await getTenantRuntimeAdapter("tenant-apex");
    expect(jsonAdapter.driver).toBe("json-repository");
    const counts = await jsonAdapter.getSummaryCounts();
    expect(counts.seatsCount).toBeGreaterThan(0);

    process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/studyspace";
    expect(isPostgresConfigured()).toBe(true);
    expect(getPersistenceDriver()).toBe("postgresql");
    const pgAdapter = await getTenantRuntimeAdapter("tenant-apex");
    expect(pgAdapter.driver).toBe("postgresql");
    expect(pgAdapter.prisma).not.toBeNull();
  });
});
