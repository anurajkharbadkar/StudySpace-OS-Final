"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  SlidersHorizontal,
  Save,
  X,
  Move,
  Armchair,
  DoorOpen,
  Monitor,
  Columns3,
  Lock,
  Eraser,
  Wand2,
  Grid3X3,
  Calendar,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import type { LayoutCellType, RoomLayout, Seat } from "@/types";
import { SeatStatusFilterType } from "@/components/seats/SeatFilterBar";
import { SeatGrid } from "@/components/seats/SeatGrid";
import { SeatDetailModal } from "@/components/seats/SeatDetailModal";
import { SeatReassignModal } from "@/components/seats/SeatReassignModal";
import { SeatMaintenanceModal } from "@/components/seats/SeatMaintenanceModal";
import { LockersAndWaitlistPanel } from "@/components/seats/LockersAndWaitlistPanel";
import { PageHeader } from "@/components/ui/PageHeader";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { deriveDefaultRoomLayoutFromSeats } from "@/lib/domain/seat-layout";

export default function SeatMapPage() {
  const {
    seats,
    shifts,
    students,
    selectedShiftId,
    setSelectedShiftId,
    selectedFloor,
    setSelectedFloor,
    toggleSeatMaintenance,
    reassignSeat,
    getSeatForShift,
    currentTenantId,
    currentRole,
    hasUserPermission,
    retryHydration,
    showToast,
  } = useStudySpace();

  const [activeTab, setActiveTab] = useState<"map" | "lockers" | "waitlist">("map");
  const [statusFilter, setStatusFilter] = useState<SeatStatusFilterType>("ALL");
  const [inspectedSeatId, setInspectedSeatId] = useState<string | null>(null);
  const [isReassignOpen, setIsReassignOpen] = useState(false);
  const [isMaintenanceOpen, setIsMaintenanceOpen] = useState(false);

  const [layouts, setLayouts] = useState<RoomLayout[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [draftLayout, setDraftLayout] = useState<RoomLayout | null>(null);
  const [draftNewSeats, setDraftNewSeats] = useState<Seat[]>([]);
  const [draftSeatUpdates, setDraftSeatUpdates] = useState<
    Array<{ id: string; isActive?: boolean }>
  >([]);
  const [activeBrush, setActiveBrush] = useState<"MOVE" | LayoutCellType | "CLEAR">("MOVE");
  const [showQuickGen, setShowQuickGen] = useState(false);
  const [genRows, setGenRows] = useState(5);
  const [genCols, setGenCols] = useState(8);
  const [isSavingLayout, setIsSavingLayout] = useState(false);
  const [vacantDate, setVacantDate] = useState<string>("2026-12-02");
  useEffect(() => {
    setVacantDate(new Date().toISOString().slice(0, 10));
  }, []);
  const [showVacantFinder, setShowVacantFinder] = useState(false);
  const [vacantResult, setVacantResult] = useState<{
    vacantCount: number;
    codes: string[];
  } | null>(null);
  const [isCheckingVacant, setIsCheckingVacant] = useState(false);

  const currentShift = shifts.find((sh) => sh.id === selectedShiftId) || shifts[0];
  const rawFloorSeats = seats.filter((s) => s.floor === selectedFloor);
  const floorSeats = [
    ...rawFloorSeats.map((s) => getSeatForShift(s, selectedShiftId)),
    ...draftNewSeats.filter((s) => s.floor === selectedFloor),
  ];

  const inspectedRawSeat = inspectedSeatId
    ? seats.find((s) => s.id === inspectedSeatId)
    : null;
  const inspectedSeat = inspectedRawSeat
    ? getSeatForShift(inspectedRawSeat, selectedShiftId)
    : null;

  const occupantStudent = inspectedSeat?.currentStudentId
    ? students.find((st) => st.id === inspectedSeat.currentStudentId)
    : undefined;

  const availableTargetSeats = seats
    .map((s) => getSeatForShift(s, selectedShiftId))
    .filter((s) => s.status === "AVAILABLE");

  const loadLayouts = useCallback(async () => {
    try {
      const res = await fetch("/api/seats/layout", {
        headers: { "x-tenant-id": currentTenantId, "x-user-role": currentRole },
      });
      if (res.ok) {
        const data = (await res.json()) as { layouts?: RoomLayout[] };
        setLayouts(data.layouts ?? []);
      }
    } catch {
      // Fallback to derived layout
    }
  }, [currentTenantId, currentRole]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadLayouts();
    });
    return () => {
      active = false;
    };
  }, [loadLayouts]);

  const activeFloorLayout =
    layouts.find((l) => l.floor === selectedFloor) ??
    deriveDefaultRoomLayoutFromSeats(
      rawFloorSeats,
      selectedFloor,
      currentTenantId
    );

  const handleStartEdit = () => {
    setDraftLayout(JSON.parse(JSON.stringify(activeFloorLayout)) as RoomLayout);
    setDraftNewSeats([]);
    setDraftSeatUpdates([]);
    setActiveBrush("MOVE");
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setDraftLayout(null);
    setDraftNewSeats([]);
    setDraftSeatUpdates([]);
    setShowQuickGen(false);
  };

  const handleMoveOrSwapCell = (
    fromRow: number,
    fromCol: number,
    toRow: number,
    toCol: number
  ) => {
    if (!draftLayout || (fromRow === toRow && fromCol === toCol)) return;

    setDraftLayout((prev) => {
      if (!prev) return prev;
      const nextCells = prev.cells.map((c) => ({ ...c }));
      const fromIdx = nextCells.findIndex(
        (c) => c.row === fromRow && c.col === fromCol
      );
      if (fromIdx === -1) return prev;

      const toIdx = nextCells.findIndex(
        (c) => c.row === toRow && c.col === toCol
      );

      if (toIdx >= 0) {
        const temp = { ...nextCells[toIdx] };
        nextCells[toIdx] = {
          ...nextCells[fromIdx],
          row: toRow,
          col: toCol,
        };
        nextCells[fromIdx] = {
          ...temp,
          row: fromRow,
          col: fromCol,
        };
      } else {
        nextCells[fromIdx] = {
          ...nextCells[fromIdx],
          row: toRow,
          col: toCol,
        };
      }

      return {
        ...prev,
        rows: Math.max(prev.rows, toRow + 1),
        cols: Math.max(prev.cols, toCol + 1),
        cells: nextCells,
      };
    });
  };

  const handleCellClickEdit = (row: number, col: number) => {
    if (!draftLayout || activeBrush === "MOVE") return;

    const existing = draftLayout.cells.find(
      (c) => c.row === row && c.col === col
    );

    if (activeBrush === "CLEAR") {
      if (!existing) return;
      if (existing.seatId) {
        const seatObj = floorSeats.find((s) => s.id === existing.seatId);
        if (seatObj && (seatObj.status === "OCCUPIED" || seatObj.status === "EXPIRING")) {
          showToast("Cannot remove an occupied seat. Reassign student first.", "warning");
          return;
        }
        setDraftSeatUpdates((prev) => [
          ...prev.filter((u) => u.id !== existing.seatId),
          { id: existing.seatId!, isActive: false },
        ]);
      }
      setDraftLayout((prev) =>
        prev
          ? {
              ...prev,
              cells: prev.cells.filter((c) => !(c.row === row && c.col === col)),
            }
          : prev
      );
      return;
    }

    if (activeBrush === "SEAT") {
      if (existing?.cellType === "SEAT") return;
      const rowChar = String.fromCharCode(65 + (row % 26));
      const seatCode = `F${selectedFloor}-${rowChar}${String(col + 1).padStart(2, "0")}`;
      const newSeat: Seat = {
        id: `seat-${currentTenantId}-f${selectedFloor}-${Date.now()}-${row}-${col}`,
        tenantId: currentTenantId,
        roomId: draftLayout.id,
        seatCode,
        floor: selectedFloor,
        rowIndex: row,
        colIndex: col,
        rowLabel: rowChar,
        isActive: true,
        type: "DEDICATED",
        status: "AVAILABLE",
      };
      setDraftNewSeats((prev) => [...prev, newSeat]);
      setDraftLayout((prev) =>
        prev
          ? {
              ...prev,
              rows: Math.max(prev.rows, row + 1),
              cols: Math.max(prev.cols, col + 1),
              cells: [
                ...prev.cells.filter((c) => !(c.row === row && c.col === col)),
                { row, col, cellType: "SEAT", seatId: newSeat.id },
              ],
            }
          : prev
      );
      return;
    }

    const landmarkLabels: Record<string, string> = {
      DOOR: "Door",
      RECEPTION: "Desk",
      PILLAR: "Pillar",
      LOCKER_BANK: "Lockers",
      AISLE: "Aisle",
    };

    if (existing?.seatId) {
      const seatObj = floorSeats.find((s) => s.id === existing.seatId);
      if (seatObj && (seatObj.status === "OCCUPIED" || seatObj.status === "EXPIRING")) {
        showToast("Move occupied seat before placing a landmark here.", "warning");
        return;
      }
    }

    setDraftLayout((prev) =>
      prev
        ? {
            ...prev,
            rows: Math.max(prev.rows, row + 1),
            cols: Math.max(prev.cols, col + 1),
            cells: [
              ...prev.cells.filter((c) => !(c.row === row && c.col === col)),
              {
                row,
                col,
                cellType: activeBrush,
                label: landmarkLabels[activeBrush] || activeBrush,
              },
            ],
          }
        : prev
    );
  };

  const handleSaveLayout = async () => {
    if (!draftLayout) return;
    setIsSavingLayout(true);
    try {
      const res = await fetch("/api/seats/layout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          action: "SAVE_LAYOUT",
          layout: draftLayout,
          seatUpdates: draftSeatUpdates,
          newSeats: draftNewSeats,
        }),
      });
      const data = (await res.json()) as { error?: string; success?: boolean };
      if (!res.ok || !data.success) {
        showToast(data.error || "Failed to save floor layout.", "error");
        return;
      }
      await loadLayouts();
      await retryHydration();
      setIsEditing(false);
      setDraftLayout(null);
      setDraftNewSeats([]);
      setDraftSeatUpdates([]);
      showToast(`Floor ${selectedFloor} layout saved.`, "success");
    } catch {
      showToast("Network error while saving layout.", "error");
    } finally {
      setIsSavingLayout(false);
    }
  };

  const handleQuickGenerate = async () => {
    setIsSavingLayout(true);
    try {
      const res = await fetch("/api/seats/layout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          action: "GENERATE_RANGE",
          floor: selectedFloor,
          rowCount: genRows,
          seatsPerRow: genCols,
          aisleAfterCols: [Math.floor(genCols / 2)],
          codePrefix: selectedFloor > 1 ? `F${selectedFloor}-` : "",
        }),
      });
      const data = (await res.json()) as { error?: string; success?: boolean };
      if (!res.ok || !data.success) {
        showToast(data.error || "Could not generate seats.", "error");
        return;
      }
      await loadLayouts();
      await retryHydration();
      setShowQuickGen(false);
      setIsEditing(false);
      showToast(`Generated Floor ${selectedFloor} layout.`, "success");
    } finally {
      setIsSavingLayout(false);
    }
  };

  const handleConfirmReassign = (studentId: string, newSeatId: string) => {
    const res = reassignSeat(studentId, newSeatId);
    if (res.success) {
      showToast(res.message);
      setIsReassignOpen(false);
      setInspectedSeatId(newSeatId);
    }
    return res;
  };

  const handleToggleMaintenance = (seatId: string, reason?: string) => {
    toggleSeatMaintenance(seatId, reason);
    const target = seats.find((s) => s.id === seatId);
    if (target?.status === "BLOCKED") {
      showToast(`Unblocked Seat ${target.seatCode}.`);
    } else {
      showToast(`Blocked Seat ${target?.seatCode || seatId} for maintenance.`);
    }
    setIsMaintenanceOpen(false);
  };

  const editTools: Array<{
    id: "MOVE" | LayoutCellType | "CLEAR";
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "MOVE", label: "Drag / Move", icon: Move },
    { id: "SEAT", label: "+ Seat", icon: Armchair },
    { id: "DOOR", label: "Door", icon: DoorOpen },
    { id: "RECEPTION", label: "Desk", icon: Monitor },
    { id: "PILLAR", label: "Pillar", icon: Columns3 },
    { id: "LOCKER_BANK", label: "Lockers", icon: Lock },
    { id: "CLEAR", label: "Clear", icon: Eraser },
  ];

  return (
    <div className="space-y-5">
      {/* Unified Module Header */}
      <PageHeader
        title="Seat Map"
        icon={Grid3X3}
        inlineOnMobile
        actions={
          <>
            {!isEditing && (
              <SegmentedControl
                ariaLabel="Select seat map view"
                value={activeTab}
                onChange={(t) => setActiveTab(t)}
                options={[
                  { value: "map", label: "Map" },
                  { value: "lockers", label: "Lockers" },
                  { value: "waitlist", label: "Waitlist" },
                ]}
              />
            )}

            {activeTab === "map" &&
              !isEditing &&
              (hasUserPermission("SEAT_LAYOUT_EDIT") ||
                hasUserPermission("SETTINGS_MODIFY")) && (
              <button
                type="button"
                onClick={handleStartEdit}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-slate-50 text-[#0D2137] text-xs font-semibold shadow-2xs cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#00A896]" />
                <span>Customize</span>
              </button>
            )}
          </>
        }
      />

      {/* Compact 2-Row Filter Strip */}
      <div className="space-y-2">
        {/* Row 1 on mobile: Floor + Status + Vacant Date toggle; single wrap row on sm+ */}
        <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2">
          <SegmentedControl
            ariaLabel="Select floor"
            value={selectedFloor}
            disabled={isEditing}
            onChange={(f) => setSelectedFloor(f)}
            options={[
              { value: 1, label: "Floor 1" },
              { value: 2, label: "Floor 2" },
            ]}
          />

          <div className="flex items-center gap-2 sm:hidden">
            {activeTab === "map" && !isEditing && (
              <>
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as SeatStatusFilterType)
                  }
                  aria-label="Filter seat status"
                  className="shrink-0 whitespace-nowrap h-[38px] px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-slate-700 shadow-2xs focus:outline-hidden focus:border-[#00A896]"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="AVAILABLE">Available</option>
                  <option value="OCCUPIED">Occupied</option>
                  <option value="EXPIRING">Expiring</option>
                  <option value="MAINTENANCE">Blocked</option>
                </select>
                <button
                  type="button"
                  onClick={() => setShowVacantFinder((v) => !v)}
                  aria-expanded={showVacantFinder}
                  aria-label="Toggle vacant slot date finder"
                  title="Find vacant seats by date"
                  className={`h-[38px] w-[38px] flex items-center justify-center rounded-xl border shadow-2xs transition-colors cursor-pointer shrink-0 ${
                    showVacantFinder || vacantResult
                      ? "border-[#00A896] bg-[#E6F7F5] text-[#00A896]"
                      : "border-[#E2E8F0] bg-white text-slate-600"
                  }`}
                >
                  <Calendar className="w-4 h-4" />
                </button>
              </>
            )}
          </div>

          <select
            value={selectedShiftId}
            onChange={(e) => setSelectedShiftId(e.target.value)}
            aria-label="Select shift"
            className="w-full sm:w-auto h-[38px] px-3 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0D2137] shadow-2xs focus:outline-hidden focus:border-[#00A896]"
          >
            {shifts.map((sh) => (
              <option key={sh.id} value={sh.id}>
                {sh.name} ({sh.startTime} - {sh.endTime})
              </option>
            ))}
          </select>

          {activeTab === "map" && !isEditing && (
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as SeatStatusFilterType)
              }
              aria-label="Filter seat status"
              className="hidden sm:block shrink-0 whitespace-nowrap h-[38px] px-3 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-slate-700 shadow-2xs focus:outline-hidden focus:border-[#00A896]"
            >
              <option value="ALL">All Statuses</option>
              <option value="AVAILABLE">Available</option>
              <option value="OCCUPIED">Occupied</option>
              <option value="EXPIRING">Expiring</option>
              <option value="MAINTENANCE">Blocked</option>
            </select>
          )}

          {/* Desktop inline Vacant-Slot Finder */}
          {activeTab === "map" && !isEditing && (
            <div className="hidden sm:flex items-center gap-2">
              <input
                type="date"
                aria-label="Vacant slot date"
                value={vacantDate}
                onChange={(e) => setVacantDate(e.target.value)}
                className="h-[38px] px-3 rounded-xl border border-[#E2E8F0] bg-white text-xs font-mono text-[#0D2137] shadow-2xs focus:outline-hidden focus:border-[#00A896]"
              />
              <button
                type="button"
                disabled={isCheckingVacant}
                onClick={async () => {
                  setIsCheckingVacant(true);
                  try {
                    const res = await fetch(
                      `/api/seats/vacant?shiftId=${encodeURIComponent(selectedShiftId)}&startDate=${encodeURIComponent(vacantDate)}&endDate=${encodeURIComponent(vacantDate)}&floor=${selectedFloor}`,
                      {
                        headers: {
                          "x-tenant-id": currentTenantId,
                          "x-user-role": currentRole,
                        },
                      }
                    );
                    if (res.ok) {
                      const data = (await res.json()) as {
                        vacantCount: number;
                        vacantSeats: Array<{ seatCode: string }>;
                      };
                      setVacantResult({
                        vacantCount: data.vacantCount,
                        codes: data.vacantSeats.map((s) => s.seatCode),
                      });
                    }
                  } finally {
                    setIsCheckingVacant(false);
                  }
                }}
                className="h-[38px] px-3.5 rounded-xl border border-[#00A896] bg-white text-[#00A896] hover:bg-[#E6F7F5] text-xs font-semibold shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {isCheckingVacant ? "Checking..." : "Find Vacant"}
              </button>
            </div>
          )}
        </div>

        {/* Collapsible Mobile Vacant-Slot Finder (SEAT-10) */}
        {activeTab === "map" && !isEditing && showVacantFinder && (
          <div className="sm:hidden flex items-center gap-2 w-full">
            <input
              type="date"
              aria-label="Vacant slot date"
              value={vacantDate}
              onChange={(e) => setVacantDate(e.target.value)}
              className="flex-1 min-w-0 h-[38px] px-3 rounded-xl border border-[#E2E8F0] bg-white text-xs font-mono text-[#0D2137] shadow-2xs focus:outline-hidden focus:border-[#00A896]"
            />
            <button
              type="button"
              disabled={isCheckingVacant}
              onClick={async () => {
                setIsCheckingVacant(true);
                try {
                  const res = await fetch(
                    `/api/seats/vacant?shiftId=${encodeURIComponent(selectedShiftId)}&startDate=${encodeURIComponent(vacantDate)}&endDate=${encodeURIComponent(vacantDate)}&floor=${selectedFloor}`,
                    {
                      headers: {
                        "x-tenant-id": currentTenantId,
                        "x-user-role": currentRole,
                      },
                    }
                  );
                  if (res.ok) {
                    const data = (await res.json()) as {
                      vacantCount: number;
                      vacantSeats: Array<{ seatCode: string }>;
                    };
                    setVacantResult({
                      vacantCount: data.vacantCount,
                      codes: data.vacantSeats.map((s) => s.seatCode),
                    });
                  }
                } finally {
                  setIsCheckingVacant(false);
                }
              }}
              className="h-[38px] px-4 rounded-xl border border-[#00A896] bg-white text-[#00A896] hover:bg-[#E6F7F5] text-xs font-semibold shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isCheckingVacant ? "Checking..." : "Find Vacant"}
            </button>
          </div>
        )}
      </div>

      {vacantResult && activeTab === "map" && !isEditing && (
        <div className="px-3.5 py-2.5 rounded-xl bg-[#E6F7F5] border border-[#99E2D8] text-xs text-[#006B60] flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>{vacantResult.vacantCount}</strong> vacant seat(s) on{" "}
            <span className="font-mono">{vacantDate}</span>:{" "}
            <span className="font-mono">
              {vacantResult.codes.slice(0, 12).join(", ")}
              {vacantResult.codes.length > 12 ? ` +${vacantResult.codes.length - 12} more` : ""}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setVacantResult(null)}
            className="font-semibold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Minimal In-Place Drag-and-Drop Toolbar */}
      {isEditing && (
        <div className="bg-white rounded-2xl border border-[#00A896]/40 p-3 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {editTools.map((tool) => {
              const Icon = tool.icon;
              const active = activeBrush === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setActiveBrush(tool.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer transition-colors ${
                    active
                      ? "bg-[#00A896] text-white border-[#00A896]"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tool.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setShowQuickGen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5 text-[#00A896]" />
              <span>Generate Range</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCancelEdit}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel</span>
            </button>
            <button
              type="button"
              disabled={isSavingLayout}
              onClick={() => void handleSaveLayout()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#00A896] hover:bg-[#008f80] disabled:opacity-60 text-white font-semibold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSavingLayout ? "Saving..." : "Save Layout"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Optional Compact Generate Range Bar */}
      {isEditing && showQuickGen && (
        <div className="bg-slate-50 rounded-xl border border-slate-200 p-3 flex flex-wrap items-center gap-3 text-xs">
          <span className="font-semibold text-slate-700">
            Quick Generate Floor {selectedFloor}:
          </span>
          <label className="flex items-center gap-1.5">
            <span>Rows</span>
            <input
              type="number"
              min={1}
              max={26}
              value={genRows}
              onChange={(e) => setGenRows(Number(e.target.value))}
              className="w-16 px-2 py-1 rounded-lg border border-slate-300 bg-white font-mono"
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span>Cols</span>
            <input
              type="number"
              min={1}
              max={30}
              value={genCols}
              onChange={(e) => setGenCols(Number(e.target.value))}
              className="w-16 px-2 py-1 rounded-lg border border-slate-300 bg-white font-mono"
            />
          </label>
          <button
            type="button"
            disabled={isSavingLayout}
            onClick={() => void handleQuickGenerate()}
            className="px-3 py-1.5 rounded-lg bg-[#00A896] hover:bg-[#008f80] text-white font-semibold cursor-pointer"
          >
            Generate
          </button>
        </div>
      )}

      {/* Main View */}
      {activeTab === "map" ? (
        <SeatGrid
          floor={selectedFloor}
          seats={floorSeats}
          layout={isEditing && draftLayout ? draftLayout : activeFloorLayout}
          statusFilter={statusFilter}
          selectedSeatId={inspectedSeatId || undefined}
          onSelectSeat={(seat) => setInspectedSeatId(seat.id)}
          isEditing={isEditing}
          activeBrush={activeBrush}
          onMoveOrSwapCell={handleMoveOrSwapCell}
          onCellClickEdit={handleCellClickEdit}
        />
      ) : (
        <LockersAndWaitlistPanel
          tenantId={currentTenantId}
          userRole={currentRole}
          floor={selectedFloor}
          shift={currentShift}
          seats={seats}
          students={students}
          onNotify={showToast}
        />
      )}

      {/* Seat Details Drawer / Modal */}
      {inspectedSeat && !isEditing && (
        <SeatDetailModal
          isOpen={!!inspectedSeat}
          onClose={() => setInspectedSeatId(null)}
          seat={inspectedSeat}
          shift={currentShift}
          occupantStudent={occupantStudent}
          onOpenReassign={() => setIsReassignOpen(true)}
          onOpenMaintenance={() => setIsMaintenanceOpen(true)}
        />
      )}

      {/* Reassign Seat Modal */}
      {inspectedSeat && (
        <SeatReassignModal
          isOpen={isReassignOpen}
          onClose={() => setIsReassignOpen(false)}
          currentSeat={inspectedSeat}
          student={occupantStudent}
          availableSeats={availableTargetSeats.filter(
            (s) => s.id !== inspectedSeat.id
          )}
          onConfirmReassign={handleConfirmReassign}
        />
      )}

      {/* Maintenance Toggle Modal */}
      {inspectedSeat && (
        <SeatMaintenanceModal
          isOpen={isMaintenanceOpen}
          onClose={() => setIsMaintenanceOpen(false)}
          seat={inspectedSeat}
          onToggleMaintenance={handleToggleMaintenance}
        />
      )}
    </div>
  );
}
