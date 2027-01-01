import { NextResponse } from "next/server";
import crypto from "crypto";
import {
  appendAuditLog,
  getDatabase,
  saveDatabase,
} from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  authorizeRequest,
  assertTenantIsolation,
  contextHasPermission,
} from "@/lib/auth";
import { validateSeatShiftAvailability } from "@/lib/domain/shift-collision";
import { computePlanAdmissionCharge } from "@/lib/domain/billing-rules";
import { evaluateFloatingCapacity } from "@/lib/domain/floating-pool";
import { allocateReceiptNumberInDb } from "@/lib/domain/receipt-sequence";
import {
  precheckRouteIdempotency,
  recordDbIdempotency,
  replayDbIdempotency,
} from "@/lib/db/idempotency";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import {
  ensureFullDayShiftForTenant,
  isShiftsEnabled,
} from "@/lib/domain/tenant-meta";
import { paiseToRupees, rupeesToPaise } from "@/lib/money";
import type { ActiveMembership, PaymentMethod, PaymentTransaction } from "@/types";

function getIstTodayDate(): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

/**
 * POST /api/memberships/create
 * Creates a new pass for an existing student with seat/shift collision checks,
 * optional PRICE_OVERRIDE custom pricing/discount, and optional initial payment.
 */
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
          { success: false, error: "Invalid JSON request body." },
          { status: 400 }
        );
      }

      const idem = await precheckRouteIdempotency(
        request,
        body,
        context.tenantId,
        "MEMBERSHIP_CREATE"
      );
      if (idem.replay) return idem.replay;

      const studentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
      const planId = typeof body.planId === "string" ? body.planId.trim() : "";
      const shiftId = typeof body.shiftId === "string" ? body.shiftId.trim() : "";
      const seatId = typeof body.seatId === "string" ? body.seatId.trim() : "";

      if (!studentId || !planId || !seatId) {
        return NextResponse.json(
          { success: false, error: "studentId, planId, shiftId, and seatId are required." },
          { status: 400 }
        );
      }

      const customFeePaise =
        typeof body.customFeePaise === "number"
          ? Math.round(body.customFeePaise)
          : typeof body.customFee === "number"
          ? rupeesToPaise(body.customFee)
          : undefined;
      const discountPaise =
        typeof body.discountPaise === "number"
          ? Math.round(body.discountPaise)
          : typeof body.discount === "number"
          ? rupeesToPaise(body.discount)
          : 0;
      const paidAmountPaise =
        typeof body.paidAmountPaise === "number"
          ? Math.round(body.paidAmountPaise)
          : typeof body.paidAmount === "number"
          ? rupeesToPaise(body.paidAmount)
          : 0;

      if (paidAmountPaise < 0 || discountPaise < 0 || (customFeePaise !== undefined && customFeePaise < 0)) {
        return NextResponse.json(
          { success: false, error: "Money amounts cannot be negative." },
          { status: 400 }
        );
      }

      if (
        (customFeePaise !== undefined || discountPaise > 0) &&
        !contextHasPermission(context, "PRICE_OVERRIDE")
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "Forbidden: PRICE_OVERRIDE permission is required to edit price or apply discounts.",
          },
          { status: 403 }
        );
      }

      if (paidAmountPaise > 0 && !contextHasPermission(context, "PAYMENT_COLLECT")) {
        return NextResponse.json(
          { success: false, error: "Forbidden: PAYMENT_COLLECT permission is required." },
          { status: 403 }
        );
      }

      const db = await getDatabase();
      const dbReplay = replayDbIdempotency(
        db,
        context.tenantId,
        "MEMBERSHIP_CREATE",
        idem.key
      );
      if (dbReplay) return dbReplay;
      const student = db.students.find((s) => s.id === studentId);
      if (!student) {
        return NextResponse.json(
          { success: false, error: "Student not found." },
          { status: 404 }
        );
      }

      const isolation = assertTenantIsolation(request, student.tenantId);
      if (!isolation.authorized) {
        return NextResponse.json(
          { success: false, error: isolation.error },
          { status: 403 }
        );
      }
      const effectiveTenantId = student.tenantId || context.tenantId;
      const shiftsEnabled = isShiftsEnabled(db, effectiveTenantId);
      if (shiftsEnabled && !shiftId) {
        return NextResponse.json(
          { success: false, error: "studentId, planId, shiftId, and seatId are required." },
          { status: 400 }
        );
      }

      const plan =
        db.plans.find((p) => p.id === planId && (!p.tenantId || p.tenantId === effectiveTenantId)) ||
        db.plans.find((p) => p.id === planId);
      if (!plan) {
        return NextResponse.json(
          { success: false, error: "Membership plan not found." },
          { status: 404 }
        );
      }

      const shift = shiftsEnabled
        ? db.shifts.find((sh) => sh.id === shiftId && (!sh.tenantId || sh.tenantId === effectiveTenantId)) ||
          db.shifts.find((sh) => sh.id === shiftId)
        : (shiftId
            ? db.shifts.find((sh) => sh.id === shiftId && (!sh.tenantId || sh.tenantId === effectiveTenantId))
            : undefined) || ensureFullDayShiftForTenant(db, effectiveTenantId);
      if (!shift) {
        return NextResponse.json(
          { success: false, error: "Shift not found." },
          { status: 404 }
        );
      }

      const seat = db.seats.find(
        (s) => s.id === seatId && (!s.tenantId || s.tenantId === effectiveTenantId)
      );
      if (!seat) {
        return NextResponse.json(
          { success: false, error: "Seat not found." },
          { status: 404 }
        );
      }

      const todayStr = getIstTodayDate();
      const startDate =
        typeof body.startDate === "string" && body.startDate.trim()
          ? body.startDate.trim().slice(0, 10)
          : todayStr;

      const isBackdated = startDate < todayStr;
      if (isBackdated) {
        const isOwner =
          context.canonicalRole === "LIBRARY_OWNER" ||
          context.canonicalRole === "PLATFORM_ADMIN";
        if (!isOwner) {
          return NextResponse.json(
            { success: false, error: "Forbidden: only Library Owners can back-date passes." },
            { status: 403 }
          );
        }
      }

      const planCharge = computePlanAdmissionCharge({ plan, startDate });
      const endDate = planCharge.endDate;

      // Business rule: a student can have only one active pass per shift
      if (
        student.activeMembership &&
        student.activeMembership.shiftId === shift.id &&
        student.activeMembership.status !== "PAUSED" &&
        student.activeMembership.endDate >= todayStr &&
        student.status !== "EXITED" &&
        student.status !== "INACTIVE"
      ) {
        return NextResponse.json(
          {
            success: false,
            error: `${student.fullName} already has an active pass in ${shift.name}. Use Renew or Change Plan instead.`,
          },
          { status: 409 }
        );
      }

      const tenantSeats = db.seats.filter(
        (s) => (s.tenantId || "tenant-apex") === effectiveTenantId
      );
      const activeMemberships = (db.memberships || []).filter(
        (m): m is ActiveMembership =>
          "seatId" in m && "shiftId" in m && "startDate" in m && "endDate" in m
      );
      const tenantShifts = (db.shifts || []).filter(
        (sh) => !sh.tenantId || sh.tenantId === effectiveTenantId
      );
      const collision = validateSeatShiftAvailability(
        seat.id,
        shift.code || shift.id,
        startDate,
        endDate,
        activeMemberships,
        {
          excludeStudentId: student.id,
          excludeMembershipId: student.activeMembership?.id,
          seats: tenantSeats,
          shifts: tenantShifts,
        }
      );
      if (!collision.available) {
        return NextResponse.json(
          { success: false, error: collision.conflictReason || "Seat is occupied for this shift." },
          { status: 409 }
        );
      }

      if (seat.type === "ROTATIONAL") {
        const tenantStudents = db.students.filter(
          (s) => (s.tenantId || "tenant-apex") === effectiveTenantId
        );
        const floating = evaluateFloatingCapacity({
          seats: tenantSeats,
          students: tenantStudents,
          shiftId: shift.id,
          floor: seat.floor,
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

      const baseFee =
        customFeePaise !== undefined
          ? customFeePaise
          : planCharge.feePaise;
      const finalFeePaise = Math.max(0, baseFee - Math.min(baseFee, discountPaise));
      if (paidAmountPaise > finalFeePaise) {
        return NextResponse.json(
          { success: false, error: "Payment cannot exceed total pass fee." },
          { status: 400 }
        );
      }
      const balanceDuePaise = Math.max(0, finalFeePaise - paidAmountPaise);
      const membershipId = `mem-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;

      const newMembership: ActiveMembership = {
        id: membershipId,
        planId: plan.id,
        planName: plan.name,
        shiftId: shift.id,
        shiftName: shift.name,
        seatId: seat.id,
        seatCode: seat.seatCode,
        startDate,
        endDate,
        fee: paiseToRupees(finalFeePaise),
        feePaise: finalFeePaise,
        paidAmount: paiseToRupees(paidAmountPaise),
        paidAmountPaise,
        balanceDue: paiseToRupees(balanceDuePaise),
        balanceDuePaise,
        status: "ACTIVE",
        studentId: student.id,
        studentName: student.fullName,
      };

      student.activeMembership = newMembership;
      student.status = endDate < todayStr ? "OVERDUE" : balanceDuePaise > 0 ? "EXPIRING" : "ACTIVE";
      db.memberships = [newMembership, ...(db.memberships || [])];

      seat.status = "OCCUPIED";
      seat.currentStudentId = student.id;
      seat.currentStudentName = student.fullName;
      seat.currentStudentPhone = student.phone;
      seat.currentShiftId = shift.id;
      seat.expiryDate = endDate;
      seat.balanceDue = paiseToRupees(balanceDuePaise);
      seat.balanceDuePaise = balanceDuePaise;

      let receipt: PaymentTransaction | null = null;
      if (paidAmountPaise > 0) {
        const tenantRecord = (db.tenants || []).find((t) => t.id === effectiveTenantId);
        const prefix = tenantRecord?.receiptPrefix || tenantRecord?.code || "LIB";
        const receiptNo = allocateReceiptNumberInDb(
          db,
          prefix,
          new Date().getFullYear(),
          effectiveTenantId
        );

        const method =
          typeof body.method === "string" &&
          ["CASH", "UPI", "CARD", "BANK_TRANSFER"].includes(body.method)
            ? (body.method as PaymentMethod)
            : "UPI";

        receipt = {
          id: `pay-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
          tenantId: effectiveTenantId,
          receiptNo,
          studentId: student.id,
          studentName: student.fullName,
          studentPhone: student.phone,
          amount: paiseToRupees(paidAmountPaise),
          amountPaise: paidAmountPaise,
          balanceRemaining: paiseToRupees(balanceDuePaise),
          balanceRemainingPaise: balanceDuePaise,
          method,
          transactionType: "ADMISSION",
          refId: typeof body.refId === "string" ? body.refId.trim() : undefined,
          date: new Date().toISOString(),
          planName: `${plan.name} (${shift.name})`,
          seatCode: seat.seatCode,
          notes: "Pass created for existing student",
        };
        db.payments = [receipt, ...(db.payments || [])];
      }

      appendAuditLog(db, {
        tenantId: effectiveTenantId,
        actorId: context.userId,
        actorName: context.userName,
        actorRole: context.role,
        action: isBackdated ? "BACKDATED_ENTRY" : "ADMISSION",
        entityType: "MEMBERSHIP",
        entityId: membershipId,
        details: `Created pass ${plan.name} (${shift.name}) on seat ${seat.seatCode} for ${student.fullName} starting ${startDate}`,
        afterState: {
          planId: plan.id,
          shiftId: shift.id,
          seatCode: seat.seatCode,
          startDate,
          endDate,
          finalFeePaise,
          paidAmountPaise,
          balanceDuePaise,
        },
      });

      const responseBody = {
        success: true,
        membership: newMembership,
        receipt,
        message: `Pass assigned to ${student.fullName} on ${seat.seatCode}.`,
      };
      recordDbIdempotency(
        db,
        context.tenantId,
        "MEMBERSHIP_CREATE",
        idem.key,
        200,
        responseBody
      );
      await saveDatabase(db);
      return NextResponse.json(responseBody);
    } catch (err: unknown) {
      return NextResponse.json(
        {
          success: false,
          error: err instanceof Error ? err.message : "Failed to create pass.",
        },
        { status: 500 }
      );
    }
  });
}
