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
import {
  createActivationLinkInDb,
  hashStudentPassword,
  normalizeIndianPhone,
  validateStudentPasswordStrength,
  verifyJoinVerifiedToken,
} from "@/lib/student-auth";
import { computePlanAdmissionCharge } from "@/lib/domain/billing-rules";
import { getTodayIstDateString } from "@/lib/domain/formatters";
import {
  findBranchAndRedirectBySlugOrCode,
  resolvePublicBranchShowcase,
  UNAVAILABLE_PUBLIC_PAGE_MESSAGE,
} from "@/lib/domain/public-branch";
import { isSeatHeldForShift, pruneExpiredHolds } from "@/lib/domain/seat-holds";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
import { sortShiftsChronologically } from "@/lib/domain/shift-collision";
import { settlePaymentOrderInDb } from "@/lib/domain/student-payments";
import { completeLeadConversion } from "@/lib/domain/student-leads";
import { issueDigitalIdCard } from "@/lib/domain/digital-id-card";
import { getStudentAppSettings, getTenantExtensionMeta, setTenantExtensionMeta } from "@/lib/domain/tenant-meta";
import { isLiveOtpConfigured } from "@/lib/providers/messaging";
import { paiseToRupees } from "@/lib/money";
import type { ActiveMembership, PaymentOrder, Student, StudentRequest } from "@/types";

