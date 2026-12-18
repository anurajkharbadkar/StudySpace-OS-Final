import crypto from "crypto";
import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { validateStudentSessionInDb } from "@/lib/student-auth";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import type { ErasureRequest } from "@/types";

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    const db = await getDatabase();
    const auth = validateStudentSessionInDb(request, db);
    if (!auth.valid || !auth.cookiePayload || !auth.student) {
      return NextResponse.json(
        { success: false, error: auth.error || "Unauthorized" },
        { status: auth.statusCode }
      );
    }

    const { student } = auth;
    const tenantId = auth.cookiePayload.tenantId;
    const body = (await request.json().catch(() => null)) as { reason?: string } | null;

    const balanceDuePaise =
      student.activeMembership?.balanceDuePaise ??
      rupeesToPaise(student.activeMembership?.balanceDue || 0);

    if (balanceDuePaise > 0) {
      return NextResponse.json(
        {
          success: false,
          blockedDueAmountPaise: balanceDuePaise,
          error: `Clear your pending balance due (${formatPaise(balanceDuePaise)}) before requesting data erasure.`,
        },
        { status: 409 }
      );
    }

    const existingPending = (db.erasureRequests || []).find(
      (r) =>
        r.tenantId === tenantId &&
        r.studentId === student.id &&
        (r.status === "PENDING" || r.status === "APPROVED")
    );
    if (existingPending) {
      return NextResponse.json({
        success: true,
        alreadyPending: true,
        erasureRequest: existingPending,
        message: "Your erasure request is already queued with the library owner.",
      });
    }

    const nowIso = new Date().toISOString();
    const erasureRequest: ErasureRequest = {
      id: `erasure-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      tenantId,
      studentId: student.id,
      studentCode: student.studentCode,
      reason: (body?.reason || "Leaving library").trim().slice(0, 240),
      status: "PENDING",
      blockedDueAmountPaise: 0,
      createdAt: nowIso,
    };

    db.erasureRequests = [erasureRequest, ...(db.erasureRequests || [])].slice(0, 300);

    appendAuditLog(db, {
      tenantId,
      actorId: student.id,
      actorName: `${student.fullName} (Student App)`,
      actorRole: "FRONT_DESK_OPERATOR",
      action: "STUDENT_ERASURE_REQUEST",
      entityType: "STUDENT",
      entityId: student.id,
      details: `Student submitted DPDP erasure request for ${student.studentCode}`,
    });

    await saveDatabase(db);

    return NextResponse.json(
      {
        success: true,
        erasureRequest,
        message:
          "Erasure request sent to the library owner. Financial tax receipts remain archived per accounting law.",
      },
      { status: 201 }
    );
  });
}
