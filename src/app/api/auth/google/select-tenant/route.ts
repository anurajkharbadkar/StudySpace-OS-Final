import { NextResponse } from "next/server";
import { normalizeCanonicalRole } from "@/lib/auth";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import {
  GOOGLE_TENANT_CHOICE_COOKIE,
  applyStaffSessionCookie,
  findStaffAccountsByEmail,
  readGoogleTenantChoiceFromRequest,
} from "@/lib/auth/google-oauth";

export async function POST(request: Request) {
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "local";
  const rate = await checkDistributedRateLimit(
    `google-select-tenant:${clientIp}`,
    20,
    15 * 60 * 1000
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many attempts. Try again in ${rate.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  let body: { tenantId?: string };
  try {
    body = (await request.json()) as { tenantId?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const tenantId = typeof body.tenantId === "string" ? body.tenantId.trim() : "";
  if (!tenantId) {
    return NextResponse.json({ error: "tenantId is required." }, { status: 400 });
  }

  const choice = readGoogleTenantChoiceFromRequest(request);
  if (!choice) {
    return NextResponse.json(
      { error: "Google sign-in session expired. Please continue with Google again." },
      { status: 401 }
    );
  }

  const allowedTenant = choice.tenants.find((t) => t.tenantId === tenantId);
  if (!allowedTenant) {
    return NextResponse.json(
      { error: "Selected workspace is not available for this Google account." },
      { status: 403 }
    );
  }

  try {
    const { accounts } = await findStaffAccountsByEmail({
      email: choice.email,
      tenantId,
    });
    const matched = accounts.find((a) => a.id === allowedTenant.userId) || accounts[0];

    if (!matched) {
      return NextResponse.json(
        { error: "Workspace account not found." },
        { status: 404 }
      );
    }
    if (matched.status === "INACTIVE") {
      return NextResponse.json(
        { error: "Account access has been revoked. Contact library owner." },
        { status: 403 }
      );
    }

    const expectedRedirect =
      normalizeCanonicalRole(matched.role) === "PLATFORM_ADMIN"
        ? "/admin"
        : "/dashboard";
    const response = NextResponse.json({
      success: true,
      redirectTo: expectedRedirect,
    });

    applyStaffSessionCookie(response, matched);
    response.cookies.set(GOOGLE_TENANT_CHOICE_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/auth/google",
      maxAge: 0,
    });

    return response;
  } catch (err) {
    console.error("[api/auth/google/select-tenant] Error:", err);
    return NextResponse.json(
      { error: "Unable to complete workspace sign-in. Please try again." },
      { status: 503 }
    );
  }
}
