import { NextResponse } from "next/server";
import crypto from "crypto";
import {
  getDatabase,
  saveDatabase,
  logAuditEvent,
  extractIdempotencyKey,
  findIdempotencyRecord,
  upsertIdempotencyRecord,
} from "@/lib/db";
import { getFastPostgresIdempotentResponse } from "@/lib/db/idempotency";
import { rupeesToPaise, paiseToRupees } from "@/lib/money";
import { generateReceiptNumber } from "@/lib/domain/receipt-sequence";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  getSecurityContext,
  verifyActiveSession,
  assertTenantIsolation,
  contextHasPermission,
  verifyOwnerOverrideGrant,
} from "@/lib/auth";
import type { PaymentTransaction, PaymentMethod, PastMembership } from "@/types";

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    try {
      const context = getSecurityContext(request);
      if (!context.isAuthorized) {
        return NextResponse.json(
          { success: false, error: context.authError || "Access Denied: Invalid user role." },
          { status: 403 }
        );
      }
      const active = await verifyActiveSession(context);
      if (!active.active) {
        return NextResponse.json(
          { success: false, error: active.error || "Session revoked" },
          { status: 401 }
        );
      }

      if (!contextHasPermission(context, "REFUND_ISSUE")) {
        return NextResponse.json(
          {
            success: false,
            error: `Forbidden: Role '${context.role}' is not permitted to issue deposit refunds.`,
          },
          { status: 403 }
        );
      }

      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body !== "object") {
        return NextResponse.json(
          { success: false, error: "Invalid JSON request body" },
          { status: 400 }
        );
      }

      if (!context.isOwnerOrAdmin) {
        const override = await verifyOwnerOverrideGrant(context, {
          overrideToken:
            typeof body.ownerOverrideToken === "string" ? body.ownerOverrideToken : undefined,
          ownerPin: typeof body.ownerPin === "string" ? body.ownerPin : undefined,
        });
        if (override.configured && !override.granted) {
          return NextResponse.json(
            {
              success: false,
              requiresOwnerPin: true,
              error: override.error || "Owner Security PIN authorization required for refund.",
            },
            { status: 403 }
          );
        }
      }

      const idempotencyKey = extractIdempotencyKey(request, body);
      if (idempotencyKey) {
        const fastCached = await getFastPostgresIdempotentResponse(
          context.tenantId,
          "REFUND",
          idempotencyKey
        );
        if (fastCached) {
          return NextResponse.json(fastCached.responseBody, { status: fastCached.statusCode });
        }
      }
      const db = await getDatabase();

      if (idempotencyKey) {
        const cached = findIdempotencyRecord(db, context.tenantId, "REFUND", idempotencyKey);
        if (cached) {
          return NextResponse.json(cached.responseBody, { status: cached.statusCode });
        }
      }

      const { studentId, reason, method = "CASH", refId, vacateSeat = true } = body;

      if (!studentId || typeof studentId !== "string") {
        return NextResponse.json(
          { success: false, error: "studentId is required and must be a string." },
          { status: 400 }
        );
      }

      const student = db.students.find((s) => s.id === studentId.trim());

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

      const currentDepositPaise = student.depositPaise ?? rupeesToPaise(student.deposit || 0);
      if (currentDepositPaise <= 0) {
        return NextResponse.json(
          { success: false, error: "Student does not have any refundable deposit balance." },
          { status: 400 }
        );
      }

      let requestedRefundPaise: number;
      if (typeof body.refundAmountPaise === "number") {
        requestedRefundPaise = Math.round(body.refundAmountPaise);
      } else if (typeof body.refundAmount === "number") {
        requestedRefundPaise = rupeesToPaise(body.refundAmount);
      } else {
        requestedRefundPaise = currentDepositPaise;
      }

      if (requestedRefundPaise <= 0) {
        return NextResponse.json(
          { success: false, error: "Refund amount must be greater than zero." },
          { status: 400 }
        );
      }

      if (requestedRefundPaise > currentDepositPaise) {
        return NextResponse.json(
          {
            success: false,
            error: `Refund amount (${requestedRefundPaise} paise) exceeds available deposit (${currentDepositPaise} paise).`,
          },
          { status: 400 }
        );
      }

      const validMethods: PaymentMethod[] = ["CASH", "UPI", "CARD", "BANK_TRANSFER"];
      if (
        method &&
        (typeof method !== "string" || !validMethods.includes(method as PaymentMethod))
      ) {
        return NextResponse.json(
          { success: false, error: `Invalid payment method: ${String(method)}` },
          { status: 400 }
        );
      }

      const beforeState: Record<string, unknown> = {
        studentStatus: student.status,
        depositPaise: currentDepositPaise,
        seatId: student.activeMembership?.seatId ?? null,
        seatCode: student.activeMembership?.seatCode ?? null,
      };

      let seatReleased = false;
      let releasedSeatCode: string | undefined;
      let releasedLockerCode: string | undefined;

      if (vacateSeat) {
        if (student.activeMembership?.seatId) {
          const seat = db.seats.find((s) => s.id === student.activeMembership?.seatId);
          if (seat) {
            seat.status = "AVAILABLE";
            seat.currentStudentId = undefined;
            seat.currentStudentName = undefined;
            seat.currentStudentPhone = undefined;
            seat.currentShiftId = undefined;
            seat.expiryDate = undefined;
            seat.balanceDuePaise = 0;
            seat.balanceDue = 0;
            seatReleased = true;
            releasedSeatCode = seat.seatCode;
          }
        }

        if (student.activeMembership) {
          const pastMem: PastMembership = {
            id: student.activeMembership.id,
            planName: student.activeMembership.planName,
            shiftName: student.activeMembership.shiftName,
            seatCode: student.activeMembership.seatCode,
            period: `${student.activeMembership.startDate} – ${student.activeMembership.endDate}`,
            feePaise:
              student.activeMembership.feePaise ?? rupeesToPaise(student.activeMembership.fee),
            fee: student.activeMembership.fee,
            status: "COMPLETED",
          };
          student.pastMemberships = [...(student.pastMemberships || []), pastMem];
          student.activeMembership = undefined;
        }

        db.activeSessions = (db.activeSessions || []).filter(
          (s) => !(s.studentId === student.id && (s.tenantId || "tenant-apex") === effectiveTenantId)
        );
        student.status = "INACTIVE";

        const forfeitLostKey = body.forfeitForLostKey === true;
        db.lockers = (db.lockers || []).map((l) => {
          if (l.tenantId === effectiveTenantId && l.assignedStudentId === student.id) {
            releasedLockerCode = l.lockerCode;
            return {
              ...l,
              status: forfeitLostKey ? ("MAINTENANCE" as const) : ("AVAILABLE" as const),
              keyStatus: forfeitLostKey ? ("LOST" as const) : ("AT_DESK" as const),
              assignedStudentId: undefined,
              assignedStudentName: undefined,
              assignedAt: undefined,
            };
          }
          return l;
        });
      }

      const remainingDepositPaise = Math.max(0, currentDepositPaise - requestedRefundPaise);
      student.depositPaise = remainingDepositPaise;
      student.deposit = paiseToRupees(remainingDepositPaise);

      const tenantRecord = (db.tenants || []).find((t) => t.id === effectiveTenantId);
      const receiptPrefix =
        tenantRecord?.receiptPrefix || tenantRecord?.code || "LIB";
      const receiptNo = await generateReceiptNumber(receiptPrefix);

      const latestAfterSeq = await getDatabase();
      db.counters = latestAfterSeq.counters;

      const originalPaymentId =
        typeof body.originalPaymentId === "string" && body.originalPaymentId.trim()
          ? body.originalPaymentId.trim()
          : db.payments.find(
              (p) =>
                p.studentId === student.id &&
                (p.tenantId || "tenant-apex") === effectiveTenantId &&
                (p.amountPaise ?? rupeesToPaise(p.amount || 0)) > 0
            )?.id;

      const reasonText =
        typeof reason === "string" && reason.trim()
          ? reason.trim()
          : "Security Deposit Refund & Seat Vacate";

      const refundPayment: PaymentTransaction = {
        id: `pay-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
        tenantId: effectiveTenantId,
        receiptNo,
        studentId: student.id,
        studentName: student.fullName,
        studentPhone: student.phone,
        amountPaise: -requestedRefundPaise,
        amount: -paiseToRupees(requestedRefundPaise),
        balanceRemainingPaise: 0,
        balanceRemaining: 0,
        method: (method as PaymentMethod) || "CASH",
        transactionType: "REFUND",
        originalPaymentId,
        idempotencyKey: idempotencyKey || undefined,
        refId:
          typeof refId === "string" && refId.trim()
            ? refId.trim()
            : `REFUND/${Date.now()}`,
        date: new Date().toISOString(),
        notes: reasonText,
        planName: "Security Deposit Refund",
        seatCode: releasedSeatCode || "FLEX",
      };

      db.students = db.students.map((s) => (s.id === student.id ? student : s));
      db.payments = [refundPayment, ...(db.payments || [])];
      const { recordDepositLedgerEntry } = await import("@/lib/domain/deposit-ledger");
      recordDepositLedgerEntry(db, {
        tenantId: effectiveTenantId,
        studentId: student.id,
        type: "REFUNDED",
        amountPaise: requestedRefundPaise,
        balanceAfterPaise: remainingDepositPaise,
        method: (method as PaymentMethod) || "CASH",
        paymentId: refundPayment.id,
        reason: reasonText,
        recordedBy: context.userName,
      });

      const responseBody: Record<string, unknown> = {
        success: true,
        message: "Deposit refund processed and seat released successfully.",
        refundPayment,
        seatReleased,
        releasedSeatCode,
        ...(releasedLockerCode ? { releasedLockerCode } : {}),
        remainingDepositPaise,
      };

      if (idempotencyKey) {
        upsertIdempotencyRecord(db, {
          key: idempotencyKey,
          tenantId: effectiveTenantId,
          scope: "REFUND",
          statusCode: 200,
          responseBody,
        });
      }

      await saveDatabase(db);

      await logAuditEvent({
        tenantId: effectiveTenantId,
        actorId: context.userId,
        actorName: context.userName,
        actorRole: context.role,
        action: "REFUND",
        entityType: "PAYMENT",
        entityId: refundPayment.id,
        details: `Issued refund of ₹${paiseToRupees(requestedRefundPaise)} (${refundPayment.method}) to ${student.fullName}, Receipt ${receiptNo}`,
        beforeState,
        afterState: {
          refundPaymentId: refundPayment.id,
          receiptNo,
          refundAmountPaise: requestedRefundPaise,
          remainingDepositPaise,
          seatReleased,
          releasedSeatCode: releasedSeatCode ?? null,
          originalPaymentId: originalPaymentId ?? null,
        },
        reason: reasonText,
      });

      return NextResponse.json(responseBody, { status: 200 });
    } catch (error: unknown) {
      return NextResponse.json(
        {
          success: false,
          error: error instanceof Error ? error.message : "Failed to process refund",
        },
        { status: 500 }
      );
    }
  });
}
