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
import { MyProfileCard } from "@/components/settings/MyProfileCard";
import { StaffManagementCard } from "@/components/settings/StaffManagementCard";
import { RolePermissionsMatrixCard } from "@/components/settings/RolePermissionsMatrixCard";
import { OwnerPinSecurityCard } from "@/components/settings/OwnerPinSecurityCard";
import { BranchManagementCard } from "@/components/settings/BranchManagementCard";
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
    branches,
    currentBranchId,
    plans,
    shifts,
    showToast,
    hasUserPermission,
    logout,
  } = useStudySpace();
  const { theme, setTheme } = useTheme();
  const { locale, setLocale } = useLanguage();

  const [activeSection, setActiveSection] = useState<SettingsSectionId>("profile");
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const isPlatformAdmin = sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const activeBranch = branches.find((b) => b.id === currentBranchId) || branches.find((b) => b.isDefault) || branches[0];
  const [libraryName, setLibraryName] = useState(tenantMeta?.name || "");
  const [receiptPrefix, setReceiptPrefix] = useState(tenantMeta?.receiptPrefix || "");
  const [address, setAddress] = useState(activeBranch?.address || "");
  const [phone, setPhone] = useState(activeBranch?.phone || "");
  const timezone = "Asia/Kolkata (IST +05:30)";
  const [isSaving, setIsSaving] = useState(false);

  React.useEffect(() => {
    if (tenantMeta?.name && !libraryName) setLibraryName(tenantMeta.name);
    if (tenantMeta?.receiptPrefix && !receiptPrefix) setReceiptPrefix(tenantMeta.receiptPrefix);
  }, [tenantMeta, libraryName, receiptPrefix]);

  React.useEffect(() => {
    if (activeBranch?.address && !address) setAddress(activeBranch.address);
    if (activeBranch?.phone && !phone) setPhone(activeBranch.phone);
  }, [activeBranch, address, phone]);

  const canModifySettings = !isPlatformAdmin && hasUserPermission("SETTINGS_MODIFY");
  const canViewTeam =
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
        }),
      });
      const data = (await res.json()) as { error?: string; success?: boolean };
      if (!res.ok || !data.success) {
        showToast(data.error || "Failed to save library settings.", "error");
        return;
      }
      showToast("Library settings saved and audited successfully.", "success");
    } catch {
      showToast("Network error while saving settings.", "error");
    } finally {
      setIsSaving(false);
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
                  <button
                    type="button"
                    onClick={handleSaveSettings}
                    disabled={isSaving}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>{isSaving ? "Saving..." : "Save Changes"}</span>
                  </button>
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
                <div className="flex items-center gap-2 text-[#0D2137] dark:text-white">
                  <Clock className="w-4 h-4 text-[#00A896]" />
                  <h2 className="font-bold text-sm">Shift Schedules &amp; Slot Definitions</h2>
                </div>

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
