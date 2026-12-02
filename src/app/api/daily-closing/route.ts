import { NextResponse } from "next/server";
import crypto from "crypto";
import {
  getDatabase,
  getTenantDatabase,
  saveDatabase,
  logAuditEvent,
  extractIdempotencyKey,
  findIdempotencyRecord,
  upsertIdempotencyRecord,
} from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  getSecurityContext,
  verifyActiveSession,
  contextHasPermission,
  verifyOwnerOverrideGrant,
} from "@/lib/auth";
import {
  computeSystemCashBreakdownPaise,
  evaluateDailyClosing,
} from "@/lib/domain/daily-closing";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import { paiseToRupees } from "@/lib/money";
import type { CashDenominations, DailyClosing } from "@/types";

function getIstTodayDate(): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

function isValidIsoCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return (
    probe.getUTCFullYear() === y &&
    probe.getUTCMonth() === m - 1 &&
    probe.getUTCDate() === d
  );
}

export async function GET(request: Request) {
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

    const url = new URL(request.url);
    const dateParam = url.searchParams.get("date");
    const targetDate = dateParam && dateParam.trim() ? dateParam.trim() : getIstTodayDate();

    if (!isValidIsoCalendarDate(targetDate)) {
      return NextResponse.json(
        { success: false, error: `Invalid date "${targetDate}": expected valid YYYY-MM-DD.` },
        { status: 400 }
      );
    }

    const db = await getTenantDatabase(context.tenantId);
    const dailyClosings = db.dailyClosings || [];
    const closingForDate = dailyClosings.find((c) => c.date === targetDate) || null;
    const alreadyClosed = closingForDate !== null;
    const blindMode = !contextHasPermission(context, "DAILY_CASH_TOTAL_VIEW");

    const expectedSummary =
      blindMode && !alreadyClosed
        ? null
        : computeSystemCashBreakdownPaise(db.payments, context.tenantId, targetDate);

    return NextResponse.json({
      success: true,
      tenantId: context.tenantId,
      date: targetDate,
      dailyClosings,
      alreadyClosed,
      closingForDate,
      blindMode,
      expectedSummary,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to fetch daily closings",
      },
      { status: 500 }
    );
  }
}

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

      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body !== "object") {
        return NextResponse.json(
          { success: false, error: "Invalid JSON request body" },
          { status: 400 }
        );
      }

      const idempotencyKey = extractIdempotencyKey(request, body);
      const db = await getDatabase();

      if (idempotencyKey) {
        const cached = findIdempotencyRecord(
          db,
          context.tenantId,
          "DAILY_CLOSING",
          idempotencyKey
        );
        if (cached) {
          return NextResponse.json(cached.responseBody, { status: cached.statusCode });
        }
      }

      const rawDate = typeof body.date === "string" ? body.date.trim() : "";
      const targetDate = rawDate || getIstTodayDate();

      if (!isValidIsoCalendarDate(targetDate)) {
        return NextResponse.json(
          { success: false, error: `Invalid date "${targetDate}": expected valid YYYY-MM-DD.` },
          { status: 400 }
        );
      }

      const existingClosing = (db.dailyClosings || []).find(
        (c) => (c.tenantId || "tenant-apex") === context.tenantId && c.date === targetDate
      );
      if (existingClosing) {
        return NextResponse.json(
          {
            success: false,
            error: `Daily closing already committed for ${targetDate}. Closing records are immutable.`,
            existingClosing,
          },
          { status: 409 }
        );
      }

      let evaluation;
      try {
        evaluation = evaluateDailyClosing({
          payments: db.payments,
          tenantId: context.tenantId,
          date: targetDate,
          denominations: body.denominations as CashDenominations,
          reason: typeof body.reason === "string" ? body.reason : undefined,
        });
      } catch (err: unknown) {
        return NextResponse.json(
          {
            success: false,
            error: err instanceof Error ? err.message : "Invalid daily closing payload",
          },
          { status: 400 }
        );
      }

      if (evaluation.variancePaise !== 0 && !context.isOwnerOrAdmin) {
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
              error:
                override.error ||
                "Owner Security PIN authorization required for cash variance override.",
            },
            { status: 403 }
          );
        }
      }

      const nowIso = new Date().toISOString();
      const closing: DailyClosing = {
        id: `dc-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
        tenantId: context.tenantId,
        date: targetDate,
        systemCash: paiseToRupees(evaluation.breakdown.systemCashPaise),
        systemCashPaise: evaluation.breakdown.systemCashPaise,
        countedCash: paiseToRupees(evaluation.countedCashPaise),
        countedCashPaise: evaluation.countedCashPaise,
        variance: paiseToRupees(evaluation.variancePaise),
        variancePaise: evaluation.variancePaise,
        denominations: evaluation.denominations,
        cashAdmissionsPaise: evaluation.breakdown.cashAdmissionsPaise,
        cashDuesPaise: evaluation.breakdown.cashDuesPaise,
        cashRefundsPaise: evaluation.breakdown.cashRefundsPaise,
        reason: evaluation.reason,
        closedBy: context.userName,
        closedByUserId: context.userId,
        closedByRole: context.role,
        timestamp: nowIso,
        createdAt: nowIso,
        idempotencyKey: idempotencyKey || undefined,
        status: evaluation.status,
      };

      db.dailyClosings = [closing, ...(db.dailyClosings || [])];

      const responseBody: Record<string, unknown> = {
        success: true,
        closing,
      };

      if (idempotencyKey) {
        upsertIdempotencyRecord(db, {
          key: idempotencyKey,
          tenantId: context.tenantId,
          scope: "DAILY_CLOSING",
          statusCode: 201,
          responseBody,
        });
      }

      await saveDatabase(db);

      await logAuditEvent({
        tenantId: context.tenantId,
        actorId: context.userId,
        actorName: context.userName,
        actorRole: context.role,
        action: "DAILY_CLOSING_COMMITTED",
        entityType: "DAILY_CLOSING",
        entityId: closing.id,
        details: `Daily closing committed for ${targetDate}: counted ₹${closing.countedCash} vs system ₹${closing.systemCash} (${closing.status})`,
        beforeState: { date: targetDate, status: "OPEN" },
        afterState: {
          closingId: closing.id,
          systemCashPaise: closing.systemCashPaise,
          countedCashPaise: closing.countedCashPaise,
          variancePaise: closing.variancePaise,
          status: closing.status,
        },
        reason: closing.reason,
      });

      return NextResponse.json(responseBody, { status: 201 });
    } catch (error: unknown) {
      return NextResponse.json(
        {
          success: false,
          error: error instanceof Error ? error.message : "Failed to commit daily closing",
        },
        { status: 500 }
      );
    }
  });
}
