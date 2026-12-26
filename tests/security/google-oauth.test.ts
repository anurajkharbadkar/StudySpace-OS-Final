import crypto from "node:crypto";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { evaluateMiddlewareAuth } from "@/middleware";
import { GET as googleStartGet } from "@/app/api/auth/google/start/route";
import { GET as googleCallbackGet } from "@/app/api/auth/google/callback/route";
import {
  GET as googleContextGet,
  DELETE as googleContextDelete,
} from "@/app/api/auth/google/context/route";
import { POST as googleSelectTenantPost } from "@/app/api/auth/google/select-tenant/route";
import { POST as signupTrialPost } from "@/app/api/auth/signup-trial/route";
import {
  GOOGLE_OAUTH_STATE_COOKIE,
  GOOGLE_SIGNUP_CONTEXT_COOKIE,
  GOOGLE_TENANT_CHOICE_COOKIE,
} from "@/lib/auth/google-oauth";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";
import { getDatabase, saveDatabase } from "@/lib/db";
import type { Tenant, User } from "@/types";

function makeJwtWithNonce(nonce: string, claims: Record<string, unknown> = {}) {
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({ nonce, ...claims })
  ).toString("base64url");
  return `${header}.${payload}.fakesig`;
}

function extractCookieValue(res: Response, name: string): string {
  const raw = res.headers.get("set-cookie") || "";
  const match = raw.match(new RegExp(`${name}=([^;]+)`));
  return match ? `${name}=${match[1]}` : "";
}

