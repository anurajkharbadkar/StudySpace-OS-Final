import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import { normalizeCanonicalRole } from "@/lib/auth";
import {
  GOOGLE_OAUTH_STATE_COOKIE,
  GOOGLE_SIGNUP_CONTEXT_COOKIE,
  GOOGLE_TENANT_CHOICE_COOKIE,
  applyStaffSessionCookie,
  exchangeAndVerifyGoogleCode,
  findStaffAccountsByEmail,
  getGoogleOAuthConfig,
  getGoogleRedirectUri,
  readCookieValue,
  resolveOAuthAppOrigin,
  signGoogleSignupContext,
  signGoogleTenantChoice,
  verifyGoogleOAuthState,
} from "@/lib/auth/google-oauth";

function clearOAuthStateCookie(response: NextResponse) {
  response.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth/google",
    maxAge: 0,
  });
}

function redirectWithError(
  origin: string,
  path: string,
  message: string,
  extraParams?: Record<string, string>
): NextResponse {
  const target = new URL(path, origin);
  target.searchParams.set("error", message);
  if (extraParams) {
    for (const [k, v] of Object.entries(extraParams)) {
      if (v) target.searchParams.set(k, v);
    }
  }
  const response = NextResponse.redirect(target);
  response.headers.set("Cache-Control", "no-store");
  clearOAuthStateCookie(response);
  return response;
}

