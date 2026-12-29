"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Lock,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import type { RoomLayout, Seat, SeatZone, SeatingType } from "@/types";
import { Button, buttonClasses } from "@/components/ui/Button";
import { fieldControlClasses } from "@/components/ui/Field";
import { FilterChips } from "@/components/ui/FilterChips";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Switch } from "@/components/ui/Switch";
import { SeatGrid } from "@/components/seats/SeatGrid";
import {
  buildBranchBlueprint,
  buildPairedAisleAfterCols,
  calculateGridFromSeatCount,
  type FloorBlueprintInput,
} from "@/lib/domain/seat-layout";

export interface GuidedSeatNavState {
  subFlowActive: boolean;
  canGoPrev: boolean;
  isBuildAction: boolean;
  isSubmitting: boolean;
  buildDisabled: boolean;
}

export interface GuidedSeatSetupProps {
  tenantId: string;
  branchId: string;
  branchName: string;
  existingLayouts: RoomLayout[];
  existingSeats: Seat[];
  occupiedSeatCountsByRoom: Record<string, number>;
  isLoadingMap?: boolean;
  maxSeats?: number;
  planName?: string;
  otherBranchesSeatCount?: number;
  /** Flatten outer card margins/borders when embedded inside /setup wizard canvas (Two-Surface Rule). */
  embedded?: boolean;
  /** Suppress the internal inline Back/Next footer when parent owns a unified sticky bar. */
  hideInternalNavigator?: boolean;
  navActionsRef?: React.MutableRefObject<{ back: () => void; next: () => void } | null>;
  onSubFlowNavStateChange?: (state: GuidedSeatNavState) => void;
  onPreviewSeatClick?: (seat: Seat) => void;
  initialPreviewFloor?: number;
  onOpenCustomizeMap?: (floorNumber: number) => void;
  onBuilt?: (result: {
    branchId: string | null;
    layouts: RoomLayout[];
    floors: number[];
    seatsCount: number;
  }) => void | Promise<void>;
  onBackStep?: () => void;
  onSkipStep?: () => void;
  onSubFlowActiveChange?: (active: boolean) => void;
}

type GuidedStage = "floors" | "rooms" | "sizing" | "preview";

interface GuidedRoomDraft {
  draftKey: string;
  roomId?: string;
  name: string;
  zone: SeatZone;
  seatingType: SeatingType;
  sizingMode: "COUNT" | "DIMENSIONS";
  targetSeatCount: number;
  rows: number;
  cols: number;
  pairedColumns: boolean;
  occupiedCount: number;
}

interface GuidedFloorDraft {
  floorNumber: number;
  rooms: GuidedRoomDraft[];
}

function makeGuidedRoom(params: {
  floorNumber: number;
  index: number;
  totalOnFloor: number;
  template?: Partial<GuidedRoomDraft>;
}): GuidedRoomDraft {
  const { floorNumber, index, totalOnFloor, template } = params;
  const defaultName =
    totalOnFloor === 1
      ? floorNumber === 1
        ? "Main Study Hall"
        : `Floor ${floorNumber} Hall`
      : `Room ${index + 1}`;
  return {
    draftKey: `gs-f${floorNumber}-r${index}-${Math.random().toString(36).slice(2, 6)}`,
    roomId: template?.roomId,
    name: template?.name || defaultName,
    zone: template?.zone || "AC_SILENT",
    seatingType: template?.seatingType || "RESERVED",
    sizingMode: template?.sizingMode || "COUNT",
    targetSeatCount: template?.targetSeatCount ?? 24,
    rows: template?.rows ?? 4,
    cols: template?.cols ?? 6,
    pairedColumns: template?.pairedColumns ?? true,
    occupiedCount: template?.occupiedCount ?? 0,
  };
}

