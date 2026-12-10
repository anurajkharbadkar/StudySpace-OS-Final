import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest } from "@/lib/auth";
import { getTenantExtensionMeta, setTenantExtensionMeta } from "@/lib/domain/tenant-meta";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const url = new URL(request.url);
  const tenantId = url.searchParams.get("tenantId") || auth.context.tenantId;
  const db = await getDatabase();
  const meta = getTenantExtensionMeta(db, tenantId);
  return NextResponse.json({
    success: true,
    tenantId,
    featureFlags: meta.featureFlags || {},
  });
}

export async function POST(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  if (sec.canonicalRole !== "PLATFORM_ADMIN") {
    return NextResponse.json(
      { success: false, error: "Forbidden: Platform Admin access required." },
      { status: 403 }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      tenantId?: string;
      featureFlags?: Record<string, boolean>;
      supportAccessReason?: string;
    } | null;

    const targetTenantId = body?.tenantId?.trim() || sec.tenantId;
    const db = await getDatabase();

    if (body?.featureFlags) {
      setTenantExtensionMeta(db, targetTenantId, (prev) => ({
        ...prev,
        featureFlags: { ...(prev.featureFlags || {}), ...body.featureFlags },
      }));
    }

    appendAuditLog(db, {
      tenantId: targetTenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: targetTenantId,
      details: body?.supportAccessReason
        ? `Platform Admin support access (${body.supportAccessReason})`
        : `Updated SaaS feature flags for ${targetTenantId}`,
    });
    await saveDatabase(db);
    const meta = getTenantExtensionMeta(db, targetTenantId);
    return NextResponse.json({ success: true, featureFlags: meta.featureFlags || {} });
  });
}
