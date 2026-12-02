"use client";

import React, { useEffect, useRef, useState } from "react";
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
  ChevronDown,
  Check,
  ShieldCheck,
  Lock,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useTheme, type ThemePreference } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import type { SupportedLocale } from "@/lib/i18n/translations";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { StaffManagementCard } from "@/components/settings/StaffManagementCard";
import { RolePermissionsMatrixCard } from "@/components/settings/RolePermissionsMatrixCard";
import { OwnerPinSecurityCard } from "@/components/settings/OwnerPinSecurityCard";
import { formatPaise, rupeesToPaise } from "@/lib/money";

type SettingsTab = "general" | "access" | "plans";
type AccessSubView = "staff" | "roles" | "security";

export default function SettingsPage() {
  const { currentTenantId, currentRole, plans, shifts, showToast, hasUserPermission } =
    useStudySpace();
  const { theme, setTheme } = useTheme();
  const { locale, setLocale } = useLanguage();

  const [activeTab, setActiveTab] = useState<SettingsTab>("general");
  const [accessSubView, setAccessSubView] = useState<AccessSubView>("staff");
  const [accessMenuOpen, setAccessMenuOpen] = useState(false);
  const accessMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!accessMenuOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        accessMenuRef.current &&
        !accessMenuRef.current.contains(event.target as Node)
      ) {
        setAccessMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAccessMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [accessMenuOpen]);

  const isZenith = currentTenantId === "tenant-zenith";
  const [libraryName, setLibraryName] = useState(
    isZenith ? "Zenith Reading Hall" : "Apex Study Library"
  );
  const [receiptPrefix, setReceiptPrefix] = useState(isZenith ? "ZNT" : "APX");
  const [address, setAddress] = useState(
    isZenith
      ? "Tower 4, North Campus, Metro Pillar 12"
      : "Plot 42, Civil Lines, University Circle"
  );
  const [phone, setPhone] = useState(
    isZenith ? "+91 98765 00002" : "+91 98765 00001"
  );
  const timezone = "Asia/Kolkata (IST +05:30)";
  const [isSaving, setIsSaving] = useState(false);

  const canModifySettings = hasUserPermission("SETTINGS_MODIFY");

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

  const accessViews: Array<{
    id: AccessSubView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: "staff",
      label: "Staff Directory",
      icon: Users,
    },
    {
      id: "roles",
      label: "Roles & Permissions",
      icon: ShieldCheck,
    },
    {
      id: "security",
      label: "Security & PIN",
      icon: Lock,
    },
  ];

  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader
        title="Settings & Access"
        icon={Settings}
        subtitle="Manage library branding, team access, custom permissions, and Owner Security PIN."
        inlineOnMobile
        actions={
          activeTab === "general" ? (
            <button
              type="button"
              onClick={handleSaveSettings}
              disabled={isSaving || !canModifySettings}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span className="hidden sm:inline">{isSaving ? "Saving..." : "Save Changes"}</span>
              <span className="sm:hidden">{isSaving ? "Saving..." : "Save"}</span>
            </button>
          ) : null
        }
      />

      {/* Progressive Disclosure Tabs */}
      <div
        role="tablist"
        aria-label="Settings sections"
        className="relative flex flex-wrap items-center gap-1.5 pb-2 border-b border-[#E2E8F0] dark:border-slate-800"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "general"}
          onClick={() => {
            setActiveTab("general");
            setAccessMenuOpen(false);
          }}
          className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            activeTab === "general"
              ? "bg-[#00A896] text-white shadow-2xs"
              : "text-[#64748B] dark:text-slate-400 hover:text-[#0D2137] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <Building2 className={`w-3.5 h-3.5 ${activeTab === "general" ? "text-white" : ""}`} />
          <span>General</span>
        </button>

        {/* Tab itself acts as the dropdown trigger */}
        <div ref={accessMenuRef} className="sm:relative shrink-0">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "access"}
            aria-haspopup="menu"
            aria-expanded={accessMenuOpen}
            onClick={() => {
              if (activeTab !== "access") {
                setActiveTab("access");
                setAccessMenuOpen(true);
              } else {
                setAccessMenuOpen((prev) => !prev);
              }
            }}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeTab === "access"
                ? "bg-[#00A896] text-white shadow-2xs"
                : "text-[#64748B] dark:text-slate-400 hover:text-[#0D2137] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <Users className={`w-3.5 h-3.5 ${activeTab === "access" ? "text-white" : ""}`} />
            <span>Users &amp; Access</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${
                accessMenuOpen ? "rotate-180" : ""
              } ${activeTab === "access" ? "text-white" : ""}`}
            />
          </button>

          {accessMenuOpen && (
            <div
              role="menu"
              aria-label="Users & Access views"
              className="absolute left-0 right-0 top-full mt-2 sm:right-auto sm:w-56 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg p-1.5 z-40 space-y-1"
            >
              {accessViews.map((item) => {
                const ItemIcon = item.icon;
                const isSelected = activeTab === "access" && accessSubView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    onClick={() => {
                      setActiveTab("access");
                      setAccessSubView(item.id);
                      setAccessMenuOpen(false);
                    }}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#E6F7F5] dark:bg-[#00A896]/15 text-[#007A6E] dark:text-[#2DD4BF]"
                        : "text-[#0D2137] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ItemIcon
                        className={`w-4 h-4 shrink-0 ${
                          isSelected
                            ? "text-[#00A896]"
                            : "text-[#64748B] dark:text-slate-400"
                        }`}
                      />
                      <span className="text-xs font-semibold truncate">
                        {item.label}
                      </span>
                    </div>
                    {isSelected && (
                      <Check className="w-4 h-4 shrink-0 text-[#00A896]" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "plans"}
          onClick={() => {
            setActiveTab("plans");
            setAccessMenuOpen(false);
          }}
          className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            activeTab === "plans"
              ? "bg-[#00A896] text-white shadow-2xs"
              : "text-[#64748B] dark:text-slate-400 hover:text-[#0D2137] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <Clock className={`w-3.5 h-3.5 ${activeTab === "plans" ? "text-white" : ""}`} />
          <span>Shifts &amp; Plans</span>
        </button>
      </div>

      {/* Tab 1: General & Appearance */}
      {activeTab === "general" && (
        <div className="space-y-5">
          {/* Appearance & Language Preferences */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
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
          </div>

          {/* Library Branding & Tenant Profile */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center gap-2 text-[#0D2137] dark:text-white">
              <Building2 className="w-4 h-4 text-[#00A896]" />
              <h2 className="font-bold text-sm">Library Identity &amp; Multi-Tenant Scope</h2>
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
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-hidden focus:border-[#00A896]"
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
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono focus:outline-hidden focus:border-[#00A896]"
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
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-hidden focus:border-[#00A896]"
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
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums focus:outline-hidden focus:border-[#00A896]"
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
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-mono tabular-nums"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Users, Roles & Permissions (Controlled via tab dropdown) */}
      {activeTab === "access" && (
        <div className="space-y-5">
          {accessSubView === "staff" && (
            <StaffManagementCard
              tenantId={currentTenantId}
              userRole={currentRole}
              onNotify={showToast}
            />
          )}

          {accessSubView === "roles" && (
            <RolePermissionsMatrixCard activeRoleLabel={currentRole} />
          )}

          {accessSubView === "security" && (
            <OwnerPinSecurityCard
              tenantId={currentTenantId}
              userRole={currentRole}
              onNotify={showToast}
            />
          )}
        </div>
      )}

      {/* Tab 5: Shifts & Membership Plans */}
      {activeTab === "plans" && (
        <div className="space-y-5">
          {/* Shift Operating Hours */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center gap-2 text-[#0D2137] dark:text-white">
              <Clock className="w-4 h-4 text-[#00A896]" />
              <h2 className="font-bold text-sm">Shift Schedules &amp; Slot Definitions</h2>
            </div>

            <div className="lg:hidden divide-y divide-[#F1F5F9] dark:divide-slate-800">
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
                  <Badge variant="active">ACTIVE</Badge>
                </div>
              ))}
            </div>

            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 text-[11px] uppercase tracking-wider">
                    <th className="py-2.5 px-3">Shift Name</th>
                    <th className="py-2.5 px-3">Code</th>
                    <th className="py-2.5 px-3">Operating Window</th>
                    <th className="py-2.5 px-3">Midnight Crossing</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {shifts.map((sh) => (
                    <tr key={sh.id}>
                      <td className="py-3 px-3 font-semibold text-[#0D2137] dark:text-white">
                        {sh.name}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-500">{sh.code}</td>
                      <td className="py-3 px-3 font-mono text-slate-700 dark:text-slate-300">
                        {sh.startTime} – {sh.endTime}
                      </td>
                      <td className="py-3 px-3">
                        {sh.crossesMidnight ? (
                          <span className="text-amber-600 font-semibold text-[11px]">
                            Yes (22:00 – 06:00)
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">No</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <Badge variant="active">ACTIVE</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Membership Plans Configuration */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center gap-2 text-[#0D2137] dark:text-white">
              <Receipt className="w-4 h-4 text-[#00A896]" />
              <h2 className="font-bold text-sm">Membership Plans &amp; Pricing</h2>
            </div>

            <div className="lg:hidden divide-y divide-[#F1F5F9] dark:divide-slate-800">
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
                    {pl.popular && <Badge variant="available">POPULAR</Badge>}
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 text-[11px] uppercase tracking-wider">
                    <th className="py-2.5 px-3">Plan Name</th>
                    <th className="py-2.5 px-3">Duration (Days)</th>
                    <th className="py-2.5 px-3">Base Fee</th>
                    <th className="py-2.5 px-3">Popular Tag</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {plans.map((pl) => (
                    <tr key={pl.id}>
                      <td className="py-3 px-3 font-semibold text-[#0D2137] dark:text-white">
                        {pl.name}
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                        {pl.durationDays} Days
                      </td>
                      <td className="py-3 px-3 font-bold font-mono tabular-nums text-[#0D2137] dark:text-white">
                        {formatPaise(pl.basePricePaise ?? rupeesToPaise(pl.basePrice))}
                      </td>
                      <td className="py-3 px-3">
                        {pl.popular ? (
                          <Badge variant="available">POPULAR</Badge>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