function extractSetCookiePair(headers: Headers, name: string): string {
  const list =
    typeof (headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === "function"
      ? (headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
      : [headers.get("set-cookie") || ""];
  for (const item of list) {
    const match = item.match(new RegExp(`(?:^|,)\\s*${name}=([^;]+)`));
    if (match) return `${name}=${match[1]}`;
  }
  return "";
}

describe("Google OAuth 2.0 Sign-In & Onboarding Integration", () => {
  const originalClientId = process.env.GOOGLE_CLIENT_ID;
  const originalClientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const originalDbUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    delete process.env.DATABASE_URL;
    process.env.GOOGLE_CLIENT_ID = "test-google-client-id.apps.googleusercontent.com";
    process.env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (originalClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = originalClientId;
    if (originalClientSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
    else process.env.GOOGLE_CLIENT_SECRET = originalClientSecret;
    if (originalDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDbUrl;
  });

  it("allows /api/auth/google/* routes through middleware without an existing session cookie in production", async () => {
    for (const path of [
      "/api/auth/google/start",
      "/api/auth/google/callback",
      "/api/auth/google/context",
      "/api/auth/google/select-tenant",
    ]) {
      const res = await evaluateMiddlewareAuth(
        new Request(`https://studyspace.test${path}`),
        { nodeEnv: "production", enforceAuth: true }
      );
      expect(res.status).toBe(200);
    }
  });

  it("fails closed when GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET are missing", async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;

    const res = await googleStartGet(
      new Request("http://localhost:3000/api/auth/google/start?mode=login")
    );
    expect(res.status).toBe(307);
    const location = new URL(res.headers.get("location") || "");
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("error")).toMatch(/not configured/i);
  });

  it("generates PKCE + signed state cookie on start and signs in a matched active user cleanly", async () => {
    const db = await getDatabase();
    const targetEmail = `google-owner-${crypto.randomBytes(3).toString("hex")}@example.com`;
    const newUser: User = {
      id: `usr-google-${crypto.randomBytes(3).toString("hex")}`,
      tenantId: "tenant-apex",
      defaultBranchId: "branch-apex-main",
      branchAccessMode: "MULTI_BRANCH",
      email: targetEmail,
      fullName: "Google Owner",
      role: "LIBRARY_OWNER",
      status: "ACTIVE",
      tokenVersion: 0,
    };
    db.users = [...(db.users ?? []), newUser];
    await saveDatabase(db);

    const startRes = await googleStartGet(
      new Request("http://localhost:3000/api/auth/google/start?mode=login")
    );
    expect(startRes.status).toBe(307);

    const googleAuthUrl = new URL(startRes.headers.get("location") || "");
    expect(googleAuthUrl.origin).toBe("https://accounts.google.com");
    expect(googleAuthUrl.searchParams.get("code_challenge_method")).toBe("S256");
    expect(googleAuthUrl.searchParams.get("scope")).toBe("openid email profile");
    const state = googleAuthUrl.searchParams.get("state") || "";
    const nonce = googleAuthUrl.searchParams.get("nonce") || "";
    const stateCookie = extractCookieValue(startRes, GOOGLE_OAUTH_STATE_COOKIE);
    expect(stateCookie).toContain(GOOGLE_OAUTH_STATE_COOKIE);

    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("https://oauth2.googleapis.com/token?")) {
        throw new Error("unexpected get");
      }
      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(
          JSON.stringify({
            id_token: makeJwtWithNonce(nonce),
            access_token: "ya29.test",
          }),
          { status: 200 }
        );
      }
      if (url.startsWith("https://oauth2.googleapis.com/tokeninfo")) {
        return new Response(
          JSON.stringify({
            aud: process.env.GOOGLE_CLIENT_ID,
            iss: "https://accounts.google.com",
            exp: String(Math.floor(Date.now() / 1000) + 3600),
            sub: "google-sub-101",
            email: targetEmail,
            email_verified: "true",
            name: "Google Owner",
            nonce,
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    const callbackRes = await googleCallbackGet(
      new Request(
        `http://localhost:3000/api/auth/google/callback?code=auth-code-123&state=${encodeURIComponent(state)}`,
        { headers: { cookie: stateCookie } }
      )
    );

    expect(callbackRes.status).toBe(307);
    const redirectLocation = new URL(callbackRes.headers.get("location") || "");
    expect(redirectLocation.pathname).toBe("/dashboard");

    const sessionPair = extractSetCookiePair(callbackRes.headers, SESSION_COOKIE_NAME);
    expect(sessionPair).toContain(SESSION_COOKIE_NAME);
    const rawSession = decodeURIComponent(sessionPair.slice(SESSION_COOKIE_NAME.length + 1));
    const parsedSession = verifySessionToken(rawSession);
    expect(parsedSession?.userId).toBe(newUser.id);
    expect(parsedSession?.tenantId).toBe("tenant-apex");
  });

  it("rejects mismatched state, unverified emails, and inactive accounts", async () => {
    const startRes = await googleStartGet(
      new Request("http://localhost:3000/api/auth/google/start?mode=login")
    );
    const googleAuthUrl = new URL(startRes.headers.get("location") || "");
    const state = googleAuthUrl.searchParams.get("state") || "";
    const nonce = googleAuthUrl.searchParams.get("nonce") || "";
    const stateCookie = extractCookieValue(startRes, GOOGLE_OAUTH_STATE_COOKIE);

    // 1. State tamper check
    const badStateRes = await googleCallbackGet(
      new Request(
        `http://localhost:3000/api/auth/google/callback?code=abc&state=tampered-state`,
        { headers: { cookie: stateCookie } }
      )
    );
    expect(badStateRes.status).toBe(307);
    expect(new URL(badStateRes.headers.get("location") || "").searchParams.get("error")).toMatch(/expired|invalid/i);
    expect(extractSetCookiePair(badStateRes.headers, SESSION_COOKIE_NAME)).toBe("");

    // 2. Unverified email rejection
    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(
          JSON.stringify({ id_token: makeJwtWithNonce(nonce) }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          aud: process.env.GOOGLE_CLIENT_ID,
          iss: "https://accounts.google.com",
          exp: String(Math.floor(Date.now() / 1000) + 3600),
          sub: "google-sub-unverified",
          email: "unverified@example.com",
          email_verified: "false",
          nonce,
        }),
        { status: 200 }
      );
    });

    const unverifiedRes = await googleCallbackGet(
      new Request(
        `http://localhost:3000/api/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`,
        { headers: { cookie: stateCookie } }
      )
    );
    expect(unverifiedRes.status).toBe(307);
    expect(new URL(unverifiedRes.headers.get("location") || "").pathname).toBe("/login");
    expect(extractSetCookiePair(unverifiedRes.headers, SESSION_COOKIE_NAME)).toBe("");

    // 3. Inactive staff account block
    const db = await getDatabase();
    const revokedEmail = `revoked-${crypto.randomBytes(3).toString("hex")}@example.com`;
    db.users = [
      ...(db.users ?? []),
      {
        id: `usr-revoked-${crypto.randomBytes(3).toString("hex")}`,
        tenantId: "tenant-apex",
        email: revokedEmail,
        fullName: "Revoked Staff",
        role: "RECEPTIONIST",
        status: "INACTIVE",
        tokenVersion: 0,
      },
    ];
    await saveDatabase(db);

    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(
          JSON.stringify({ id_token: makeJwtWithNonce(nonce) }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          aud: process.env.GOOGLE_CLIENT_ID,
          iss: "https://accounts.google.com",
          exp: String(Math.floor(Date.now() / 1000) + 3600),
          sub: "google-sub-revoked",
          email: revokedEmail,
          email_verified: "true",
          nonce,
        }),
        { status: 200 }
      );
    });

    const inactiveRes = await googleCallbackGet(
      new Request(
        `http://localhost:3000/api/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`,
        { headers: { cookie: stateCookie } }
      )
    );
    expect(inactiveRes.status).toBe(307);
    expect(new URL(inactiveRes.headers.get("location") || "").searchParams.get("error")).toMatch(/revoked/i);
    expect(extractSetCookiePair(inactiveRes.headers, SESSION_COOKIE_NAME)).toBe("");
  });

  it("handles multi-tenant Google email chooser cleanly and blocks unowned tenant selection", async () => {
    const db = await getDatabase();
    const sharedEmail = `multi-${crypto.randomBytes(3).toString("hex")}@example.com`;
    const secondTenant: Tenant = {
      id: "tenant-second-lib",
      name: "Nalanda Reading Room",
      code: "NLD",
      address: "Pune",
      phone: "9999988888",
      email: sharedEmail,
      status: "ACTIVE",
      subscriptionPlan: "PRO",
      timezone: "Asia/Kolkata",
      receiptPrefix: "NLD",
      createdAt: "2026-01-01",
    };
    db.tenants = [...(db.tenants ?? []), secondTenant];
    db.users = [
      ...(db.users ?? []),
      {
        id: "usr-multi-1",
        tenantId: "tenant-apex",
        email: sharedEmail,
        fullName: "Multi Owner",
        role: "LIBRARY_OWNER",
        status: "ACTIVE",
        tokenVersion: 0,
      },
      {
        id: "usr-multi-2",
        tenantId: "tenant-second-lib",
        email: sharedEmail,
        fullName: "Multi Owner",
        role: "LIBRARY_MANAGER",
        status: "ACTIVE",
        tokenVersion: 0,
      },
    ];
    await saveDatabase(db);

    const startRes = await googleStartGet(
      new Request("http://localhost:3000/api/auth/google/start?mode=login")
    );
    const authUrl = new URL(startRes.headers.get("location") || "");
    const state = authUrl.searchParams.get("state") || "";
    const nonce = authUrl.searchParams.get("nonce") || "";
    const stateCookie = extractCookieValue(startRes, GOOGLE_OAUTH_STATE_COOKIE);

    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(JSON.stringify({ id_token: makeJwtWithNonce(nonce) }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          aud: process.env.GOOGLE_CLIENT_ID,
          iss: "https://accounts.google.com",
          exp: String(Math.floor(Date.now() / 1000) + 3600),
          sub: "google-sub-multi",
          email: sharedEmail,
          email_verified: "true",
          name: "Multi Owner",
          nonce,
        }),
        { status: 200 }
      );
    });

    const cbRes = await googleCallbackGet(
      new Request(
        `http://localhost:3000/api/auth/google/callback?code=ok&state=${encodeURIComponent(state)}`,
        { headers: { cookie: stateCookie } }
      )
    );
    expect(cbRes.status).toBe(307);
    const cbLoc = new URL(cbRes.headers.get("location") || "");
    expect(cbLoc.pathname).toBe("/login");
    expect(cbLoc.searchParams.get("googlePick")).toBe("1");

    const choiceCookie = extractSetCookiePair(cbRes.headers, GOOGLE_TENANT_CHOICE_COOKIE);
    expect(choiceCookie).toContain(GOOGLE_TENANT_CHOICE_COOKIE);

    const ctxRes = await googleContextGet(
      new Request("http://localhost:3000/api/auth/google/context?kind=tenants", {
        headers: { cookie: choiceCookie },
      })
    );
    expect(ctxRes.status).toBe(200);
    const ctxData = (await ctxRes.json()) as {
      tenants: Array<{ tenantId: string }>;
    };
    expect(ctxData.tenants.map((t) => t.tenantId)).toEqual(
      expect.arrayContaining(["tenant-apex", "tenant-second-lib"])
    );

    // Reject unowned tenant choice
    const forbiddenRes = await googleSelectTenantPost(
      new Request("http://localhost:3000/api/auth/google/select-tenant", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: choiceCookie,
        },
        body: JSON.stringify({ tenantId: "tenant-unowned-xyz" }),
      })
    );
    expect(forbiddenRes.status).toBe(403);

    // Complete login into second library
    const selectRes = await googleSelectTenantPost(
      new Request("http://localhost:3000/api/auth/google/select-tenant", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: choiceCookie,
        },
        body: JSON.stringify({ tenantId: "tenant-second-lib" }),
      })
    );
    expect(selectRes.status).toBe(200);
    const sessionPair = extractSetCookiePair(selectRes.headers, SESSION_COOKIE_NAME);
    const session = verifySessionToken(
      decodeURIComponent(sessionPair.slice(SESSION_COOKIE_NAME.length + 1))
    );
    expect(session?.tenantId).toBe("tenant-second-lib");
    expect(session?.userId).toBe("usr-multi-2");
  });

  it("redirects unregistered Google login to prefilled /start-trial and allows passwordless workspace creation only with signed cookie", async () => {
    const startRes = await googleStartGet(
      new Request("http://localhost:3000/api/auth/google/start?mode=login")
    );
    const authUrl = new URL(startRes.headers.get("location") || "");
    const state = authUrl.searchParams.get("state") || "";
    const nonce = authUrl.searchParams.get("nonce") || "";
    const stateCookie = extractCookieValue(startRes, GOOGLE_OAUTH_STATE_COOKIE);
    const freshEmail = `newfounder-${crypto.randomBytes(4).toString("hex")}@example.com`;

    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(JSON.stringify({ id_token: makeJwtWithNonce(nonce) }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          aud: process.env.GOOGLE_CLIENT_ID,
          iss: "https://accounts.google.com",
          exp: String(Math.floor(Date.now() / 1000) + 3600),
          sub: "google-sub-fresh",
          email: freshEmail,
          email_verified: "true",
          name: "Asha Deshmukh",
          nonce,
        }),
        { status: 200 }
      );
    });

    const cbRes = await googleCallbackGet(
      new Request(
        `http://localhost:3000/api/auth/google/callback?code=ok&state=${encodeURIComponent(state)}`,
        { headers: { cookie: stateCookie } }
      )
    );
    expect(cbRes.status).toBe(307);
    const loc = new URL(cbRes.headers.get("location") || "");
    expect(loc.pathname).toBe("/start-trial");
    expect(loc.searchParams.get("google")).toBe("1");
    expect(loc.searchParams.get("from")).toBe("login");

    const signupCookie = extractSetCookiePair(cbRes.headers, GOOGLE_SIGNUP_CONTEXT_COOKIE);
    expect(signupCookie).toContain(GOOGLE_SIGNUP_CONTEXT_COOKIE);

    const ctxRes = await googleContextGet(
      new Request("http://localhost:3000/api/auth/google/context?kind=signup", {
        headers: { cookie: signupCookie },
      })
    );
    expect(ctxRes.status).toBe(200);
    expect(await ctxRes.json()).toMatchObject({
      active: true,
      email: freshEmail,
      name: "Asha Deshmukh",
    });

    // Without signed cookie, passwordless signup MUST fail with 400
    const noCookieSignupRes = await signupTrialPost(
      new Request("http://localhost:3000/api/auth/signup-trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Asha Deshmukh",
          libraryName: "Asha Study Hall",
          city: "Pune",
          email: freshEmail,
          password: "",
        }),
      })
    );
    expect(noCookieSignupRes.status).toBe(400);

    // With valid signed Google signup cookie, passwordless signup succeeds & issues session cookie
    const okSignupRes = await signupTrialPost(
      new Request("http://localhost:3000/api/auth/signup-trial", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: signupCookie,
        },
        body: JSON.stringify({
          fullName: "Asha Deshmukh",
          libraryName: "Asha Study Hall",
          city: "Pune",
          email: freshEmail,
          password: "",
          planInterest: "STARTER_499",
          billingCycle: "MONTHLY",
        }),
      })
    );
    expect(okSignupRes.status).toBe(201);
    const sessionPair = extractSetCookiePair(okSignupRes.headers, SESSION_COOKIE_NAME);
    expect(sessionPair).toContain(SESSION_COOKIE_NAME);

    // DELETE clears cookies
    const delRes = await googleContextDelete();
    expect(delRes.status).toBe(200);
  });
});
