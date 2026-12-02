import type { Seat, Student } from "@/types";

export interface FloatingCapacityResult {
  totalFlexibleSeats: number;
  activeFloatingMembers: number;
  availableFloatingSlots: number;
  canAdmitFloating: boolean;
}

/**
 * Computes remaining Floating (FLEXIBLE) seating capacity for a given shift (and optional floor)
 * so floating passes never oversell physical flexible desks.
 */
export function evaluateFloatingCapacity(params: {
  seats: Seat[];
  students: Student[];
  shiftId: string;
  floor?: number;
}): FloatingCapacityResult {
  const flexibleSeats = params.seats.filter(
    (s) =>
      s.isActive !== false &&
      s.type === "FLEXIBLE" &&
      s.status !== "BLOCKED" &&
      (params.floor === undefined || s.floor === params.floor)
  );

  const flexibleSeatIds = new Set(flexibleSeats.map((s) => s.id));

  const activeFloatingMembers = params.students.filter((st) => {
    const m = st.activeMembership;
    if (!m || m.status !== "ACTIVE") return false;
    if (m.shiftId !== params.shiftId && m.shiftId !== "shift-fullday") {
      return false;
    }
    return flexibleSeatIds.has(m.seatId);
  }).length;

  const totalFlexibleSeats = flexibleSeats.length;
  const availableFloatingSlots = Math.max(
    0,
    totalFlexibleSeats - activeFloatingMembers
  );

  return {
    totalFlexibleSeats,
    activeFloatingMembers,
    availableFloatingSlots,
    canAdmitFloating: availableFloatingSlots > 0,
  };
}
