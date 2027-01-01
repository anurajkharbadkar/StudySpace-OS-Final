import { NextResponse } from "next/server";
import crypto from "crypto";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  authorizeRequest,
  assertTenantIsolation,
  contextHasPermission,
} from "@/lib/auth";
import { validateSeatShiftAvailability } from "@/lib/domain/shift-collision";
import { computePlanAdmissionCharge } from "@/lib/domain/billing-rules";
import { computeProRataPlanChange } from "@/lib/domain/membership-metrics";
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
import type {
  ActiveMembership,
  PastMembership,
  PaymentMethod,
  PaymentTransaction,
} from "@/types";

function getIstTodayDate(): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

/**
 * POST /api/memberships/change-plan
 * Upgrades or downgrades plan, shift, and/or seat mid-term with integer-paise pro-rata adjustment.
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
        "MEMBERSHIP_CHANGE_PLAN"
      );
      if (idem.replay) return idem.replay;

      const studentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
      const newPlanId = typeof body.newPlanId === "string" ? body.newPlanId.trim() : "";
      const newShiftId = typeof body.newShiftId === "string" ? body.newShiftId.trim() : "";
      const newSeatId = typeof body.newSeatId === "string" ? body.newSeatId.trim() : "";
      const paidAmountPaise =
        typeof body.paidAmountPaise === "number"
          ? Math.round(body.paidAmountPaise)
          : typeof body.paidAmount === "number"
          ? rupeesToPaise(body.paidAmount)
          : 0;

      if (!studentId || !newPlanId) {
        return NextResponse.json(
          { success: false, error: "studentId and newPlanId are required." },
          { status: 400 }
        );
      }
      if (paidAmountPaise < 0) {
        return NextResponse.json(
          { success: false, error: "Payment amount cannot be negative." },
          { status: 400 }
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
        "MEMBERSHIP_CHANGE_PLAN",
        idem.key
      );
      if (dbReplay) return dbReplay;
      const student = db.students.find((s) => s.id === studentId);
      if (!student || !student.activeMembership) {
        return NextResponse.json(
          { success: false, error: "Student with an active membership not found." },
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

      const plan =
        db.plans.find((p) => p.id === newPlanId && (!p.tenantId || p.tenantId === effectiveTenantId)) ||
        db.plans.find((p) => p.id === newPlanId);
      if (!plan) {
        return NextResponse.json(
          { success: false, error: "Target membership plan not found." },
          { status: 404 }
        );
      }

      const shiftsEnabled = isShiftsEnabled(db, effectiveTenantId);
      const shiftIdResolved = newShiftId || student.activeMembership.shiftId;
      const shift = shiftsEnabled
        ? db.shifts.find((sh) => sh.id === shiftIdResolved && (!sh.tenantId || sh.tenantId === effectiveTenantId)) ||
          db.shifts.find((sh) => sh.id === shiftIdResolved)
        : (shiftIdResolved
            ? db.shifts.find((sh) => sh.id === shiftIdResolved && (!sh.tenantId || sh.tenantId === effectiveTenantId))
            : undefined) || ensureFullDayShiftForTenant(db, effectiveTenantId);
      if (!shift) {
        return NextResponse.json(
          { success: false, error: "Target shift not found." },
          { status: 404 }
        );
      }

      const seatIdResolved = newSeatId || student.activeMembership.seatId;
      const seat = db.seats.find(
        (s) => s.id === seatIdResolved && (!s.tenantId || s.tenantId === effectiveTenantId)
      );
      if (!seat) {
        return NextResponse.json(
          { success: false, error: "Target seat not found." },
          { status: 404 }
        );
      }

      const todayStr = getIstTodayDate();
      const newEndDate = computePlanAdmissionCharge({ plan, startDate: todayStr }).endDate;

      const tenantSeats = db.seats.filter(
        (s) => (s.tenantId || "tenant-apex") === effectiveTenantId
      );
      const tenantShifts = (db.shifts || []).filter(
        (sh) => !sh.tenantId || sh.tenantId === effectiveTenantId
      );
      const activeMemberships = (db.memberships || []).filter(
        (m): m is ActiveMembership =>
          "seatId" in m && "shiftId" in m && "startDate" in m && "endDate" in m
      );
      const collision = validateSeatShiftAvailability(
        seat.id,
        shift.code || shift.id,
        todayStr,
        newEndDate,
        activeMemberships,
        {
          excludeStudentId: student.id,
          excludeMembershipId: student.activeMembership.id,
          seats: tenantSeats,
          shifts: tenantShifts,
        }
      );
      if (!collision.available) {
        return NextResponse.json(
          { success: false, error: collision.conflictReason || "Seat/shift conflict detected." },
          { status: 409 }
        );
      }

      const prevMem = student.activeMembership;
      const currentFeePaise = prevMem.feePaise ?? rupeesToPaise(prevMem.fee);
      const currentPaidPaise = prevMem.paidAmountPaise ?? rupeesToPaise(prevMem.paidAmount);
      const currentBalancePaise = Math.max(
        0,
        prevMem.balanceDuePaise ?? rupeesToPaise(prevMem.balanceDue || 0)
      );
      const newPlanPricePaise = plan.basePricePaise ?? rupeesToPaise(plan.basePrice);

      const proRata = computeProRataPlanChange({
        currentFeePaise,
        currentPaidPaise,
        currentStartDate: prevMem.startDate,
        currentEndDate: prevMem.endDate,
        newPlanPricePaise,
        asOfDate: todayStr,
      });

      const totalBalanceBeforePayment = proRata.newBalanceDuePaise + currentBalancePaise;
      if (paidAmountPaise > totalBalanceBeforePayment && totalBalanceBeforePayment > 0) {
        return NextResponse.json(
          { success: false, error: "Payment amount cannot exceed adjusted balance due." },
          { status: 400 }
        );
      }
      const nextBalanceDuePaise = Math.max(0, totalBalanceBeforePayment - paidAmountPaise);
      const totalPaidPaise = currentPaidPaise + paidAmountPaise;

      // Release previous seat if seat changed
      if (prevMem.seatId && prevMem.seatId !== seat.id) {
        const oldSeat = db.seats.find((s) => s.id === prevMem.seatId);
        if (oldSeat && oldSeat.status !== "BLOCKED") {
          oldSeat.status = "AVAILABLE";
          oldSeat.currentStudentId = undefined;
          oldSeat.currentStudentName = undefined;
          oldSeat.currentStudentPhone = undefined;
          oldSeat.currentShiftId = undefined;
          oldSeat.expiryDate = undefined;
          oldSeat.balanceDue = 0;
          oldSeat.balanceDuePaise = 0;
        }
      }

      const pastEntry: PastMembership = {
        id: prevMem.id,
        planName: prevMem.planName,
        shiftName: prevMem.shiftName,
        seatCode: prevMem.seatCode,
        period: `${prevMem.startDate} – ${todayStr}`,
        fee: prevMem.fee,
        feePaise: currentFeePaise,
        status: "COMPLETED",
      };
      student.pastMemberships = [...(student.pastMemberships || []), pastEntry];

      const newMembershipId = `mem-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
      const updatedMembership: ActiveMembership = {
        id: newMembershipId,
        planId: plan.id,
        planName: plan.name,
        shiftId: shift.id,
        shiftName: shift.name,
        seatId: seat.id,
        seatCode: seat.seatCode,
        startDate: todayStr,
        endDate: newEndDate,
        fee: paiseToRupees(newPlanPricePaise),
        feePaise: newPlanPricePaise,
        paidAmount: paiseToRupees(totalPaidPaise),
        paidAmountPaise: totalPaidPaise,
        balanceDue: paiseToRupees(nextBalanceDuePaise),
        balanceDuePaise: nextBalanceDuePaise,
        status: "ACTIVE",
        studentId: student.id,
        studentName: student.fullName,
      };
      student.activeMembership = updatedMembership;
      student.status = nextBalanceDuePaise > 0 ? "EXPIRING" : "ACTIVE";
      db.memberships = [updatedMembership, ...(db.memberships || [])];

      seat.status = "OCCUPIED";
      seat.currentStudentId = student.id;
      seat.currentStudentName = student.fullName;
      seat.currentStudentPhone = student.phone;
      seat.currentShiftId = shift.id;
      seat.expiryDate = newEndDate;
      seat.balanceDue = paiseToRupees(nextBalanceDuePaise);
      seat.balanceDuePaise = nextBalanceDuePaise;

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
          balanceRemaining: paiseToRupees(nextBalanceDuePaise),
          balanceRemainingPaise: nextBalanceDuePaise,
          method,
          transactionType: "RENEWAL",
          date: new Date().toISOString(),
          planName: `${plan.name} (${shift.name})`,
          seatCode: seat.seatCode,
          notes: `Pro-rata plan change (unused credit ${paiseToRupees(proRata.unusedCreditPaise)})`,
        };
        db.payments = [receipt, ...(db.payments || [])];
      }

      appendAuditLog(db, {
        tenantId: effectiveTenantId,
        actorId: context.userId,
        actorName: context.userName,
        actorRole: context.role,
        action: "PLAN_CHANGE",
        entityType: "MEMBERSHIP",
        entityId: newMembershipId,
        details: `Changed plan for ${student.fullName}: ${prevMem.planName} (${prevMem.shiftName}) -> ${plan.name} (${shift.name}) on ${seat.seatCode}`,
        beforeState: {
          planName: prevMem.planName,
          shiftName: prevMem.shiftName,
          seatCode: prevMem.seatCode,
        },
        afterState: {
          planName: plan.name,
          shiftName: shift.name,
          seatCode: seat.seatCode,
          unusedCreditPaise: proRata.unusedCreditPaise,
          nextBalanceDuePaise,
        },
      });

      const responseBody = {
        success: true,
        membership: updatedMembership,
        proRata,
        receipt,
        message: `Updated pass for ${student.fullName} to ${plan.name} (${shift.name}).`,
      };
      recordDbIdempotency(
        db,
        context.tenantId,
        "MEMBERSHIP_CHANGE_PLAN",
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
          error: err instanceof Error ? err.message : "Failed to change plan.",
        },
        { status: 500 }
      );
    }
  });
}
