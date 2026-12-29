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
  Eye,
  EyeOff,
  MessageSquare,
  Printer,
  QrCode,
  Sparkles,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Drawer } from "@/components/ui/Drawer";
import { TextField, fieldControlClasses } from "@/components/ui/Field";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { SegmentedMeter } from "@/components/ui/SegmentedMeter";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { Switch } from "@/components/ui/Switch";
import { WorkspaceModulesPanel } from "@/components/ui/WorkspaceModulesPanel";
import { formatStaffLoginIdentifier } from "@/lib/domain/staff-display";
import {
  GuidedSeatSetup,
  type GuidedSeatNavState,
} from "@/components/setup/GuidedSeatSetup";
import {
  SeatMapCustomizer,
  type SeatMapCustomizerActions,
  type SeatMapCustomizerState,
} from "@/components/seats/SeatMapCustomizer";
import { ShiftsAndPlansCard } from "@/components/settings/ShiftsAndPlansCard";
import { renderQrSvg } from "@/lib/domain/qr-svg";
import {
  getSaasPlanByTier,
  getSignupSeatPresetUpperBound,
  isModuleIncludedInSubscription,
  type BillingCycle,
  type SaasAddonId,
  type TenantSubscriptionTier,
} from "@/lib/domain/subscription-plans";
import {
  DEFAULT_TENANT_MODULES,
  type TenantModulesConfig,
  type ToggleableModuleKey,
} from "@/lib/domain/workspace-modules";
import type { PaymentMethod, RoomLayout } from "@/types";

interface OnboardingSnapshot {
  shiftsEnabled?: boolean;
  modules?: TenantModulesConfig;
  subscription?: {
    tier: TenantSubscriptionTier;
    code: string;
    planName: string;
    billingCycle: BillingCycle;
    maxSeats: number;
    maxBranches: number;
    activeBranchesCount: number;
    activeSeatsCount: number;
    addons: SaasAddonId[];
  };
  onboarding?: {
    seatCountPreset?: string;
    branchCountPreset?: string;
    shiftPattern?: string;
    currentSystem?: string;
    launchStepsConfirmed?: {
      branchDetails?: boolean;
      shiftsAndFees?: boolean;
    };
    remindersConfiguredAt?: string;
    featuresReviewedAt?: string;
    gateQrOpenedAt?: string;
    launchCompletedAt?: string;
  } | null;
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
  { id: "features", title: "Features & modules", minutes: 1, required: false },
  { id: "reminders", title: "Reminders", minutes: 1, required: false },
  { id: "golive", title: "Go live", minutes: 1, required: false },
] as const;

function SetupWizardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    seats,
    shifts: ctxShifts,
    plans: ctxPlans,
    students: ctxStudents,
    branches,
    currentTenantId,
    tenantMeta,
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

  const [seatCustomizing, setSeatCustomizing] = useState(false);
  const [seatCustomizeFloor, setSeatCustomizeFloor] = useState<number>(1);
  const customizerActionsRef = useRef<SeatMapCustomizerActions | null>(null);
  const [customizerState, setCustomizerState] = useState<SeatMapCustomizerState>({
    isSaving: false,
    hasUnsavedChanges: false,
    selectedFloor: 1,
    deskCount: 0,
  });

  const goToStep = useCallback(
    (nextStep: number) => {
      const clamped = Math.max(0, Math.min(SETUP_STEPS.length - 1, nextStep));
      if (seatCustomizing && SETUP_STEPS[clamped]?.id !== "seats") {
        if (customizerState.hasUnsavedChanges) {
          customizerActionsRef.current?.cancel();
          return;
        }
        setSeatCustomizing(false);
      }
      setStep(clamped);
      setErrorMsg(null);
      if (typeof window !== "undefined") {
        const target = clamped === 0 ? "/setup" : `/setup?step=${clamped}`;
        window.history.replaceState(null, "", target);
      }
    },
    [seatCustomizing, customizerState.hasUnsavedChanges]
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyModuleKey, setBusyModuleKey] = useState<ToggleableModuleKey | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<OnboardingSnapshot | null>(null);

  // Editable state synced to DB
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [openingHours, setOpeningHours] = useState("06:00 AM - 11:00 PM");
  const [customOpeningHours, setCustomOpeningHours] = useState(false);
  const [upiId, setUpiId] = useState("");
  const [publicPublished, setPublicPublished] = useState(false);

  // Guided Seat Setup state for Step 2 (Rooms & seats)
  const [seatLayouts, setSeatLayouts] = useState<RoomLayout[]>([]);
  const [loadingLayouts, setLoadingLayouts] = useState(false);
  const [occupiedSeatCountsByRoom, setOccupiedSeatCountsByRoom] = useState<
    Record<string, number>
  >({});
  const seatNavActionsRef = useRef<{ back: () => void; next: () => void } | null>(null);
  const [seatNavState, setSeatNavState] = useState<GuidedSeatNavState>({
    subFlowActive: false,
    canGoPrev: false,
    isBuildAction: false,
    isSubmitting: false,
    buildDisabled: false,
  });
  const [featuresConfirmed, setFeaturesConfirmed] = useState(false);
  const [remindersConfirmed, setRemindersConfirmed] = useState(false);
  const [togglingPublicStatus, setTogglingPublicStatus] = useState(false);

  // Inline Quick Team Invite state for Step 5 (Your team)
  const [showInlineInvite, setShowInlineInvite] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [inviteContact, setInviteContact] = useState("");
  const [invitePassword, setInvitePassword] = useState("");
  const [showInvitePassword, setShowInvitePassword] = useState(false);
  const [inviteRole, setInviteRole] = useState<
    "FRONT_DESK_OPERATOR" | "LIBRARY_MANAGER"
  >("FRONT_DESK_OPERATOR");
  const [inviteBranchScope, setInviteBranchScope] = useState<string>("DEFAULT");
  const [invitingStaff, setInvitingStaff] = useState(false);
  const [issuedStaffCred, setIssuedStaffCred] = useState<{
    name: string;
    identifierLabel: "Mobile" | "Email";
    identifierValue: string;
    password: string;
    isCustom: boolean;
  } | null>(null);

  // Inline Quick Student Admission state for Step 6 (Your students)
  const [showQuickAddStudent, setShowQuickAddStudent] = useState(false);
  const [quickName, setQuickName] = useState("");
  const [quickPhone, setQuickPhone] = useState("");
  const [quickEmail, setQuickEmail] = useState("");
  const [quickPlanId, setQuickPlanId] = useState("");
  const [quickShiftId, setQuickShiftId] = useState("");
  const [quickSeatId, setQuickSeatId] = useState("");
  const [quickPayMethod, setQuickPayMethod] = useState<PaymentMethod>("CASH");
  const [admittingStudent, setAdmittingStudent] = useState(false);

  // Inline Reminders settings state for Step 7 (Reminders)
  const [morningSummaryEnabled, setMorningSummaryEnabled] = useState(true);
  const [reminderLeadDays, setReminderLeadDays] = useState<3 | 5 | 7>(3);
  const [savingReminders, setSavingReminders] = useState(false);

  // Inline Gate QR Poster Drawer state for Step 9 (Go live)
  const [showGateQrDrawer, setShowGateQrDrawer] = useState(false);
  const [gateQrTarget, setGateQrTarget] = useState<"SHOWCASE" | "ENQUIRE" | "STUDENT_APP">("SHOWCASE");
  const [gateQrSvg, setGateQrSvg] = useState("");

  const authReady = isAuthReady !== false;
  useRegisterMobileActions({ chromeMode: "fullscreen" }, []);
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
        const loadedHours =
          json.branchDefaults.openingHours || "06:00 AM - 11:00 PM";
        setOpeningHours(loadedHours);
        setCustomOpeningHours(
          loadedHours !== "06:00 AM - 11:00 PM" &&
            loadedHours !== "05:00 AM - 12:00 AM" &&
            loadedHours !== "24x7 Open"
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

  const loadSeatLayouts = useCallback(async () => {
    if (!authReady || !isOwnerOrAdmin) return;
    const branchId = snapshot?.branchDefaults?.id;
    const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : "";
    setLoadingLayouts(true);
    try {
      const res = await fetch(`/api/seats/layout${qs}`, {
        headers: { "x-tenant-id": currentTenantId, "x-user-role": currentRole },
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        layouts?: RoomLayout[];
        occupiedSeatCountsByRoom?: Record<string, number>;
      };
      setSeatLayouts(data.layouts ?? []);
      setOccupiedSeatCountsByRoom(data.occupiedSeatCountsByRoom ?? {});
    } catch {
      // Non-blocking fallback to empty blueprint
    } finally {
      setLoadingLayouts(false);
    }
  }, [authReady, isOwnerOrAdmin, snapshot?.branchDefaults?.id, currentTenantId, currentRole]);

  useEffect(() => {
    if (!authReady || !isOwnerOrAdmin) return;
    const currentId = SETUP_STEPS[step]?.id;
    if (currentId === "seats" || snapshot?.branchDefaults?.id) {
      void loadSeatLayouts();
    }
  }, [authReady, isOwnerOrAdmin, step, snapshot?.branchDefaults?.id, loadSeatLayouts]);

  useEffect(() => {
    if (!authReady || !isOwnerOrAdmin || SETUP_STEPS[step]?.id !== "reminders") return;
    fetch("/api/settings", {
      headers: { "x-tenant-id": currentTenantId, "x-user-role": currentRole },
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            tenant?: { focusRulesConfig?: { whatsappMorningSummaryEnabled?: boolean; expiringWindowDays?: number } };
            branch?: { expiringWindowDays?: number };
          } | null
        ) => {
          if (!data) return;
          const cfg = data.tenant?.focusRulesConfig;
          if (typeof cfg?.whatsappMorningSummaryEnabled === "boolean") {
            setMorningSummaryEnabled(cfg.whatsappMorningSummaryEnabled);
          }
          const days = cfg?.expiringWindowDays ?? data.branch?.expiringWindowDays;
          if (days === 3 || days === 5 || days === 7) {
            setReminderLeadDays(days);
          }
        }
      )
      .catch(() => {});
  }, [authReady, isOwnerOrAdmin, step, currentTenantId, currentRole]);

  const activeBranchSlug = snapshot?.branchDefaults?.publicSlug || "main";
  useEffect(() => {
    if (!showGateQrDrawer) {
      setGateQrSvg("");
      return;
    }
    const baseOrigin = typeof window !== "undefined" ? window.location.origin : "";
    const qrPath =
      gateQrTarget === "STUDENT_APP"
        ? `${baseOrigin}/student?source=qr_poster`
        : gateQrTarget === "ENQUIRE"
          ? `${baseOrigin}/b/${encodeURIComponent(activeBranchSlug)}/enquire?source=qr_gate`
          : `${baseOrigin}/b/${encodeURIComponent(activeBranchSlug)}?source=qr_poster`;
    let active = true;
    renderQrSvg(qrPath, { width: 220 })
      .then((svg) => {
        if (active) setGateQrSvg(svg);
      })
      .catch(() => {
        if (active) setGateQrSvg("");
      });
    return () => {
      active = false;
    };
  }, [showGateQrDrawer, gateQrTarget, activeBranchSlug]);

  const currentMeta = SETUP_STEPS[step];
  const branchName =
    snapshot?.tenantName || snapshot?.branchDefaults?.name || "Your library";
  const publicSlug = snapshot?.branchDefaults?.publicSlug || "main";
  const summaryShifts = snapshot?.summary?.shifts ?? [];
  const summaryPlans = snapshot?.summary?.plans ?? [];
  const effectiveBranchId =
    snapshot?.branchDefaults?.id ||
    branches.find((b) => b.isDefault)?.id ||
    branches[0]?.id ||
    "";
  const branchShifts = useMemo(
    () =>
      ctxShifts.filter(
        (s) =>
          s.isActive !== false &&
          (!effectiveBranchId || !s.branchId || s.branchId === effectiveBranchId)
      ),
    [ctxShifts, effectiveBranchId]
  );
  const branchPlans = useMemo(
    () =>
      ctxPlans.filter(
        (p) =>
          p.isActive !== false &&
          (!effectiveBranchId || !p.branchId || p.branchId === effectiveBranchId)
      ),
    [ctxPlans, effectiveBranchId]
  );
  const branchSeats = useMemo(
    () =>
      seats.filter(
        (s) =>
          s.isActive !== false &&
          (!effectiveBranchId || !s.branchId || s.branchId === effectiveBranchId)
      ),
    [seats, effectiveBranchId]
  );
  const vacantBranchSeats = useMemo(
    () => branchSeats.filter((s) => s.status === "AVAILABLE"),
    [branchSeats]
  );

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://app.studyspace.in";
  const publicUrl = `${origin}/b/${encodeURIComponent(publicSlug)}`;
  const studentPortalUrl = `${origin}/student`;

  const setupModules: TenantModulesConfig = snapshot?.modules
    ? { ...DEFAULT_TENANT_MODULES, ...snapshot.modules }
    : { ...DEFAULT_TENANT_MODULES, shifts: snapshot?.shiftsEnabled !== false };
  const shiftsEnabled = setupModules.shifts;
  const attendanceEnabled = setupModules.attendance;

  const resolvedPlanDef = getSaasPlanByTier(
    snapshot?.subscription?.tier ?? tenantMeta?.subscriptionPlan
  );
  const planInfo = snapshot?.subscription ?? {
    tier: resolvedPlanDef.tier,
    code: resolvedPlanDef.code,
    planName: resolvedPlanDef.name,
    billingCycle: "MONTHLY" as BillingCycle,
    maxSeats: resolvedPlanDef.maxSeats,
    maxBranches: resolvedPlanDef.maxBranches,
    activeBranchesCount: Math.max(
      1,
      branches.filter((b) => b.isActive !== false).length
    ),
    activeSeatsCount: seats.filter((s) => s.isActive !== false).length,
    addons: tenantMeta?.subscriptionAddons ?? [],
  };
  const attendanceIncluded = isModuleIncludedInSubscription({
    key: "attendance",
    tier: planInfo.tier,
    addons: planInfo.addons,
  }).included;
  const publicPageIncluded = isModuleIncludedInSubscription({
    key: "publicPage",
    tier: planInfo.tier,
    addons: planInfo.addons,
  }).included;
  const studentAppIncluded = isModuleIncludedInSubscription({
    key: "studentApp",
    tier: planInfo.tier,
    addons: planInfo.addons,
  }).included;
  const whatsappPackActive = planInfo.addons.includes("WHATSAPP_PACK");
  const registerMigrationActive = planInfo.addons.includes("REGISTER_MIGRATION");
  const signupSeatPresetUpper = getSignupSeatPresetUpperBound(
    snapshot?.onboarding?.seatCountPreset
  );
  const signupSeatsExceedPlan =
    signupSeatPresetUpper !== null && signupSeatPresetUpper > planInfo.maxSeats;
  const signupWantsMultiBranch =
    snapshot?.onboarding?.branchCountPreset === "2-3 Branches" ||
    snapshot?.onboarding?.branchCountPreset === "4+ Branches";

  const stepCompletedById = useMemo<
    Record<(typeof SETUP_STEPS)[number]["id"], boolean>
  >(() => {
    const seatCount = Math.max(snapshot?.summary?.seatCount ?? 0, branchSeats.length);
    const teamCount = snapshot?.summary?.teamCount ?? 0;
    const studentsCount = snapshot?.summary?.studentsCount ?? 0;
    return {
      branch: Boolean(
        snapshot?.onboarding?.launchStepsConfirmed?.branchDetails ||
          (address.trim().length >= 4 && phone.replace(/\D/g, "").length >= 10)
      ),
      seats: seatCount > 0,
      plans:
        (!shiftsEnabled || summaryShifts.length > 0 || branchShifts.length > 0) &&
        (summaryPlans.length > 0 || branchPlans.length > 0),
      payments: Boolean(upiId.trim()),
      team: teamCount > 1,
      students: studentsCount > 0,
      features: Boolean(snapshot?.onboarding?.featuresReviewedAt || featuresConfirmed),
      reminders: Boolean(snapshot?.onboarding?.remindersConfiguredAt || remindersConfirmed),
      golive: publicPageIncluded
        ? publicPublished
        : Boolean(snapshot?.onboarding?.launchCompletedAt && seatCount > 0),
    };
  }, [
    snapshot?.onboarding?.launchStepsConfirmed?.branchDetails,
    snapshot?.onboarding?.featuresReviewedAt,
    snapshot?.onboarding?.remindersConfiguredAt,
    snapshot?.onboarding?.launchCompletedAt,
    address,
    phone,
    snapshot?.summary?.seatCount,
    snapshot?.summary?.teamCount,
    snapshot?.summary?.studentsCount,
    branchSeats.length,
    shiftsEnabled,
    summaryShifts.length,
    branchShifts.length,
    summaryPlans.length,
    branchPlans.length,
    upiId,
    featuresConfirmed,
    remindersConfirmed,
    publicPageIncluded,
    publicPublished,
  ]);

  if (!authReady) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-8 space-y-4 animate-pulse">
        <div className="h-8 w-48 bg-sunken rounded-control" />
        <div className="h-64 bg-surface border border-line rounded-card" />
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
    const stepId = currentMeta.id;
    if (stepId === "branch") {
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
    } else if (stepId === "seats") {
      const hasSeats =
        branchSeats.length > 0 || (snapshot?.summary?.seatCount ?? 0) > 0;
      if (!hasSeats) {
        setErrorMsg(
          "Configure at least one room with seats, or click Skip step to set up seats later."
        );
        return;
      }
    } else if (stepId === "plans") {
      const hasPlans = branchPlans.length > 0 || summaryPlans.length > 0;
      if (!hasPlans) {
        setErrorMsg("Create at least one membership plan before continuing.");
        return;
      }
      const hasShifts = branchShifts.length > 0 || summaryShifts.length > 0;
      if (shiftsEnabled && !hasShifts) {
        setErrorMsg(
          "Add at least one active shift schedule, or turn off Shift-based seating."
        );
        return;
      }
      const ok = await patchOnboarding({ confirmShiftsAndFees: true });
      if (!ok) return;
    } else if (stepId === "payments") {
      const clean = upiId.trim();
      if (clean && !/^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/.test(clean)) {
        setErrorMsg("Enter a valid UPI ID (e.g. mylibrary@okicici).");
        return;
      }
      const savedUpi = (snapshot?.paymentUpiId || "").trim();
      if (clean !== savedUpi) {
        const ok = await patchOnboarding({ upiId: clean });
        if (!ok) return;
      }
    } else if (stepId === "features") {
      setFeaturesConfirmed(true);
      await patchOnboarding({ markFeaturesReviewed: true });
    } else if (stepId === "reminders") {
      setRemindersConfirmed(true);
      await patchOnboarding({ markRemindersConfigured: true });
    } else if (stepId === "golive") {
      if (publicPageIncluded) {
        await patchOnboarding({
          publicStatus: publicPublished ? "PUBLISHED" : "DRAFT",
        });
      }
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

  const handleToggleModule = async (
    key: ToggleableModuleKey,
    nextEnabled: boolean,
    label: string
  ) => {
    setBusyModuleKey(key);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/onboarding/state", {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          modules: { [key]: nextEnabled },
          markFeaturesReviewed: true,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        modules?: TenantModulesConfig;
        shiftsEnabled?: boolean;
      };
      if (!res.ok) {
        setErrorMsg(json.error || `Could not update ${label}.`);
        return;
      }
      setFeaturesConfirmed(true);
      if (json.modules) {
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                modules: json.modules,
                shiftsEnabled: json.shiftsEnabled ?? json.modules?.shifts,
              }
            : prev
        );
        if (key === "shifts") {
          void loadSnapshot();
        }
      } else {
        await loadSnapshot();
      }
      void retryHydration();
      showToast(
        nextEnabled ? `${label} turned on.` : `${label} turned off.`,
        "success"
      );
    } catch {
      setErrorMsg("Network error while updating workspace module setting.");
    } finally {
      setBusyModuleKey(null);
    }
  };

  const handleSaveReminderSettings = async (updates: {
    whatsappMorningSummaryEnabled?: boolean;
    expiringWindowDays?: 3 | 5 | 7;
  }) => {
    setSavingReminders(true);
    setErrorMsg(null);
    try {
      const nextMorning =
        updates.whatsappMorningSummaryEnabled ?? morningSummaryEnabled;
      const nextDays = updates.expiringWindowDays ?? reminderLeadDays;
      const res = await fetch("/api/settings", {
        method: "POST",
        headers,
        body: JSON.stringify({
          expiringWindowDays: nextDays,
          focusRulesConfig: {
            whatsappMorningSummaryEnabled: nextMorning,
            expiringWindowDays: nextDays,
          },
        }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(j.error || "Could not save reminder settings.");
        return;
      }
      setMorningSummaryEnabled(nextMorning);
      setReminderLeadDays(nextDays);
      setRemindersConfirmed(true);
      await patchOnboarding({ markRemindersConfigured: true });
      showToast("Reminder preferences saved.", "success");
    } catch {
      setErrorMsg("Network error while updating reminder preferences.");
    } finally {
      setSavingReminders(false);
    }
  };

  const handleInlineInviteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = inviteName.trim();
    const cleanContact = inviteContact.trim();
    if (cleanName.length < 2) {
      setErrorMsg("Enter the staff member's full name.");
      return;
    }
    const isEmail = cleanContact.includes("@");
    const digits = cleanContact.replace(/\D/g, "");
    if (!isEmail && digits.length < 10) {
      setErrorMsg("Enter a valid email address or 10-digit mobile number.");
      return;
    }

    const cleanPassword = invitePassword.trim();
    if (cleanPassword.length > 0 && cleanPassword.length < 8) {
      setErrorMsg("Initial password must be at least 8 characters.");
      return;
    }

    const useAllBranches =
      planInfo.maxBranches > 1 && inviteBranchScope === "ALL";
    const resolvedBranchId = useAllBranches
      ? null
      : inviteBranchScope !== "DEFAULT" && inviteBranchScope !== "ALL"
      ? inviteBranchScope
      : effectiveBranchId || null;

    setInvitingStaff(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/staff", {
        method: "POST",
        headers,
        body: JSON.stringify({
          fullName: cleanName,
          email: isEmail ? cleanContact : undefined,
          phone: !isEmail ? digits : undefined,
          password: cleanPassword || undefined,
          role: inviteRole,
          defaultBranchId: resolvedBranchId,
          branchAccessMode: useAllBranches ? "MULTI_BRANCH" : "LOCKED",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        temporaryPassword?: string;
        user?: { fullName?: string; email?: string; phone?: string | null };
      };
      if (!res.ok || !json.success) {
        setErrorMsg(json.error || "Could not invite staff member.");
        return;
      }
      const contact = formatStaffLoginIdentifier(
        json.user?.email || cleanContact,
        json.user?.phone || (!isEmail ? digits : null)
      );
      setIssuedStaffCred({
        name: json.user?.fullName || cleanName,
        identifierLabel: contact.label,
        identifierValue: contact.value,
        password: json.temporaryPassword || cleanPassword,
        isCustom: Boolean(cleanPassword),
      });
      setInviteName("");
      setInviteContact("");
      setInvitePassword("");
      setShowInlineInvite(false);
      await loadSnapshot();
      showToast(`${cleanName} added to your team.`, "success");
    } catch {
      setErrorMsg("Network error while inviting staff.");
    } finally {
      setInvitingStaff(false);
    }
  };

  const handleQuickAdmitStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedPlanId = quickPlanId || branchPlans[0]?.id || "";
    const resolvedShiftId = quickShiftId || branchShifts[0]?.id || "";
    const resolvedSeatId = quickSeatId || vacantBranchSeats[0]?.id || "";
    if (quickName.trim().length < 2) {
      setErrorMsg("Enter the student's full name.");
      return;
    }
    if (quickPhone.replace(/\D/g, "").length < 10) {
      setErrorMsg("Enter a valid 10-digit mobile number.");
      return;
    }
    if (!quickEmail.trim().includes("@")) {
      setErrorMsg("Enter a valid email address for receipt delivery.");
      return;
    }
    if (!resolvedPlanId || !resolvedSeatId || (shiftsEnabled && !resolvedShiftId)) {
      setErrorMsg("Configure seats and fee plans first before admitting a student.");
      return;
    }

    setAdmittingStudent(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admissions", {
        method: "POST",
        headers,
        body: JSON.stringify({
          fullName: quickName.trim(),
          phone: quickPhone.replace(/\D/g, ""),
          email: quickEmail.trim(),
          planId: resolvedPlanId,
          ...(shiftsEnabled ? { shiftId: resolvedShiftId } : {}),
          seatId: resolvedSeatId,
          paymentMethod: quickPayMethod,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(json.error || "Could not admit student.");
        return;
      }
      setQuickName("");
      setQuickPhone("");
      setQuickEmail("");
      setShowQuickAddStudent(false);
      await Promise.all([loadSnapshot(), retryHydration()]);
      showToast("First student admitted and seat assigned.", "success");
    } catch {
      setErrorMsg("Network error while admitting student.");
    } finally {
      setAdmittingStudent(false);
    }
  };

  const firstSamplePlan = branchPlans[0] ?? summaryPlans[0];
  const samplePlanLabel =
    firstSamplePlan?.name ||
    (shiftsEnabled ? "Morning Shift Monthly" : "All-Day Monthly Pass");
  const samplePlanPriceAmount =
    branchPlans[0]?.basePrice ?? summaryPlans[0]?.price ?? 1200;
  const samplePlanPriceLabel = `₹${Number(samplePlanPriceAmount || 1200).toLocaleString("en-IN")}`;
  const sampleReminderPassLabel =
    firstSamplePlan?.name || (shiftsEnabled ? "Morning pass" : "Monthly pass");

  const isWideWizardStep =
    currentMeta.id === "plans" || currentMeta.id === "seats";
  const isCustomizeWideStep = currentMeta.id === "seats" && seatCustomizing;
  const contentWidthClass = isCustomizeWideStep
    ? "max-w-6xl"
    : isWideWizardStep
    ? "max-w-4xl"
    : "max-w-2xl";

  return (
    <div className="min-h-dvh flex flex-col min-w-0 bg-page">
      {/* Minimal Fullscreen Header: brand on left, Go to dashboard link on right */}
      <header className="no-print min-h-12 sm:min-h-14 pt-[env(safe-area-inset-top)] bg-surface border-b border-line sticky top-0 z-30 px-3.5 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-control bg-brand text-white flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <span className="font-display font-bold text-sm tracking-tight text-ink truncate">
            StudySpace OS
          </span>
        </div>
        <Link
          href="/dashboard"
          className={buttonClasses({
            variant: "link",
            size: "sm",
            className: "shrink-0 whitespace-nowrap !px-1",
          })}
        >
          <span>Go to dashboard</span>
          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
        </Link>
      </header>

      <div className="no-print flex-1 w-full min-w-0">
        <div
          className={`${contentWidthClass} mx-auto px-3.5 sm:px-6 pt-4 sm:pt-5 ${
            currentMeta.id === "seats"
              ? "pb-6 sm:pb-8 space-y-3"
              : "pb-8 sm:pb-10 space-y-4"
          }`}
        >
          {!isCustomizeWideStep && (
            <>
              <h1 className="font-display text-page-title font-bold tracking-tight text-ink">
                Set up your library
              </h1>

              <SegmentedMeter
                value={step + 1}
                max={SETUP_STEPS.length}
                segments={SETUP_STEPS.length}
                tone="accent"
                heightClass="h-1"
              />

              {/* Horizontal Stepper Rail: shown across mobile, tablet & desktop */}
              <div
                ref={stepRailRef}
                role="tablist"
                aria-label="Setup steps"
                className="flex py-0.5 items-center gap-1.5 overflow-x-auto scroll-x [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
              >
                {SETUP_STEPS.map((item, idx) => {
                  const active = idx === step;
                  const done = Boolean(stepCompletedById[item.id]);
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
            </>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-control bg-bad-bg border border-bad/30 text-secondary font-medium text-bad"
            >
              {errorMsg}
            </div>
          )}

          {/* Open Two-Surface Step Body (avoids double-nested cards on mobile & desktop) */}
          <div className={currentMeta.id === "seats" ? "space-y-3" : "space-y-4"}>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-wizard font-extrabold tracking-tight text-ink min-w-0">
                  {isCustomizeWideStep
                    ? "Edit Map"
                    : currentMeta.id === "plans" && !shiftsEnabled
                    ? "Fee plans"
                    : currentMeta.title}
                </h2>
                {!isCustomizeWideStep && (
                  <div className="shrink-0">
                    {currentMeta.required ? (
                      <Badge variant="occupied">Essential</Badge>
                    ) : (
                      <Badge variant="neutral">Optional</Badge>
                    )}
                  </div>
                )}
              </div>
              <p className="text-secondary text-ink-2">
                {currentMeta.id === "branch" && "Appears on fee receipts and your library website."}
                {currentMeta.id === "features" && "Turn on only the features your library uses. Changes apply immediately and can be updated anytime in Settings."}
                {currentMeta.id === "seats" &&
                  (seatCustomizing
                    ? "Edit floors, rooms, aisles, doors, desks, or individual seats directly."
                    : "Configure floors, silent cabins, and seating capacity.")}
                {currentMeta.id === "plans" &&
                  (shiftsEnabled
                    ? "Configure seating shifts and membership fee plans."
                    : "Configure all-day membership fee plans.")}
                {currentMeta.id === "payments" && "Student fees settle straight to your own UPI ID and cash drawer."}
                {currentMeta.id === "team" && "Give managers or front-desk operators branch-scoped logins."}
                {currentMeta.id === "students" && "Add your first member, import from Excel, or explore sample data."}
                {currentMeta.id === "reminders" && "Automate due reminders with 9 pm to 8 am quiet hours built in."}
                {currentMeta.id === "golive" && "Share your Gate QR poster, student app, and library website."}
              </p>
            </div>

        {loading && !snapshot ? (
          <div className="h-44 rounded-control bg-sunken animate-pulse" />
        ) : (
          <>
            {/* STEP 1: Library & Branch */}
            {currentMeta.id === "branch" && (
              <div className="space-y-4">
                <TextField
                  id="setup-addr"
                  label="Street Address & Landmark"
                  required
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="2nd floor, Pusa Road, Karol Bagh"
                />

                <TextField
                  id="setup-phone"
                  label="Desk Phone / WhatsApp"
                  required
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210"
                  className="tabular-nums"
                />

                <div>
                  <span className="block text-secondary font-medium text-ink-2 mb-1.5">
                    Opening hours
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {[
                      "06:00 AM - 11:00 PM",
                      "05:00 AM - 12:00 AM",
                      "24x7 Open",
                    ].map((opt) => {
                      const active = !customOpeningHours && openingHours === opt;
                      return (
                        <Chip
                          key={opt}
                          interactive
                          tone={active ? "selected" : "neutral"}
                          ariaPressed={active}
                          onClick={() => {
                            setCustomOpeningHours(false);
                            setOpeningHours(opt);
                          }}
                        >
                          {opt}
                        </Chip>
                      );
                    })}
                    <Chip
                      interactive
                      tone={customOpeningHours ? "selected" : "neutral"}
                      ariaPressed={customOpeningHours}
                      onClick={() => setCustomOpeningHours(true)}
                    >
                      Custom
                    </Chip>
                  </div>
                  {customOpeningHours && (
                    <div className="mt-2.5">
                      <label htmlFor="setup-custom-hours" className="sr-only">
                        Custom opening hours
                      </label>
                      <input
                        id="setup-custom-hours"
                        type="text"
                        value={openingHours}
                        onChange={(e) => setOpeningHours(e.target.value)}
                        placeholder="e.g. 07:00 AM - 10:00 PM"
                        className={fieldControlClasses()}
                      />
                    </div>
                  )}
                </div>

                {/* Live Receipt Preview */}
                <div className="p-4 rounded-card bg-surface border border-line space-y-2">
                  <span className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                    Receipt preview
                  </span>
                  <div className="p-3.5 rounded-control border border-dashed border-line-strong bg-sunken text-center space-y-0.5">
                    <p className="text-sm font-semibold text-fg">{branchName}</p>
                    <p className="text-caption text-fg-3">
                      {address.trim() || "Branch address appears here"}
                    </p>
                    <p className="text-caption text-fg-2 pt-1 tabular-nums">
                      <span className="font-mono">R-0001</span> | {samplePlanLabel} | {samplePlanPriceLabel}
                    </p>
                  </div>
                </div>

                {planInfo.maxBranches > 1 ? (
                  <div className="p-3.5 rounded-card bg-surface border border-line flex flex-wrap items-center justify-between gap-2 text-caption">
                    <span className="text-fg-2 tabular-nums">
                      <span className="font-semibold text-fg">{planInfo.planName} plan:</span>{" "}
                      {planInfo.activeBranchesCount} of {planInfo.maxBranches} branches active.
                    </span>
                    <Link
                      href="/settings?section=branches"
                      className={buttonClasses({ variant: "link", size: "sm", className: "!px-0 shrink-0" })}
                    >
                      Manage branches
                    </Link>
                  </div>
                ) : (
                  signupWantsMultiBranch && (
                    <div className="p-3.5 rounded-card bg-warn-bg border border-warn/30 flex flex-wrap items-center justify-between gap-2 text-caption">
                      <span className="text-fg">
                        Your {planInfo.planName} plan includes 1 branch. Upgrade to Scale to manage up to 5 branches.
                      </span>
                      <Link
                        href="/subscription"
                        className={buttonClasses({ variant: "link", size: "sm", className: "!px-0 shrink-0" })}
                      >
                        Upgrade plan
                      </Link>
                    </div>
                  )
                )}
              </div>
            )}

            {/* STEP 2: Rooms & Seats */}
            {currentMeta.id === "seats" && (
              <div className="space-y-3">
                {(signupSeatsExceedPlan || planInfo.activeSeatsCount >= planInfo.maxSeats) && (
                  <div className="p-3.5 rounded-card bg-warn-bg border border-warn/30 flex flex-wrap items-center justify-between gap-2 text-caption">
                    <span className="text-fg tabular-nums">
                      {planInfo.planName} plan supports up to {planInfo.maxSeats} seats
                      {signupSeatsExceedPlan && snapshot?.onboarding?.seatCountPreset
                        ? ` (you selected ${snapshot.onboarding.seatCountPreset} seats during signup)`
                        : ""}.
                    </span>
                    <Link
                      href="/subscription"
                      className={buttonClasses({ variant: "link", size: "sm", className: "!px-0 shrink-0" })}
                    >
                      Upgrade capacity
                    </Link>
                  </div>
                )}

                {seatCustomizing ? (
                  <SeatMapCustomizer
                    embedded
                    tenantId={currentTenantId}
                    branchId={effectiveBranchId}
                    currentRole={currentRole}
                    layouts={seatLayouts}
                    seats={branchSeats}
                    selectedFloor={seatCustomizeFloor}
                    onSelectedFloorChange={setSeatCustomizeFloor}
                    maxSeats={planInfo.maxSeats}
                    planName={planInfo.planName}
                    otherBranchesSeatCount={Math.max(
                      0,
                      planInfo.activeSeatsCount - (snapshot?.summary?.seatCount ?? 0)
                    )}
                    actionsRef={customizerActionsRef}
                    onStateChange={setCustomizerState}
                    onRefreshLayouts={async () => {
                      await Promise.all([
                        loadSnapshot(),
                        loadSeatLayouts(),
                        retryHydration(),
                      ]);
                    }}
                    onClose={() => setSeatCustomizing(false)}
                    showToast={showToast}
                  />
                ) : (
                  <GuidedSeatSetup
                    embedded
                    hideInternalNavigator
                    navActionsRef={seatNavActionsRef}
                    onSubFlowNavStateChange={setSeatNavState}
                    initialPreviewFloor={seatCustomizeFloor}
                    onOpenCustomizeMap={(fl) => {
                      setSeatCustomizeFloor(fl || 1);
                      setSeatCustomizing(true);
                    }}
                    tenantId={currentTenantId}
                    branchId={
                      snapshot?.branchDefaults?.id ||
                      branches.find((b) => b.isDefault)?.id ||
                      branches[0]?.id ||
                      ""
                    }
                    branchName={snapshot?.branchDefaults?.name || branchName}
                    existingLayouts={seatLayouts}
                    existingSeats={seats.filter(
                      (s) =>
                        s.isActive !== false &&
                        (!snapshot?.branchDefaults?.id ||
                          !s.branchId ||
                          s.branchId === snapshot.branchDefaults.id)
                    )}
                    occupiedSeatCountsByRoom={occupiedSeatCountsByRoom}
                    isLoadingMap={loadingLayouts}
                    maxSeats={planInfo.maxSeats}
                    planName={planInfo.planName}
                    otherBranchesSeatCount={Math.max(
                      0,
                      planInfo.activeSeatsCount - (snapshot?.summary?.seatCount ?? 0)
                    )}
                    onBackStep={() => goToStep(step - 1)}
                    onSkipStep={() => goToStep(step + 1)}
                    onPreviewSeatClick={(seat) => {
                      showToast(
                        `${seat.seatCode} (${seat.type === "ROTATIONAL" ? "Rotational" : "Reserved"}) — Use Edit Map or Reconfigure to edit.`,
                        "info"
                      );
                    }}
                    onBuilt={async (res) => {
                      await Promise.all([
                        loadSnapshot(),
                        loadSeatLayouts(),
                        retryHydration(),
                      ]);
                      showToast(
                        `Seat map ready (${res.seatsCount} seats across ${res.floors.length} floor${
                          res.floors.length === 1 ? "" : "s"
                        }).`,
                        "success"
                      );
                    }}
                  />
                )}
              </div>
            )}

            {/* STEP 3: Shifts & Plans (Full inline manager) */}
            {currentMeta.id === "plans" && (
              <ShiftsAndPlansCard
                embedded
                shifts={branchShifts.length > 0 ? branchShifts : ctxShifts}
                shiftsEnabled={shiftsEnabled}
                plans={branchPlans.length > 0 ? branchPlans : ctxPlans}
                branches={branches}
                students={ctxStudents}
                canModifySettings={isOwnerOrAdmin}
                canManagePlans={isOwnerOrAdmin}
                currentTenantId={currentTenantId}
                currentRole={currentRole}
                onRefresh={async () => {
                  await Promise.all([loadSnapshot(), retryHydration()]);
                }}
                showToast={showToast}
              />
            )}

            {/* STEP 4: Getting Paid */}
            {currentMeta.id === "payments" && (
              <div className="space-y-4">
                <TextField
                  id="setup-upi"
                  label="Library UPI ID"
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="e.g. pragya@okicici"
                  hint="Exact-amount fee QRs settle directly to this ID with zero commission."
                  className="font-mono"
                />

                <div className="p-4 rounded-card bg-surface border border-line space-y-2">
                  <span className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                    What the student sees
                  </span>
                  <div className="p-3.5 rounded-control border border-dashed border-line-strong bg-sunken text-center space-y-1">
                    <p className="text-sm font-semibold text-fg">{branchName}</p>
                    <p className="text-caption text-fg-3">
                      <span className="font-mono">R-0001</span> | {samplePlanLabel}
                    </p>
                    <p className="text-figure-lg font-semibold text-fg tabular-nums pt-1">
                      {samplePlanPriceLabel}
                    </p>
                    <p className="text-caption text-accent break-all">
                      Payable via UPI to {upiId.trim() || "your UPI ID"}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 5: Your Team */}
            {currentMeta.id === "team" && (
              <div className="space-y-4">
                <div className="p-4 rounded-card bg-surface border border-line flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-sunken border border-line flex items-center justify-center text-accent shrink-0">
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
                  <Button
                    type="button"
                    variant={showInlineInvite ? "secondary" : "primary"}
                    size="md"
                    onClick={() => {
                      setErrorMsg(null);
                      setShowInlineInvite((v) => !v);
                    }}
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{showInlineInvite ? "Hide invite form" : "Invite staff"}</span>
                  </Button>
                </div>

                {showInlineInvite && (
                  <form
                    onSubmit={handleInlineInviteStaff}
                    className="p-4 rounded-card border border-line bg-surface space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        required
                        aria-label="Staff full name"
                        value={inviteName}
                        onChange={(e) => setInviteName(e.target.value)}
                        placeholder="Staff full name"
                        className={fieldControlClasses()}
                      />
                      <input
                        type="text"
                        required
                        aria-label="Staff email or 10-digit mobile"
                        value={inviteContact}
                        onChange={(e) => setInviteContact(e.target.value)}
                        placeholder="Email or 10-digit mobile"
                        className={fieldControlClasses()}
                      />
                      <div className="relative">
                        <input
                          type={showInvitePassword ? "text" : "password"}
                          minLength={8}
                          aria-label="Initial password (optional)"
                          value={invitePassword}
                          onChange={(e) => setInvitePassword(e.target.value)}
                          placeholder="Initial password (optional)"
                          className={fieldControlClasses({ className: "pr-10" })}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={showInvitePassword ? "Hide initial password" : "Show initial password"}
                          onClick={() => setShowInvitePassword((v) => !v)}
                          className="!absolute !right-1 !top-1/2 !-translate-y-1/2 !w-9 !h-9 !min-h-9"
                        >
                          {showInvitePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-0.5">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0 flex-1">
                        <SegmentedControl<"FRONT_DESK_OPERATOR" | "LIBRARY_MANAGER">
                          ariaLabel="Staff role"
                          fullWidthOnMobile
                          value={inviteRole}
                          onChange={setInviteRole}
                          options={[
                            { value: "FRONT_DESK_OPERATOR", label: "Front-Desk" },
                            { value: "LIBRARY_MANAGER", label: "Manager" },
                          ]}
                        />
                        {planInfo.maxBranches > 1 && branches.length > 1 && (
                          <SelectDropdown
                            fullWidth
                            containerClassName="sm:max-w-[240px]"
                            aria-label="Branch scope"
                            value={inviteBranchScope}
                            onChange={(e) => setInviteBranchScope(e.target.value)}
                          >
                            <option value="DEFAULT">
                              {snapshot?.branchDefaults?.name || "Main Branch"} (Locked)
                            </option>
                            {branches
                              .filter(
                                (b) =>
                                  b.isActive !== false &&
                                  b.id !== snapshot?.branchDefaults?.id
                              )
                              .map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.name} (Locked)
                                </option>
                              ))}
                            <option value="ALL">All branches</option>
                          </SelectDropdown>
                        )}
                      </div>

                      <Button type="submit" size="sm" loading={invitingStaff} className="w-full sm:w-auto shrink-0">
                        <span>Send invite</span>
                      </Button>
                    </div>
                  </form>
                )}

                {issuedStaffCred && (
                  <div className="p-3.5 rounded-card bg-ok-tint border border-line flex flex-wrap items-center justify-between gap-2 text-caption">
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold text-fg">
                        Login ready for {issuedStaffCred.name}
                      </p>
                      <p className="text-fg-2 font-mono break-all">
                        {issuedStaffCred.identifierLabel}: {issuedStaffCred.identifierValue}
                        {issuedStaffCred.password
                          ? ` | ${issuedStaffCred.isCustom ? "Initial" : "Temp"} Password: ${issuedStaffCred.password}`
                          : ""}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const text = issuedStaffCred.password
                          ? `${issuedStaffCred.identifierLabel}: ${issuedStaffCred.identifierValue}\n${issuedStaffCred.isCustom ? "Initial" : "Temporary"} password: ${issuedStaffCred.password}`
                          : issuedStaffCred.identifierValue;
                        void navigator.clipboard?.writeText(text);
                        showToast("Staff login details copied.", "success");
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy login</span>
                    </Button>
                  </div>
                )}

                <div className="flex justify-end">
                  <Link
                    href="/settings?section=team"
                    className={buttonClasses({
                      variant: "link",
                      size: "sm",
                      className: "!px-0 text-fg-3 hover:text-accent",
                    })}
                  >
                    Manage roles &amp; permissions in Settings
                  </Link>
                </div>
              </div>
            )}

            {/* STEP 6: Your Students (Inline Quick Admit + Excel Import + Sample) */}
            {currentMeta.id === "students" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={() => setShowQuickAddStudent((v) => !v)}
                    className="!h-auto !p-4 !rounded-card !border !border-line hover:!border-accent !bg-surface !flex-col !items-start !justify-start !gap-1.5 !text-left"
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold text-fg">
                      <UserPlus className="w-4 h-4 text-accent" />
                      <span>
                        {showQuickAddStudent ? "Hide quick admission" : "Add first student here"}
                      </span>
                    </span>
                    <span className="text-caption text-fg-3 font-normal whitespace-normal">
                      Assign a seat, plan, and issue a receipt right inside setup.
                    </span>
                  </Button>

                  <Link
                    href="/students?import=1&from=setup"
                    className="p-4 rounded-card border border-line hover:border-accent bg-surface space-y-1.5 transition-colors"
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

                {showQuickAddStudent && (
                  <form
                    onSubmit={handleQuickAdmitStudent}
                    className="p-4 rounded-card border border-line bg-surface space-y-3"
                  >
                    {branchPlans.length === 0 || vacantBranchSeats.length === 0 ? (
                      <div className="space-y-2.5 text-caption text-fg-2">
                        <p>
                          Set up at least one seat and one fee plan before admitting a student.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {branchSeats.length === 0 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => goToStep(1)}
                            >
                              Go to Rooms &amp; seats
                            </Button>
                          )}
                          {branchPlans.length === 0 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => goToStep(2)}
                            >
                              Go to Fee plans
                            </Button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label htmlFor="setup-quick-name" className="sr-only">
                              Student full name
                            </label>
                            <input
                              id="setup-quick-name"
                              type="text"
                              required
                              aria-label="Student full name"
                              value={quickName}
                              onChange={(e) => setQuickName(e.target.value)}
                              placeholder="Student full name"
                              className={fieldControlClasses()}
                            />
                          </div>
                          <div>
                            <label htmlFor="setup-quick-phone" className="sr-only">
                              10-digit mobile
                            </label>
                            <input
                              id="setup-quick-phone"
                              type="tel"
                              inputMode="numeric"
                              required
                              aria-label="10-digit mobile"
                              value={quickPhone}
                              onChange={(e) => setQuickPhone(e.target.value)}
                              placeholder="10-digit mobile"
                              className={fieldControlClasses({ className: "tabular-nums" })}
                            />
                          </div>
                          <div>
                            <label htmlFor="setup-quick-email" className="sr-only">
                              Email for receipt
                            </label>
                            <input
                              id="setup-quick-email"
                              type="email"
                              required
                              aria-label="Email for receipt"
                              value={quickEmail}
                              onChange={(e) => setQuickEmail(e.target.value)}
                              placeholder="Email for receipt"
                              className={fieldControlClasses()}
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <SelectDropdown
                            fullWidth
                            aria-label="Membership plan"
                            value={quickPlanId || branchPlans[0]?.id || ""}
                            onChange={(e) => setQuickPlanId(e.target.value)}
                          >
                            {branchPlans.map((pl) => (
                              <option key={pl.id} value={pl.id}>
                                {pl.name} (₹{pl.basePrice})
                              </option>
                            ))}
                          </SelectDropdown>
                          {shiftsEnabled && (
                            <SelectDropdown
                              fullWidth
                              aria-label="Shift"
                              value={quickShiftId || branchShifts[0]?.id || ""}
                              onChange={(e) => setQuickShiftId(e.target.value)}
                            >
                              {branchShifts.map((sh) => (
                                <option key={sh.id} value={sh.id}>
                                  {sh.name}
                                </option>
                              ))}
                            </SelectDropdown>
                          )}
                          <SelectDropdown
                            fullWidth
                            aria-label="Seat"
                            value={quickSeatId || vacantBranchSeats[0]?.id || ""}
                            onChange={(e) => setQuickSeatId(e.target.value)}
                          >
                            {vacantBranchSeats.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.seatCode} (Floor {st.floor})
                              </option>
                            ))}
                          </SelectDropdown>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-1">
                          <SegmentedControl<PaymentMethod>
                            ariaLabel="Payment mode"
                            fullWidthOnMobile
                            value={quickPayMethod}
                            onChange={setQuickPayMethod}
                            options={[
                              { value: "CASH", label: "Cash" },
                              { value: "UPI", label: "UPI" },
                              { value: "CARD", label: "Card" },
                            ]}
                          />
                          <Button type="submit" size="sm" loading={admittingStudent} className="w-full sm:w-auto shrink-0">
                            <span>Admit Student</span>
                          </Button>
                        </div>
                      </>
                    )}
                  </form>
                )}

                <div className="p-3.5 rounded-card bg-surface border border-line flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-caption text-fg-2">
                    <Database className="w-4 h-4 text-accent shrink-0" />
                    <span>
                      {(snapshot?.summary?.studentsCount ?? 0) > 0
                        ? `${snapshot?.summary?.studentsCount} students active in this library`
                        : "Want to test workflows safely first?"}
                    </span>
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

                {registerMigrationActive && (
                  <div className="p-3 rounded-card bg-ok-tint border border-line flex items-center justify-between gap-2 text-caption">
                    <span className="text-fg font-medium">
                      Assisted Register Migration add-on is active for your workspace.
                    </span>
                    <Badge variant="active">Included</Badge>
                  </div>
                )}
              </div>
            )}

            {/* STEP 7: Features & Modules */}
            {currentMeta.id === "features" && (
              <WorkspaceModulesPanel
                modules={setupModules}
                subscriptionTier={planInfo.tier}
                addons={planInfo.addons}
                busyKey={busyModuleKey}
                excludeKeys={["shifts"]}
                embedded
                onToggle={handleToggleModule}
              />
            )}

            {/* STEP 8: Reminders (In-place config + dynamic preview) */}
            {currentMeta.id === "reminders" && (
              <div className="space-y-4">
                <div className="rounded-card border border-line bg-surface px-4 py-3">
                  <Switch
                    checked={morningSummaryEnabled}
                    loading={savingReminders}
                    disabled={savingReminders}
                    label="Automated renewal & due reminders"
                    description="Send morning fee and expiry reminders with 9 pm to 8 am quiet hours built in."
                    onChange={(next) =>
                      void handleSaveReminderSettings({
                        whatsappMorningSummaryEnabled: next,
                      })
                    }
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <p className="text-sm font-semibold text-fg">
                      Remind before pass expiry
                    </p>
                    <p className="text-caption text-fg-3">
                      Controls when expiring passes highlight and queue reminders.
                    </p>
                  </div>
                  <SegmentedControl<3 | 5 | 7>
                    ariaLabel="Reminder lead days"
                    value={reminderLeadDays}
                    disabled={savingReminders}
                    onChange={(nextDays) =>
                      void handleSaveReminderSettings({
                        expiringWindowDays: nextDays,
                      })
                    }
                    options={[
                      { value: 3, label: "3 days" },
                      { value: 5, label: "5 days" },
                      { value: 7, label: "7 days" },
                    ]}
                  />
                </div>

                <div className="p-4 rounded-card bg-surface border border-line space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                      <MessageSquare className="w-3.5 h-3.5 text-accent" />
                      <span>Sample WhatsApp renewal nudge</span>
                    </div>
                    {whatsappPackActive ? (
                      <Badge variant="active">WhatsApp Pack active</Badge>
                    ) : (
                      <Link
                        href="/subscription"
                        className={buttonClasses({
                          variant: "link",
                          size: "sm",
                          className: "!px-0 shrink-0",
                        })}
                      >
                        Automated delivery add-on
                      </Link>
                    )}
                  </div>
                  <div className="p-3.5 rounded-control bg-ok-tint border border-line text-caption text-fg leading-relaxed">
                    Hi Riya, your {sampleReminderPassLabel} at {branchName} ends in {reminderLeadDays} days. Renew
                    via UPI {upiId.trim() || "your UPI ID"} or pay at the desk.
                  </div>
                </div>
              </div>
            )}

            {/* STEP 9: Go Live (Plan-aware Gate QR, Portals & Multi-Branch) */}
            {currentMeta.id === "golive" && (
              <div className="space-y-4">
                {attendanceIncluded && attendanceEnabled ? (
                  <div className="p-4 rounded-card bg-surface border border-line flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-control bg-sunken border border-line flex items-center justify-center text-accent shrink-0">
                        <QrCode className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-fg">
                          Gate QR Check-In &amp; Enquiry Poster
                        </p>
                        <p className="text-caption text-fg-3">
                          Preview and print your printable QR standee right here.
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="w-full sm:w-auto shrink-0"
                      onClick={() => {
                        setShowGateQrDrawer(true);
                        void fetch("/api/onboarding/state", {
                          method: "PATCH",
                          headers,
                          body: JSON.stringify({ markGateQrOpened: true }),
                        }).catch(() => {});
                      }}
                    >
                      <QrCode className="w-3.5 h-3.5 text-accent" />
                      <span>Open poster</span>
                    </Button>
                  </div>
                ) : !attendanceIncluded ? (
                  <div className="p-3.5 rounded-card bg-surface border border-line flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-fg">
                          Gate QR Check-In Poster
                        </p>
                        <Badge variant="neutral">Growth plan</Badge>
                      </div>
                      <p className="text-caption text-fg-3">
                        90-second anti-proxy QR gate check-in unlocks on Growth and Scale plans.
                      </p>
                    </div>
                    <Link
                      href="/subscription"
                      className={buttonClasses({ variant: "secondary", size: "sm" })}
                    >
                      <span>Upgrade</span>
                    </Link>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-card bg-surface border border-line flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-fg">
                        Gate QR Check-In Poster
                      </p>
                      <p className="text-caption text-fg-3">
                        Attendance &amp; Gate QR is currently turned off in Features &amp; modules.
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => goToStep(SETUP_STEPS.findIndex((s) => s.id === "features"))}
                    >
                      <span>Enable feature</span>
                    </Button>
                  </div>
                )}

                <div className="rounded-card border border-line bg-surface divide-y divide-line">
                  <div className="p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-fg">
                          Student Portal Link
                        </p>
                        {!studentAppIncluded && (
                          <Badge variant="neutral">Scale / Add-on</Badge>
                        )}
                      </div>
                      <p className="text-caption text-fg-3 truncate">
                        {studentAppIncluded
                          ? setupModules.studentApp
                            ? studentPortalUrl
                            : "Turned off in Features & modules."
                          : "Available on Scale plan or with the Public Student Portal add-on."}
                      </p>
                    </div>
                    {studentAppIncluded ? (
                      setupModules.studentApp ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="w-full sm:w-auto shrink-0"
                          onClick={() => {
                            void navigator.clipboard?.writeText(studentPortalUrl);
                            showToast("Student portal link copied.", "success");
                          }}
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="w-full sm:w-auto shrink-0"
                          onClick={() => goToStep(SETUP_STEPS.findIndex((s) => s.id === "features"))}
                        >
                          <span>Enable feature</span>
                        </Button>
                      )
                    ) : (
                      <Link
                        href="/subscription"
                        className={buttonClasses({
                          variant: "secondary",
                          size: "sm",
                          className: "w-full sm:w-auto shrink-0",
                        })}
                      >
                        <span>Upgrade</span>
                      </Link>
                    )}
                  </div>

                  <div className="p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-fg">
                          Library Website
                        </p>
                        {!publicPageIncluded && (
                          <Badge variant="neutral">Growth plan</Badge>
                        )}
                      </div>
                      <p className="text-caption text-fg-3 truncate">
                        {publicPageIncluded
                          ? setupModules.publicPage
                            ? publicUrl
                            : "Turned off in Features & modules."
                          : "Live library website and self-admission link are included on Growth and Scale plans."}
                      </p>
                    </div>
                    {publicPageIncluded ? (
                      setupModules.publicPage ? (
                        <Button
                          size="sm"
                          loading={togglingPublicStatus}
                          variant={publicPublished ? "primary" : "secondary"}
                          className="w-full sm:w-auto shrink-0"
                          onClick={async () => {
                            const next = !publicPublished;
                            setPublicPublished(next);
                            setTogglingPublicStatus(true);
                            try {
                              const ok = await patchOnboarding({
                                publicStatus: next ? "PUBLISHED" : "DRAFT",
                              });
                              if (!ok) setPublicPublished(!next);
                            } finally {
                              setTogglingPublicStatus(false);
                            }
                          }}
                        >
                          {publicPublished && <Check className="w-3.5 h-3.5" />}
                          <span>{publicPublished ? "Published" : "Publish"}</span>
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="w-full sm:w-auto shrink-0"
                          onClick={() => goToStep(SETUP_STEPS.findIndex((s) => s.id === "features"))}
                        >
                          <span>Enable feature</span>
                        </Button>
                      )
                    ) : (
                      <Link
                        href="/subscription"
                        className={buttonClasses({
                          variant: "secondary",
                          size: "sm",
                          className: "w-full sm:w-auto shrink-0",
                        })}
                      >
                        <span>Upgrade</span>
                      </Link>
                    )}
                  </div>

                  {planInfo.maxBranches > 1 && (
                    <div className="p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-fg">
                          Multi-branch Workspace
                        </p>
                        <p className="text-caption text-fg-3 tabular-nums">
                          {planInfo.activeBranchesCount} of {planInfo.maxBranches} branches active on {planInfo.planName} plan.
                        </p>
                      </div>
                      <Link
                        href="/settings?section=branches"
                        className={buttonClasses({
                          variant: "secondary",
                          size: "sm",
                          className: "w-full sm:w-auto shrink-0",
                        })}
                      >
                        <span>Branches</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
          </div>
        </div>
      </div>

      {/* Unified Sticky Bottom Step Controls */}
      <div className="no-print sticky bottom-0 z-30 bg-surface/95 backdrop-blur-sm border-t border-line py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div
          className={`${contentWidthClass} mx-auto px-3.5 sm:px-6 flex items-center justify-between gap-3`}
        >
          {currentMeta.id === "seats" && seatCustomizing ? (
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={() => customizerActionsRef.current?.cancel()}
              >
                <X className="w-4 h-4" />
                <span>Cancel</span>
              </Button>
              <div className="flex items-center gap-3 ml-auto">
                <span className="hidden sm:inline text-caption font-semibold text-fg-2 tabular-nums">
                  {customizerState.deskCount} desks
                </span>
                <Button
                  type="button"
                  variant="primary"
                  loading={customizerState.isSaving}
                  onClick={() => void customizerActionsRef.current?.save()}
                >
                  <Check className="w-4 h-4" />
                  <span>Save Layout</span>
                </Button>
              </div>
            </>
          ) : currentMeta.id === "seats" && seatNavState.subFlowActive ? (
            <>
              <div>
                {seatNavState.canGoPrev && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => seatNavActionsRef.current?.back()}
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => goToStep(step + 1)}
                >
                  Skip step
                </Button>
                {seatNavState.isBuildAction ? (
                  <Button
                    type="button"
                    variant="primary"
                    loading={seatNavState.isSubmitting}
                    disabled={seatNavState.buildDisabled}
                    onClick={() => seatNavActionsRef.current?.next()}
                  >
                    <span>Build &amp; Preview Map</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => seatNavActionsRef.current?.next()}
                  >
                    <span>Next</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                )}
              </div>
            </>
          ) : (
            <>
              <div>
                {step > 0 && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => goToStep(step - 1)}
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2 ml-auto">
                {!currentMeta.required && step < SETUP_STEPS.length - 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => goToStep(step + 1)}
                  >
                    Do later
                  </Button>
                )}
                {currentMeta.id === "seats" &&
                  branchSeats.length === 0 &&
                  (snapshot?.summary?.seatCount ?? 0) === 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => goToStep(step + 1)}
                    >
                      Skip step
                    </Button>
                  )}
                <Button
                  type="button"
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
            </>
          )}
        </div>
      </div>

      {/* Inline Gate QR Poster Drawer (Step 9) */}
      <Drawer
        isOpen={showGateQrDrawer}
        onClose={() => setShowGateQrDrawer(false)}
        title="Gate QR & Poster"
        subtitle={branchName}
        width="max-w-[460px]"
        printable
      >
        <div className="space-y-4 text-caption">
          <div className="no-print grid grid-cols-2 gap-2">
            <Button
              variant={gateQrTarget === "SHOWCASE" ? "primary" : "secondary"}
              size="sm"
              onClick={() => setGateQrTarget("SHOWCASE")}
            >
              Library Website
            </Button>
            {studentAppIncluded ? (
              <Button
                variant={gateQrTarget === "STUDENT_APP" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setGateQrTarget("STUDENT_APP")}
              >
                Student App
              </Button>
            ) : (
              <Button
                variant={gateQrTarget === "ENQUIRE" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setGateQrTarget("ENQUIRE")}
              >
                Enquiry Form
              </Button>
            )}
          </div>

          <div className="p-5 rounded-card bg-sunken border border-line text-center space-y-3 print:bg-surface print:border-line-strong">
            {gateQrSvg && (
              <div
                className="inline-block p-3 bg-surface rounded-control border border-line"
                dangerouslySetInnerHTML={{ __html: gateQrSvg }}
              />
            )}
            <div>
              <p className="text-sm font-semibold text-fg">{branchName}</p>
              <p className="text-fg-2">
                {gateQrTarget === "STUDENT_APP"
                  ? "Scan to open the student app"
                  : gateQrTarget === "ENQUIRE"
                    ? "Scan to send a seat enquiry"
                    : "Scan to view seats, plans, and join online"}
              </p>
            </div>
            <p className="font-mono text-fg-3 break-all">
              {gateQrTarget === "STUDENT_APP"
                ? "/student"
                : gateQrTarget === "ENQUIRE"
                  ? `/b/${publicSlug}/enquire`
                  : `/b/${publicSlug}`}
            </p>
          </div>

          <div className="no-print flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                const targetUrl =
                  gateQrTarget === "STUDENT_APP"
                    ? `${origin}/student?source=qr_poster`
                    : gateQrTarget === "ENQUIRE"
                      ? `${origin}/b/${encodeURIComponent(publicSlug)}/enquire?source=qr_gate`
                      : `${origin}/b/${encodeURIComponent(publicSlug)}?source=qr_poster`;
                void navigator.clipboard?.writeText(targetUrl);
                showToast("QR link copied.", "success");
              }}
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Link</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                if (typeof window !== "undefined") window.print?.();
              }}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Poster</span>
            </Button>
          </div>
        </div>
      </Drawer>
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
