"use client";

import React, { useMemo, useState } from "react";
import {
  Building2,
  ChevronDown,
  ChevronUp,
  Copy,
  DoorOpen,
  LayoutGrid,
  Lock,
  Monitor,
  Sparkles,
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
    seatingType: template?.seatingType || "DEDICATED",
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
            firstSeat?.type === "FLEXIBLE" ? "FLEXIBLE" : "DEDICATED";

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
            preserveExisting: occupiedCount > 0,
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
  onCancel,
  onSuccess,
}: SeatMapBuilderProps) {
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

  const hasExistingSeats = existingSeats.some((s) => s.isActive !== false);

  const setFloorCount = (targetCount: number) => {
    const clamped = Math.min(10, Math.max(1, targetCount));
    setFloorsDraft((prev) => {
      if (clamped === prev.length) return prev;
      if (clamped > prev.length) {
        const next = [...prev];
        for (let f = prev.length + 1; f <= clamped; f++) {
          next.push({
            floorNumber: f,
            rooms: [
              makeRoomDraft({
                floorNumber: f,
                index: 0,
                totalOnFloor: 1,
              }),
            ],
          });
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
            seatingType: "DEDICATED",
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
    ? compiledPreview.seats.filter((s) => s.type === "DEDICATED").length
    : 0;
  const floatingCount = Math.max(0, totalSeatsPlanned - dedicatedCount);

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
          ...(rm.sizingMode === "DIMENSIONS" && rm.aisleAfterCols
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

  const renderPreviewPanel = () => (
    <Section variant="card" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line">
        <div>
          <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
            Live Blueprint Preview
          </p>
          <p className="text-caption text-fg-2 tabular-nums mt-0.5">
            {floorsDraft.length} {floorsDraft.length === 1 ? "floor" : "floors"},{" "}
            {totalRoomsCount} {totalRoomsCount === 1 ? "room" : "rooms"},{" "}
            <span className="font-semibold text-fg">{totalSeatsPlanned} seats</span>
          </p>
        </div>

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
      </div>

      {!compiledPreview.ok ? (
        <div className="p-3 rounded-control bg-bad-bg text-bad text-caption font-medium">
          {compiledPreview.error}
        </div>
      ) : previewFloorLayouts.length === 0 ? (
        <p className="text-caption text-fg-3 py-6 text-center">
          No rooms on Floor {previewFloorNum}.
        </p>
      ) : (
        <div className="space-y-5 max-h-[540px] overflow-y-auto pr-1">
          {previewFloorLayouts.map((room) => {
            const cellMap = new Map(
              room.cells.map((c) => [`${c.row}:${c.col}`, c])
            );
            const roomSeats = room.cells
              .filter((c) => c.cellType === "SEAT" && c.seatId)
              .map((c) => previewSeatsById.get(c.seatId!))
              .filter((s): s is Seat => Boolean(s));
            const occCount = occupiedSeatCountsByRoom[room.id] ?? 0;

            return (
              <div key={room.id} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-line">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-caption font-semibold text-fg truncate">
                      {room.name}
                    </span>
                    <Badge variant="neutral">
                      {formatZoneLabel(room.zone)}
                    </Badge>
                    {occCount > 0 && (
                      <Badge variant="expiring">{occCount} in use</Badge>
                    )}
                  </div>
                  <span className="text-caption text-fg-3 tabular-nums shrink-0">
                    {roomSeats.length} seats
                  </span>
                </div>

                <div className="overflow-x-auto pb-1">
                  <div
                    className="inline-grid gap-1 p-2 rounded-control bg-page border border-line"
                    style={{
                      gridTemplateColumns: `repeat(${Math.max(1, room.cols)}, minmax(14px, 18px))`,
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
                              className="w-4 h-4"
                            />
                          );
                        }
                        if (cell.cellType === "DOOR") {
                          return (
                            <span
                              key={`${r}-${c}`}
                              title="Entry Door"
                              className="w-4 h-4 rounded-sm bg-sunken text-accent flex items-center justify-center"
                            >
                              <DoorOpen className="w-2.5 h-2.5" />
                            </span>
                          );
                        }
                        if (cell.cellType === "RECEPTION") {
                          return (
                            <span
                              key={`${r}-${c}`}
                              title="Front Desk"
                              className="w-4 h-4 rounded-sm bg-sunken text-accent flex items-center justify-center"
                            >
                              <Monitor className="w-2.5 h-2.5" />
                            </span>
                          );
                        }
                        const seat = cell.seatId
                          ? previewSeatsById.get(cell.seatId)
                          : undefined;
                        const isFloating = seat?.type === "FLEXIBLE";
                        return (
                          <span
                            key={`${r}-${c}`}
                            title={seat?.seatCode || "Seat"}
                            className={`w-4 h-4 rounded-sm border bg-surface ${
                              isFloating
                                ? "border-dashed border-accent"
                                : "border-line-strong"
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

      <div className="pt-2 border-t border-line flex flex-wrap items-center justify-between gap-2 text-caption text-fg-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm border border-line-strong bg-surface inline-block" />
            Dedicated
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm border border-dashed border-accent bg-surface inline-block" />
            Floating
          </span>
        </div>
        <span className="tabular-nums">
          Edit doors or pillars later in Customize
        </span>
      </div>
    </Section>
  );

  return (
    <div className="space-y-4 pb-12" data-testid="seat-map-builder">
      {/* Fullscreen Sticky Header */}
      <SubpageHeader
        bleed="fullscreen"
        onBack={onCancel}
        backAriaLabel="Back to Floor Map"
        title="Build Library Seat Map"
        subtitle={branchName}
        rightActions={
          <>
            {canSwitchBranch && branches.length > 1 && onSelectBranch && (
              <SelectDropdown
                variant="compact"
                aria-label="Select branch for map builder"
                value={branchId}
                onChange={(e) => onSelectBranch(e.target.value)}
                className="max-w-[140px] sm:max-w-none"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </SelectDropdown>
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

      {/* Bounded Builder Workspace (full-bleed header spans above) */}
      <div className="max-w-[1280px] mx-auto space-y-4">
      {/* 3-Step Underline Tabs (canonical SegmentedControl) */}
      <SegmentedControl
        variant="underline"
        ariaLabel="Seat map builder steps"
        value={step}
        onChange={(nextStep) => setStep(nextStep)}
        options={[
          { value: 1 as const, label: "1. Floors & Rooms" },
          { value: 2 as const, label: "2. Room Sizing" },
          { value: 3 as const, label: "3. Numbering & Review" },
        ]}
      />

      {submitError && (
        <div
          role="alert"
          className="p-3 rounded-control bg-bad-bg border border-line text-bad text-caption font-medium"
        >
          {submitError}
        </div>
      )}

      {/* Clean Two-Column Layout on Desktop (Single Column on Mobile/Tablet) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 space-y-3">
          {step === 1 && (
            <Section variant="card" className="divide-y divide-line">
              {/* Row 1: Number of Floors */}
              <div className="pb-3 flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <p className="text-sm font-semibold text-fg">
                    How many floors does this branch have?
                  </p>
                  <p className="text-caption text-fg-3 mt-0.5">
                    Add each study floor and name the rooms or halls on it.
                  </p>
                </div>

                <NumberStepper
                  allowInput
                  min={1}
                  max={10}
                  value={floorsDraft.length}
                  onChange={(next) => setFloorCount(next)}
                  decreaseAriaLabel="Decrease floor count"
                  increaseAriaLabel="Increase floor count"
                  inputAriaLabel="Number of floors"
                />
              </div>

              {/* Per-Floor Rooms Configuration */}
              {floorsDraft.map((fl) => (
                <div key={fl.floorNumber} className="py-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-accent shrink-0" />
                      <span className="text-sm font-semibold text-fg">
                        Floor {fl.floorNumber}
                      </span>
                      <span className="text-caption text-fg-3 tabular-nums">
                        {fl.rooms.length} {fl.rooms.length === 1 ? "room" : "rooms"}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {fl.floorNumber > 1 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => copyFloor1ToFloor(fl.floorNumber)}
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Floor 1</span>
                        </Button>
                      )}

                      <NumberStepper
                        min={1}
                        max={12}
                        value={fl.rooms.length}
                        onChange={(next) => setRoomCountForFloor(fl.floorNumber, next)}
                        decreaseAriaLabel={`Decrease rooms on Floor ${fl.floorNumber}`}
                        increaseAriaLabel={`Increase rooms on Floor ${fl.floorNumber}`}
                        inputAriaLabel={`Rooms on Floor ${fl.floorNumber}`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {fl.rooms.map((rm, idx) => (
                      <div key={rm.draftKey} className="space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <label
                            htmlFor={`room-name-${rm.draftKey}`}
                            className="text-caption text-fg-3"
                          >
                            Room {idx + 1}
                          </label>
                          {rm.occupiedCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-overline font-medium text-warn tabular-nums">
                              <Lock className="w-3 h-3" />
                              {rm.occupiedCount} in use
                            </span>
                          )}
                        </div>
                        <input
                          id={`room-name-${rm.draftKey}`}
                          type="text"
                          value={rm.name}
                          onChange={(e) =>
                            updateRoom(fl.floorNumber, rm.draftKey, (r) => ({
                              ...r,
                              name: e.target.value,
                            }))
                          }
                          placeholder={`Room ${idx + 1}`}
                          className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              <div className="pt-3 border-t border-line flex items-center justify-end gap-2.5">
                <Button
                  size="md"
                  onClick={() => {
                    setActiveFloorNum(floorsDraft[0].floorNumber);
                    setPreviewFloorNum(floorsDraft[0].floorNumber);
                    setActiveRoomKey(floorsDraft[0].rooms[0]?.draftKey ?? "");
                    setStep(2);
                  }}
                >
                  <span>Next: Room Sizing</span>
                </Button>
              </div>
            </Section>
          )}

          {step === 2 && activeFloor && selectedRoom && (
            <Section variant="card" className="space-y-4">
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
                <div className="p-3 rounded-control bg-warn-bg border border-line space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-caption text-fg">
                      <span className="font-semibold">{selectedRoom.name}</span> currently has{" "}
                      <span className="font-semibold tabular-nums">
                        {selectedRoom.occupiedCount}
                      </span>{" "}
                      occupied desk{selectedRoom.occupiedCount === 1 ? "" : "s"}. Existing
                      students and seat numbers stay locked; you can preserve as-is or add extra
                      capacity.
                    </p>
                  </div>
                  <SegmentedControl
                    ariaLabel="Occupied room update mode"
                    value={selectedRoom.preserveExisting ? "KEEP" : "EXPAND"}
                    onChange={(mode) => {
                      const existingCount = existingSeats.filter(
                        (s) =>
                          s.isActive !== false &&
                          s.roomId === selectedRoom.roomId
                      ).length;
                      updateRoom(activeFloor.floorNumber, selectedRoom.draftKey, (r) => ({
                        ...r,
                        preserveExisting: mode === "KEEP",
                        targetSeatCount: Math.max(
                          existingCount,
                          r.targetSeatCount ?? existingCount
                        ),
                      }));
                    }}
                    options={[
                      { value: "KEEP", label: "Keep Existing" },
                      { value: "EXPAND", label: "Expand Capacity" },
                    ]}
                  />
                </div>
              )}

              {/* Sizing Mode + Inputs */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-semibold text-fg">
                    How would you like to size &ldquo;{selectedRoom.name}&rdquo;?
                  </label>

                  <SegmentedControl
                    ariaLabel="Room sizing mode"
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

                {selectedRoom.sizingMode === "COUNT" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                        disabled={Boolean(
                          selectedRoom.occupiedCount > 0 && selectedRoom.preserveExisting
                        )}
                        value={selectedRoom.targetSeatCount ?? 24}
                        onChange={(e) => {
                          const val = Math.max(1, Math.min(500, Number(e.target.value) || 1));
                          updateRoom(activeFloor.floorNumber, selectedRoom.draftKey, (r) => ({
                            ...r,
                            targetSeatCount: val,
                          }));
                        }}
                        className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-base lg:text-sm text-fg tabular-nums focus:outline-none focus:border-accent disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label className="block text-caption font-semibold text-fg mb-1.5">
                        Walkway / Aisle
                      </label>
                      <SegmentedControl
                        ariaLabel="Walkway aisle preset"
                        fullWidthOnMobile
                        disabled={Boolean(
                          selectedRoom.occupiedCount > 0 && selectedRoom.preserveExisting
                        )}
                        value={selectedRoom.aislePreset ?? "CENTER"}
                        onChange={(nextPreset) =>
                          updateRoom(activeFloor.floorNumber, selectedRoom.draftKey, (r) => ({
                            ...r,
                            aislePreset: nextPreset,
                          }))
                        }
                        options={[
                          { value: "NONE" as AislePreset, label: "None" },
                          { value: "CENTER" as AislePreset, label: "Center" },
                          { value: "DOUBLE" as AislePreset, label: "2 Aisles" },
                        ]}
                      />
                    </div>

                    <div className="sm:col-span-2 text-caption text-fg-2 bg-sunken px-3 py-2 rounded-control flex items-center gap-2 tabular-nums">
                      <LayoutGrid className="w-4 h-4 text-accent shrink-0" />
                      {(() => {
                        const plan = calculateGridFromSeatCount(
                          selectedRoom.targetSeatCount ?? 24,
                          selectedRoom.aislePreset ?? "CENTER"
                        );
                        return (
                          <span>
                            Auto-fits cleanly as{" "}
                            <span className="font-semibold text-fg">
                              {plan.rows} rows x {plan.seatsPerRow} seats/row
                            </span>
                            {plan.aisleAfterCols.length > 0
                              ? ` (aisle after col ${plan.aisleAfterCols.join(", ")})`
                              : " (no aisle)"}
                          </span>
                        );
                      })()}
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
                          disabled={Boolean(
                            selectedRoom.occupiedCount > 0 && selectedRoom.preserveExisting
                          )}
                          value={selectedRoom.rows ?? 4}
                          onChange={(e) => {
                            const val = Math.max(1, Math.min(26, Number(e.target.value) || 1));
                            updateRoom(activeFloor.floorNumber, selectedRoom.draftKey, (r) => ({
                              ...r,
                              rows: val,
                            }));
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
                          disabled={Boolean(
                            selectedRoom.occupiedCount > 0 && selectedRoom.preserveExisting
                          )}
                          value={selectedRoom.cols ?? 6}
                          onChange={(e) => {
                            const val = Math.max(1, Math.min(24, Number(e.target.value) || 1));
                            updateRoom(activeFloor.floorNumber, selectedRoom.draftKey, (r) => ({
                              ...r,
                              cols: val,
                              aisleAfterCols: resolveAisleAfterCols(
                                val,
                                r.aislePreset ?? "NONE",
                                r.aisleAfterCols
                              ),
                            }));
                          }}
                          className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-base lg:text-sm text-fg tabular-nums focus:outline-none focus:border-accent disabled:opacity-60"
                        />
                      </div>
                    </div>

                    {(selectedRoom.cols ?? 6) > 1 && (
                      <div>
                        <label className="block text-caption font-semibold text-fg mb-1.5">
                          Insert walkway aisle after seat column
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {Array.from(
                            { length: Math.min(15, (selectedRoom.cols ?? 6) - 1) },
                            (_, i) => i + 1
                          ).map((colNum) => {
                            const active = (selectedRoom.aisleAfterCols ?? []).includes(colNum);
                            return (
                              <Button
                                key={colNum}
                                type="button"
                                variant={active ? "primary" : "secondary"}
                                size="sm"
                                disabled={Boolean(
                                  selectedRoom.occupiedCount > 0 &&
                                    selectedRoom.preserveExisting
                                )}
                                onClick={() =>
                                  updateRoom(
                                    activeFloor.floorNumber,
                                    selectedRoom.draftKey,
                                    (r) => {
                                      const cur = r.aisleAfterCols ?? [];
                                      const next = cur.includes(colNum)
                                        ? cur.filter((x) => x !== colNum)
                                        : [...cur, colNum].sort((a, b) => a - b);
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
                    )}

                    <div className="text-caption text-fg-2 bg-sunken px-3 py-2 rounded-control tabular-nums">
                      Total capacity in room:{" "}
                      <span className="font-semibold text-fg">
                        {(selectedRoom.rows ?? 4) * (selectedRoom.cols ?? 6)} seats
                      </span>
                    </div>
                  </div>
                )}

                {/* Zone & Default Seat Type */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-line">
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
                      value={selectedRoom.seatingType}
                      onChange={(nextType) =>
                        updateRoom(activeFloor.floorNumber, selectedRoom.draftKey, (r) => ({
                          ...r,
                          seatingType: nextType,
                        }))
                      }
                      options={[
                        { value: "DEDICATED", label: "Dedicated" },
                        { value: "FLEXIBLE", label: "Floating" },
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

              <div className="pt-3 border-t border-line flex items-center justify-between gap-2.5">
                <Button variant="secondary" size="md" onClick={() => setStep(1)}>
                  Back
                </Button>
                <Button size="md" onClick={() => setStep(3)}>
                  Next: Review &amp; Numbering
                </Button>
              </div>
            </Section>
          )}

          {step === 3 && (
            <Section variant="card" className="space-y-4">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-fg">
                  Seat Numbering Style
                </p>
                <p className="text-caption text-fg-3">
                  Choose how desk labels are generated across {branchName}.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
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
                        <div className="flex items-center justify-between gap-2 w-full">
                          <span className="text-sm font-semibold text-fg">
                            {opt.title}
                          </span>
                          <span className="text-overline font-mono text-accent">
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
              <div className="pt-3 border-t border-line grid grid-cols-2 sm:grid-cols-4 gap-3 text-caption">
                <div>
                  <p className="text-fg-3">Floors</p>
                  <p className="text-base font-semibold text-fg tabular-nums">
                    {floorsDraft.length}
                  </p>
                </div>
                <div>
                  <p className="text-fg-3">Rooms</p>
                  <p className="text-base font-semibold text-fg tabular-nums">
                    {totalRoomsCount}
                  </p>
                </div>
                <div>
                  <p className="text-fg-3">Dedicated</p>
                  <p className="text-base font-semibold text-fg tabular-nums">
                    {dedicatedCount}
                  </p>
                </div>
                <div>
                  <p className="text-fg-3">Floating</p>
                  <p className="text-base font-semibold text-fg tabular-nums">
                    {floatingCount}
                  </p>
                </div>
              </div>

              {/* Sample Codes Line */}
              {compiledPreview.ok && compiledPreview.seats.length > 0 && (
                <div className="p-3 rounded-control bg-sunken text-caption text-fg-2 flex flex-wrap items-center gap-1.5">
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

              <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-2.5">
                <Button variant="secondary" size="md" onClick={() => setStep(2)}>
                  Back
                </Button>
                <Button
                  size="md"
                  disabled={isSubmitting || !compiledPreview.ok || totalSeatsPlanned === 0}
                  onClick={() => void handleApplyBlueprint()}
                >
                  {isSubmitting
                    ? "Creating Seat Map..."
                    : hasExistingSeats
                    ? "Apply Seat Map"
                    : "Create Seat Map"}
                </Button>
              </div>
            </Section>
          )}
        </div>

        {/* Live Blueprint Preview Column */}
        <div className="lg:col-span-5 lg:sticky lg:top-20">
          {renderPreviewPanel()}
        </div>
      </div>
      </div>
    </div>
  );
}
