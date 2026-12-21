export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface BucketEntry {
  timestamps: number[];
}

const globalForRateLimit = globalThis as unknown as {
  __studyspaceRateLimitState?: {
    buckets: Map<string, BucketEntry>;
    pgCooldownUntilPerfMs: number;
  };
};

function getRateLimitState() {
  if (!globalForRateLimit.__studyspaceRateLimitState) {
    globalForRateLimit.__studyspaceRateLimitState = {
      buckets: new Map<string, BucketEntry>(),
      pgCooldownUntilPerfMs: -Infinity,
    };
  }
  return globalForRateLimit.__studyspaceRateLimitState;
}

const buckets = getRateLimitState().buckets;

function isMissingRateLimitTableError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return msg.includes("42P01") || /relation .*RateLimitBucket.* does not exist/i.test(msg);
}

/**
 * Sliding-window in-memory rate limiter for authentication & OTP endpoints.
 */
export function checkRateLimit(
  key: string,
  maxAttempts = 10,
  windowMs = 15 * 60 * 1000,
  now = Date.now()
): RateLimitResult {
  const cutoff = now - windowMs;
  const entry = buckets.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

  if (entry.timestamps.length >= maxAttempts) {
    const oldestInWindow = entry.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldestInWindow + windowMs - now) / 1000)
    );
    buckets.set(key, entry);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  entry.timestamps.push(now);
  buckets.set(key, entry);
  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - entry.timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function clearRateLimit(key?: string): void {
  if (key) {
    buckets.delete(key);
  } else {
    buckets.clear();
  }
}

/**
 * Distributed rate limiter backed by PostgreSQL `RateLimitBucket` when available
 * in production/Supabase, with graceful fallback to in-memory sliding window.
 */
export async function checkDistributedRateLimit(
  key: string,
  maxAttempts = 10,
  windowMs = 15 * 60 * 1000,
  now = Date.now()
): Promise<RateLimitResult> {
  const local = checkRateLimit(key, maxAttempts, windowMs, now);
  if (!local.allowed) return local;

  const rlState = getRateLimitState();
  const isPgDirect =
    !process.env.VITEST &&
    process.env.NODE_ENV !== "test" &&
    Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
  if (!isPgDirect || performance.now() < rlState.pgCooldownUntilPerfMs) return local;

  try {
    const { getPrismaClient } = await import("@/lib/db/prisma-tenant");
    const prisma = getPrismaClient();
    const cutoffIso = new Date(now - windowMs).toISOString();
    const expiresAtIso = new Date(now + windowMs).toISOString();

    const rows = await prisma.$queryRaw<Array<{ timestamps_json: string }>>`
      SELECT "timestampsJson" AS timestamps_json
      FROM "RateLimitBucket"
      WHERE "key" = ${key}
      LIMIT 1
    `;
    let existingTs: number[] = [];
    if (rows[0]?.timestamps_json) {
      try {
        const parsed = JSON.parse(rows[0].timestamps_json) as unknown;
        if (Array.isArray(parsed)) {
          existingTs = parsed.filter(
            (v): v is number => typeof v === "number" && v > Date.parse(cutoffIso)
          );
        }
      } catch {
        existingTs = [];
      }
    }

    if (existingTs.length >= maxAttempts) {
      const oldestInWindow = existingTs[0] ?? now;
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((oldestInWindow + windowMs - now) / 1000)
        ),
      };
    }

    const updatedTs = [...existingTs, now];
    await prisma.$executeRaw`
      INSERT INTO "RateLimitBucket" ("key", "timestampsJson", "expiresAt", "updatedAt")
      VALUES (${key}, ${JSON.stringify(updatedTs)}, ${expiresAtIso}::timestamp, NOW())
      ON CONFLICT ("key") DO UPDATE
      SET "timestampsJson" = ${JSON.stringify(updatedTs)},
          "expiresAt" = ${expiresAtIso}::timestamp,
          "updatedAt" = NOW()
    `;
    return {
      allowed: true,
      remaining: Math.max(0, maxAttempts - updatedTs.length),
      retryAfterSeconds: 0,
    };
  } catch (error) {
    if (isMissingRateLimitTableError(error)) {
      rlState.pgCooldownUntilPerfMs = performance.now() + 10 * 60_000;
    }
    // Graceful fallback to in-memory bucket if table is not pushed yet
    return local;
  }
}
