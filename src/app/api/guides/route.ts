import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import {
  DESK_FIRST_DAY_JOBS,
  GUIDE_MODULES,
  canRoleViewGuide,
} from "@/lib/domain/guides";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  getSampleBatchMeta,
  getUserGuideProgress,
  setTenantExtensionMeta,
} from "@/lib/domain/tenant-meta";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const { searchParams } = new URL(request.url);
  const moduleId = searchParams.get("module")?.trim() || "";

  const db = await getDatabase({ readonly: true });
  const progressMap = getUserGuideProgress(db, sec.tenantId, sec.userId);
  const sampleBatch = getSampleBatchMeta(db, sec.tenantId) ?? null;

  const visibleGuides = GUIDE_MODULES.filter((g) => {
    if (!canRoleViewGuide(sec.canonicalRole, g.access)) return false;
    if (moduleId && g.id !== moduleId) return false;
    return true;
  }).map((g) => {
    const saved = progressMap[g.id];
    const hasSeenCurrentVersion = Boolean(saved && saved.version >= g.version);
    const hasAnyPriorVersion = Boolean(saved && saved.version < g.version);
    return {
      ...g,
      progress: saved ?? null,
      showIntro: !hasSeenCurrentVersion,
      hasNewUpdate: hasAnyPriorVersion,
    };
  });

  return NextResponse.json({
    success: true,
    guides: visibleGuides,
    sampleBatch,
    deskFirstDay:
      sec.canonicalRole === "FRONT_DESK_OPERATOR" ? DESK_FIRST_DAY_JOBS : undefined,
  });
}

export async function DELETE(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;

  return withRouteMutex(async () => {
    const db = await getDatabase();
    setTenantExtensionMeta(db, sec.tenantId, (meta) => {
      const nextByUser = { ...(meta.guideProgressByUser ?? {}) };
      delete nextByUser[sec.userId];
      return {
        ...meta,
        guideProgressByUser: nextByUser,
      };
    });
    await saveDatabase(db);
    return NextResponse.json({ success: true, reset: true });
  });
}
