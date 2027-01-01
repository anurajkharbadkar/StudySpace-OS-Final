import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import { getPersistenceDriver, isPostgresConfigured } from "@/lib/db/adapter";
import { getPrismaClient, withPrismaRetry } from "@/lib/db/prisma-tenant";
import { logError, resolveRequestId } from "@/lib/observability/logger";

const HEALTH_PROBE_TIMEOUT_MS = 3000;

async function probePostgresSelectOne(): Promise<void> {
  const prisma = getPrismaClient();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      withPrismaRetry(() => prisma.$queryRaw`SELECT 1`),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`PostgreSQL health probe timed out after ${HEALTH_PROBE_TIMEOUT_MS}ms`)),
          HEALTH_PROBE_TIMEOUT_MS
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function GET(request?: Request) {
  const startedAt = Date.now();
  const requestId = resolveRequestId(request);
  const mode = getPersistenceDriver();

  try {
    const useLightPgProbe =
      !process.env.VITEST &&
      process.env.NODE_ENV !== "test" &&
      isPostgresConfigured();

    let testCounts: { seatsCount: number; studentsCount: number } | undefined;
    if (useLightPgProbe) {
      await probePostgresSelectOne();
    } else {
      const db = await getDatabase({ readonly: true });
      testCounts = {
        seatsCount: db.seats.length,
        studentsCount: db.students.length,
      };
    }

    const memory = process.memoryUsage();
    return NextResponse.json(
      {
        status: "ok",
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.round(process.uptime()),
        latencyMs: Date.now() - startedAt,
        database: {
          mode,
          status: "connected",
          ...(testCounts ? testCounts : {}),
        },
        memory: {
          rssMb: Math.round(memory.rss / 1024 / 1024),
          heapUsedMb: Math.round(memory.heapUsed / 1024 / 1024),
        },
      },
      { headers: { "x-request-id": requestId } }
    );
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    logError("health.check_failed", {
      requestId,
      route: "/api/health",
      latencyMs,
      mode,
      error,
    });
    return NextResponse.json(
      {
        status: "error",
        timestamp: new Date().toISOString(),
        latencyMs,
        error: "Health check failed",
      },
      { status: 503, headers: { "x-request-id": requestId } }
    );
  }
}
