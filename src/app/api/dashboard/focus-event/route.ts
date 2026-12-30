import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  VALID_FOCUS_RULE_IDS,
  buildFocusEventRecord,
} from "@/lib/domain/dashboard-engine";
import type { FocusRuleId } from "@/types";

export async function POST(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => ({}))) as {
      ruleId?: string;
      eventType?: "VIEWED" | "ACTIONED" | "SNOOZED" | "DISMISSED";
      countAtTime?: number;
      branchId?: string | null;
    };

    if (!body.ruleId || !VALID_FOCUS_RULE_IDS.has(body.ruleId as FocusRuleId)) {
      return NextResponse.json(
        { success: false, error: "Valid ruleId is required." },
        { status: 400 }
      );
    }
    const eventType = body.eventType ?? "ACTIONED";
    if (
      eventType !== "VIEWED" &&
      eventType !== "ACTIONED" &&
      eventType !== "SNOOZED" &&
      eventType !== "DISMISSED"
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid eventType." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const record = buildFocusEventRecord({
      tenantId: sec.tenantId,
      branchId: body.branchId ?? sec.defaultBranchId,
      userId: sec.userId,
      ruleId: body.ruleId as FocusRuleId,
      eventType,
      countAtTime: typeof body.countAtTime === "number" ? body.countAtTime : 0,
    });

    await saveDatabase({
      focusEvents: [record, ...(db.focusEvents ?? [])].slice(0, 500),
    });

    return NextResponse.json({ success: true, event: record }, { status: 201 });
  });
}
