"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Settings,
  Building2,
  Clock,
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
  LogOut,
  FileText,
  Sparkles,
  Camera,
  Blocks,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { useTheme, type ThemePreference } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import type { SupportedLocale } from "@/lib/i18n/translations";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { SubpageHeader } from "@/components/ui/SubpageHeader";
import { Section } from "@/components/ui/Section";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Button } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { MyProfileCard } from "@/components/settings/MyProfileCard";
import { BrandMediaDrawer } from "@/components/settings/BrandMediaDrawer";
import { DriveMediaInput } from "@/components/ui/DriveMediaInput";
import { StaffManagementCard } from "@/components/settings/StaffManagementCard";
import { RolePermissionsMatrixCard } from "@/components/settings/RolePermissionsMatrixCard";
import { OwnerPinSecurityCard } from "@/components/settings/OwnerPinSecurityCard";
import { BranchManagementCard } from "@/components/settings/BranchManagementCard";
import { LeadsSetupCard } from "@/components/settings/LeadsSetupCard";
import { ShiftsAndPlansCard } from "@/components/settings/ShiftsAndPlansCard";
import { ModulesSettingsCard } from "@/components/settings/ModulesSettingsCard";
import { normalizePublicImageUrl } from "@/lib/domain/public-branch-catalog";
import type { FocusRuleId, FocusRulesConfig } from "@/types";
import { CANONICAL_ROLE_META } from "@/lib/auth/permissions";

