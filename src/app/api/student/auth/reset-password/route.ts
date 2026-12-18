import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { getStudentAppSettings } from "@/lib/domain/tenant-meta";
import {
  STUDENT_CHOOSER_COOKIE_NAME,
  STUDENT_OTP_COOKIE_NAME,
  attachStudentDeviceCookie,
  attachStudentSessionCookie,
  createChooserToken,
  createDbStudentSession,
  hashStudentPassword,
  normalizeIndianPhone,
  parseCookieFromRequest,
  parseOtpChallengeCookie,
  revokeAllStudentSessionsInDb,
  validateStudentPasswordStrength,
  verifyChooserToken,
  verifyDbOtpChallenge,
} from "@/lib/student-auth";
import { enforceStudentDeviceAdmission } from "@/lib/student-device-guard";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      phone?: string;
      otp?: string;
      newPassword?: string;
      studentId?: string;
      sharedDevice?: boolean;
    } | null;

    const newPassword = body?.newPassword || "";
    const strength = validateStudentPasswordStrength(newPassword);
    if (!strength.ok) {
      return NextResponse.json({ success: false, error: strength.error }, { status: 400 });
    }

    const chooserRaw = parseCookieFromRequest(request, STUDENT_CHOOSER_COOKIE_NAME);
    const otpCookieRaw = parseCookieFromRequest(request, STUDENT_OTP_COOKIE_NAME);

    return await withRouteMutex(async () => {
      const db = await getDatabase();
      let cleanPhone = "";
      let verifiedTenantScope: string | undefined;
      let allowedProfiles: Array<{ studentId: string; tenantId: string }> | null = null;

      if (body?.studentId && chooserRaw) {
        const chooser = verifyChooserToken(chooserRaw);
        if (!chooser) {
          return NextResponse.json(
            { success: false, error: "Reset session expired. Request a new code." },
            { status: 401 }
          );
        }
        cleanPhone = normalizeIndianPhone(chooser.phone);
        allowedProfiles = chooser.profiles.map((p) => ({
          studentId: p.studentId,
          tenantId: p.tenantId,
        }));
      } else {
        cleanPhone = normalizeIndianPhone(body?.phone || "");
        const otp = (body?.otp || "").trim();
        if (cleanPhone.length !== 10 || !/^\d{6}$/.test(otp)) {
          return NextResponse.json(
            { success: false, error: "Valid 10-digit mobile number and 6-digit OTP are required." },
            { status: 400 }
          );
        }
        if (!otpCookieRaw) {
          return NextResponse.json(
            { success: false, error: "Reset code expired. Request a new code." },
            { status: 401 }
          );
        }
        const parsedCookie = parseOtpChallengeCookie(otpCookieRaw);
        if (!parsedCookie || parsedCookie.phone !== cleanPhone || !parsedCookie.challengeId) {
          return NextResponse.json(
            { success: false, error: "Reset code invalid or expired. Request a new code." },
            { status: 401 }
          );
        }

        const res = verifyDbOtpChallenge(db, {
          challengeId: parsedCookie.challengeId,
          phone: cleanPhone,
          code: otp,
        });
        if (!res.ok) {
          await saveDatabase(db);
          if (res.reason === "LOCKED") {
            const tenantForDesk =
              parsedCookie.tenantId ||
              db.students.find((s) => normalizeIndianPhone(s.phone) === cleanPhone)?.tenantId ||
              "tenant-apex";
            const settings = getStudentAppSettings(db, tenantForDesk);
            appendAuditLog(db, {
              tenantId: tenantForDesk,
              actorId: "student-auth",
              actorName: `****${cleanPhone.slice(-4)}`,
              actorRole: "FRONT_DESK_OPERATOR",
              action: "STUDENT_OTP_LOCKOUT",
              entityType: "TENANT",
              entityId: tenantForDesk,
              details: `Password reset OTP locked after 5 wrong tries for ****${cleanPhone.slice(-4)}`,
            });
            await saveDatabase(db);
            return NextResponse.json(
              {
                success: false,
                locked: true,
                deskPhone: settings.branding.deskPhone || undefined,
                error: "Too many wrong attempts. Request a new code or ask reception for a Setup Link.",
              },
              { status: 429 }
            );
          }
          if (res.reason === "USED" || res.reason === "EXPIRED" || res.reason === "NOT_FOUND") {
            return NextResponse.json(
              { success: false, error: "Code expired or already used. Request a new code." },
              { status: 401 }
            );
          }
          return NextResponse.json(
            {
              success: false,
              attemptsLeft: res.attemptsLeft,
              error: `Incorrect code. ${res.attemptsLeft ?? 0} ${res.attemptsLeft === 1 ? "try" : "tries"} left.`,
            },
            { status: 401 }
          );
        }
        verifiedTenantScope = res.challenge?.tenantId || parsedCookie.tenantId;
      }

      const matchingStudents = db.students.filter((s) => {
        if (allowedProfiles) {
          return allowedProfiles.some(
            (ap) => ap.studentId === s.id && (s.tenantId || "tenant-apex") === ap.tenantId
          );
        }
        if (verifiedTenantScope && (s.tenantId || "tenant-apex") !== verifiedTenantScope) return false;
        return normalizeIndianPhone(s.phone) === cleanPhone && s.status !== "BLOCKED" && !s.studentAppBlocked;
      });

      if (matchingStudents.length === 0) {
        await saveDatabase(db);
        return NextResponse.json(
          { success: false, error: "Student profile unavailable. Contact the library desk." },
          { status: 404 }
        );
      }

      let targetStudent = body?.studentId
        ? matchingStudents.find((s) => s.id === body.studentId)
        : undefined;

      if (!targetStudent && matchingStudents.length > 1) {
        const chooserToken = createChooserToken({
          phone: cleanPhone,
          challengeId: `reset-${Date.now()}`,
          profiles: matchingStudents.map((s) => ({
            studentId: s.id,
            tenantId: s.tenantId || "tenant-apex",
            role: "STUDENT" as const,
          })),
        });
        await saveDatabase(db);
        const res = NextResponse.json({
          success: true,
          requiresProfileChoice: true,
          profiles: matchingStudents.map((s) => {
            const tId = s.tenantId || "tenant-apex";
            const t = (db.tenants || []).find((ten) => ten.id === tId);
            return {
              studentId: s.id,
              tenantId: tId,
              firstName: s.fullName.trim().split(/\s+/)[0] || s.fullName,
              libraryName: t?.name || "StudySpace Library",
              libraryCode: t?.code || "",
              studentCode: s.studentCode,
              role: "STUDENT" as const,
            };
          }),
        });
        res.cookies.set(STUDENT_CHOOSER_COOKIE_NAME, chooserToken, {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: 600,
        });
        res.cookies.set(STUDENT_OTP_COOKIE_NAME, "", { httpOnly: true, path: "/", maxAge: 0 });
        return res;
      }

      targetStudent = targetStudent || matchingStudents[0];
      const targetTenantId = targetStudent.tenantId || "tenant-apex";
      const nowIso = new Date().toISOString();

      const deviceCheck = await enforceStudentDeviceAdmission({
        db,
        student: targetStudent,
        tenantId: targetTenantId,
        request,
        role: "STUDENT",
        flowLabel: "OTP password reset",
      });
      if (!deviceCheck.allowed) return deviceCheck.response;

      const sIdx = db.students.findIndex((s) => s.id === targetStudent!.id);
      if (sIdx !== -1) {
        db.students[sIdx] = {
          ...db.students[sIdx],
          passwordHash: hashStudentPassword(newPassword),
          passwordSetAt: nowIso,
          lastActivatedAt: db.students[sIdx].lastActivatedAt || nowIso,
          lastSignedInAt: nowIso,
        };
      }

      const revokedCount = revokeAllStudentSessionsInDb(db, targetStudent.id, {
        revokedBy: targetStudent.id,
        reason: "PASSWORD_RESET_OTP",
      });

      const { session, token, deviceId } = createDbStudentSession(db, {
        studentId: targetStudent.id,
        tenantId: targetTenantId,
        phone: cleanPhone,
        request,
        sharedDevice: Boolean(body?.sharedDevice),
        role: "STUDENT",
        existingDeviceId: deviceCheck.deviceId,
      });

      appendAuditLog(db, {
        tenantId: targetTenantId,
        actorId: targetStudent.id,
        actorName: targetStudent.fullName,
        actorRole: "FRONT_DESK_OPERATOR",
        action: "STUDENT_PASSWORD_SET",
        entityType: "STUDENT",
        entityId: targetStudent.id,
        details: `Student reset password via OTP (revoked ${revokedCount} prior session(s))`,
      });

      await saveDatabase(db);

      const maxAgeSeconds = Math.max(
        60,
        Math.round((Date.parse(session.expiresAt) - Date.now()) / 1000)
      );
      const res = NextResponse.json({
        success: true,
        message: "Password updated and signed in.",
      });
      res.cookies.set(STUDENT_OTP_COOKIE_NAME, "", { httpOnly: true, path: "/", maxAge: 0 });
      res.cookies.set(STUDENT_CHOOSER_COOKIE_NAME, "", { httpOnly: true, path: "/", maxAge: 0 });
      attachStudentSessionCookie(res, token, maxAgeSeconds);
      attachStudentDeviceCookie(res, deviceId);
      return res;
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Password reset failed." },
      { status: 500 }
    );
  }
}
