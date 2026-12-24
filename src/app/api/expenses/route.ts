import { NextResponse } from "next/server";
import crypto from "crypto";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { rupeesToPaise, paiseToRupees } from "@/lib/money";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest } from "@/lib/auth";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import type { Expense, ExpenseCategory } from "@/types";

const VALID_CATEGORIES: ExpenseCategory[] = [
  "RENT",
  "ELECTRICITY",
  "INTERNET",
  "MAINTENANCE",
  "REFRESHMENTS",
  "STAFF",
  "OTHER",
];

export async function GET(request: Request) {
  try {
    const auth = await authorizeRequest(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }
    const context = auth.context;

    const db = await getDatabase();
    const modBlocked = requireModuleEnabled(db, context.tenantId, "expenses");
    if (modBlocked) return modBlocked;

    const expenses = (db.expenses || []).filter(
      (e) => (e.tenantId || "tenant-apex") === context.tenantId
    );

    return NextResponse.json({
      success: true,
      tenantId: context.tenantId,
      expenses,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Failed to fetch expenses",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    try {
      const auth = await authorizeRequest(request, "EXPENSE_CREATE");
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

      const { category, description, reference, date } = body;

      if (
        !category ||
        typeof category !== "string" ||
        !VALID_CATEGORIES.includes(category as ExpenseCategory)
      ) {
        return NextResponse.json(
          {
            success: false,
            error: `Invalid category. Must be one of: ${VALID_CATEGORIES.join(", ")}`,
          },
          { status: 400 }
        );
      }

      if (!description || typeof description !== "string" || description.trim().length < 3) {
        return NextResponse.json(
          { success: false, error: "A valid description is required (min 3 chars)" },
          { status: 400 }
        );
      }

      let amountPaise = 0;
      if (typeof body.amountPaise === "number" && body.amountPaise > 0) {
        amountPaise = Math.round(body.amountPaise);
      } else if (typeof body.amount === "number" && body.amount > 0) {
        amountPaise = rupeesToPaise(body.amount);
      } else {
        return NextResponse.json(
          { success: false, error: "A positive expense amount is required" },
          { status: 400 }
        );
      }

      const db = await getDatabase();
      const modBlocked = requireModuleEnabled(db, context.tenantId, "expenses");
      if (modBlocked) return modBlocked;

      const expenseDate =
        typeof date === "string" && date.trim()
          ? date.trim()
          : new Date().toISOString().split("T")[0];

      const newExpense: Expense = {
        id: `exp-${crypto.randomUUID()}`,
        tenantId: context.tenantId,
        category: category as ExpenseCategory,
        amount: paiseToRupees(amountPaise),
        amountPaise,
        date: expenseDate,
        reference: reference ? String(reference).trim() : undefined,
        description: description.trim(),
        recordedBy: context.userName,
      };

      if (!db.expenses) db.expenses = [];
      db.expenses.unshift(newExpense);

      appendAuditLog(db, {
        tenantId: context.tenantId,
        actorId: context.userId,
        actorName: context.userName,
        actorRole: context.role,
        action: "EXPENSE_RECORD",
        entityType: "EXPENSE",
        entityId: newExpense.id,
        details: `Recorded ₹${newExpense.amount} under ${category} (${description.trim()})`,
        beforeState: { expenseCount: db.expenses.length - 1 },
        afterState: {
          expenseId: newExpense.id,
          category: newExpense.category,
          amountPaise: newExpense.amountPaise,
        },
        reason: description.trim(),
      });

      await saveDatabase(db);

      return NextResponse.json({
        success: true,
        message: "Expense recorded successfully",
        expense: newExpense,
      });
    } catch (err: unknown) {
      return NextResponse.json(
        {
          success: false,
          error: err instanceof Error ? err.message : "Failed to record expense",
        },
        { status: 500 }
      );
    }
  });
}
