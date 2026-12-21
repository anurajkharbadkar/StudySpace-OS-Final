import { NextResponse } from "next/server";
import { authorizeRequest, requireRole } from "@/lib/auth";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  createSampleBatchInDb,
  stripSampleBatchFromDb,
} from "@/lib/domain/sample-data";
import { getSampleBatchMeta } from "@/lib/domain/tenant-meta";

export async function POST(request: Request) {
  const auth = await authorizeRequest(request, "SETTINGS_MODIFY");
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const roleCheck = requireRole(sec, ["LIBRARY_OWNER", "PLATFORM_ADMIN"]);
  if (!roleCheck.authorized) {
    return NextResponse.json(
      { error: roleCheck.error ?? "Only library owners can create sample data." },
      { status: roleCheck.status }
    );
  }

  return withRouteMutex(async () => {
    const db = await getDatabase();
    const existingBatch = getSampleBatchMeta(db, sec.tenantId);
    if (existingBatch) {
      return NextResponse.json(
        {
          error: "Sample library data is already active. Remove it first to regenerate.",
          sampleBatch: existingBatch,
        },
        { status: 409 }
      );
    }

    const defaultBranch =
      (db.branches ?? []).find((b) => b.tenantId === sec.tenantId && b.isDefault) ||
      (db.branches ?? []).find((b) => b.tenantId === sec.tenantId);
    if (!defaultBranch) {
      return NextResponse.json(
        { error: "Create a branch before loading sample library data." },
        { status: 400 }
      );
    }

    const sampleBatch = createSampleBatchInDb({
      db,
      tenantId: sec.tenantId,
      branchId: defaultBranch.id,
    });

    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: sec.tenantId,
      details: `Enabled sample exploration data (${sampleBatch.recordCounts.students} sample students)`,
    });

    await saveDatabase(db);
    return NextResponse.json({ success: true, sampleBatch }, { status: 201 });
  });
}

export async function DELETE(request: Request) {
  const auth = await authorizeRequest(request, "SETTINGS_MODIFY");
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const roleCheck = requireRole(sec, ["LIBRARY_OWNER", "PLATFORM_ADMIN"]);
  if (!roleCheck.authorized) {
    return NextResponse.json(
      { error: roleCheck.error ?? "Only library owners can remove sample data." },
      { status: roleCheck.status }
    );
  }

  return withRouteMutex(async () => {
    const db = await getDatabase();
    const removed = stripSampleBatchFromDb(db, sec.tenantId);

    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: sec.tenantId,
      details: `Removed sample data (${removed.students} students, ${removed.payments} receipts, ${removed.attendance} check-ins, ${removed.leads} leads)`,
    });

    await saveDatabase(db);
    return NextResponse.json({ success: true, removed });
  });
}
