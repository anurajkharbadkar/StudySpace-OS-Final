import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { findBranchAndRedirectBySlugOrCode, UNAVAILABLE_PUBLIC_PAGE_MESSAGE } from "@/lib/domain/public-branch";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { extractClientIp, hashIpAddress } from "@/lib/student-auth";

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const ipHash = hashIpAddress(extractClientIp(request));
  const rate = await checkDistributedRateLimit(`pub-report:${ipHash}`, 5, 60 * 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { success: false, error: "Too many reports submitted. Please try later." },
      { status: 429 }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      signalId?: string;
      reason?: string;
      details?: string;
    } | null;

    const reason = (body?.reason || "").trim().slice(0, 120);
    if (!reason) {
      return NextResponse.json(
        { success: false, error: "Select a reason for reporting this problem." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const lookup = findBranchAndRedirectBySlugOrCode(db, slug);
    const branch = lookup.branch;
    if (!branch || (branch.publicStatus || "PUBLISHED") === "DRAFT") {
      return NextResponse.json(
        { success: false, error: UNAVAILABLE_PUBLIC_PAGE_MESSAGE },
        { status: 404 }
      );
    }

    const signalId = body?.signalId?.trim().slice(0, 48);
    let signalHidden = false;

    if (signalId && branch.safetyBadges?.includes(signalId)) {
      const proofs = { ...(branch.safetyProofs || {}) };
      const prev = proofs[signalId] || { level: "OWNER_SAYS" as const };
      const nextCount = (prev.reportCount || 0) + 1;
      signalHidden = nextCount >= 3;
      proofs[signalId] = {
        ...prev,
        reportCount: nextCount,
        ...(signalHidden ? { hidden: true } : {}),
      };
      const idx = (db.branches || []).findIndex((b) => b.id === branch.id);
      if (idx !== -1) {
        db.branches![idx] = { ...db.branches![idx], safetyProofs: proofs };
      }
    }

    appendAuditLog(db, {
      tenantId: branch.tenantId,
      actorId: `visitor-${ipHash.slice(0, 8)}`,
      actorName: "Public Page Visitor",
      actorRole: "FRONT_DESK_OPERATOR",
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: branch.id,
      details: `Public page problem reported${signalId ? ` on signal ${signalId}` : ""}: ${reason}${
        body?.details ? ` — ${body.details.trim().slice(0, 180)}` : ""
      }${signalHidden ? " (signal auto-hidden after 3 reports)" : ""}`,
    });
    await saveDatabase(db);

    return NextResponse.json(
      {
        success: true,
        signalHidden,
        message: signalHidden
          ? "Report logged. That safety claim has been hidden pending owner review."
          : "Report received. StudySpace support and the library owner have been notified.",
      },
      { status: 201 }
    );
  });
}
