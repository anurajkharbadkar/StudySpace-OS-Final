"use client";

import React, { useMemo, useState } from "react";
import {
  Archive,
  Clock,
  Edit3,
  Plus,
  Receipt,
  RotateCcw,
  Star,
} from "lucide-react";
import { Section } from "@/components/ui/Section";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Drawer } from "@/components/ui/Drawer";
import { Dropdown, SelectDropdown } from "@/components/ui/Dropdown";
import { fieldControlClasses } from "@/components/ui/Field";
import { FilterChips } from "@/components/ui/FilterChips";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Switch } from "@/components/ui/Switch";
import { computePlanAdmissionCharge, type RoundingRule } from "@/lib/domain/billing-rules";
import {
  parseWallClockToMinutes,
  sortShiftsChronologically,
} from "@/lib/domain/shift-collision";
import { formatPaise, paiseToRupees, rupeesToPaise } from "@/lib/money";
import type { Branch, MembershipPlan, SeatingType, Shift, Student } from "@/types";

interface ShiftsAndPlansCardProps {
  shifts: Shift[];
  shiftsEnabled?: boolean;
  plans: MembershipPlan[];
  branches: Branch[];
  students?: Student[];
  canModifySettings: boolean;
  canManagePlans: boolean;
  currentTenantId: string;
  currentRole: string;
  embedded?: boolean;
  onRefresh: () => Promise<void>;
  showToast: (m: string, type?: "success" | "error" | "warning" | "info") => void;
}

const DURATION_PRESETS = [
  { value: 15, label: "15 Days" },
  { value: 30, label: "30 Days" },
  { value: 90, label: "90 Days" },
  { value: 180, label: "180 Days" },
  { value: 365, label: "365 Days" },
];

function to24HourValue(timeStr: string, fallback = "06:00"): string {
  try {
    const mins = parseWallClockToMinutes(timeStr);
    const hh = Math.floor(mins / 60);
    const mm = mins % 60;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  } catch {
    return fallback;
  }
}

