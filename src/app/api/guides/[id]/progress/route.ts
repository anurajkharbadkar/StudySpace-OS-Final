import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { canRoleViewGuide, getGuideById } from "@/lib/domain/guides";
import { setUserGuideProgress } from "@/lib/domain/tenant-meta";

const VALID_STATUSES = new Set(["seen", "completed", "skipped"]);

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const { id } = await context.params;
  const guide = getGuideById(id);
  if (!guide || !canRoleViewGuide(sec.canonicalRole, guide.access)) {
    return NextResponse.json({ error: "Guide not found." }, { status: 404 });
  }

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      status?: string;
      version?: number;
    } | null;

    const status =
      body?.status && VALID_STATUSES.has(body.status)
        ? (body.status as "seen" | "completed" | "skipped")
        : "seen";
    const version =
      typeof body?.version === "number" && Number.isFinite(body.version)
        ? Math.max(guide.version, Math.round(body.version))
        : guide.version;

    const db = await getDatabase();
    const record = {
      guideId: guide.id,
      version,
      status,
      updatedAt: new Date().toISOString(),
    };
    const updatedUserProgress = setUserGuideProgress(db, sec.tenantId, sec.userId, record);
    await saveDatabase(db);

    return NextResponse.json({
      success: true,
      record,
      progress: updatedUserProgress,
    });
  });
}
