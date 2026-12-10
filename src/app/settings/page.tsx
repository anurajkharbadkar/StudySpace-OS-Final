"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Settings,
  Building2,
  Clock,
  Receipt,
  Users,
  Save,
  Sun,
  Moon,
  Monitor,
  Languages,
  ShieldCheck,
  Lock,
  Building,
  ChevronRight,
  ArrowLeft,
  LogOut,
  FileText,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useTheme, type ThemePreference } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import type { SupportedLocale } from "@/lib/i18n/translations";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { Button } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { MyProfileCard } from "@/components/settings/MyProfileCard";
import { StaffManagementCard } from "@/components/settings/StaffManagementCard";
import { RolePermissionsMatrixCard } from "@/components/settings/RolePermissionsMatrixCard";
import { OwnerPinSecurityCard } from "@/components/settings/OwnerPinSecurityCard";
import { BranchManagementCard } from "@/components/settings/BranchManagementCard";
import type { FocusRuleId, FocusRulesConfig } from "@/types";
import { CANONICAL_ROLE_META } from "@/lib/auth/permissions";
import { formatPaise, rupeesToPaise } from "@/lib/money";

type SettingsSectionId =
  | "profile"
  | "preferences"
  | "library"
  | "branches"
  | "plans"
  | "staff"
  | "roles"
  | "security";

interface SettingsMenuItem {
  id: SettingsSectionId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  visible: boolean;
}

