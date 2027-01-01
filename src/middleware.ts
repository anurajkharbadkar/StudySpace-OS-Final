import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "studyspace_session";
const STUDENT_SESSION_COOKIE_NAME = "studyspace_student_session";
const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const PUBLIC_PATHS = new Set([
  "/",
  "/login",
  "/start-trial",
  "/request-demo",
  "/privacy",
  "/terms",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/signup-trial",
  "/api/auth/google/start",
  "/api/auth/google/callback",
  "/api/auth/google/context",
  "/api/auth/google/select-tenant",
  "/api/health",
  "/api/leads",
  "/api/cron/lifecycle",
  "/api/subscription/webhook",
  "/api/payments/online/webhook",
  "/api/door-access/webhook",
  "/api/whatsapp/webhook",
]);

const CSRF_EXEMPT_PREFIXES = [
  "/api/cron/",
  "/api/subscription/webhook",
  "/api/payments/online/webhook",
  "/api/door-access/webhook",
  "/api/whatsapp/webhook",
  "/api/auth/google/callback",
];

function normalizeOriginValue(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    // Note: WhatWG URL.origin returns "null" for custom schemes like capacitor:// or ionic://
    if (parsed.protocol === "capacitor:" || parsed.protocol === "ionic:") {
      return `${parsed.protocol}//${parsed.host.toLowerCase()}`;
    }
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.origin.toLowerCase();
    }
    return null;
  } catch {
    return null;
  }
}

function buildAllowedOriginSet(request: Request, url: URL): Set<string> {
  const allowed = new Set<string>([
    url.origin.toLowerCase(),
    "capacitor://localhost",
    "ionic://localhost",
    "https://localhost",
  ]);
  const hostHeader =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.trim();
  const protoHeader = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (hostHeader) {
    if (protoHeader) {
      allowed.add(`${protoHeader.toLowerCase()}://${hostHeader.toLowerCase()}`);
    }
    allowed.add(`https://${hostHeader.toLowerCase()}`);
    allowed.add(`http://${hostHeader.toLowerCase()}`);
  }
  for (const envUrl of [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.CAPACITOR_SERVER_URL,
  ]) {
    const normalized = envUrl ? normalizeOriginValue(envUrl) : null;
    if (normalized) allowed.add(normalized);
  }
  return allowed;
}

function passesCsrfOriginCheck(
  request: Request,
  url: URL,
  hasBrowserSessionCookie: boolean
): boolean {
  const method = request.method.toUpperCase();
  if (!STATE_CHANGING_METHODS.has(method)) return true;
  if (!url.pathname.startsWith("/api/")) return true;
  if (!hasBrowserSessionCookie) return true;
  if (CSRF_EXEMPT_PREFIXES.some((p) => url.pathname.startsWith(p))) return true;

  const allowed = buildAllowedOriginSet(request, url);
  const originHeader = request.headers.get("origin")?.trim();
  if (originHeader) {
    if (originHeader === "null") return false;
    const normalized = normalizeOriginValue(originHeader);
    return normalized ? allowed.has(normalized) : false;
  }

  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "cross-site") return false;

  const refererHeader = request.headers.get("referer")?.trim();
  if (refererHeader) {
    const normalized = normalizeOriginValue(refererHeader);
    return normalized ? allowed.has(normalized) : false;
  }

  return true;
}

function getEdgeSessionSecret(): string {
  const secret =
    process.env.SESSION_SECRET ||
    process.env.AUTH_SESSION_SECRET ||
    process.env.QR_TOKEN_SECRET ||
    process.env.ATTENDANCE_HMAC_SECRET;
  if (secret && secret.trim()) {
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_SECRET (or AUTH_SESSION_SECRET / QR_TOKEN_SECRET) must be configured in production."
    );
  }
  return "studyspace-dev-session-secret-change-in-production";
}

