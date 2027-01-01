import { NextResponse } from "next/server";
import crypto from "crypto";
import {
  getDatabase,
  saveDatabase,
  extractIdempotencyKey,
  findIdempotencyRecord,
  upsertIdempotencyRecord,
} from "@/lib/db";
import { getFastPostgresIdempotentResponse } from "@/lib/db/idempotency";
import { rupeesToPaise, paiseToRupees, calculateBalanceDuePaise } from "@/lib/money";
import { validateSeatShiftAvailability } from "@/lib/domain/shift-collision";
import { evaluateFloatingCapacity } from "@/lib/domain/floating-pool";
import {
  allocateReceiptNumberInDb,
  allocateStudentCodeInDb,
} from "@/lib/domain/receipt-sequence";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest, assertTenantIsolation } from "@/lib/auth";
import { normalizeImageInputUrl } from "@/lib/domain/public-branch-catalog";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import {
  validateMinorGuardianConsent,
  createConsentRecord,
  CURRENT_PRIVACY_NOTICE_VERSION,
} from "@/lib/domain/dpdp";
import { computePlanAdmissionCharge } from "@/lib/domain/billing-rules";
import { recordDepositLedgerEntry } from "@/lib/domain/deposit-ledger";
import {
  ensureFullDayShiftForTenant,
  getTenantExtensionMeta,
  isShiftsEnabled,
} from "@/lib/domain/tenant-meta";
import { issueDigitalIdCard } from "@/lib/domain/digital-id-card";
import { isSeatHeldForShift } from "@/lib/domain/seat-holds";
import { completeLeadConversion } from "@/lib/domain/student-leads";
import { contextHasPermission } from "@/lib/auth";
import type {
  Student,
  ActiveMembership,
  PaymentTransaction,
  Seat,
  PaymentMethod,
  ConsentRecord,
} from "@/types";

function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

