import { NextResponse } from "next/server";
import { getDatabase, getTenantDatabase } from "@/lib/db";
import { validateStudentSessionInDb } from "@/lib/student-auth";
import { validateSeatShiftAvailability } from "@/lib/domain/shift-collision";

export async function GET(request: Request) {
  const fullDb = await getDatabase();
  const auth = validateStudentSessionInDb(request, fullDb);
  if (!auth.valid || !auth.cookiePayload || !auth.student) {
    return NextResponse.json(
      { success: false, error: auth.error || "Unauthorized" },
      { status: auth.statusCode }
    );
  }

  const tenantId = auth.cookiePayload.tenantId;
  const db = await getTenantDatabase(tenantId);
  const student = db.students.find((s) => s.id === auth.student!.id);
  if (!student) {
    return NextResponse.json({ success: false, error: "Student not found" }, { status: 404 });
  }

  const m = student.activeMembership || null;
  const currentPlan = m ? db.plans.find((p) => p.id === m.planId) : undefined;
  const maxPauseDays = currentPlan?.maxPauseDays ?? 30;
  const usedPauseDays = m
    ? (db.pauseRecords || [])
        .filter((pr) => pr.studentId === student.id && pr.membershipId === m.id)
        .reduce((sum, pr) => {
          const s = Date.parse(`${pr.pauseStartDate}T00:00:00Z`);
          const e = Date.parse(`${(pr.actualResumeDate || pr.expectedResumeDate) || pr.pauseStartDate}T00:00:00Z`);
          return sum + (Number.isFinite(s) && Number.isFinite(e) ? Math.max(1, Math.round((e - s) / 86_400_000) + 1) : 1);
        }, 0)
    : 0;

  const locker = (db.lockers || []).find((l) => l.assignedStudentId === student.id) || null;

  // Free seats matching the student's current shift & seatType for Seat Change picker (J7)
  const activeMemberships = db.students
    .filter((s) => s.id !== student.id && s.activeMembership)
    .map((s) => s.activeMembership!);
  const freeSeats = m
    ? db.seats
        .filter((seat) => {
          if (seat.isActive === false || seat.id === m.seatId) return false;
          if (student.branchId && seat.branchId && seat.branchId !== student.branchId) return false;
          if (currentPlan?.seatType && seat.type !== currentPlan.seatType) return false;
          return validateSeatShiftAvailability(seat.id, m.shiftId, m.startDate, m.endDate, activeMemberships, {
            seats: db.seats,
            shifts: db.shifts,
            excludeStudentId: student.id,
            excludeMembershipId: m.id,
          }).available;
        })
        .map((s) => ({ id: s.id, seatCode: s.seatCode, floor: s.floor, zone: s.zone, type: s.type }))
    : [];

  const availablePlans = db.plans
    .filter((p) => p.isActive !== false && (!p.branchId || !student.branchId || p.branchId === student.branchId))
    .map((p) => ({
      id: p.id,
      name: p.name,
      durationDays: p.durationDays,
      basePricePaise: p.basePricePaise ?? 0,
      seatType: p.seatType || "DEDICATED",
      shiftId: p.shiftId || null,
      shiftName: p.shiftName || null,
    }));

  const availableShifts = db.shifts
    .filter((sh) => sh.isActive !== false && (!sh.branchId || !student.branchId || sh.branchId === student.branchId))
    .map((sh) => ({
      id: sh.id,
      code: sh.code,
      name: sh.name,
      startTime: sh.startTime,
      endTime: sh.endTime,
    }));

  return NextResponse.json({
    success: true,
    activeMembership: m,
    pastMemberships: student.pastMemberships || [],
    depositPaise: student.depositPaise ?? 0,
    locker,
    pauseSummary: {
      maxPauseDays,
      usedPauseDays,
      remainingPauseDays: Math.max(0, maxPauseDays - usedPauseDays),
      activePause:
        (db.pauseRecords || []).find(
          (pr) => pr.studentId === student.id && pr.status === "ACTIVE"
        ) || null,
    },
    freeSeats,
    availablePlans,
    availableShifts,
  });
}
