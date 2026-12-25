import { NextResponse } from "next/server";
import { getDatabase, saveDatabase, appendAuditLog } from "@/lib/db";
import { validateSeatShiftAvailability } from "@/lib/domain/shift-collision";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest, assertTenantIsolation } from "@/lib/auth";
import type { Seat, Student, ActiveMembership } from "@/types";

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    try {
      const auth = await authorizeRequest(request, "SEAT_ALLOCATE");
      if (!auth.authorized) {
        return NextResponse.json(
          { success: false, error: auth.error },
          { status: auth.status }
        );
      }
      const context = auth.context;

      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body !== "object") {
        return NextResponse.json(
          { success: false, error: "Invalid JSON request body" },
          { status: 400 }
        );
      }

      const { studentId, newSeatId } = body;

      if (!studentId || typeof studentId !== "string") {
        return NextResponse.json(
          { success: false, error: "studentId is required" },
          { status: 400 }
        );
      }
      if (!newSeatId || typeof newSeatId !== "string") {
        return NextResponse.json(
          { success: false, error: "newSeatId is required" },
          { status: 400 }
        );
      }

      const db = await getDatabase();

      const student = db.students.find((s) => s.id === studentId.trim());
      if (!student) {
        return NextResponse.json(
          { success: false, error: `Student "${studentId}" not found` },
          { status: 404 }
        );
      }

      const studentIsolation = assertTenantIsolation(request, student.tenantId);
      if (!studentIsolation.authorized) {
        return NextResponse.json(
          { success: false, error: studentIsolation.error },
          { status: 403 }
        );
      }

      if (!student.activeMembership) {
        return NextResponse.json(
          { success: false, error: "Student does not have an active membership to reassign" },
          { status: 400 }
        );
      }

      const currentMembership = student.activeMembership;
      const oldSeatId = currentMembership.seatId;

      const destinationSeat = db.seats.find((s) => s.id === newSeatId.trim());
      if (!destinationSeat) {
        return NextResponse.json(
          { success: false, error: `Destination seat "${newSeatId}" not found` },
          { status: 404 }
        );
      }

      const seatIsolation = assertTenantIsolation(request, destinationSeat.tenantId);
      if (!seatIsolation.authorized) {
        return NextResponse.json(
          { success: false, error: seatIsolation.error },
          { status: 403 }
        );
      }

      if (oldSeatId === destinationSeat.id) {
        return NextResponse.json(
          {
            success: true,
            message: `Student is already assigned to Seat ${destinationSeat.seatCode}.`,
            updatedSeat: destinationSeat,
            previousSeat: destinationSeat,
            student,
            membership: currentMembership,
          },
          { status: 200 }
        );
      }

      if (destinationSeat.status === "BLOCKED") {
        return NextResponse.json(
          {
            success: false,
            error: `Target seat ${destinationSeat.seatCode} is blocked for maintenance: ${
              destinationSeat.blockedReason || "Scheduled maintenance"
            }`,
          },
          { status: 409 }
        );
      }

      const effectiveTenantId = student.tenantId || context.tenantId;
      const tenantSeats = db.seats.filter(
        (s) => (s.tenantId || "tenant-apex") === effectiveTenantId
      );
      const tenantStudentIds = new Set(
        db.students
          .filter((s) => (s.tenantId || "tenant-apex") === effectiveTenantId)
          .map((s) => s.id)
      );

      const activeMemberships = (db.memberships || [])
        .filter(
          (m): m is ActiveMembership =>
            "seatId" in m && "shiftId" in m && "startDate" in m && "endDate" in m
        )
        .filter((m) => !m.studentId || tenantStudentIds.has(m.studentId))
        .map((m) => {
          if (m.studentId) return m;
          const owner = db.students.find((s) => s.activeMembership?.id === m.id);
          return {
            ...m,
            studentId: owner?.id,
            studentName: owner?.fullName,
          };
        });

      const tenantShifts = (db.shifts || []).filter(
        (sh) => !sh.tenantId || sh.tenantId === effectiveTenantId
      );
      const collisionResult = validateSeatShiftAvailability(
        destinationSeat.id,
        currentMembership.shiftId,
        currentMembership.startDate,
        currentMembership.endDate,
        activeMemberships,
        {
          excludeStudentId: student.id,
          excludeMembershipId: currentMembership.id,
          seats: tenantSeats,
          shifts: tenantShifts,
        }
      );

      if (!collisionResult.available) {
        return NextResponse.json(
          {
            success: false,
            error:
              collisionResult.conflictReason ||
              `Target seat ${destinationSeat.seatCode} conflicts with an active membership on shift ${currentMembership.shiftName}.`,
          },
          { status: 409 }
        );
      }

      const otherActiveOccupantOnOldSeat = activeMemberships.find(
        (m) =>
          m.seatId === oldSeatId &&
          m.id !== currentMembership.id &&
          (m.status === "ACTIVE" || m.status === "EXPIRING" || m.status === "OVERDUE")
      );

      const oldSeat = db.seats.find((s) => s.id === oldSeatId);
      const releasedOldSeat: Seat | undefined = oldSeat
        ? {
            ...oldSeat,
            status: otherActiveOccupantOnOldSeat ? oldSeat.status : "AVAILABLE",
            currentStudentId: otherActiveOccupantOnOldSeat ? oldSeat.currentStudentId : undefined,
            currentStudentName: otherActiveOccupantOnOldSeat
              ? oldSeat.currentStudentName
              : undefined,
            currentStudentPhone: otherActiveOccupantOnOldSeat
              ? oldSeat.currentStudentPhone
              : undefined,
            currentShiftId: otherActiveOccupantOnOldSeat ? oldSeat.currentShiftId : undefined,
            expiryDate: otherActiveOccupantOnOldSeat ? oldSeat.expiryDate : undefined,
            balanceDue: otherActiveOccupantOnOldSeat ? oldSeat.balanceDue : 0,
            balanceDuePaise: otherActiveOccupantOnOldSeat ? oldSeat.balanceDuePaise : 0,
          }
        : undefined;

      const effectiveDate =
        typeof body.effectiveDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.effectiveDate.trim())
          ? body.effectiveDate.trim()
          : new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

      const startMs = Date.parse(`${currentMembership.startDate}T00:00:00Z`);
      const endMs = Date.parse(`${currentMembership.endDate}T00:00:00Z`);
      const effMs = Date.parse(`${effectiveDate}T00:00:00Z`);
      const totalDays = Number.isFinite(startMs) && Number.isFinite(endMs)
        ? Math.max(1, Math.round((endMs - startMs) / 86_400_000))
        : 30;
      const remainingDays = Number.isFinite(effMs) && Number.isFinite(endMs)
        ? Math.max(0, Math.round((endMs - effMs) / 86_400_000))
        : 0;
      const periodDeltaPaise =
        typeof body.zonePriceDeltaPaise === "number" && Number.isFinite(body.zonePriceDeltaPaise)
          ? Math.round(body.zonePriceDeltaPaise)
          : 0;
      const proRataAdjustmentPaise =
        periodDeltaPaise !== 0 && remainingDays > 0
          ? Math.round((periodDeltaPaise * remainingDays) / totalDays)
          : 0;

      const updatedBalancePaise = Math.max(
        0,
        (currentMembership.balanceDuePaise ?? Math.round((currentMembership.balanceDue || 0) * 100)) +
          proRataAdjustmentPaise
      );
      const updatedFeePaise = Math.max(
        0,
        (currentMembership.feePaise ?? Math.round((currentMembership.fee || 0) * 100)) +
          proRataAdjustmentPaise
      );

      const updatedDestinationSeat: Seat = {
        ...destinationSeat,
        status: "OCCUPIED",
        currentStudentId: student.id,
        currentStudentName: student.fullName,
        currentStudentPhone: student.phone,
        currentShiftId: currentMembership.shiftId,
        expiryDate: currentMembership.endDate,
        balanceDue: Math.round(updatedBalancePaise / 100),
        balanceDuePaise: updatedBalancePaise,
        blockedReason: undefined,
      };

      const updatedMembership: ActiveMembership = {
        ...currentMembership,
        seatId: destinationSeat.id,
        seatCode: destinationSeat.seatCode,
        feePaise: updatedFeePaise,
        fee: Math.round(updatedFeePaise / 100),
        balanceDuePaise: updatedBalancePaise,
        balanceDue: Math.round(updatedBalancePaise / 100),
      };

      const updatedStudent: Student = {
        ...student,
        activeMembership: updatedMembership,
      };

      db.seats = db.seats.map((s) => {
        if (s.id === oldSeatId && releasedOldSeat) return releasedOldSeat;
        if (s.id === destinationSeat.id) return updatedDestinationSeat;
        return s;
      });

      db.students = db.students.map((s) => (s.id === student.id ? updatedStudent : s));
      db.memberships = db.memberships.map((m) =>
        m.id === currentMembership.id ? updatedMembership : m
      );

      db.seatAssignments = [
        ...(db.seatAssignments ?? []).map((sa) =>
          sa.membershipId === currentMembership.id && sa.status === "ACTIVE"
            ? { ...sa, status: "REASSIGNED" as const, releasedAt: effectiveDate, reassignedToSeatId: destinationSeat.id }
            : sa
        ),
        {
          id: `sa-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
          tenantId: effectiveTenantId,
          seatId: destinationSeat.id,
          seatCode: destinationSeat.seatCode,
          studentId: student.id,
          studentName: student.fullName,
          membershipId: currentMembership.id,
          shiftId: currentMembership.shiftId,
          shiftCode: currentMembership.shiftName,
          startDate: effectiveDate,
          endDate: currentMembership.endDate,
          status: "ACTIVE" as const,
          assignedAt: new Date().toISOString(),
        },
      ];

      const reasonText =
        typeof body.reason === "string" && body.reason.trim()
          ? body.reason.trim()
          : "Seat reassignment";

      appendAuditLog(db, {
        tenantId: effectiveTenantId,
        actorId: context.userId,
        actorName: context.userName,
        actorRole: context.role,
        action: "SEAT_REASSIGN",
        entityType: "SEAT",
        entityId: destinationSeat.id,
        details: oldSeat?.seatCode
          ? `Reassigned ${student.fullName} from ${oldSeat.seatCode} to ${destinationSeat.seatCode}`
          : `Assigned ${student.fullName} to Seat ${destinationSeat.seatCode}`,
        beforeState: {
          studentId: student.id,
          oldSeatId,
          oldSeatCode: oldSeat?.seatCode ?? null,
        },
        afterState: {
          studentId: student.id,
          newSeatId: destinationSeat.id,
          newSeatCode: destinationSeat.seatCode,
        },
        reason: reasonText,
      });

      await saveDatabase(db);

      return NextResponse.json(
        {
          success: true,
          message: oldSeat?.seatCode
            ? `Reassigned ${student.fullName} to Seat ${destinationSeat.seatCode}.`
            : `Assigned ${student.fullName} to Seat ${destinationSeat.seatCode}.`,
          effectiveDate,
          remainingDays,
          proRataAdjustmentPaise,
          updatedSeat: updatedDestinationSeat,
          previousSeat: releasedOldSeat,
          student: updatedStudent,
          membership: updatedMembership,
        },
        { status: 200 }
      );
    } catch (error: unknown) {
      return NextResponse.json(
        {
          success: false,
          error: error instanceof Error ? error.message : "Failed to reassign seat",
        },
        { status: 500 }
      );
    }
  });
}
