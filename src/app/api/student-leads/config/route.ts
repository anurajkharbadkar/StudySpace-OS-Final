import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  buildPresetLeadsConfig,
  resolveTenantLeadsConfig,
  simulatePlaybookDryRun,
} from "@/lib/domain/student-leads";
import type { LeadsConfig } from "@/types";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request, "LEAD_VIEW");
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const db = await getDatabase();
  const modBlocked = requireModuleEnabled(db, sec.tenantId, "leads");
  if (modBlocked) return modBlocked;
  const tenant = (db.tenants || []).find((t) => t.id === sec.tenantId) || null;
  const config = resolveTenantLeadsConfig(tenant);

  const branches = (db.branches || [])
    .filter((b) => b.tenantId === sec.tenantId && b.isActive !== false)
    .map((b) => ({ id: b.id, name: b.name, code: b.code, isDefault: b.isDefault }));

  const staffOptions = (db.users || [])
    .filter(
      (u) =>
        u.tenantId === sec.tenantId &&
        u.status === "ACTIVE" &&
        String(u.role) !== "PLATFORM_ADMIN"
    )
    .map((u) => ({ id: u.id, fullName: u.fullName, role: u.role }));

  return NextResponse.json({ success: true, config, branches, staffOptions });
}

export async function PATCH(request: Request) {
  return withRouteMutex(async () => {
    const auth = await authorizeRequest(request, "LEAD_SETUP");
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const sec = auth.context;
    const body = (await request.json().catch(() => null)) as
      | { preset?: "SIMPLE_DESK" | "EXAM_SEASON" | "MULTI_BRANCH"; config?: Partial<LeadsConfig> }
      | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Invalid JSON payload" }, { status: 400 });
    }

    const db = await getDatabase();
    const modBlocked = requireModuleEnabled(db, sec.tenantId, "leads");
    if (modBlocked) return modBlocked;
    const tenants = db.tenants || [];
    const idx = tenants.findIndex((t) => t.id === sec.tenantId);
    if (idx === -1) {
      return NextResponse.json({ success: false, error: "Tenant not found" }, { status: 404 });
    }

    const current = resolveTenantLeadsConfig(tenants[idx]);
    let nextConfig: LeadsConfig;

    if (
      body.preset === "SIMPLE_DESK" ||
      body.preset === "EXAM_SEASON" ||
      body.preset === "MULTI_BRANCH"
    ) {
      nextConfig = buildPresetLeadsConfig(body.preset);
    } else if (body.config) {
      const c = body.config;
      nextConfig = {
        preset: c.preset || "CUSTOM",
        stages:
          Array.isArray(c.stages) && c.stages.length > 0 ? c.stages : current.stages,
        sources:
          Array.isArray(c.sources) && c.sources.length > 0
            ? c.sources.map((s) => String(s).trim()).filter(Boolean)
            : current.sources,
        categories:
          Array.isArray(c.categories) && c.categories.length > 0
            ? c.categories.map((s) => String(s).trim()).filter(Boolean)
            : current.categories,
        lostReasons:
          Array.isArray(c.lostReasons) && c.lostReasons.length > 0
            ? c.lostReasons.map((s) => String(s).trim()).filter(Boolean)
            : current.lostReasons,
        customFields: Array.isArray(c.customFields)
          ? c.customFields.slice(0, 12)
          : current.customFields,
        templates:
          Array.isArray(c.templates) && c.templates.length > 0
            ? c.templates
            : current.templates,
        playbooks: {
          ...current.playbooks,
          ...(c.playbooks || {}),
          staleAfterDays: Math.max(
            1,
            Math.min(30, Number(c.playbooks?.staleAfterDays ?? current.playbooks.staleAfterDays))
          ),
          referralRewardPaise: Math.max(
            0,
            Math.round(c.playbooks?.referralRewardPaise ?? current.playbooks.referralRewardPaise)
          ),
        },
        retentionMonths: Math.max(
          3,
          Math.min(36, Number(c.retentionMonths ?? current.retentionMonths))
        ),
      };
    } else {
      return NextResponse.json({ success: false, error: "Missing config or preset" }, { status: 400 });
    }

    tenants[idx] = { ...tenants[idx], leadsConfig: nextConfig };
    db.tenants = tenants;

    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "LEAD_CONFIG_UPDATE",
      entityType: "TENANT",
      entityId: sec.tenantId,
      details: `Updated Leads setup (${nextConfig.preset})`,
    });

    await saveDatabase(db);
    return NextResponse.json({ success: true, config: nextConfig });
  });
}

export async function POST(request: Request) {
  const auth = await authorizeRequest(request, "LEAD_SETUP");
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const db = await getDatabase();
  const modBlocked = requireModuleEnabled(db, sec.tenantId, "leads");
  if (modBlocked) return modBlocked;
  const tenant = (db.tenants || []).find((t) => t.id === sec.tenantId) || null;
  const body = (await request.json().catch(() => null)) as { config?: Partial<LeadsConfig> } | null;
  const baseCfg = resolveTenantLeadsConfig(tenant);
  const dryCfg: LeadsConfig = body?.config
    ? {
        ...baseCfg,
        ...body.config,
        playbooks: { ...baseCfg.playbooks, ...(body.config.playbooks || {}) },
      }
    : baseCfg;

  const dryRun = simulatePlaybookDryRun(db, sec.tenantId, dryCfg);
  return NextResponse.json({ success: true, dryRun });
}