export default function SettingsPage() {
  const {
    currentTenantId,
    tenantMeta,
    currentRole,
    sessionUser,
    isAuthReady,
    branches,
    currentBranchId,
    plans,
    shifts,
    retryHydration,
    showToast,
    hasUserPermission,
    logout,
  } = useStudySpace();
  const { theme, setTheme } = useTheme();
  const { locale, setLocale } = useLanguage();

  const [activeSection, setActiveSection] = useState<SettingsSectionId>("profile");
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const activeBranch = branches.find((b) => b.id === currentBranchId) || branches.find((b) => b.isDefault) || branches[0];
  const [libraryName, setLibraryName] = useState(tenantMeta?.name || "");
  const [receiptPrefix, setReceiptPrefix] = useState(tenantMeta?.receiptPrefix || "");
  const [address, setAddress] = useState(activeBranch?.address || "");
  const [phone, setPhone] = useState(activeBranch?.phone || "");
  const [renewalStartPolicy, setRenewalStartPolicy] = useState<"TODAY" | "OLD_END_DATE">(
    activeBranch?.renewalStartPolicy || "TODAY"
  );
  const [pauseSeatPolicy, setPauseSeatPolicy] = useState<"HOLD_SEAT" | "RELEASE_SEAT">(
    activeBranch?.pauseSeatPolicy || "HOLD_SEAT"
  );
  const [dailyClosingCutoffTime, setDailyClosingCutoffTime] = useState(
    activeBranch?.dailyClosingCutoffTime || "22:00"
  );
  const [focusRulesConfig, setFocusRulesConfig] = useState<FocusRulesConfig>({
    expiringWindowDays: activeBranch?.focusRulesConfig?.expiringWindowDays ?? activeBranch?.expiringWindowDays ?? 7,
    quietStudentDays: activeBranch?.focusRulesConfig?.quietStudentDays ?? 7,
    lowOccupancyThresholdPercent: activeBranch?.focusRulesConfig?.lowOccupancyThresholdPercent ?? 50,
    whatsappMorningSummaryEnabled: Boolean(activeBranch?.focusRulesConfig?.whatsappMorningSummaryEnabled),
    enabledRules: activeBranch?.focusRulesConfig?.enabledRules ?? {},
  });
  const timezone = "Asia/Kolkata (IST +05:30)";
  const [isSaving, setIsSaving] = useState(false);

  // Owner Plan Catalogue & Shift editor state
  const canManagePlans = !isPlatformAdmin && hasUserPermission("PLAN_CATALOGUE_MANAGE");
  const [newPlanName, setNewPlanName] = useState("");
  const [newPlanDays, setNewPlanDays] = useState("30");
  const [newPlanPrice, setNewPlanPrice] = useState("1000");
  const [newPlanMaxPause, setNewPlanMaxPause] = useState("30");
  const [newPlanSeatType, setNewPlanSeatType] = useState<"DEDICATED" | "FLEXIBLE">("DEDICATED");
  const [newPlanShiftId, setNewPlanShiftId] = useState("");
  const [newPlanBranchId, setNewPlanBranchId] = useState("");
  const [newPlanBillingMode, setNewPlanBillingMode] = useState<"FIXED_DAYS" | "CALENDAR_MONTH">("FIXED_DAYS");
  const [newPlanProRata, setNewPlanProRata] = useState(false);
  const [newPlanRoundingRule, setNewPlanRoundingRule] = useState<"NEAREST_RUPEE" | "CEIL_RUPEE" | "FLOOR_RUPEE">("NEAREST_RUPEE");
  const [isAddingPlan, setIsAddingPlan] = useState(false);

  // Shift create/edit state (SET-03)
  const [shiftFormOpen, setShiftFormOpen] = useState(false);
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);
  const [shiftName, setShiftName] = useState("");
  const [shiftCode, setShiftCode] = useState("");
  const [shiftStartTime, setShiftStartTime] = useState("06:00 AM");
  const [shiftEndTime, setShiftEndTime] = useState("02:00 PM");
  const [shiftCrossesMidnight, setShiftCrossesMidnight] = useState(false);
  const [isSavingShift, setIsSavingShift] = useState(false);

  // Holiday calendar state (SET-05)
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayName, setHolidayName] = useState("");

  React.useEffect(() => {
    if (tenantMeta?.name && !libraryName) setLibraryName(tenantMeta.name);
    if (tenantMeta?.receiptPrefix && !receiptPrefix) setReceiptPrefix(tenantMeta.receiptPrefix);
  }, [tenantMeta, libraryName, receiptPrefix]);

  React.useEffect(() => {
    if (activeBranch?.address && !address) setAddress(activeBranch.address);
    if (activeBranch?.phone && !phone) setPhone(activeBranch.phone);
    if (activeBranch?.dailyClosingCutoffTime) {
      setDailyClosingCutoffTime(activeBranch.dailyClosingCutoffTime);
    }
    if (activeBranch?.focusRulesConfig) {
      setFocusRulesConfig((prev) => ({ ...prev, ...activeBranch.focusRulesConfig }));
    }
  }, [activeBranch, address, phone]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const sec = new URLSearchParams(window.location.search).get("section");
    if (
      sec === "plans" ||
      sec === "library" ||
      sec === "branches" ||
      sec === "staff" ||
      sec === "roles" ||
      sec === "security" ||
      sec === "preferences"
    ) {
      setActiveSection(sec);
      setMobileDetailOpen(true);
    }
  }, []);

  const canModifySettings =
    authReady && !isPlatformAdmin && hasUserPermission("SETTINGS_MODIFY");
  const canViewTeam =
    authReady &&
    !isPlatformAdmin &&
    (hasUserPermission("STAFF_VIEW") ||
      hasUserPermission("STAFF_MANAGE") ||
      canModifySettings);
  const userName = sessionUser?.fullName || "StudySpace User";
  const userInitials =
    userName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] ?? "")
      .join("")
      .toUpperCase() || "SU";
  const roleLabel =
    (sessionUser?.canonicalRole &&
      CANONICAL_ROLE_META[sessionUser.canonicalRole]?.label) ||
    currentRole;

  const openSection = (id: SettingsSectionId) => {
    setActiveSection(id);
    setMobileDetailOpen(true);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          name: libraryName,
          receiptPrefix,
          address,
          phone,
          renewalStartPolicy,
          pauseSeatPolicy,
          dailyClosingCutoffTime,
          focusRulesConfig,
        }),
      });
      const data = (await res.json()) as { error?: string; success?: boolean };
      if (!res.ok || !data.success) {
        showToast(data.error || "Failed to save library settings.", "error");
        return;
      }
      await retryHydration();
      showToast("Library settings saved and audited successfully.", "success");
    } catch {
      showToast("Network error while saving settings.", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlanName.trim()) return;
    setIsAddingPlan(true);
    try {
      const matchedShift = shifts.find((s) => s.id === newPlanShiftId);
      const res = await fetch("/api/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newPlanName.trim(),
          durationDays: Number(newPlanDays) || 30,
          basePrice: Number(newPlanPrice) || 0,
          maxPauseDays: Number(newPlanMaxPause) || 30,
          seatType: newPlanSeatType,
          shiftId: newPlanShiftId || undefined,
          shiftName: matchedShift?.name || undefined,
          branchId: newPlanBranchId || undefined,
          billingMode: newPlanBillingMode,
          proRataFirstMonth: newPlanBillingMode === "CALENDAR_MONTH" ? newPlanProRata : false,
          roundingRule: newPlanRoundingRule,
        }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        showToast(data.error || "Failed to create plan.", "error");
        return;
      }
      setNewPlanName("");
      await retryHydration();
      showToast("Plan added to catalogue.", "success");
    } catch {
      showToast("Network error while creating plan.", "error");
    } finally {
      setIsAddingPlan(false);
    }
  };

  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftName.trim() || !shiftCode.trim()) return;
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
            startTime: shiftStartTime.trim(),
            endTime: shiftEndTime.trim(),
            crossesMidnight: shiftCrossesMidnight,
          },
        }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        showToast(data.error || "Failed to save shift.", "error");
        return;
      }
      setShiftFormOpen(false);
      setEditingShiftId(null);
      setShiftName("");
      setShiftCode("");
      await retryHydration();
      showToast("Shift schedule saved.", "success");
    } catch {
      showToast("Network error while saving shift.", "error");
    } finally {
      setIsSavingShift(false);
    }
  };

  const preferenceItems: SettingsMenuItem[] = [
    {
      id: "preferences",
      label: "Appearance & Language",
      subtitle: "Theme mode and regional language",
      icon: Languages,
      visible: true,
    },
  ];

  const libraryItems: SettingsMenuItem[] = (
    [
      {
        id: "library",
        label: "Library Details",
        subtitle: "Name, receipt prefix, address & phone",
        icon: Building2,
        visible: canModifySettings,
      },
      {
        id: "branches",
        label: "Branches",
        subtitle: "Multi-branch desks & defaults",
        icon: Building,
        visible: canModifySettings,
      },
      {
        id: "plans",
        label: "Shifts & Plans",
        subtitle: "Operating windows & membership pricing",
        icon: Clock,
        visible: canModifySettings,
      },
    ] satisfies SettingsMenuItem[]
  ).filter((item) => item.visible);

  const teamItems: SettingsMenuItem[] = (
    [
      {
        id: "staff",
        label: "Staff Directory",
        subtitle: "Invite, branch-lock, and manage staff",
        icon: Users,
        visible: canViewTeam,
      },
      {
        id: "roles",
        label: "Roles & Permissions",
        subtitle: "Role baseline capabilities matrix",
        icon: ShieldCheck,
        visible: canViewTeam,
      },
      {
        id: "security",
        label: "Security & PIN",
        subtitle: "Owner step-up override PIN",
        icon: Lock,
        visible: canViewTeam,
      },
    ] satisfies SettingsMenuItem[]
  ).filter((item) => item.visible);

  const sectionTitles: Record<SettingsSectionId, string> = {
    profile: "My Profile & Password",
    preferences: "Appearance & Language",
    library: "Library Details",
    branches: "Branches",
    plans: "Shifts & Plans",
    staff: "Staff Directory",
    roles: "Roles & Permissions",
    security: "Security & PIN",
  };

  const renderMenuRow = (item: SettingsMenuItem, showDivider: boolean) => {
    const Icon = item.icon;
    const isActive = activeSection === item.id;
    return (
      <button
        key={item.id}
        type="button"
        role="tab"
        aria-label={item.label}
        aria-selected={isActive}
        onClick={() => openSection(item.id)}
        className={`w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
          showDivider ? "border-t border-[#F1F5F9] dark:border-slate-800" : ""
        } ${
          isActive
            ? "lg:bg-[#E6F7F5]/60 dark:lg:bg-[#00A896]/15"
            : "hover:bg-[#F8FAFC] dark:hover:bg-slate-800/50"
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              isActive
                ? "bg-[#00A896] text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#0D2137] dark:text-white truncate">
              {item.label}
            </p>
            <p className="text-xs text-[#64748B] dark:text-slate-400 truncate">
              {item.subtitle}
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
      </button>
    );
  };

  if (!authReady) {
    return (
      <div
        data-testid="settings-loading-skeleton"
        aria-busy="true"
        className="space-y-6 max-w-6xl animate-pulse"
      >
        <div className="h-7 w-40 rounded-lg bg-slate-200/80" />
        <div className="h-64 rounded-2xl bg-slate-100 border border-slate-200/60" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl">
      <PageHeader
        title="Settings"
        subtitle="Manage your profile, library configuration, branches, staff access, and preferences."
        icon={Settings}
      />

      <div className="grid grid-cols-1 lg:grid-cols-[330px_minmax(0,1fr)] gap-6 items-start">
        {/* Left Pane: WhatsApp-style Library Banner + User Profile + Stacked Menu */}
        <div
          role="tablist"
          aria-label="Settings menu"
          className={`space-y-4 ${mobileDetailOpen ? "hidden lg:block" : "block"}`}
        >
          {/* Hero: Library Banner Placeholder + Current User Profile Row */}
          <Section variant="bleed">
            {/* Library Banner Placeholder (No upload) */}
            <div className="relative h-24 bg-gradient-to-br from-[#0D2137] via-[#133554] to-[#007A6E] px-4 pt-4 flex items-start justify-between">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/15 text-[11px] font-mono font-semibold text-white">
                  {isPlatformAdmin ? "HQ" : tenantMeta?.receiptPrefix || receiptPrefix}
                </span>
                <p className="mt-1.5 text-sm font-bold text-white truncate">
                  {isPlatformAdmin ? "StudySpace Platform HQ" : tenantMeta?.name || libraryName}
                </p>
                <p className="text-[11px] text-teal-100/90 truncate">
                  {isPlatformAdmin
                    ? "SaaS Operations"
                    : activeBranch
                    ? activeBranch.name
                    : "All Branches"}
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-white/80 shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
            </div>

            {/* Current User Profile Row (Click to open My Profile) */}
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === "profile"}
              onClick={() => openSection("profile")}
              className={`w-full min-h-[68px] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                activeSection === "profile"
                  ? "lg:bg-[#E6F7F5]/60 dark:lg:bg-[#00A896]/15"
                  : "hover:bg-[#F8FAFC] dark:hover:bg-slate-800/50"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  aria-hidden="true"
                  className="w-11 h-11 rounded-full bg-[#E6F7F5] dark:bg-teal-950/60 text-[#007A6E] dark:text-teal-200 font-bold text-sm flex items-center justify-center shrink-0"
                >
                  {userInitials}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0D2137] dark:text-white truncate">
                    {userName}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-slate-400 truncate">
                    {roleLabel}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          </Section>

          {/* Group 1: Preferences */}
          <Section variant="bleed">
            {preferenceItems.map((item, idx) => renderMenuRow(item, idx > 0))}
          </Section>

          {/* Group 2: Library & Operations */}
          {libraryItems.length > 0 && (
            <Section variant="bleed">
              {libraryItems.map((item, idx) => renderMenuRow(item, idx > 0))}
            </Section>
          )}

          {/* Group 3: Team & Security */}
          {teamItems.length > 0 && (
            <Section variant="bleed">
              {teamItems.map((item, idx) => renderMenuRow(item, idx > 0))}
            </Section>
          )}

          {/* Group 4: Privacy & Sign Out */}
          <Section variant="bleed">
            <Link
              href="/privacy"
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] dark:hover:bg-slate-800/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0D2137] dark:text-white">
                    Privacy Policy
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    Data handling &amp; security practices
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </Link>

            <button
              type="button"
              onClick={() => void logout()}
              className="w-full min-h-[54px] px-4 py-3 border-t border-[#F1F5F9] dark:border-slate-800 flex items-center justify-between gap-3 text-left hover:bg-red-50/70 dark:hover:bg-red-950/20 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <LogOut className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-red-600 dark:text-red-400">
                    Sign Out
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    End current session on this device
                  </p>
                </div>
              </div>
            </button>
          </Section>
        </div>

        {/* Right Pane: Active Settings Module */}
        <div
          className={`space-y-4 min-w-0 ${
            mobileDetailOpen ? "block" : "hidden lg:block"
          }`}
        >
          {/* Mobile Back Bar */}
          <div className="lg:hidden flex items-center gap-2 pb-2 border-b border-[#E2E8F0] dark:border-slate-800">
            <button
              type="button"
              onClick={() => setMobileDetailOpen(false)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-2 -ml-2 rounded-xl text-sm font-semibold text-[#00A896] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Settings</span>
            </button>
            <span className="text-sm font-bold text-[#0D2137] dark:text-white truncate">
              {sectionTitles[activeSection]}
            </span>
          </div>

          {activeSection === "profile" && <MyProfileCard />}

          {activeSection === "preferences" && (
            <Section variant="card" className="space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-[#F1F5F9] dark:border-slate-800">
                <Languages className="w-4 h-4 text-[#00A896]" />
                <h2 className="text-sm font-bold text-[#0D2137] dark:text-white">
                  Appearance &amp; Language
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Interface Language
                  </label>
                  <div
                    role="group"
                    aria-label="Language selector"
                    className="inline-flex items-center rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-950 p-1 text-xs font-semibold"
                  >
                    {(
                      [
                        { code: "en", label: "English" },
                        { code: "mr", label: "मराठी" },
                        { code: "hi", label: "हिन्दी" },
                      ] as Array<{ code: SupportedLocale; label: string }>
                    ).map((lang) => (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => setLocale(lang.code)}
                        aria-pressed={locale === lang.code}
                        aria-label={`Switch language to ${lang.label}`}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                          locale === lang.code
                            ? "bg-[#00A896] text-white"
                            : "text-[#64748B] hover:text-[#0D2137] dark:hover:text-white"
                        }`}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Theme
                  </label>
                  <div
                    role="group"
                    aria-label="Theme selector"
                    className="inline-flex items-center rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-950 p-1 text-xs font-semibold"
                  >
                    {(
                      [
                        { value: "light", label: "Light", icon: Sun },
                        { value: "dark", label: "Dark", icon: Moon },
                        { value: "system", label: "System", icon: Monitor },
                      ] as Array<{
                        value: ThemePreference;
                        label: string;
                        icon: React.ComponentType<{ className?: string }>;
                      }>
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = theme === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setTheme(opt.value)}
                          aria-pressed={active}
                          aria-label={`Switch to ${opt.label} theme`}
                          className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                            active
                              ? "bg-[#00A896] text-white"
                              : "text-[#64748B] hover:text-[#0D2137] dark:hover:text-white"
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </Section>
          )}

          {activeSection === "library" && (
            <Section variant="card" className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#F1F5F9] dark:border-slate-800">
                <div className="flex items-center gap-2 text-[#0D2137] dark:text-white">
                  <Building2 className="w-4 h-4 text-[#00A896]" />
                  <h2 className="font-bold text-sm">Library Identity &amp; Multi-Tenant Scope</h2>
                </div>
                {canModifySettings && (
                  <Button
                    onClick={handleSaveSettings}
                    disabled={isSaving}
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSaving ? "Saving..." : "Save Changes"}</span>
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Library Name
                  </label>
                  <input
                    type="text"
                    value={libraryName}
                    onChange={(e) => setLibraryName(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base sm:text-xs focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Receipt Number Prefix
                  </label>
                  <input
                    type="text"
                    value={receiptPrefix}
                    onChange={(e) => setReceiptPrefix(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-xs focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Physical Address
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base sm:text-xs focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Helpdesk Phone
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-base sm:text-xs focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Expired Pass Renewal Start
                  </label>
                  <SelectDropdown
                    value={renewalStartPolicy}
                    disabled={!canModifySettings}
                    onChange={(e) =>
                      setRenewalStartPolicy(e.target.value as "TODAY" | "OLD_END_DATE")
                    }
                  >
                    <option value="TODAY">Start from today</option>
                    <option value="OLD_END_DATE">Start from old end date + 1 day</option>
                  </SelectDropdown>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Seat Rule During Pause
                  </label>
                  <SelectDropdown
                    value={pauseSeatPolicy}
                    disabled={!canModifySettings}
                    onChange={(e) =>
                      setPauseSeatPolicy(e.target.value as "HOLD_SEAT" | "RELEASE_SEAT")
                    }
                  >
                    <option value="HOLD_SEAT">Hold assigned seat while paused</option>
                    <option value="RELEASE_SEAT">Release seat to pool while paused</option>
                  </SelectDropdown>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Operational Timezone
                  </label>
                  <input
                    type="text"
                    value={timezone}
                    readOnly
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-mono tabular-nums text-base sm:text-xs"
                  />
                </div>
              </div>

              {/* Dashboard Focus Rules & Thresholds */}
              <div className="pt-4 border-t border-[#E2E8F0] dark:border-slate-800 space-y-4">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0D2137] dark:text-slate-200">
                    Dashboard Focus Rules &amp; Thresholds
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Control time-of-day cutoff, reminder windows, and which focus recommendations appear on Home.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Daily Closing Cutoff (IST)
                    </label>
                    <input
                      type="time"
                      value={dailyClosingCutoffTime}
                      disabled={!canModifySettings}
                      onChange={(e) => setDailyClosingCutoffTime(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-base sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Expiring Window (days)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      inputMode="numeric"
                      disabled={!canModifySettings}
                      value={focusRulesConfig.expiringWindowDays ?? 7}
                      onChange={(e) =>
                        setFocusRulesConfig((prev) => ({
                          ...prev,
                          expiringWindowDays: Math.max(1, Number(e.target.value) || 7),
                        }))
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-base sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Low Occupancy Alert (%)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={95}
                      inputMode="numeric"
                      disabled={!canModifySettings}
                      value={focusRulesConfig.lowOccupancyThresholdPercent ?? 50}
                      onChange={(e) =>
                        setFocusRulesConfig((prev) => ({
                          ...prev,
                          lowOccupancyThresholdPercent: Math.max(
                            10,
                            Math.min(95, Number(e.target.value) || 50)
                          ),
                        }))
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-base sm:text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {(
                    [
                      ["collect_dues", "Collect overdue & pending fees"],
                      ["expiring_passes", "Expiring passes reminder"],
                      ["overstay", "Overstay / still inside alerts"],
                      ["daily_closing_pending", "Daily cash closing pending"],
                      ["seats_free_waitlist", "Free seats matching waitlist"],
                      ["ended_not_renewed", "Ended without renewal (30d)"],
                      ["quiet_students", "Quiet students (no visits)"],
                      ["low_occupancy_shift", "Low shift occupancy alert"],
                    ] as Array<[FocusRuleId, string]>
                  ).map(([ruleId, label]) => {
                    const enabled = focusRulesConfig.enabledRules?.[ruleId] !== false;
                    return (
                      <label
                        key={ruleId}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between gap-2 cursor-pointer hover:bg-[#F8FAFC] dark:hover:bg-slate-900"
                      >
                        <span className="font-medium text-[#0D2137] dark:text-slate-200">
                          {label}
                        </span>
                        <input
                          type="checkbox"
                          checked={enabled}
                          disabled={!canModifySettings}
                          onChange={(e) =>
                            setFocusRulesConfig((prev) => ({
                              ...prev,
                              enabledRules: {
                                ...(prev.enabledRules ?? {}),
                                [ruleId]: e.target.checked,
                              },
                            }))
                          }
                          className="w-4 h-4 accent-[#00A896] cursor-pointer"
                        />
                      </label>
                    );
                  })}
                </div>

                {/* Branch Holidays Calendar (SET-05) */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                  <div className="font-semibold text-[#0D2137] dark:text-white">
                    Library Holidays Calendar
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      value={holidayDate}
                      disabled={!canModifySettings}
                      onChange={(e) => setHolidayDate(e.target.value)}
                      className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Holiday name (e.g. Diwali)"
                      value={holidayName}
                      disabled={!canModifySettings}
                      onChange={(e) => setHolidayName(e.target.value)}
                      className="flex-1 min-w-[160px] min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base sm:text-xs"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={!canModifySettings || !holidayDate || !holidayName.trim()}
                      onClick={() => {
                        setFocusRulesConfig((prev) => ({
                          ...prev,
                          holidays: [
                            ...(prev.holidays ?? []).filter((h) => h.date !== holidayDate),
                            { date: holidayDate, name: holidayName.trim(), autoExtendExpiry: true },
                          ].sort((a, b) => a.date.localeCompare(b.date)),
                        }));
                        setHolidayDate("");
                        setHolidayName("");
                      }}
                    >
                      Add Holiday
                    </Button>
                  </div>
                  {(focusRulesConfig.holidays ?? []).length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {(focusRulesConfig.holidays ?? []).map((h) => (
                        <span
                          key={h.date}
                          className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-mono"
                        >
                          <span>{h.date} - {h.name}</span>
                          {canModifySettings && (
                            <button
                              type="button"
                              aria-label={`Remove ${h.name}`}
                              onClick={() =>
                                setFocusRulesConfig((prev) => ({
                                  ...prev,
                                  holidays: (prev.holidays ?? []).filter((x) => x.date !== h.date),
                                }))
                              }
                              className="text-red-600 font-bold cursor-pointer"
                            >
                              ×
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </Section>
          )}

          {activeSection === "branches" && <BranchManagementCard />}

          {activeSection === "staff" && (
            <StaffManagementCard
              tenantId={currentTenantId}
              userRole={currentRole}
              onNotify={showToast}
            />
          )}

          {activeSection === "roles" && (
            <RolePermissionsMatrixCard activeRoleLabel={currentRole} />
          )}

          {activeSection === "security" && (
            <OwnerPinSecurityCard
              tenantId={currentTenantId}
              userRole={currentRole}
              onNotify={showToast}
            />
          )}

          {activeSection === "plans" && (
            <div className="space-y-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-[#0D2137] dark:text-white">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#00A896]" />
                    <h2 className="font-bold text-sm">Shift Schedules &amp; Slot Definitions</h2>
                  </div>
                  {canModifySettings && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setEditingShiftId(null);
                        setShiftName("");
                        setShiftCode("");
                        setShiftStartTime("06:00 AM");
                        setShiftEndTime("02:00 PM");
                        setShiftCrossesMidnight(false);
                        setShiftFormOpen((v) => !v);
                      }}
                    >
                      {shiftFormOpen ? "Close Shift Form" : "Add Shift"}
                    </Button>
                  )}
                </div>

                {shiftFormOpen && canModifySettings && (
                  <form
                    onSubmit={handleSaveShift}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs items-end"
                  >
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Shift Name
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Early Morning"
                        value={shiftName}
                        onChange={(e) => setShiftName(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base sm:text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Code
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="MRN"
                        value={shiftCode}
                        onChange={(e) => setShiftCode(e.target.value.toUpperCase())}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Start
                      </label>
                      <input
                        type="text"
                        required
                        value={shiftStartTime}
                        onChange={(e) => setShiftStartTime(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        End
                      </label>
                      <input
                        type="text"
                        required
                        value={shiftEndTime}
                        onChange={(e) => setShiftEndTime(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-xs"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={shiftCrossesMidnight}
                          onChange={(e) => setShiftCrossesMidnight(e.target.checked)}
                          className="accent-[#00A896]"
                        />
                        <span>Overnight</span>
                      </label>
                      <Button type="submit" disabled={isSavingShift} className="ml-auto">
                        {isSavingShift ? "Saving..." : "Save"}
                      </Button>
                    </div>
                  </form>
                )}

                <Section variant="bleed">
                  <div className="lg:hidden divide-y divide-[#F1F5F9] dark:divide-slate-800 px-4">
                    {shifts.map((sh) => (
                      <div key={sh.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-[#0D2137] dark:text-white truncate">
                            {sh.name}{" "}
                            <span className="font-mono text-xs text-slate-500">({sh.code})</span>
                          </div>
                          <div className="text-xs font-mono text-slate-600 dark:text-slate-400 mt-0.5">
                            {sh.startTime} - {sh.endTime}
                            {sh.crossesMidnight ? " | Overnight" : ""}
                          </div>
                        </div>
                        <Badge variant="active">Active</Badge>
                      </div>
                    ))}
                  </div>

                  <div className="hidden lg:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-[#F8FAFC] dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500 text-[11px] uppercase tracking-wider">
                          <th className="py-3 px-4">Shift Name</th>
                          <th className="py-3 px-4">Code</th>
                          <th className="py-3 px-4">Operating Window</th>
                          <th className="py-3 px-4">Midnight Crossing</th>
                          <th className="py-3 px-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {shifts.map((sh) => (
                          <tr key={sh.id}>
                            <td className="py-3 px-4 font-semibold text-[#0D2137] dark:text-white">
                              {sh.name}
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-500">{sh.code}</td>
                            <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300">
                              {sh.startTime} – {sh.endTime}
                            </td>
                            <td className="py-3 px-4">
                              {sh.crossesMidnight ? (
                                <span className="text-amber-600 font-semibold text-[11px]">
                                  Yes (22:00 – 06:00)
                                </span>
                              ) : (
                                <span className="text-slate-400 text-[11px]">No</span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <Badge variant="active">Active</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Section>
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2 text-[#0D2137] dark:text-white">
                  <Receipt className="w-4 h-4 text-[#00A896]" />
                  <h2 className="font-bold text-sm">Membership Plans &amp; Pricing</h2>
                </div>

                {canManagePlans && (
                  <form
                    onSubmit={handleAddPlan}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs items-end"
                  >
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Plan Name
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Monthly Morning"
                        value={newPlanName}
                        onChange={(e) => setNewPlanName(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base sm:text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Days
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={newPlanDays}
                        onChange={(e) => setNewPlanDays(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Price (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={newPlanPrice}
                        onChange={(e) => setNewPlanPrice(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Max Pause (d)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={newPlanMaxPause}
                        onChange={(e) => setNewPlanMaxPause(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Shift Scope
                      </label>
                      <SelectDropdown
                        value={newPlanShiftId}
                        onChange={(e) => setNewPlanShiftId(e.target.value)}
                        options={[
                          { value: "", label: "All Shifts" },
                          ...shifts.map((sh) => ({ value: sh.id, label: sh.name })),
                        ]}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Seat Type
                      </label>
                      <SelectDropdown
                        value={newPlanSeatType}
                        onChange={(e) => setNewPlanSeatType(e.target.value as "DEDICATED" | "FLEXIBLE")}
                        options={[
                          { value: "DEDICATED", label: "Dedicated" },
                          { value: "FLEXIBLE", label: "Floating" },
                        ]}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Billing Mode
                      </label>
                      <SelectDropdown
                        value={newPlanBillingMode}
                        onChange={(e) => setNewPlanBillingMode(e.target.value as "FIXED_DAYS" | "CALENDAR_MONTH")}
                        options={[
                          { value: "FIXED_DAYS", label: "Fixed Days" },
                          { value: "CALENDAR_MONTH", label: "Calendar Month" },
                        ]}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Rounding (BR-11)
                      </label>
                      <SelectDropdown
                        value={newPlanRoundingRule}
                        onChange={(e) =>
                          setNewPlanRoundingRule(
                            e.target.value as "NEAREST_RUPEE" | "CEIL_RUPEE" | "FLOOR_RUPEE"
                          )
                        }
                        options={[
                          { value: "NEAREST_RUPEE", label: "Nearest Rupee" },
                          { value: "CEIL_RUPEE", label: "Round Up" },
                          { value: "FLOOR_RUPEE", label: "Round Down" },
                        ]}
                      />
                    </div>
                    {branches.length > 1 && (
                      <div>
                        <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Branch Scope
                        </label>
                        <SelectDropdown
                          value={newPlanBranchId}
                          onChange={(e) => setNewPlanBranchId(e.target.value)}
                          options={[
                            { value: "", label: "All Branches" },
                            ...branches.map((b) => ({ value: b.id, label: b.name })),
                          ]}
                        />
                      </div>
                    )}
                    {newPlanBillingMode === "CALENDAR_MONTH" && (
                      <label className="flex items-center gap-2 min-h-[44px] px-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newPlanProRata}
                          onChange={(e) => setNewPlanProRata(e.target.checked)}
                          className="accent-[#00A896]"
                        />
                        <span>Pro-rata 1st month</span>
                      </label>
                    )}
                    <div>
                      <Button
                        type="submit"
                        disabled={isAddingPlan}
                        className="w-full"
                      >
                        {isAddingPlan ? "Adding..." : "Add Plan"}
                      </Button>
                    </div>
                  </form>
                )}

                <Section variant="bleed">
                  <div className="lg:hidden divide-y divide-[#F1F5F9] dark:divide-slate-800 px-4">
                    {plans.map((pl) => (
                      <div key={pl.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-[#0D2137] dark:text-white truncate">
                            {pl.name}
                          </div>
                          <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                            {pl.durationDays} Days
                          </div>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <div className="font-bold font-mono tabular-nums text-sm text-[#0D2137] dark:text-white">
                            {formatPaise(pl.basePricePaise ?? rupeesToPaise(pl.basePrice))}
                          </div>
                          {pl.popular && <Badge variant="available">Popular</Badge>}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden lg:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-[#F8FAFC] dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500 text-[11px] uppercase tracking-wider">
                          <th className="py-3 px-4">Plan Name</th>
                          <th className="py-3 px-4">Duration (Days)</th>
                          <th className="py-3 px-4">Base Fee</th>
                          <th className="py-3 px-4">Popular Tag</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {plans.map((pl) => (
                          <tr key={pl.id}>
                            <td className="py-3 px-4 font-semibold text-[#0D2137] dark:text-white">
                              {pl.name}
                            </td>
                            <td className="py-3 px-4 text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                              {pl.durationDays} Days
                            </td>
                            <td className="py-3 px-4 font-bold font-mono tabular-nums text-[#0D2137] dark:text-white">
                              {formatPaise(pl.basePricePaise ?? rupeesToPaise(pl.basePrice))}
                            </td>
                            <td className="py-3 px-4">
                              {pl.popular ? (
                                <Badge variant="available">Popular</Badge>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Section>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
