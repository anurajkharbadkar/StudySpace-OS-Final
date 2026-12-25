import { NextResponse } from "next/server";
import {
  getSecurityContext,
  verifyActiveSession,
  normalizeCanonicalRole,
} from "@/lib/auth";
import {
  SESSION_COOKIE_NAME,
  hashPassword,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth/session";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { normalizePublicImageUrl } from "@/lib/domain/public-branch-catalog";
import type { AuditLog, BranchAccessMode, User } from "@/types";

function extractAvatarFromDashboardPrefsJson(raw?: string | null): string | undefined {
  if (!raw || !raw.trim()) return undefined;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return typeof parsed?._avatarUrl === "string" && parsed._avatarUrl.trim()
      ? parsed._avatarUrl.trim()
      : undefined;
  } catch {
    return undefined;
  }
}

function sanitizeUserProfile(user: User) {
  const canonicalRole = normalizeCanonicalRole(user.role);
  const branchAccessMode: BranchAccessMode =
    user.branchAccessMode ??
    (canonicalRole === "LIBRARY_OWNER" || canonicalRole === "PLATFORM_ADMIN"
      ? "MULTI_BRANCH"
      : "LOCKED");

  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    canonicalRole,
    tenantId: user.tenantId,
    defaultBranchId: user.defaultBranchId ?? null,
    branchAccessMode,
    avatarUrl: user.avatarUrl ?? null,
    mustChangePassword: Boolean(user.mustChangePassword),
    status: user.status,
  };
}

export async function GET(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json(
      { error: sec.authError ?? "Unauthorized" },
      { status: 401 }
    );
  }

  const active = await verifyActiveSession(sec);
  if (!active.active) {
    return NextResponse.json(
      { error: active.error ?? "Session revoked" },
      { status: 401 }
    );
  }

  const { isPostgresConfigured } = await import("@/lib/db/adapter");
  if (isPostgresConfigured()) {
    const { getPrismaClient, withPrismaRetry } = await import(
      "@/lib/db/prisma-tenant"
    );
    const pgUser = await withPrismaRetry(() =>
      getPrismaClient().user.findFirst({
        where: { id: sec.userId, tenantId: sec.tenantId },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          tenantId: true,
          defaultBranchId: true,
          branchAccessMode: true,
          dashboardPrefsJson: true,
          isActive: true,
        },
      })
    );
    if (!pgUser) {
      return NextResponse.json({ error: "User profile not found." }, { status: 404 });
    }
    return NextResponse.json({
      user: sanitizeUserProfile({
        id: pgUser.id,
        email: pgUser.email,
        fullName: pgUser.name,
        role: pgUser.role as User["role"],
        tenantId: pgUser.tenantId,
        defaultBranchId: pgUser.defaultBranchId ?? null,
        branchAccessMode:
          pgUser.branchAccessMode === "MULTI_BRANCH" ? "MULTI_BRANCH" : "LOCKED",
        avatarUrl: extractAvatarFromDashboardPrefsJson(pgUser.dashboardPrefsJson),
        status: pgUser.isActive ? "ACTIVE" : "INACTIVE",
      }),
    });
  }

  const db = await getDatabase();
  const user = (db.users ?? []).find(
    (u) => u.id === sec.userId && u.tenantId === sec.tenantId
  );
  if (!user) {
    return NextResponse.json({ error: "User profile not found." }, { status: 404 });
  }

  return NextResponse.json({ user: sanitizeUserProfile(user) });
}

