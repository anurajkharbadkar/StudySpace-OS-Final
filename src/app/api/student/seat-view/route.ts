import { NextResponse } from "next/server";
import { getDatabase, getTenantDatabase } from "@/lib/db";
import { getStudentAppSettings } from "@/lib/domain/tenant-meta";
import { validateStudentSessionInDb } from "@/lib/student-auth";

export async function GET(request: Request) {
  const fullDb = await getDatabase();
  const auth = validateStudentSessionInDb(request, fullDb);
  if (!auth.valid || !auth.cookiePayload || !auth.student) {
    return NextResponse.json(
      { success: false, error: auth.error || "Unauthorized" },
      { status: auth.statusCode }
    );
  }

  const tenantId = auth.cookiePayload.tenantId;
  const student = auth.student;
  const settings = getStudentAppSettings(fullDb, tenantId);
  const effectiveFeatures = {
    ...settings.features,
    ...(student.studentAppFeaturesOverride || {}),
  };

  if (!effectiveFeatures.seatView) {
    return NextResponse.json(
      { success: false, error: "Seat floor view is disabled by your library." },
      { status: 403 }
    );
  }

  const db = await getTenantDatabase(tenantId);
  const mySeatId = student.activeMembership?.seatId;
  const seatMap = new Map((db.seats || []).map((s) => [s.id, s]));

  // Strictly privacy-safe: never expose any other student's name, phone, or ID
  const rooms = (db.roomLayouts || [])
    .filter((r) => !student.branchId || !r.branchId || r.branchId === student.branchId)
    .sort((a, b) => (a.floor - b.floor) || ((a.displayOrder ?? 0) - (b.displayOrder ?? 0)))
    .map((r) => ({
      id: r.id,
      name: r.name,
      floor: r.floor,
      zone: r.zone || "",
      rows: r.rows,
      cols: r.cols,
      cells: r.cells.map((cell) => {
        if (cell.cellType !== "SEAT" || !cell.seatId) {
          return {
            row: cell.row,
            col: cell.col,
            cellType: cell.cellType,
            state: cell.cellType,
            label: cell.label || "",
          };
        }
        const seat = seatMap.get(cell.seatId);
        const isMine = Boolean(mySeatId && cell.seatId === mySeatId);
        const state = isMine
          ? "MINE"
          : !seat || seat.status === "BLOCKED"
            ? "BLOCKED"
            : seat.status === "AVAILABLE"
              ? "FREE"
              : "OCCUPIED";
        return {
          row: cell.row,
          col: cell.col,
          cellType: "SEAT" as const,
          state,
          label: isMine ? seat?.seatCode || cell.label || "YOU" : seat?.seatCode || cell.label || "",
        };
      }),
    }));

  return NextResponse.json({
    success: true,
    mySeatCode: student.activeMembership?.seatCode || null,
    rooms,
  });
}
