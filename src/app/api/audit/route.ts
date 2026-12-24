import { NextResponse } from "next/server";
import {
  getSecurityContext,
  verifyActiveSession,
  contextHasPermission,
} from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { isPostgresConfigured } from "@/lib/db/adapter";
import { getPrismaClient, withPrismaRetry } from "@/lib/db/prisma-tenant";
import type { AuditAction, AuditLog, UserRole } from "@/types";

export async function GET(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json(
      { error: sec.authError ?? "Unauthorized" },
      { status: 401 }
    );
  }
  const active = await verifyActiveSession(sec);
  if (!active.active) {
    return NextResponse.json(
      { error: active.error ?? "Session revoked" },
      { status: 401 }
    );
  }

  if (!contextHasPermission(sec, "AUDIT_VIEW")) {
    return NextResponse.json(
      { error: "Forbidden: insufficient role permissions to view audit logs." },
      { status: 403 }
    );
  }

  const url = new URL(request.url);
  const entityName = url.searchParams.get("entityName")?.trim();
  const limit = Math.min(
    200,
    Math.max(1, Number(url.searchParams.get("limit") || "50"))
  );

  if (
    !process.env.VITEST &&
    process.env.NODE_ENV !== "test" &&
    isPostgresConfigured()
  ) {
    const prisma = getPrismaClient();
    const rows = await withPrismaRetry(() =>
      prisma.auditLog.findMany({
        where: {
          tenantId: sec.tenantId,
          ...(entityName ? { entityName } : {}),
        },
        orderBy: { timestamp: "desc" },
        take: limit,
      })
    );
    const logs: AuditLog[] = rows.map((row) => {
      let details = row.reason || "";
      let reason: string | undefined;
      if (row.reason && row.reason.startsWith("{")) {
        try {
          const parsed = JSON.parse(row.reason) as { details?: string; reason?: string };
          details = parsed.details || "";
          reason = parsed.reason;
        } catch {
          // Keep raw string
        }
      }
      return {
        id: row.id,
        tenantId: row.tenantId,
        actorId: row.userId || "system",
        actorName: row.actorName,
        actorRole: (row.actorRole as UserRole) || "LIBRARY_OWNER",
        action: row.action as AuditAction,
        entityType: row.entityName as AuditLog["entityType"],
        entityId: row.entityId,
        timestamp:
          row.timestamp instanceof Date
            ? row.timestamp.toISOString()
            : String(row.timestamp),
        details,
        ...(reason ? { reason } : {}),
      };
    });
    return NextResponse.json({
      tenantId: sec.tenantId,
      count: logs.length,
      logs,
    });
  }

  const db = await getDatabase({ readonly: true });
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
