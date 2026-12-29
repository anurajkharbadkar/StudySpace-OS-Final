"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Copy,
  DoorOpen,
  LayoutGrid,
  Lock,
  Monitor,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import type {
  Branch,
  DoorClockPosition,
  RoomLayout,
  Seat,
  SeatingType,
} from "@/types";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Section } from "@/components/ui/Section";
import { SubpageHeader } from "@/components/ui/SubpageHeader";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { FilterChips } from "@/components/ui/FilterChips";
import { NumberStepper } from "@/components/ui/NumberStepper";
import {
  buildBranchBlueprint,
  calculateGridFromSeatCount,
  formatZoneLabel,
  resolveAisleAfterCols,
  type AislePreset,
  type FloorBlueprintInput,
  type NumberingMode,
  type RoomBlueprintInput,
} from "@/lib/domain/seat-layout";

interface BuilderRoomDraft extends RoomBlueprintInput {
  draftKey: string;
  occupiedCount: number;
}

interface BuilderFloorDraft {
  floorNumber: number;
  rooms: BuilderRoomDraft[];
}

export interface SeatMapBuilderProps {
  tenantId: string;
  branchId: string;
  branchName: string;
  branches?: Branch[];
  canSwitchBranch?: boolean;
  onSelectBranch?: (branchId: string) => void;
  existingLayouts: RoomLayout[];
  existingSeats: Seat[];
  occupiedSeatCountsByRoom: Record<string, number>;
  occupiedSeatCodes?: string[];
  /** Render inline inside /seats Customize mode or /setup without a duplicate SubpageHeader. */
  embedded?: boolean;
  /** Hide the right-hand Live Blueprint Preview when mounted inside /seats left sidebar alongside live SeatGrid. */
  hidePreview?: boolean;
  /** Opted plan seat cap and name for pre-submit capacity guidance. */
  maxSeats?: number;
  planName?: string;
  otherBranchesSeatCount?: number;
  onCancel: () => void;
  onSuccess: (result: {
    branchId: string | null;
    layouts: RoomLayout[];
    floors: number[];
    seatsCount: number;
  }) => void;
}

const ZONE_OPTIONS = [
  { value: "AC_SILENT", label: "AC Silent Zone" },
  { value: "NON_AC", label: "Non-AC General" },
  { value: "PREMIUM_CUBICLE", label: "Premium Cubicles" },
  { value: "DISCUSSION", label: "Discussion Zone" },
  { value: "WOMEN_ONLY", label: "Women-Only Zone" },
];

const DOOR_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "NONE", label: "None" },
  { value: "12", label: "Top" },
  { value: "3", label: "Right" },
  { value: "6", label: "Bottom" },
  { value: "9", label: "Left" },
];

function inferAislePreset(
  aisleAfterCols: number[] | undefined,
  seatsPerRow: number
): AislePreset {
  if (!aisleAfterCols || aisleAfterCols.length === 0) return "NONE";
  if (aisleAfterCols.length >= 2 && seatsPerRow >= 6) return "DOUBLE";
  return "CENTER";
}

function makeRoomDraft(params: {
  floorNumber: number;
  index: number;
  totalOnFloor: number;
  template?: Partial<BuilderRoomDraft>;
}): BuilderRoomDraft {
  const { floorNumber, index, totalOnFloor, template } = params;
  const defaultName =
    totalOnFloor === 1
      ? floorNumber === 1
        ? "Main Study Hall"
        : `Floor ${floorNumber} Hall`
      : `Room ${index + 1}`;
  return {
    draftKey: `fl-${floorNumber}-rm-${index}-${Math.random().toString(36).slice(2, 6)}`,
    name: template?.name || defaultName,
    zone: template?.zone || "AC_SILENT",
    seatingType: template?.seatingType || "RESERVED",
    sizingMode: template?.sizingMode || "COUNT",
    targetSeatCount: template?.targetSeatCount ?? 24,
    rows: template?.rows ?? 4,
    cols: template?.cols ?? 6,
    aislePreset: template?.aislePreset ?? "CENTER",
    aisleAfterCols: template?.aisleAfterCols,
    doorPosition: template?.doorPosition ?? null,
    includeReceptionDesk: template?.includeReceptionDesk ?? false,
    preserveExisting: template?.preserveExisting ?? false,
    occupiedCount: template?.occupiedCount ?? 0,
  };
}

function buildInitialFloorDrafts(
  existingLayouts: RoomLayout[],
  existingSeats: Seat[],
  occupiedSeatCountsByRoom: Record<string, number>
): BuilderFloorDraft[] {
  const activeSeats = existingSeats.filter((s) => s.isActive !== false);
  const meaningfulLayouts = existingLayouts.filter(
    (l) => l.cells.some((c) => c.cellType === "SEAT") || existingLayouts.length > 1
  );

  if (meaningfulLayouts.length > 0 && activeSeats.length > 0) {
    const byFloor = new Map<number, RoomLayout[]>();
    for (const layout of meaningfulLayouts) {
      const arr = byFloor.get(layout.floor) ?? [];
      arr.push(layout);
      byFloor.set(layout.floor, arr);
    }
    const floors = Array.from(byFloor.keys()).sort((a, b) => a - b);
    return floors.map((floorNum) => {
      const floorRooms = (byFloor.get(floorNum) ?? []).sort(
        (a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)
      );
      return {
        floorNumber: floorNum,
        rooms: floorRooms.map((layout) => {
          const roomSeatIds = new Set(
            layout.cells.filter((c) => c.cellType === "SEAT" && c.seatId).map((c) => c.seatId!)
          );
          const roomSeats = activeSeats.filter(
            (s) => s.roomId === layout.id || roomSeatIds.has(s.id)
          );
          const seatCount = Math.max(1, roomSeats.length || 24);
          const occupiedCount = occupiedSeatCountsByRoom[layout.id] ?? 0;
          const seatsPerRow = Math.max(
            1,
            layout.cols - (layout.aisleAfterCols?.length ?? 0)
          );
          const firstSeat = roomSeats[0];
          const detectedZone = layout.zone || firstSeat?.zone || "AC_SILENT";
          const detectedType: SeatingType =
            firstSeat?.type === "ROTATIONAL" ? "ROTATIONAL" : "RESERVED";

          return {
            draftKey: layout.id,
            roomId: layout.id,
            name: layout.name,
            zone: detectedZone,
            seatingType: detectedType,
            sizingMode: "COUNT",
            targetSeatCount: seatCount,
            rows: Math.max(1, layout.rows),
            cols: seatsPerRow,
            aislePreset: inferAislePreset(layout.aisleAfterCols, seatsPerRow),
            aisleAfterCols: layout.aisleAfterCols,
            doorPosition: layout.doorPosition ?? null,
            includeReceptionDesk: layout.cells.some((c) => c.cellType === "RECEPTION"),
            preserveExisting: false,
            occupiedCount,
          };
        }),
      };
    });
  }

  // Fresh setup default: 1 floor, 1 room, 24 seats by seat count
  return [
    {
      floorNumber: 1,
      rooms: [
        makeRoomDraft({
          floorNumber: 1,
          index: 0,
          totalOnFloor: 1,
          template: { name: "Main Study Hall", targetSeatCount: 24 },
        }),
      ],
    },
  ];
}

