import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { getDatabase, scopeDatabaseToTenant } from "@/lib/db";
import { computeDashboardPayload } from "@/lib/domain/dashboard-engine";
import type { DashboardRange } from "@/types";

export async function GET(request: Request) {
  try {
    const auth = await authorizeRequest(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }
    const sec = auth.context;
    const url = new URL(request.url);
    const branchId = url.searchParams.get("branchId");
    const rawRange = url.searchParams.get("range");
    const rawTrend = url.searchParams.get("trendMetric");

    const range: DashboardRange | undefined =
      rawRange === "7d" || rawRange === "30d" || rawRange === "today"
        ? rawRange
        : undefined;
    const trendMetric: "attendance" | "collection" | undefined =
      rawTrend === "collection" || rawTrend === "attendance"
        ? rawTrend
        : undefined;

    const fullDb = await getDatabase({ readonly: true });
    const tenantDb = scopeDatabaseToTenant(fullDb, sec.tenantId);
    const currentUser =
      (fullDb.users ?? []).find(
        (u) => u.id === sec.userId && u.tenantId === sec.tenantId
      ) ?? null;

    // Ensure user permission overrides from DB record stay authoritative if present
    const payload = computeDashboardPayload({
      db: tenantDb,
      securityContext: sec,
      user: currentUser,
      branchId,
      range,
      trendMetric,
    });

    return NextResponse.json(payload, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message || "Dashboard load failed" },
      { status: 500 }
    );
  }
}