function to12HourDisplay(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h24 = Number(hStr);
  const mm = Number(mStr);
  if (!Number.isInteger(h24) || !Number.isInteger(mm)) return "06:00 AM";
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(mm).padStart(2, "0")} ${suffix}`;
}

export function ShiftsAndPlansCard({
  shifts,
  shiftsEnabled = true,
  plans,
  branches,
  students = [],
  canModifySettings,
  canManagePlans,
  currentTenantId,
  currentRole,
  embedded = false,
  onRefresh,
  showToast,
}: ShiftsAndPlansCardProps) {
  // Visibility filters for archived entries
  const [showArchivedShifts, setShowArchivedShifts] = useState(false);
  const [showArchivedPlans, setShowArchivedPlans] = useState(false);
  const [planShiftFilter, setPlanShiftFilter] = useState<string>("ALL");

  // Shift Drawer state
  const [shiftDrawerOpen, setShiftDrawerOpen] = useState(false);
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);
  const [shiftName, setShiftName] = useState("");
  const [shiftCode, setShiftCode] = useState("");
  const [shiftStart24, setShiftStart24] = useState("06:00");
  const [shiftEnd24, setShiftEnd24] = useState("14:00");
  const [shiftOvernight, setShiftOvernight] = useState(false);
  const [shiftBranchId, setShiftBranchId] = useState("");
  const [shiftIsActive, setShiftIsActive] = useState(true);
  const [isSavingShift, setIsSavingShift] = useState(false);
  const [togglingShiftsEnabled, setTogglingShiftsEnabled] = useState(false);
  const [shiftError, setShiftError] = useState<string | null>(null);

  // Plan Drawer state
  const [planDrawerOpen, setPlanDrawerOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planName, setPlanName] = useState("");
  const [planDays, setPlanDays] = useState("30");
  const [planPrice, setPlanPrice] = useState("1200");
  const [planDeposit, setPlanDeposit] = useState("200");
  const [planRegFee, setPlanRegFee] = useState("0");
  const [planMaxPause, setPlanMaxPause] = useState("30");
  const [planShiftIds, setPlanShiftIds] = useState<string[]>([]);
  const [planSeatType, setPlanSeatType] = useState<SeatingType>("RESERVED");
  const [planBranchId, setPlanBranchId] = useState("");
  const [planBillingMode, setPlanBillingMode] = useState<"FIXED_DAYS" | "CALENDAR_MONTH">("FIXED_DAYS");
  const [planProRata, setPlanProRata] = useState(false);
  const [planRoundingRule, setPlanRoundingRule] = useState<RoundingRule>("NEAREST_RUPEE");
  const [planSavePercent, setPlanSavePercent] = useState("");
  const [planPopular, setPlanPopular] = useState(false);
  const [planIsActive, setPlanIsActive] = useState(true);
  const [isSavingPlan, setIsSavingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  // Usage counts so owners see impact before editing/archiving
  const activePassesByShift = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of students) {
      const m = s.activeMembership;
      if (!m) continue;
      if (m.status === "ACTIVE" || m.status === "EXPIRING" || m.status === "GRACE" || m.status === "PAUSED") {
        map.set(m.shiftId, (map.get(m.shiftId) || 0) + 1);
      }
    }
    return map;
  }, [students]);

  const activePassesByPlan = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of students) {
      const m = s.activeMembership;
      if (!m) continue;
      if (m.status === "ACTIVE" || m.status === "EXPIRING" || m.status === "GRACE" || m.status === "PAUSED") {
        map.set(m.planId, (map.get(m.planId) || 0) + 1);
      }
    }
    return map;
  }, [students]);

  const orderedShifts = useMemo(() => sortShiftsChronologically(shifts), [shifts]);
  const hasArchivedShifts = orderedShifts.some((s) => s.isActive === false);
  const visibleShifts = showArchivedShifts
    ? orderedShifts
    : orderedShifts.filter((s) => s.isActive !== false);

  const hasArchivedPlans = plans.some((p) => p.isActive === false);
  const visiblePlans = useMemo(() => {
    const base = showArchivedPlans
      ? plans
      : plans.filter((p) => p.isActive !== false);
    if (planShiftFilter === "ALL") return base;
    return base.filter((p) => {
      const linkedIds =
        p.shiftIds && p.shiftIds.length > 0
          ? p.shiftIds
          : p.shiftId
          ? [p.shiftId]
          : [];
      return linkedIds.includes(planShiftFilter);
    });
  }, [plans, showArchivedPlans, planShiftFilter]);

  const branchNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of branches) map.set(b.id, b.name);
    return map;
  }, [branches]);

  const sampleMidMonthPreview = useMemo(() => {
    const baseNum = Math.max(0, Number(planPrice) || 0);
    const dur = Math.max(1, Math.round(Number(planDays) || 30));
    const now = new Date();
    const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    return computePlanAdmissionCharge({
      plan: {
        durationDays: dur,
        basePrice: baseNum,
        basePricePaise: rupeesToPaise(baseNum),
        billingMode: planBillingMode,
        proRataFirstMonth: planBillingMode === "CALENDAR_MONTH" ? planProRata : false,
        roundingRule: planRoundingRule,
        depositPaise: rupeesToPaise(Math.max(0, Number(planDeposit) || 0)),
        registrationFeePaise: rupeesToPaise(Math.max(0, Number(planRegFee) || 0)),
      },
      startDate: `${ym}-15`,
    });
  }, [planPrice, planDays, planBillingMode, planProRata, planRoundingRule, planDeposit, planRegFee]);

  const openAddShift = () => {
    setEditingShiftId(null);
    setShiftName("");
    setShiftCode("");
    setShiftStart24("06:00");
    setShiftEnd24("14:00");
    setShiftOvernight(false);
    setShiftBranchId("");
    setShiftIsActive(true);
    setShiftError(null);
    setShiftDrawerOpen(true);
  };

  const openEditShift = (sh: Shift) => {
    setEditingShiftId(sh.id);
    setShiftName(sh.name);
    setShiftCode(sh.code);
    const s24 = to24HourValue(sh.startTime, "06:00");
    const e24 = to24HourValue(sh.endTime, "14:00");
    setShiftStart24(s24);
    setShiftEnd24(e24);
    setShiftOvernight(Boolean(sh.crossesMidnight) || e24 <= s24);
    setShiftBranchId(sh.branchId || "");
    setShiftIsActive(sh.isActive !== false);
    setShiftError(null);
    setShiftDrawerOpen(true);
  };

  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setShiftError(null);
    if (!shiftName.trim() || !shiftCode.trim()) {
      setShiftError("Shift name and code are required.");
      return;
    }
    setIsSavingShift(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          customShift: {
            ...(editingShiftId ? { id: editingShiftId } : {}),
            name: shiftName.trim(),
            code: shiftCode.trim().toUpperCase(),
            startTime: to12HourDisplay(shiftStart24),
            endTime: to12HourDisplay(shiftEnd24),
            crossesMidnight: shiftOvernight,
            branchId: shiftBranchId || null,
            isActive: shiftIsActive,
          },
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; success?: boolean };
      if (!res.ok) {
        setShiftError(data.error || "Failed to save shift.");
        return;
      }
      setShiftDrawerOpen(false);
      await onRefresh();
      showToast(editingShiftId ? "Shift updated." : "Shift added.", "success");
    } catch {
      setShiftError("Network error while saving shift.");
    } finally {
      setIsSavingShift(false);
    }
  };

  const handleToggleShiftActive = async (sh: Shift) => {
    const nextActive = sh.isActive === false;
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          customShift: {
            id: sh.id,
            name: sh.name,
            code: sh.code,
            startTime: sh.startTime,
            endTime: sh.endTime,
            crossesMidnight: Boolean(sh.crossesMidnight),
            branchId: sh.branchId || null,
            isActive: nextActive,
          },
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        showToast(data.error || "Could not update shift status.", "error");
        return;
      }
      await onRefresh();
      showToast(nextActive ? `"${sh.name}" restored.` : `"${sh.name}" archived.`, "success");
    } catch {
      showToast("Network error while updating shift.", "error");
    }
  };

  const openAddPlan = () => {
    const defaultShiftId =
      planShiftFilter !== "ALL"
        ? planShiftFilter
        : orderedShifts.find((sh) => sh.isActive !== false)?.id ||
          orderedShifts[0]?.id ||
          "";
    setEditingPlanId(null);
    setPlanName("");
    setPlanDays("30");
    setPlanPrice("1200");
    setPlanDeposit("200");
    setPlanRegFee("0");
    setPlanMaxPause("30");
    setPlanShiftIds(defaultShiftId ? [defaultShiftId] : []);
    setPlanSeatType("RESERVED");
    setPlanBranchId("");
    setPlanBillingMode("FIXED_DAYS");
    setPlanProRata(false);
    setPlanRoundingRule("NEAREST_RUPEE");
    setPlanSavePercent("");
    setPlanPopular(false);
    setPlanIsActive(true);
    setPlanError(null);
    setPlanDrawerOpen(true);
  };

  const openEditPlan = (pl: MembershipPlan) => {
    setEditingPlanId(pl.id);
    setPlanName(pl.name);
    setPlanDays(String(pl.durationDays));
    setPlanPrice(String(paiseToRupees(pl.basePricePaise ?? rupeesToPaise(pl.basePrice))));
    setPlanDeposit(pl.depositPaise !== undefined ? String(paiseToRupees(pl.depositPaise)) : "0");
    setPlanRegFee(
      pl.registrationFeePaise !== undefined ? String(paiseToRupees(pl.registrationFeePaise)) : "0"
    );
    setPlanMaxPause(String(pl.maxPauseDays ?? 30));
    setPlanShiftIds(
      pl.shiftIds && pl.shiftIds.length > 0
        ? pl.shiftIds
        : pl.shiftId
        ? [pl.shiftId]
        : []
    );
    setPlanSeatType(pl.seatType || "RESERVED");
    setPlanBranchId(pl.branchId || "");
    setPlanBillingMode(pl.billingMode || "FIXED_DAYS");
    setPlanProRata(Boolean(pl.proRataFirstMonth));
    setPlanRoundingRule(pl.roundingRule || "NEAREST_RUPEE");
    setPlanSavePercent(pl.savePercent ? String(pl.savePercent) : "");
    setPlanPopular(Boolean(pl.popular));
    setPlanIsActive(pl.isActive !== false);
    setPlanError(null);
    setPlanDrawerOpen(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlanError(null);
    if (shiftsEnabled && planShiftIds.length === 0) {
      setPlanError("Please select at least one shift for this plan.");
      return;
    }
    if (!planName.trim()) {
      setPlanError("Plan name is required.");
      return;
    }
    const dur = Number(planDays);
    if (!Number.isFinite(dur) || dur <= 0) {
      setPlanError("Duration must be at least 1 day.");
      return;
    }
    setIsSavingPlan(true);
    try {
      const matchedShifts = shifts.filter((s) => planShiftIds.includes(s.id));
      const depVal = Math.max(0, Number(planDeposit) || 0);
      const regVal = Math.max(0, Number(planRegFee) || 0);
      const savePctVal = Number(planSavePercent) || 0;
      const payload = {
        ...(editingPlanId ? { id: editingPlanId } : {}),
        name: planName.trim(),
        durationDays: Math.round(dur),
        basePrice: Math.max(0, Number(planPrice) || 0),
        maxPauseDays: Math.max(0, Number(planMaxPause) || 0),
        seatType: planSeatType,
        shiftId: planShiftIds[0] || null,
        shiftIds: planShiftIds,
        shiftName: matchedShifts.map((s) => s.name).join(", ") || null,
        branchId: planBranchId || null,
        billingMode: planBillingMode,
        proRataFirstMonth: planBillingMode === "CALENDAR_MONTH" ? planProRata : false,
        roundingRule: planRoundingRule,
        depositPaise: depVal > 0 ? rupeesToPaise(depVal) : null,
        registrationFeePaise: regVal > 0 ? rupeesToPaise(regVal) : null,
        savePercent: savePctVal > 0 ? Math.min(90, Math.round(savePctVal)) : null,
        popular: planPopular,
        isActive: planIsActive,
      };

      const res = await fetch("/api/plans", {
        method: editingPlanId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        setPlanError(data.error || "Could not save plan.");
        return;
      }
      setPlanDrawerOpen(false);
      await onRefresh();
      showToast(
        editingPlanId ? "Plan updated for new enrollments & renewals." : "Plan added to catalog.",
        "success"
      );
    } catch {
      setPlanError("Network error while saving plan.");
    } finally {
      setIsSavingPlan(false);
    }
  };

  const handleTogglePlanFlag = async (
    pl: MembershipPlan,
    updates: { isActive?: boolean; popular?: boolean }
  ) => {
    try {
      const res = await fetch("/api/plans", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pl.id, ...updates }),
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        showToast(data.error || "Could not update plan.", "error");
        return;
      }
      await onRefresh();
      if (updates.isActive !== undefined) {
        showToast(updates.isActive ? `"${pl.name}" restored.` : `"${pl.name}" archived.`, "success");
      } else if (updates.popular !== undefined) {
        showToast(
          updates.popular ? `"${pl.name}" marked Popular.` : `Removed Popular highlight from "${pl.name}".`,
          "success"
        );
      }
    } catch {
      showToast("Network error while updating plan.", "error");
    }
  };

  const handleToggleShiftsEnabled = async (nextEnabled: boolean) => {
    if (!canModifySettings) return;
    setTogglingShiftsEnabled(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shiftsEnabled: nextEnabled }),
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        showToast(data.error || "Could not update shift setting.", "error");
        return;
      }
      await onRefresh();
      showToast(
        nextEnabled
          ? "Shift-based seating enabled."
          : "Shift-based seating turned off across your library.",
        "success"
      );
    } catch {
      showToast("Network error while updating shift setting.", "error");
    } finally {
      setTogglingShiftsEnabled(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Shift Feature Toggle */}
      {embedded ? (
        <div
          data-testid="setup-shifts-toggle-card"
          className="rounded-control border border-line bg-surface px-3.5 sm:px-4 py-2.5"
        >
          <Switch
            checked={shiftsEnabled}
            loading={togglingShiftsEnabled}
            disabled={!canModifySettings || togglingShiftsEnabled}
            label="Shift-based seating"
            description="Divide seats across morning, afternoon, evening, or night shifts. Turn off for all-day seating."
            onChange={(next) => void handleToggleShiftsEnabled(next)}
          />
        </div>
      ) : (
        <Section variant="card">
          <Switch
            checked={shiftsEnabled}
            loading={togglingShiftsEnabled}
            disabled={!canModifySettings || togglingShiftsEnabled}
            label="Shift-based seating"
            description="Turn off if your library sells all-day seats without morning, afternoon, or evening shifts."
            onChange={(next) => void handleToggleShiftsEnabled(next)}
          />
        </Section>
      )}

      {/* 1. Shift Schedules */}
      {shiftsEnabled && (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-fg">
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="w-4 h-4 text-accent shrink-0" />
            <h2 className="font-semibold text-sm truncate">Shift Schedules</h2>
          </div>
          <div className="flex items-center gap-2">
            {hasArchivedShifts && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setShowArchivedShifts((v) => !v)}
              >
                {showArchivedShifts ? "Hide archived" : "Show archived"}
              </Button>
            )}
            {canModifySettings && (
              <Button type="button" size="sm" variant="secondary" onClick={openAddShift}>
                <Plus className="w-3.5 h-3.5 text-accent" />
                <span>Add Shift</span>
              </Button>
            )}
          </div>
        </div>

        {shiftsEnabled && orderedShifts.filter((sh) => sh.isActive !== false).length > 0 && (
          <FilterChips
            ariaLabel="Filter plans by shift"
            wrap
            value={planShiftFilter}
            onChange={(val) => setPlanShiftFilter(String(val))}
            options={[
              {
                value: "ALL",
                label: "All Shifts",
                count: (showArchivedPlans ? plans : plans.filter((p) => p.isActive !== false)).length,
              },
              ...orderedShifts
                .filter((sh) => sh.isActive !== false)
                .map((sh) => ({
                  value: sh.id,
                  label: sh.name,
                  count: (showArchivedPlans ? plans : plans.filter((p) => p.isActive !== false)).filter(
                    (p) => {
                      const linkedIds =
                        p.shiftIds && p.shiftIds.length > 0
                          ? p.shiftIds
                          : p.shiftId
                          ? [p.shiftId]
                          : [];
                      return linkedIds.includes(sh.id);
                    }
                  ).length,
                })),
            ]}
          />
        )}

        {/* 1. Shift Schedules List */}
        <div
          className={
            embedded
              ? "rounded-card border border-line bg-surface overflow-hidden"
              : "-mx-3.5 sm:mx-0 bg-surface border-y sm:border sm:rounded-card border-line overflow-hidden"
          }
        >
            {visibleShifts.length === 0 ? (
              <div className="p-6 text-center text-caption text-fg-3">
                No active shift schedules found.
              </div>
            ) : (
              <>
                <div className="lg:hidden divide-y divide-line px-4">
                  {visibleShifts.map((sh) => {
                    const passCount = activePassesByShift.get(sh.id) || 0;
                    const archived = sh.isActive === false;
                    return (
                      <div key={sh.id} className="py-3 flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-sm text-fg truncate">
                              {sh.name}
                            </span>
                            <span className="font-mono text-caption text-fg-3">
                              {sh.code}
                            </span>
                            {sh.crossesMidnight && <Badge variant="expiring">Overnight</Badge>}
                            {archived && <Badge variant="neutral">Archived</Badge>}
                          </div>
                          <div className="text-caption tabular-nums text-fg-2 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-x-2">
                              <span>
                                {sh.startTime} – {sh.endTime}
                              </span>
                              {passCount > 0 && (
                                <span className="text-fg-3">({passCount} active)</span>
                              )}
                            </div>
                            {sh.branchId && (
                              <p className="text-fg-3 truncate">
                                {branchNameById.get(sh.branchId) || "Branch"}
                              </p>
                            )}
                          </div>
                        </div>
                        {canModifySettings && (
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              aria-label={`Edit ${sh.name}`}
                              onClick={() => openEditShift(sh)}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left text-caption">
                    <thead className="sticky top-0 z-10 bg-page">
                      <tr className="h-10 border-b border-line text-fg-3 text-overline font-semibold uppercase tracking-[0.06em]">
                        <th className="py-2 px-4">Shift</th>
                        <th className="py-2 px-4">Code</th>
                        <th className="py-2 px-4">Operating Window</th>
                        <th className="py-2 px-4">Branch</th>
                        <th className="py-2 px-4 text-right">Active Passes</th>
                        <th className="py-2 px-4">Status</th>
                        {canModifySettings && <th className="py-2 px-4 text-right">Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {visibleShifts.map((sh) => {
                        const passCount = activePassesByShift.get(sh.id) || 0;
                        const archived = sh.isActive === false;
                        return (
                          <tr key={sh.id} className="h-[52px] hover:bg-sunken transition-colors">
                            <td className="py-2 px-4 font-semibold text-fg">
                              <div className="flex items-center gap-2">
                                <span>{sh.name}</span>
                                {sh.crossesMidnight && <Badge variant="expiring">Overnight</Badge>}
                              </div>
                            </td>
                            <td className="py-2 px-4 font-mono text-fg-3">{sh.code}</td>
                            <td className="py-2 px-4 tabular-nums text-fg-2">
                              {sh.startTime} – {sh.endTime}
                            </td>
                            <td className="py-2 px-4 text-fg-2">
                              {sh.branchId ? branchNameById.get(sh.branchId) || "Specific Branch" : "All Branches"}
                            </td>
                            <td className="py-2 px-4 text-right tabular-nums text-fg-2">
                              {passCount}
                            </td>
                            <td className="py-2 px-4">
                              <Badge variant={archived ? "neutral" : "active"}>
                                {archived ? "Archived" : "Active"}
                              </Badge>
                            </td>
                            {canModifySettings && (
                              <td className="py-2 px-4">
                                <div className="flex items-center justify-end gap-1">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => openEditShift(sh)}
                                  >
                                    Edit
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => void handleToggleShiftActive(sh)}
                                  >
                                    {archived ? "Restore" : "Archive"}
                                  </Button>
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
      </div>
      )}

      {/* 2. Membership Plans & Pricing */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-fg">
          <div className="flex items-center gap-2 min-w-0">
            <Receipt className="w-4 h-4 text-accent shrink-0" />
            <h2 className="font-semibold text-sm truncate">Membership Plans &amp; Pricing</h2>
          </div>
          <div className="flex items-center gap-2">
            {hasArchivedPlans && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setShowArchivedPlans((v) => !v)}
              >
                {showArchivedPlans ? "Hide archived" : "Show archived"}
              </Button>
            )}
            {canManagePlans && (
              <Button type="button" size="sm" variant="primary" onClick={openAddPlan}>
                <Plus className="w-3.5 h-3.5" />
                <span>Add Plan</span>
              </Button>
            )}
          </div>
        </div>

        {shiftsEnabled && orderedShifts.filter((sh) => sh.isActive !== false).length > 0 && (
          <FilterChips
            ariaLabel="Filter plans by shift"
            wrap
            value={planShiftFilter}
            onChange={(val) => setPlanShiftFilter(String(val))}
            options={[
              {
                value: "ALL",
                label: "All Shifts",
                count: (showArchivedPlans ? plans : plans.filter((p) => p.isActive !== false)).length,
              },
              ...orderedShifts
                .filter((sh) => sh.isActive !== false)
                .map((sh) => ({
                  value: sh.id,
                  label: sh.name,
                  count: (showArchivedPlans ? plans : plans.filter((p) => p.isActive !== false)).filter(
                    (p) => {
                      const linkedIds =
                        p.shiftIds && p.shiftIds.length > 0
                          ? p.shiftIds
                          : p.shiftId
                          ? [p.shiftId]
                          : [];
                      return linkedIds.includes(sh.id);
                    }
                  ).length,
                })),
            ]}
          />
        )}

        {/* 2. Membership Plans List */}
        <div
          className={
            embedded
              ? "rounded-card border border-line bg-surface overflow-hidden"
              : "-mx-3.5 sm:mx-0 bg-surface border-y sm:border sm:rounded-card border-line overflow-hidden"
          }
        >
            {visiblePlans.length === 0 ? (
              <div className="p-6 text-center text-caption text-fg-3">
                No active plans configured yet.
              </div>
            ) : (
              <>
                <div className="lg:hidden divide-y divide-line px-4">
                  {visiblePlans.map((pl) => {
                    const archived = pl.isActive === false;
                    const passCount = activePassesByPlan.get(pl.id) || 0;
                    return (
                      <div key={pl.id} className="py-3 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-sm text-fg truncate">
                                {pl.name}
                              </span>
                              {pl.popular && <Badge variant="available">Popular</Badge>}
                              {pl.savePercent ? (
                                <Badge variant="active">Save {pl.savePercent}%</Badge>
                              ) : null}
                              {archived && <Badge variant="neutral">Archived</Badge>}
                            </div>
                            <div className="text-caption tabular-nums text-fg-3 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              {pl.shiftName ? (
                                <span className="font-medium text-accent">{pl.shiftName}</span>
                              ) : (
                                <span className="font-medium text-warn">No shift</span>
                              )}
                              <span>{pl.durationDays} Days</span>
                              <span>{pl.seatType === "ROTATIONAL" ? "Rotational" : "Reserved"}</span>
                              <span>
                                {pl.billingMode === "CALENDAR_MONTH"
                                  ? pl.proRataFirstMonth
                                    ? "Calendar Month (Pro-rata)"
                                    : "Calendar Month"
                                  : "Fixed Days"}
                              </span>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-semibold tabular-nums text-sm text-fg">
                              {formatPaise(pl.basePricePaise ?? rupeesToPaise(pl.basePrice))}
                            </div>
                            {pl.depositPaise ? (
                              <div className="text-caption text-fg-3 tabular-nums">
                                +{formatPaise(pl.depositPaise)} dep
                              </div>
                            ) : null}
                          </div>
                        </div>

                        {canManagePlans && (
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <span className="text-caption text-fg-3 tabular-nums">
                              {passCount > 0 ? `${passCount} active passes` : "Unused"}
                            </span>
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                aria-label={`Edit ${pl.name}`}
                                onClick={() => openEditPlan(pl)}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  void handleTogglePlanFlag(pl, { isActive: archived })
                                }
                              >
                                {archived ? (
                                  <>
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Restore</span>
                                  </>
                                ) : (
                                  <>
                                    <Archive className="w-3.5 h-3.5" />
                                    <span>Archive</span>
                                  </>
                                )}
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left text-caption">
                    <thead className="sticky top-0 z-10 bg-page">
                      <tr className="h-10 border-b border-line text-fg-3 text-overline font-semibold uppercase tracking-[0.06em]">
                        <th className="py-2 px-4">Plan</th>
                        <th className="py-2 px-4">Rules &amp; Scope</th>
                        <th className="py-2 px-4">Add-ons</th>
                        <th className="py-2 px-4 text-right">Base Fee</th>
                        <th className="py-2 px-4">Status</th>
                        {canManagePlans && <th className="py-2 px-4 text-right">Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {visiblePlans.map((pl) => {
                        const archived = pl.isActive === false;
                        return (
                          <tr key={pl.id} className="h-[52px] hover:bg-sunken transition-colors">
                            <td className="py-2 px-4">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-fg">{pl.name}</span>
                                {pl.popular && <Badge variant="available">Popular</Badge>}
                                {pl.savePercent ? (
                                  <Badge variant="active">Save {pl.savePercent}%</Badge>
                                ) : null}
                              </div>
                            </td>
                            <td className="py-2 px-4 text-fg-2">
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums">
                                <span className="whitespace-nowrap">{pl.durationDays}d</span>
                                <span className="whitespace-nowrap">
                                  {pl.seatType === "ROTATIONAL" ? "Rotational" : "Reserved"}
                                </span>
                                <span className="whitespace-nowrap">
                                  {pl.billingMode === "CALENDAR_MONTH"
                                    ? pl.proRataFirstMonth
                                      ? "Calendar + Pro-rata"
                                      : "Calendar Month"
                                    : "Fixed Days"}
                                </span>
                                {pl.shiftName && (
                                  <span className="whitespace-nowrap text-accent">
                                    {pl.shiftName}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2 px-4 text-fg-2 tabular-nums">
                              {pl.depositPaise || pl.registrationFeePaise ? (
                                <span>
                                  {pl.depositPaise ? `Dep ${formatPaise(pl.depositPaise)}` : ""}
                                  {pl.depositPaise && pl.registrationFeePaise ? " + " : ""}
                                  {pl.registrationFeePaise
                                    ? `Reg ${formatPaise(pl.registrationFeePaise)}`
                                    : ""}
                                </span>
                              ) : (
                                <span className="text-fg-3">—</span>
                              )}
                            </td>
                            <td className="py-2 px-4 text-right font-semibold tabular-nums text-fg">
                              {formatPaise(pl.basePricePaise ?? rupeesToPaise(pl.basePrice))}
                            </td>
                            <td className="py-2 px-4">
                              <Badge variant={archived ? "neutral" : "active"}>
                                {archived ? "Archived" : "Active"}
                              </Badge>
                            </td>
                            {canManagePlans && (
                              <td className="py-2 px-4">
                                <div className="flex items-center justify-end gap-1">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    aria-label={`Toggle popular for ${pl.name}`}
                                    title={pl.popular ? "Remove Popular highlight" : "Mark Popular"}
                                    onClick={() =>
                                      void handleTogglePlanFlag(pl, { popular: !pl.popular })
                                    }
                                  >
                                    <Star
                                      className={`w-3.5 h-3.5 ${
                                        pl.popular ? "text-warn fill-current" : "text-fg-3"
                                      }`}
                                    />
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => openEditPlan(pl)}
                                  >
                                    Edit
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() =>
                                      void handleTogglePlanFlag(pl, { isActive: archived })
                                    }
                                  >
                                    {archived ? "Restore" : "Archive"}
                                  </Button>
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
      </div>

      {/* Drawer 1: Add / Edit Shift */}
      <Drawer
        isOpen={shiftDrawerOpen}
        onClose={() => setShiftDrawerOpen(false)}
        title={editingShiftId ? "Edit Shift Schedule" : "Add Shift Schedule"}
        subtitle="Configure timing windows for seat conflict checks and attendance overstay tracking."
        mobileMode="sheet"
      >
        <form onSubmit={handleSaveShift} className="space-y-4 text-caption">
          {shiftError && (
            <div role="alert" className="p-3 rounded-control bg-bad-bg border border-line text-bad font-medium">
              {shiftError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="drawer-shift-name" className="block font-semibold text-fg-2 mb-1.5">
                Shift Name
              </label>
              <input
                id="drawer-shift-name"
                type="text"
                required
                placeholder="e.g. Early Morning"
                value={shiftName}
                onChange={(e) => setShiftName(e.target.value)}
                className={fieldControlClasses({ className: "min-h-11 lg:min-h-10" })}
              />
            </div>

            <div>
              <label htmlFor="drawer-shift-code" className="block font-semibold text-fg-2 mb-1.5">
                Shift Code
              </label>
              <input
                id="drawer-shift-code"
                type="text"
                required
                maxLength={12}
                placeholder="EARLY"
                value={shiftCode}
                onChange={(e) => setShiftCode(e.target.value.toUpperCase())}
                className={fieldControlClasses({ className: "min-h-11 lg:min-h-10 font-mono" })}
              />
            </div>

            <div>
              <label htmlFor="drawer-shift-start" className="block font-semibold text-fg-2 mb-1.5">
                Start Time
              </label>
              <input
                id="drawer-shift-start"
                type="time"
                required
                value={shiftStart24}
                onChange={(e) => {
                  const next = e.target.value;
                  setShiftStart24(next);
                  if (shiftEnd24) setShiftOvernight(shiftEnd24 <= next);
                }}
                className={fieldControlClasses({ className: "min-h-11 lg:min-h-10 tabular-nums" })}
              />
            </div>

            <div>
              <label htmlFor="drawer-shift-end" className="block font-semibold text-fg-2 mb-1.5">
                End Time
              </label>
              <input
                id="drawer-shift-end"
                type="time"
                required
                value={shiftEnd24}
                onChange={(e) => {
                  const next = e.target.value;
                  setShiftEnd24(next);
                  if (shiftStart24) setShiftOvernight(next <= shiftStart24);
                }}
                className={fieldControlClasses({ className: "min-h-11 lg:min-h-10 tabular-nums" })}
              />
            </div>
          </div>

          {branches.length > 1 && (
            <div>
              <label className="block font-semibold text-fg-2 mb-1.5">Branch Scope</label>
              <SelectDropdown
                fullWidth
                value={shiftBranchId}
                onChange={(e) => setShiftBranchId(e.target.value)}
                options={[
                  { value: "", label: "All Branches" },
                  ...branches.map((b) => ({ value: b.id, label: b.name })),
                ]}
              />
            </div>
          )}

          <div className="p-3 rounded-control bg-sunken border border-line space-y-2">
            <label className="min-h-10 flex items-center gap-2.5 text-fg cursor-pointer">
              <input
                type="checkbox"
                checked={shiftOvernight}
                onChange={(e) => setShiftOvernight(e.target.checked)}
                className="w-4 h-4 accent-accent"
              />
              <span className="font-medium">Overnight shift (crosses midnight)</span>
            </label>
            <p className="text-caption text-fg-3 tabular-nums">
              Display window: <strong className="text-fg">{to12HourDisplay(shiftStart24)}</strong> to{" "}
              <strong className="text-fg">{to12HourDisplay(shiftEnd24)}</strong>
              {shiftOvernight ? " (next day)" : ""}
            </p>
          </div>

          <div className="pt-3 border-t border-line flex items-center justify-end gap-2.5">
            <Button type="button" variant="secondary" size="lg" onClick={() => setShiftDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="lg" disabled={isSavingShift}>
              {isSavingShift ? "Saving..." : "Save Shift"}
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Drawer 2: Add / Edit Plan */}
      <Drawer
        isOpen={planDrawerOpen}
        onClose={() => setPlanDrawerOpen(false)}
        title={editingPlanId ? "Edit Membership Plan" : "Add Membership Plan"}
        subtitle="Applies to new enrollments and future renewals."
        mobileMode="fullscreen"
      >
        <form onSubmit={handleSavePlan} className="space-y-4 text-caption">
          {planError && (
            <div role="alert" className="p-3 rounded-control bg-bad-bg border border-line text-bad font-medium">
              {planError}
            </div>
          )}

          <div>
            <label htmlFor="drawer-plan-name" className="block font-semibold text-fg-2 mb-1.5">
              Plan Name
            </label>
            <input
              id="drawer-plan-name"
              type="text"
              required
              placeholder="e.g. Morning Monthly Pass"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              className={fieldControlClasses({ className: "min-h-11 lg:min-h-10" })}
            />
          </div>

          <div className="space-y-1.5">
            <span className="block font-semibold text-fg-2">Quick Duration Presets</span>
            <FilterChips
              ariaLabel="Duration presets"
              wrap
              value={Number(planDays) || 30}
              onChange={(d) => setPlanDays(String(d))}
              options={DURATION_PRESETS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="drawer-plan-days" className="block font-semibold text-fg-2 mb-1.5">
                Duration (days)
              </label>
              <input
                id="drawer-plan-days"
                type="number"
                inputMode="numeric"
                min={1}
                required
                value={planDays}
                onChange={(e) => setPlanDays(e.target.value)}
                className={fieldControlClasses({ className: "min-h-11 lg:min-h-10 tabular-nums" })}
              />
            </div>

            <div>
              <label htmlFor="drawer-plan-price" className="block font-semibold text-fg-2 mb-1.5">
                Base Fee (₹)
              </label>
              <input
                id="drawer-plan-price"
                type="number"
                inputMode="numeric"
                min={0}
                required
                value={planPrice}
                onChange={(e) => setPlanPrice(e.target.value)}
                className={fieldControlClasses({ className: "min-h-11 lg:min-h-10 tabular-nums" })}
              />
            </div>

            <div>
              <label htmlFor="drawer-plan-pause" className="block font-semibold text-fg-2 mb-1.5">
                Max Pause (days)
              </label>
              <input
                id="drawer-plan-pause"
                type="number"
                inputMode="numeric"
                min={0}
                value={planMaxPause}
                onChange={(e) => setPlanMaxPause(e.target.value)}
                className={fieldControlClasses({ className: "min-h-11 lg:min-h-10 tabular-nums" })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="drawer-plan-deposit" className="block font-semibold text-fg-2 mb-1.5">
                Default Deposit (₹)
              </label>
              <input
                id="drawer-plan-deposit"
                type="number"
                inputMode="numeric"
                min={0}
                value={planDeposit}
                onChange={(e) => setPlanDeposit(e.target.value)}
                className={fieldControlClasses({ className: "min-h-11 lg:min-h-10 tabular-nums" })}
              />
            </div>

            <div>
              <label htmlFor="drawer-plan-regfee" className="block font-semibold text-fg-2 mb-1.5">
                Registration Fee (₹)
              </label>
              <input
                id="drawer-plan-regfee"
                type="number"
                inputMode="numeric"
                min={0}
                value={planRegFee}
                onChange={(e) => setPlanRegFee(e.target.value)}
                className={fieldControlClasses({ className: "min-h-11 lg:min-h-10 tabular-nums" })}
              />
            </div>

            <div>
              <label htmlFor="drawer-plan-savepct" className="block font-semibold text-fg-2 mb-1.5">
                Save Badge (%)
              </label>
              <input
                id="drawer-plan-savepct"
                type="number"
                inputMode="numeric"
                min={0}
                max={90}
                placeholder="Optional"
                value={planSavePercent}
                onChange={(e) => setPlanSavePercent(e.target.value)}
                className={fieldControlClasses({ className: "min-h-11 lg:min-h-10 tabular-nums" })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-fg-2 mb-1.5">Seat Type</label>
              <SegmentedControl
                ariaLabel="Plan seat type"
                fullWidthOnMobile
                value={planSeatType}
                onChange={(val) => setPlanSeatType(val)}
                options={[
                  { value: "RESERVED" as SeatingType, label: "Reserved" },
                  { value: "ROTATIONAL" as SeatingType, label: "Rotational" },
                ]}
              />
            </div>

            {shiftsEnabled && (
            <div>
              <label htmlFor="drawer-plan-shifts" className="block font-semibold text-fg-2 mb-1.5">
                Linked Shifts
              </label>
              <Dropdown
                id="drawer-plan-shifts"
                multiple
                fullWidth
                placeholder="Select shifts"
                values={planShiftIds}
                onValuesChange={setPlanShiftIds}
                options={orderedShifts
                  .filter((sh) => sh.isActive !== false)
                  .map((sh) => ({ value: sh.id, label: sh.name }))}
              />
            </div>
            )}

            <div>
              <label className="block font-semibold text-fg-2 mb-1.5">Billing Mode</label>
              <SelectDropdown
                fullWidth
                value={planBillingMode}
                onChange={(e) =>
                  setPlanBillingMode(e.target.value as "FIXED_DAYS" | "CALENDAR_MONTH")
                }
                options={[
                  { value: "FIXED_DAYS", label: "Fixed Days" },
                  { value: "CALENDAR_MONTH", label: "Calendar Month" },
                ]}
              />
            </div>

            <div>
              <label className="block font-semibold text-fg-2 mb-1.5">Fee Rounding</label>
              <SelectDropdown
                fullWidth
                value={planRoundingRule}
                onChange={(e) => setPlanRoundingRule(e.target.value as RoundingRule)}
                options={[
                  { value: "NEAREST_RUPEE", label: "Nearest Rupee" },
                  { value: "CEIL_RUPEE", label: "Round Up" },
                  { value: "FLOOR_RUPEE", label: "Round Down" },
                ]}
              />
            </div>

            {branches.length > 1 && (
              <div className="sm:col-span-2">
                <label className="block font-semibold text-fg-2 mb-1.5">Branch Scope</label>
                <SelectDropdown
                  fullWidth
                  value={planBranchId}
                  onChange={(e) => setPlanBranchId(e.target.value)}
                  options={[
                    { value: "", label: "All Branches" },
                    ...branches.map((b) => ({ value: b.id, label: b.name })),
                  ]}
                />
              </div>
            )}
          </div>

          <div className="space-y-1.5 pt-1">
            {planBillingMode === "CALENDAR_MONTH" && (
              <label className="min-h-10 flex items-center gap-2.5 text-fg cursor-pointer">
                <input
                  type="checkbox"
                  checked={planProRata}
                  onChange={(e) => setPlanProRata(e.target.checked)}
                  className="w-4 h-4 accent-accent"
                />
                <span>Pro-rata first month fee for mid-month joiners</span>
              </label>
            )}
            <label className="min-h-10 flex items-center gap-2.5 text-fg cursor-pointer">
              <input
                type="checkbox"
                checked={planPopular}
                onChange={(e) => setPlanPopular(e.target.checked)}
                className="w-4 h-4 accent-accent"
              />
              <span>Highlight as Popular plan during enrollments</span>
            </label>
          </div>

          {/* Live Mid-Month Charge Preview */}
          <div className="p-3 rounded-control bg-sunken border border-line space-y-1 text-caption">
            <p className="font-semibold text-fg">Sample intake on 15th of month</p>
            <p className="text-fg-2 tabular-nums">
              Subscription fee:{" "}
              <strong className="text-fg">{formatPaise(sampleMidMonthPreview.feePaise)}</strong>
              {sampleMidMonthPreview.isProRated ? " (pro-rated)" : ""}
              {sampleMidMonthPreview.registrationFeePaise > 0
                ? ` + ${formatPaise(sampleMidMonthPreview.registrationFeePaise)} reg`
                : ""}
              {sampleMidMonthPreview.depositPaise > 0
                ? ` + ${formatPaise(sampleMidMonthPreview.depositPaise)} deposit`
                : ""}
              {", ends "}
              {sampleMidMonthPreview.endDate} ({sampleMidMonthPreview.daysCovered} days)
            </p>
          </div>

          <div className="pt-3 border-t border-line flex items-center justify-end gap-2.5">
            <Button type="button" variant="secondary" size="lg" onClick={() => setPlanDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="lg" disabled={isSavingPlan}>
              {isSavingPlan
                ? "Saving..."
                : editingPlanId
                ? "Save Changes"
                : "Create Plan"}
            </Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
