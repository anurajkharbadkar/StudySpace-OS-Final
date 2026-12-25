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

export type AislePreset = "NONE" | "CENTER" | "DOUBLE";
export type NumberingMode = "ROW_COL" | "SEQUENTIAL";

export interface GridSizingPlan {
  rows: number;
  seatsPerRow: number;
  aisleAfterCols: number[];
  totalCols: number;
  emptySlots: number;
  seatCount: number;
}

export interface RoomBlueprintInput {
  roomId?: string;
  name: string;
  zone: SeatZone;
  seatingType: SeatingType;
  sizingMode: "COUNT" | "DIMENSIONS";
  targetSeatCount?: number;
  rows?: number;
  cols?: number;
  aislePreset?: AislePreset;
  aisleAfterCols?: number[];
  doorPosition?: DoorClockPosition | null;
  includeReceptionDesk?: boolean;
  codePrefix?: string;
  preserveExisting?: boolean;
}

export interface FloorBlueprintInput {
  floorNumber: number;
  label?: string;
  rooms: RoomBlueprintInput[];
}

export interface BranchBlueprintResult {
  layouts: RoomLayout[];
  seats: Seat[];
  deactivatedSeatIds: string[];
  preservedRoomIds: string[];
}

/**
 * Resolves aisle column dividers (1-based seat column indices) from either explicit
 * custom column indices or a preset (`NONE`, `CENTER`, `DOUBLE`).
 */
export function resolveAisleAfterCols(
  seatsPerRow: number,
  aislePreset: AislePreset = "CENTER",
  customAisleAfterCols?: number[]
): number[] {
  if (Array.isArray(customAisleAfterCols)) {
    return Array.from(
      new Set(
        customAisleAfterCols
          .map((n) => Math.floor(n))
          .filter((n) => Number.isFinite(n) && n >= 1 && n < seatsPerRow)
      )
    ).sort((a, b) => a - b);
  }
  if (aislePreset === "NONE" || seatsPerRow < 4) return [];
  if (aislePreset === "DOUBLE") {
    if (seatsPerRow >= 6) {
      return Array.from(
        new Set([
          Math.floor(seatsPerRow / 3),
          Math.floor((2 * seatsPerRow) / 3),
        ])
      ).filter((n) => n >= 1 && n < seatsPerRow);
    }
    return [Math.floor(seatsPerRow / 2)];
  }
  return [Math.floor(seatsPerRow / 2)];
}

/**
 * Generates walkway aisles after every 2 seat columns (`[2, 4, 6, ...]`),
 * arranging desks into pairs of two side-by-side.
 */
export function buildPairedAisleAfterCols(seatsPerRow: number): number[] {
  const aisles: number[] = [];
  for (let col = 2; col < seatsPerRow; col += 2) {
    aisles.push(col);
  }
  return aisles;
}

/**
 * Computes clean rectangular grid dimensions (`rows x seatsPerRow` + walkway aisles)
 * for a requested total seat count without generating phantom extra seats.
 */
