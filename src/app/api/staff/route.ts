import { NextResponse } from "next/server";
import { getSecurityContext } from "@/lib/auth";
import { hasPermission, hashPassword } from "@/lib/auth/session";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import type { AuditLog, User, UserRole } from "@/types";

export async function GET(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json(
      { error: sec.authError ?? "Unauthorized" },
      { status: 401 }
    );
  }

  if (
    !hasPermission(sec.canonicalRole, "SETTINGS_MODIFY") &&
    sec.canonicalRole !== "LIBRARY_MANAGER"
  ) {
    return NextResponse.json(
      { error: "Forbidden: insufficient permissions to view staff accounts." },
      { status: 403 }
    );
  }

  const db = await getDatabase();
  const staff = (db.users ?? [])
    .filter((u) => u.tenantId === sec.tenantId)
    .map((u) => ({
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      role: u.role,
      tenantId: u.tenantId,
      status: u.status,
    }));

  return NextResponse.json({ tenantId: sec.tenantId, staff });
}

export async function POST(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json(
      { error: sec.authError ?? "Unauthorized" },
      { status: 401 }
    );
  }

  if (!hasPermission(sec.canonicalRole, "SETTINGS_MODIFY")) {
    return NextResponse.json(
      { error: "Forbidden: only owners can invite staff." },
      { status: 403 }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json()) as {
      fullName?: string;
      email?: string;
      phone?: string;
      role?: UserRole;
      password?: string;
    };

    const fullName = body.fullName?.trim();
    const contactEmail =
      body.email?.trim().toLowerCase() ||
      (body.phone ? `${body.phone.replace(/\D/g, "")}@staff.studyspace.local` : "");

    if (!fullName || !contactEmail) {
      return NextResponse.json(
        { error: "Staff full name and email or mobile are required." },
        { status: 400 }
      );
    }

    const assignedRole: UserRole =
      body.role === "LIBRARY_MANAGER" ||
      body.role === "LIBRARY_OWNER" ||
      body.role === "FRONT_DESK_OPERATOR"
        ? body.role
        : "FRONT_DESK_OPERATOR";

    const db = await getDatabase();
    const users = db.users ?? [];

    if (
      users.some(
        (u) =>
          u.tenantId === sec.tenantId &&
          u.email.toLowerCase() === contactEmail
      )
    ) {
      return NextResponse.json(
        { error: "A staff account with this email/mobile already exists." },
        { status: 409 }
      );
    }

    const newUser: User = {
      id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      email: contactEmail,
      fullName,
      role: assignedRole,
      tenantId: sec.tenantId,
      passwordHash: hashPassword(body.password || "studyspace123"),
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
      details: `Invited staff member ${fullName} (${assignedRole})`,
      afterState: { id: newUser.id, email: newUser.email, role: assignedRole },
      timestamp: new Date().toISOString(),
    };

    db.users = [newUser, ...users];
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json(
      {
        success: true,
        user: {
          id: newUser.id,
          email: newUser.email,
          fullName: newUser.fullName,
          role: newUser.role,
          tenantId: newUser.tenantId,
          status: newUser.status,
        },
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

  if (!hasPermission(sec.canonicalRole, "SETTINGS_MODIFY")) {
    return NextResponse.json(
      { error: "Forbidden: only owners can modify or revoke staff." },
      { status: 403 }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json()) as {
      userId?: string;
      status?: "ACTIVE" | "INACTIVE";
      role?: UserRole;
      revokeSessions?: boolean;
    };

    if (!body.userId) {
      return NextResponse.json(
        { error: "userId is required." },
        { status: 400 }
      );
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
    const shouldBumpTokenVersion =
      Boolean(body.revokeSessions) || body.status === "INACTIVE";
    const updated: User = {
      ...before,
      status: body.status ?? before.status,
      role: body.role ?? before.role,
      tokenVersion: shouldBumpTokenVersion
        ? (before.tokenVersion ?? 0) + 1
        : before.tokenVersion ?? 0,
    };
    users[idx] = updated;
    db.users = users;

    const actionDesc = body.revokeSessions
      ? `Revoked all active sessions for ${updated.fullName}`
      : `Updated staff ${updated.fullName} (status=${updated.status}, role=${updated.role})`;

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
      beforeState: { status: before.status, role: before.role },
      afterState: {
        status: updated.status,
        role: updated.role,
        sessionsRevoked: Boolean(body.revokeSessions),
      },
      timestamp: new Date().toISOString(),
    };

    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({
      success: true,
      sessionsRevoked: Boolean(body.revokeSessions),
      user: {
        id: updated.id,
        email: updated.email,
        fullName: updated.fullName,
        role: updated.role,
        tenantId: updated.tenantId,
        status: updated.status,
      },
    });
  });
}
