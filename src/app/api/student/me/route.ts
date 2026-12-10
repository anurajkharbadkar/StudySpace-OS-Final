import { NextResponse } from "next/server";
import { getTenantDatabase } from "@/lib/db";
import { getStudentSession } from "@/lib/student-auth";
import { generateQrToken } from "@/lib/domain/qr-token";
import { renderQrSvg } from "@/lib/domain/qr-svg";

function maskPhone(phone: string): string {
  const d = phone.replace(/\D/g, "");
  if (d.length < 4) return "****";
  return `******${d.slice(-4)}`;
}

export async function GET(request: Request) {
  const session = getStudentSession(request);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const db = await getTenantDatabase(session.tenantId);
  const student = db.students.find((s) => s.id === session.studentId);
  if (!student) {
    return NextResponse.json({ success: false, error: "Student not found" }, { status: 404 });
  }

  const tenant = (db.tenants || []).find((t) => t.id === session.tenantId);
  const branch =
    (db.branches || []).find((b) => b.id === student.branchId) ||
    (db.branches || []).find((b) => b.isDefault) ||
    db.branches?.[0];

  const qrPayload = generateQrToken(session.tenantId);
  const dailyQrToken = `${qrPayload.token}:${student.studentCode}`;
  const dailyQrSvg = await renderQrSvg(dailyQrToken, { width: 140 });

  const payments = db.payments
    .filter((p) => p.studentId === student.id)
    .slice(0, 30);

  const attendance = (db.attendance || [])
    .filter((a) => a.studentId === student.id)
    .slice(0, 30);

  const activeSession = (db.activeSessions || []).find(
    (a) => a.studentId === student.id
  ) || null;

  const locker = (db.lockers || []).find(
    (l) => l.assignedStudentId === student.id
  ) || null;

  const whatsappServiceOptOut = (db.consentRecords || []).some(
    (c) =>
      c.studentId === student.id &&
      c.purpose === "WHATSAPP_SERVICE" &&
      Boolean(c.withdrawnAt)
  );
  const whatsappMarketingOptOut = (db.consentRecords || []).some(
    (c) =>
      c.studentId === student.id &&
      c.purpose === "WHATSAPP_MARKETING" &&
      Boolean(c.withdrawnAt)
  );

  return NextResponse.json({
    success: true,
    library: {
      name: tenant?.name || "StudySpace Library",
      branchName: branch?.name || "Main Branch",
      address: branch?.address || tenant?.address || "",
      openingHours: branch?.openingHours || "",
    },
    student: {
      id: student.id,
      studentCode: student.studentCode,
      fullName: student.fullName,
      maskedPhone: maskPhone(student.phone),
      email: student.email,
      status: student.status,
      joinDate: student.joinDate,
      depositPaise: student.depositPaise ?? 0,
      kycDocType: student.kycDocType || null,
      examTarget: student.examTarget || null,
      avatarUrl: student.avatarUrl || null,
      activeMembership: student.activeMembership || null,
      pastMemberships: student.pastMemberships || [],
    },
    dailyQrToken,
    dailyQrSvg,
    activeSession,
    locker,
    payments,
    attendance,
    preferences: {
      whatsappServiceOptOut,
      whatsappMarketingOptOut,
    },
  });
}