export async function GET(
  request: Request,
  context: { params: Promise<{ branchCode: string }> }
) {
  const { branchCode } = await context.params;
  const code = decodeURIComponent(branchCode).trim().toUpperCase();
  const db = await getDatabase();
  const branch = findBranchAndRedirectBySlugOrCode(db, code).branch;

  if (!branch) {
    return NextResponse.json(
      { success: false, error: UNAVAILABLE_PUBLIC_PAGE_MESSAGE },
      { status: 404 }
    );
  }

  const verified = verifyJoinVerifiedToken(request, branch.id);
  const showcaseRes = resolvePublicBranchShowcase({
    db,
    slugOrCode: branch.id,
    holderRef: verified ? `join:${verified.phone}` : undefined,
    includeAvailability: true,
    includeSeatMapForOtp: Boolean(verified),
  });
  if (!showcaseRes.ok) {
    return NextResponse.json(
      { success: false, error: showcaseRes.error },
      { status: showcaseRes.statusCode }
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
    (s) => s.isActive !== false && s.tenantId === branch.tenantId && (!s.branchId || s.branchId === branch.id)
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
    showcase: showcaseRes.showcase,
    verifiedPhoneMasked: verified ? `******${verified.phone.slice(-4)}` : null,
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
      seatId?: string;
      startDate?: string;
      paymentOption?: "PAY_AT_DESK" | "ONLINE_SANDBOX" | "UPI_DIRECT";
      utrNumber?: string;
      portalPassword?: string;
      allowFamilyMember?: boolean;
      source?: string;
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
    const branch = findBranchAndRedirectBySlugOrCode(db, code).branch;
    if (!branch) {
      return NextResponse.json({ success: false, error: UNAVAILABLE_PUBLIC_PAGE_MESSAGE }, { status: 404 });
    }

    const tenant = (db.tenants || []).find((t) => t.id === branch.tenantId);
    if (tenant && tenant.status === "SUSPENDED") {
      return NextResponse.json({ success: false, error: UNAVAILABLE_PUBLIC_PAGE_MESSAGE }, { status: 404 });
    }
    if ((branch.publicStatus || "PUBLISHED") !== "PUBLISHED") {
      return NextResponse.json(
        { success: false, error: "Online self-registration is currently paused for this branch." },
        { status: 403 }
      );
    }

    const appSettings = getStudentAppSettings(db, branch.tenantId);
    const selfMode = !isLiveOtpConfigured()
      ? "ENQUIRY_ONLY"
      : branch.selfAdmissionMode ||
        (appSettings.paymentGateway.enabled ? "ONLINE_PAYMENT" : "PAY_AT_DESK");
    if (selfMode === "ENQUIRY_ONLY") {
      return NextResponse.json(
        { success: false, error: "This branch accepts enquiries only. Visit or enquire at the desk." },
        { status: 403 }
      );
    }

    const verified = verifyJoinVerifiedToken(request, branch.id);
    const isOtpVerifiedPhone = Boolean(verified && verified.phone === phone);

    // PP-J05: Guard against accidental duplicate admission on an already-active phone
    const existingActive = (db.students || []).find(
      (s) =>
        (s.tenantId || "tenant-apex") === branch.tenantId &&
        normalizeIndianPhone(s.phone) === phone &&
        (s.status === "ACTIVE" || s.status === "EXPIRING" || s.status === "GRACE")
    );
    if (existingActive && !body.allowFamilyMember) {
      return NextResponse.json(
        {
          success: false,
          code: "DUPLICATE_ACTIVE_STUDENT",
          existingStudentCode: existingActive.studentCode,
          error: `An active pass (${existingActive.studentCode}) already exists for this mobile number. Sign in to the Student App instead, or tick "Registering a family member".`,
        },
        { status: 409 }
      );
    }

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

    // Validate password setup if requested right inside /join (requires OTP proof on same mobile)
    let passwordHash: string | undefined;
    let passwordSetAt: string | undefined;
    if (body.portalPassword) {
      if (!isOtpVerifiedPhone) {
        return NextResponse.json(
          { success: false, error: "Verify your mobile via OTP before setting a Student App password." },
          { status: 403 }
        );
      }
      const pwdCheck = validateStudentPasswordStrength(body.portalPassword);
      if (!pwdCheck.ok) {
        return NextResponse.json({ success: false, error: pwdCheck.error }, { status: 400 });
      }
      passwordHash = hashStudentPassword(body.portalPassword);
      passwordSetAt = new Date().toISOString();
    }

    // Optional Dedicated seat validation + hold check
    let assignedSeatId = "";
    let assignedSeatCode = plan.seatType === "FLEXIBLE" ? "FLEX" : "TBD";
    if (body.seatId && plan.seatType !== "FLEXIBLE") {
      const seat = (db.seats || []).find(
        (s) =>
          s.id === body.seatId &&
          s.isActive !== false &&
          (!s.tenantId || s.tenantId === branch.tenantId) &&
          (!s.branchId || s.branchId === branch.id)
      );
      if (!seat) {
        return NextResponse.json({ success: false, error: "Selected seat not found." }, { status: 404 });
      }
      const derived = deriveSeatStatusForShift(
        seat,
        (db.students || []).filter((st) => (st.tenantId || "tenant-apex") === branch.tenantId),
        shift.id,
        db.shifts || []
      );
      if (derived.status !== "AVAILABLE") {
        return NextResponse.json(
          { success: false, error: `Seat ${seat.seatCode} is no longer available for this shift.` },
          { status: 409 }
        );
      }
      const extMeta = getTenantExtensionMeta(db, branch.tenantId);
      const conflictHold = isSeatHeldForShift(
        extMeta.seatHolds || [],
        seat.id,
        shift.id,
        isOtpVerifiedPhone ? `join:${phone}` : undefined
      );
      if (conflictHold) {
        return NextResponse.json(
          { success: false, error: `Seat ${seat.seatCode} is held by another applicant.` },
          { status: 409 }
        );
      }
      assignedSeatId = seat.id;
      assignedSeatCode = seat.seatCode;
    }

    const prefix = branch.receiptPrefix || tenant?.receiptPrefix || branch.code;
    const studentCode = allocateStudentCodeInDb(db, prefix);
    const todayIst = getTodayIstDateString();
    const startDate =
      body.startDate && /^\d{4}-\d{2}-\d{2}$/.test(body.startDate) && body.startDate >= todayIst
        ? body.startDate
        : todayIst;
    const endDt = new Date(`${startDate}T00:00:00Z`);
    endDt.setUTCDate(endDt.getUTCDate() + plan.durationDays);
    const endDate = endDt.toISOString().slice(0, 10);

    // Server-side admission pricing only (FEE-07)
    const charge = computePlanAdmissionCharge({ plan, startDate });
    const feePaise = charge.feePaise;
    const regPaise = charge.registrationFeePaise ?? 0;
    const depositPaise = charge.depositPaise ?? 0;
    const totalIntakePaise = feePaise + regPaise + depositPaise;

    const studentId = `stu-self-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`;
    const pendingMem: ActiveMembership = {
      id: `mem-self-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
      studentId,
      studentName: body.fullName.trim(),
      planId: plan.id,
      planName: plan.name,
      shiftId: shift.id,
      shiftName: shift.name,
      seatId: assignedSeatId,
      seatCode: assignedSeatCode,
      startDate,
      endDate,
      fee: paiseToRupees(totalIntakePaise),
      feePaise: totalIntakePaise,
      paidAmount: 0,
      paidAmountPaise: 0,
      balanceDue: paiseToRupees(totalIntakePaise),
      balanceDuePaise: totalIntakePaise,
      status: "PENDING",
    };

    const paymentOption = body.paymentOption || "PAY_AT_DESK";
    const pendingHours = branch.pendingAdmissionHours ?? 24;
    const nowIsoJoin = new Date().toISOString();
    const pendingExpiresAt =
      paymentOption === "ONLINE_SANDBOX"
        ? undefined
        : new Date(Date.now() + pendingHours * 3600_000).toISOString();

    const student: Student = {
      id: studentId,
      tenantId: branch.tenantId,
      branchId: branch.id,
      studentCode,
      fullName: body.fullName.trim(),
      phone,
      email: (body.email || "").trim(),
      status: "PENDING",
      joinDate: startDate,
      deposit: paiseToRupees(depositPaise),
      depositPaise,
      examTarget: body.examTarget?.trim() || undefined,
      dateOfBirth: body.dateOfBirth?.trim() || undefined,
      guardianName: body.guardianName?.trim() || undefined,
      guardianPhone: body.guardianPhone?.trim() || undefined,
      isMinor: minorCheck.isMinor,
      ...(passwordHash ? { passwordHash, passwordSetAt } : {}),
      ...(pendingExpiresAt
        ? {
            pendingExpiresAt,
            pendingPaymentOption: paymentOption,
            pendingSubmittedAt: nowIsoJoin,
          }
        : {}),
      activeMembership: pendingMem,
      notes: `Self-registered via /join/${branch.code}${body.source ? ` (${body.source})` : ""}`,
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

    // Release temporary join hold if phone had one
    if (isOtpVerifiedPhone) {
      setTenantExtensionMeta(db, branch.tenantId, (prev) => ({
        ...prev,
        seatHolds: pruneExpiredHolds(prev.seatHolds || []).filter(
          (h) => h.holderRef !== `join:${phone}`
        ),
      }));
    }

    let receiptNo: string | undefined;
    let paymentStatus: "PENDING_DESK" | "PAID" | "UTR_PENDING" = "PENDING_DESK";

    if (
      paymentOption === "ONLINE_SANDBOX" &&
      selfMode === "ONLINE_PAYMENT" &&
      appSettings.paymentGateway.enabled &&
      appSettings.paymentGateway.provider === "SANDBOX" &&
      totalIntakePaise > 0
    ) {
      const nowIso = new Date().toISOString();
      const order: PaymentOrder = {
        id: `pord-join-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        tenantId: branch.tenantId,
        studentId,
        membershipId: pendingMem.id,
        planId: plan.id,
        shiftId: shift.id,
        kind: "ADMISSION",
        baseFeePaise: totalIntakePaise,
        discountPaise: 0,
        amountPaise: totalIntakePaise,
        gatewayProvider: "SANDBOX",
        gatewayOrderId: `JOIN-SBX-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
        idempotencyKey: `join:${studentId}`,
        status: "CREATED",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.paymentOrders = [order, ...(db.paymentOrders || [])].slice(0, 500);
      const settled = await settlePaymentOrderInDb({
        db,
        tenantId: branch.tenantId,
        order,
        gatewayRef: `SBX-${order.gatewayOrderId}`,
        method: "UPI",
        actorId: student.id,
        actorName: `${student.fullName} (Self-Registration)`,
        actorRole: "FRONT_DESK_OPERATOR",
        notes: `Self-admission online payment at ${branch.code}`,
      });
      if (settled.ok && settled.payment) {
        receiptNo = settled.payment.receiptNo;
        paymentStatus = "PAID";
        if (!student.digitalIdCard) {
          student.digitalIdCard = issueDigitalIdCard({
            tenantId: branch.tenantId,
            studentId: student.id,
            studentCode: student.studentCode,
          });
        }
      }
    } else if (
      paymentOption === "UPI_DIRECT" &&
      selfMode === "ONLINE_PAYMENT" &&
      appSettings.paymentGateway.upiQrDirectEnabled &&
      appSettings.paymentGateway.upiId?.trim()
    ) {
      const cleanUtr = (body.utrNumber || "").trim().toUpperCase();
      if (!/^[A-Z0-9]{6,32}$/.test(cleanUtr)) {
        return NextResponse.json(
          { success: false, error: "Enter a valid 6+ character UPI UTR / reference number." },
          { status: 400 }
        );
      }
      const nowIso = new Date().toISOString();
      const order: PaymentOrder = {
        id: `pord-upi-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        tenantId: branch.tenantId,
        studentId,
        membershipId: pendingMem.id,
        planId: plan.id,
        shiftId: shift.id,
        kind: "ADMISSION",
        baseFeePaise: totalIntakePaise,
        discountPaise: 0,
        amountPaise: totalIntakePaise,
        gatewayProvider: "UPI_DIRECT",
        gatewayOrderId: `JOIN-UPI-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
        idempotencyKey: `join-upi:${studentId}`,
        status: "PENDING",
        utrSubmitted: cleanUtr,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.paymentOrders = [order, ...(db.paymentOrders || [])].slice(0, 500);
      const verifyReq: StudentRequest = {
        id: `sreq-utr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tenantId: branch.tenantId,
        branchId: branch.id,
        studentId,
        studentCode,
        studentName: student.fullName,
        type: "RENEW",
        status: "SENT",
        title: `Verify Self-Admission UPI (${cleanUtr})`,
        payload: {
          orderId: order.id,
          utrNumber: cleanUtr,
          amountPaise: totalIntakePaise,
          kind: "ADMISSION",
          seatCode: assignedSeatCode,
        },
        comments: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.studentRequests = [verifyReq, ...(db.studentRequests || [])].slice(0, 500);
      paymentStatus = "UTR_PENDING";
    }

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
        status: student.status,
        seatCode: assignedSeatCode,
        totalIntakePaise,
        paymentStatus,
        ...(pendingExpiresAt ? { pendingExpiresAt, pendingAdmissionHours: pendingHours } : {}),
        ...(receiptNo ? { receiptNo } : {}),
        activationToken: handoff.rawToken,
        message:
          paymentStatus === "PAID"
            ? `Admission confirmed! Receipt ${receiptNo} issued and seat ${assignedSeatCode} assigned.`
            : paymentStatus === "UTR_PENDING"
            ? "Registration submitted with UPI UTR! Desk verification is pending."
            : "Registration submitted! Visit the branch front desk to complete payment and seat selection.",
      },
      { status: 201 }
    );
  });
}
