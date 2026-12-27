import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "studyspace_session";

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
  "/api/subscription/webhook",
  "/api/whatsapp/webhook",
]);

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

  const runtimeNodeEnv = options.nodeEnv ?? process.env.NODE_ENV;
  const isProd = runtimeNodeEnv === "production";
  const isTest =
    runtimeNodeEnv === "test" ||
    (options.nodeEnv === undefined && process.env.VITEST === "true");
  const enforce =
    options.enforceAuth ??
    (!isTest || process.env.AUTH_ENFORCE === "true");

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
    return NextResponse.next();
  }

  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));

  const token = match
    ? decodeURIComponent(match.slice(SESSION_COOKIE_NAME.length + 1))
    : "";

  const isValid = token ? await verifySessionCookieEdge(token) : false;

  // Lock down /api/reset in production, and block unauthenticated /api/data
  if (isProd && (pathname === "/api/reset" || (pathname === "/api/data" && !isValid))) {
    return NextResponse.json(
      { error: "Forbidden: legacy data/reset endpoints are disabled in production." },
      { status: 403 }
    );
  }

  if (!enforce) {
    return NextResponse.next();
  }

  if (!isValid) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Unauthorized: valid session cookie required." },
        { status: 401 }
      );
    }
    const loginUrl = new URL("/login", url.origin);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export async function middleware(request: NextRequest) {
  return evaluateMiddlewareAuth(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest|sw\\.js|apple-touch-icon\\.png|robots\\.txt|icons/).*)",
  ],
};
