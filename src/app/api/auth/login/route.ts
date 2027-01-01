import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth/session";
import { normalizeCanonicalRole } from "@/lib/auth";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import { resolveTenantBySlugOrCode } from "@/lib/domain/tenant-identifiers";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
      tenantId?: string;
      tenantCode?: string;
    };

    const email = body.email?.trim().toLowerCase();
    const password = body.password ?? "";
    const rawTenantCode = body.tenantCode?.trim().toUpperCase();
    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const clientIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip")?.trim() ||
      "local";
    const rate = await checkDistributedRateLimit(
      `login:${clientIp}:${email}`,
      10,
      15 * 60 * 1000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many login attempts. Try again in ${rate.retryAfterSeconds}s.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const db = await getDatabase();
    let resolvedTenantId = body.tenantId?.trim() || undefined;
    if (!resolvedTenantId && rawTenantCode) {
      const resolved = resolveTenantBySlugOrCode(
        db.tenants ?? [],
        rawTenantCode,
        { includeSuspended: true }
      );
      if (resolved.ambiguous) {
        return NextResponse.json(
          {
            error:
              "Multiple libraries share this code. Use your unique Library Code or sign in without it.",
          },
          { status: 409 }
        );
      }
      if (!resolved.tenant) {
        return NextResponse.json(
          { error: "Invalid email or password." },
          { status: 401 }
        );
      }
      resolvedTenantId = resolved.tenant.id;
    }

    const loginDigits = email.replace(/\D/g, "");
    const matchingUsers = (db.users ?? []).filter(
      (u) =>
        (u.email.toLowerCase() === email ||
          (loginDigits.length >= 10 &&
            (u.email.replace(/\D/g, "") === loginDigits ||
              (u.phone && u.phone.replace(/\D/g, "") === loginDigits)))) &&
        (!resolvedTenantId || u.tenantId === resolvedTenantId)
    );
    if (matchingUsers.length > 1 && !resolvedTenantId) {
      return NextResponse.json(
        { error: "Multiple libraries found for this email. Please enter your Library Code." },
        { status: 409 }
      );
    }
    const user = matchingUsers[0];

    if (!user) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (user.status === "INACTIVE") {
      return NextResponse.json(
        { error: "Account access has been revoked. Contact library owner." },
        { status: 403 }
      );
    }

    const isPasswordValid = user.passwordHash
      ? verifyPassword(password, user.passwordHash)
      : process.env.NODE_ENV === "test" && password === "studyspace123";

    if (!isPasswordValid) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const canonicalRole = normalizeCanonicalRole(user.role);
    if (canonicalRole === "PLATFORM_ADMIN") {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const defaultBranchAccess =
      canonicalRole === "LIBRARY_OWNER"
        ? "MULTI_BRANCH"
        : "LOCKED";
    const branchAccessMode = user.branchAccessMode ?? defaultBranchAccess;

    const token = signSessionToken({
      userId: user.id,
      tenantId: user.tenantId,
      role: canonicalRole,
      userName: user.fullName,
      tokenVersion: user.tokenVersion ?? 0,
      mustChangePassword: Boolean(user.mustChangePassword),
      defaultBranchId: user.defaultBranchId ?? null,
      branchAccessMode,
      permissionOverrides: user.permissionOverrides,
    });

    const response = NextResponse.json({
      success: true,
      redirectTo: "/dashboard",
      user: {
        id: user.id,
        tenantId: user.tenantId,
        name: user.fullName,
        email: user.email,
        role: canonicalRole,
        defaultBranchId: user.defaultBranchId ?? null,
        branchAccessMode,
        permissionOverrides: user.permissionOverrides ?? {},
        mustChangePassword: Boolean(user.mustChangePassword),
      },
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (err) {
    console.error("[api/auth/login] Unexpected error:", err);
    return NextResponse.json(
      { error: "Database or server error while signing in. Please try again shortly." },
      { status: 503 }
    );
  }
}
