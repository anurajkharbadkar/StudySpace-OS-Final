import type {
  DoorClockPosition,
  RoomLayout,
  RoomLayoutCell,
  Seat,
  SeatZone,
  SeatingType,
} from "@/types";

export interface GenerateRangeParams {
  tenantId: string;
  roomId?: string;
  roomName: string;
  floor: number;
  rowStartChar?: string;
  rowCount: number;
  seatsPerRow: number;
  aisleAfterCols?: number[]; // 1-based seat column indices after which an AISLE column is inserted
  zone: SeatZone;
  seatingType: SeatingType;
  codePrefix?: string;
}

export interface GenerateRangeResult {
  layout: RoomLayout;
  seats: Seat[];
}

export const ZONE_LABELS: Record<string, string> = {
  AC_SILENT: "AC Silent Zone",
  NON_AC: "Non-AC General",
  PREMIUM_CUBICLE: "Premium Cubicles",
  DISCUSSION: "Discussion Zone",
  WOMEN_ONLY: "Women-Only Zone",
};

/**
 * Formats a seat/room zone identifier into a human-readable label.
 * Supports legacy preset keys as well as any custom user-defined zone name.
 */
export function formatZoneLabel(zone?: string): string {
  if (!zone || !zone.trim()) return "General";
  const trimmed = zone.trim();
  return ZONE_LABELS[trimmed] ?? trimmed;
}

/**
 * Generates a BookMyShow-style 2D RoomLayout and Seat inventory by row/column range,
 * automatically inserting AISLE walkway columns where specified.
 */
export function generateRoomLayoutByRange(
  params: GenerateRangeParams
): GenerateRangeResult {
  const rowCount = Math.min(26, Math.max(1, Math.floor(params.rowCount)));
  const seatsPerRow = Math.min(30, Math.max(1, Math.floor(params.seatsPerRow)));
  const startCharCode = (params.rowStartChar || "A")
    .trim()
    .toUpperCase()
    .charCodeAt(0);
  const baseChar =
    startCharCode >= 65 && startCharCode <= 90 ? startCharCode : 65;

  const aisleSet = new Set(
    (params.aisleAfterCols ?? []).filter((c) => c >= 1 && c < seatsPerRow)
  );
  const totalCols = seatsPerRow + aisleSet.size;

  const roomId =
    params.roomId || `room-${params.tenantId}-f${params.floor}`;
  const prefix = (params.codePrefix ?? "").trim().toUpperCase();

  const seats: Seat[] = [];
  const cells: RoomLayoutCell[] = [];

  for (let r = 0; r < rowCount; r++) {
    const rowLabel = String.fromCharCode(Math.min(90, baseChar + r));
    let gridCol = 0;

    for (let sCol = 1; sCol <= seatsPerRow; sCol++) {
      const seatNum = String(sCol).padStart(2, "0");
      const seatCode = prefix ? `${prefix}${rowLabel}-${seatNum}` : `${rowLabel}-${seatNum}`;
      const seatId = `seat-${params.tenantId}-f${params.floor}-${seatCode.toLowerCase()}`;

      seats.push({
        id: seatId,
        tenantId: params.tenantId,
        roomId,
        seatCode,
        floor: params.floor,
        zone: params.zone,
        rowIndex: r,
        colIndex: gridCol,
        rowLabel,
        isActive: true,
        type: params.seatingType,
        status: "AVAILABLE",
      });

      cells.push({
        row: r,
        col: gridCol,
        cellType: "SEAT",
        seatId,
      });

      gridCol++;

      if (aisleSet.has(sCol)) {
        cells.push({
          row: r,
          col: gridCol,
          cellType: "AISLE",
          label: "Aisle",
        });
        gridCol++;
      }
    }
  }

  const layout: RoomLayout = {
    id: roomId,
    tenantId: params.tenantId,
    name: params.roomName.trim() || `Floor ${params.floor} Hall`,
    floor: params.floor,
    rows: rowCount,
    cols: totalCols,
    aisleAfterCols: Array.from(aisleSet).sort((a, b) => a - b),
    cells,
    updatedAt: new Date().toISOString(),
  };

  return { layout, seats };
}

/**
 * Derives a BookMyShow-style 2D RoomLayout from an existing flat list of seats
 * (e.g. legacy S-001..S-080 seed data) with a central aisle after every 4th seat.
 */
