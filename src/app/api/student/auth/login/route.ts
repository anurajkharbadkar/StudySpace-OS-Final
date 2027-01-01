import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import {
  STUDENT_CHOOSER_COOKIE_NAME,
  attachStudentDeviceCookie,
  attachStudentSessionCookie,
  createChooserToken,
  createDbStudentSession,
  extractClientIp,
  hashIpAddress,
  normalizeIndianPhone,
  verifyStudentPassword,
} from "@/lib/student-auth";
import { enforceStudentDeviceAdmission } from "@/lib/student-device-guard";
import { resolveBranchTenantIdsScope } from "@/lib/domain/tenant-identifiers";
import type { Student } from "@/types";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      identifier?: string;
      password?: string;
      branchCode?: string;
      tenantId?: string;
      sharedDevice?: boolean;
      studentId?: string;
    } | null;

    const rawIdentifier = (body?.identifier || "").trim();
    const password = body?.password || "";

    if (!rawIdentifier || !password) {
      return NextResponse.json(
        { success: false, error: "Enter your mobile number or student code and password." },
        { status: 400 }
      );
    }

    const cleanPhone = normalizeIndianPhone(rawIdentifier);
    const isPhoneQuery = /^\d{10}$/.test(cleanPhone);
    const codeQuery = rawIdentifier.toUpperCase();

    const ipHash = hashIpAddress(extractClientIp(request));
    const ipRate = await checkDistributedRateLimit(`student-pwd-ip:${ipHash}`, 20, 15 * 60_000);
    if (!ipRate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many sign-in attempts from this network. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const idRate = await checkDistributedRateLimit(
      `student-pwd-id:${isPhoneQuery ? cleanPhone : codeQuery}`,
      10,
      15 * 60_000
    );
    if (!idRate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many wrong password attempts. Use Forgot Password or wait 15 minutes." },
        { status: 429 }
      );
    }

    return await withRouteMutex(async () => {
      const db = await getDatabase();

      const explicitTenantId = body?.tenantId?.trim() || "";
      const scopedTenantIds = explicitTenantId
        ? new Set([explicitTenantId])
        : body?.branchCode?.trim()
          ? resolveBranchTenantIdsScope(db.branches || [], body.branchCode)
          : null;

      const candidates = db.students.filter((s) => {
        if (scopedTenantIds && !scopedTenantIds.has(s.tenantId || "tenant-apex")) {
          return false;
        }
        if (s.status === "BLOCKED" || s.status === "PENDING" || s.studentAppBlocked) return false;
        if (isPhoneQuery && normalizeIndianPhone(s.phone) === cleanPhone) return true;
        if (s.studentCode.toUpperCase() === codeQuery) return true;
        return false;
      });

      const verifiedMatches: Student[] = [];
      for (const candidate of candidates) {
        if (verifyStudentPassword(password, candidate.passwordHash)) {
          verifiedMatches.push(candidate);
        }
      }

      if (verifiedMatches.length === 0) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Invalid mobile number / student code or password. First time? Use your 24h Invite Link or Forgot Password.",
          },
          { status: 401 }
        );
      }

      const chosenStudent =
        (body?.studentId ? verifiedMatches.find((s) => s.id === body.studentId) : undefined) ||
        (verifiedMatches.length === 1 ? verifiedMatches[0] : undefined);

      if (!chosenStudent && verifiedMatches.length > 1) {
        const chooserToken = createChooserToken({
          phone: normalizeIndianPhone(verifiedMatches[0].phone),
          challengeId: `pwd-${Date.now()}`,
          profiles: verifiedMatches.map((s) => ({
            studentId: s.id,
            tenantId: s.tenantId || "tenant-apex",
            role: "STUDENT" as const,
          })),
        });

        const res = NextResponse.json({
          success: true,
          requiresProfileChoice: true,
          profiles: verifiedMatches.map((s) => {
            const tId = s.tenantId || "tenant-apex";
            const t = (db.tenants || []).find((ten) => ten.id === tId);
            const firstName = s.fullName.trim().split(/\s+/)[0] || s.fullName;
            return {
              studentId: s.id,
              tenantId: tId,
              firstName,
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
        return res;
      }

      const activeStudent = chosenStudent!;
      const activeTenantId = activeStudent.tenantId || "tenant-apex";
      const nowIso = new Date().toISOString();

      const deviceCheck = await enforceStudentDeviceAdmission({
        db,
        student: activeStudent,
        tenantId: activeTenantId,
        request,
        role: "STUDENT",
        flowLabel: "password login",
      });
      if (!deviceCheck.allowed) return deviceCheck.response;

      const stuIdx = db.students.findIndex((s) => s.id === activeStudent.id);
      if (stuIdx !== -1) {
        db.students[stuIdx] = {
          ...db.students[stuIdx],
          lastSignedInAt: nowIso,
        };
      }

      const { session, token, deviceId } = createDbStudentSession(db, {
        studentId: activeStudent.id,
        tenantId: activeTenantId,
        phone: normalizeIndianPhone(activeStudent.phone),
        request,
        sharedDevice: Boolean(body?.sharedDevice),
        role: "STUDENT",
        existingDeviceId: deviceCheck.deviceId,
      });

      appendAuditLog(db, {
        tenantId: activeTenantId,
        actorId: activeStudent.id,
        actorName: activeStudent.fullName,
        actorRole: "FRONT_DESK_OPERATOR",
        action: "STUDENT_PASSWORD_LOGIN",
        entityType: "STUDENT",
        entityId: activeStudent.id,
        details: `Student signed in via password (session ${session.id})`,
      });

      await saveDatabase(db);

      const maxAgeSeconds = Math.max(
        60,
        Math.round((Date.parse(session.expiresAt) - Date.now()) / 1000)
      );
      const res = NextResponse.json({
        success: true,
        student: {
          id: activeStudent.id,
          firstName: activeStudent.fullName.trim().split(/\s+/)[0] || activeStudent.fullName,
          studentCode: activeStudent.studentCode,
        },
      });
      attachStudentSessionCookie(res, token, maxAgeSeconds);
      attachStudentDeviceCookie(res, deviceId);
      return res;
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Sign-in failed." },
      { status: 500 }
    );
  }
}
