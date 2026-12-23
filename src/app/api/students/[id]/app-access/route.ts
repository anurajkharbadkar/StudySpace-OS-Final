import { NextResponse } from "next/server";
import crypto from "crypto";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import {
  createActivationLinkInDb,
  getEffectiveStudentDeviceLimit,
  getRegisteredStudentDevices,
  normalizeIndianPhone,
  removeRegisteredStudentDeviceInDb,
  resetAllRegisteredStudentDevicesInDb,
  revokeAllStudentSessionsInDb,
} from "@/lib/student-auth";
import { getStudentAppSettings } from "@/lib/domain/tenant-meta";
import type { GuardianLink, StudentAppFeatureToggles } from "@/types";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeRequest(request, "STUDENT_APP_VIEW");
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const { id } = await context.params;
  const studentId = decodeURIComponent(id).trim();

  const db = await getDatabase();
  const student = db.students.find(
    (s) => s.id === studentId && (s.tenantId || "tenant-apex") === sec.tenantId
  );
  if (!student) {
    return NextResponse.json({ success: false, error: "Student not found." }, { status: 404 });
  }

  const activeSessions = (db.studentSessions || [])
    .filter((s) => s.studentId === student.id && s.tenantId === sec.tenantId && !s.revokedAt)
    .sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt));

  const sessions = activeSessions.map((s) => ({
    id: s.id,
    deviceId: s.deviceId,
    deviceLabel: s.deviceLabel,
    city: s.city || null,
    lastSeenAt: s.lastSeenAt,
    createdAt: s.createdAt,
    sharedDevice: Boolean(s.sharedDevice),
  }));

  const appSettings = getStudentAppSettings(db, sec.tenantId);
  const libraryDeviceLimit = appSettings.maxDevicesPerStudent ?? 1;
  const deviceLimit = getEffectiveStudentDeviceLimit(db, student, sec.tenantId);
  const registeredDevices = getRegisteredStudentDevices(db, student.id, sec.tenantId).map((d) => {
    const activeMatch = activeSessions.find((s) => s.deviceId === d.id);
    return {
      id: d.id,
      deviceLabel: d.label,
      firstSeenAt: d.createdAt,
      lastSeenAt: d.lastSeenAt,
      hasActiveSession: Boolean(activeMatch),
      sharedDevice: Boolean(activeMatch?.sharedDevice),
    };
  });

  const requests = (db.studentRequests || [])
    .filter((r) => r.studentId === student.id && r.tenantId === sec.tenantId)
    .slice(0, 20);

  const guardians = (db.guardianLinks || [])
    .filter((g) => g.studentId === student.id && g.tenantId === sec.tenantId)
    .map((g) => ({
      id: g.id,
      name: g.name,
      maskedPhone: `******${g.phone.slice(-4)}`,
      canPay: g.canPay,
      canView: g.canView,
      verifiedAt: g.verifiedAt || null,
    }));

  return NextResponse.json({
    success: true,
    appAccess: {
      activatedAt: student.lastActivatedAt || null,
      lastSignedInAt: student.lastSignedInAt || null,
      studentAppBlocked: Boolean(student.studentAppBlocked),
      studentAppBlockedReason: student.studentAppBlockedReason || null,
      hasPassword: Boolean(student.passwordHash),
      passwordSetAt: student.passwordSetAt || null,
      deviceLimit,
      maxDevicesAllowed: student.maxDevicesAllowed ?? null,
      libraryDeviceLimit,
      registeredDevices,
      featuresOverride: student.studentAppFeaturesOverride || {},
      sessions,
      requests,
      guardians,
    },
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const studentId = decodeURIComponent(id).trim();

  return withRouteMutex(async () => {
    const auth = await authorizeRequest(request);
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const sec = auth.context;
    const body = (await request.json().catch(() => null)) as {
      action?:
        | "GENERATE_INVITE"
        | "REVOKE_ALL_SESSIONS"
        | "SET_DEVICE_LIMIT"
        | "REMOVE_DEVICE"
        | "RESET_DEVICES"
        | "BLOCK_APP"
        | "UNBLOCK_APP"
        | "UPDATE_FEATURES"
        | "LINK_GUARDIAN"
        | "UNLINK_GUARDIAN";
      reason?: string;
      maxDevicesAllowed?: number | null;
      deviceId?: string;
      featuresOverride?: Partial<StudentAppFeatureToggles>;
      guardianName?: string;
      guardianPhone?: string;
      guardianCanPay?: boolean;
      guardianLinkId?: string;
    } | null;

    if (!body?.action) {
      return NextResponse.json({ success: false, error: "action is required." }, { status: 400 });
    }

    if (body.action === "GENERATE_INVITE" && !contextHasPermission(sec, "STUDENT_APP_INVITE")) {
      return NextResponse.json({ success: false, error: "STUDENT_APP_INVITE permission required." }, { status: 403 });
    }
    if (
      (body.action === "REVOKE_ALL_SESSIONS" ||
        body.action === "SET_DEVICE_LIMIT" ||
        body.action === "REMOVE_DEVICE" ||
        body.action === "RESET_DEVICES" ||
        body.action === "LINK_GUARDIAN" ||
        body.action === "UNLINK_GUARDIAN") &&
      !contextHasPermission(sec, "STUDENT_APP_RESET")
    ) {
      return NextResponse.json({ success: false, error: "STUDENT_APP_RESET permission required." }, { status: 403 });
    }
    if (
      (body.action === "BLOCK_APP" ||
        body.action === "UNBLOCK_APP" ||
        body.action === "UPDATE_FEATURES") &&
      !contextHasPermission(sec, "STUDENT_APP_BLOCK")
    ) {
      return NextResponse.json({ success: false, error: "STUDENT_APP_BLOCK permission required." }, { status: 403 });
    }

    const db = await getDatabase();
    const stuIdx = db.students.findIndex(
      (s) => s.id === studentId && (s.tenantId || "tenant-apex") === sec.tenantId
    );
    if (stuIdx === -1) {
      return NextResponse.json({ success: false, error: "Student not found." }, { status: 404 });
    }
    const student = db.students[stuIdx];

    if (body.action === "GENERATE_INVITE") {
      if (student.status === "PENDING") {
        return NextResponse.json(
          {
            success: false,
            error: "Confirm this student's admission in Admissions before allocating Student App access.",
          },
          { status: 409 }
        );
      }
      const { rawToken, record } = createActivationLinkInDb(db, {
        studentId: student.id,
        tenantId: sec.tenantId,
        createdBy: sec.userId,
        kind: "STAFF_INVITE",
        ttlHours: 24,
      });
      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "STUDENT_APP_ACCESS_UPDATE",
        entityType: "STUDENT",
        entityId: student.id,
        details: `Generated 24h Student App activation link for ${student.studentCode}`,
      });
      const activationPath = `/student/login?activate=${encodeURIComponent(rawToken)}`;
      await saveDatabase(db);
      return NextResponse.json({
        success: true,
        activationPath,
        inviteUrl: activationPath,
        expiresAt: record.expiresAt,
      });
    }

    if (body.action === "REVOKE_ALL_SESSIONS") {
      const revokedCount = revokeAllStudentSessionsInDb(db, student.id, {
        revokedBy: sec.userId,
        reason: body.reason || "STAFF_SIGN_OUT_EVERYWHERE",
      });
      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "STUDENT_SESSION_REVOKED",
        entityType: "STUDENT",
        entityId: student.id,
        details: `Staff revoked ${revokedCount} active student app session(s) for ${student.studentCode}`,
      });
      await saveDatabase(db);
      return NextResponse.json({ success: true, revokedCount });
    }

    if (body.action === "SET_DEVICE_LIMIT") {
      const appSettings = getStudentAppSettings(db, sec.tenantId);
      const libraryDefault = appSettings.maxDevicesPerStudent ?? 1;
      const rawVal = body.maxDevicesAllowed;
      let nextOverride: number | undefined;
      if (rawVal === null || rawVal === undefined) {
        nextOverride = undefined;
      } else {
        const parsed = Math.round(Number(rawVal));
        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 10) {
          return NextResponse.json(
            { success: false, error: "Device limit must be between 1 and 10." },
            { status: 400 }
          );
        }
        nextOverride = parsed === libraryDefault ? undefined : parsed;
      }
      db.students[stuIdx] = {
        ...student,
        maxDevicesAllowed: nextOverride,
      };
      const effectiveLimit = nextOverride ?? libraryDefault;
      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "STUDENT_APP_ACCESS_UPDATE",
        entityType: "STUDENT",
        entityId: student.id,
        details: `Updated registered device cap to ${effectiveLimit} for ${student.studentCode}${nextOverride === undefined ? " (library default)" : ""}`,
      });
      await saveDatabase(db);
      return NextResponse.json({
        success: true,
        deviceLimit: effectiveLimit,
        maxDevicesAllowed: nextOverride ?? null,
        message: `Allowed devices set to ${effectiveLimit} for ${student.fullName}.`,
      });
    }

    if (body.action === "REMOVE_DEVICE") {
      const targetDeviceId = body.deviceId?.trim();
      if (!targetDeviceId) {
        return NextResponse.json({ success: false, error: "deviceId is required." }, { status: 400 });
      }
      const { removedDevice, revokedSessions } = removeRegisteredStudentDeviceInDb(db, {
        studentId: student.id,
        tenantId: sec.tenantId,
        deviceId: targetDeviceId,
        revokedBy: sec.userId,
      });
      if (!removedDevice && revokedSessions === 0) {
        return NextResponse.json({ success: false, error: "Registered device not found." }, { status: 404 });
      }
      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "STUDENT_SESSION_REVOKED",
        entityType: "STUDENT",
        entityId: student.id,
        details: `Removed registered device (${targetDeviceId.slice(0, 8)}) and revoked ${revokedSessions} session(s) for ${student.studentCode}`,
      });
      await saveDatabase(db);
      return NextResponse.json({
        success: true,
        removedDevice,
        revokedSessions,
        message: "Registered device removed. Student can sign in on a new phone.",
      });
    }

    if (body.action === "RESET_DEVICES") {
      const { removedDevices, revokedSessions } = resetAllRegisteredStudentDevicesInDb(db, {
        studentId: student.id,
        tenantId: sec.tenantId,
        revokedBy: sec.userId,
        reason: body.reason || "STAFF_DEVICE_RESET",
      });
      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "STUDENT_SESSION_REVOKED",
        entityType: "STUDENT",
        entityId: student.id,
        details: `Reset all ${removedDevices} registered device(s) and revoked ${revokedSessions} session(s) for ${student.studentCode}`,
      });
      await saveDatabase(db);
      return NextResponse.json({
        success: true,
        removedDevices,
        revokedSessions,
        message: `Cleared ${removedDevices} registered device(s). Student can bind a new phone on next sign-in.`,
      });
    }

    if (body.action === "BLOCK_APP") {
      const reason = body.reason?.trim() || "Blocked by library staff";
      db.students[stuIdx] = {
        ...student,
        studentAppBlocked: true,
        studentAppBlockedReason: reason,
      };
      const revokedCount = revokeAllStudentSessionsInDb(db, student.id, {
        revokedBy: sec.userId,
        reason: "APP_ACCESS_BLOCKED",
      });
      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "STUDENT_APP_ACCESS_UPDATE",
        entityType: "STUDENT",
        entityId: student.id,
        details: `Blocked Student App access for ${student.studentCode} (revoked ${revokedCount} sessions): ${reason}`,
      });
      await saveDatabase(db);
      return NextResponse.json({ success: true, revokedCount });
    }

    if (body.action === "UNBLOCK_APP") {
      db.students[stuIdx] = {
        ...student,
        studentAppBlocked: false,
        studentAppBlockedReason: undefined,
      };
      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "STUDENT_APP_ACCESS_UPDATE",
        entityType: "STUDENT",
        entityId: student.id,
        details: `Restored Student App access for ${student.studentCode}`,
      });
      await saveDatabase(db);
      return NextResponse.json({ success: true });
    }

    if (body.action === "UPDATE_FEATURES") {
      db.students[stuIdx] = {
        ...student,
        studentAppFeaturesOverride: {
          ...(student.studentAppFeaturesOverride || {}),
          ...(body.featuresOverride || {}),
        },
      };
      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "STUDENT_APP_ACCESS_UPDATE",
        entityType: "STUDENT",
        entityId: student.id,
        details: `Updated per-student Student App feature overrides for ${student.studentCode}`,
      });
      await saveDatabase(db);
      return NextResponse.json({ success: true });
    }

    if (body.action === "LINK_GUARDIAN") {
      const gPhone = normalizeIndianPhone(body.guardianPhone || "");
      const gName = body.guardianName?.trim() || "";
      if (gPhone.length !== 10 || gName.length < 2) {
        return NextResponse.json(
          { success: false, error: "Valid guardian name and 10-digit phone required." },
          { status: 400 }
        );
      }
      const link: GuardianLink = {
        id: `glk-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
        tenantId: sec.tenantId,
        studentId: student.id,
        name: gName,
        phone: gPhone,
        canPay: body.guardianCanPay !== false,
        canView: true,
        verifiedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };
      db.guardianLinks = [
        link,
        ...(db.guardianLinks || []).filter(
          (g) => !(g.studentId === student.id && normalizeIndianPhone(g.phone) === gPhone)
        ),
      ];
      db.students[stuIdx] = {
        ...student,
        guardianName: gName,
        guardianPhone: gPhone,
        guardianCanPay: link.canPay,
        guardianCanView: true,
      };
      await saveDatabase(db);
      return NextResponse.json({ success: true, guardian: link }, { status: 201 });
    }

    if (body.action === "UNLINK_GUARDIAN" && body.guardianLinkId) {
      db.guardianLinks = (db.guardianLinks || []).filter(
        (g) => !(g.id === body.guardianLinkId && g.studentId === student.id && g.tenantId === sec.tenantId)
      );
      await saveDatabase(db);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ success: false, error: "Unsupported action." }, { status: 400 });
  });
}
