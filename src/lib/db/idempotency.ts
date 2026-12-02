import crypto from "node:crypto";
import { isPostgresConfigured } from "@/lib/db/adapter";
import { createTenantPrismaClient } from "@/lib/db/prisma-tenant";
import {
  getDatabase,
  saveDatabase,
  findIdempotencyRecord,
  upsertIdempotencyRecord,
} from "@/lib/db";

export interface CachedIdempotentResponse {
  statusCode: number;
  responseBody: Record<string, unknown>;
}

export async function getIdempotentResponse(
  tenantId: string,
  operation: string,
  key: string
): Promise<CachedIdempotentResponse | null> {
  if (!key) return null;

  if (isPostgresConfigured()) {
    const prisma = createTenantPrismaClient(tenantId);
    const row = await prisma.idempotencyRecord.findFirst({
      where: { operation, key },
    });
    if (!row) return null;
    try {
      return {
        statusCode: row.statusCode,
        responseBody: JSON.parse(row.responseJson) as Record<string, unknown>,
      };
    } catch {
      return null;
    }
  }

  const db = await getDatabase();
  const cached = findIdempotencyRecord(db, tenantId, operation, key);
  return cached
    ? { statusCode: cached.statusCode, responseBody: cached.responseBody }
    : null;
}

export async function saveIdempotentResponse(
  tenantId: string,
  operation: string,
  key: string,
  statusCode: number,
  responseBody: Record<string, unknown>
): Promise<void> {
  if (!key) return;

  if (isPostgresConfigured()) {
    const prisma = createTenantPrismaClient(tenantId);
    const existing = await prisma.idempotencyRecord.findFirst({
      where: { operation, key },
      select: { id: true },
    });
    if (!existing) {
      await prisma.idempotencyRecord.create({
        data: {
          id: `idem-${crypto.randomUUID()}`,
          tenantId,
          operation,
          key,
          statusCode,
          responseJson: JSON.stringify(responseBody),
        },
      });
    }
    return;
  }

  const db = await getDatabase();
  upsertIdempotencyRecord(db, {
    tenantId,
    scope: operation,
    key,
    statusCode,
    responseBody,
  });
  await saveDatabase(db);
}