type SettingsSectionId =
  | "profile"
  | "preferences"
  | "modules"
  | "library"
  | "branches"
  | "plans"
  | "leads"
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
    shiftsEnabled,
    modules,
    currentRole,
    sessionUser,
    isAuthReady,
    isHydrating,
    branches,
    currentBranchId,
    plans,
    shifts,
    students,
    retryHydration,
    refreshSessionUser,
    showToast,
    hasUserPermission,
    logout,
  } = useStudySpace();
  const { theme, setTheme } = useTheme();
  const { locale, setLocale } = useLanguage();

  const [activeSection, setActiveSection] = useState<SettingsSectionId>("profile");
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [mediaDrawerOpen, setMediaDrawerOpen] = useState(false);
  const [failedMediaUrls, setFailedMediaUrls] = useState<Record<string, boolean>>({});

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = new URLSearchParams(window.location.search).get("section");
    if (!raw) return;
    if (raw === "student-app") {
      window.location.replace("/student-app");
      return;
    }
    const sectionAliases: Record<string, SettingsSectionId> = {
      shifts: "plans",
      team: "staff",
      payments: "library",
    };
    const resolved = sectionAliases[raw] ?? raw;
    const validSections: SettingsSectionId[] = [
      "profile",
      "preferences",
      "modules",
      "library",
      "branches",
      "plans",
      "leads",
      "staff",
      "roles",
      "security",
    ];
    if ((validSections as string[]).includes(resolved)) {
      setActiveSection(resolved as SettingsSectionId);
      setMobileDetailOpen(true);
    }
  }, []);

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const activeBranch = branches.find((b) => b.id === currentBranchId) || branches.find((b) => b.isDefault) || branches[0];
  const [libraryName, setLibraryName] = useState(tenantMeta?.name || "");
  const [receiptPrefix, setReceiptPrefix] = useState(tenantMeta?.receiptPrefix || "");
  const [bannerUrl, setBannerUrl] = useState(tenantMeta?.bannerUrl || "");
  const [logoUrl, setLogoUrl] = useState(tenantMeta?.logoUrl || "");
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

  // Owner Plan Catalogue permission
  const canManagePlans = !isPlatformAdmin && hasUserPermission("PLAN_CATALOGUE_MANAGE");

  // Holiday calendar state (SET-05)
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayName, setHolidayName] = useState("");

  React.useEffect(() => {
    if (tenantMeta?.name && !libraryName) setLibraryName(tenantMeta.name);
    if (tenantMeta?.receiptPrefix && !receiptPrefix) setReceiptPrefix(tenantMeta.receiptPrefix);
    if (tenantMeta?.bannerUrl !== undefined) setBannerUrl(tenantMeta.bannerUrl || "");
    if (tenantMeta?.logoUrl !== undefined) setLogoUrl(tenantMeta.logoUrl || "");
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

  const canModifySettings =
    authReady && !isPlatformAdmin && hasUserPermission("SETTINGS_MODIFY");
  const canSetupLeads =
    authReady && !isPlatformAdmin && hasUserPermission("LEAD_SETUP");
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

  useRegisterMobileActions(
    {
      chromeMode: mobileDetailOpen ? "focused-mobile" : "default",
    },
    [mobileDetailOpen]
  );

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedBanner = bannerUrl.trim() ? normalizePublicImageUrl(bannerUrl) : "";
    if (bannerUrl.trim() && !normalizedBanner) {
      showToast(
        "Invalid Library Banner link. Paste a Google Drive file share link or direct HTTPS image URL.",
        "warning"
      );
      return;
    }
    const normalizedLogo = logoUrl.trim() ? normalizePublicImageUrl(logoUrl) : "";
    if (logoUrl.trim() && !normalizedLogo) {
      showToast(
        "Invalid Library Logo link. Paste a Google Drive file share link or direct HTTPS image URL.",
        "warning"
      );
      return;
    }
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
          bannerUrl: normalizedBanner,
          logoUrl: normalizedLogo,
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
      setBannerUrl(normalizedBanner);
      setLogoUrl(normalizedLogo);
      setFailedMediaUrls({});
      await retryHydration();
      showToast("Library settings saved and audited successfully.", "success");
    } catch {
      showToast("Network error while saving settings.", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveBrandMedia = async (payload: {
    bannerUrl?: string;
    logoUrl?: string;
    avatarUrl: string;
  }): Promise<boolean> => {
    try {
      let updatedAny = false;
      if (canModifySettings && (payload.bannerUrl !== undefined || payload.logoUrl !== undefined)) {
        const res = await fetch("/api/settings", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-tenant-id": currentTenantId,
            "x-user-role": currentRole,
          },
          body: JSON.stringify({
            bannerUrl: payload.bannerUrl ?? "",
            logoUrl: payload.logoUrl ?? "",
          }),
        });
        const data = (await res.json()) as { error?: string; success?: boolean };
        if (!res.ok || !data.success) {
          showToast(data.error || "Failed to save library banner or logo.", "error");
          return false;
        }
        setBannerUrl(payload.bannerUrl ?? "");
        setLogoUrl(payload.logoUrl ?? "");
        await retryHydration();
        updatedAny = true;
      }

      if ((payload.avatarUrl || "") !== (sessionUser?.avatarUrl || "")) {
        const res = await fetch("/api/auth/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ avatarUrl: payload.avatarUrl }),
        });
        const data = (await res.json()) as { error?: string; success?: boolean };
        if (!res.ok || !data.success) {
          showToast(data.error || "Failed to update profile picture.", "error");
          return false;
        }
        await refreshSessionUser();
        updatedAny = true;
      }

      setFailedMediaUrls({});
      if (updatedAny) {
        showToast("Brand and profile media updated.", "success");
      }
      return true;
    } catch {
      showToast("Network error while saving media links.", "error");
      return false;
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
        id: "modules",
        label: "Modules & Features",
        subtitle: "Turn shifts, attendance, waitlist, lockers & add-ons on/off",
        icon: Blocks,
        visible: canModifySettings,
      },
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
      {
        id: "leads",
        label: "Enquiry Setup",
        subtitle: "Pipeline stages, presets, playbooks & templates",
        icon: Sparkles,
        visible: canSetupLeads,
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
    modules: "Modules & Features",
    library: "Library Details",
    branches: "Branches",
    plans: shiftsEnabled ? "Shifts & Plans" : "Fee Plans",
    leads: "Enquiry Setup",
    staff: "Staff Directory",
    roles: "Roles & Permissions",
    security: "Security & PIN",
  };

  const renderMenuRow = (item: SettingsMenuItem, showDivider: boolean) => {
    const Icon = item.icon;
    const isActive = activeSection === item.id;
    return (
      <Button
        key={item.id}
        type="button"
        variant="ghost"
        role="tab"
        aria-label={item.label}
        aria-selected={isActive}
        onClick={() => openSection(item.id)}
        className={`w-full !min-h-[56px] !px-4 !py-3 !rounded-none !border-0 !justify-between !text-left !font-normal ${
          showDivider ? "!border-t !border-line" : ""
        } ${
          isActive
            ? "lg:!bg-accent-soft"
            : "hover:!bg-sunken"
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-control flex items-center justify-center shrink-0 ${
              isActive
                ? "bg-accent text-on-accent"
                : "bg-sunken text-fg-2"
            }`}
          >
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-fg truncate">
              {item.label}
            </p>
            <p className="text-caption text-fg-3 truncate">
              {item.subtitle}
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-fg-3 shrink-0" />
      </Button>
    );
  };

  if (!authReady) {
    return (
      <div
        data-testid="settings-loading-skeleton"
        aria-busy="true"
        className="space-y-6 w-full animate-pulse"
      >
        <div className="h-7 w-40 rounded-control bg-sunken" />
        <div className="h-64 rounded-card bg-sunken border border-line" />
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      <PageHeader
        title="Settings"
        subtitle="Manage your profile, library configuration, branches, staff access, and preferences."
        icon={Settings}
        hideOnMobile
      />

      <div className="grid grid-cols-1 lg:grid-cols-[330px_minmax(0,1fr)] gap-6 items-start">
        {/* Left Pane: Stacked Library Identity + User Profile + Menu */}
        <div
          data-guide="settings-tabs"
          role="tablist"
          aria-label="Settings menu"
          className={`space-y-4 ${mobileDetailOpen ? "hidden lg:block" : "block"}`}
        >
          {/* Hero: Library Banner + Logo + Current User Profile Row */}
          <Section variant="bleed">
            {(() => {
              const activeBannerUrl =
                normalizePublicImageUrl(tenantMeta?.bannerUrl || bannerUrl);
              const activeLogoUrl =
                normalizePublicImageUrl(tenantMeta?.logoUrl || logoUrl);
              const activeAvatarUrl = normalizePublicImageUrl(
                sessionUser?.avatarUrl || ""
              );
              return (
                <>
                  <div className="relative min-h-[112px] bg-night px-4 py-3.5 flex flex-col justify-between gap-2 overflow-hidden">
                    {activeBannerUrl && !failedMediaUrls[activeBannerUrl] && (
                      <>
                        <img
                          src={activeBannerUrl}
                          alt={`${
                            isPlatformAdmin
                              ? "StudySpace Platform HQ"
                              : tenantMeta?.name || libraryName
                          } banner`}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedMediaUrls((prev) => ({
                              ...prev,
                              [activeBannerUrl]: true,
                            }))
                          }
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-b from-night/70 via-night/75 to-night/90"
                        />
                      </>
                    )}
                    <div className="relative z-10 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        {!isPlatformAdmin && isHydrating && !tenantMeta ? (
                          <div className="space-y-2 py-0.5 animate-pulse">
                            <div className="h-5 w-14 rounded-tag bg-white/15" />
                            <div className="h-5 w-40 rounded-tag bg-white/15" />
                            <div className="h-3.5 w-28 rounded-tag bg-white/10" />
                          </div>
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-tag bg-white/15 text-overline font-mono font-semibold text-lamp">
                              {isPlatformAdmin
                                ? "HQ"
                                : tenantMeta?.receiptPrefix || receiptPrefix}
                            </span>
                            <p className="mt-1.5 text-sm font-semibold text-white truncate">
                              {isPlatformAdmin
                                ? "StudySpace Platform HQ"
                                : tenantMeta?.name || libraryName || "StudySpace Library"}
                            </p>
                            <p className="text-overline text-white/80 truncate">
                              {isPlatformAdmin
                                ? "SaaS Operations"
                                : activeBranch
                                ? activeBranch.name
                                : "All Branches"}
                            </p>
                          </>
                        )}
                      </div>
                      <div className="w-10 h-10 rounded-control bg-white/12 border border-white/15 flex items-center justify-center text-white/85 overflow-hidden shrink-0">
                        {activeLogoUrl && !failedMediaUrls[activeLogoUrl] ? (
                          <img
                            src={activeLogoUrl}
                            alt={`${tenantMeta?.name || libraryName} logo`}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedMediaUrls((prev) => ({
                                ...prev,
                                [activeLogoUrl]: true,
                              }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Building2 className="w-4 h-4" />
                        )}
                      </div>
                    </div>

                    <div className="relative z-10 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label="Edit library banner, logo, and profile photo"
                        onClick={() => setMediaDrawerOpen(true)}
                        className="relative !min-h-9 lg:!min-h-8 !px-3 !py-1 !rounded-tag !bg-white/15 hover:!bg-white/25 !text-white !border !border-white/20 text-caption font-medium after:content-[''] after:absolute after:-inset-y-1 after:inset-x-0 lg:after:hidden"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>
                          {canModifySettings ? "Banner & Logo" : "Profile Photo"}
                        </span>
                      </Button>
                    </div>
                  </div>

                  {/* Current User Profile Row (Click to open My Profile) */}
                  <Button
                    type="button"
                    variant="ghost"
                    role="tab"
                    aria-selected={activeSection === "profile"}
                    onClick={() => openSection("profile")}
                    className={`w-full !min-h-[68px] !px-4 !py-3 !rounded-none !border-0 !justify-between !text-left !font-normal ${
                      activeSection === "profile"
                        ? "lg:!bg-accent-soft"
                        : "hover:!bg-sunken"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-full bg-sunken text-fg-2 font-semibold text-sm flex items-center justify-center overflow-hidden shrink-0">
                        {activeAvatarUrl && !failedMediaUrls[activeAvatarUrl] ? (
                          <img
                            src={activeAvatarUrl}
                            alt={userName}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedMediaUrls((prev) => ({
                                ...prev,
                                [activeAvatarUrl]: true,
                              }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          userInitials
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-fg truncate">
                          {userName}
                        </p>
                        <p className="text-caption text-fg-3 truncate">
                          {roleLabel}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-fg-3 shrink-0" />
                  </Button>
                </>
              );
            })()}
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
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-sunken transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-control bg-sunken text-fg-2 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-fg">
                    Privacy Policy
                  </p>
                  <p className="text-caption text-fg-3">
                    Data handling &amp; security practices
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-fg-3 shrink-0" />
            </Link>

            <Button
              type="button"
              variant="ghost"
              onClick={() => void logout()}
              className="w-full !min-h-[54px] !px-4 !py-3 !rounded-none !border-0 !border-t !border-line !justify-between !text-left hover:!bg-bad-bg/60"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-control bg-bad-bg text-bad flex items-center justify-center shrink-0">
                  <LogOut className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-bad">
                    Sign Out
                  </p>
                  <p className="text-caption text-fg-3">
                    End current session on this device
                  </p>
                </div>
              </div>
            </Button>
          </Section>
        </div>

        {/* Right Pane: Active Settings Module */}
        <div
          data-guide="settings-content"
          className={`space-y-4 min-w-0 ${
            mobileDetailOpen ? "block" : "hidden lg:block"
          }`}
        >
          {/* Mobile Sticky Back Bar (matches SubpageHeader h-14 standard) */}
          <SubpageHeader
            bleed="mobile-only"
            onBack={() => setMobileDetailOpen(false)}
            backAriaLabel="Settings"
            title={sectionTitles[activeSection]}
          />

          {activeSection === "profile" && <MyProfileCard />}

          {activeSection === "preferences" && (
            <Section variant="card" className="space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-line">
                <Languages className="w-4 h-4 text-accent" />
                <h2 className="text-sm font-semibold text-fg">
                  Appearance &amp; Language
                </h2>
              </div>
              <div className="flex flex-wrap gap-6">
                <div className="space-y-2 min-w-0">
                  <label className="block text-caption font-semibold text-fg-2">
                    Interface Language
                  </label>
                  <div
                    role="group"
                    aria-label="Language selector"
                    className="inline-flex flex-wrap max-w-full items-center gap-0.5 rounded-control border border-line bg-surface p-1 text-caption font-semibold"
                  >
                    {(
                      [
                        { code: "en", label: "English" },
                        { code: "mr", label: "मराठी" },
                        { code: "hi", label: "हिन्दी" },
                      ] as Array<{ code: SupportedLocale; label: string }>
                    ).map((lang) => (
                      <Button
                        key={lang.code}
                        type="button"
                        variant={locale === lang.code ? "primary" : "ghost"}
                        size="sm"
                        onClick={() => setLocale(lang.code)}
                        aria-pressed={locale === lang.code}
                        aria-label={`Switch language to ${lang.label}`}
                        className={`!min-h-10 lg:!min-h-9 !px-3 !py-1.5 !rounded-tag ${
                          locale === lang.code
                            ? "!bg-chip-active !text-chip-active-fg !border-transparent"
                            : "!border-transparent !text-fg-2 hover:!text-fg"
                        }`}
                      >
                        {lang.label}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 min-w-0">
                  <label className="block text-caption font-semibold text-fg-2">
                    Theme
                  </label>
                  <div
                    role="group"
                    aria-label="Theme selector"
                    className="inline-flex flex-wrap max-w-full items-center gap-0.5 rounded-control border border-line bg-surface p-1 text-caption font-semibold"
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
                        <Button
                          key={opt.value}
                          type="button"
                          variant={active ? "primary" : "ghost"}
                          size="sm"
                          onClick={() => setTheme(opt.value)}
                          aria-pressed={active}
                          aria-label={`Switch to ${opt.label} theme`}
                          className={`!min-h-10 lg:!min-h-9 !px-3 !py-1.5 !rounded-tag ${
                            active
                              ? "!bg-chip-active !text-chip-active-fg !border-transparent"
                              : "!border-transparent !text-fg-2 hover:!text-fg"
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{opt.label}</span>
                        </Button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </Section>
          )}

          {activeSection === "library" &&
            (canModifySettings ? (
              <Section variant="card" className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-line">
                <div className="flex items-center gap-2 text-fg">
                  <Building2 className="w-4 h-4 text-accent" />
                  <h2 className="font-semibold text-sm">Library Identity &amp; Multi-Tenant Scope</h2>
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-caption">
                <div>
                  <label className="block font-semibold text-fg-2 mb-1">
                    Library Name
                  </label>
                  <input
                    type="text"
                    value={libraryName}
                    onChange={(e) => setLibraryName(e.target.value)}
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-fg-2 mb-1">
                    Receipt Number Prefix
                  </label>
                  <input
                    type="text"
                    value={receiptPrefix}
                    onChange={(e) => setReceiptPrefix(e.target.value)}
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg font-mono text-base lg:text-sm focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-fg-2 mb-1">
                    Physical Address
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-fg-2 mb-1">
                    Helpdesk Phone
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-fg-2 mb-1">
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
                  <label className="block font-semibold text-fg-2 mb-1">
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
                  <label className="block font-semibold text-fg-2 mb-1">
                    Operational Timezone
                  </label>
                  <input
                    type="text"
                    value={timezone}
                    readOnly
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line bg-sunken text-fg-3 tabular-nums text-base lg:text-sm"
                  />
                </div>
                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <DriveMediaInput
                    id="settings-library-banner-url"
                    label="Library Banner URL (Google Drive or HTTPS link)"
                    value={bannerUrl}
                    disabled={!canModifySettings}
                    onChange={setBannerUrl}
                    previewShape="banner"
                  />
                  <DriveMediaInput
                    id="settings-library-logo-url"
                    label="Library Logo URL (Google Drive or HTTPS link)"
                    value={logoUrl}
                    disabled={!canModifySettings}
                    onChange={setLogoUrl}
                    previewShape="square"
                  />
                </div>
              </div>

              {/* Dashboard Focus Rules & Thresholds */}
              <div className="pt-4 border-t border-line space-y-4">
                <div>
                  <h3 className="text-overline font-semibold uppercase tracking-wider text-fg-2">
                    Dashboard Focus Rules &amp; Thresholds
                  </h3>
                  <p className="text-caption text-fg-3 mt-0.5">
                    Control time-of-day cutoff, reminder windows, and which focus recommendations appear on Home.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-caption">
                  <div>
                    <label className="block font-semibold text-fg-2 mb-1">
                      Daily Closing Cutoff (IST)
                    </label>
                    <input
                      type="time"
                      value={dailyClosingCutoffTime}
                      disabled={!canModifySettings}
                      onChange={(e) => setDailyClosingCutoffTime(e.target.value)}
                      className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-fg-2 mb-1">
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
                      className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-fg-2 mb-1">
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
                      className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-caption">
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
                      ["lead_followups_due", "Enquiry follow-ups due today"],
                      ["leads_new_uncontacted", "New enquiries waiting callback"],
                      ["leads_going_cold", "Open enquiries going cold"],
                    ] as Array<[FocusRuleId, string]>
                  ).map(([ruleId, label]) => {
                    const enabled = focusRulesConfig.enabledRules?.[ruleId] !== false;
                    return (
                      <label
                        key={ruleId}
                        className="min-h-11 px-3 py-2 rounded-control border border-line flex items-center justify-between gap-2 cursor-pointer hover:bg-sunken transition-colors"
                      >
                        <span className="font-medium text-fg">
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
                          className="w-4 h-4 accent-accent cursor-pointer"
                        />
                      </label>
                    );
                  })}
                </div>

                {/* Branch Holidays Calendar (SET-05) */}
                <div className="pt-4 border-t border-line space-y-2.5 text-caption">
                  <div className="font-semibold text-fg">
                    Library Holidays Calendar
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      value={holidayDate}
                      disabled={!canModifySettings}
                      onChange={(e) => setHolidayDate(e.target.value)}
                      className="min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
                    />
                    <input
                      type="text"
                      placeholder="Holiday name (e.g. Diwali)"
                      value={holidayName}
                      disabled={!canModifySettings}
                      onChange={(e) => setHolidayName(e.target.value)}
                      className="flex-1 min-w-[160px] min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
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
                          className="inline-flex items-center gap-2 px-2.5 py-1 rounded-tag bg-sunken text-fg-2 tabular-nums"
                        >
                          <span>{h.date} — {h.name}</span>
                          {canModifySettings && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Remove ${h.name}`}
                              onClick={() =>
                                setFocusRulesConfig((prev) => ({
                                  ...prev,
                                  holidays: (prev.holidays ?? []).filter((x) => x.date !== h.date),
                                }))
                              }
                              className="!w-7 !h-7 !min-h-7 !p-0 !border-transparent !text-bad hover:!bg-bad-bg !font-bold"
                            >
                              ×
                            </Button>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {canModifySettings && (
                <div className="lg:hidden sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3 bg-surface/95 backdrop-blur-sm border-t border-line shadow-lift flex justify-end">
                  <Button
                    onClick={handleSaveSettings}
                    disabled={isSaving}
                    size="lg"
                    className="w-full sm:w-auto"
                  >
                    <Save className="w-4 h-4" />
                    <span>{isSaving ? "Saving..." : "Save Changes"}</span>
                  </Button>
                </div>
              )}
            </Section>
            ) : (
              <AccessRestrictedCard
                title="Library Settings Restricted"
                description="Library identity, prefix, and dashboard rules are restricted to the library owner or authorized admin."
                backHref="/settings"
                backLabel="Back to Settings"
              />
            ))}

          {activeSection === "branches" &&
            (canModifySettings ? (
              <BranchManagementCard />
            ) : (
              <AccessRestrictedCard
                title="Branch Settings Restricted"
                description="Only the library owner or authorized manager can configure branches."
                backHref="/settings"
                backLabel="Back to Settings"
              />
            ))}

          {activeSection === "staff" &&
            (canViewTeam ? (
              <StaffManagementCard
                tenantId={currentTenantId}
                userRole={currentRole}
                onNotify={showToast}
              />
            ) : (
              <AccessRestrictedCard
                title="Team & Staff Restricted"
                description="Staff directory and invite controls require Team permission."
                backHref="/settings"
                backLabel="Back to Settings"
              />
            ))}

          {activeSection === "roles" &&
            (canModifySettings ? (
              <RolePermissionsMatrixCard activeRoleLabel={currentRole} />
            ) : (
              <AccessRestrictedCard
                title="Roles & Permissions Restricted"
                description="Permission matrix settings are restricted to the library owner."
                backHref="/settings"
                backLabel="Back to Settings"
              />
            ))}

          {activeSection === "security" &&
            (sessionUser?.canonicalRole === "LIBRARY_OWNER" ||
            currentRole === "OWNER" ? (
              <OwnerPinSecurityCard
                tenantId={currentTenantId}
                userRole={currentRole}
                onNotify={showToast}
              />
            ) : (
              <AccessRestrictedCard
                title="Owner PIN Security Restricted"
                description="Owner PIN setup and override governance are restricted to the library owner."
                backHref="/settings"
                backLabel="Back to Settings"
              />
            ))}

          {activeSection === "modules" &&
            (canModifySettings ? (
              <ModulesSettingsCard
                modules={modules}
                subscriptionTier={tenantMeta?.subscriptionPlan ?? null}
                addons={tenantMeta?.subscriptionAddons}
                canModifySettings={canModifySettings}
                onRefresh={retryHydration}
                showToast={showToast}
              />
            ) : (
              <AccessRestrictedCard
                title="Modules Configuration Restricted"
                description="Enabling or disabling workspace modules requires Library Settings permission."
                backHref="/settings"
                backLabel="Back to Settings"
              />
            ))}

          {activeSection === "plans" &&
            (canManagePlans || canModifySettings ? (
              <ShiftsAndPlansCard
                shifts={shifts}
                shiftsEnabled={shiftsEnabled}
                plans={plans}
                branches={branches}
                students={students}
                canModifySettings={canModifySettings}
                canManagePlans={canManagePlans}
                currentTenantId={currentTenantId}
                currentRole={currentRole}
                onRefresh={retryHydration}
                showToast={showToast}
              />
            ) : (
              <AccessRestrictedCard
                title="Shifts & Plans Restricted"
                description="Editing shifts and fee catalogues requires Plan Catalogue permission."
                backHref="/settings"
                backLabel="Back to Settings"
              />
            ))}

          {activeSection === "leads" &&
            (canSetupLeads ? (
              <LeadsSetupCard canConfigure={canSetupLeads} showToast={showToast} />
            ) : (
              <AccessRestrictedCard
                title="Enquiry Playbook Setup Restricted"
                description="Pipeline stage and playbook configuration requires Enquiry Setup permission."
                backHref="/settings"
                backLabel="Back to Settings"
              />
            ))}
        </div>
      </div>

      <BrandMediaDrawer
        isOpen={mediaDrawerOpen}
        onClose={() => setMediaDrawerOpen(false)}
        canModifyLibraryBrand={canModifySettings}
        libraryName={
          isPlatformAdmin ? "StudySpace Platform HQ" : tenantMeta?.name || libraryName
        }
        receiptPrefix={
          isPlatformAdmin ? "HQ" : tenantMeta?.receiptPrefix || receiptPrefix
        }
        branchName={
          isPlatformAdmin
            ? "SaaS Operations"
            : activeBranch
            ? activeBranch.name
            : "All Branches"
        }
        userName={userName}
        userInitials={userInitials}
        roleLabel={roleLabel}
        initialBannerUrl={tenantMeta?.bannerUrl || bannerUrl}
        initialLogoUrl={tenantMeta?.logoUrl || logoUrl}
        initialAvatarUrl={sessionUser?.avatarUrl}
        onSave={handleSaveBrandMedia}
      />
    </div>
  );
}
