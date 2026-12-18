import { NextResponse } from "next/server";
import crypto from "crypto";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { validateStudentSessionInDb } from "@/lib/student-auth";
import type { StudentDocument } from "@/types";

const MAX_DOC_BYTES = 2 * 1024 * 1024; // 2 MB limit (Section 5.4)

export async function PATCH(request: Request) {
  return withRouteMutex(async () => {
    const db = await getDatabase();
    const auth = validateStudentSessionInDb(request, db);
    if (!auth.valid || !auth.student || !auth.cookiePayload) {
      return NextResponse.json(
        { success: false, error: auth.error || "Unauthorized" },
        { status: auth.statusCode }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      email?: string;
      examTarget?: string;
      avatarUrl?: string;
      preferredLocale?: "en" | "hi" | "mr";
      guardianName?: string;
      phone?: string;
      studentCode?: string;
      uploadDocument?: {
        kind?: "ID_PROOF" | "PHOTO";
        fileName?: string;
        mimeType?: string;
        dataUrl?: string;
      };
    } | null;

    if (!body) {
      return NextResponse.json({ success: false, error: "Invalid request." }, { status: 400 });
    }

    // Never allow phone or KYC document number mutation directly in app (Section 5.4)
    if (body.phone !== undefined || body.studentCode !== undefined) {
      return NextResponse.json(
        {
          success: false,
          error: "Phone numbers and student codes can only be updated at the library desk.",
        },
        { status: 403 }
      );
    }

    const idx = db.students.findIndex((s) => s.id === auth.student!.id);
    if (idx === -1) {
      return NextResponse.json({ success: false, error: "Student not found." }, { status: 404 });
    }
    const before = db.students[idx];

    if (body.email !== undefined && body.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) {
      return NextResponse.json({ success: false, error: "Enter a valid email address." }, { status: 400 });
    }

    if (body.avatarUrl && Buffer.byteLength(body.avatarUrl, "utf8") > MAX_DOC_BYTES) {
      return NextResponse.json({ success: false, error: "Photo exceeds 2 MB limit." }, { status: 400 });
    }

    let nextDocs = before.documents || [];
    if (body.uploadDocument?.dataUrl) {
      if (Buffer.byteLength(body.uploadDocument.dataUrl, "utf8") > MAX_DOC_BYTES) {
        return NextResponse.json(
          { success: false, error: "Uploaded file must be under 2 MB." },
          { status: 400 }
        );
      }
      const doc: StudentDocument = {
        id: `sdoc-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
        kind: body.uploadDocument.kind === "PHOTO" ? "PHOTO" : "ID_PROOF",
        fileName: (body.uploadDocument.fileName || "document").slice(0, 80),
        mimeType: (body.uploadDocument.mimeType || "image/jpeg").slice(0, 60),
        dataUrl: body.uploadDocument.dataUrl,
        uploadedAt: new Date().toISOString(),
        verified: false,
      };
      nextDocs = [doc, ...nextDocs].slice(0, 6);
    }

    const nextLocale =
      body.preferredLocale === "hi" || body.preferredLocale === "mr" || body.preferredLocale === "en"
        ? body.preferredLocale
        : before.preferredLocale;

    db.students[idx] = {
      ...before,
      email: body.email !== undefined ? body.email.trim().toLowerCase() : before.email,
      examTarget: body.examTarget !== undefined ? body.examTarget.trim().slice(0, 60) : before.examTarget,
      avatarUrl: body.avatarUrl !== undefined ? body.avatarUrl : before.avatarUrl,
      guardianName:
        body.guardianName !== undefined ? body.guardianName.trim().slice(0, 60) : before.guardianName,
      preferredLocale: nextLocale,
      documents: nextDocs,
    };

    appendAuditLog(db, {
      tenantId: auth.cookiePayload.tenantId,
      actorId: before.id,
      actorName: before.fullName,
      actorRole: "FRONT_DESK_OPERATOR",
      action: "SETTINGS_UPDATE",
      entityType: "STUDENT",
      entityId: before.id,
      details: "Student updated allowed profile details in portal",
    });

    await saveDatabase(db);
    return NextResponse.json({ success: true });
  });
}
