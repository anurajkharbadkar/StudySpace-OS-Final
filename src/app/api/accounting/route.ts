import { NextResponse } from "next/server";
import crypto from "crypto";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest } from "@/lib/auth";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import { getTenantExtensionMeta, setTenantExtensionMeta } from "@/lib/domain/tenant-meta";
import { rupeesToPaise } from "@/lib/money";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request, "REPORTS_FINANCIAL_VIEW");
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const db = await getDatabase();
  const modBlocked = requireModuleEnabled(db, auth.context.tenantId, "financeControls");
  if (modBlocked) return modBlocked;
  const meta = getTenantExtensionMeta(db, auth.context.tenantId);
  return NextResponse.json({
    success: true,
    periodLockDate: meta.periodLockDate || null,
    settlements: meta.settlements || [],
    cashHandovers: meta.cashHandovers || [],
  });
}

export async function POST(request: Request) {
  const auth = await authorizeRequest(request, "SETTINGS_MODIFY");
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      action?: "LOCK_PERIOD" | "SETTLE_BANK" | "CASH_HANDOVER";
      lockDate?: string;
      date?: string;
      method?: "UPI" | "CARD" | "BANK_TRANSFER";
      amountPaise?: number;
      amount?: number;
      utrNumber?: string;
      fromStaff?: string;
      toOwner?: string;
      notes?: string;
    } | null;

    const db = await getDatabase();
    const modBlocked = requireModuleEnabled(db, sec.tenantId, "financeControls");
    if (modBlocked) return modBlocked;

    if (body?.action === "LOCK_PERIOD") {
      const lockDate = (body.lockDate || "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(lockDate)) {
        return NextResponse.json(
          { success: false, error: "Valid lockDate (YYYY-MM-DD) is required." },
          { status: 400 }
        );
      }
      setTenantExtensionMeta(db, sec.tenantId, (prev) => ({
        ...prev,
        periodLockDate: lockDate,
      }));
      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "SETTINGS_UPDATE",
        entityType: "TENANT",
        entityId: sec.tenantId,
        details: `Locked accounting period through ${lockDate}`,
      });
      await saveDatabase(db);
      return NextResponse.json({ success: true, periodLockDate: lockDate });
    }

    if (body?.action === "SETTLE_BANK") {
      const amountPaise =
        typeof body.amountPaise === "number"
          ? Math.round(body.amountPaise)
          : rupeesToPaise(body.amount || 0);
      if (amountPaise <= 0 || !body.utrNumber?.trim()) {
        return NextResponse.json(
          { success: false, error: "Positive amount and utrNumber are required." },
          { status: 400 }
        );
      }
      const entry = {
        id: `settle-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
        date: body.date || new Date().toISOString().slice(0, 10),
        method: body.method || ("UPI" as const),
        amountPaise,
        utrNumber: body.utrNumber.trim().toUpperCase(),
        reconciledBy: sec.userName,
        reconciledAt: new Date().toISOString(),
      };
      setTenantExtensionMeta(db, sec.tenantId, (prev) => ({
        ...prev,
        settlements: [entry, ...(prev.settlements || [])],
      }));
      await saveDatabase(db);
      return NextResponse.json({ success: true, settlement: entry }, { status: 201 });
    }

    if (body?.action === "CASH_HANDOVER") {
      const amountPaise =
        typeof body.amountPaise === "number"
          ? Math.round(body.amountPaise)
          : rupeesToPaise(body.amount || 0);
      if (amountPaise <= 0) {
        return NextResponse.json({ success: false, error: "Positive amount required." }, { status: 400 });
      }
      const handover = {
        id: `hand-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
        date: body.date || new Date().toISOString().slice(0, 10),
        amountPaise,
        fromStaff: body.fromStaff || sec.userName,
        toOwner: body.toOwner || "Owner",
        notes: body.notes,
        createdAt: new Date().toISOString(),
      };
      setTenantExtensionMeta(db, sec.tenantId, (prev) => ({
        ...prev,
        cashHandovers: [handover, ...(prev.cashHandovers || [])],
      }));
      await saveDatabase(db);
      return NextResponse.json({ success: true, handover }, { status: 201 });
    }

    return NextResponse.json({ success: false, error: "Unsupported accounting action." }, { status: 400 });
  });
}
