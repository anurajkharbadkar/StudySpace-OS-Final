import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { parseAndValidateStudentCsv } from "@/lib/domain/bulk-import";
import { generateStudentCode } from "@/lib/domain/receipt-sequence";
import type { AuditLog, Student } from "@/types";

export async function POST(request: Request) {
  const auth = await authorizeRequest(request, "ADMISSION_CREATE");
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;

  return withRouteMutex(async () => {
    const body = (await request.json()) as {
      csvText?: string;
      mode?: "preview" | "commit";
    };

    if (!body.csvText || typeof body.csvText !== "string") {
      return NextResponse.json(
        { error: "csvText payload is required." },
        { status: 400 }
      );
    }

    const mode = body.mode === "commit" ? "commit" : "preview";
    const db = await getDatabase();
    const tenantStudents = (db.students ?? []).filter(
      (s) => !s.tenantId || s.tenantId === sec.tenantId
    );

    const validation = parseAndValidateStudentCsv(body.csvText, tenantStudents);

    if (mode === "preview") {
      return NextResponse.json({
        mode: "preview",
        totalRows: validation.totalRows,
        validCount: validation.validRows.length,
        errorCount: validation.errors.length,
        validRows: validation.validRows.slice(0, 50),
        errors: validation.errors,
      });
    }

    if (validation.errors.length > 0 || validation.validRows.length === 0) {
      return NextResponse.json(
        {
          error:
            "Import rejected: fix all CSV validation errors before committing.",
          totalRows: validation.totalRows,
          validCount: validation.validRows.length,
          errorCount: validation.errors.length,
          errors: validation.errors,
        },
        { status: 400 }
      );
    }

    const tenant = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
    const prefix = tenant?.receiptPrefix || tenant?.code || "LIB";
    const today = new Date().toISOString().split("T")[0];
    const importedStudents: Student[] = [];

    for (const row of validation.validRows) {
      const studentCode = await generateStudentCode(prefix);
      const noteParts = [row.examTarget ? `Exam: ${row.examTarget}` : "", row.notes || ""].filter(Boolean);
      importedStudents.push({
        id: `stu-imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tenantId: sec.tenantId,
        studentCode,
        fullName: row.fullName,
        phone: row.phone,
        email: row.email,
        status: "INACTIVE",
        joinDate: today,
        kycDocType: row.kycDocType,
        notes: noteParts.length > 0 ? noteParts.join(" | ") : "Imported via Bulk CSV",
      });
    }

    const latestDb = await getDatabase();
    const auditEntry: AuditLog = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "ADMISSION",
      entityType: "STUDENT",
      entityId: sec.tenantId,
      details: `Bulk CSV import of ${importedStudents.length} students`,
      afterState: { importedCount: importedStudents.length, mode: "BULK_CSV_IMPORT" },
      timestamp: new Date().toISOString(),
    };

    latestDb.students = [...importedStudents, ...latestDb.students];
    latestDb.auditLogs = [auditEntry, ...(latestDb.auditLogs ?? [])];
    await saveDatabase(latestDb);

    return NextResponse.json(
      {
        success: true,
        mode: "commit",
        importedCount: importedStudents.length,
        students: importedStudents,
      },
      { status: 201 }
    );
  });
}
