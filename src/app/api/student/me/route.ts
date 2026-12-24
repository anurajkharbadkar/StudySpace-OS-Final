import { NextResponse } from "next/server";
import { getTenantDatabase, saveDatabase } from "@/lib/db";
import { authenticateStudentRequest } from "@/lib/student-auth";
import { generateQrToken } from "@/lib/domain/qr-token";
import { renderQrSvg } from "@/lib/domain/qr-svg";
import {
  getStudentAppSettings,
  getTenantExtensionMeta,
  getTenantModules,
} from "@/lib/domain/tenant-meta";
import { getIstTodayDateString } from "@/lib/domain/student-checkin";
import { resolveStudentDigitalIdCard } from "@/lib/domain/digital-id-card";

function maskPhone(phone: string): string {
  const d = phone.replace(/\D/g, "");
  if (d.length < 4) return "****";
  return `******${d.slice(-4)}`;
}

export async function GET(request: Request) {
  const sessionCheck = await authenticateStudentRequest(request, {
    allowWhenAppDisabled: true,
    includeReason: true,
  });
  if (!sessionCheck.authorized) return sessionCheck.response;
  const { db: fullDb, auth } = sessionCheck;

  if (auth.shouldPersistTouch) {
    await saveDatabase(fullDb);
  }

  const tenantId = auth.cookiePayload.tenantId;
  const db = await getTenantDatabase(tenantId);
  const modules = getTenantModules(db, tenantId);
  const shiftsEnabled = modules.shifts;
  const student = db.students.find((s) => s.id === auth.student!.id);
  if (!student) {
    return NextResponse.json({ success: false, error: "Student not found" }, { status: 404 });
  }

  const settings = getStudentAppSettings(db, tenantId);
  const tenant = (db.tenants || []).find((t) => t.id === tenantId);
  const branch =
    (db.branches || []).find((b) => b.id === student.branchId) ||
    (db.branches || []).find((b) => b.isDefault) ||
    db.branches?.[0];

  if (!settings.enabled) {
    return NextResponse.json({
      success: true,
      appDisabled: true,
      disabledMessage:
        settings.disabledMessage || "Student App is temporarily disabled by your library.",
      library: {
        name: settings.branding.displayName || tenant?.name || "StudySpace Library",
        branchName: branch?.name || "Main Branch",
        deskPhone: settings.branding.deskPhone || branch?.phone || tenant?.phone || "",
      },
    });
  }

  const effectiveFeatures = {
    ...settings.features,
    ...(student.studentAppFeaturesOverride || {}),
    ...(modules.attendance ? {} : { streaks: false }),
    ...(modules.lockers ? {} : { lockerRequests: false }),
    ...(modules.notices ? {} : { notices: false }),
  };

  const qrPayload = generateQrToken(tenantId);
  const dailyQrToken = `${qrPayload.token}:${student.studentCode}`;
  const dailyQrSvg = await renderQrSvg(dailyQrToken, { width: 132 });

  const activeSession = modules.attendance
    ? (db.activeSessions || []).find((a) => a.studentId === student.id) || null
    : null;
  const locker = modules.lockers
    ? (db.lockers || []).find((l) => l.assignedStudentId === student.id) || null
    : null;
  const activeMembership = student.activeMembership || null;
  const matchedShift =
    shiftsEnabled && activeMembership?.shiftId
      ? (db.shifts || []).find((sh) => sh.id === activeMembership.shiftId)
      : undefined;
  const shiftWindow =
    shiftsEnabled && matchedShift
      ? `${matchedShift.startTime} - ${matchedShift.endTime}`
      : undefined;
  const libraryName = settings.branding.displayName || tenant?.name || "StudySpace Library";
  const resolvedIdCard = resolveStudentDigitalIdCard({
    student,
    libraryName,
    branchName: branch?.name || "Main Branch",
    libraryLogoUrl: tenant?.logoUrl,
    deskPhone: settings.branding.deskPhone || branch?.phone || tenant?.phone || "",
    lockerCode: locker?.lockerCode,
  });
  const digitalIdQrSvg = await renderQrSvg(resolvedIdCard.qrPayload, {
    width: 132,
    margin: 1,
  });

  // Days left calculation using IST today
  const istToday = getIstTodayDateString();
  const daysLeft = activeMembership?.endDate
    ? Math.ceil(
        (Date.parse(`${activeMembership.endDate}T00:00:00Z`) -
          Date.parse(`${istToday}T00:00:00Z`)) /
          86_400_000
      )
    : null;

  // Top 2 active notices matching branch/shift
  const nowIso = new Date().toISOString();
  const activeNotices = (db.notices || [])
    .filter((n) => {
      if (n.expiresAt && n.expiresAt < istToday) return false;
      if (n.publishAt && n.publishAt > nowIso) return false;
      if (n.audienceBranchId && student.branchId && n.audienceBranchId !== student.branchId) {
        return false;
      }
      if (
        n.audienceShiftId &&
        activeMembership?.shiftId &&
        n.audienceShiftId !== activeMembership.shiftId
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const unreadNoticeCount = activeNotices.filter(
    (n) => !(n.readByStudentIds || []).includes(student.id)
  ).length;

  const unreadNotificationCount = (db.notificationLogs || []).filter(
    (nl) => nl.studentId === student.id && nl.channel === "IN_APP" && !nl.readAt
  ).length;

  // Most recent attendance row today for 2-minute Undo affordance
  const lastAttendanceRecord =
    (db.attendance || [])
      .filter((a) => a.studentId === student.id)
      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0] || null;

  // Next due summary (never sends full payment list on Home per G8)
  const balanceDuePaise = activeMembership?.balanceDuePaise ?? 0;
  const nextDue =
    balanceDuePaise > 0
      ? {
          amountPaise: balanceDuePaise,
          dueDate: activeMembership?.endDate || istToday,
          planName: activeMembership?.planName || "Membership Dues",
        }
      : daysLeft !== null && daysLeft <= 7
      ? {
          amountPaise: 0,
          dueDate: activeMembership?.endDate || istToday,
          planName: activeMembership?.planName || "Pass Renewal",
          renewalSoon: true,
        }
      : null;

  // Latest requests count + pending status on Home
  const openRequestsCount = (db.studentRequests || []).filter(
    (r) => r.studentId === student.id && (r.status === "SENT" || r.status === "SEEN")
  ).length;

  const consentHas = (purpose: string) =>
    (db.consentRecords || []).some(
      (c) => c.studentId === student.id && c.purpose === purpose && !c.withdrawnAt
    );

  const extMeta = getTenantExtensionMeta(db, tenantId);
  const studentReferrals = (extMeta.referrals || []).filter(
    (ref) => ref.referrerStudentId === student.id
  );

  // Recent 5 attendance + recent 5 payments included only as tiny summary fallback if legacy caller inspects arrays
  const recentAttendance = (db.attendance || [])
    .filter((a) => a.studentId === student.id)
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    .slice(0, 5);
  const recentPayments = (db.payments || [])
    .filter((p) => p.studentId === student.id)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, 5);

  return NextResponse.json({
    success: true,
    role: auth.isGuardian ? "GUARDIAN" : "STUDENT",
    guardianCanPay: auth.isGuardian ? Boolean(auth.guardianLink?.canPay) : true,
    library: {
      tenantId,
      name: settings.branding.displayName || tenant?.name || "StudySpace Library",
      branchId: branch?.id || "",
      branchCode: branch?.code || "",
      branchName: branch?.name || "Main Branch",
      logoUrl: tenant?.logoUrl || "",
      address: branch?.address || tenant?.address || "",
      openingHours: branch?.openingHours || "",
      deskPhone: settings.branding.deskPhone || branch?.phone || tenant?.phone || "",
      whatsappNumber: settings.branding.whatsappNumber || branch?.phone || "",
      welcomeText: settings.branding.welcomeText || "",
      gstin: branch?.gstin || "",
    },
    appConfig: {
      enabled: modules.studentApp && settings.enabled,
      modules,
      qrCheckInMode: settings.qrCheckInMode,
      secondCheckMode: settings.secondCheckMode,
      features: effectiveFeatures,
      languages: settings.languages,
      paymentGateway: {
        enabled: settings.paymentGateway.enabled,
        provider: settings.paymentGateway.provider,
        upiQrDirectEnabled: settings.paymentGateway.upiQrDirectEnabled,
        upiId: settings.paymentGateway.upiId || "",
        allowPartPayment: settings.paymentGateway.allowPartPayment,
      },
      retention: settings.retention,
      requirePinOrPasskey: settings.requirePinOrPasskey,
      hasAppPin: Boolean(student.appPinHash),
      hasPassword: Boolean(student.passwordHash),
    },
    student: {
      id: student.id,
      studentCode: student.studentCode,
      digitalIdCard: {
        cardNumber: resolvedIdCard.cardNumber,
        issuedAt: resolvedIdCard.issuedAt,
        verificationCode: resolvedIdCard.verificationCode,
        qrPayload: resolvedIdCard.qrPayload,
        qrSvg: digitalIdQrSvg,
        shiftWindow,
      },
      shiftsEnabled,
      fullName: student.fullName,
      firstName: student.fullName.trim().split(/\s+/)[0] || student.fullName,
      maskedPhone: maskPhone(student.phone),
      email: student.email,
      status: student.status,
      joinDate: student.joinDate,
      dateOfBirth: student.dateOfBirth || null,
      isMinor: Boolean(student.isMinor),
      depositPaise: student.depositPaise ?? 0,
      kycDocType: student.kycDocType || null,
      examTarget: student.examTarget || null,
      avatarUrl: student.avatarUrl || null,
      preferredLocale: student.preferredLocale || settings.languages.defaultLocale,
      guardianName: student.guardianName || null,
      guardianPhone: student.guardianPhone ? maskPhone(student.guardianPhone) : null,
      documentsCount: (student.documents || []).length,
      documents: (student.documents || []).map((d) => ({
        id: d.id,
        kind: d.kind,
        fileName: d.fileName,
        dataUrl: d.dataUrl,
        uploadedAt: d.uploadedAt,
        verified: Boolean(d.verified),
      })),
      activeMembership:
        activeMembership && !shiftsEnabled
          ? { ...activeMembership, shiftName: "" }
          : activeMembership,
      daysLeft,
    },
    dailyQrToken,
    dailyQrSvg,
    activeSession,
    locker,
    nextDue,
    openRequestsCount,
    notices: modules.notices ? activeNotices.slice(0, 2) : [],
    unreadNoticeCount: modules.notices ? unreadNoticeCount : 0,
    unreadNotificationCount,
    lastAttendanceRecord: modules.attendance ? lastAttendanceRecord : null,
    referralsCount: studentReferrals.length,
    payments: recentPayments,
    attendance: modules.attendance ? recentAttendance : [],
    preferences: {
      whatsappServiceOptOut: (db.consentRecords || []).some(
        (c) => c.studentId === student.id && c.purpose === "WHATSAPP_SERVICE" && Boolean(c.withdrawnAt)
      ),
      whatsappMarketingOptOut:
        student.isMinor ||
        !(db.consentRecords || []).some(
          (c) => c.studentId === student.id && c.purpose === "WHATSAPP_MARKETING" && !c.withdrawnAt
        ),
      privacyNoticeAccepted: consentHas("PRIVACY_NOTICE") || consentHas("ADMISSION_RULES"),
      attendanceLocationConsent: consentHas("ATTENDANCE_LOCATION"),
      photoDocumentsConsent: consentHas("PHOTO_DOCUMENTS"),
    },
  });
}