export function SeatMapBuilder({
  tenantId,
  branchId,
  branchName,
  branches = [],
  canSwitchBranch = false,
  onSelectBranch,
  existingLayouts,
  existingSeats,
  occupiedSeatCountsByRoom,
  occupiedSeatCodes = [],
  embedded = false,
  hidePreview = false,
  maxSeats,
  planName,
  otherBranchesSeatCount = 0,
  onCancel,
  onSuccess,
}: SeatMapBuilderProps) {
  const builderTopRef = useRef<HTMLDivElement | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [floorsDraft, setFloorsDraft] = useState<BuilderFloorDraft[]>(() =>
    buildInitialFloorDrafts(existingLayouts, existingSeats, occupiedSeatCountsByRoom)
  );
  const [activeFloorNum, setActiveFloorNum] = useState<number>(
    () => floorsDraft[0]?.floorNumber ?? 1
  );
  const [activeRoomKey, setActiveRoomKey] = useState<string>(
    () => floorsDraft[0]?.rooms[0]?.draftKey ?? ""
  );
  const [showAdvancedForRoom, setShowAdvancedForRoom] = useState<Record<string, boolean>>({});
  const [numberingMode, setNumberingMode] = useState<NumberingMode>("ROW_COL");
  const [sequentialPrefix, setSequentialPrefix] = useState<string>("S-");
  const [previewFloorNum, setPreviewFloorNum] = useState<number>(
    () => floorsDraft[0]?.floorNumber ?? 1
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const goToStep = (nextStep: 1 | 2 | 3) => {
    setStep(nextStep);
    if (!hidePreview && typeof window !== "undefined") {
      window.requestAnimationFrame?.(() => {
        window.scrollTo?.(0, 0);
        if (typeof document !== "undefined") {
          document.documentElement.scrollTop = 0;
        }
      });
    }
  };

  const hasExistingSeats = existingSeats.some((s) => s.isActive !== false);

  const setFloorCount = (targetCount: number) => {
    const clamped = Math.min(10, Math.max(1, targetCount));
    setFloorsDraft((prev) => {
      if (clamped === prev.length) return prev;
      if (clamped > prev.length) {
        const next = [...prev];
        let nextNum = Math.max(0, ...next.map((f) => f.floorNumber)) + 1;
        while (next.length < clamped) {
          next.push({
            floorNumber: nextNum,
            rooms: [
              makeRoomDraft({
                floorNumber: nextNum,
                index: 0,
                totalOnFloor: 1,
              }),
            ],
          });
          nextNum += 1;
        }
        return next;
      }
      // Shrink only trailing floors that have zero occupied rooms
      const candidate = prev.slice(0, clamped);
      const removed = prev.slice(clamped);
      const blockedFloor = removed.find((fl) =>
        fl.rooms.some((r) => r.occupiedCount > 0)
      );
      if (blockedFloor) {
        setSubmitError(
          `Floor ${blockedFloor.floorNumber} has occupied seats and cannot be removed.`
        );
        return prev;
      }
      setSubmitError(null);
      if (!candidate.some((f) => f.floorNumber === activeFloorNum)) {
        setActiveFloorNum(candidate[0].floorNumber);
        setPreviewFloorNum(candidate[0].floorNumber);
        setActiveRoomKey(candidate[0].rooms[0]?.draftKey ?? "");
      }
      return candidate;
    });
  };

  const removeFloorByNumber = (floorNumber: number) => {
    setFloorsDraft((prev) => {
      if (prev.length <= 1) return prev;
      const target = prev.find((fl) => fl.floorNumber === floorNumber);
      if (!target) return prev;
      if (target.rooms.some((r) => r.occupiedCount > 0)) {
        setSubmitError(
          `Floor ${floorNumber} has occupied seats and cannot be removed.`
        );
        return prev;
      }
      const next = prev.filter((fl) => fl.floorNumber !== floorNumber);
      setSubmitError(null);
      if (!next.some((f) => f.floorNumber === activeFloorNum)) {
        setActiveFloorNum(next[0].floorNumber);
        setPreviewFloorNum(next[0].floorNumber);
        setActiveRoomKey(next[0].rooms[0]?.draftKey ?? "");
      }
      return next;
    });
  };

  const setRoomCountForFloor = (floorNumber: number, targetCount: number) => {
    const clamped = Math.min(12, Math.max(1, targetCount));
    setFloorsDraft((prev) =>
      prev.map((fl) => {
        if (fl.floorNumber !== floorNumber) return fl;
        if (clamped === fl.rooms.length) return fl;
        if (clamped > fl.rooms.length) {
          const nextRooms = [...fl.rooms];
          for (let i = fl.rooms.length; i < clamped; i++) {
            nextRooms.push(
              makeRoomDraft({
                floorNumber,
                index: i,
                totalOnFloor: clamped,
              })
            );
          }
          // Update default "Main Study Hall" label if expanding from 1 to 2+
          if (fl.rooms.length === 1 && nextRooms[0].name === "Main Study Hall") {
            nextRooms[0] = { ...nextRooms[0], name: "Room 1" };
          }
          return { ...fl, rooms: nextRooms };
        }
        const removed = fl.rooms.slice(clamped);
        const blocked = removed.find((r) => r.occupiedCount > 0);
        if (blocked) {
          setSubmitError(
            `"${blocked.name}" on Floor ${floorNumber} has ${blocked.occupiedCount} occupied seat(s) and cannot be removed.`
          );
          return fl;
        }
        setSubmitError(null);
        return { ...fl, rooms: fl.rooms.slice(0, clamped) };
      })
    );
  };

  const duplicateFloorAsNew = (sourceFloorNum: number) => {
    if (floorsDraft.length >= 10) {
      setSubmitError("Maximum 10 floors supported per branch.");
      return;
    }
    const source = floorsDraft.find((f) => f.floorNumber === sourceFloorNum);
    if (!source) return;
    setSubmitError(null);
    const nextFloorNum =
      Math.max(0, ...floorsDraft.map((f) => f.floorNumber)) + 1;
    const clonedFloor: BuilderFloorDraft = {
      floorNumber: nextFloorNum,
      rooms: source.rooms.map((rm, idx) =>
        makeRoomDraft({
          floorNumber: nextFloorNum,
          index: idx,
          totalOnFloor: source.rooms.length,
          template: {
            name:
              source.rooms.length === 1
                ? `Floor ${nextFloorNum} Hall`
                : rm.name,
            zone: rm.zone,
            seatingType: rm.seatingType,
            sizingMode: rm.sizingMode,
            targetSeatCount: rm.targetSeatCount,
            rows: rm.rows,
            cols: rm.cols,
            aislePreset: rm.aislePreset,
            aisleAfterCols: rm.aisleAfterCols,
            doorPosition: rm.doorPosition,
            includeReceptionDesk: rm.includeReceptionDesk,
          },
        })
      ),
    };
    setFloorsDraft((prev) => [...prev, clonedFloor]);
    setPreviewFloorNum(nextFloorNum);
  };

  const removeRoomFromFloor = (floorNumber: number, draftKey: string) => {
    setFloorsDraft((prev) =>
      prev.map((fl) => {
        if (fl.floorNumber !== floorNumber || fl.rooms.length <= 1) return fl;
        const target = fl.rooms.find((r) => r.draftKey === draftKey);
        if (target && target.occupiedCount > 0) {
          setSubmitError(
            `"${target.name}" on Floor ${floorNumber} has ${target.occupiedCount} occupied seat(s) and cannot be removed.`
          );
          return fl;
        }
        setSubmitError(null);
        const remaining = fl.rooms.filter((r) => r.draftKey !== draftKey);
        if (activeRoomKey === draftKey && remaining[0]) {
          setActiveRoomKey(remaining[0].draftKey);
        }
        return { ...fl, rooms: remaining };
      })
    );
  };

  const copyFloor1ToFloor = (targetFloorNum: number) => {
    const floor1 = floorsDraft.find((f) => f.floorNumber === 1);
    if (!floor1) return;
    setFloorsDraft((prev) =>
      prev.map((fl) => {
        if (fl.floorNumber !== targetFloorNum) return fl;
        if (fl.rooms.some((r) => r.occupiedCount > 0)) {
          setSubmitError(
            `Floor ${targetFloorNum} has occupied rooms and cannot be overwritten.`
          );
          return fl;
        }
        setSubmitError(null);
        return {
          ...fl,
          rooms: floor1.rooms.map((rm, idx) =>
            makeRoomDraft({
              floorNumber: targetFloorNum,
              index: idx,
              totalOnFloor: floor1.rooms.length,
              template: {
                name:
                  floor1.rooms.length === 1
                    ? `Floor ${targetFloorNum} Hall`
                    : rm.name,
                zone: rm.zone,
                seatingType: rm.seatingType,
                sizingMode: rm.sizingMode,
                targetSeatCount: rm.targetSeatCount,
                rows: rm.rows,
                cols: rm.cols,
                aislePreset: rm.aislePreset,
                aisleAfterCols: rm.aisleAfterCols,
                doorPosition: rm.doorPosition,
                includeReceptionDesk: rm.includeReceptionDesk,
              },
            })
          ),
        };
      })
    );
  };

  const updateRoom = (
    floorNumber: number,
    draftKey: string,
    updater: (room: BuilderRoomDraft) => BuilderRoomDraft
  ) => {
    setFloorsDraft((prev) =>
      prev.map((fl) =>
        fl.floorNumber !== floorNumber
          ? fl
          : {
              ...fl,
              rooms: fl.rooms.map((rm) =>
                rm.draftKey === draftKey ? updater(rm) : rm
              ),
            }
      )
    );
  };

  const handleLoadSampleTemplate = () => {
    setSubmitError(null);
    const sampleFloor: BuilderFloorDraft = {
      floorNumber: 1,
      rooms: [
        makeRoomDraft({
          floorNumber: 1,
          index: 0,
          totalOnFloor: 1,
          template: {
            name: "Main Study Hall",
            zone: "AC_SILENT",
            seatingType: "RESERVED",
            sizingMode: "COUNT",
            targetSeatCount: 20,
            aislePreset: "CENTER",
            doorPosition: 6,
            includeReceptionDesk: true,
          },
        }),
      ],
    };
    setFloorsDraft([sampleFloor]);
    setActiveFloorNum(1);
    setPreviewFloorNum(1);
    setActiveRoomKey(sampleFloor.rooms[0].draftKey);
    setStep(2);
  };

  const activeFloor =
    floorsDraft.find((f) => f.floorNumber === activeFloorNum) || floorsDraft[0];

  const selectedRoom =
    activeFloor?.rooms.find((r) => r.draftKey === activeRoomKey) ||
    activeFloor?.rooms[0];

  // Live compiled blueprint preview (uses exact same engine as backend)
  const compiledPreview = useMemo(() => {
    const occupiedSet = new Set<string>();
    for (const r of floorsDraft.flatMap((f) => f.rooms)) {
      if (r.roomId && r.occupiedCount > 0) {
        const roomSeats = existingSeats.filter(
          (s) => s.isActive !== false && s.roomId === r.roomId
        );
        roomSeats.slice(0, r.occupiedCount).forEach((s) => occupiedSet.add(s.id));
      }
    }

    const blueprintFloors: FloorBlueprintInput[] = floorsDraft.map((fl) => ({
      floorNumber: fl.floorNumber,
      rooms: fl.rooms.map((rm) => ({
        ...(rm.roomId ? { roomId: rm.roomId } : {}),
        name: rm.name.trim() || `Room`,
        zone: rm.zone,
        seatingType: rm.seatingType,
        sizingMode: rm.sizingMode,
        targetSeatCount: rm.targetSeatCount,
        rows: rm.rows,
        cols: rm.cols,
        aislePreset: rm.aislePreset,
        aisleAfterCols: rm.aisleAfterCols,
        doorPosition: rm.doorPosition,
        includeReceptionDesk: rm.includeReceptionDesk,
        preserveExisting: rm.preserveExisting,
      })),
    }));

    try {
      const result = buildBranchBlueprint({
        tenantId,
        branchId,
        floors: blueprintFloors,
        numberingMode,
        sequentialPrefix,
        existingLayouts,
        existingSeats,
        occupiedSeatIds: occupiedSet,
        stamp: "preview",
      });
      return { ok: true as const, ...result };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : "Invalid layout configuration",
        layouts: [] as RoomLayout[],
        seats: [] as Seat[],
      };
    }
  }, [
    floorsDraft,
    tenantId,
    branchId,
    numberingMode,
    sequentialPrefix,
    existingLayouts,
    existingSeats,
  ]);

  const previewFloorLayouts = compiledPreview.layouts.filter(
    (l) => l.floor === previewFloorNum
  );
  const previewSeatsById = useMemo(
    () => new Map(compiledPreview.seats.map((s) => [s.id, s])),
    [compiledPreview.seats]
  );

  const totalRoomsCount = floorsDraft.reduce((sum, f) => sum + f.rooms.length, 0);
  const totalSeatsPlanned = compiledPreview.ok ? compiledPreview.seats.length : 0;
  const dedicatedCount = compiledPreview.ok
    ? compiledPreview.seats.filter((s) => s.type === "RESERVED").length
    : 0;
  const floatingCount = Math.max(0, totalSeatsPlanned - dedicatedCount);
  const existingActiveSeatsCount = useMemo(
    () => existingSeats.filter((s) => s.isActive !== false).length,
    [existingSeats]
  );
  const seatDelta = totalSeatsPlanned - existingActiveSeatsCount;
  const projectedWorkspaceSeats = otherBranchesSeatCount + totalSeatsPlanned;
  const seatQuotaExceeded =
    typeof maxSeats === "number" &&
    maxSeats > 0 &&
    projectedWorkspaceSeats > maxSeats;

  const handleApplyBlueprint = async () => {
    setSubmitError(null);
    setIsSubmitting(true);
    try {
      const payloadFloors: FloorBlueprintInput[] = floorsDraft.map((fl) => ({
        floorNumber: fl.floorNumber,
        rooms: fl.rooms.map((rm) => ({
          ...(rm.roomId ? { roomId: rm.roomId } : {}),
          name: rm.name.trim() || `Room`,
          zone: rm.zone,
          seatingType: rm.seatingType,
          sizingMode: rm.sizingMode,
          ...(rm.sizingMode === "COUNT"
            ? { targetSeatCount: rm.targetSeatCount }
            : { rows: rm.rows, cols: rm.cols }),
          ...(rm.aislePreset ? { aislePreset: rm.aislePreset } : {}),
          ...(rm.aisleAfterCols !== undefined
            ? { aisleAfterCols: rm.aisleAfterCols }
            : {}),
          doorPosition: rm.doorPosition ?? null,
          includeReceptionDesk: Boolean(rm.includeReceptionDesk),
          preserveExisting: Boolean(rm.preserveExisting),
        })),
      }));

      const res = await fetch("/api/seats/layout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "APPLY_BLUEPRINT",
          branchId,
          numberingMode,
          sequentialPrefix,
          floors: payloadFloors,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        branchId?: string | null;
        layouts?: RoomLayout[];
        floors?: number[];
        seatsCount?: number;
      };
      if (!res.ok || !data.success) {
        setSubmitError(data.error || "Could not create seat map.");
        return;
      }

      onSuccess({
        branchId: data.branchId ?? branchId,
        layouts: data.layouts ?? [],
        floors: data.floors ?? floorsDraft.map((f) => f.floorNumber),
        seatsCount: data.seatsCount ?? totalSeatsPlanned,
      });
    } catch {
      setSubmitError("Network error while saving library blueprint.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderPreviewPanel = () => {
    const occupiedCodes = new Set([
      ...occupiedSeatCodes.map((c) => c.toUpperCase()),
      ...existingSeats
        .filter((s) => s.isActive !== false && s.status === "OCCUPIED")
        .map((s) => s.seatCode.toUpperCase()),
    ]);

    return (
    <Section variant="card" className="sm:shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-line">
        <div className="flex items-baseline gap-2 min-w-0">
          <p className="font-display text-section font-bold text-fg tracking-tight">
            Live Preview
          </p>
          <span className="text-caption text-fg-2 tabular-nums">
            <span className="font-semibold text-fg">{totalSeatsPlanned}</span> seats
            {typeof maxSeats === "number" && maxSeats > 0 && (
              <span
                className={`ml-1 ${
                  seatQuotaExceeded ? "text-bad font-semibold" : "text-fg-3"
                }`}
              >
                ({projectedWorkspaceSeats}/{maxSeats})
              </span>
            )}
          </span>
        </div>

        {floorsDraft.length > 1 && step !== 2 ? (
          <FilterChips
            ariaLabel="Preview floor"
            fadeEdge={false}
            value={previewFloorNum}
            onChange={(nextFloor) => setPreviewFloorNum(nextFloor)}
            options={floorsDraft.map((fl) => ({
              value: fl.floorNumber,
              label: `Floor ${fl.floorNumber}`,
            }))}
          />
        ) : (
          <span className="text-caption font-medium text-fg-3">
            Floor {previewFloorNum}
          </span>
        )}
      </div>

      {!compiledPreview.ok ? (
        <div className="p-3 rounded-control bg-bad-bg text-bad text-caption font-medium">
          {compiledPreview.error}
        </div>
      ) : previewFloorLayouts.length === 0 ? (
        <p className="text-caption text-fg-3 py-4 text-center">
          No rooms on Floor {previewFloorNum}.
        </p>
      ) : (
        <div className="space-y-4 max-h-[420px] lg:max-h-[540px] overflow-y-auto">
          {previewFloorLayouts.map((room) => {
            const cellMap = new Map(
              room.cells.map((c) => [`${c.row}:${c.col}`, c])
            );
            const aisleColSet = new Set(
              room.cells.filter((c) => c.cellType === "AISLE").map((c) => c.col)
            );
            const colTemplate = Array.from(
              { length: Math.max(1, room.cols) },
              (_, c) =>
                aisleColSet.has(c)
                  ? step === 3
                    ? "14px"
                    : "10px"
                  : step === 3
                  ? "minmax(38px, 1fr)"
                  : "minmax(0, 1fr)"
            ).join(" ");
            const roomSeats = room.cells
              .filter((c) => c.cellType === "SEAT" && c.seatId)
              .map((c) => previewSeatsById.get(c.seatId!))
              .filter((s): s is Seat => Boolean(s));
            const occCount = occupiedSeatCountsByRoom[room.id] ?? 0;
            const exactMatchedOcc = roomSeats.filter(
              (s) =>
                s.status === "OCCUPIED" ||
                occupiedCodes.has(s.seatCode.toUpperCase())
            ).length;
            let fallbackOccRemaining =
              exactMatchedOcc === 0 && occCount > 0 ? occCount : 0;

            return (
              <div key={room.id} className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-caption font-semibold text-fg truncate">
                    {room.name}
                  </span>
                  <span className="text-caption text-fg-3 tabular-nums shrink-0">
                    {roomSeats.length} seats
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <div
                    className={`grid w-full ${
                      step === 3 ? "min-w-max gap-1" : "gap-1.5"
                    } p-2.5 rounded-control bg-sunken/40 border border-line`}
                    style={{
                      gridTemplateColumns: colTemplate,
                    }}
                  >
                    {Array.from({ length: Math.max(1, room.rows) }, (_, r) =>
                      Array.from({ length: Math.max(1, room.cols) }, (_, c) => {
                        const cell = cellMap.get(`${r}:${c}`);
                        if (!cell || cell.cellType === "AISLE") {
                          return (
                            <span
                              key={`${r}-${c}`}
                              aria-hidden="true"
                              className={step === 3 ? "h-7" : "h-5 sm:h-6"}
                            />
                          );
                        }
                        if (cell.cellType === "DOOR") {
                          return (
                            <span
                              key={`${r}-${c}`}
                              title="Entry Door"
                              className={`${
                                step === 3 ? "h-7 px-1" : "h-5 sm:h-6"
                              } w-full rounded-sm bg-sunken text-accent flex items-center justify-center`}
                            >
                              <DoorOpen className={step === 3 ? "w-3.5 h-3.5" : "w-3 h-3"} />
                            </span>
                          );
                        }
                        if (cell.cellType === "RECEPTION") {
                          return (
                            <span
                              key={`${r}-${c}`}
                              title="Front Desk"
                              className={`${
                                step === 3 ? "h-7 px-1" : "h-5 sm:h-6"
                              } w-full rounded-sm bg-sunken text-accent flex items-center justify-center`}
                            >
                              <Monitor className={step === 3 ? "w-3.5 h-3.5" : "w-3 h-3"} />
                            </span>
                          );
                        }
                        const seat = cell.seatId
                          ? previewSeatsById.get(cell.seatId)
                          : undefined;
                        const isFloating = seat?.type === "ROTATIONAL";
                        const exactOccupied = Boolean(
                          seat &&
                            (seat.status === "OCCUPIED" ||
                              occupiedCodes.has(seat.seatCode.toUpperCase()))
                        );
                        let isOccupied = exactOccupied;
                        if (!isOccupied && fallbackOccRemaining > 0) {
                          isOccupied = true;
                          fallbackOccRemaining -= 1;
                        }

                        if (step === 3) {
                          return (
                            <span
                              key={`${r}-${c}`}
                              title={seat?.seatCode || "Seat"}
                              className={`w-full h-7 px-1.5 rounded-seat-sm border font-mono text-overline whitespace-nowrap flex items-center justify-center tabular-nums ${
                                isOccupied
                                  ? "bg-warn-bg border-warn/40 text-warn font-semibold"
                                  : isFloating
                                    ? "border-dashed border-accent bg-surface text-accent"
                                    : "border-line-strong bg-surface text-fg"
                              }`}
                            >
                              {seat?.seatCode || ""}
                            </span>
                          );
                        }

                        return (
                          <span
                            key={`${r}-${c}`}
                            title={
                              seat?.seatCode
                                ? `${seat.seatCode}${isOccupied ? " (Occupied)" : ""}`
                                : "Seat"
                            }
                            className={`w-full h-5 sm:h-6 rounded-sm border ${
                              isOccupied
                                ? "bg-warn-bg border-warn/50"
                                : isFloating
                                  ? "border-dashed border-accent bg-surface"
                                  : "border-line-strong bg-surface"
                            }`}
                          />
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Section>
    );
  };

  return (
    <div
      ref={builderTopRef}
      className={embedded ? "space-y-4 pb-24 lg:pb-0" : "space-y-4 pb-24 lg:pb-12"}
      data-testid="seat-map-builder"
    >
      {!embedded && (
        <SubpageHeader
          bleed="default"
          onBack={onCancel}
          backAriaLabel="Back to Floor Map"
          title="Seat Map Builder"
          subtitle={
            canSwitchBranch && branches.length > 1 && onSelectBranch
              ? undefined
              : branchName
          }
          rightActions={
            <>
              {canSwitchBranch && branches.length > 1 && onSelectBranch && (
                <div className="w-[132px] sm:w-auto max-w-full">
                  <SelectDropdown
                    variant="compact"
                    fullWidth
                    aria-label="Select branch for map builder"
                    value={branchId}
                    onChange={(e) => onSelectBranch(e.target.value)}
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </SelectDropdown>
                </div>
              )}

              {!hasExistingSeats && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleLoadSampleTemplate}
                  className="shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5 text-accent" />
                  <span className="hidden sm:inline">20-Seat Sample</span>
                  <span className="sm:hidden">Sample</span>
                </Button>
              )}
            </>
          }
        />
      )}

      {/* Builder Workspace: Live Preview sits above tabs on mobile, right sticky column on desktop */}
      <div
        className={
          hidePreview
            ? "space-y-3"
            : "grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
        }
      >
        {/* Live Blueprint Preview Column (Above tabs on mobile, Right sticky on desktop) */}
        {!hidePreview && (
          <div
            id="seat-blueprint-preview"
            className="order-1 lg:order-2 lg:col-start-8 lg:col-span-5 lg:row-start-1 lg:row-span-3 lg:sticky lg:top-20"
          >
            {renderPreviewPanel()}
          </div>
        )}

        <div
          className={
            hidePreview
              ? "flex flex-wrap items-center justify-between gap-2 border-b border-line pb-0.5"
              : "order-2 lg:order-1 lg:col-start-1 lg:col-span-7 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-0.5"
          }
        >
          <SegmentedControl
            variant="underline"
            ariaLabel="Seat map builder steps"
            value={step}
            onChange={(nextStep) => goToStep(nextStep)}
            options={[
              { value: 1 as const, label: "1. Floors" },
              { value: 2 as const, label: "2. Sizing" },
              { value: 3 as const, label: "3. Review" },
            ]}
          />

          {embedded && !hasExistingSeats && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleLoadSampleTemplate}
              className="shrink-0 mb-1"
            >
              <Sparkles className="w-3.5 h-3.5 text-accent" />
              <span>20-Seat Sample</span>
            </Button>
          )}
        </div>

        <div
          className={
            hidePreview
              ? "space-y-3"
              : "order-3 lg:order-3 lg:col-start-1 lg:col-span-7 space-y-3"
          }
        >
      {submitError && (
        <div
          role="alert"
          className="p-3 rounded-control bg-bad-bg border border-bad/25 text-bad text-caption font-medium"
        >
          {submitError}
        </div>
      )}

      {seatQuotaExceeded && maxSeats && (
        <div
          role="alert"
          className="p-3 rounded-control bg-warn-bg border border-warn/30 text-caption flex flex-wrap items-center justify-between gap-2"
        >
          <span className="text-fg font-medium tabular-nums">
            {planName || "Your plan"} supports up to {maxSeats} active seats (currently planning{" "}
            {projectedWorkspaceSeats}). Reduce seats or upgrade to add more capacity.
          </span>
          <Link
            href="/subscription"
            className="font-semibold text-accent hover:underline shrink-0"
          >
            Upgrade plan
          </Link>
        </div>
      )}
          {step === 1 && (
            <Section variant="card" className="sm:shadow-sm space-y-0 overflow-hidden">
              {/* Header Band */}
              <div className="bg-sunken/35 -mx-3 -mt-3 sm:-mx-4 sm:-mt-4 px-3 sm:px-4 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="font-display text-section font-bold text-fg tracking-tight">
                    Floors &amp; Rooms
                  </p>
                  <p className="text-caption text-fg-3 mt-0.5">
                    Name each floor and study room, or add more floors below.
                  </p>
                </div>
                <span className="text-caption font-semibold text-fg-2 tabular-nums shrink-0">
                  {floorsDraft.length} {floorsDraft.length === 1 ? "floor" : "floors"}
                </span>
              </div>

              {/* Per-Floor Rooms Configuration */}
              <div className="divide-y divide-line">
              {floorsDraft.map((fl, flIdx) => (
                <div key={fl.floorNumber} className="py-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="text-sm font-semibold text-fg">
                        Floor {fl.floorNumber}
                      </span>
                      <span className="text-caption text-fg-3 tabular-nums">
                        {fl.rooms.length} {fl.rooms.length === 1 ? "room" : "rooms"}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {fl.floorNumber > 1 && (
                        <Button
                          type="button"
                          variant="link"
                          size="sm"
                          onClick={() => copyFloor1ToFloor(fl.floorNumber)}
                          className="!px-0 !min-h-8 text-fg-2 hover:text-accent"
                        >
                          Match Floor 1
                        </Button>
                      )}
                      {floorsDraft.length < 10 && (
                        <Button
                          type="button"
                          variant="link"
                          size="sm"
                          onClick={() => duplicateFloorAsNew(fl.floorNumber)}
                          className="!px-0 !min-h-8 text-accent font-semibold underline underline-offset-4"
                        >
                          Copy floor
                        </Button>
                      )}
                      {flIdx > 0 &&
                        fl.rooms.every((r) => r.occupiedCount === 0) && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove Floor ${fl.floorNumber}`}
                            onClick={() => removeFloorByNumber(fl.floorNumber)}
                            className="!min-h-8 !min-w-8 text-fg-3 hover:text-bad"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {fl.rooms.map((rm, idx) => (
                      <div key={rm.draftKey} className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <input
                            id={`room-name-${rm.draftKey}`}
                            type="text"
                            aria-label={`Floor ${fl.floorNumber} Room ${idx + 1} name`}
                            value={rm.name}
                            onChange={(e) =>
                              updateRoom(fl.floorNumber, rm.draftKey, (r) => ({
                                ...r,
                                name: e.target.value,
                              }))
                            }
                            placeholder={`Room ${idx + 1}`}
                            className="w-full min-h-11 lg:min-h-10 px-3.5 rounded-control border border-line-strong bg-surface text-base lg:text-sm text-fg focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
                          />
                          {fl.rooms.length > 1 && rm.occupiedCount === 0 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Remove ${rm.name || `Room ${idx + 1}`}`}
                              onClick={() =>
                                removeRoomFromFloor(fl.floorNumber, rm.draftKey)
                              }
                              className="shrink-0 text-fg-3 hover:text-bad"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </div>

                        {rm.occupiedCount > 0 && (
                          <div className="flex flex-wrap items-center gap-2 text-caption">
                            <Badge variant="expiring">
                              <Lock className="w-3 h-3" />
                              <span>
                                {rm.occupiedCount}{" "}
                                {rm.occupiedCount === 1 ? "student" : "students"} seated
                              </span>
                            </Badge>
                            <span className="text-fg-3 tabular-nums">
                              {rm.targetSeatCount} seats. You can rename it, not remove it.
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {fl.rooms.length < 12 && (
                    <div>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        aria-label={`Increase rooms on Floor ${fl.floorNumber}`}
                        onClick={() =>
                          setRoomCountForFloor(fl.floorNumber, fl.rooms.length + 1)
                        }
                        className="!px-0 !min-h-9 text-accent font-semibold underline underline-offset-4"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add room to Floor {fl.floorNumber}</span>
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              </div>

              {floorsDraft.length < 10 && (
                <div className="pt-2 pb-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="md"
                    onClick={() => setFloorCount(floorsDraft.length + 1)}
                    className="w-full !min-h-11 !rounded-control !border !border-dashed !border-line-strong hover:!border-accent hover:!bg-accent-soft/40 !text-accent font-semibold"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add floor</span>
                  </Button>
                </div>
              )}

            </Section>
          )}

          {step === 2 && activeFloor && selectedRoom && (
            <Section variant="card" className="sm:shadow-sm space-y-4 overflow-hidden">
              <div className="bg-sunken/35 -mx-3 -mt-3 sm:-mx-4 sm:-mt-4 px-3 sm:px-4 py-3 border-b border-line flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display text-section font-bold text-fg tracking-tight">
                    Room Sizing
                  </p>
                  <p className="text-caption text-fg-3 truncate">
                    {selectedRoom.name}
                  </p>
                </div>
                {!hidePreview ? (
                  <a
                    href="#seat-blueprint-preview"
                    className="lg:hidden text-caption font-semibold text-accent hover:underline shrink-0"
                  >
                    Preview ({totalSeatsPlanned} seats)
                  </a>
                ) : (
                  <Badge variant="neutral">
                    <span className="tabular-nums">{totalSeatsPlanned} seats</span>
                  </Badge>
                )}
              </div>

              {/* Active Floor Chips */}
              {floorsDraft.length > 1 && (
                <div className="pb-3 border-b border-line">
                  <FilterChips
                    ariaLabel="Select floor to configure"
                    fadeEdge={false}
                    value={activeFloor.floorNumber}
                    onChange={(nextFloor) => {
                      setActiveFloorNum(nextFloor);
                      setPreviewFloorNum(nextFloor);
                      const matched = floorsDraft.find((f) => f.floorNumber === nextFloor);
                      setActiveRoomKey(matched?.rooms[0]?.draftKey ?? "");
                    }}
                    options={floorsDraft.map((fl) => ({
                      value: fl.floorNumber,
                      label: `Floor ${fl.floorNumber}`,
                    }))}
                  />
                </div>
              )}

              {/* Room Selector on Active Floor */}
              {activeFloor.rooms.length > 1 && (
                <SegmentedControl
                  ariaLabel="Select room to configure"
                  value={selectedRoom.draftKey}
                  onChange={(nextKey) => setActiveRoomKey(nextKey)}
                  options={activeFloor.rooms.map((rm) => ({
                    value: rm.draftKey,
                    label: rm.name,
                  }))}
                />
              )}

              {/* Occupied Room Guard Notice */}
              {selectedRoom.occupiedCount > 0 && (
                <div className="px-3 py-2 rounded-control bg-warn-bg border border-line text-caption text-fg">
                  <span className="font-semibold tabular-nums">
                    {selectedRoom.occupiedCount} occupied desk
                    {selectedRoom.occupiedCount === 1 ? "" : "s"}
                  </span>{" "}
                  stay locked; you can only expand capacity.
                </div>
              )}

              {/* Sizing Mode + Inputs */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-fg">
                    How would you like to size &ldquo;{selectedRoom.name}&rdquo;?
                  </label>

                  <SegmentedControl
                    ariaLabel="Room sizing mode"
                    fullWidthOnMobile
                    value={selectedRoom.sizingMode}
                    onChange={(nextMode) => {
                      updateRoom(activeFloor.floorNumber, selectedRoom.draftKey, (r) => {
                        if (nextMode === "DIMENSIONS") {
                          const plan = calculateGridFromSeatCount(
                            r.targetSeatCount ?? 24,
                            r.aislePreset ?? "CENTER"
                          );
                          return {
                            ...r,
                            sizingMode: "DIMENSIONS",
                            rows: plan.rows,
                            cols: plan.seatsPerRow,
                            aisleAfterCols: plan.aisleAfterCols,
                          };
                        }
                        const derivedCount = Math.max(
                          1,
                          (r.rows ?? 4) * (r.cols ?? 6)
                        );
                        return {
                          ...r,
                          sizingMode: "COUNT",
                          targetSeatCount: derivedCount,
                        };
                      });
                    }}
                    options={[
                      { value: "COUNT", label: "By Seat Count" },
                      { value: "DIMENSIONS", label: "By Dimensions" },
                    ]}
                  />
                </div>

                {(() => {
                  const countPlan = calculateGridFromSeatCount(
                    selectedRoom.targetSeatCount ?? 24,
                    selectedRoom.aislePreset ?? "CENTER",
                    selectedRoom.aisleAfterCols
                  );

                  const renderWalkwayColumnPicker = (
                    seatsPerRow: number,
                    activeCols: number[]
                  ) => {
                    if (seatsPerRow <= 1) return null;
                    return (
                      <div>
                        <label className="block text-caption font-semibold text-fg mb-1.5">
                          Insert walkway aisle after seat column
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {Array.from(
                            { length: Math.min(15, seatsPerRow - 1) },
                            (_, i) => i + 1
                          ).map((colNum) => {
                            const active = activeCols.includes(colNum);
                            return (
                              <Button
                                key={colNum}
                                type="button"
                                variant={active ? "primary" : "secondary"}
                                size="sm"
                                onClick={() =>
                                  updateRoom(
                                    activeFloor.floorNumber,
                                    selectedRoom.draftKey,
                                    (r) => {
                                      const baseCols =
                                        r.aisleAfterCols !== undefined
                                          ? r.aisleAfterCols
                                          : activeCols;
                                      const next = baseCols.includes(colNum)
                                        ? baseCols.filter((x) => x !== colNum)
                                        : [...baseCols, colNum].sort((a, b) => a - b);
                                      return { ...r, aisleAfterCols: next };
                                    }
                                  )
                                }
                                className={`!min-w-11 !min-h-11 lg:!min-w-9 lg:!min-h-9 !px-2.5 tabular-nums ${
                                  active
                                    ? "!bg-accent !text-on-accent !border-accent"
                                    : "!bg-surface !border-line !text-fg-2 hover:!text-fg"
                                }`}
                              >
                                {colNum}
                              </Button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  };

                  return selectedRoom.sizingMode === "COUNT" ? (
                    <div className="space-y-3">
                      <div>
                        <label
                          htmlFor="builder-seat-count"
                          className="block text-caption font-semibold text-fg mb-1.5"
                        >
                          Seats in {selectedRoom.name}
                        </label>
                        <input
                          id="builder-seat-count"
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={500}
                          value={selectedRoom.targetSeatCount ?? 24}
                          onChange={(e) => {
                            const val = Math.max(
                              1,
                              Math.min(500, Number(e.target.value) || 1)
                            );
                            const nextPlan = calculateGridFromSeatCount(
                              val,
                              selectedRoom.aislePreset ?? "CENTER"
                            );
                            updateRoom(
                              activeFloor.floorNumber,
                              selectedRoom.draftKey,
                              (r) => ({
                                ...r,
                                targetSeatCount: val,
                                ...(r.aisleAfterCols !== undefined
                                  ? {
                                      aisleAfterCols: r.aisleAfterCols.filter(
                                        (c) => c >= 1 && c < nextPlan.seatsPerRow
                                      ),
                                    }
                                  : {}),
                              })
                            );
                          }}
                          className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-base lg:text-sm text-fg tabular-nums focus:outline-none focus:border-accent disabled:opacity-60"
                        />
                      </div>

                      {renderWalkwayColumnPicker(
                        countPlan.seatsPerRow,
                        countPlan.aisleAfterCols
                      )}

                      <div className="text-caption text-fg-2 bg-sunken px-3 py-2 rounded-control flex items-center gap-2 tabular-nums">
                        <LayoutGrid className="w-4 h-4 text-accent shrink-0" />
                        <span>
                          Auto-fits cleanly as{" "}
                          <span className="font-semibold text-fg">
                            {countPlan.rows} rows x {countPlan.seatsPerRow} seats/row
                          </span>
                          {countPlan.aisleAfterCols.length > 0
                            ? ` (aisle after col ${countPlan.aisleAfterCols.join(", ")})`
                            : " (no aisle)"}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="builder-rows"
                            className="block text-caption font-semibold text-fg mb-1.5"
                          >
                            Rows (A–Z)
                          </label>
                          <input
                            id="builder-rows"
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={26}
                            value={selectedRoom.rows ?? 4}
                            onChange={(e) => {
                              const val = Math.max(
                                1,
                                Math.min(26, Number(e.target.value) || 1)
                              );
                              updateRoom(
                                activeFloor.floorNumber,
                                selectedRoom.draftKey,
                                (r) => ({
                                  ...r,
                                  rows: val,
                                })
                              );
                            }}
                            className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-base lg:text-sm text-fg tabular-nums focus:outline-none focus:border-accent disabled:opacity-60"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="builder-cols"
                            className="block text-caption font-semibold text-fg mb-1.5"
                          >
                            Seats per Row
                          </label>
                          <input
                            id="builder-cols"
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={24}
                            value={selectedRoom.cols ?? 6}
                            onChange={(e) => {
                              const val = Math.max(
                                1,
                                Math.min(24, Number(e.target.value) || 1)
                              );
                              updateRoom(
                                activeFloor.floorNumber,
                                selectedRoom.draftKey,
                                (r) => ({
                                  ...r,
                                  cols: val,
                                  aisleAfterCols: resolveAisleAfterCols(
                                    val,
                                    r.aislePreset ?? "NONE",
                                    r.aisleAfterCols
                                  ),
                                })
                              );
                            }}
                            className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-base lg:text-sm text-fg tabular-nums focus:outline-none focus:border-accent disabled:opacity-60"
                          />
                        </div>
                      </div>

                      {renderWalkwayColumnPicker(
                        selectedRoom.cols ?? 6,
                        selectedRoom.aisleAfterCols ?? []
                      )}

                      <div className="text-caption text-fg-2 bg-sunken px-3 py-2 rounded-control tabular-nums">
                        Total capacity in room:{" "}
                        <span className="font-semibold text-fg">
                          {(selectedRoom.rows ?? 4) * (selectedRoom.cols ?? 6)} seats
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {/* Zone & Default Seat Type */}
                <div
                  className={`grid grid-cols-1 ${
                    hidePreview ? "" : "sm:grid-cols-2"
                  } gap-3 pt-2 border-t border-line`}
                >
                  <div>
                    <label
                      htmlFor="builder-room-zone"
                      className="block text-caption font-semibold text-fg mb-1.5"
                    >
                      Study Zone
                    </label>
                    <SelectDropdown
                      id="builder-room-zone"
                      fullWidth
                      value={selectedRoom.zone}
                      onChange={(e) =>
                        updateRoom(activeFloor.floorNumber, selectedRoom.draftKey, (r) => ({
                          ...r,
                          zone: e.target.value,
                        }))
                      }
                    >
                      {ZONE_OPTIONS.map((z) => (
                        <option key={z.value} value={z.value}>
                          {z.label}
                        </option>
                      ))}
                    </SelectDropdown>
                  </div>

                  <div>
                    <label className="block text-caption font-semibold text-fg mb-1.5">
                      Default Seat Type
                    </label>
                    <SegmentedControl
                      ariaLabel="Default seat type"
                      fullWidthOnMobile
                      value={selectedRoom.seatingType}
                      onChange={(nextType) =>
                        updateRoom(activeFloor.floorNumber, selectedRoom.draftKey, (r) => ({
                          ...r,
                          seatingType: nextType,
                        }))
                      }
                      options={[
                        { value: "RESERVED", label: "Reserved" },
                        { value: "ROTATIONAL", label: "Rotational" },
                      ]}
                    />
                  </div>
                </div>

                {/* Collapsible Architectural Door & Desk Options */}
                <div className="pt-2 border-t border-line">
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={() =>
                      setShowAdvancedForRoom((prev) => ({
                        ...prev,
                        [selectedRoom.draftKey]: !prev[selectedRoom.draftKey],
                      }))
                    }
                    className="!px-0 !min-h-9"
                  >
                    {showAdvancedForRoom[selectedRoom.draftKey] ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                    <span>Door and front desk options</span>
                  </Button>

                  {showAdvancedForRoom[selectedRoom.draftKey] && (
                    <div className="mt-3 space-y-3">
                      <div>
                        <label className="block text-caption font-medium text-fg-2 mb-1.5">
                          Entry Door Position
                        </label>
                        <FilterChips
                          ariaLabel="Entry door position"
                          fadeEdge={false}
                          value={
                            selectedRoom.doorPosition === null ||
                            selectedRoom.doorPosition === undefined
                              ? "NONE"
                              : String(selectedRoom.doorPosition)
                          }
                          onChange={(val) =>
                            updateRoom(activeFloor.floorNumber, selectedRoom.draftKey, (r) => ({
                              ...r,
                              doorPosition:
                                val === "NONE" ? null : (Number(val) as DoorClockPosition),
                            }))
                          }
                          options={DOOR_OPTIONS.map((d) => ({
                            value: d.value,
                            label: d.label,
                          }))}
                        />
                      </div>

                      <label className="flex items-center gap-2.5 text-caption text-fg cursor-pointer min-h-9">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedRoom.includeReceptionDesk)}
                          onChange={(e) =>
                            updateRoom(
                              activeFloor.floorNumber,
                              selectedRoom.draftKey,
                              (r) => ({
                                ...r,
                                includeReceptionDesk: e.target.checked,
                              })
                            )
                          }
                          className="w-4 h-4 accent-accent"
                        />
                        <span>Include a front desk marker near the entry</span>
                      </label>
                    </div>
                  )}
                </div>
              </div>

            </Section>
          )}

          {step === 3 && (
            <Section variant="card" className="sm:shadow-sm space-y-4 overflow-hidden">
              <div className="bg-sunken/35 -mx-3 -mt-3 sm:-mx-4 sm:-mt-4 px-3 sm:px-4 py-3 border-b border-line flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display text-section font-bold text-fg tracking-tight">
                    Numbering &amp; Review
                  </p>
                  <p className="text-caption text-fg-3 mt-0.5">
                    Choose how desk labels are generated across {branchName}.
                    {floorsDraft.length > 1 && numberingMode === "ROW_COL"
                      ? " Floors 2+ prefix F2-, F3-, ... automatically."
                      : ""}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                  Seat Numbering Style
                </p>

                <div
                  className={`grid grid-cols-1 ${
                    hidePreview ? "" : "sm:grid-cols-2"
                  } gap-2.5 pt-1`}
                >
                  {[
                    {
                      id: "ROW_COL" as const,
                      title: "Row & Column",
                      sample: "A-01, A-02, B-01",
                      desc: "Best for grid halls and rows",
                    },
                    {
                      id: "SEQUENTIAL" as const,
                      title: "Sequential",
                      sample: `${sequentialPrefix || ""}001, ${sequentialPrefix || ""}002`,
                      desc: "Continuous desk numbering across rooms",
                    },
                  ].map((opt) => {
                    const active = numberingMode === opt.id;
                    return (
                      <Button
                        key={opt.id}
                        type="button"
                        variant="ghost"
                        onClick={() => setNumberingMode(opt.id)}
                        className={`!h-auto !p-3 !rounded-control !border !flex !flex-col !items-stretch !text-left space-y-1 ${
                          active
                            ? "!bg-accent-soft !border-accent"
                            : "!bg-surface !border-line hover:!border-line-strong"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                          <span className="text-sm font-semibold text-fg">
                            {opt.title}
                          </span>
                          <span className="text-overline font-mono text-accent whitespace-nowrap">
                            {opt.sample}
                          </span>
                        </div>
                        <p className="text-caption font-normal text-fg-3 w-full">{opt.desc}</p>
                      </Button>
                    );
                  })}
                </div>

                {numberingMode === "SEQUENTIAL" && (
                  <div className="pt-2 max-w-xs">
                    <label
                      htmlFor="builder-seq-prefix"
                      className="block text-caption font-semibold text-fg mb-1"
                    >
                      Number Prefix (optional)
                    </label>
                    <input
                      id="builder-seq-prefix"
                      type="text"
                      maxLength={6}
                      placeholder="S-"
                      value={sequentialPrefix}
                      onChange={(e) =>
                        setSequentialPrefix(e.target.value.toUpperCase())
                      }
                      className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-base lg:text-sm font-mono text-fg focus:outline-none focus:border-accent"
                    />
                  </div>
                )}
              </div>

              {/* Clean Summary Overview */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-line border border-line rounded-control overflow-hidden text-caption">
                <div className="bg-surface px-3 py-2.5">
                  <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                    Floors
                  </p>
                  <p className="font-display text-section font-bold text-fg tabular-nums mt-0.5">
                    {floorsDraft.length}
                  </p>
                </div>
                <div className="bg-surface px-3 py-2.5">
                  <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                    Rooms
                  </p>
                  <p className="font-display text-section font-bold text-fg tabular-nums mt-0.5">
                    {totalRoomsCount}
                  </p>
                </div>
                <div className="bg-surface px-3 py-2.5">
                  <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                    Reserved
                  </p>
                  <p className="font-display text-section font-bold text-fg tabular-nums mt-0.5">
                    {dedicatedCount}
                  </p>
                </div>
                <div className="bg-surface px-3 py-2.5">
                  <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                    Rotational
                  </p>
                  <p className="font-display text-section font-bold text-fg tabular-nums mt-0.5">
                    {floatingCount}
                  </p>
                </div>
              </div>

              {/* Sample Codes Line */}
              {compiledPreview.ok && compiledPreview.seats.length > 0 && (
                <div className="p-3 rounded-control bg-sunken/70 border border-line text-caption text-fg-2 flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-fg">Sample codes:</span>
                  {compiledPreview.seats.slice(0, 6).map((s) => (
                    <span
                      key={s.id}
                      className="px-2 py-0.5 rounded-tag bg-surface border border-line font-mono text-overline text-fg"
                    >
                      {s.seatCode}
                    </span>
                  ))}
                  {compiledPreview.seats.length > 6 && (
                    <span className="text-fg-3 tabular-nums">
                      ... {compiledPreview.seats[compiledPreview.seats.length - 1]?.seatCode}
                    </span>
                  )}
                </div>
              )}

            </Section>
          )}

          {/* Unified Step Navigator: Sticky bottom bar on mobile, clean footer on desktop */}
          <div
            data-testid="seat-builder-navigator"
            className="fixed bottom-0 inset-x-0 z-40 bg-surface/95 backdrop-blur-xs border-t border-line px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] flex items-center justify-between gap-3 lg:static lg:z-auto lg:bg-surface lg:border lg:border-line lg:rounded-card lg:px-4 lg:py-3"
          >
            <div className="min-w-0 lg:hidden">
              <p className="font-display text-base font-bold text-fg tabular-nums leading-tight">
                {totalSeatsPlanned} {totalSeatsPlanned === 1 ? "seat" : "seats"}
              </p>
              <p className="text-caption text-fg-3 tabular-nums truncate">
                {hasExistingSeats
                  ? seatDelta === 0
                    ? "No change"
                    : seatDelta > 0
                    ? `+${seatDelta} seats`
                    : `${seatDelta} seats`
                  : `${floorsDraft.length} ${floorsDraft.length === 1 ? "floor" : "floors"}, ${totalRoomsCount} ${totalRoomsCount === 1 ? "room" : "rooms"}`}
              </p>
            </div>

            <div className="flex items-center gap-2 ml-auto shrink-0">
              {step > 1 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() => goToStep((step - 1) as 1 | 2)}
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </Button>
              )}
              {step === 1 && (
                <Button
                  type="button"
                  size="md"
                  aria-label="Next: Room Sizing"
                  onClick={() => {
                    setActiveFloorNum(floorsDraft[0].floorNumber);
                    setPreviewFloorNum(floorsDraft[0].floorNumber);
                    setActiveRoomKey(floorsDraft[0].rooms[0]?.draftKey ?? "");
                    goToStep(2);
                  }}
                >
                  <span>
                    Next: <span className="hidden sm:inline">Room </span>Sizing
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              )}
              {step === 2 && (
                <Button
                  type="button"
                  size="md"
                  aria-label="Next: Review & Numbering"
                  onClick={() => goToStep(3)}
                >
                  <span>
                    Next: Review<span className="hidden sm:inline"> &amp; Numbering</span>
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              )}
              {step === 3 && (
                <Button
                  type="button"
                  size="md"
                  disabled={
                    isSubmitting ||
                    !compiledPreview.ok ||
                    totalSeatsPlanned === 0 ||
                    seatQuotaExceeded
                  }
                  onClick={() => void handleApplyBlueprint()}
                >
                  {isSubmitting
                    ? "Creating Seat Map..."
                    : hasExistingSeats
                    ? "Apply Seat Map"
                    : "Create Seat Map"}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