export function deriveDefaultRoomLayoutFromSeats(
  floorSeats: Seat[],
  floor: number,
  tenantId: string
): RoomLayout {
  const activeSeats = floorSeats.filter((s) => s.isActive !== false);
  const seatsPerRow = 8;
  const aisleAfter = 4;
  const totalCols = seatsPerRow + 1; // 4 seats + 1 aisle + 4 seats
  const rows = Math.max(1, Math.ceil(activeSeats.length / seatsPerRow));
  const cells: RoomLayoutCell[] = [];

  for (let r = 0; r < rows; r++) {
    let gridCol = 0;
    for (let c = 0; c < seatsPerRow; c++) {
      const seatIdx = r * seatsPerRow + c;
      const seat = activeSeats[seatIdx];
      if (seat) {
        cells.push({
          row: r,
          col: gridCol,
          cellType: "SEAT",
          seatId: seat.id,
        });
      }
      gridCol++;

      if (c + 1 === aisleAfter) {
        cells.push({
          row: r,
          col: gridCol,
          cellType: "AISLE",
          label: "Aisle",
        });
        gridCol++;
      }
    }
  }

  return {
    id: `room-${tenantId}-f${floor}`,
    tenantId,
    name: floor === 1 ? "Floor 1 — Main Study Hall" : "Floor 2 — Reading & Pods",
    floor,
    rows,
    cols: totalCols,
    aisleAfterCols: [aisleAfter],
    cells,
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

/**
 * Derives a canonical seat code from its row and 1-based seat position in that row.
 * Examples:
 * - Floor 1, Room 1, row 0 (A), 1st seat -> "A-01"
 * - Floor 2, Room 1, row 1 (B), 3rd seat -> "F2-B-03"
 * - Floor 2, Room 2, row 0 (A), 2nd seat -> "F2R2-A-02"
 */
export function deriveSeatCodeFromRowCol(params: {
  row: number;
  seatOrderInRow: number;
  floor: number;
  roomIndexOnFloor?: number;
}): { seatCode: string; rowLabel: string } {
  const rowLabel = String.fromCharCode(65 + (Math.max(0, params.row) % 26));
  const seatNum = String(Math.max(1, params.seatOrderInRow)).padStart(2, "0");
  const roomIdx = Math.max(1, params.roomIndexOnFloor ?? 1);
  const floorPrefix = params.floor > 1 ? `F${params.floor}` : "";
  const roomPrefix = roomIdx > 1 ? `R${roomIdx}` : "";
  const combinedPrefix = `${floorPrefix}${roomPrefix}`;
  const seatCode = combinedPrefix
    ? `${combinedPrefix}-${rowLabel}-${seatNum}`
    : `${rowLabel}-${seatNum}`;
  return { seatCode, rowLabel };
}

/**
 * Computes auto-derived seat codes and coordinates for every SEAT cell in a RoomLayout
 * based on row index and sorted seat column order within each row.
 */
export function deriveRoomSeatAssignments(
  room: RoomLayout,
  floor: number,
  roomIndexOnFloor = 1
): Map<
  string,
  { seatCode: string; rowLabel: string; rowIndex: number; colIndex: number }
> {
  const result = new Map<
    string,
    { seatCode: string; rowLabel: string; rowIndex: number; colIndex: number }
  >();
  const rowsMap = new Map<number, RoomLayoutCell[]>();

  for (const cell of room.cells) {
    if (cell.cellType !== "SEAT" || !cell.seatId) continue;
    const list = rowsMap.get(cell.row) ?? [];
    list.push(cell);
    rowsMap.set(cell.row, list);
  }

  for (const [row, rowCells] of rowsMap.entries()) {
    const sorted = [...rowCells].sort((a, b) => a.col - b.col);
    sorted.forEach((cell, idx) => {
      if (!cell.seatId) return;
      const { seatCode, rowLabel } = deriveSeatCodeFromRowCol({
        row,
        seatOrderInRow: idx + 1,
        floor,
        roomIndexOnFloor,
      });
      result.set(cell.seatId, {
        seatCode,
        rowLabel,
        rowIndex: cell.row,
        colIndex: cell.col,
      });
    });
  }

  return result;
}

const VALID_DOOR_POSITIONS = new Set<number>([12, 3, 6, 9]);

/**
 * Extracts the architectural door clock position (12, 3, 6, 9) from a RoomLayout.
 */
export function getRoomDoorPosition(room: RoomLayout): DoorClockPosition | null {
  if (room.doorPosition && VALID_DOOR_POSITIONS.has(room.doorPosition)) {
    return room.doorPosition;
  }
  const sentinel = room.cells.find((c) => c.row === -1 && c.cellType === "DOOR");
  if (sentinel?.label) {
    const parsed = Number(sentinel.label);
    if (VALID_DOOR_POSITIONS.has(parsed)) {
      return parsed as DoorClockPosition;
    }
  }
  return null;
}

/**
 * Updates a RoomLayout's architectural door clock position (persisted in cellsJson).
 */
export function setRoomDoorPosition(
  room: RoomLayout,
  position: DoorClockPosition | null
): RoomLayout {
  const cleanedCells = room.cells.filter(
    (c) => !(c.row === -1 && c.cellType === "DOOR")
  );
  if (position === null) {
    return {
      ...room,
      doorPosition: null,
      cells: cleanedCells,
    };
  }
  return {
    ...room,
    doorPosition: position,
    cells: [
      ...cleanedCells,
      { row: -1, col: 0, cellType: "DOOR", label: String(position) },
    ],
  };
}
