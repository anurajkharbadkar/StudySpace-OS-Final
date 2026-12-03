import { NextResponse } from "next/server";
import { getDatabase, saveDatabase, logAuditEvent } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest, assertTenantIsolation } from "@/lib/auth";
import type { Seat } from "@/types";

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    try {
      const auth = await authorizeRequest(request, "SEAT_LAYOUT_EDIT");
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

      const { seatId, action } = body;
      const reason =
        typeof body.blockedReason === "string"
          ? body.blockedReason
          : typeof body.reason === "string"
            ? body.reason
            : "";

      if (!seatId || typeof seatId !== "string") {
        return NextResponse.json(
          { success: false, error: "seatId is required" },
          { status: 400 }
        );
      }

      const db = await getDatabase();
      const seat = db.seats.find((s) => s.id === seatId.trim());
      if (!seat) {
        return NextResponse.json(
          { success: false, error: `Seat "${seatId}" not found` },
          { status: 404 }
        );
      }

      const isolation = assertTenantIsolation(request, seat.tenantId);
      if (!isolation.authorized) {
        return NextResponse.json(
          { success: false, error: isolation.error },
          { status: 403 }
        );
      }

      const effectiveTenantId = seat.tenantId || context.tenantId;

      let willBlock: boolean;
      if (action === "BLOCK") {
        willBlock = true;
      } else if (action === "UNBLOCK") {
        willBlock = false;
      } else {
        willBlock = seat.status !== "BLOCKED";
      }

      if (willBlock) {
        if (seat.status === "OCCUPIED" || seat.currentStudentId) {
          return NextResponse.json(
            {
              success: false,
              error: `Cannot block Seat ${seat.seatCode}: seat is currently occupied by an active student.`,
            },
            { status: 409 }
          );
        }

        if (reason.trim().length < 3) {
          return NextResponse.json(
            {
              success: false,
              error:
                "A valid maintenance reason (minimum 3 characters) is required to block a seat.",
            },
            { status: 400 }
          );
        }

        const updatedSeat: Seat = {
          ...seat,
          status: "BLOCKED",
          blockedReason: reason.trim(),
        };

        db.seats = db.seats.map((s) => (s.id === seat.id ? updatedSeat : s));
        await saveDatabase(db);

        await logAuditEvent({
          tenantId: effectiveTenantId,
          actorId: context.userId,
          actorName: context.userName,
          actorRole: context.role,
          action: "SEAT_BLOCK",
          entityType: "SEAT",
          entityId: seat.id,
          details: `Blocked Seat ${seat.seatCode} for maintenance: ${reason.trim()}`,
          beforeState: { status: seat.status, blockedReason: seat.blockedReason ?? null },
          afterState: { status: updatedSeat.status, blockedReason: updatedSeat.blockedReason },
          reason: reason.trim(),
        });

        return NextResponse.json(
          {
            success: true,
            action: "BLOCKED",
            seat: updatedSeat,
            updatedSeat,
          },
          { status: 200 }
        );
      } else {
        const activeOccupant = db.students.find(
          (s) =>
            (s.tenantId || "tenant-apex") === effectiveTenantId &&
            s.activeMembership &&
            s.activeMembership.seatId === seat.id &&
            (s.status === "ACTIVE" || s.status === "EXPIRING" || s.status === "OVERDUE")
        );

        let restoredStatus: Seat["status"] = "AVAILABLE";
        if (activeOccupant && activeOccupant.activeMembership) {
          restoredStatus =
            activeOccupant.activeMembership.balanceDue > 0 ? "EXPIRING" : "OCCUPIED";
        }

        const updatedSeat: Seat = {
          ...seat,
          status: restoredStatus,
          blockedReason: undefined,
        };

        db.seats = db.seats.map((s) => (s.id === seat.id ? updatedSeat : s));
        await saveDatabase(db);

        const unblockReason = reason.trim() || "Maintenance completed";

        await logAuditEvent({
          tenantId: effectiveTenantId,
          actorId: context.userId,
          actorName: context.userName,
          actorRole: context.role,
          action: "SEAT_UNBLOCK",
          entityType: "SEAT",
          entityId: seat.id,
          details: `Unblocked Seat ${seat.seatCode} (restored to ${restoredStatus})`,
          beforeState: { status: seat.status, blockedReason: seat.blockedReason ?? null },
          afterState: { status: updatedSeat.status, blockedReason: null },
          reason: unblockReason,
        });

        return NextResponse.json(
          {
            success: true,
            action: "UNBLOCKED",
            seat: updatedSeat,
            updatedSeat,
          },
          { status: 200 }
        );
      }
    } catch (error: unknown) {
      return NextResponse.json(
        {
          success: false,
          error: error instanceof Error ? error.message : "Failed to update seat maintenance",
        },
        { status: 500 }
      );
    }
  });
}
