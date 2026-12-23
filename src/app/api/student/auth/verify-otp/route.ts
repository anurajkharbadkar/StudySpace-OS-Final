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
  createStudentSessionToken,
  normalizeIndianPhone,
  parseCookieFromRequest,
  parseOtpChallengeCookie,
  verifyDbOtpChallenge,
  verifyOtpChallengeToken,
} from "@/lib/student-auth";
import { enforceStudentDeviceAdmission } from "@/lib/student-device-guard";
import type { GuardianLink, Student } from "@/types";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      phone?: string;
      otp?: string;
      studentId?: string;
      studentCodeChallenge?: string;
      sharedDevice?: boolean;
      tenantId?: string;
    } | null;

    const phone = normalizeIndianPhone(body?.phone || "");
    const otp = (body?.otp || "").trim();

    if (phone.length !== 10 || !/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        { success: false, error: "Valid 10-digit phone and 6-digit OTP are required." },
        { status: 400 }
      );
    }

    const challengeCookieRaw = parseCookieFromRequest(request, STUDENT_OTP_COOKIE_NAME);
    if (!challengeCookieRaw) {
      return NextResponse.json(
        { success: false, error: "Code expired. Request a new code." },
        { status: 401 }
      );
    }

    const parsedCookie = parseOtpChallengeCookie(challengeCookieRaw);
    if (!parsedCookie || parsedCookie.phone !== phone) {
      return NextResponse.json(
        { success: false, error: "Code session invalid or expired. Request a new code." },
        { status: 401 }
      );
    }

    return await withRouteMutex(async () => {
      const db = await getDatabase();
      let verifiedTenantScope = parsedCookie.tenantId || body?.tenantId;

      if (parsedCookie.challengeId) {
        const res = verifyDbOtpChallenge(db, {
          challengeId: parsedCookie.challengeId,
          phone,
          code: otp,
        });

        if (!res.ok) {
          await saveDatabase(db);
          if (res.reason === "LOCKED") {
            const tenantForDesk =
              verifiedTenantScope ||
              db.students.find((s) => normalizeIndianPhone(s.phone) === phone)?.tenantId ||
              "tenant-apex";
            const settings = getStudentAppSettings(db, tenantForDesk);
            appendAuditLog(db, {
              tenantId: tenantForDesk,
              actorId: "student-auth",
              actorName: `****${phone.slice(-4)}`,
              actorRole: "FRONT_DESK_OPERATOR",
              action: "STUDENT_OTP_LOCKOUT",
              entityType: "TENANT",
              entityId: tenantForDesk,
              details: `OTP challenge locked after 5 wrong tries for ****${phone.slice(-4)}`,
            });
            await saveDatabase(db);
            return NextResponse.json(
              {
                success: false,
                locked: true,
                deskPhone: settings.branding.deskPhone || undefined,
                error: "Too many tries. Request a new code in 10 minutes.",
              },
              { status: 429 }
            );
          }

          if (res.reason === "USED" || res.reason === "EXPIRED" || res.reason === "NOT_FOUND") {
            return NextResponse.json(
              { success: false, error: "This code has expired or was already used. Request a new code." },
              { status: 401 }
            );
          }

          return NextResponse.json(
            {
              success: false,
              attemptsLeft: res.attemptsLeft,
              error: `Code did not match. ${res.attemptsLeft ?? 0} ${res.attemptsLeft === 1 ? "try" : "tries"} left.`,
            },
            { status: 401 }
          );
        }

        if (res.challenge?.tenantId) {
          verifiedTenantScope = res.challenge.tenantId;
        }
      } else {
        // Fallback for direct cookie-only unit test tokens
        const legacyVerified = verifyOtpChallengeToken(challengeCookieRaw, phone, otp);
        if (!legacyVerified.valid) {
          return NextResponse.json(
            { success: false, error: "Code did not match or expired." },
            { status: 401 }
          );
        }
        verifiedTenantScope = legacyVerified.tenantId;
      }

      // Collect eligible student profiles & verified guardian profiles for this phone
      const eligibleStudents = db.students.filter((s) => {
        if (verifiedTenantScope && (s.tenantId || "tenant-apex") !== verifiedTenantScope) return false;
        return (
          normalizeIndianPhone(s.phone) === phone &&
          s.status !== "BLOCKED" &&
          s.status !== "PENDING" &&
          !s.studentAppBlocked
        );
      });

      const guardianProfiles: Array<{ link: GuardianLink; student: Student }> = [];
      for (const link of db.guardianLinks || []) {
        if (verifiedTenantScope && link.tenantId !== verifiedTenantScope) continue;
        if (normalizeIndianPhone(link.phone) !== phone || !link.canView) continue;
        const minor = db.students.find((s) => s.id === link.studentId && (s.tenantId || "tenant-apex") === link.tenantId);
        if (minor && minor.status !== "BLOCKED" && minor.status !== "PENDING" && !minor.studentAppBlocked) {
          guardianProfiles.push({ link, student: minor });
        }
      }

      const combinedProfiles = [
        ...eligibleStudents.map((s) => ({
          student: s,
          tenantId: s.tenantId || "tenant-apex",
          role: "STUDENT" as const,
          guardianLinkId: undefined as string | undefined,
        })),
        ...guardianProfiles.map(({ link, student }) => ({
          student,
          tenantId: student.tenantId || link.tenantId,
          role: "GUARDIAN" as const,
          guardianLinkId: link.id,
        })),
      ];

      if (combinedProfiles.length === 0) {
        await saveDatabase(db);
        return NextResponse.json(
          { success: false, error: "Student profile unavailable. Contact the library desk." },
          { status: 403 }
        );
      }

      // If multiple profiles share this phone and caller hasn't explicitly chosen one, require Chooser (ST-A10 / G7)
      let chosenEntry = body?.studentId
        ? combinedProfiles.find((p) => p.student.id === body.studentId)
        : undefined;

      if (!chosenEntry && combinedProfiles.length > 1) {
        const chooserToken = createChooserToken({
          phone,
          challengeId: parsedCookie.challengeId || `legacy-${Date.now()}`,
          profiles: combinedProfiles.map((p) => ({
            studentId: p.student.id,
            tenantId: p.tenantId,
            role: p.role,
            ...(p.guardianLinkId ? { guardianLinkId: p.guardianLinkId } : {}),
          })),
        });

        await saveDatabase(db);
        const res = NextResponse.json({
          success: true,
          requiresProfileChoice: true,
          profiles: combinedProfiles.map((p) => {
            const t = (db.tenants || []).find((ten) => ten.id === p.tenantId);
            const firstName = p.student.fullName.trim().split(/\s+/)[0] || p.student.fullName;
            return {
              studentId: p.student.id,
              tenantId: p.tenantId,
              firstName,
              libraryName: t?.name || "StudySpace Library",
              libraryCode: t?.code || "",
              studentCode: p.student.studentCode,
              role: p.role,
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

      chosenEntry = chosenEntry || combinedProfiles[0];
      const chosenStudent = chosenEntry.student;
      const chosenTenantId = chosenEntry.tenantId;

      // Dormant (>90 days since last sign-in) second-factor mitigation for telecom SIM recycling (Section 4.4)
      const idleDays = chosenStudent.lastSignedInAt
        ? Math.floor((Date.now() - Date.parse(chosenStudent.lastSignedInAt)) / 86_400_000)
        : 0;
      if (idleDays > 90 && !body?.studentCodeChallenge) {
        const settings = getStudentAppSettings(db, chosenTenantId);
        if (settings.retention) {
          // Return challenge asking for studentCode while keeping chooser token active
          const chooserToken = createChooserToken({
            phone,
            challengeId: parsedCookie.challengeId || `idle-${Date.now()}`,
            profiles: [
              {
                studentId: chosenStudent.id,
                tenantId: chosenTenantId,
                role: chosenEntry.role,
                ...(chosenEntry.guardianLinkId ? { guardianLinkId: chosenEntry.guardianLinkId } : {}),
              },
            ],
          });
          await saveDatabase(db);
          const res = NextResponse.json({
            success: true,
            requiresStudentCode: true,
            message: "Confirm your student code because this account has been idle over 90 days.",
          });
          res.cookies.set(STUDENT_CHOOSER_COOKIE_NAME, chooserToken, {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            path: "/",
            maxAge: 600,
          });
          return res;
        }
      }
      if (
        idleDays > 90 &&
        body?.studentCodeChallenge &&
        body.studentCodeChallenge.trim().toUpperCase() !== chosenStudent.studentCode.toUpperCase()
      ) {
        return NextResponse.json(
          { success: false, error: "Student code did not match. Ask the library desk." },
          { status: 401 }
        );
      }

      const deviceCheck = await enforceStudentDeviceAdmission({
        db,
        student: chosenStudent,
        tenantId: chosenTenantId,
        request,
        role: chosenEntry.role,
        flowLabel: "OTP sign-in",
      });
      if (!deviceCheck.allowed) return deviceCheck.response;

      const { session, token, deviceId } = createDbStudentSession(db, {
        studentId: chosenStudent.id,
        tenantId: chosenTenantId,
        phone,
        request,
        sharedDevice: Boolean(body?.sharedDevice),
        role: chosenEntry.role,
        guardianLinkId: chosenEntry.guardianLinkId,
        existingDeviceId: deviceCheck.deviceId,
      });

      const stuIdx = db.students.findIndex((s) => s.id === chosenStudent.id);
      if (stuIdx !== -1) {
        const nowIso = new Date().toISOString();
        db.students[stuIdx] = {
          ...db.students[stuIdx],
          lastSignedInAt: nowIso,
          lastActivatedAt: db.students[stuIdx].lastActivatedAt || nowIso,
        };
      }

      appendAuditLog(db, {
        tenantId: chosenTenantId,
        actorId: chosenStudent.id,
        actorName: chosenStudent.fullName,
        actorRole: "FRONT_DESK_OPERATOR",
        action: "STUDENT_OTP_VERIFY",
        entityType: "STUDENT",
        entityId: chosenStudent.id,
        details: `Student signed in via OTP on ${session.deviceLabel} (${chosenEntry.role})`,
      });

      await saveDatabase(db);

      const finalToken =
        token ||
        createStudentSessionToken({
          sessionId: session.id,
          studentId: chosenStudent.id,
          tenantId: chosenTenantId,
          phone,
        });

      const res = NextResponse.json({
        success: true,
        student: {
          id: chosenStudent.id,
          fullName: chosenStudent.fullName,
          studentCode: chosenStudent.studentCode,
          status: chosenStudent.status,
          role: chosenEntry.role,
        },
      });
      attachStudentSessionCookie(
        res,
        finalToken,
        body?.sharedDevice ? 60 * 60 * 12 : undefined
      );
      attachStudentDeviceCookie(res, deviceId);
      res.cookies.set(STUDENT_OTP_COOKIE_NAME, "", { httpOnly: true, path: "/", maxAge: 0 });
      res.cookies.set(STUDENT_CHOOSER_COOKIE_NAME, "", { httpOnly: true, path: "/", maxAge: 0 });
      return res;
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed to verify OTP." },
      { status: 500 }
    );
  }
}
