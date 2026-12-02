import { NextResponse } from "next/server";
import { getSecurityContext } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";

export async function GET(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json(
      { error: sec.authError ?? "Unauthorized" },
      { status: 401 }
    );
  }

  if (!hasPermission(sec.canonicalRole, "AUDIT_VIEW")) {
    return NextResponse.json(
      { error: "Forbidden: insufficient role permissions to view audit logs." },
      { status: 403 }
    );
  }

  const db = await getDatabase();
  const url = new URL(request.url);
  const entityName = url.searchParams.get("entityName")?.trim();
  const limit = Math.min(
    200,
    Math.max(1, Number(url.searchParams.get("limit") || "50"))
  );

  const logs = (db.auditLogs ?? [])
    .filter((log) => log.tenantId === sec.tenantId)
    .filter((log) => !entityName || log.entityType === entityName)
    .slice(0, limit);

  return NextResponse.json({
    tenantId: sec.tenantId,
    count: logs.length,
    logs,
  });
}