export function calculateGridFromSeatCount(
  rawSeatCount: number,
  aislePreset: AislePreset = "CENTER",
  customAisleAfterCols?: number[]
): GridSizingPlan {
  const seatCount = Math.min(500, Math.max(1, Math.floor(rawSeatCount || 1)));

  if (seatCount <= 4) {
    const aisleAfterCols = Array.isArray(customAisleAfterCols)
      ? resolveAisleAfterCols(seatCount, aislePreset, customAisleAfterCols)
      : [];
    return {
      rows: 1,
      seatsPerRow: seatCount,
      aisleAfterCols,
      totalCols: seatCount + aisleAfterCols.length,
      emptySlots: 0,
      seatCount,
    };
  }
  if (seatCount <= 6) {
    const seatsPerRow = 3;
    const rows = Math.ceil(seatCount / seatsPerRow);
    const aisleAfterCols = Array.isArray(customAisleAfterCols)
      ? resolveAisleAfterCols(seatsPerRow, aislePreset, customAisleAfterCols)
      : [];
    return {
      rows,
      seatsPerRow,
      aisleAfterCols,
      totalCols: seatsPerRow + aisleAfterCols.length,
      emptySlots: rows * seatsPerRow - seatCount,
      seatCount,
    };
  }

  const minCols = seatCount <= 16 ? 4 : seatCount <= 40 ? 6 : 8;
  const maxCols = seatCount <= 36 ? 8 : seatCount <= 96 ? 10 : seatCount <= 180 ? 12 : 16;

  let bestCols = Math.min(maxCols, Math.max(minCols, Math.round(Math.sqrt(seatCount * 1.4))));
  let bestScore = Number.POSITIVE_INFINITY;

  for (let c = minCols; c <= maxCols; c++) {
    const r = Math.ceil(seatCount / c);
    if (r > 26) continue;
    const waste = r * c - seatCount;
    const targetCols = seatCount <= 24 ? 6 : seatCount <= 80 ? 8 : seatCount <= 160 ? 10 : 12;
    const widthPenalty = Math.abs(c - targetCols) * 0.6;
    const symmetryPenalty =
      aislePreset === "CENTER" && c % 2 !== 0
        ? 1.5
        : aislePreset === "DOUBLE" && c % 3 !== 0
        ? 1.5
        : 0;
    const aspectPenalty = r > c * 1.6 ? (r - c * 1.6) * 0.8 : 0;
    const score = waste * 1.1 + widthPenalty + symmetryPenalty + aspectPenalty;
    if (score < bestScore) {
      bestScore = score;
      bestCols = c;
    }
  }

  const rows = Math.min(26, Math.max(1, Math.ceil(seatCount / bestCols)));
  const aisleAfterCols = resolveAisleAfterCols(
    bestCols,
    aislePreset,
    customAisleAfterCols
  );
  const totalCols = bestCols + aisleAfterCols.length;
  return {
    rows,
    seatsPerRow: bestCols,
    aisleAfterCols,
    totalCols,
    emptySlots: Math.max(0, rows * bestCols - seatCount),
    seatCount,
  };
}

function allocateUniqueSeatCode(
  preferredCode: string,
  usedCodes: Set<string>,
  fallbackPrefix: string
): string {
  const clean = preferredCode.trim().toUpperCase();
  if (!usedCodes.has(clean)) {
    usedCodes.add(clean);
    return clean;
  }
  let suffix = 2;
  while (usedCodes.has(`${fallbackPrefix}${clean}-${suffix}`)) {
    suffix++;
  }
  const unique = `${fallbackPrefix}${clean}-${suffix}`;
  usedCodes.add(unique);
  return unique;
}

/**
 * Compiles a complete multi-floor, multi-room library blueprint into canonical
 * RoomLayout[] and Seat[] collections. Preserves occupied rooms safely and supports
 * non-destructive capacity expansion on existing rooms.
 */
