import { NextResponse } from "next/server";
import crypto from "crypto";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  createConsentRecord,
  CURRENT_PRIVACY_NOTICE_VERSION,
  validateMinorGuardianConsent,
} from "@/lib/domain/dpdp";
import { allocateStudentCodeInDb } from "@/lib/domain/receipt-sequence";
import { createActivationLinkInDb, normalizeIndianPhone } from "@/lib/student-auth";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
import { sortShiftsChronologically } from "@/lib/domain/shift-collision";
import { completeLeadConversion } from "@/lib/domain/student-leads";
import { paiseToRupees, rupeesToPaise } from "@/lib/money";
import type { ActiveMembership, Student } from "@/types";

export async function GET(
  _request: Request,
  context: { params: Promise<{ branchCode: string }> }
) {
  const { branchCode } = await context.params;
  const code = decodeURIComponent(branchCode).trim().toUpperCase();
  const db = await getDatabase();

  const branch =
    (db.branches || []).find(
      (b) => b.isActive !== false && (b.code.toUpperCase() === code || b.id.toUpperCase() === code)
    ) ||
    (db.branches || []).find((b) => b.isDefault && b.code.toUpperCase() === code);

  if (!branch) {
    return NextResponse.json(
      { success: false, error: "Study library branch not found." },
      { status: 404 }
    );
  }

  const tenant = (db.tenants || []).find((t) => t.id === branch.tenantId);
  const plans = (db.plans || []).filter(
    (p) =>
      p.isActive !== false &&
      (!p.tenantId || p.tenantId === branch.tenantId) &&
      (!p.branchId || p.branchId === branch.id)
  );
  const shifts = sortShiftsChronologically(
    (db.shifts || []).filter(
      (s) =>
        s.isActive !== false &&
        (!s.tenantId || s.tenantId === branch.tenantId) &&
        (!s.branchId || s.branchId === branch.id)
    )
  );
  const branchStudents = db.students.filter((s) => s.tenantId === branch.tenantId);
  const branchSeats = db.seats.filter(
    (s) => s.tenantId === branch.tenantId && (!s.branchId || s.branchId === branch.id)
  );
  const availableSeats = branchSeats.filter(
    (s) => deriveSeatStatusForShift(s, branchStudents, undefined, shifts).status === "AVAILABLE"
  ).length;

  return NextResponse.json({
    success: true,
    libraryName: tenant?.name || branch.name,
    branch: {
      id: branch.id,
      name: branch.name,
      code: branch.code,
      address: branch.address || "",
      openingHours: branch.openingHours || "",
      availableSeats,
      totalSeats: branchSeats.length,
    },
    plans,
    shifts,
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ branchCode: string }> }
) {
  const { branchCode } = await context.params;
  const code = decodeURIComponent(branchCode).trim().toUpperCase();

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      fullName?: string;
      phone?: string;
      email?: string;
      examTarget?: string;
      dateOfBirth?: string;
      guardianName?: string;
      guardianPhone?: string;
      guardianConsentGiven?: boolean;
      privacyAccepted?: boolean;
      planId?: string;
      shiftId?: string;
    } | null;

    if (!body?.fullName?.trim()) {
      return NextResponse.json({ success: false, error: "Full name is required." }, { status: 400 });
    }
    const phone = normalizeIndianPhone(body.phone || "");
    if (phone.length !== 10) {
      return NextResponse.json({ success: false, error: "Valid 10-digit phone is required." }, { status: 400 });
    }
    if (!body.privacyAccepted) {
      return NextResponse.json(
        { success: false, error: "DPDP privacy notice consent is required." },
        { status: 400 }
      );
    }

    const minorCheck = validateMinorGuardianConsent({
      dateOfBirth: body.dateOfBirth,
      guardianName: body.guardianName,
      guardianPhone: body.guardianPhone,
      guardianConsentGiven: body.guardianConsentGiven,
    });
    if (!minorCheck.valid) {
      return NextResponse.json({ success: false, error: minorCheck.error }, { status: 400 });
    }

    const db = await getDatabase();
    const branch = (db.branches || []).find(
      (b) => b.isActive !== false && (b.code.toUpperCase() === code || b.id.toUpperCase() === code)
    );
    if (!branch) {
      return NextResponse.json({ success: false, error: "Branch not found." }, { status: 404 });
    }

    const tenant = (db.tenants || []).find((t) => t.id === branch.tenantId);
    const plan =
      db.plans.find((p) => p.id === body.planId) ||
      db.plans.find((p) => !p.tenantId || p.tenantId === branch.tenantId);
    const shift =
      db.shifts.find((s) => s.id === body.shiftId) ||
      db.shifts.find((s) => !s.tenantId || s.tenantId === branch.tenantId);

    if (!plan || !shift) {
      return NextResponse.json(
        { success: false, error: "Selected plan or shift is unavailable." },
        { status: 400 }
      );
    }

    const prefix = branch.receiptPrefix || tenant?.receiptPrefix || branch.code;
    const studentCode = allocateStudentCodeInDb(db, prefix);
    const today = new Date().toISOString().slice(0, 10);
    const endDt = new Date(`${today}T00:00:00Z`);
    endDt.setUTCDate(endDt.getUTCDate() + plan.durationDays);
    const endDate = endDt.toISOString().slice(0, 10);
    const feePaise = plan.basePricePaise ?? rupeesToPaise(plan.basePrice);

    const studentId = `stu-self-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`;
    const pendingMem: ActiveMembership = {
      id: `mem-self-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
      planId: plan.id,
      planName: plan.name,
      shiftId: shift.id,
      shiftName: shift.name,
      seatId: "",
      seatCode: "TBD",
      startDate: today,
      endDate,
      fee: paiseToRupees(feePaise),
      feePaise,
      paidAmount: 0,
      paidAmountPaise: 0,
      balanceDue: paiseToRupees(feePaise),
      balanceDuePaise: feePaise,
      status: "PENDING",
    };

    const student: Student = {
      id: studentId,
      tenantId: branch.tenantId,
      branchId: branch.id,
      studentCode,
      fullName: body.fullName.trim(),
      phone,
      email: (body.email || "").trim(),
      status: "PENDING",
      joinDate: today,
      examTarget: body.examTarget?.trim() || undefined,
      dateOfBirth: body.dateOfBirth?.trim() || undefined,
      guardianName: body.guardianName?.trim() || undefined,
      guardianPhone: body.guardianPhone?.trim() || undefined,
      isMinor: minorCheck.isMinor,
      activeMembership: pendingMem,
      notes: `Self-registered via /join/${branch.code}`,
    };

    const consent = createConsentRecord({
      tenantId: branch.tenantId,
      studentId,
      purpose: "PRIVACY_NOTICE",
      noticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
      givenBy: minorCheck.isMinor && body.guardianName ? body.guardianName.trim() : student.fullName,
      isGuardian: minorCheck.isMinor,
      guardianPhone: body.guardianPhone?.trim() || undefined,
    });

    db.students = [student, ...db.students];
    db.memberships = [pendingMem, ...(db.memberships || [])];
    db.consentRecords = [consent, ...(db.consentRecords || [])];
    completeLeadConversion({
      db,
      tenantId: branch.tenantId,
      student,
      actorName: "Self-Registration (/join)",
    });
    const handoff = createActivationLinkInDb(db, {
      studentId,
      tenantId: branch.tenantId,
      createdBy: "join-handoff",
      kind: "JOIN_HANDOFF",
      ttlHours: 24,
    });
    await saveDatabase(db);

    return NextResponse.json(
      {
        success: true,
        studentCode,
        status: "PENDING",
        activationToken: handoff.rawToken,
        message: "Registration submitted! Visit the branch front desk to complete payment and seat selection.",
      },
      { status: 201 }
    );
  });
}