export async function PATCH(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json(
      { error: sec.authError ?? "Unauthorized" },
      { status: 401 }
    );
  }

  const active = await verifyActiveSession(sec);
  if (!active.active) {
    return NextResponse.json(
      { error: active.error ?? "Session revoked" },
      { status: 401 }
    );
  }

  let body: {
    fullName?: string;
    avatarUrl?: string;
    currentPassword?: string;
    newPassword?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  return withRouteMutex(async () => {
    const db = await getDatabase();
    const users = db.users ?? [];
    const idx = users.findIndex(
      (u) => u.id === sec.userId && u.tenantId === sec.tenantId
    );
    if (idx === -1) {
      return NextResponse.json({ error: "User profile not found." }, { status: 404 });
    }

    const existing = users[idx];
    if (existing.status === "INACTIVE") {
      return NextResponse.json(
        { error: "Account is inactive." },
        { status: 403 }
      );
    }

    let nextFullName = existing.fullName;
    if (typeof body.fullName === "string") {
      const trimmed = body.fullName.trim();
      if (trimmed.length < 2 || trimmed.length > 80) {
        return NextResponse.json(
          { error: "Display name must be between 2 and 80 characters." },
          { status: 400 }
        );
      }
      nextFullName = trimmed;
    }

    let nextAvatarUrl = existing.avatarUrl;
    let avatarChanged = false;
    if (typeof body.avatarUrl === "string") {
      const trimmedAvatar = body.avatarUrl.trim();
      if (!trimmedAvatar) {
        if (existing.avatarUrl) avatarChanged = true;
        nextAvatarUrl = undefined;
      } else {
        const normalizedAvatar = normalizePublicImageUrl(trimmedAvatar);
        if (!normalizedAvatar) {
          return NextResponse.json(
            {
              error:
                "Invalid profile photo URL. Paste a Google Drive file share link or direct HTTPS image link.",
            },
            { status: 400 }
          );
        }
        if (normalizedAvatar !== existing.avatarUrl) avatarChanged = true;
        nextAvatarUrl = normalizedAvatar;
      }
    }

    let nextPasswordHash = existing.passwordHash;
    let passwordChanged = false;
    if (typeof body.newPassword === "string" && body.newPassword.length > 0) {
      const currentPassword = body.currentPassword ?? "";
      if (!currentPassword) {
        return NextResponse.json(
          { error: "Current password is required to set a new password." },
          { status: 400 }
        );
      }
      const isCurrentValid = existing.passwordHash
        ? verifyPassword(currentPassword, existing.passwordHash)
        : process.env.NODE_ENV === "test" && currentPassword === "studyspace123";
      if (!isCurrentValid) {
        return NextResponse.json(
          { error: "Current password is incorrect." },
          { status: 403 }
        );
      }
      if (body.newPassword.length < 8) {
        return NextResponse.json(
          { error: "New password must be at least 8 characters." },
          { status: 400 }
        );
      }
      if (existing.mustChangePassword && body.newPassword === currentPassword) {
        return NextResponse.json(
          { error: "New password must differ from your initial password." },
          { status: 400 }
        );
      }
      nextPasswordHash = hashPassword(body.newPassword);
      passwordChanged = true;
    }

    const updatedUser: User = {
      ...existing,
      fullName: nextFullName,
      avatarUrl: nextAvatarUrl,
      passwordHash: nextPasswordHash,
      mustChangePassword: passwordChanged ? false : existing.mustChangePassword,
    };
    users[idx] = updatedUser;
    db.users = users;

    const auditEntry: AuditLog = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: nextFullName,
      actorRole: sec.canonicalRole,
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: existing.id,
      details: passwordChanged
        ? `${nextFullName} updated their account password`
        : avatarChanged
        ? `${nextFullName} updated their profile photo and details`
        : `${nextFullName} updated their profile display name`,
      timestamp: new Date().toISOString(),
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])].slice(0, 500);

    await saveDatabase(db);

    const response = NextResponse.json({
      success: true,
      user: sanitizeUserProfile(updatedUser),
    });

    if (sec.authenticatedByCookie) {
      const canonicalRole = normalizeCanonicalRole(updatedUser.role);
      const token = signSessionToken({
        userId: updatedUser.id,
        tenantId: updatedUser.tenantId,
        role: canonicalRole,
        userName: updatedUser.fullName,
        tokenVersion: updatedUser.tokenVersion ?? 0,
        mustChangePassword: Boolean(updatedUser.mustChangePassword),
        defaultBranchId: updatedUser.defaultBranchId ?? null,
        branchAccessMode: updatedUser.branchAccessMode,
        permissionOverrides: updatedUser.permissionOverrides,
      });
      response.cookies.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
    }

    return response;
  });
}
