import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest } from "@/lib/auth";
import { getTenantExtensionMeta, setTenantExtensionMeta } from "@/lib/domain/tenant-meta";

const MESSAGE_UNIT_COST_PAISE = 100; // ₹1.00 per automated WhatsApp Business message

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const db = await getDatabase();
  const meta = getTenantExtensionMeta(db, auth.context.tenantId);
  return NextResponse.json({
    success: true,
    creditWalletPaise: meta.creditWalletPaise ?? 50000, // default ₹500 starter credits
  });
}

export async function POST(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      action?: "TOPUP" | "DISPATCH";
      amountPaise?: number;
      studentIds?: string[];
      channel?: "WHATSAPP_API" | "PUSH";
      templateKey?: string;
    } | null;

    const db = await getDatabase();
    const meta = getTenantExtensionMeta(db, sec.tenantId);
    const currentBalance = meta.creditWalletPaise ?? 50000;

    if (body?.action === "TOPUP") {
      const add = Math.max(0, Math.round(body.amountPaise ?? 0));
      if (add <= 0) {
        return NextResponse.json({ success: false, error: "Positive top-up amountPaise required." }, { status: 400 });
      }
      const next = currentBalance + add;
      setTenantExtensionMeta(db, sec.tenantId, (prev) => ({ ...prev, creditWalletPaise: next }));
      await saveDatabase(db);
      return NextResponse.json({ success: true, creditWalletPaise: next });
    }

    const ids = Array.isArray(body?.studentIds) ? body!.studentIds : [];
    const channel = body?.channel === "PUSH" ? "PUSH" : "WHATSAPP_API";
    const costPaise = channel === "WHATSAPP_API" ? ids.length * MESSAGE_UNIT_COST_PAISE : 0;

    if (costPaise > currentBalance) {
      return NextResponse.json(
        { success: false, error: "Insufficient messaging wallet credits." },
        { status: 402 }
      );
    }

    const nextBalance = currentBalance - costPaise;
    setTenantExtensionMeta(db, sec.tenantId, (prev) => ({
      ...prev,
      creditWalletPaise: nextBalance,
    }));
    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "WHATSAPP_REMINDER",
      entityType: "TENANT",
      entityId: sec.tenantId,
      details: `Dispatched ${ids.length} automated ${channel} message(s) (${body?.templateKey || "REMINDER"})`,
    });
    await saveDatabase(db);

    return NextResponse.json({
      success: true,
      dispatchedCount: ids.length,
      costPaise,
      creditWalletPaise: nextBalance,
    });
  });
}
