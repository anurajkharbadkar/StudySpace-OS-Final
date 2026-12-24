import { NextResponse } from "next/server";
import crypto from "crypto";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest } from "@/lib/auth";
import { getTenantExtensionMeta, setTenantExtensionMeta } from "@/lib/domain/tenant-meta";
import { requireModuleEnabled } from "@/lib/domain/module-guard";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const db = await getDatabase();
  const modBlocked = requireModuleEnabled(db, auth.context.tenantId, "helpdesk");
  if (modBlocked) return modBlocked;
  const meta = getTenantExtensionMeta(db, auth.context.tenantId);
  return NextResponse.json({ success: true, tickets: meta.helpdeskTickets || [] });
}

export async function POST(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      action?: "CREATE" | "UPDATE_STATUS";
      ticketId?: string;
      status?: "OPEN" | "IN_PROGRESS" | "RESOLVED";
      studentId?: string;
      studentName?: string;
      category?: string;
      subject?: string;
    } | null;

    const db = await getDatabase();
    const modBlocked = requireModuleEnabled(db, sec.tenantId, "helpdesk");
    if (modBlocked) return modBlocked;

    if (body?.action === "UPDATE_STATUS" && body.ticketId && body.status) {
      setTenantExtensionMeta(db, sec.tenantId, (prev) => ({
        ...prev,
        helpdeskTickets: (prev.helpdeskTickets || []).map((t) =>
          t.id === body.ticketId ? { ...t, status: body.status! } : t
        ),
      }));
      await saveDatabase(db);
      return NextResponse.json({ success: true });
    }

    if (!body?.subject?.trim()) {
      return NextResponse.json({ success: false, error: "Ticket subject is required." }, { status: 400 });
    }

    const ticket = {
      id: `tkt-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
      studentId: body.studentId,
      studentName: body.studentName || sec.userName,
      category: body.category || "FACILITY",
      subject: body.subject.trim(),
      status: "OPEN" as const,
      createdAt: new Date().toISOString(),
    };

    setTenantExtensionMeta(db, sec.tenantId, (prev) => ({
      ...prev,
      helpdeskTickets: [ticket, ...(prev.helpdeskTickets || [])],
    }));
    await saveDatabase(db);
    return NextResponse.json({ success: true, ticket }, { status: 201 });
  });
}