export function buildBranchBlueprint(params: {
  tenantId: string;
  branchId: string;
  floors: FloorBlueprintInput[];
  numberingMode: NumberingMode;
  sequentialPrefix?: string;
  existingLayouts?: RoomLayout[];
  existingSeats?: Seat[];
  occupiedSeatIds?: Set<string>;
  stamp?: string;
}): BranchBlueprintResult {
  const {
    tenantId,
    branchId,
    floors,
    numberingMode,
    sequentialPrefix = "S-",
    existingLayouts = [],
    existingSeats = [],
    occupiedSeatIds = new Set<string>(),
    stamp = Date.now().toString(36),
  } = params;

  const layouts: RoomLayout[] = [];
  const seats: Seat[] = [];
  const preservedRoomIds: string[] = [];

  const existingLayoutMap = new Map(existingLayouts.map((l) => [l.id, l]));
  const existingSeatsByRoom = new Map<string, Seat[]>();
  for (const s of existingSeats) {
    if (s.isActive === false) continue;
    const rid = s.roomId || `room-${tenantId}-f${s.floor}`;
    const list = existingSeatsByRoom.get(rid) ?? [];
    list.push(s);
    existingSeatsByRoom.set(rid, list);
  }

  // Reserve codes from preserved/locked rooms first so new rooms never collide
  const usedCodes = new Set<string>();
  const keptRoomIds = new Set<string>();
  for (const fl of floors) {
    for (const roomInput of fl.rooms) {
      if (!roomInput.roomId) continue;
      const existingLayout = existingLayoutMap.get(roomInput.roomId);
      const roomSeats = existingSeatsByRoom.get(roomInput.roomId) ?? [];
      const hasOccupied = roomSeats.some((s) => occupiedSeatIds.has(s.id));
      if (existingLayout && (roomInput.preserveExisting || hasOccupied)) {
        keptRoomIds.add(existingLayout.id);
        for (const s of roomSeats) {
          usedCodes.add(s.seatCode.toUpperCase());
        }
      }
    }
  }

  // Determine next sequential counter past any locked sequential codes
  let seqCounter = 1;
  const seqCleanPrefix = (sequentialPrefix ?? "S-").trim().toUpperCase();
  if (numberingMode === "SEQUENTIAL") {
    for (const code of usedCodes) {
      const m = code.match(/(\d+)$/);
      if (m) {
        seqCounter = Math.max(seqCounter, parseInt(m[1], 10) + 1);
      }
    }
  }

  const branchSlug = (branchId || tenantId).replace(/[^a-z0-9]/gi, "").slice(-8).toLowerCase() || "br";

  const sortedFloors = [...floors].sort((a, b) => a.floorNumber - b.floorNumber);
  for (const fl of sortedFloors) {
    const floorNumber = Math.max(1, Math.floor(fl.floorNumber));
    const roomCountOnFloor = fl.rooms.length;

    fl.rooms.forEach((roomInput, roomIdx) => {
      const roomOrder = roomIdx + 1;
      const existingLayout = roomInput.roomId
        ? existingLayoutMap.get(roomInput.roomId)
        : undefined;
      const existingRoomSeats = roomInput.roomId
        ? existingSeatsByRoom.get(roomInput.roomId) ?? []
        : [];
      const hasOccupied = existingRoomSeats.some((s) => occupiedSeatIds.has(s.id));

      // Calculate target grid dimensions
      const sizing: GridSizingPlan =
        roomInput.sizingMode === "DIMENSIONS"
          ? (() => {
              const r = Math.min(26, Math.max(1, Math.floor(roomInput.rows ?? 4)));
              const c = Math.min(24, Math.max(1, Math.floor(roomInput.cols ?? 6)));
              const aisles = resolveAisleAfterCols(
                c,
                roomInput.aislePreset ?? "NONE",
                roomInput.aisleAfterCols
              );
              return {
                rows: r,
                seatsPerRow: c,
                aisleAfterCols: aisles,
                totalCols: c + aisles.length,
                emptySlots: 0,
                seatCount: r * c,
              };
            })()
          : calculateGridFromSeatCount(
              roomInput.targetSeatCount ?? 24,
              roomInput.aislePreset ?? "CENTER",
              roomInput.aisleAfterCols
            );

      // Safe preservation or non-destructive capacity expansion for occupied rooms
      if (existingLayout && hasOccupied) {
        if (roomInput.preserveExisting) {
          layouts.push({
            ...existingLayout,
            branchId,
            floor: floorNumber,
            name: roomInput.name.trim() || existingLayout.name,
            zone: roomInput.zone || existingLayout.zone || "AC_SILENT",
            displayOrder: roomIdx,
            updatedAt: new Date().toISOString(),
          });
          seats.push(
            ...existingRoomSeats.map((s) => ({
              ...s,
              branchId,
              floor: floorNumber,
            }))
          );
          preservedRoomIds.push(existingLayout.id);
          return;
        }

        if (sizing.seatCount < existingRoomSeats.length) {
          throw new Error(
            `Cannot shrink "${existingLayout.name}" (Floor ${floorNumber}) below ${existingRoomSeats.length} existing seats while seats are occupied.`
          );
        }

        if (sizing.seatCount === existingRoomSeats.length) {
          layouts.push({
            ...existingLayout,
            branchId,
            floor: floorNumber,
            name: roomInput.name.trim() || existingLayout.name,
            zone: roomInput.zone || existingLayout.zone || "AC_SILENT",
            displayOrder: roomIdx,
            updatedAt: new Date().toISOString(),
          });
          seats.push(
            ...existingRoomSeats.map((s) => ({
              ...s,
              branchId,
              floor: floorNumber,
            }))
          );
          preservedRoomIds.push(existingLayout.id);
          return;
        }

        // Additive expansion: keep all existing cells & seats intact, append new seats cleanly
        const targetRows = Math.max(existingLayout.rows, sizing.rows);
        const targetCols = Math.max(existingLayout.cols, sizing.totalCols);
        const occupiedCoords = new Set(
          existingLayout.cells.map((c) => `${c.row}:${c.col}`)
        );
        const extraNeeded = sizing.seatCount - existingRoomSeats.length;
        const nextCells: RoomLayoutCell[] = [...existingLayout.cells];
        const nextSeats: Seat[] = existingRoomSeats.map((s) => ({
          ...s,
          branchId,
          floor: floorNumber,
        }));

        let added = 0;
        for (let r = 0; r < targetRows && added < extraNeeded; r++) {
          for (let c = 0; c < targetCols && added < extraNeeded; c++) {
            if (occupiedCoords.has(`${r}:${c}`)) continue;
            const rowLabel = String.fromCharCode(65 + (r % 26));
            const rawCode =
              numberingMode === "SEQUENTIAL"
                ? `${seqCleanPrefix}${String(seqCounter++).padStart(3, "0")}`
                : deriveSeatCodeFromRowCol({
                    row: r,
                    seatOrderInRow: c + 1,
                    floor: floorNumber,
                    roomIndexOnFloor: roomCountOnFloor > 1 ? roomOrder : 1,
                  }).seatCode;
            const seatCode = allocateUniqueSeatCode(
              rawCode,
              usedCodes,
              `F${floorNumber}R${roomOrder}-`
            );
            const seatId = `seat-${branchSlug}-f${floorNumber}-r${roomOrder}-${stamp}-exp-${added}`;
            nextSeats.push({
              id: seatId,
              tenantId,
              branchId,
              roomId: existingLayout.id,
              seatCode,
              floor: floorNumber,
              zone: roomInput.zone || existingLayout.zone || "AC_SILENT",
              rowIndex: r,
              colIndex: c,
              rowLabel,
              isActive: true,
              type: roomInput.seatingType || "DEDICATED",
              status: "AVAILABLE",
            });
            nextCells.push({
              row: r,
              col: c,
              cellType: "SEAT",
              seatId,
            });
            occupiedCoords.add(`${r}:${c}`);
            added++;
          }
        }

        // Expand rows if needed to fit remaining extra seats
        let expandRow = targetRows;
        while (added < extraNeeded && expandRow < 26) {
          for (let c = 0; c < targetCols && added < extraNeeded; c++) {
            const rowLabel = String.fromCharCode(65 + (expandRow % 26));
            const rawCode =
              numberingMode === "SEQUENTIAL"
                ? `${seqCleanPrefix}${String(seqCounter++).padStart(3, "0")}`
                : deriveSeatCodeFromRowCol({
                    row: expandRow,
                    seatOrderInRow: c + 1,
                    floor: floorNumber,
                    roomIndexOnFloor: roomCountOnFloor > 1 ? roomOrder : 1,
                  }).seatCode;
            const seatCode = allocateUniqueSeatCode(
              rawCode,
              usedCodes,
              `F${floorNumber}R${roomOrder}-`
            );
            const seatId = `seat-${branchSlug}-f${floorNumber}-r${roomOrder}-${stamp}-exp-${added}`;
            nextSeats.push({
              id: seatId,
              tenantId,
              branchId,
              roomId: existingLayout.id,
              seatCode,
              floor: floorNumber,
              zone: roomInput.zone || existingLayout.zone || "AC_SILENT",
              rowIndex: expandRow,
              colIndex: c,
              rowLabel,
              isActive: true,
              type: roomInput.seatingType || "DEDICATED",
              status: "AVAILABLE",
            });
            nextCells.push({
              row: expandRow,
              col: c,
              cellType: "SEAT",
              seatId,
            });
            added++;
          }
          expandRow++;
        }

        layouts.push({
          ...existingLayout,
          branchId,
          floor: floorNumber,
          name: roomInput.name.trim() || existingLayout.name,
          zone: roomInput.zone || existingLayout.zone || "AC_SILENT",
          displayOrder: roomIdx,
          rows: Math.max(targetRows, expandRow),
          cols: targetCols,
          cells: nextCells,
          updatedAt: new Date().toISOString(),
        });
        seats.push(...nextSeats);
        preservedRoomIds.push(existingLayout.id);
        return;
      }

      // Fresh generation (new room or fully vacant room)
      const roomId =
        roomInput.roomId ||
        `room-${branchSlug}-f${floorNumber}-r${roomOrder}-${stamp}`;
      const aisleSet = new Set(sizing.aisleAfterCols);
      const customPrefix = (roomInput.codePrefix ?? "").trim().toUpperCase();

      const doorPos = roomInput.doorPosition ?? null;
      const hasReception = Boolean(roomInput.includeReceptionDesk);
      const topOffset = doorPos === 12 ? 1 : 0;
      const leftOffset = doorPos === 9 ? 1 : 0;
      const bottomExtra = doorPos === 6 || (hasReception && doorPos !== 12 && doorPos !== 3 && doorPos !== 9) ? 1 : 0;
      const rightExtra = doorPos === 3 ? 1 : 0;

      const finalRows = Math.min(26, sizing.rows + topOffset + bottomExtra);
      const finalCols = Math.min(30, sizing.totalCols + leftOffset + rightExtra);

      const cells: RoomLayoutCell[] = [];
      let placedSeats = 0;

      for (let r = 0; r < sizing.rows; r++) {
        const rowLabel = String.fromCharCode(65 + (r % 26));
        const cellRow = r + topOffset;
        let seatGridCol = 0;

        for (let sCol = 1; sCol <= sizing.seatsPerRow; sCol++) {
          const cellCol = seatGridCol + leftOffset;
          if (placedSeats < sizing.seatCount) {
            const rawCode =
              numberingMode === "SEQUENTIAL"
                ? `${seqCleanPrefix}${String(seqCounter++).padStart(3, "0")}`
                : customPrefix
                ? `${customPrefix}${rowLabel}-${String(sCol).padStart(2, "0")}`
                : deriveSeatCodeFromRowCol({
                    row: r,
                    seatOrderInRow: sCol,
                    floor: floorNumber,
                    roomIndexOnFloor: roomCountOnFloor > 1 ? roomOrder : 1,
                  }).seatCode;
            const seatCode = allocateUniqueSeatCode(
              rawCode,
              usedCodes,
              `F${floorNumber}R${roomOrder}-`
            );
            const seatId = `seat-${branchSlug}-f${floorNumber}-r${roomOrder}-${stamp}-${placedSeats}`;
            seats.push({
              id: seatId,
              tenantId,
              branchId,
              roomId,
              seatCode,
              floor: floorNumber,
              zone: roomInput.zone || "AC_SILENT",
              rowIndex: cellRow,
              colIndex: cellCol,
              rowLabel,
              isActive: true,
              type: roomInput.seatingType || "DEDICATED",
              status: "AVAILABLE",
            });
            cells.push({
              row: cellRow,
              col: cellCol,
              cellType: "SEAT",
              seatId,
            });
            placedSeats++;
          }
          seatGridCol++;

          if (aisleSet.has(sCol)) {
            cells.push({
              row: cellRow,
              col: seatGridCol + leftOffset,
              cellType: "AISLE",
              label: "Aisle",
            });
            seatGridCol++;
          }
        }
      }

      // Place architectural door and optional front desk on perimeter without colliding with seats
      const midGridCol = leftOffset + Math.floor(sizing.totalCols / 2);
      const midGridRow = topOffset + Math.floor(sizing.rows / 2);

      if (doorPos === 12) {
        cells.push({ row: 0, col: midGridCol, cellType: "DOOR", label: "12" });
        if (hasReception) {
          const deskCol = midGridCol > 0 ? midGridCol - 1 : Math.min(finalCols - 1, midGridCol + 1);
          cells.push({ row: 0, col: deskCol, cellType: "RECEPTION", label: "Desk" });
        }
      } else if (doorPos === 6) {
        const foyerRow = Math.min(finalRows - 1, topOffset + sizing.rows);
        cells.push({ row: foyerRow, col: midGridCol, cellType: "DOOR", label: "6" });
        if (hasReception) {
          const deskCol = midGridCol > 0 ? midGridCol - 1 : Math.min(finalCols - 1, midGridCol + 1);
          cells.push({ row: foyerRow, col: deskCol, cellType: "RECEPTION", label: "Desk" });
        }
      } else if (doorPos === 3) {
        const rightCol = Math.min(finalCols - 1, leftOffset + sizing.totalCols);
        cells.push({ row: midGridRow, col: rightCol, cellType: "DOOR", label: "3" });
        if (hasReception) {
          const deskRow = midGridRow + 1 < finalRows ? midGridRow + 1 : Math.max(0, midGridRow - 1);
          cells.push({ row: deskRow, col: rightCol, cellType: "RECEPTION", label: "Desk" });
        }
      } else if (doorPos === 9) {
        cells.push({ row: midGridRow, col: 0, cellType: "DOOR", label: "9" });
        if (hasReception) {
          const deskRow = midGridRow + 1 < finalRows ? midGridRow + 1 : Math.max(0, midGridRow - 1);
          cells.push({ row: deskRow, col: 0, cellType: "RECEPTION", label: "Desk" });
        }
      } else if (hasReception) {
        const foyerRow = Math.min(finalRows - 1, topOffset + sizing.rows);
        cells.push({ row: foyerRow, col: midGridCol, cellType: "RECEPTION", label: "Desk" });
      }

      layouts.push({
        id: roomId,
        tenantId,
        branchId,
        name:
          roomInput.name.trim() ||
          (roomCountOnFloor === 1 ? `Floor ${floorNumber} Hall` : `Room ${roomOrder}`),
        floor: floorNumber,
        zone: roomInput.zone || "AC_SILENT",
        doorPosition: doorPos,
        displayOrder: roomIdx,
        rows: finalRows,
        cols: finalCols,
        aisleAfterCols: sizing.aisleAfterCols,
        cells,
        updatedAt: new Date().toISOString(),
      });
    });
  }

  const nextSeatIdSet = new Set(seats.map((s) => s.id));
  const deactivatedSeatIds = existingSeats
    .filter((s) => s.isActive !== false && !nextSeatIdSet.has(s.id))
    .map((s) => s.id);

  return {
    layouts,
    seats,
    deactivatedSeatIds,
    preservedRoomIds,
  };
}
