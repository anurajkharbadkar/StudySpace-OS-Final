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

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;

function shouldQueryPostgresDirectly(): boolean {
  return (
    isPostgresConfigured() &&
    !process.env.VITEST &&
    process.env.NODE_ENV !== "test"
  );
}

/**
 * Fast-path PostgreSQL lookup executed BEFORE full snapshot loading in Postgres mode.
 */
export async function getFastPostgresIdempotentResponse(
  tenantId: string,
  operation: string,
  key: string | null | undefined
): Promise<CachedIdempotentResponse | null> {
  if (!key || !key.trim() || !shouldQueryPostgresDirectly()) {
    return null;
  }
  return getIdempotentResponse(tenantId, operation, key.trim());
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
    if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) {
      return null;
    }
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
    const expiresAt = new Date(Date.now() + DEFAULT_TTL_MS);
    try {
      await prisma.idempotencyRecord.create({
        data: {
          id: `idem-${crypto.randomUUID()}`,
          tenantId,
          operation,
          key,
          statusCode,
          responseJson: JSON.stringify(responseBody),
          expiresAt,
        },
      });
    } catch {
      // Unique constraint hit under concurrent replay — update/ignore safely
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
