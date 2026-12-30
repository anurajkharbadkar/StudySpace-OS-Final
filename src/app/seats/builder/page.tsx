"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { SeatMapBuilder } from "@/components/seats/SeatMapBuilder";
import {
  getEffectiveMaxSeats,
  getSaasPlanByTier,
} from "@/lib/domain/subscription-plans";
import type { RoomLayout } from "@/types";

function SeatBuilderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const branchParam = searchParams.get("branchId");
  const fromLaunch = searchParams.get("from") === "launch";

  const {
    seats,
    branches,
    currentBranchId,
    setCurrentBranchId,
    setSelectedFloor,
    currentTenantId,
    tenantMeta,
    currentRole,
    sessionUser,
    isAuthReady,
    hasUserPermission,
    retryHydration,
    showToast,
  } = useStudySpace();

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const canEditMap =
    hasUserPermission("SEAT_LAYOUT_EDIT") ||
    hasUserPermission("SETTINGS_MODIFY");

  const [layouts, setLayouts] = useState<RoomLayout[]>([]);
  const [occupiedSeatCountsByRoom, setOccupiedSeatCountsByRoom] = useState<
    Record<string, number>
  >({});
  const [occupiedSeatCodes, setOccupiedSeatCodes] = useState<string[]>([]);
  const [loadingLayouts, setLoadingLayouts] = useState(true);

  useRegisterMobileActions({ chromeMode: "default" }, []);

  useEffect(() => {
    if (
      branchParam &&
      branches.some((b) => b.id === branchParam) &&
      currentBranchId !== branchParam
    ) {
      setCurrentBranchId(branchParam);
    }
  }, [branchParam, branches, currentBranchId, setCurrentBranchId]);

  const defaultBranchId =
    branches.find((b) => b.isDefault)?.id || branches[0]?.id || "";
  const effectiveBranchId =
    currentBranchId && currentBranchId !== "ALL"
      ? currentBranchId
      : defaultBranchId;
  const activeBranchObj =
    branches.find((b) => b.id === effectiveBranchId) || branches[0] || null;
  const layoutFetchBranchId =
    currentBranchId === "ALL" ? "ALL" : effectiveBranchId;

  const loadLayouts = useCallback(async () => {
    setLoadingLayouts(true);
    try {
      const headers = {
        "x-tenant-id": currentTenantId,
        "x-user-role": currentRole,
      };
      const qs = layoutFetchBranchId
        ? `?branchId=${encodeURIComponent(layoutFetchBranchId)}`
        : "";
      const res = await fetch(`/api/seats/layout${qs}`, { headers });
      if (res.ok) {
        const data = (await res.json()) as {
          layouts?: RoomLayout[];
          occupiedSeatCountsByRoom?: Record<string, number>;
          occupiedSeatCodes?: string[];
        };
        setLayouts(data.layouts ?? []);
        setOccupiedSeatCountsByRoom(data.occupiedSeatCountsByRoom ?? {});
        setOccupiedSeatCodes(data.occupiedSeatCodes ?? []);
      }
    } finally {
      setLoadingLayouts(false);
    }
  }, [currentRole, currentTenantId, layoutFetchBranchId]);

  useEffect(() => {
    void loadLayouts();
  }, [loadLayouts]);

  if (isPlatformAdmin) {
    return (
      <AccessRestrictedCard
        title="Platform Admin Console Scope"
        description="Seat map layouts belong to individual library tenants."
        backHref="/admin"
        backLabel="Open Platform Console"
      />
    );
  }

  if (authReady && !canEditMap) {
    return (
      <AccessRestrictedCard
        title="Seat Builder Access Restricted"
        description="You need Seat Layout or Settings permission to build or rebuild floor plans."
        backHref="/seats"
        backLabel="Back to Seat Map"
      />
    );
  }

  if (loadingLayouts) {
    return (
      <div className="p-6 space-y-4 animate-pulse" aria-busy="true">
        <div className="h-8 w-56 bg-sunken rounded-control" />
        <div className="h-64 bg-sunken rounded-card" />
      </div>
    );
  }

  const builderBranchLayouts = layouts.filter(
    (l) => !effectiveBranchId || !l.branchId || l.branchId === effectiveBranchId
  );
  const builderBranchSeats = seats.filter(
    (s) =>
      s.isActive !== false &&
      (!effectiveBranchId || !s.branchId || s.branchId === effectiveBranchId)
  );
  const otherBranchesSeatCount = seats.filter(
    (s) =>
      s.isActive !== false &&
      effectiveBranchId &&
      s.branchId &&
      s.branchId !== effectiveBranchId
  ).length;
  const optedPlan = tenantMeta?.subscriptionPlan
    ? getSaasPlanByTier(tenantMeta.subscriptionPlan)
    : null;

  return (
    <SeatMapBuilder
      tenantId={currentTenantId}
      branchId={effectiveBranchId}
      branchName={activeBranchObj?.name || "Main Branch"}
      branches={branches.filter((b) => b.isActive !== false)}
      canSwitchBranch={currentRole === "OWNER" || currentRole === "LIBRARY_OWNER"}
      onSelectBranch={(nextId) => setCurrentBranchId(nextId)}
      existingLayouts={builderBranchLayouts}
      existingSeats={builderBranchSeats}
      occupiedSeatCountsByRoom={occupiedSeatCountsByRoom}
      occupiedSeatCodes={occupiedSeatCodes}
      maxSeats={
        tenantMeta?.subscriptionMaxSeats ??
        (tenantMeta?.subscriptionPlan
          ? getEffectiveMaxSeats(
              tenantMeta.subscriptionPlan,
              tenantMeta.subscriptionExtraSeats
            )
          : undefined)
      }
      planName={optedPlan?.name}
      otherBranchesSeatCount={otherBranchesSeatCount}
      onCancel={() => router.push(fromLaunch ? "/dashboard" : "/seats")}
      onSuccess={async (res) => {
        if (res.floors.length > 0) {
          setSelectedFloor(res.floors[0]);
        }
        await retryHydration();
        showToast(
          `Seat map ready (${res.seatsCount} seats across ${res.floors.length} floor${
            res.floors.length === 1 ? "" : "s"
          }).`,
          "success"
        );
        router.push(fromLaunch ? "/dashboard" : "/seats");
      }}
    />
  );
}

export default function SeatBuilderPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-page" />}>
      <SeatBuilderContent />
    </Suspense>
  );
}
