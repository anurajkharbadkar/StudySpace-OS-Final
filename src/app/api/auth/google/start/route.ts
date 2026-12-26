import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import {
  GOOGLE_OAUTH_STATE_COOKIE,
  buildGoogleAuthorizationUrl,
  generatePkcePair,
  getGoogleOAuthConfig,
  getGoogleRedirectUri,
  resolveOAuthAppOrigin,
  signGoogleOAuthState,
} from "@/lib/auth/google-oauth";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawMode = url.searchParams.get("mode")?.trim().toLowerCase();
  const mode: "login" | "signup" = rawMode === "signup" ? "signup" : "login";
  const rawTenantCode = url.searchParams.get("tenantCode")?.trim().toUpperCase().slice(0, 24) || "";
  const rawPlan = url.searchParams.get("plan")?.trim().toUpperCase().slice(0, 32) || "";

  const origin = resolveOAuthAppOrigin(request);
  const returnPath = mode === "signup" ? "/start-trial" : "/login";

  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "local";
  const rate = await checkDistributedRateLimit(
    `google-oauth-start:${clientIp}`,
    30,
    15 * 60 * 1000
  );
  if (!rate.allowed) {
    const errUrl = new URL(returnPath, origin);
    errUrl.searchParams.set(
      "error",
      `Too many sign-in attempts. Try again in ${rate.retryAfterSeconds}s.`
    );
    return NextResponse.redirect(errUrl);
  }

  const config = getGoogleOAuthConfig();
  if (!config.configured) {
    const errUrl = new URL(returnPath, origin);
    errUrl.searchParams.set(
      "error",
      "Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET or sign in with your password."
    );
    return NextResponse.redirect(errUrl);
  }

  const state = crypto.randomBytes(24).toString("base64url");
  const nonce = crypto.randomBytes(24).toString("base64url");
  const { codeVerifier, codeChallenge } = generatePkcePair();

  const signedState = signGoogleOAuthState({
    state,
    nonce,
    codeVerifier,
    mode,
    ...(rawTenantCode ? { tenantCode: rawTenantCode } : {}),
    ...(rawPlan ? { planInterest: rawPlan } : {}),
  });

  const redirectUri = getGoogleRedirectUri(request);
  const authUrl = buildGoogleAuthorizationUrl({
    clientId: config.clientId,
    redirectUri,
    state,
    nonce,
    codeChallenge,
  });

  const response = NextResponse.redirect(authUrl);
  response.headers.set("Cache-Control", "no-store");
  response.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, signedState, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth/google",
    maxAge: 60 * 10,
  });

  return response;
}
