import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import { getPersistenceDriver } from "@/lib/db/adapter";

export async function GET() {
  const startedAt = Date.now();
  try {
    const db = await getDatabase({ readonly: true });
    const memory = process.memoryUsage();

    return NextResponse.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      latencyMs: Date.now() - startedAt,
      database: {
        mode: getPersistenceDriver(),
        status: "connected",
        seatsCount: db.seats.length,
        studentsCount: db.students.length,
      },
      memory: {
        rssMb: Math.round(memory.rss / 1024 / 1024),
        heapUsedMb: Math.round(memory.heapUsed / 1024 / 1024),
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        timestamp: new Date().toISOString(),
        error: error instanceof Error ? error.message : "Health check failed",
      },
      { status: 503 }
    );
  }
}
