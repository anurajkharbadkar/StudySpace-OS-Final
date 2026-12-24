"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Copy,
  Database,
  ExternalLink,
  MessageSquare,
  QrCode,
  Sparkles,
  Upload,
  UserPlus,
  Users,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { SegmentedMeter } from "@/components/ui/SegmentedMeter";
import { SubpageHeader } from "@/components/ui/SubpageHeader";
import {
  DEFAULT_TENANT_MODULES,
  WORKSPACE_MODULE_CATALOG,
  type TenantModulesConfig,
  type ToggleableModuleKey,
} from "@/lib/domain/workspace-modules";

interface OnboardingSnapshot {
  shiftsEnabled?: boolean;
  modules?: TenantModulesConfig;
  tenantName?: string;
  branchDefaults?: {
    id: string;
    name: string;
    code: string;
    publicSlug: string;
    address: string;
    phone: string;
    openingHours: string;
    publicStatus: string;
  } | null;
  paymentUpiId?: string;
  summary?: {
    seatCount: number;
    studentsCount: number;
    teamCount: number;
    shifts: Array<{ id: string; name: string; startTime: string; endTime: string }>;
    plans: Array<{
      id: string;
      name: string;
      shiftId?: string;
      durationDays: number;
      price: number;
    }>;
  };
}

const SETUP_STEPS = [
  { id: "branch", title: "Your library", minutes: 2, required: true },
  { id: "seats", title: "Rooms and seats", minutes: 3, required: true },
  { id: "plans", title: "Shifts and plans", minutes: 3, required: true },
  { id: "payments", title: "Getting paid", minutes: 2, required: false },
  { id: "team", title: "Your team", minutes: 1, required: false },
  { id: "students", title: "Your students", minutes: 3, required: false },
  { id: "reminders", title: "Reminders", minutes: 1, required: false },
  { id: "golive", title: "Go live", minutes: 1, required: false },
] as const;

function deriveRates(monthly: number) {
  return {
    day: Math.max(40, Math.round(monthly / 15 / 10) * 10),
    week: Math.max(150, Math.round((monthly * 0.375) / 10) * 10),
    month: monthly,
    quarter: Math.max(monthly * 2, Math.round((monthly * 2.75) / 50) * 50),
  };
}

function SetupWizardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    currentTenantId,
    currentRole,
    sessionUser,
    isAuthReady,
    retryHydration,
    showToast,
  } = useStudySpace();

  const initialStep = useMemo(() => {
    const raw = Number(searchParams.get("step") ?? "0");
    if (Number.isInteger(raw) && raw >= 0 && raw < SETUP_STEPS.length) return raw;
    return 0;
  }, [searchParams]);

  const [step, setStep] = useState<number>(initialStep);
  const stepRailRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const rail = stepRailRef.current;
    if (!rail) return;
    const activeBtn = rail.querySelector<HTMLElement>(`[data-step-idx="${step}"]`);
    activeBtn?.scrollIntoView?.({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [step]);

  const goToStep = useCallback((nextStep: number) => {
    const clamped = Math.max(0, Math.min(SETUP_STEPS.length - 1, nextStep));
    setStep(clamped);
    setErrorMsg(null);
    if (typeof window !== "undefined") {
      const target = clamped === 0 ? "/setup" : `/setup?step=${clamped}`;
      window.history.replaceState(null, "", target);
    }
  }, []);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [togglingShifts, setTogglingShifts] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<OnboardingSnapshot | null>(null);

  // Editable state synced to DB
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [openingHours, setOpeningHours] = useState("06:00 AM - 11:00 PM");
  const [upiId, setUpiId] = useState("");
  const [publicPublished, setPublicPublished] = useState(false);

  // Preview interactive state for Rooms & Seats quick estimate
  const [previewRows, setPreviewRows] = useState(3);
  const [previewPerRow, setPreviewPerRow] = useState(16);
  const [showZonesPreview, setShowZonesPreview] = useState(true);

  const authReady = isAuthReady !== false;
  useRegisterMobileActions({ chromeMode: "focused-mobile" }, []);
  const isOwnerOrAdmin =
    authReady &&
    (sessionUser?.canonicalRole === "LIBRARY_OWNER" ||
      sessionUser?.canonicalRole === "PLATFORM_ADMIN");

  const headers = useMemo(
    () => ({
      "Content-Type": "application/json",
      "x-tenant-id": currentTenantId,
      "x-user-role": currentRole,
    }),
    [currentTenantId, currentRole]
  );

  const loadSnapshot = useCallback(async () => {
    if (!authReady || !isOwnerOrAdmin) return;
    setLoading(true);
    try {
      const res = await fetch("/api/onboarding/state", {
        headers: { "x-tenant-id": currentTenantId, "x-user-role": currentRole },
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as OnboardingSnapshot;
      setSnapshot(json);
      if (json.branchDefaults) {
        setAddress(json.branchDefaults.address || "");
        setPhone(json.branchDefaults.phone || "");
        setOpeningHours(
          json.branchDefaults.openingHours || "06:00 AM - 11:00 PM"
        );
        setPublicPublished(json.branchDefaults.publicStatus === "PUBLISHED");
      }
      setUpiId(json.paymentUpiId || "");
    } finally {
      setLoading(false);
    }
  }, [authReady, isOwnerOrAdmin, currentTenantId, currentRole]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  if (!authReady) {
    return (
      <div className="max-w-2xl mx-auto py-8 space-y-4 animate-pulse">
        <div className="h-8 w-48 bg-sunken rounded-control" />
        <div className="h-64 bg-surface border border-line rounded-container" />
      </div>
    );
  }

  if (!isOwnerOrAdmin) {
    return (
      <AccessRestrictedCard
        title="Owner Setup Scope"
        description="Only the library owner can run or modify workspace setup steps."
        backHref="/dashboard"
        backLabel="Back to Dashboard"
      />
    );
  }

  const currentMeta = SETUP_STEPS[step];
  const minutesLeft = SETUP_STEPS.slice(step).reduce(
    (sum, item) => sum + item.minutes,
    0
  );
  const branchName =
    snapshot?.tenantName || snapshot?.branchDefaults?.name || "Your library";
  const publicSlug = snapshot?.branchDefaults?.publicSlug || "main";
  const shifts = snapshot?.summary?.shifts ?? [];
  const plans = snapshot?.summary?.plans ?? [];

  const patchOnboarding = async (payload: Record<string, unknown>) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/onboarding/state", {
        method: "PATCH",
        headers,
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        setErrorMsg(json?.error || "Could not save step.");
        return false;
      }
      await loadSnapshot();
      return true;
    } catch {
      setErrorMsg("Network error while saving setup progress.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleNextStep = async () => {
    setErrorMsg(null);
    if (step === 0) {
      if (address.trim().length < 4 || phone.replace(/\D/g, "").length < 10) {
        setErrorMsg("Enter a complete branch address and 10-digit desk phone.");
        return;
      }
      const ok = await patchOnboarding({
        confirmBranchDetails: true,
        branchDetails: {
          address: address.trim(),
          phone: phone.trim(),
          openingHours: openingHours.trim() || "06:00 AM - 11:00 PM",
        },
      });
      if (!ok) return;
    } else if (step === 2) {
      const ok = await patchOnboarding({ confirmShiftsAndFees: true });
      if (!ok) return;
    } else if (step === 3) {
      const clean = upiId.trim();
      if (clean && !/^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/.test(clean)) {
        setErrorMsg("Enter a valid UPI ID (e.g. mylibrary@okicici).");
        return;
      }
      if (clean) {
        const ok = await patchOnboarding({ upiId: clean });
        if (!ok) return;
      }
    } else if (step === 6) {
      await patchOnboarding({ markRemindersConfigured: true });
    } else if (step === 7) {
      await patchOnboarding({
        publicStatus: publicPublished ? "PUBLISHED" : "DRAFT",
      });
      showToast("Library setup updated. Ready for daily operations.", "success");
      router.push("/dashboard");
      return;
    }

    goToStep(step + 1);
  };

  const handleLoadSampleFromSetup = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/onboarding/sample", {
        method: "POST",
        headers: { "x-tenant-id": currentTenantId, "x-user-role": currentRole },
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: string } | null;
        showToast(json?.error || "Sample data may already be active.", "info");
        return;
      }
      await retryHydration();
      showToast("Loaded 12 sample students. Remove them anytime in one tap.", "success");
    } finally {
      setSaving(false);
    }
  };

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://app.studyspace.in";
  const publicUrl = `${origin}/b/${encodeURIComponent(publicSlug)}`;
  const studentPortalUrl = `${origin}/student`;

  const setupModules: TenantModulesConfig = snapshot?.modules
    ? { ...DEFAULT_TENANT_MODULES, ...snapshot.modules }
    : { ...DEFAULT_TENANT_MODULES, shifts: snapshot?.shiftsEnabled !== false };
  const shiftsEnabled = setupModules.shifts;
  const attendanceEnabled = setupModules.attendance;

  const handleToggleModule = async (
    key: ToggleableModuleKey,
    label: string,
    nextEnabled: boolean
  ) => {
    setTogglingShifts(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/onboarding/state", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ modules: { [key]: nextEnabled } }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(json.error || `Could not update ${label}.`);
        return;
      }
      await loadSnapshot();
      void retryHydration();
      showToast(
        nextEnabled ? `${label} turned on.` : `${label} turned off.`,
        "success"
      );
    } catch {
      setErrorMsg("Network error while updating workspace module setting.");
    } finally {
      setTogglingShifts(false);
    }
  };

  const stepCompletedByIndex = useMemo(() => {
    const seatCount = snapshot?.summary?.seatCount ?? 0;
    const teamCount = snapshot?.summary?.teamCount ?? 0;
    const studentsCount = snapshot?.summary?.studentsCount ?? 0;
    return [
      Boolean(address.trim().length >= 4 && phone.replace(/\D/g, "").length >= 10),
      seatCount > 0,
      (!shiftsEnabled || shifts.length > 0) && plans.length > 0,
      Boolean(upiId.trim()),
      teamCount > 1,
      studentsCount > 0,
      step > 6,
      publicPublished,
    ];
  }, [address, phone, snapshot?.summary?.seatCount, snapshot?.summary?.teamCount, snapshot?.summary?.studentsCount, shiftsEnabled, shifts.length, plans.length, upiId, step, publicPublished]);

  return (
    <div className="max-w-2xl mx-auto pb-28 space-y-3.5 sm:space-y-4">
      <SubpageHeader
        bleed="default"
        onBack={() => router.push("/dashboard")}
        backAriaLabel="Back to Dashboard"
        title="Guided Library Setup"
        subtitle={`Step ${step + 1} of ${SETUP_STEPS.length} — ~${minutesLeft} min left`}
        rightActions={
          <Link
            href="/dashboard"
            className={buttonClasses({ variant: "ghost", size: "sm" })}
          >
            Save &amp; exit
          </Link>
        }
      />

      <SegmentedMeter
        value={step + 1}
        max={SETUP_STEPS.length}
        segments={SETUP_STEPS.length}
        tone="accent"
        heightClass="h-1"
      />

      {/* Horizontal Stepper Rail: single swipeable row instead of vertical wrapping */}
      <div
        ref={stepRailRef}
        role="tablist"
        aria-label="Setup steps"
        className="-mx-3.5 px-3.5 sm:mx-0 sm:px-0 py-0.5 flex items-center gap-1.5 overflow-x-auto scroll-x [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        {SETUP_STEPS.map((item, idx) => {
          const active = idx === step;
          const done = Boolean(stepCompletedByIndex[idx]);
          return (
            <Button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-step-idx={idx}
              variant={active ? "primary" : "secondary"}
              size="sm"
              onClick={() => goToStep(idx)}
              className={`shrink-0 whitespace-nowrap !min-h-8 !px-3 !py-1 !rounded-full !border-[1.5px] !text-chip !font-semibold ${
                active
                  ? "!bg-accent hover:!bg-accent-hover !text-on-accent !border-accent"
                  : "!bg-sunken !border-line-strong !text-ink-2 hover:!text-ink"
              }`}
            >
              {done && !active ? (
                <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.25} />
              ) : (
                <span className="tabular-nums">{idx + 1}.</span>
              )}
              <span>
                {item.id === "plans" && !shiftsEnabled ? "Fee plans" : item.title}
              </span>
            </Button>
          );
        })}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-control bg-bad-bg border border-bad/30 text-secondary font-medium text-bad"
        >
          {errorMsg}
        </div>
      )}

      <Section variant="card" className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-display text-wizard font-extrabold tracking-tight text-ink min-w-0">
              {currentMeta.id === "plans" && !shiftsEnabled
                ? "Fee plans"
                : currentMeta.title}
            </h1>
            <div className="shrink-0">
              {currentMeta.required ? (
                <Badge variant="occupied">Essential</Badge>
              ) : (
                <Badge variant="neutral">Optional</Badge>
              )}
            </div>
          </div>
          <p className="text-secondary text-ink-2">
            {step === 0 && "Appears on fee receipts and your public branch page."}
            {step === 1 && "Configure floors, silent cabins, and seating capacity."}
            {step === 2 && "Starter monthly shifts and derived day/week/quarter plans."}
            {step === 3 && "Student fees settle straight to your own UPI ID and cash drawer."}
            {step === 4 && "Give managers or front-desk operators branch-scoped logins."}
            {step === 5 && "Add your first member, import from Excel, or explore sample data."}
            {step === 6 && "Automate due reminders with 9 pm to 8 am quiet hours built in."}
            {step === 7 && "Share your Gate QR poster, student app, and live branch showcase."}
          </p>
        </div>

        {loading && !snapshot ? (
          <div className="h-44 rounded-control bg-sunken animate-pulse" />
        ) : (
          <>
            {/* STEP 1: Library & Branch */}
            {step === 0 && (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="setup-addr"
                    className="block text-secondary font-medium text-ink-2 mb-1.5"
                  >
                    Street Address &amp; Landmark *
                  </label>
                  <input
                    id="setup-addr"
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="2nd floor, Pusa Road, Karol Bagh"
                    className="w-full min-h-12 px-3.5 rounded-control border-[1.5px] border-line-strong bg-surface text-input font-medium text-ink focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="setup-phone"
                    className="block text-secondary font-medium text-ink-2 mb-1.5"
                  >
                    Desk Phone / WhatsApp *
                  </label>
                  <input
                    id="setup-phone"
                    type="tel"
                    inputMode="numeric"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full min-h-12 px-3.5 rounded-control border-[1.5px] border-line-strong bg-surface text-input font-medium tabular-nums text-ink focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
                  />
                </div>

                <div>
                  <span className="block text-secondary font-medium text-ink-2 mb-1.5">
                    Opening hours
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {[
                      "06:00 AM - 11:00 PM",
                      "05:00 AM - 12:00 AM",
                      "24x7 Open",
                    ].map((opt) => (
                      <Button
                        key={opt}
                        type="button"
                        variant={openingHours === opt ? "ghost" : "secondary"}
                        size="sm"
                        onClick={() => setOpeningHours(opt)}
                        className={`!min-h-10 !px-3.5 !rounded-full !border-[1.5px] !text-chip !font-semibold ${
                          openingHours === opt
                            ? "!border-accent !bg-accent-soft !text-accent"
                            : "!border-line-strong !bg-sunken !text-ink-2 hover:!text-ink"
                        }`}
                      >
                        {opt}
                      </Button>
                    ))}
                  </div>
                </div>

                {/* Live Receipt Preview */}
                <div className="p-4 rounded-container bg-sunken border border-line space-y-2">
                  <span className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                    Receipt preview
                  </span>
                  <div className="p-3.5 rounded-control border border-dashed border-line-strong bg-surface text-center space-y-0.5">
                    <p className="text-sm font-semibold text-fg">{branchName}</p>
                    <p className="text-caption text-fg-3">
                      {address.trim() || "Branch address appears here"}
                    </p>
                    <p className="text-caption text-fg-2 pt-1 tabular-nums">
                      <span className="font-mono">R-0001</span> | Monthly pass | ₹1,200
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: Rooms & Seats */}
            {step === 1 && (
              <div className="space-y-4">
                <div className="p-4 rounded-container bg-sunken border border-line flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-figure-xl font-semibold tabular-nums text-fg">
                      {snapshot?.summary?.seatCount ?? 0}
                      <span className="text-sm font-normal text-fg-3 ml-1.5">
                        seats live in this branch
                      </span>
                    </p>
                    <p className="text-caption text-fg-3">
                      Build real rooms, floors, and silent cabins using the Map Builder.
                    </p>
                  </div>
                  <Link
                    href="/seats/builder"
                    className={buttonClasses({ variant: "primary", size: "md" })}
                  >
                    <Building2 className="w-4 h-4" />
                    <span>Open Map Builder</span>
                  </Link>
                </div>

                {/* Interactive Layout Estimator Preview (shown when starting with 0 seats) */}
                {(snapshot?.summary?.seatCount ?? 0) === 0 && (
                  <div className="p-4 rounded-card border border-line space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-secondary font-semibold text-ink">
                        Quick room preview ({previewRows * previewPerRow} seats)
                      </span>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        onClick={() => setShowZonesPreview((v) => !v)}
                      >
                        {showZonesPreview ? "Hide zones" : "Show zones"}
                      </Button>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-caption">
                      <div className="flex items-center justify-between p-2.5 rounded-tile bg-sunken">
                        <span className="text-ink-2 font-medium">Rows</span>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="icon"
                            aria-label="Decrease rows"
                            onClick={() => setPreviewRows((r) => Math.max(1, r - 1))}
                            className="!w-8 !h-8 !bg-surface !border !border-line-strong !rounded-tag"
                          >
                            -
                          </Button>
                          <span className="font-semibold tabular-nums w-4 text-center">
                            {previewRows}
                          </span>
                          <Button
                            type="button"
                            variant="secondary"
                            size="icon"
                            aria-label="Increase rows"
                            onClick={() => setPreviewRows((r) => Math.min(6, r + 1))}
                            className="!w-8 !h-8 !bg-surface !border !border-line-strong !rounded-tag"
                          >
                            +
                          </Button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between p-2.5 rounded-tile bg-sunken">
                        <span className="text-ink-2 font-medium">Per row</span>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="icon"
                            aria-label="Decrease seats per row"
                            onClick={() =>
                              setPreviewPerRow((p) => Math.max(6, p - 2))
                            }
                            className="!w-8 !h-8 !bg-surface !border !border-line-strong !rounded-tag"
                          >
                            -
                          </Button>
                          <span className="font-semibold tabular-nums w-5 text-center">
                            {previewPerRow}
                          </span>
                          <Button
                            type="button"
                            variant="secondary"
                            size="icon"
                            aria-label="Increase seats per row"
                            onClick={() =>
                              setPreviewPerRow((p) => Math.min(20, p + 2))
                            }
                            className="!w-8 !h-8 !bg-surface !border !border-line-strong !rounded-tag"
                          >
                            +
                          </Button>
                        </div>
                      </div>
                    </div>

                    <div
                      aria-hidden="true"
                      className="grid gap-1"
                      style={{
                        gridTemplateColumns: `repeat(${previewPerRow}, minmax(0, 1fr))`,
                      }}
                    >
                      {Array.from(
                        { length: previewRows * previewPerRow },
                        (_, idx) => {
                          const rowIdx = Math.floor(idx / previewPerRow);
                          const colorClass = !showZonesPreview
                            ? "bg-accent/80"
                            : rowIdx === 0
                              ? "bg-accent"
                              : rowIdx === previewRows - 1 && previewRows > 1
                                ? "bg-warn-dot"
                                : "bg-info-dot";
                          return (
                            <span
                              key={idx}
                              className={`aspect-square rounded-tag ${colorClass}`}
                            />
                          );
                        }
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* STEP 3: Shifts & Plans */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="rounded-container border border-line bg-sunken divide-y divide-line overflow-hidden">
                  <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-fg">
                        Shift-based seating
                      </p>
                      <p className="text-caption text-fg-3">
                        Turn off if your library uses all-day passes without morning or evening shifts.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        disabled={togglingShifts}
                        variant={shiftsEnabled ? "primary" : "secondary"}
                        onClick={() =>
                          void handleToggleModule("shifts", "Shift-based seating", true)
                        }
                      >
                        On
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={togglingShifts}
                        variant={!shiftsEnabled ? "primary" : "secondary"}
                        onClick={() =>
                          void handleToggleModule("shifts", "Shift-based seating", false)
                        }
                      >
                        Off
                      </Button>
                    </div>
                  </div>

                  <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-fg">
                        Attendance &amp; Gate QR
                      </p>
                      <p className="text-caption text-fg-3">
                        Turn off if you do not track daily student check-ins or QR gate scans.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        disabled={togglingShifts}
                        variant={attendanceEnabled ? "primary" : "secondary"}
                        onClick={() =>
                          void handleToggleModule("attendance", "Attendance & Gate QR", true)
                        }
                      >
                        On
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={togglingShifts}
                        variant={!attendanceEnabled ? "primary" : "secondary"}
                        onClick={() =>
                          void handleToggleModule("attendance", "Attendance & Gate QR", false)
                        }
                      >
                        Off
                      </Button>
                    </div>
                  </div>

                  <div className="p-4 space-y-2">
                    <p className="text-caption font-semibold text-fg-2">
                      Optional add-on modules (turn on only if your desk needs them)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {WORKSPACE_MODULE_CATALOG.filter(
                        (m) => m.key !== "shifts" && m.key !== "attendance"
                      ).map((mod) => {
                        const active = setupModules[mod.key];
                        return (
                          <Button
                            key={mod.key}
                            type="button"
                            size="sm"
                            disabled={togglingShifts}
                            variant={active ? "primary" : "secondary"}
                            onClick={() =>
                              void handleToggleModule(mod.key, mod.label, !active)
                            }
                            className="!min-h-8 !px-3 !rounded-full !text-caption !font-semibold"
                          >
                            {mod.label.replace(" & Petty Cash", "")}: {active ? "On" : "Off"}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {shiftsEnabled ? (
                  <>
                    <div className="rounded-container border border-line divide-y divide-line overflow-hidden">
                      {shifts.length === 0 ? (
                        <div className="p-4 text-caption text-fg-3">
                          Configure shifts and monthly fees in Settings.
                        </div>
                      ) : (
                        shifts.map((sh) => {
                          const matchedPlan =
                            plans.find(
                              (p) => p.shiftId === sh.id && p.durationDays >= 28
                            ) || plans[0];
                          const monthly = matchedPlan?.price || 1200;
                          const rates = deriveRates(monthly);
                          return (
                            <div key={sh.id} className="p-3.5 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-fg">
                                  {sh.name}
                                </span>
                                <span className="text-sm font-semibold text-fg tabular-nums">
                                  ₹{monthly.toLocaleString("en-IN")}/mo
                                </span>
                              </div>
                              <p className="text-caption text-fg-3 tabular-nums">
                                {sh.startTime} - {sh.endTime} | Day ₹{rates.day} | Week ₹
                                {rates.week.toLocaleString("en-IN")} | Quarter ₹
                                {rates.quarter.toLocaleString("en-IN")}
                              </p>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <Link
                      href="/settings?section=plans"
                      className={buttonClasses({ variant: "secondary", size: "sm" })}
                    >
                      <span>Edit shift windows &amp; fee plans in Settings</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </>
                ) : (
                  <>
                    <div className="rounded-container border border-line divide-y divide-line overflow-hidden">
                      {plans.length === 0 ? (
                        <div className="p-4 text-caption text-fg-3">
                          Configure your all-day duration plans in Settings.
                        </div>
                      ) : (
                        plans.map((p) => (
                          <div key={p.id} className="p-3.5 flex items-center justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-fg">{p.name}</p>
                              <p className="text-caption text-fg-3 tabular-nums">
                                {p.durationDays} days validity
                              </p>
                            </div>
                            <span className="text-sm font-semibold text-fg tabular-nums">
                              ₹{p.price.toLocaleString("en-IN")}
                            </span>
                          </div>
                        ))
                      )}
                    </div>

                    <Link
                      href="/settings?section=plans"
                      className={buttonClasses({ variant: "secondary", size: "sm" })}
                    >
                      <span>Edit fee plans in Settings</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </>
                )}
              </div>
            )}

            {/* STEP 4: Getting Paid */}
            {step === 3 && (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="setup-upi"
                    className="block text-caption font-semibold text-fg-2 mb-1"
                  >
                    Library UPI ID
                  </label>
                  <input
                    id="setup-upi"
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="e.g. pragya@okicici"
                    className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface font-mono text-base sm:text-sm text-fg focus:outline-none focus:border-accent"
                  />
                  <p className="text-caption text-fg-3 mt-1">
                    Exact-amount fee QRs settle directly to this ID with zero commission.
                  </p>
                </div>

                <div className="p-4 rounded-container bg-sunken border border-line space-y-2">
                  <span className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                    What the student sees
                  </span>
                  <div className="p-3.5 rounded-control border border-dashed border-line-strong bg-surface text-center space-y-1">
                    <p className="text-sm font-semibold text-fg">{branchName}</p>
                    <p className="text-caption text-fg-3">
                      <span className="font-mono">R-0001</span> | Morning Shift Monthly
                    </p>
                    <p className="text-figure-lg font-semibold text-fg tabular-nums pt-1">
                      ₹1,200
                    </p>
                    <p className="text-caption text-accent">
                      Payable via UPI to {upiId.trim() || "your UPI ID"}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 5: Your Team */}
            {step === 4 && (
              <div className="space-y-4">
                <div className="p-4 rounded-container bg-sunken border border-line flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-surface border border-line flex items-center justify-center text-accent">
                      <Users className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-fg tabular-nums">
                        {snapshot?.summary?.teamCount ?? 0}{" "}
                        {(snapshot?.summary?.teamCount ?? 0) === 1
                          ? "team member invited"
                          : "team members invited"}
                      </p>
                      <p className="text-caption text-fg-3">
                        Assign Manager or Front-Desk roles with strict branch locks.
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/settings?section=team"
                    className={buttonClasses({ variant: "primary", size: "md" })}
                  >
                    <span>Invite staff</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            )}

            {/* STEP 6: Your Students */}
            {step === 5 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Link
                    href="/admissions/new"
                    className="p-4 rounded-container border border-line hover:border-accent bg-surface space-y-1.5 transition-colors"
                  >
                    <div className="flex items-center gap-2 text-sm font-semibold text-fg">
                      <UserPlus className="w-4 h-4 text-accent" />
                      <span>Add first student</span>
                    </div>
                    <p className="text-caption text-fg-3">
                      Assign a shift, seat, and receipt in under a minute.
                    </p>
                  </Link>

                  <Link
                    href="/students?import=1"
                    className="p-4 rounded-container border border-line hover:border-accent bg-surface space-y-1.5 transition-colors"
                  >
                    <div className="flex items-center gap-2 text-sm font-semibold text-fg">
                      <Upload className="w-4 h-4 text-accent" />
                      <span>Import Excel / CSV</span>
                    </div>
                    <p className="text-caption text-fg-3">
                      Upload existing register columns with preview validation.
                    </p>
                  </Link>
                </div>

                <div className="p-3.5 rounded-container bg-sunken border border-line flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-caption text-fg-2">
                    <Database className="w-4 h-4 text-accent shrink-0" />
                    <span>Want to test workflows safely first?</span>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={saving}
                    onClick={() => void handleLoadSampleFromSetup()}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-accent" />
                    <span>Load 12 sample students</span>
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 7: Reminders */}
            {step === 6 && (
              <div className="space-y-4">
                <div className="p-4 rounded-container bg-sunken border border-line space-y-2.5">
                  <div className="flex items-center gap-2 text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                    <MessageSquare className="w-3.5 h-3.5 text-accent" />
                    <span>Sample WhatsApp renewal nudge</span>
                  </div>
                  <div className="p-3.5 rounded-control bg-ok-tint border border-line text-caption text-fg leading-relaxed">
                    Hi Riya, your Morning pass at {branchName} ends in 3 days. Renew
                    via UPI {upiId.trim() || "your UPI ID"} or pay at the desk.
                  </div>
                  <p className="text-caption text-fg-3">
                    Quiet hours enforced automatically between 9:00 pm and 8:00 am.
                  </p>
                </div>

                <Link
                  href="/notices"
                  className={buttonClasses({ variant: "secondary", size: "sm" })}
                >
                  <span>Open Notices &amp; Reminders</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}

            {/* STEP 8: Go Live */}
            {step === 7 && (
              <div className="space-y-4">
                {attendanceEnabled && (
                  <div className="p-4 rounded-container bg-sunken border border-line flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-control bg-surface border border-line flex items-center justify-center text-accent shrink-0">
                        <QrCode className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-fg">
                          Gate QR Check-In &amp; Enquiry Poster
                        </p>
                        <p className="text-caption text-fg-3">
                          Open printable A4 poster in Branch Settings.
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        void patchOnboarding({ markGateQrOpened: true });
                        router.push("/settings?section=branches");
                      }}
                    >
                      <span>Open poster</span>
                    </Button>
                  </div>
                )}

                <div className="rounded-container border border-line divide-y divide-line">
                  <div className="p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-fg">
                        Student Portal Link
                      </p>
                      <p className="text-caption text-fg-3 truncate">
                        {studentPortalUrl}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        void navigator.clipboard?.writeText(studentPortalUrl);
                        showToast("Student portal link copied.", "success");
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </Button>
                  </div>

                  <div className="p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-fg">
                        Public Branch Showcase
                      </p>
                      <p className="text-caption text-fg-3 truncate">
                        {publicUrl}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant={publicPublished ? "primary" : "secondary"}
                        onClick={() => setPublicPublished((v) => !v)}
                      >
                        {publicPublished && <Check className="w-3.5 h-3.5" />}
                        <span>{publicPublished ? "Published" : "Publish"}</span>
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </Section>

      {/* Bottom Step Controls */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <div>
          {step > 0 && (
            <Button
              variant="secondary"
              onClick={() => goToStep(step - 1)}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!currentMeta.required && step < SETUP_STEPS.length - 1 && (
            <Button
              variant="ghost"
              onClick={() => goToStep(step + 1)}
            >
              Do later
            </Button>
          )}
          <Button
            variant="primary"
            loading={saving}
            disabled={loading && !snapshot}
            onClick={() => void handleNextStep()}
          >
            <span>
              {step === SETUP_STEPS.length - 1 ? "Finish setup" : "Next step"}
            </span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function SetupWizardPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-2xl mx-auto py-8 text-sm text-fg-3">
          Loading guided setup...
        </div>
      }
    >
      <SetupWizardContent />
    </Suspense>
  );
}
