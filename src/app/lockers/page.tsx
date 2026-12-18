"use client";

import React from "react";
import Link from "next/link";
import { Clock, Grid3X3 } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { buttonClasses } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { PageHeader } from "@/components/ui/PageHeader";
import { LockersAndWaitlistPanel } from "@/components/seats/LockersAndWaitlistPanel";

export default function LockersPage() {
  const {
    seats,
    shifts,
    students,
    selectedShiftId,
    setSelectedShiftId,
    selectedFloor,
    setSelectedFloor,
    currentTenantId,
    currentRole,
    sessionUser,
    isAuthReady,
    showToast,
  } = useStudySpace();

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";

  if (isPlatformAdmin) {
    return (
      <AccessRestrictedCard
        title="Platform Admin Console Scope"
        description="Lockers and storage keys belong to individual library tenants."
        backHref="/admin"
        backLabel="Open Platform Console"
      />
    );
  }

  const availableFloors = Array.from(
    new Set([1, ...seats.map((s) => s.floor || 1)])
  ).sort((a, b) => a - b);
  const currentShift =
    shifts.find((sh) => sh.id === selectedShiftId) ||
    shifts[0] || {
      id: "default",
      name: "All Shifts",
      startTime: "06:00",
      endTime: "22:00",
      monthlyFee: 0,
    };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Lockers & Key Inventory"
        subtitle="Manage floor-wise personal lockers, monthly rents, and student key handovers."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/seats"
              className={buttonClasses({ variant: "secondary" })}
            >
              <Grid3X3 className="w-4 h-4" />
              <span>Seat Map</span>
            </Link>
            <Link
              href="/waitlist"
              className={buttonClasses({ variant: "secondary" })}
            >
              <Clock className="w-4 h-4" />
              <span>Waitlist</span>
            </Link>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <SelectDropdown
          variant="compact"
          value={String(selectedFloor)}
          onChange={(e) => setSelectedFloor(Number(e.target.value))}
          aria-label="Select floor"
        >
          {availableFloors.map((f) => (
            <option key={f} value={f}>
              Floor {f}
            </option>
          ))}
        </SelectDropdown>

        {shifts.length > 0 && (
          <SelectDropdown
            variant="compact"
            value={currentShift.id}
            onChange={(e) => setSelectedShiftId(e.target.value)}
            aria-label="Select shift"
          >
            {shifts.map((sh) => (
              <option key={sh.id} value={sh.id}>
                {sh.name} ({sh.startTime} – {sh.endTime})
              </option>
            ))}
          </SelectDropdown>
        )}
      </div>

      <LockersAndWaitlistPanel
        tenantId={currentTenantId}
        userRole={currentRole}
        floor={selectedFloor}
        shift={currentShift}
        seats={seats}
        students={students}
        onNotify={showToast}
        mode="lockers"
      />
    </div>
  );
}
