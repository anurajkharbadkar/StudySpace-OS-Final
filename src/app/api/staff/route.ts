import { NextResponse } from "next/server";
import {
  getSecurityContext,
  verifyActiveSession,
  contextHasPermission,
  invalidateActiveSessionCache,
  normalizeCanonicalRole,
} from "@/lib/auth";
import { generateTemporaryPassword, hashPassword } from "@/lib/auth/session";
import {
  resolveEffectivePermissions,
  sanitizePermissionOverrides,
  type PermissionAction,
} from "@/lib/auth/permissions";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import type { AuditLog, BranchAccessMode, User, UserRole } from "@/types";

function formatStaffResponse(user: User) {
  const canonicalRole = normalizeCanonicalRole(user.role);
  const overrides = sanitizePermissionOverrides(user.permissionOverrides);
  const branchAccessMode: BranchAccessMode =
    user.branchAccessMode ??
    (canonicalRole === "LIBRARY_OWNER" || canonicalRole === "PLATFORM_ADMIN"
      ? "MULTI_BRANCH"
      : "LOCKED");

  return {
    id: user.id,
    email: user.email,
    phone: user.phone ?? null,
    fullName: user.fullName,
    role: user.role,
    canonicalRole,
    tenantId: user.tenantId,
    defaultBranchId: user.defaultBranchId ?? null,
    branchAccessMode,
    permissionOverrides: overrides ?? {},
    effectivePermissions: resolveEffectivePermissions(canonicalRole, overrides),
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

  if (
    !contextHasPermission(sec, "STAFF_VIEW") &&
    !contextHasPermission(sec, "STAFF_MANAGE") &&
    !contextHasPermission(sec, "SETTINGS_MODIFY")
  ) {
    return NextResponse.json(
      { error: "Forbidden: insufficient permissions to view staff accounts." },
      { status: 403 }
    );
  }

  const db = await getDatabase();
  const staff = (db.users ?? [])
    .filter((u) => u.tenantId === sec.tenantId)
    .map(formatStaffResponse);

  const branches = (db.branches ?? [])
    .filter((b) => b.tenantId === sec.tenantId && b.isActive)
    .map((b) => ({ id: b.id, name: b.name, code: b.code, isDefault: b.isDefault }));

  return NextResponse.json({ tenantId: sec.tenantId, staff, branches });
}

export async function POST(request: Request) {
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

  if (
    !contextHasPermission(sec, "STAFF_MANAGE") &&
    !contextHasPermission(sec, "SETTINGS_MODIFY")
  ) {
    return NextResponse.json(
      { error: "Forbidden: insufficient permissions to invite staff." },
      { status: 403 }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => ({}))) as {
      fullName?: string;
      email?: string;
      phone?: string;
      role?: UserRole;
      password?: string;
      defaultBranchId?: string | null;
      branchAccessMode?: BranchAccessMode;
      permissionOverrides?: Record<string, boolean>;
    };

    const fullName = body.fullName?.trim();
    const rawEmail = body.email?.trim().toLowerCase() || "";
    const phoneDigits = body.phone?.trim().replace(/\D/g, "") || "";
    const contactEmail =
      rawEmail || (phoneDigits ? `${phoneDigits}@staff.studyspace.local` : "");

    if (!fullName || !contactEmail) {
      return NextResponse.json(
        { error: "Staff full name and email or mobile are required." },
        { status: 400 }
      );
    }

    const customPassword =
      typeof body.password === "string" && body.password.trim().length > 0
        ? body.password.trim()
        : "";
    if (customPassword && customPassword.length < 8) {
      return NextResponse.json(
        { error: "Initial password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const requestedRole: UserRole =
      body.role === "LIBRARY_MANAGER" ||
      body.role === "LIBRARY_OWNER" ||
      body.role === "FRONT_DESK_OPERATOR"
        ? body.role
        : "FRONT_DESK_OPERATOR";

    if (
      requestedRole === "LIBRARY_OWNER" &&
      sec.canonicalRole !== "LIBRARY_OWNER" &&
      sec.canonicalRole !== "PLATFORM_ADMIN"
    ) {
      return NextResponse.json(
        { error: "Forbidden: only Library Owners can invite another Owner." },
        { status: 403 }
      );
    }

    const db = await getDatabase();
    const users = db.users ?? [];

    if (
      users.some(
        (u) =>
          u.tenantId === sec.tenantId &&
          (u.email.toLowerCase() === contactEmail ||
            (phoneDigits.length >= 10 &&
              (u.phone?.replace(/\D/g, "") === phoneDigits ||
                u.email.replace(/\D/g, "") === phoneDigits)))
      )
    ) {
      return NextResponse.json(
        { error: "A staff account with this email/mobile already exists." },
        { status: 409 }
      );
    }

    const defaultBranch = (db.branches ?? []).find(
      (b) => b.tenantId === sec.tenantId && b.isDefault
    );
    const branchAccessMode: BranchAccessMode =
      body.branchAccessMode === "MULTI_BRANCH" || body.branchAccessMode === "LOCKED"
        ? body.branchAccessMode
        : requestedRole === "LIBRARY_OWNER"
        ? "MULTI_BRANCH"
        : "LOCKED";

    const assignedBranchId =
      body.defaultBranchId === null
        ? null
        : body.defaultBranchId?.trim() || defaultBranch?.id || null;

    const cleanOverrides = sanitizePermissionOverrides(body.permissionOverrides);
    if (
      sec.canonicalRole !== "LIBRARY_OWNER" &&
      sec.canonicalRole !== "PLATFORM_ADMIN" &&
      cleanOverrides
    ) {
      const forbiddenGrant = Object.entries(cleanOverrides).some(
        ([action, allowed]) =>
          allowed === true && !contextHasPermission(sec, action as PermissionAction)
      );
      if (forbiddenGrant) {
        return NextResponse.json(
          { error: "Forbidden: cannot grant permissions you do not possess." },
          { status: 403 }
        );
      }
    }
    const plainPassword = customPassword || generateTemporaryPassword();

    const newUser: User = {
      id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      email: contactEmail,
      ...(phoneDigits ? { phone: phoneDigits } : {}),
      fullName,
      role: requestedRole,
      tenantId: sec.tenantId,
      defaultBranchId: assignedBranchId,
      branchAccessMode,
      permissionOverrides: cleanOverrides,
      passwordHash: hashPassword(plainPassword),
      tokenVersion: 0,
      mustChangePassword: true,
      status: "ACTIVE",
    };

    const auditEntry: AuditLog = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: newUser.id,
      details: `Invited staff member ${fullName} (${requestedRole}, branchMode=${branchAccessMode})`,
      afterState: {
        id: newUser.id,
        email: newUser.email,
        role: requestedRole,
        defaultBranchId: assignedBranchId,
        branchAccessMode,
        permissionOverrides: cleanOverrides ?? {},
      },
      timestamp: new Date().toISOString(),
    };

    db.users = [newUser, ...users];
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json(
      {
        success: true,
        temporaryPassword: customPassword ? undefined : plainPassword,
        mustChangePassword: true,
        user: formatStaffResponse(newUser),
      },
      { status: 201 }
    );
  });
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

  if (
    !contextHasPermission(sec, "STAFF_MANAGE") &&
    !contextHasPermission(sec, "SETTINGS_MODIFY")
  ) {
    return NextResponse.json(
      { error: "Forbidden: insufficient permissions to modify or revoke staff." },
      { status: 403 }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => ({}))) as {
      userId?: string;
      status?: "ACTIVE" | "INACTIVE";
      role?: UserRole;
      defaultBranchId?: string | null;
      branchAccessMode?: BranchAccessMode;
      permissionOverrides?: Record<string, boolean> | null;
      revokeSessions?: boolean;
      resetPassword?: boolean;
    };

    if (!body.userId) {
      return NextResponse.json({ error: "userId is required." }, { status: 400 });
    }

    const db = await getDatabase();
    const users = db.users ?? [];
    const idx = users.findIndex(
      (u) => u.id === body.userId && u.tenantId === sec.tenantId
    );

    if (idx === -1) {
      return NextResponse.json(
        { error: "Staff member not found for this tenant." },
        { status: 404 }
      );
    }

    const before = users[idx];
    const beforeCanonical = normalizeCanonicalRole(before.role);

    // Prevent non-owner from altering an Owner account or promoting anyone to Owner
    if (
      sec.canonicalRole !== "LIBRARY_OWNER" &&
      sec.canonicalRole !== "PLATFORM_ADMIN" &&
      (beforeCanonical === "LIBRARY_OWNER" ||
        beforeCanonical === "PLATFORM_ADMIN" ||
        body.role === "LIBRARY_OWNER" ||
        body.role === "PLATFORM_ADMIN")
    ) {
      return NextResponse.json(
        { error: "Forbidden: only Library Owners can modify or assign Owner accounts." },
        { status: 403 }
      );
    }

    const nextRole = body.role ?? before.role;
    const nextCanonical = normalizeCanonicalRole(nextRole);
    const nextStatus = body.status ?? before.status;

    // Guard against removing or deactivating the last active Owner of the tenant
    if (
      beforeCanonical === "LIBRARY_OWNER" &&
      before.status === "ACTIVE" &&
      (nextStatus === "INACTIVE" || nextCanonical !== "LIBRARY_OWNER")
    ) {
      const activeOwnersCount = users.filter(
        (u) =>
          u.tenantId === sec.tenantId &&
          u.status === "ACTIVE" &&
          normalizeCanonicalRole(u.role) === "LIBRARY_OWNER"
      ).length;

      if (activeOwnersCount <= 1) {
        return NextResponse.json(
          {
            error:
              "Cannot deactivate or demote the last active Library Owner. Assign another Owner first.",
          },
          { status: 400 }
        );
      }
    }

    const nextOverrides =
      body.permissionOverrides === null
        ? undefined
        : body.permissionOverrides !== undefined
        ? sanitizePermissionOverrides(body.permissionOverrides)
        : before.permissionOverrides;

    if (
      sec.canonicalRole !== "LIBRARY_OWNER" &&
      sec.canonicalRole !== "PLATFORM_ADMIN" &&
      body.permissionOverrides !== undefined
    ) {
      if (before.id === sec.userId) {
        return NextResponse.json(
          { error: "Forbidden: cannot modify your own permission overrides." },
          { status: 403 }
        );
      }
      const forbiddenGrant = Object.entries(nextOverrides ?? {}).some(
        ([action, allowed]) =>
          allowed === true && !contextHasPermission(sec, action as PermissionAction)
      );
      if (forbiddenGrant) {
        return NextResponse.json(
          { error: "Forbidden: cannot grant permissions you do not possess." },
          { status: 403 }
        );
      }
    }

    let newTemporaryPassword: string | undefined;
    let nextPasswordHash = before.passwordHash;
    let nextMustChangePassword = before.mustChangePassword;
    if (body.resetPassword) {
      newTemporaryPassword = generateTemporaryPassword();
      nextPasswordHash = hashPassword(newTemporaryPassword);
      nextMustChangePassword = true;
    }

    const shouldBumpTokenVersion =
      Boolean(body.revokeSessions) ||
      Boolean(body.resetPassword) ||
      nextStatus === "INACTIVE" ||
      nextCanonical !== beforeCanonical ||
      body.permissionOverrides !== undefined ||
      body.branchAccessMode !== undefined;

    const updated: User = {
      ...before,
      status: nextStatus,
      role: nextRole,
      defaultBranchId:
        body.defaultBranchId !== undefined
          ? body.defaultBranchId
          : before.defaultBranchId,
      branchAccessMode:
        body.branchAccessMode !== undefined
          ? body.branchAccessMode
          : before.branchAccessMode,
      permissionOverrides: nextOverrides,
      passwordHash: nextPasswordHash,
      mustChangePassword: nextMustChangePassword,
      tokenVersion: shouldBumpTokenVersion
        ? (before.tokenVersion ?? 0) + 1
        : before.tokenVersion ?? 0,
    };

    users[idx] = updated;
    db.users = users;

    const actionDesc = body.revokeSessions
      ? `Revoked all active sessions for ${updated.fullName}`
      : body.resetPassword
      ? `Reset password & rotated sessions for ${updated.fullName}`
      : `Updated staff ${updated.fullName} (role=${updated.role}, status=${updated.status})`;

    const auditEntry: AuditLog = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: updated.id,
      details: actionDesc,
      beforeState: {
        status: before.status,
        role: before.role,
        defaultBranchId: before.defaultBranchId ?? null,
        branchAccessMode: before.branchAccessMode ?? null,
        permissionOverrides: before.permissionOverrides ?? {},
      },
      afterState: {
        status: updated.status,
        role: updated.role,
        defaultBranchId: updated.defaultBranchId ?? null,
        branchAccessMode: updated.branchAccessMode ?? null,
        permissionOverrides: updated.permissionOverrides ?? {},
        sessionsRevoked: Boolean(body.revokeSessions || body.resetPassword),
      },
      timestamp: new Date().toISOString(),
    };

    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);
    invalidateActiveSessionCache(sec.tenantId, updated.id);

    return NextResponse.json({
      success: true,
      sessionsRevoked: Boolean(shouldBumpTokenVersion),
      temporaryPassword: newTemporaryPassword,
      user: formatStaffResponse(updated),
    });
  });
}