function buildInitialDrafts(
  existingLayouts: RoomLayout[],
  existingSeats: Seat[],
  occupiedSeatCountsByRoom: Record<string, number>
): GuidedFloorDraft[] {
  const activeSeats = existingSeats.filter((s) => s.isActive !== false);
  const meaningfulLayouts = existingLayouts.filter(
    (l) => l.cells.some((c) => c.cellType === "SEAT") || existingLayouts.length > 1
  );

  if (meaningfulLayouts.length > 0 && activeSeats.length > 0) {
    const byFloor = new Map<number, RoomLayout[]>();
    for (const l of meaningfulLayouts) {
      const list = byFloor.get(l.floor) ?? [];
      list.push(l);
      byFloor.set(l.floor, list);
    }
    return Array.from(byFloor.keys())
      .sort((a, b) => a - b)
      .map((floorNum) => {
        const rooms = (byFloor.get(floorNum) ?? []).sort(
          (a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)
        );
        return {
          floorNumber: floorNum,
          rooms: rooms.map((layout, idx) => {
            const roomSeatIds = new Set(
              layout.cells
                .filter((c) => c.cellType === "SEAT" && c.seatId)
                .map((c) => c.seatId!)
            );
            const roomSeats = activeSeats.filter(
              (s) => s.roomId === layout.id || roomSeatIds.has(s.id)
            );
            const cols = Math.max(
              1,
              layout.cols - (layout.aisleAfterCols?.length ?? 0)
            );
            return makeGuidedRoom({
              floorNumber: floorNum,
              index: idx,
              totalOnFloor: rooms.length,
              template: {
                roomId: layout.id,
                name: layout.name,
                zone: (layout.zone || roomSeats[0]?.zone || "AC_SILENT") as SeatZone,
                seatingType:
                  roomSeats[0]?.type === "ROTATIONAL" ? "ROTATIONAL" : "RESERVED",
                sizingMode: "COUNT",
                targetSeatCount: Math.max(1, roomSeats.length || 24),
                rows: Math.max(1, layout.rows),
                cols,
                pairedColumns:
                  !layout.aisleAfterCols ||
                  layout.aisleAfterCols.length > 0,
                occupiedCount: occupiedSeatCountsByRoom[layout.id] ?? 0,
              },
            });
          }),
        };
      });
  }

  return [
    {
      floorNumber: 1,
      rooms: [
        makeGuidedRoom({
          floorNumber: 1,
          index: 0,
          totalOnFloor: 1,
          template: { name: "Main Study Hall", targetSeatCount: 24, pairedColumns: true },
        }),
      ],
    },
  ];
}

function getRoomSizingSummary(room: GuidedRoomDraft) {
  if (room.sizingMode === "DIMENSIONS") {
    const rows = Math.min(26, Math.max(1, Math.floor(room.rows || 1)));
    const seatsPerRow = Math.min(24, Math.max(1, Math.floor(room.cols || 1)));
    const aisleAfterCols = room.pairedColumns
      ? buildPairedAisleAfterCols(seatsPerRow)
      : [];
    return {
      rows,
      seatsPerRow,
      aisleAfterCols,
      seatCount: rows * seatsPerRow,
    };
  }
  const basePlan = calculateGridFromSeatCount(room.targetSeatCount || 24, "CENTER");
  const aisleAfterCols = room.pairedColumns
    ? buildPairedAisleAfterCols(basePlan.seatsPerRow)
    : [];
  return {
    rows: basePlan.rows,
    seatsPerRow: basePlan.seatsPerRow,
    aisleAfterCols,
    seatCount: basePlan.seatCount,
  };
}

/**
 * Simple step-by-step seat setup tailored for /setup:
 * 1) Floor count -> 2) Rooms floor-by-floor -> 3) Basic room sizing (paired in 2s by default)
 * -> saves and previews via the exact SeatGrid component from /seats.
 */
