import { NextResponse } from "next/server";
import { getDatabase, saveDatabase, logAuditEvent } from "@/lib/db";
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

      const updatedDestinationSeat: Seat = {
        ...destinationSeat,
        status: "OCCUPIED",
        currentStudentId: student.id,
        currentStudentName: student.fullName,
        currentStudentPhone: student.phone,
        currentShiftId: currentMembership.shiftId,
        expiryDate: currentMembership.endDate,
        balanceDue: currentMembership.balanceDue,
        balanceDuePaise: currentMembership.balanceDuePaise,
        blockedReason: undefined,
      };

      const updatedMembership: ActiveMembership = {
        ...currentMembership,
        seatId: destinationSeat.id,
        seatCode: destinationSeat.seatCode,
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

      await saveDatabase(db);

      const reasonText =
        typeof body.reason === "string" && body.reason.trim()
          ? body.reason.trim()
          : "Seat reassignment";

      await logAuditEvent({
        tenantId: effectiveTenantId,
        actorId: context.userId,
        actorName: context.userName,
        actorRole: context.role,
        action: "SEAT_REASSIGN",
        entityType: "SEAT",
        entityId: destinationSeat.id,
        details: `Reassigned ${student.fullName} from ${oldSeat?.seatCode || oldSeatId} to ${destinationSeat.seatCode}`,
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

      return NextResponse.json(
        {
          success: true,
          message: `Reassigned ${student.fullName} to Seat ${destinationSeat.seatCode}.`,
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
