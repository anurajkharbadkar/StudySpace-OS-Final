import { NextResponse } from "next/server";
import crypto from "crypto";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest, assertTenantIsolation } from "@/lib/auth";
import { allocateReceiptNumberInDb } from "@/lib/domain/receipt-sequence";
import {
  precheckRouteIdempotency,
  recordDbIdempotency,
  replayDbIdempotency,
} from "@/lib/db/idempotency";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import { paiseToRupees, rupeesToPaise } from "@/lib/money";
import type { PastMembership, PaymentMethod, PaymentTransaction } from "@/types";

function getIstTodayDate(): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

/**
 * POST /api/memberships/cancel
 * Cancels an active/paused pass early, releases the seat, records optional refund, and logs audit history.
 * Requires REFUND_ISSUE (Owner & Manager; Front desk is blocked).
 */
export async function POST(request: Request) {
  return withRouteMutex(async () => {
    try {
      const auth = await authorizeRequest(request, "REFUND_ISSUE");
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
        "MEMBERSHIP_CANCEL"
      );
      if (idem.replay) return idem.replay;

      const studentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      const refundAmountPaise =
        typeof body.refundAmountPaise === "number"
          ? Math.round(body.refundAmountPaise)
          : typeof body.refundAmount === "number"
          ? rupeesToPaise(body.refundAmount)
          : 0;

      if (!studentId || reason.length < 3) {
        return NextResponse.json(
          { success: false, error: "studentId and a cancellation reason (min 3 chars) are required." },
          { status: 400 }
        );
      }
      if (refundAmountPaise < 0) {
        return NextResponse.json(
          { success: false, error: "Refund amount cannot be negative." },
          { status: 400 }
        );
      }

      const db = await getDatabase();
      const dbReplay = replayDbIdempotency(
        db,
        context.tenantId,
        "MEMBERSHIP_CANCEL",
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

      const mem = student.activeMembership;
      const paidPaise = mem.paidAmountPaise ?? rupeesToPaise(mem.paidAmount || 0);
      const depositPaise = student.depositPaise ?? rupeesToPaise(student.deposit || 0);
      if (refundAmountPaise > paidPaise + depositPaise) {
        return NextResponse.json(
          {
            success: false,
            error: "Refund amount cannot exceed total fee paid plus security deposit.",
          },
          { status: 400 }
        );
      }

      const todayStr = getIstTodayDate();
      const pastEntry: PastMembership = {
        id: mem.id,
        planName: mem.planName,
        shiftName: mem.shiftName,
        seatCode: mem.seatCode,
        period: `${mem.startDate} – ${todayStr}`,
        fee: mem.fee,
        feePaise: mem.feePaise ?? rupeesToPaise(mem.fee),
        status: "CANCELLED",
      };
      student.pastMemberships = [...(student.pastMemberships || []), pastEntry];
      student.activeMembership = undefined;
      student.status = "EXITED";
      if (refundAmountPaise > paidPaise) {
        const depositUsed = refundAmountPaise - paidPaise;
        student.depositPaise = Math.max(0, depositPaise - depositUsed);
        student.deposit = paiseToRupees(student.depositPaise);
      }

      db.memberships = (db.memberships || []).filter((m) => m.id !== mem.id);

      // Release seat
      for (const seat of db.seats || []) {
        if (
          (seat.tenantId || "tenant-apex") === effectiveTenantId &&
          (seat.id === mem.seatId || seat.currentStudentId === student.id)
        ) {
          if (seat.status !== "BLOCKED") {
            seat.status = "AVAILABLE";
            seat.currentStudentId = undefined;
            seat.currentStudentName = undefined;
            seat.currentStudentPhone = undefined;
            seat.currentShiftId = undefined;
            seat.expiryDate = undefined;
            seat.balanceDue = 0;
            seat.balanceDuePaise = 0;
          }
        }
      }

      let refundPayment: PaymentTransaction | null = null;
      if (refundAmountPaise > 0) {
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
            : "CASH";

        refundPayment = {
          id: `pay-ref-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
          tenantId: effectiveTenantId,
          receiptNo,
          studentId: student.id,
          studentName: student.fullName,
          studentPhone: student.phone,
          amount: -paiseToRupees(refundAmountPaise),
          amountPaise: -refundAmountPaise,
          balanceRemaining: 0,
          balanceRemainingPaise: 0,
          method,
          transactionType: "REFUND",
          date: new Date().toISOString(),
          planName: `Cancellation Refund (${mem.planName})`,
          seatCode: mem.seatCode,
          notes: reason,
        };
        db.payments = [refundPayment, ...(db.payments || [])];
      }

      appendAuditLog(db, {
        tenantId: effectiveTenantId,
        actorId: context.userId,
        actorName: context.userName,
        actorRole: context.role,
        action: "MEMBERSHIP_CANCEL",
        entityType: "MEMBERSHIP",
        entityId: mem.id,
        details: `Cancelled pass for ${student.fullName} (${mem.planName} / ${mem.seatCode}). Refund: ${paiseToRupees(refundAmountPaise)}. Reason: ${reason}`,
        beforeState: {
          status: mem.status,
          seatCode: mem.seatCode,
          paidPaise,
        },
        afterState: {
          status: "CANCELLED",
          refundAmountPaise,
        },
        reason,
      });

      const responseBody = {
        success: true,
        refundPayment,
        message: `Cancelled membership for ${student.fullName}. Seat ${mem.seatCode} released.`,
      };
      recordDbIdempotency(
        db,
        context.tenantId,
        "MEMBERSHIP_CANCEL",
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
          error: err instanceof Error ? err.message : "Failed to cancel membership.",
        },
        { status: 500 }
      );
    }
  });
}