export function GuidedSeatSetup({
  tenantId,
  branchId,
  branchName,
  existingLayouts,
  existingSeats,
  occupiedSeatCountsByRoom,
  isLoadingMap = false,
  maxSeats,
  planName,
  otherBranchesSeatCount = 0,
  embedded = false,
  hideInternalNavigator = false,
  navActionsRef,
  onSubFlowNavStateChange,
  onPreviewSeatClick,
  initialPreviewFloor,
  onOpenCustomizeMap,
  onBuilt,
  onBackStep,
  onSkipStep,
  onSubFlowActiveChange,
}: GuidedSeatSetupProps) {
  const activeExistingSeats = useMemo(
    () => existingSeats.filter((s) => s.isActive !== false),
    [existingSeats]
  );

  const hasEditedRef = useRef(false);
  const [stage, setStage] = useState<GuidedStage>(() =>
    activeExistingSeats.length > 0 ? "preview" : "floors"
  );
  const [floorsDraft, setFloorsDraft] = useState<GuidedFloorDraft[]>(() =>
    buildInitialDrafts(existingLayouts, existingSeats, occupiedSeatCountsByRoom)
  );
  const [roomFloorIdx, setRoomFloorIdx] = useState(0);
  const [sizingFloorIdx, setSizingFloorIdx] = useState(0);
  const [expandedRoomKey, setExpandedRoomKey] = useState<string | null>(
    () => floorsDraft[0]?.rooms[0]?.draftKey ?? null
  );
  const [previewFloor, setPreviewFloor] = useState<number>(
    () => initialPreviewFloor ?? floorsDraft[0]?.floorNumber ?? 1
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [builtLayouts, setBuiltLayouts] = useState<RoomLayout[] | null>(null);
  const [builtSeats, setBuiltSeats] = useState<Seat[] | null>(null);

  const subFlowActive = stage !== "preview";
  useEffect(() => {
    onSubFlowActiveChange?.(subFlowActive);
  }, [subFlowActive, onSubFlowActiveChange]);

  // Sync async hydrated layouts/seats until user explicitly edits or clicks Reconfigure
  useEffect(() => {
    if (isLoadingMap || hasEditedRef.current || builtSeats !== null) return;
    if (activeExistingSeats.length === 0) return;

    const synced = buildInitialDrafts(
      existingLayouts,
      existingSeats,
      occupiedSeatCountsByRoom
    );
    setFloorsDraft(synced);
    setPreviewFloor((prev) =>
      synced.some((f) => f.floorNumber === prev)
        ? prev
        : synced[0]?.floorNumber ?? 1
    );
    setStage((prev) => (prev === "floors" ? "preview" : prev));
  }, [
    isLoadingMap,
    existingLayouts,
    existingSeats,
    activeExistingSeats.length,
    occupiedSeatCountsByRoom,
    builtSeats,
  ]);

  const displayLayouts = builtLayouts ?? existingLayouts;
  const displaySeats = builtSeats ?? activeExistingSeats;

  const updateFloorCount = (target: number) => {
    hasEditedRef.current = true;
    const clamped = Math.min(10, Math.max(1, target));
    setErrorMsg(null);
    setFloorsDraft((prev) => {
      if (clamped === prev.length) return prev;
      if (clamped > prev.length) {
        const next = [...prev];
        for (let f = prev.length + 1; f <= clamped; f++) {
          next.push({
            floorNumber: f,
            rooms: [
              makeGuidedRoom({
                floorNumber: f,
                index: 0,
                totalOnFloor: 1,
              }),
            ],
          });
        }
        return next;
      }
      const removed = prev.slice(clamped);
      const blocked = removed.find((fl) =>
        fl.rooms.some((r) => r.occupiedCount > 0)
      );
      if (blocked) {
        setErrorMsg(
          `Floor ${blocked.floorNumber} has occupied seats and cannot be removed.`
        );
        return prev;
      }
      return prev.slice(0, clamped);
    });
  };

  const updateFloorRoomCount = (floorNumber: number, target: number) => {
    hasEditedRef.current = true;
    const clamped = Math.min(8, Math.max(1, target));
    setErrorMsg(null);
    setFloorsDraft((prev) =>
      prev.map((fl) => {
        if (fl.floorNumber !== floorNumber) return fl;
        if (clamped === fl.rooms.length) return fl;
        if (clamped > fl.rooms.length) {
          const nextRooms = [...fl.rooms];
          for (let i = fl.rooms.length; i < clamped; i++) {
            nextRooms.push(
              makeGuidedRoom({
                floorNumber,
                index: i,
                totalOnFloor: clamped,
              })
            );
          }
          if (fl.rooms.length === 1 && nextRooms[0].name === "Main Study Hall") {
            nextRooms[0] = { ...nextRooms[0], name: "Room 1" };
          }
          return { ...fl, rooms: nextRooms };
        }
        const removed = fl.rooms.slice(clamped);
        const blocked = removed.find((r) => r.occupiedCount > 0);
        if (blocked) {
          setErrorMsg(
            `"${blocked.name}" has ${blocked.occupiedCount} occupied seat(s) and cannot be removed.`
          );
          return fl;
        }
        return { ...fl, rooms: fl.rooms.slice(0, clamped) };
      })
    );
  };

  const copyFloor1Rooms = (targetFloorNum: number) => {
    hasEditedRef.current = true;
    const f1 = floorsDraft.find((f) => f.floorNumber === 1);
    if (!f1) return;
    setFloorsDraft((prev) =>
      prev.map((fl) => {
        if (fl.floorNumber !== targetFloorNum) return fl;
        if (fl.rooms.some((r) => r.occupiedCount > 0)) {
          setErrorMsg(
            `Floor ${targetFloorNum} has occupied rooms and cannot be overwritten.`
          );
          return fl;
        }
        return {
          ...fl,
          rooms: f1.rooms.map((rm, idx) =>
            makeGuidedRoom({
              floorNumber: targetFloorNum,
              index: idx,
              totalOnFloor: f1.rooms.length,
              template: {
                name:
                  f1.rooms.length === 1
                    ? `Floor ${targetFloorNum} Hall`
                    : rm.name,
                zone: rm.zone,
                seatingType: rm.seatingType,
                sizingMode: rm.sizingMode,
                targetSeatCount: rm.targetSeatCount,
                rows: rm.rows,
                cols: rm.cols,
                pairedColumns: rm.pairedColumns,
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
    updater: (room: GuidedRoomDraft) => GuidedRoomDraft
  ) => {
    hasEditedRef.current = true;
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

  const flattenedRooms = useMemo(
    () =>
      floorsDraft.flatMap((fl) =>
        fl.rooms.map((room) => ({ floorNumber: fl.floorNumber, room }))
      ),
    [floorsDraft]
  );

  const safeFloorIdx = Math.min(roomFloorIdx, Math.max(0, floorsDraft.length - 1));
  const currentFloor = floorsDraft[safeFloorIdx] || floorsDraft[0];

  const safeSizingFloorIdx = Math.min(
    sizingFloorIdx,
    Math.max(0, floorsDraft.length - 1)
  );
  const currentSizingFloor = floorsDraft[safeSizingFloorIdx] || floorsDraft[0];

  const totalPlannedSeats = useMemo(
    () =>
      flattenedRooms.reduce(
        (sum, entry) => sum + getRoomSizingSummary(entry.room).seatCount,
        0
      ),
    [flattenedRooms]
  );
  const projectedWorkspaceSeats = otherBranchesSeatCount + totalPlannedSeats;
  const seatQuotaExceeded =
    typeof maxSeats === "number" &&
    maxSeats > 0 &&
    projectedWorkspaceSeats > maxSeats;

  const submitFloors = async (targetFloors: GuidedFloorDraft[]) => {
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const blueprintFloors: FloorBlueprintInput[] = targetFloors.map((fl) => ({
        floorNumber: fl.floorNumber,
        rooms: fl.rooms.map((rm) => {
          const plan = getRoomSizingSummary(rm);
          return {
            ...(rm.roomId ? { roomId: rm.roomId } : {}),
            name: rm.name.trim() || "Study Hall",
            zone: rm.zone,
            seatingType: rm.seatingType,
            sizingMode: rm.sizingMode,
            ...(rm.sizingMode === "COUNT"
              ? { targetSeatCount: plan.seatCount }
              : { rows: plan.rows, cols: plan.seatsPerRow }),
            aislePreset: rm.pairedColumns ? "CENTER" : "NONE",
            aisleAfterCols: plan.aisleAfterCols,
            preserveExisting: false,
          };
        }),
      }));

      const res = await fetch("/api/seats/layout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "APPLY_BLUEPRINT",
          branchId,
          numberingMode: "ROW_COL",
          sequentialPrefix: "S-",
          floors: blueprintFloors,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        branchId?: string | null;
        layouts?: RoomLayout[];
        seats?: Seat[];
        floors?: number[];
        seatsCount?: number;
      };
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || "Could not create seat map.");
        return;
      }

      const localCompiled = buildBranchBlueprint({
        tenantId,
        branchId,
        floors: blueprintFloors,
        numberingMode: "ROW_COL",
        sequentialPrefix: "S-",
        existingLayouts,
        existingSeats,
      });
      // Pair server layouts strictly with server seats (or use localCompiled together) so cell seatIds match
      const hasServerPair =
        Array.isArray(data.layouts) &&
        data.layouts.length > 0 &&
        Array.isArray(data.seats) &&
        data.seats.length > 0;
      const nextLayouts = hasServerPair
        ? data.layouts!
        : localCompiled.layouts;
      const nextSeats = hasServerPair
        ? data.seats!
        : localCompiled.seats;
      setBuiltLayouts(nextLayouts);
      setBuiltSeats(nextSeats);
      setPreviewFloor(targetFloors[0]?.floorNumber ?? 1);
      setStage("preview");

      await onBuilt?.({
        branchId: data.branchId ?? branchId,
        layouts: nextLayouts,
        floors: data.floors ?? targetFloors.map((f) => f.floorNumber),
        seatsCount: data.seatsCount ?? nextSeats.length,
      });
    } catch {
      setErrorMsg("Network error while creating seat map.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoadSampleMap = async () => {
    const sample: GuidedFloorDraft[] = [
      {
        floorNumber: 1,
        rooms: [
          makeGuidedRoom({
            floorNumber: 1,
            index: 0,
            totalOnFloor: 1,
            template: {
              name: "Main Study Hall",
              zone: "AC_SILENT",
              seatingType: "RESERVED",
              sizingMode: "COUNT",
              targetSeatCount: 20,
              pairedColumns: true,
            },
          }),
        ],
      },
    ];
    setFloorsDraft(sample);
    await submitFloors(sample);
  };

  // Preview floor tabs & seats for SeatGrid
  const availableFloors = useMemo(() => {
    const set = new Set<number>();
    displayLayouts.forEach((l) => set.add(l.floor || 1));
    displaySeats.forEach((s) => set.add(s.floor || 1));
    if (set.size === 0) set.add(1);
    return Array.from(set).sort((a, b) => a - b);
  }, [displayLayouts, displaySeats]);

  const activePreviewFloor = availableFloors.includes(previewFloor)
    ? previewFloor
    : availableFloors[0] ?? 1;
  const previewFloorLayouts = useMemo(
    () => displayLayouts.filter((l) => (l.floor || 1) === activePreviewFloor),
    [displayLayouts, activePreviewFloor]
  );
  const previewFloorSeats = useMemo(
    () => displaySeats.filter((s) => (s.floor || 1) === activePreviewFloor),
    [displaySeats, activePreviewFloor]
  );

  const isLastSizingFloor = safeSizingFloorIdx >= floorsDraft.length - 1;
  const canGoPrev =
    stage !== "floors" || activeExistingSeats.length > 0 || Boolean(onBackStep);
  const isBuildAction = stage === "sizing" && isLastSizingFloor;
  const buildDisabled = isSubmitting || seatQuotaExceeded || totalPlannedSeats === 0;

  const handlePrevSubStep = () => {
    setErrorMsg(null);
    if (stage === "floors") {
      if (activeExistingSeats.length > 0) {
        setStage("preview");
      } else {
        onBackStep?.();
      }
      return;
    }
    if (stage === "rooms") {
      if (safeFloorIdx > 0) {
        setRoomFloorIdx(safeFloorIdx - 1);
      } else {
        setStage("floors");
      }
      return;
    }
    if (stage === "sizing") {
      if (safeSizingFloorIdx > 0) {
        const prevIdx = safeSizingFloorIdx - 1;
        setSizingFloorIdx(prevIdx);
        setExpandedRoomKey(floorsDraft[prevIdx]?.rooms[0]?.draftKey ?? null);
      } else {
        setRoomFloorIdx(Math.max(0, floorsDraft.length - 1));
        setStage("rooms");
      }
    }
  };

  const handleNextSubStep = () => {
    setErrorMsg(null);
    if (stage === "floors") {
      setRoomFloorIdx(0);
      setStage("rooms");
      return;
    }
    if (stage === "rooms") {
      if (safeFloorIdx < floorsDraft.length - 1) {
        setRoomFloorIdx(safeFloorIdx + 1);
      } else {
        setSizingFloorIdx(0);
        setExpandedRoomKey(floorsDraft[0]?.rooms[0]?.draftKey ?? null);
        setStage("sizing");
      }
      return;
    }
    if (stage === "sizing") {
      if (!isLastSizingFloor) {
        const nextIdx = safeSizingFloorIdx + 1;
        setSizingFloorIdx(nextIdx);
        setExpandedRoomKey(floorsDraft[nextIdx]?.rooms[0]?.draftKey ?? null);
      } else {
        void submitFloors(floorsDraft);
      }
    }
  };

  if (navActionsRef) {
    navActionsRef.current = {
      back: handlePrevSubStep,
      next: handleNextSubStep,
    };
  }

  useEffect(() => {
    onSubFlowNavStateChange?.({
      subFlowActive,
      canGoPrev,
      isBuildAction,
      isSubmitting,
      buildDisabled,
    });
  }, [
    onSubFlowNavStateChange,
    subFlowActive,
    canGoPrev,
    isBuildAction,
    isSubmitting,
    buildDisabled,
  ]);

  if (stage === "preview" && (displaySeats.length > 0 || isLoadingMap || isSubmitting)) {
    const previewCanvasSizeClass =
      "h-[clamp(240px,calc(100dvh-410px),410px)] sm:h-[clamp(260px,calc(100dvh-410px),400px)] lg:h-[clamp(280px,calc(100dvh-410px),390px)]";

    return (
      <div className="space-y-3" data-testid="guided-seat-preview">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2 min-w-0">
            {availableFloors.length > 1 ? (
              <FilterChips
                ariaLabel="Preview floor"
                fadeEdge={false}
                value={activePreviewFloor}
                onChange={setPreviewFloor}
                options={availableFloors.map((f) => ({
                  value: f,
                  label: `Floor ${f}`,
                }))}
              />
            ) : (
              <span className="text-caption font-semibold text-fg">
                Floor {activePreviewFloor}
              </span>
            )}
            <span className="text-caption text-fg-3 tabular-nums whitespace-nowrap">
              {displaySeats.length} seats ready
            </span>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isLoadingMap || isSubmitting}
              onClick={() => {
                hasEditedRef.current = true;
                setFloorsDraft(
                  buildInitialDrafts(
                    displayLayouts,
                    displaySeats,
                    occupiedSeatCountsByRoom
                  )
                );
                setRoomFloorIdx(0);
                setSizingFloorIdx(0);
                setExpandedRoomKey(null);
                setErrorMsg(null);
                setStage("floors");
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reconfigure</span>
            </Button>
            {onOpenCustomizeMap ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isLoadingMap || isSubmitting}
                onClick={() => onOpenCustomizeMap(activePreviewFloor)}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Edit Map</span>
              </Button>
            ) : (
              <Link
                href="/seats"
                className={buttonClasses({ variant: "secondary", size: "sm" })}
              >
                <span>Open Seat Map</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>

        {(isLoadingMap && builtSeats === null) || isSubmitting ? (
          <div
            data-testid="seat-map-skeleton"
            role="status"
            aria-label="Loading seat map"
            className={`${
              embedded
                ? "rounded-card border border-line bg-page px-4 sm:px-6"
                : "-mx-4 sm:-mx-6 lg:-mx-8 bg-page border-t border-line px-4 sm:px-8"
            } py-5 space-y-4 animate-pulse overflow-hidden ${previewCanvasSizeClass}`}
          >
            <div className="flex items-center justify-center gap-2 pb-2 border-b border-line">
              <div className="h-3.5 w-28 bg-sunken rounded-control" />
              <div className="h-5 w-20 bg-sunken rounded-full" />
            </div>
            <div className="grid grid-cols-6 sm:grid-cols-8 gap-2 max-w-md mx-auto">
              {Array.from({ length: 24 }, (_, idx) => (
                <div
                  key={idx}
                  className="h-8 bg-sunken rounded-seat border border-line/60"
                />
              ))}
            </div>
          </div>
        ) : (
          <SeatGrid
            floor={activePreviewFloor}
            seats={previewFloorSeats}
            layouts={previewFloorLayouts}
            statusFilter="ALL"
            containedCanvas={embedded}
            canvasClassName={previewCanvasSizeClass}
            onSelectSeat={(seat) => onPreviewSeatClick?.(seat)}
          />
        )}
      </div>
    );
  }

  const renderFloorIndicator = (
    activeIdx: number,
    onSelectFloor: (idx: number) => void
  ) => (
    <div
      role="group"
      aria-label="Floor progress"
      className="flex flex-wrap items-center gap-1.5"
    >
      {floorsDraft.map((fl, idx) => {
        const isActive = idx === activeIdx;
        const isDone = idx < activeIdx;
        return (
          <Button
            key={fl.floorNumber}
            type="button"
            variant="ghost"
            size="sm"
            aria-current={isActive ? "step" : undefined}
            aria-label={`Floor ${fl.floorNumber}`}
            onClick={() => onSelectFloor(idx)}
            className={`!min-h-7 !px-2.5 !py-0 !rounded-full !text-overline !font-semibold tabular-nums border ${
              isActive
                ? "!bg-accent !text-on-accent !border-accent"
                : isDone
                ? "!bg-accent-soft !text-accent !border-accent/25"
                : "!bg-sunken !text-fg-3 !border-line hover:!text-fg"
            }`}
          >
            F{fl.floorNumber}
          </Button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-4" data-testid="guided-seat-setup">
      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-control bg-bad-bg border border-bad/25 text-bad text-caption font-medium"
        >
          {errorMsg}
        </div>
      )}

      {/* STAGE 1: Ask how many floors */}
      {stage === "floors" && (
        <div className="p-4 rounded-card border border-line bg-surface space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-fg">
                How many floors does your library have?
              </h2>
              <p className="text-caption text-fg-3 mt-0.5">
                Start simple — we will set up each floor and its rooms next.
              </p>
            </div>
            {activeExistingSeats.length === 0 && (
              <Button
                type="button"
                variant="link"
                size="sm"
                disabled={isSubmitting}
                onClick={() => void handleLoadSampleMap()}
                className="!px-0 !min-h-8 text-accent"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Use 20-seat sample</span>
              </Button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((num) => {
              const active = floorsDraft.length === num;
              return (
                <Button
                  key={num}
                  type="button"
                  variant={active ? "primary" : "secondary"}
                  size="md"
                  onClick={() => updateFloorCount(num)}
                >
                  {num} {num === 1 ? "Floor" : "Floors"}
                </Button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-caption text-fg-2">More than 4 floors?</span>
            <NumberStepper
              min={1}
              max={10}
              value={floorsDraft.length}
              onChange={updateFloorCount}
              decreaseAriaLabel="Decrease floor count"
              increaseAriaLabel="Increase floor count"
              inputAriaLabel="Number of floors"
            />
          </div>

          {onOpenCustomizeMap && activeExistingSeats.length === 0 && (
            <div className="pt-2 border-t border-line flex flex-wrap items-center justify-between gap-2">
              <span className="text-caption text-fg-3">
                Prefer drawing rooms, aisles &amp; doors directly?
              </span>
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => onOpenCustomizeMap(1)}
                className="!px-0 text-accent whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Customize grid manually</span>
              </Button>
            </div>
          )}
        </div>
      )}

      {/* STAGE 2: Ask rooms floor by floor */}
      {stage === "rooms" && currentFloor && (
        <div className="p-4 rounded-card border border-line bg-surface space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-fg">
                How many rooms on Floor {currentFloor.floorNumber}?
              </h2>
              <p className="text-caption text-fg-3 mt-0.5">
                Pick the study halls or rooms on this floor and name them.
              </p>
            </div>
            {renderFloorIndicator(safeFloorIdx, (idx) => {
              setErrorMsg(null);
              setRoomFloorIdx(idx);
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((count) => {
              const active = currentFloor.rooms.length === count;
              return (
                <Button
                  key={count}
                  type="button"
                  variant={active ? "primary" : "secondary"}
                  size="md"
                  onClick={() => updateFloorRoomCount(currentFloor.floorNumber, count)}
                >
                  {count} {count === 1 ? "Room" : "Rooms"}
                </Button>
              );
            })}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-caption text-fg-2">More rooms?</span>
              <NumberStepper
                min={1}
                max={8}
                value={currentFloor.rooms.length}
                onChange={(n) => updateFloorRoomCount(currentFloor.floorNumber, n)}
                decreaseAriaLabel={`Decrease rooms on Floor ${currentFloor.floorNumber}`}
                increaseAriaLabel={`Increase rooms on Floor ${currentFloor.floorNumber}`}
                inputAriaLabel={`Rooms on Floor ${currentFloor.floorNumber}`}
              />
            </div>
            {currentFloor.floorNumber > 1 && (
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() => copyFloor1Rooms(currentFloor.floorNumber)}
                  className="!px-0 text-accent whitespace-nowrap"
                >
                  Copy Floor 1 rooms
                </Button>
              </div>
            )}
          </div>

          <div className="space-y-2.5 pt-1">
            {currentFloor.rooms.map((rm, idx) => (
              <div key={rm.draftKey} className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={`guided-room-${rm.draftKey}`}
                    className="text-caption font-medium text-fg-2"
                  >
                    Room {idx + 1} name
                  </label>
                  {rm.occupiedCount > 0 && (
                    <span className="inline-flex items-center gap-1 text-caption text-warn tabular-nums">
                      <Lock className="w-3 h-3" />
                      {rm.occupiedCount} seated
                    </span>
                  )}
                </div>
                <input
                  id={`guided-room-${rm.draftKey}`}
                  type="text"
                  value={rm.name}
                  onChange={(e) =>
                    updateRoom(currentFloor.floorNumber, rm.draftKey, (r) => ({
                      ...r,
                      name: e.target.value,
                    }))
                  }
                  placeholder={`Room ${idx + 1}`}
                  className={fieldControlClasses({ className: "min-h-11 lg:min-h-10" })}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STAGE 3: Size all rooms on the active floor (accordion, 1 room open at once) */}
      {stage === "sizing" && currentSizingFloor && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-fg">
                Size Floor {currentSizingFloor.floorNumber}
              </h2>
              <p className="text-caption text-fg-3 mt-0.5">
                Desks pair in columns of 2 by default.
              </p>
            </div>
            {renderFloorIndicator(safeSizingFloorIdx, (idx) => {
              setErrorMsg(null);
              setSizingFloorIdx(idx);
              setExpandedRoomKey(floorsDraft[idx]?.rooms[0]?.draftKey ?? null);
            })}
          </div>

          <div className="divide-y divide-line rounded-card border border-line bg-surface overflow-hidden">
            {currentSizingFloor.rooms.map((rm) => {
              const isExpanded = rm.draftKey === expandedRoomKey;
              const summary = getRoomSizingSummary(rm);
              return (
                <div key={rm.draftKey} className="bg-surface">
                  <Button
                    type="button"
                    variant="ghost"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedRoomKey((prev) =>
                        prev === rm.draftKey ? null : rm.draftKey
                      )
                    }
                    className="w-full !border-0 !rounded-none !shadow-none !justify-between !items-center !text-left !px-3.5 !py-3 !min-h-12 hover:!bg-sunken/50 focus-visible:!ring-inset"
                  >
                    <div className="min-w-0 flex-1 pr-2">
                      <span className="block text-sm font-semibold text-fg leading-snug">
                        {rm.name}
                      </span>
                      <span className="block text-caption font-normal text-fg-3 tabular-nums mt-0.5">
                        {summary.seatCount} seats —{" "}
                        {rm.seatingType === "ROTATIONAL" ? "Rotational" : "Reserved"}
                      </span>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-fg-2 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-fg-2 shrink-0" />
                    )}
                  </Button>

                  {isExpanded && (
                    <div className="px-3.5 pb-3.5 pt-2 border-t border-line space-y-3">
                      {rm.occupiedCount > 0 && (
                        <div className="px-3 py-2 rounded-control bg-warn-bg border border-line text-caption text-fg">
                          <span className="font-semibold tabular-nums">
                            {rm.occupiedCount} occupied desk
                            {rm.occupiedCount === 1 ? "" : "s"}
                          </span>{" "}
                          stay locked; you can expand capacity.
                        </div>
                      )}

                      <div className="space-y-2">
                        <span className="block text-caption font-semibold text-fg">
                          How would you like to size this room?
                        </span>
                        <SegmentedControl<"COUNT" | "DIMENSIONS">
                          ariaLabel={`Sizing method for ${rm.name}`}
                          fullWidthOnMobile
                          value={rm.sizingMode}
                          onChange={(mode) =>
                            updateRoom(currentSizingFloor.floorNumber, rm.draftKey, (r) => ({
                              ...r,
                              sizingMode: mode,
                            }))
                          }
                          options={[
                            { value: "COUNT", label: "By Seat Count" },
                            { value: "DIMENSIONS", label: "Rows & Columns" },
                          ]}
                        />
                      </div>

                      {rm.sizingMode === "COUNT" ? (
                        <div className="space-y-2">
                          <label
                            htmlFor={`guided-seat-count-${rm.draftKey}`}
                            className="block text-caption font-semibold text-fg"
                          >
                            Seats in {rm.name}
                          </label>
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                            <input
                              id={`guided-seat-count-${rm.draftKey}`}
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={500}
                              value={rm.targetSeatCount}
                              onChange={(e) => {
                                const val = Math.max(
                                  1,
                                  Math.min(500, Number(e.target.value) || 1)
                                );
                                updateRoom(
                                  currentSizingFloor.floorNumber,
                                  rm.draftKey,
                                  (r) => ({ ...r, targetSeatCount: val })
                                );
                              }}
                              className={fieldControlClasses({
                                className: "w-full sm:w-28 min-h-11 lg:min-h-10 tabular-nums",
                              })}
                            />
                            <div className="grid grid-cols-4 gap-2 sm:flex sm:flex-wrap">
                              {[16, 24, 36, 48].map((preset) => (
                                <Button
                                  key={preset}
                                  type="button"
                                  variant={
                                    rm.targetSeatCount === preset ? "primary" : "secondary"
                                  }
                                  size="sm"
                                  onClick={() =>
                                    updateRoom(
                                      currentSizingFloor.floorNumber,
                                      rm.draftKey,
                                      (r) => ({ ...r, targetSeatCount: preset })
                                    )
                                  }
                                >
                                  {preset}
                                </Button>
                              ))}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label
                              htmlFor={`guided-rows-${rm.draftKey}`}
                              className="block text-caption font-semibold text-fg mb-1"
                            >
                              Rows
                            </label>
                            <input
                              id={`guided-rows-${rm.draftKey}`}
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={26}
                              value={rm.rows}
                              onChange={(e) => {
                                const val = Math.max(
                                  1,
                                  Math.min(26, Number(e.target.value) || 1)
                                );
                                updateRoom(
                                  currentSizingFloor.floorNumber,
                                  rm.draftKey,
                                  (r) => ({ ...r, rows: val })
                                );
                              }}
                              className={fieldControlClasses({
                                className: "min-h-11 lg:min-h-10 tabular-nums",
                              })}
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`guided-cols-${rm.draftKey}`}
                              className="block text-caption font-semibold text-fg mb-1"
                            >
                              Seats per Row
                            </label>
                            <input
                              id={`guided-cols-${rm.draftKey}`}
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={24}
                              value={rm.cols}
                              onChange={(e) => {
                                const val = Math.max(
                                  1,
                                  Math.min(24, Number(e.target.value) || 1)
                                );
                                updateRoom(
                                  currentSizingFloor.floorNumber,
                                  rm.draftKey,
                                  (r) => ({ ...r, cols: val })
                                );
                              }}
                              className={fieldControlClasses({
                                className: "min-h-11 lg:min-h-10 tabular-nums",
                              })}
                            />
                          </div>
                        </div>
                      )}

                      <div className="pt-1">
                        <Switch
                          checked={rm.pairedColumns}
                          label="Pair seats in columns of 2"
                          description="Adds a walkway aisle after every 2 columns."
                          onChange={(next) =>
                            updateRoom(
                              currentSizingFloor.floorNumber,
                              rm.draftKey,
                              (r) => ({ ...r, pairedColumns: next })
                            )
                          }
                        />
                      </div>

                      <div>
                        <span className="block text-caption font-semibold text-fg mb-1">
                          Seat Type
                        </span>
                        <SegmentedControl<SeatingType>
                          ariaLabel={`Default seat type for ${rm.name}`}
                          fullWidthOnMobile
                          value={rm.seatingType}
                          onChange={(val) =>
                            updateRoom(
                              currentSizingFloor.floorNumber,
                              rm.draftKey,
                              (r) => ({ ...r, seatingType: val })
                            )
                          }
                          options={[
                            { value: "RESERVED", label: "Reserved" },
                            { value: "ROTATIONAL", label: "Rotational" },
                          ]}
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {seatQuotaExceeded && maxSeats && (
            <div
              role="alert"
              className="p-3 rounded-control bg-warn-bg border border-warn/30 text-caption flex flex-wrap items-center justify-between gap-2"
            >
              <span className="text-fg font-medium tabular-nums">
                {planName || "Your plan"} supports up to {maxSeats} active seats (planning{" "}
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
        </div>
      )}

      {/* In-flow Bottom Handlers (suppressed when SetupWizardPage renders unified sticky bar) */}
      {!hideInternalNavigator && (
        <div
          data-testid="guided-seat-navigator"
          className="pt-1 flex items-center justify-between gap-3"
        >
          <div>
            {canGoPrev && (
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={handlePrevSubStep}
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back</span>
              </Button>
            )}
          </div>

          <div className="flex items-center gap-3 ml-auto">
            {onSkipStep && (
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={onSkipStep}
                className="!px-1 text-fg-2 hover:text-fg"
              >
                Skip step
              </Button>
            )}

            {isBuildAction ? (
              <Button
                type="button"
                size="md"
                loading={isSubmitting}
                disabled={buildDisabled}
                onClick={() => void submitFloors(floorsDraft)}
              >
                <span>Build &amp; Preview Map</span>
                <ChevronRight className="w-4 h-4" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={handleNextSubStep}
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