function getIstTodayDate(): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    try {
      const auth = await authorizeRequest(request, "ADMISSION_CREATE");
      if (!auth.authorized) {
        return NextResponse.json(
          { success: false, error: auth.error },
          { status: auth.status }
        );
      }
      const context = auth.context;

      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body !== "object") {
        return NextResponse.json(
          { success: false, error: "Invalid JSON request body" },
          { status: 400 }
        );
      }

      const idempotencyKey = extractIdempotencyKey(request, body);
      if (idempotencyKey) {
        const fastCached = await getFastPostgresIdempotentResponse(
          context.tenantId,
          "ADMISSION",
          idempotencyKey
        );
        if (fastCached) {
          return NextResponse.json(fastCached.responseBody, { status: fastCached.statusCode });
        }
      }
      const db = await getDatabase();

      if (idempotencyKey) {
        const cached = findIdempotencyRecord(db, context.tenantId, "ADMISSION", idempotencyKey);
        if (cached) {
          return NextResponse.json(cached.responseBody, { status: cached.statusCode });
        }
      }

      const {
        fullName,
        phone,
        email,
        kycType = "Aadhaar Card",
        kycDocNumber,
        kycDocUrl,
        emergencyContact,
        notes,
        planId,
        shiftId,
        seatId,
        startDate: inputStartDate,
        paymentMethod = "CASH",
        paymentRef,
        dateOfBirth,
        gender,
        address,
        examTarget,
        avatarUrl,
        guardianName,
        guardianPhone,
        guardianConsentGiven,
        allowSharedFamilyPhone,
        privacyNoticeVersion,
        leadId: rawLeadId,
        waitlistId: rawWaitlistId,
        acquisitionSource: rawAcquisitionSource,
      } = body;

      // 1. Mandatory field assertions
      if (!fullName || typeof fullName !== "string" || fullName.trim().length < 2) {
        return NextResponse.json(
          { success: false, error: "Full name is required and must be at least 2 characters" },
          { status: 400 }
        );
      }
      if (!phone || typeof phone !== "string" || phone.trim().length < 7) {
        return NextResponse.json(
          { success: false, error: "A valid phone number is required" },
          { status: 400 }
        );
      }
      if (!email || typeof email !== "string" || !email.includes("@")) {
        return NextResponse.json(
          { success: false, error: "A valid email address is required" },
          { status: 400 }
        );
      }
      if (!planId || typeof planId !== "string" || !seatId || typeof seatId !== "string") {
        return NextResponse.json(
          { success: false, error: "Plan ID, Shift ID, and Seat ID are required" },
          { status: 400 }
        );
      }
      const shiftsEnabled = isShiftsEnabled(db, context.tenantId);
      if (shiftsEnabled && (!shiftId || typeof shiftId !== "string")) {
        return NextResponse.json(
          { success: false, error: "Plan ID, Shift ID, and Seat ID are required" },
          { status: 400 }
        );
      }
      const validMethods: PaymentMethod[] = ["CASH", "UPI", "CARD", "BANK_TRANSFER"];
      if (
        paymentMethod &&
        (typeof paymentMethod !== "string" || !validMethods.includes(paymentMethod as PaymentMethod))
      ) {
        return NextResponse.json(
          {
            success: false,
            error: `Invalid payment method. Must be one of: ${validMethods.join(", ")}`,
          },
          { status: 400 }
        );
      }

      const leadId =
        typeof rawLeadId === "string" && rawLeadId.trim() ? rawLeadId.trim() : undefined;
      if (leadId && !contextHasPermission(context, "LEAD_CONVERT")) {
        return NextResponse.json(
          { success: false, error: "Forbidden: LEAD_CONVERT permission required to convert a lead." },
          { status: 403 }
        );
      }

      // 1b. Minor & DPDP Guardian Consent Gate (MEM-06)
      const minorCheck = validateMinorGuardianConsent({
        dateOfBirth: typeof dateOfBirth === "string" ? dateOfBirth : undefined,
        guardianName: typeof guardianName === "string" ? guardianName : undefined,
        guardianPhone: typeof guardianPhone === "string" ? guardianPhone : undefined,
        guardianConsentGiven: Boolean(guardianConsentGiven),
      });
      if (!minorCheck.valid) {
        return NextResponse.json(
          { success: false, error: minorCheck.error },
          { status: 400 }
        );
      }

      // 2. Phone Uniqueness Validation (scoped to tenant; allow shared family phone if confirmed per MEM-03)
      const targetPhoneNorm = normalizePhone(phone);
      const activeOccupant = db.students.find((s) => {
        if ((s.tenantId || "tenant-apex") !== context.tenantId) return false;
        const isCurrentlyActive =
          s.status === "ACTIVE" || s.status === "EXPIRING" || s.status === "OVERDUE" || s.status === "GRACE";
        return isCurrentlyActive && normalizePhone(s.phone) === targetPhoneNorm;
      });

      if (activeOccupant && !allowSharedFamilyPhone) {
        return NextResponse.json(
          {
            success: false,
            allowSharedFamilyHint: true,
            duplicateStudent: {
              id: activeOccupant.id,
              fullName: activeOccupant.fullName,
              studentCode: activeOccupant.studentCode,
            },
            error: `An active student with this phone number already exists (${activeOccupant.fullName}, ${activeOccupant.studentCode}).`,
          },
          { status: 409 }
        );
      }

      // 3. Entity Lookups (Plan, Shift, Seat)
      const plan =
        db.plans.find(
          (p) => p.id === planId && (p.tenantId || "tenant-apex") === context.tenantId
        ) || db.plans.find((p) => p.id === planId);
      if (!plan) {
        return NextResponse.json(
          { success: false, error: `Membership plan "${planId}" not found` },
          { status: 404 }
        );
      }

      const shift = shiftsEnabled
        ? db.shifts.find(
            (s) =>
              (s.tenantId || "tenant-apex") === context.tenantId &&
              (s.id === shiftId || s.code === shiftId)
          ) || db.shifts.find((s) => s.id === shiftId || s.code === shiftId)
        : (shiftId
            ? db.shifts.find(
                (s) =>
                  (s.tenantId || "tenant-apex") === context.tenantId &&
                  (s.id === shiftId || s.code === shiftId)
              )
            : undefined) || ensureFullDayShiftForTenant(db, context.tenantId);
      if (!shift) {
        return NextResponse.json(
          { success: false, error: `Shift "${shiftId}" not found` },
          { status: 404 }
        );
      }

      const seat = db.seats.find((s) => s.id === seatId);
      if (!seat) {
        return NextResponse.json(
          { success: false, error: `Seat "${seatId}" not found` },
          { status: 404 }
        );
      }

      const seatIsolation = assertTenantIsolation(request, seat.tenantId);
      if (!seatIsolation.authorized) {
        return NextResponse.json(
          { success: false, error: seatIsolation.error },
          { status: 403 }
        );
      }

      // 4. Subscription Date & Billing Calculations (FEE-02 / FEE-04 / BR-11)
      const startDate =
        inputStartDate &&
        typeof inputStartDate === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(inputStartDate)
          ? inputStartDate
          : getIstTodayDate();

      const planCharge = computePlanAdmissionCharge({ plan, startDate });
      const endDate = planCharge.endDate;

      // 5. Atomic Shift Collision & Availability Check (scoped to tenant)
      const tenantSeats = db.seats.filter(
        (s) => (s.tenantId || "tenant-apex") === context.tenantId
      );
      const tenantStudentIds = new Set(
        db.students
          .filter((s) => (s.tenantId || "tenant-apex") === context.tenantId)
          .map((s) => s.id)
      );
      const activeMemberships = (db.memberships || [])
        .filter(
          (m): m is ActiveMembership =>
            "seatId" in m && "shiftId" in m && "startDate" in m && "endDate" in m
        )
        .filter((m) => !m.studentId || tenantStudentIds.has(m.studentId))
        .map((m) => {
          if (m.studentId) return m;
          const owner = db.students.find(
            (s) =>
              (s.tenantId || "tenant-apex") === context.tenantId &&
              s.activeMembership?.id === m.id
          );
          return {
            ...m,
            studentId: owner?.id,
            studentName: owner?.fullName,
          };
        });

      const tenantShifts = (db.shifts || []).filter(
        (sh) => !sh.tenantId || sh.tenantId === context.tenantId
      );
      const collisionResult = validateSeatShiftAvailability(
        seat.id,
        shift.code || shift.id,
        startDate,
        endDate,
        activeMemberships,
        { seats: tenantSeats, shifts: tenantShifts }
      );

      if (!collisionResult.available) {
        return NextResponse.json(
          {
            success: false,
            error:
              collisionResult.conflictReason ||
              `Seat ${seat.seatCode} is already reserved for shift ${shift.name} during ${startDate} to ${endDate}.`,
          },
          { status: 409 }
        );
      }

      const extMeta = getTenantExtensionMeta(db, context.tenantId);
      const blockingHold = isSeatHeldForShift(
        extMeta.seatHolds || [],
        seat.id,
        shift.id,
        targetPhoneNorm
      );
      if (blockingHold) {
        return NextResponse.json(
          {
            success: false,
            error: `Seat ${seat.seatCode} (${shift.name}) is temporarily held until ${blockingHold.expiresAt}.`,
          },
          { status: 409 }
        );
      }

      if (seat.type === "ROTATIONAL") {
        const tenantStudents = db.students.filter(
          (s) => (s.tenantId || "tenant-apex") === context.tenantId
        );
        const floating = evaluateFloatingCapacity({
          seats: tenantSeats,
          students: tenantStudents,
          shiftId: shift.id,
        });
        if (!floating.canAdmitFloating) {
          return NextResponse.json(
            {
              success: false,
              error: `Rotational pool capacity reached for ${shift.name} (${floating.activeFloatingMembers}/${floating.totalFlexibleSeats} rotational desks in use).`,
            },
            { status: 409 }
          );
        }
      }

      // 6. Financial Calculations in Integer Paise
      const feePaise =
        typeof body.feePaise === "number"
          ? Math.round(body.feePaise)
          : typeof body.fee === "number"
            ? rupeesToPaise(body.fee)
            : planCharge.feePaise + (planCharge.registrationFeePaise ?? 0);

      const depositPaise =
        typeof body.depositPaise === "number"
          ? Math.round(body.depositPaise)
          : typeof body.deposit === "number"
            ? rupeesToPaise(body.deposit)
            : planCharge.depositPaise ?? 0;

      const paidAmountPaise =
        typeof body.paidAmountPaise === "number"
          ? Math.round(body.paidAmountPaise)
          : typeof body.paidAmount === "number"
            ? rupeesToPaise(body.paidAmount)
            : 0;

      if (feePaise < 0 || depositPaise < 0 || paidAmountPaise < 0) {
        return NextResponse.json(
          { success: false, error: "Financial amounts cannot be negative" },
          { status: 400 }
        );
      }

      const balanceDuePaise = calculateBalanceDuePaise(feePaise, depositPaise, paidAmountPaise);
      const fee = paiseToRupees(feePaise);
      const deposit = paiseToRupees(depositPaise);
      const paidAmount = paiseToRupees(paidAmountPaise);
      const balanceDue = paiseToRupees(balanceDuePaise);

      // 7. Sequential Identifier Generation (allocated cleanly inside same atomic write)
      const tenantRecord = (db.tenants || []).find((t) => t.id === context.tenantId);
      const codePrefix =
        tenantRecord?.receiptPrefix || tenantRecord?.code || "LIB";
      const studentCode = allocateStudentCodeInDb(db, codePrefix, context.tenantId);
      const year = new Date(startDate).getFullYear();
      const receiptNo = allocateReceiptNumberInDb(db, codePrefix, year, context.tenantId);

      const studentId = `stu-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
      const membershipId = `mem-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
      const paymentId = `pay-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;

      // 8. Entity Creation
      const membership: ActiveMembership = {
        id: membershipId,
        planId: plan.id,
        planName: plan.name,
        shiftId: shift.id,
        shiftName: shift.name,
        seatId: seat.id,
        seatCode: seat.seatCode,
        startDate,
        endDate,
        fee,
        feePaise,
        paidAmount,
        paidAmountPaise,
        balanceDue,
        balanceDuePaise,
        status: "ACTIVE",
        studentId,
        studentName: fullName.trim(),
      };

      const validatedAvatarUrl =
        typeof avatarUrl === "string" && avatarUrl.trim()
          ? normalizeImageInputUrl(avatarUrl) || undefined
          : undefined;

      const validatedKycDocUrl =
        typeof kycDocUrl === "string" && kycDocUrl.trim()
          ? normalizeImageInputUrl(kycDocUrl, { allowPdfDataUrl: true }) || undefined
          : undefined;
      if (typeof kycDocUrl === "string" && kycDocUrl.trim() && !validatedKycDocUrl) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Invalid ID proof document link. Paste a Google Drive file share link or direct HTTPS image link.",
          },
          { status: 400 }
        );
      }

      const docSuffix =
        typeof kycDocNumber === "string" && kycDocNumber.trim()
          ? `ID Ref: ${kycDocNumber.trim().slice(-6)}`
          : "";
      const baseNotes = typeof notes === "string" ? notes.trim() : "";
      const combinedNotes = [baseNotes, docSuffix].filter(Boolean).join(" | ") || undefined;

      const initialDocs = validatedKycDocUrl
        ? [
            {
              id: `sdoc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              kind: "ID_PROOF" as const,
              fileName: `${typeof kycType === "string" ? kycType : "ID Proof"} (Desk)`,
              mimeType: validatedKycDocUrl.startsWith("data:application/pdf")
                ? "application/pdf"
                : "image/jpeg",
              dataUrl: validatedKycDocUrl,
              uploadedAt: new Date().toISOString(),
              verified: true,
            },
          ]
        : undefined;

      const student: Student = {
        id: studentId,
        tenantId: context.tenantId,
        studentCode,
        digitalIdCard: issueDigitalIdCard({
          tenantId: context.tenantId,
          studentId,
          studentCode,
        }),
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim().toLowerCase(),
        status: balanceDuePaise > 0 ? "EXPIRING" : "ACTIVE",
        joinDate: startDate,
        deposit,
        depositPaise,
        activeMembership: membership,
        pastMemberships: [],
        kycDocType: typeof kycType === "string" ? kycType : "Aadhaar Card",
        ...(typeof kycDocNumber === "string" && kycDocNumber.trim()
          ? { kycDocNumber: kycDocNumber.trim() }
          : {}),
        ...(validatedAvatarUrl ? { avatarUrl: validatedAvatarUrl } : {}),
        ...(initialDocs ? { documents: initialDocs } : {}),
        emergencyContact:
          typeof emergencyContact === "string" ? emergencyContact : undefined,
        dateOfBirth: typeof dateOfBirth === "string" ? dateOfBirth : undefined,
        gender: typeof gender === "string" ? gender : undefined,
        address: typeof address === "string" ? address : undefined,
        examTarget: typeof examTarget === "string" ? examTarget : undefined,
        guardianName: typeof guardianName === "string" ? guardianName.trim() : undefined,
        guardianPhone: typeof guardianPhone === "string" ? guardianPhone.trim() : undefined,
        isMinor: minorCheck.isMinor,
        notes: combinedNotes,
      };

      const noticeVer =
        typeof privacyNoticeVersion === "string" && privacyNoticeVersion.trim()
          ? privacyNoticeVersion.trim()
          : CURRENT_PRIVACY_NOTICE_VERSION;
      const newConsents: ConsentRecord[] = [
        createConsentRecord({
          tenantId: context.tenantId,
          studentId: student.id,
          purpose: "PRIVACY_NOTICE",
          noticeVersion: noticeVer,
          givenBy: minorCheck.isMinor && typeof guardianName === "string" ? guardianName.trim() : student.fullName,
          isGuardian: minorCheck.isMinor,
          guardianPhone: minorCheck.isMinor && typeof guardianPhone === "string" ? guardianPhone.trim() : undefined,
        }),
        createConsentRecord({
          tenantId: context.tenantId,
          studentId: student.id,
          purpose: "ADMISSION_RULES",
          noticeVersion: noticeVer,
          givenBy: minorCheck.isMinor && typeof guardianName === "string" ? guardianName.trim() : student.fullName,
          isGuardian: minorCheck.isMinor,
          guardianPhone: minorCheck.isMinor && typeof guardianPhone === "string" ? guardianPhone.trim() : undefined,
        }),
      ];
      if (minorCheck.isMinor && typeof guardianName === "string") {
        newConsents.push(
          createConsentRecord({
            tenantId: context.tenantId,
            studentId: student.id,
            purpose: "GUARDIAN_CONSENT",
            noticeVersion: noticeVer,
            givenBy: guardianName.trim(),
            isGuardian: true,
            guardianPhone: typeof guardianPhone === "string" ? guardianPhone.trim() : undefined,
          })
        );
      }
      db.consentRecords = [...newConsents, ...(db.consentRecords ?? [])];

      const resolvedMethod = (paymentMethod as PaymentMethod) || "CASH";
      const payment: PaymentTransaction = {
        id: paymentId,
        tenantId: context.tenantId,
        receiptNo,
        studentId: student.id,
        studentName: student.fullName,
        studentPhone: student.phone,
        amount: paidAmount,
        amountPaise: paidAmountPaise,
        balanceRemaining: balanceDue,
        balanceRemainingPaise: balanceDuePaise,
        method: resolvedMethod,
        transactionType: "ADMISSION",
        idempotencyKey: idempotencyKey || undefined,
        refId:
          typeof paymentRef === "string" && paymentRef.trim()
            ? paymentRef.trim()
            : resolvedMethod === "UPI"
              ? `UPI/${Date.now()}`
              : undefined,
        date: new Date().toISOString(),
        planName: `${plan.name} (${shift.name})`,
        seatCode: seat.seatCode,
        notes: typeof notes === "string" && notes.trim() ? notes.trim() : "New Admission Enrollment",
      };

      const updatedSeat: Seat =
        seat.type === "ROTATIONAL"
          ? {
              ...seat,
              tenantId: seat.tenantId || context.tenantId,
            }
          : {
              ...seat,
              tenantId: seat.tenantId || context.tenantId,
              status: "OCCUPIED",
              currentStudentId: student.id,
              currentStudentName: student.fullName,
              currentStudentPhone: student.phone,
              currentShiftId: shift.id,
              expiryDate: endDate,
              balanceDue,
              balanceDuePaise,
            };

      // 9. Atomic Persistence
      db.students = [student, ...db.students];
      db.memberships = [membership, ...db.memberships];
      db.payments = [payment, ...db.payments];
      db.seats = db.seats.map((s) => (s.id === seat.id ? updatedSeat : s));
      if (typeof rawAcquisitionSource === "string" && rawAcquisitionSource.trim()) {
        student.acquisitionSource = rawAcquisitionSource.trim();
      }
      const leadConv = completeLeadConversion({
        db,
        tenantId: context.tenantId,
        student,
        leadId,
        actorUserId: context.userId,
        actorName: context.userName,
      });
      const waitlistId =
        typeof rawWaitlistId === "string" && rawWaitlistId.trim()
          ? rawWaitlistId.trim()
          : undefined;
      if (waitlistId || targetPhoneNorm) {
        db.waitlist = (db.waitlist || []).map((w) => {
          if (w.tenantId !== context.tenantId) return w;
          if (w.status !== "WAITING" && w.status !== "OFFERED") return w;
          const matchesId = waitlistId && w.id === waitlistId;
          const matchesPhoneAndShift =
            normalizePhone(w.phone) === targetPhoneNorm &&
            w.preferredShiftId === shift.id;
          if (!matchesId && !matchesPhoneAndShift) return w;
          return { ...w, status: "CONVERTED" as const };
        });
      }
      if (depositPaise > 0) {
        recordDepositLedgerEntry(db, {
          tenantId: context.tenantId,
          studentId: student.id,
          type: "COLLECTED",
          amountPaise: depositPaise,
          balanceAfterPaise: depositPaise,
          method: resolvedMethod,
          paymentId: payment.id,
          reason: "Security deposit collected at admission",
          recordedBy: context.userName,
        });
      }

      const responseBody: Record<string, unknown> = {
        success: true,
        student,
        membership,
        payment,
        seat: updatedSeat,
        ...(leadConv.convertedLead ? { convertedLead: leadConv.convertedLead } : {}),
        ...(leadConv.referralCredited ? { referralCredited: true } : {}),
      };

      if (idempotencyKey) {
        upsertIdempotencyRecord(db, {
          key: idempotencyKey,
          tenantId: context.tenantId,
          scope: "ADMISSION",
          statusCode: 201,
          responseBody,
        });
      }

      const auditEntry = {
        id: `aud-${crypto.randomUUID()}`,
        tenantId: context.tenantId,
        actorId: context.userId,
        actorName: context.userName,
        actorRole: context.role,
        action: "ADMISSION" as const,
        entityType: "STUDENT" as const,
        entityId: student.id,
        timestamp: new Date().toISOString(),
        details: `Enrolled ${student.fullName} (${studentCode}) at Seat ${seat.seatCode} (${shift.name}), Receipt ${receiptNo}`,
        beforeState: { seatId: seat.id, seatStatus: seat.status },
        afterState: {
          studentId: student.id,
          studentCode,
          receiptNo,
          seatId: seat.id,
          seatStatus: updatedSeat.status,
          feePaise,
          paidAmountPaise,
          balanceDuePaise,
        },
        reason: payment.notes,
      };
      db.auditLogs = [auditEntry, ...(db.auditLogs || [])];

      await saveDatabase(db);

      return NextResponse.json(responseBody, { status: 201 });
    } catch (error: unknown) {
      return NextResponse.json(
        {
          success: false,
          error: error instanceof Error ? error.message : "Failed to process admission",
        },
        { status: 500 }
      );
    }
  });
}
