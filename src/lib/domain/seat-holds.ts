import crypto from "crypto";

export interface SeatHoldRecord {
  id: string;
  tenantId: string;
  seatId: string;
  shiftId: string;
  holderRef: string; // phone or studentId or orderId
  expiresAt: string; // ISO
  createdAt: string; // ISO
}

export function pruneExpiredHolds(
  holds: readonly SeatHoldRecord[],
  nowMs: number = Date.now()
): SeatHoldRecord[] {
  return holds.filter((h) => Date.parse(h.expiresAt) > nowMs);
}

export function isSeatHeldForShift(
  holds: readonly SeatHoldRecord[],
  seatId: string,
  shiftId: string,
  excludeHolderRef?: string,
  nowMs: number = Date.now()
): SeatHoldRecord | null {
  const active = pruneExpiredHolds(holds, nowMs);
  return (
    active.find(
      (h) =>
        h.seatId === seatId &&
        h.shiftId === shiftId &&
        (!excludeHolderRef || h.holderRef !== excludeHolderRef)
    ) || null
  );
}

export function createSeatHoldRecord(params: {
  tenantId: string;
  seatId: string;
  shiftId: string;
  holderRef: string;
  holdMinutes?: number;
  nowMs?: number;
}): SeatHoldRecord {
  const now = params.nowMs ?? Date.now();
  const ttlMs = Math.max(1, params.holdMinutes ?? 10) * 60_000;
  return {
    id: `hold-${now}-${crypto.randomUUID().slice(0, 6)}`,
    tenantId: params.tenantId,
    seatId: params.seatId,
    shiftId: params.shiftId,
    holderRef: params.holderRef,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttlMs).toISOString(),
  };
}
