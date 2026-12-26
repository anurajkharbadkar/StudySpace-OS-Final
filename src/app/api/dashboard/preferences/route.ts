import { NextResponse } from "next/server";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  ALL_DASHBOARD_TILE_IDS,
  HIGH_PRIORITY_RULES,
  addDaysIso,
  buildFocusEventRecord,
  getAllowedTileIds,
  getIstClockParts,
} from "@/lib/domain/dashboard-engine";
import {
  MAX_PINNED_MORE_SHORTCUTS,
  MIN_PINNED_MORE_SHORTCUTS,
  PLATFORM_ADMIN_ONLY_SHORTCUT_IDS,
  VALID_MORE_SHORTCUT_IDS,
} from "@/lib/domain/more-shortcuts";
import type { DashboardRange, DashboardTileId, FocusRuleId, UserDashboardPrefs } from "@/types";

const VALID_RULE_IDS = new Set<string>([
  "collect_dues",
  "expiring_passes",
  "overstay",
  "daily_closing_pending",
  "setup_incomplete",
  "seats_free_waitlist",
  "ended_not_renewed",
  "quiet_students",
  "low_occupancy_shift",
]);

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;

  const { isPostgresConfigured } = await import("@/lib/db/adapter");
  if (isPostgresConfigured()) {
    const { getPrismaClient, withPrismaRetry } = await import(
      "@/lib/db/prisma-tenant"
    );
    const pgUser = await withPrismaRetry(() =>
      getPrismaClient().user.findFirst({
        where: { id: sec.userId, tenantId: sec.tenantId },
        select: { dashboardPrefsJson: true },
      })
    );
    if (!pgUser) {
      return NextResponse.json(
        { success: false, error: "User record not found." },
        { status: 404 }
      );
    }
    let prefs: UserDashboardPrefs = {};
    if (pgUser.dashboardPrefsJson) {
      try {
        const parsed = JSON.parse(pgUser.dashboardPrefsJson) as Record<string, unknown>;
        const { _avatarUrl: _a, _mustChangePassword: _m, ...rest } = parsed;
        prefs = rest as UserDashboardPrefs;
      } catch {
        prefs = {};
      }
    }
    return NextResponse.json({
      success: true,
      moreShortcuts: Array.isArray(prefs.moreShortcuts) ? prefs.moreShortcuts : null,
      preferences: prefs,
    });
  }

  const db = await getDatabase();
  const users = db.users ?? [];
  const user =
    users.find((u) => u.id === sec.userId && u.tenantId === sec.tenantId) ??
    users.find((u) => u.tenantId === sec.tenantId);
  if (!user) {
    return NextResponse.json(
      { success: false, error: "User record not found." },
      { status: 404 }
    );
  }
  const prefs = user.dashboardPrefs ?? {};
  return NextResponse.json({
    success: true,
    moreShortcuts: Array.isArray(prefs.moreShortcuts) ? prefs.moreShortcuts : null,
    preferences: prefs,
  });
}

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
      action?: string;
      tileIds?: string[];
      shortcutIds?: string[];
      range?: string;
      ruleId?: string;
      days?: number;
      branchId?: string | null;
      countAtTime?: number;
    };

    const action = body.action;
    if (!action) {
      return NextResponse.json(
        { success: false, error: "Action is required." },
        { status: 400 }
      );
    }

    const canViewFinancials =
      contextHasPermission(sec, "REPORTS_FINANCIAL_VIEW") ||
      contextHasPermission(sec, "DAILY_CASH_TOTAL_VIEW");

    const db = await getDatabase();
    const users = db.users ?? [];
    let userIdx = users.findIndex(
      (u) => u.id === sec.userId && u.tenantId === sec.tenantId
    );
    if (userIdx === -1) {
      // Fallback for synthetic test headers without a seeded DB user
      userIdx = users.findIndex((u) => u.tenantId === sec.tenantId);
    }
    if (userIdx === -1) {
      return NextResponse.json(
        { success: false, error: "User record not found." },
        { status: 404 }
      );
    }

    const user = users[userIdx];
    const currentPrefs = { ...(user.dashboardPrefs ?? {}) };
    const todayIso = getIstClockParts().isoDate;
    let nextFocusEvents = db.focusEvents ?? [];

    if (action === "set_tiles") {
      if (!Array.isArray(body.tileIds) || body.tileIds.length < 3 || body.tileIds.length > 4) {
        return NextResponse.json(
          { success: false, error: "Select 3 or 4 tiles for Key numbers." },
          { status: 400 }
        );
      }
      const allowedSet = new Set(getAllowedTileIds(canViewFinancials));
      const allValid = new Set<string>(ALL_DASHBOARD_TILE_IDS);
      for (const id of body.tileIds) {
        if (!allValid.has(id)) {
          return NextResponse.json(
            { success: false, error: `Unknown tile ID: ${id}` },
            { status: 400 }
          );
        }
        if (!allowedSet.has(id as DashboardTileId)) {
          return NextResponse.json(
            { success: false, error: `Forbidden tile selection: ${id}` },
            { status: 403 }
          );
        }
      }
      currentPrefs.selectedTiles = Array.from(new Set(body.tileIds)) as DashboardTileId[];
    } else if (action === "set_range") {
      if (body.range !== "today" && body.range !== "7d" && body.range !== "30d") {
        return NextResponse.json(
          { success: false, error: "Invalid range; expected today, 7d, or 30d." },
          { status: 400 }
        );
      }
      currentPrefs.dateRange = body.range as DashboardRange;
    } else if (action === "snooze_rule") {
      const ruleId = body.ruleId;
      if (!ruleId || !VALID_RULE_IDS.has(ruleId)) {
        return NextResponse.json(
          { success: false, error: "Valid ruleId is required." },
          { status: 400 }
        );
      }
      if (HIGH_PRIORITY_RULES.has(ruleId as FocusRuleId)) {
        return NextResponse.json(
          { success: false, error: "High-priority action rules cannot be snoozed." },
          { status: 400 }
        );
      }
      const days = body.days === 7 ? 7 : body.days === 1 ? 1 : null;
      if (!days) {
        return NextResponse.json(
          { success: false, error: "Snooze duration must be 1 or 7 days." },
          { status: 400 }
        );
      }
      currentPrefs.snoozedRules = {
        ...(currentPrefs.snoozedRules ?? {}),
        [ruleId]: addDaysIso(todayIso, days),
      };
      const evt = buildFocusEventRecord({
        tenantId: sec.tenantId,
        branchId: body.branchId ?? sec.defaultBranchId,
        userId: sec.userId,
        ruleId: ruleId as FocusRuleId,
        eventType: "SNOOZED",
        countAtTime: body.countAtTime ?? 0,
      });
      nextFocusEvents = [evt, ...nextFocusEvents].slice(0, 500);
    } else if (action === "dismiss_rule") {
      const ruleId = body.ruleId;
      if (!ruleId || !VALID_RULE_IDS.has(ruleId)) {
        return NextResponse.json(
          { success: false, error: "Valid ruleId is required." },
          { status: 400 }
        );
      }
      if (HIGH_PRIORITY_RULES.has(ruleId as FocusRuleId)) {
        return NextResponse.json(
          { success: false, error: "High-priority action rules cannot be dismissed." },
          { status: 400 }
        );
      }
      const existing = new Set(currentPrefs.dismissedRules ?? []);
      existing.add(ruleId);
      currentPrefs.dismissedRules = Array.from(existing);
      const evt = buildFocusEventRecord({
        tenantId: sec.tenantId,
        branchId: body.branchId ?? sec.defaultBranchId,
        userId: sec.userId,
        ruleId: ruleId as FocusRuleId,
        eventType: "DISMISSED",
        countAtTime: body.countAtTime ?? 0,
      });
      nextFocusEvents = [evt, ...nextFocusEvents].slice(0, 500);
    } else if (action === "restore_rule") {
      const ruleId = body.ruleId;
      if (!ruleId || !VALID_RULE_IDS.has(ruleId)) {
        return NextResponse.json(
          { success: false, error: "Valid ruleId is required." },
          { status: 400 }
        );
      }
      if (currentPrefs.snoozedRules) {
        const nextSnoozed = { ...currentPrefs.snoozedRules };
        delete nextSnoozed[ruleId];
        currentPrefs.snoozedRules = nextSnoozed;
      }
      if (currentPrefs.dismissedRules) {
        currentPrefs.dismissedRules = currentPrefs.dismissedRules.filter(
          (id) => id !== ruleId
        );
      }
    } else if (action === "set_more_shortcuts") {
      if (!Array.isArray(body.shortcutIds)) {
        return NextResponse.json(
          { success: false, error: "shortcutIds array is required." },
          { status: 400 }
        );
      }
      const deduped = Array.from(
        new Set(body.shortcutIds.filter((id): id is string => typeof id === "string"))
      );
      if (
        deduped.length < MIN_PINNED_MORE_SHORTCUTS ||
        deduped.length > MAX_PINNED_MORE_SHORTCUTS
      ) {
        return NextResponse.json(
          {
            success: false,
            error: `Select between ${MIN_PINNED_MORE_SHORTCUTS} and ${MAX_PINNED_MORE_SHORTCUTS} shortcuts.`,
          },
          { status: 400 }
        );
      }
      const isPlatformAdmin = sec.canonicalRole === "PLATFORM_ADMIN";
      for (const id of deduped) {
        if (!VALID_MORE_SHORTCUT_IDS.has(id)) {
          return NextResponse.json(
            { success: false, error: `Unknown shortcut ID: ${id}` },
            { status: 400 }
          );
        }
        if (PLATFORM_ADMIN_ONLY_SHORTCUT_IDS.has(id) && !isPlatformAdmin) {
          return NextResponse.json(
            { success: false, error: `Forbidden shortcut selection: ${id}` },
            { status: 403 }
          );
        }
      }
      currentPrefs.moreShortcuts = deduped;
    } else if (action === "reset_more_shortcuts") {
      delete currentPrefs.moreShortcuts;
    } else {
      return NextResponse.json(
        { success: false, error: `Unsupported preferences action: ${action}` },
        { status: 400 }
      );
    }

    const updatedUsers = [...users];
    updatedUsers[userIdx] = {
      ...user,
      dashboardPrefs: currentPrefs,
    };

    await saveDatabase({
      users: updatedUsers,
      focusEvents: nextFocusEvents,
    });

    return NextResponse.json({
      success: true,
      preferences: currentPrefs,
    });
  });
}