async function verifySessionCookieEdge(token: string): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return false;

  try {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      enc.encode(getEdgeSessionSecret()),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const mac = await crypto.subtle.sign("HMAC", key, enc.encode(encoded));
    const expectedB64 = btoa(String.fromCharCode(...new Uint8Array(mac)))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");

    if (expectedB64 !== sig) return false;

    const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(padded);
    const parsed = JSON.parse(json) as { exp?: number; tenantId?: string };
    if (!parsed.tenantId || typeof parsed.exp !== "number") return false;
    return parsed.exp >= Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export interface MiddlewareEvalOptions {
  nodeEnv?: string;
  enforceAuth?: boolean;
}

export async function evaluateMiddlewareAuth(
  request: Request | NextRequest,
  options: MiddlewareEvalOptions = {}
): Promise<NextResponse> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const incomingReqId = request.headers.get("x-request-id")?.trim() || "";
  const requestId = /^[a-zA-Z0-9._-]{8,64}$/.test(incomingReqId)
    ? incomingReqId
    : crypto.randomUUID();
  const forwardHeaders = new Headers(request.headers);
  forwardHeaders.set("x-request-id", requestId);

  const nextWithReqId = () => {
    const res = NextResponse.next({ request: { headers: forwardHeaders } });
    res.headers.set("x-request-id", requestId);
    return res;
  };
  const jsonWithReqId = (body: Record<string, unknown>, status: number) => {
    const res = NextResponse.json(body, { status });
    res.headers.set("x-request-id", requestId);
    return res;
  };

  const runtimeNodeEnv = options.nodeEnv ?? process.env.NODE_ENV;
  const isProd = runtimeNodeEnv === "production";
  const isTest =
    runtimeNodeEnv === "test" ||
    (options.nodeEnv === undefined && process.env.VITEST === "true");
  const enforce =
    options.enforceAuth ??
    (!isTest || process.env.AUTH_ENFORCE === "true");

  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));

  const token = match
    ? decodeURIComponent(match.slice(SESSION_COOKIE_NAME.length + 1))
    : "";

  const hasBrowserSessionCookie =
    Boolean(token) || cookieHeader.includes(`${STUDENT_SESSION_COOKIE_NAME}=`);
  if (!passesCsrfOriginCheck(request, url, hasBrowserSessionCookie)) {
    return jsonWithReqId(
      { error: "Forbidden: cross-site request blocked." },
      403
    );
  }

  // Always allow static assets, PWA files, and public endpoints
  if (
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname === "/apple-touch-icon.png" ||
    pathname === "/robots.txt" ||
    pathname.startsWith("/icons/") ||
    pathname.startsWith("/join") ||
    pathname.startsWith("/api/join") ||
    pathname === "/enquire" ||
    pathname.startsWith("/enquire/") ||
    pathname === "/api/enquire" ||
    pathname.startsWith("/api/enquire/") ||
    pathname.startsWith("/b/") ||
    pathname === "/c" ||
    pathname.startsWith("/c/") ||
    pathname === "/sitemap.xml" ||
    pathname === "/student" ||
    pathname.startsWith("/student/") ||
    pathname === "/api/student" ||
    pathname.startsWith("/api/student/") ||
    PUBLIC_PATHS.has(pathname)
  ) {
    return nextWithReqId();
  }

  const isValid = token ? await verifySessionCookieEdge(token) : false;

  // Lock down /api/reset in production, and block unauthenticated /api/data
  if (isProd && (pathname === "/api/reset" || (pathname === "/api/data" && !isValid))) {
    return jsonWithReqId(
      { error: "Forbidden: legacy data/reset endpoints are disabled in production." },
      403
    );
  }

  if (!enforce) {
    return nextWithReqId();
  }

  if (!isValid) {
    if (pathname.startsWith("/api/")) {
      return jsonWithReqId(
        { error: "Unauthorized: valid session cookie required." },
        401
      );
    }
    const loginUrl = new URL("/login", url.origin);
    const redirectRes = NextResponse.redirect(loginUrl);
    redirectRes.headers.set("x-request-id", requestId);
    return redirectRes;
  }

  return nextWithReqId();
}

export async function middleware(request: NextRequest) {
  return evaluateMiddlewareAuth(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest|sw\\.js|apple-touch-icon\\.png|robots\\.txt|icons/).*)",
  ],
};
