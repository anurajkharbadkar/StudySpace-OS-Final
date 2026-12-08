import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { paiseToRupees, rupeesToPaise } from "@/lib/money";
import type { AuditLog } from "@/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeRequest(request, "DUES_WAIVE");
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const { id } = await context.params;
  const studentId = decodeURIComponent(id).trim();

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      reason?: string;
      amountRupees?: number;
    } | null;

    const reason = body?.reason?.trim() || "Approved dues waiver";

    const db = await getDatabase();
    const idx = db.students.findIndex(
      (s) =>
        s.id === studentId && (s.tenantId || "tenant-apex") === sec.tenantId
    );
    if (idx === -1) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }

    const student = db.students[idx];
    if (!student.activeMembership) {
      return NextResponse.json(
        { error: "Student has no active membership." },
        { status: 400 }
      );
    }

    const currentDuePaise =
      student.activeMembership.balanceDuePaise ??
      rupeesToPaise(student.activeMembership.balanceDue || 0);

    if (currentDuePaise <= 0) {
      return NextResponse.json(
        { error: "No pending dues to waive." },
        { status: 400 }
      );
    }

    const waivePaise =
      body?.amountRupees !== undefined && Number(body.amountRupees) > 0
        ? Math.min(currentDuePaise, rupeesToPaise(Number(body.amountRupees)))
        : currentDuePaise;

    const nextDuePaise = Math.max(0, currentDuePaise - waivePaise);
    const nextDueRupees = paiseToRupees(nextDuePaise);

    db.students[idx] = {
      ...student,
      activeMembership: {
        ...student.activeMembership,
        balanceDuePaise: nextDuePaise,
        balanceDue: nextDueRupees,
      },
    };

    for (let i = 0; i < db.seats.length; i++) {
      const seat = db.seats[i];
      if (
        (seat.tenantId || "tenant-apex") === sec.tenantId &&
        seat.currentStudentId === student.id
      ) {
        db.seats[i] = {
          ...seat,
          balanceDuePaise: nextDuePaise,
          balanceDue: nextDueRupees,
        };
      }
    }

    const auditEntry: AuditLog = {
      id: `aud-waive-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "PAYMENT",
      entityId: student.id,
      details: `Waived ₹${paiseToRupees(waivePaise)} dues for ${student.studentCode}. Reason: ${reason}`,
      beforeState: { balanceDuePaise: currentDuePaise },
      afterState: { balanceDuePaise: nextDuePaise },
      timestamp: new Date().toISOString(),
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({
      success: true,
      waivedPaise: waivePaise,
      balanceDuePaise: nextDuePaise,
      student: db.students[idx],
    });
  });
}