function safeTimingMatch(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

export async function GET(request: Request) {
  const origin = resolveOAuthAppOrigin(request);
  const url = new URL(request.url);
  const oauthError = url.searchParams.get("error");
  const code = url.searchParams.get("code")?.trim() || "";
  const stateParam = url.searchParams.get("state")?.trim() || "";

  const rawStateCookie = readCookieValue(request, GOOGLE_OAUTH_STATE_COOKIE);
  const statePayload = rawStateCookie ? verifyGoogleOAuthState(rawStateCookie) : null;
  const fallbackPath = statePayload?.mode === "signup" ? "/start-trial" : "/login";

  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "local";
  const rate = await checkDistributedRateLimit(
    `google-oauth-callback:${clientIp}`,
    30,
    15 * 60 * 1000
  );
  if (!rate.allowed) {
    return redirectWithError(
      origin,
      fallbackPath,
      `Too many sign-in attempts. Try again in ${rate.retryAfterSeconds}s.`
    );
  }

  if (oauthError) {
    const friendly =
      oauthError === "access_denied"
        ? "Google Sign-In was cancelled."
        : "Google Sign-In could not be completed. Please try again.";
    return redirectWithError(origin, fallbackPath, friendly, {
      ...(statePayload?.mode === "signup" && statePayload.planInterest
        ? { plan: statePayload.planInterest }
        : {}),
    });
  }

  if (
    !statePayload ||
    !stateParam ||
    !code ||
    !safeTimingMatch(stateParam, statePayload.state)
  ) {
    return redirectWithError(
      origin,
      fallbackPath,
      "Google Sign-In session expired or was invalid. Please try again."
    );
  }

  const config = getGoogleOAuthConfig();
  if (!config.configured) {
    return redirectWithError(
      origin,
      fallbackPath,
      "Google Sign-In is not configured on this server."
    );
  }

  let identity;
  try {
    identity = await exchangeAndVerifyGoogleCode({
      code,
      codeVerifier: statePayload.codeVerifier,
      expectedNonce: statePayload.nonce,
      redirectUri: getGoogleRedirectUri(request),
      clientId: config.clientId,
      clientSecret: config.clientSecret,
    });
  } catch (err) {
    console.warn("[api/auth/google/callback] Verification failed:", err);
    return redirectWithError(
      origin,
      fallbackPath,
      "Could not verify your Google account. Please try again."
    );
  }

  try {
    const { accounts, invalidTenantCode } = await findStaffAccountsByEmail({
      email: identity.email,
      tenantCode:
        statePayload.mode === "login" ? statePayload.tenantCode : undefined,
    });

    // Mode: Creating a new library workspace (/start-trial)
    if (statePayload.mode === "signup") {
      if (accounts.length > 0) {
        const noticeUrl = new URL("/login", origin);
        noticeUrl.searchParams.set("googleNotice", "existing_account");
        noticeUrl.searchParams.set("email", identity.email);
        const response = NextResponse.redirect(noticeUrl);
        response.headers.set("Cache-Control", "no-store");
        clearOAuthStateCookie(response);
        return response;
      }

      const signupUrl = new URL("/start-trial", origin);
      signupUrl.searchParams.set("google", "1");
      if (statePayload.planInterest) {
        signupUrl.searchParams.set("plan", statePayload.planInterest);
      }

      const response = NextResponse.redirect(signupUrl);
      response.headers.set("Cache-Control", "no-store");
      clearOAuthStateCookie(response);
      response.cookies.set(
        GOOGLE_SIGNUP_CONTEXT_COOKIE,
        signGoogleSignupContext({
          sub: identity.sub,
          email: identity.email,
          name: identity.name,
          picture: identity.picture,
          emailVerified: true,
        }),
        {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: 60 * 20,
        }
      );
      return response;
    }

    // Mode: Existing staff/owner login (/login)
    if (invalidTenantCode) {
      return redirectWithError(
        origin,
        "/login",
        "No library found matching that Library Code."
      );
    }

    if (accounts.length === 0) {
      // Unregistered Google email on /login -> redirect to prefilled workspace onboarding (/start-trial)
      const signupUrl = new URL("/start-trial", origin);
      signupUrl.searchParams.set("google", "1");
      signupUrl.searchParams.set("from", "login");
      const response = NextResponse.redirect(signupUrl);
      response.headers.set("Cache-Control", "no-store");
      clearOAuthStateCookie(response);
      response.cookies.set(
        GOOGLE_SIGNUP_CONTEXT_COOKIE,
        signGoogleSignupContext({
          sub: identity.sub,
          email: identity.email,
          name: identity.name,
          picture: identity.picture,
          emailVerified: true,
        }),
        {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: 60 * 20,
        }
      );
      return response;
    }

    const activeAccounts = accounts.filter((a) => a.status !== "INACTIVE");
    if (activeAccounts.length === 0) {
      return redirectWithError(
        origin,
        "/login",
        "Account access has been revoked. Contact library owner."
      );
    }

    if (activeAccounts.length > 1) {
      const pickUrl = new URL("/login", origin);
      pickUrl.searchParams.set("googlePick", "1");
      const response = NextResponse.redirect(pickUrl);
      response.headers.set("Cache-Control", "no-store");
      clearOAuthStateCookie(response);
      response.cookies.set(
        GOOGLE_TENANT_CHOICE_COOKIE,
        signGoogleTenantChoice({
          sub: identity.sub,
          email: identity.email,
          name: identity.name,
          tenants: activeAccounts.map((acc) => ({
            tenantId: acc.tenantId,
            userId: acc.id,
            libraryName: acc.tenantName,
            libraryCode: acc.tenantCode,
            role: normalizeCanonicalRole(acc.role),
          })),
        }),
        {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/api/auth/google",
          maxAge: 60 * 5,
        }
      );
      return response;
    }

    const targetAccount = activeAccounts[0];
    const dashboardUrl = new URL(
      normalizeCanonicalRole(targetAccount.role) === "PLATFORM_ADMIN"
        ? "/admin"
        : "/dashboard",
      origin
    );
    const response = NextResponse.redirect(dashboardUrl);
    response.headers.set("Cache-Control", "no-store");
    clearOAuthStateCookie(response);
    applyStaffSessionCookie(response, targetAccount);
    return response;
  } catch (err) {
    console.error("[api/auth/google/callback] Unexpected error:", err);
    return redirectWithError(
      origin,
      fallbackPath,
      "Server error while completing Google Sign-In. Please try again."
    );
  }
}
