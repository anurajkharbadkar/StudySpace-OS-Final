import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import { validateAttendanceCheckIn } from "@/lib/domain/attendance-validation";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    tenantId?: string;
    studentCode?: string;
    studentId?: string;
  } | null;

  if (!body?.studentCode && !body?.studentId) {
    return NextResponse.json(
      { granted: false, reason: "studentCode or studentId required" },
      { status: 400 }
    );
  }

  const db = await getDatabase();
  const student = db.students.find((s) => {
    if (body.tenantId && (s.tenantId || "tenant-apex") !== body.tenantId) return false;
    return (
      (body.studentId && s.id === body.studentId) ||
      (body.studentCode && s.studentCode.toUpperCase() === body.studentCode.trim().toUpperCase())
    );
  });

  if (!student) {
    return NextResponse.json({ granted: false, reason: "Member not found" }, { status: 404 });
  }

  const today = new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
  const gate = validateAttendanceCheckIn({
    student,
    checkInDate: today,
    branches: db.branches,
    shifts: db.shifts,
    seats: db.seats,
  });

  return NextResponse.json({
    granted: gate.allowed,
    reason: gate.error || gate.warningMessage || "Access granted",
    studentName: student.fullName,
    seatCode: student.activeMembership?.seatCode || null,
  });
}
