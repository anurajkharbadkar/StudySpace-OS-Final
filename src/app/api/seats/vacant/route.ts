import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { getTenantDatabase } from "@/lib/db";
import { validateSeatShiftAvailability } from "@/lib/domain/shift-collision";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import { isShiftsEnabled } from "@/lib/domain/tenant-meta";
import type { ActiveMembership } from "@/types";

function getIstTodayDate(): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000)
    .toISOString()
    .slice(0, 10);
}

export async function GET(request: Request) {
  const auth = await authorizeRequest(request, "SEAT_ALLOCATE");
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;

  const { searchParams } = new URL(request.url);
  const requestedShiftId = searchParams.get("shiftId")?.trim();
  const startDate = searchParams.get("startDate")?.trim() || getIstTodayDate();
  const endDate = searchParams.get("endDate")?.trim() || startDate;
  const floorParam = searchParams.get("floor");
  const zoneParam = searchParams.get("zone")?.trim();

  const db = await getTenantDatabase(sec.tenantId);
  const shiftsEnabled = isShiftsEnabled(db, sec.tenantId);
  const shiftId = shiftsEnabled
    ? requestedShiftId || db.shifts[0]?.id || "shift-morning"
    : requestedShiftId || "ALL";
  const resolvedShiftCode =
    shiftId === "ALL"
      ? "FULL"
      : db.shifts.find((sh) => sh.id === shiftId)?.code || shiftId;
  const activeMemberships = (db.memberships ?? []).filter(
    (m): m is ActiveMembership =>
      "seatId" in m && "shiftId" in m && "startDate" in m && "endDate" in m
  );

  const candidateSeats = db.seats.filter((seat) => {
    if (seat.isActive === false || seat.status === "BLOCKED") return false;
    if (floorParam && seat.floor !== Number(floorParam)) return false;
    if (zoneParam && seat.zone !== zoneParam) return false;
    return true;
  });

  const vacantSeats = candidateSeats.filter((seat) => {
    const check = validateSeatShiftAvailability(
      seat.id,
      resolvedShiftCode,
      startDate,
      endDate,
      activeMemberships,
      { seats: db.seats, shifts: db.shifts }
    );
    return check.available;
  });

  return NextResponse.json({
    success: true,
    tenantId: sec.tenantId,
    shiftId,
    startDate,
    endDate,
    totalCandidates: candidateSeats.length,
    vacantCount: vacantSeats.length,
    vacantSeats,
  });
}
