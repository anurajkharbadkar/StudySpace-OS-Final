"use client";

import React from "react";
import {
  Menu,
  Building2,
  Sun,
  Moon,
  Monitor,
  Search,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useTheme, type ThemePreference } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import type { SupportedLocale } from "@/lib/i18n/translations";

export default function TopNavbar({
  onMenuClick,
  onOpenCommandPalette,
}: {
  onMenuClick: () => void;
  onOpenCommandPalette?: () => void;
}) {
  const { currentTenantId, setCurrentTenantId, showToast } = useStudySpace();
  const { theme, setTheme } = useTheme();
  const { locale, setLocale } = useLanguage();

  const isZenith = currentTenantId === "tenant-zenith";
  const tenantLocation = isZenith ? "North Campus | Metro Pillar 12" : "Mukherjee Nagar | Branch #1";

  const handleToggleTenant = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextTenant = e.target.value;
    setCurrentTenantId(nextTenant);
    showToast(`Switched active tenant to: ${nextTenant === "tenant-zenith" ? "Zenith Reading Hall" : "Apex Study Library"}`, "info");
  };

  const themeOptions: Array<{
    value: ThemePreference;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];

  return (
    <header className="h-16 bg-white border-b border-[#E2E8F0] px-3 sm:px-6 flex items-center justify-between gap-2 sticky top-0 z-30 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
      {/* Left section: mobile hamburger + title + tenant selector */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          onClick={onMenuClick}
          className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0D2137] transition-colors shrink-0"
          aria-label="Toggle navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#E6F7F5] border border-[#99E2D8] hidden sm:flex items-center justify-center text-[#00A896] shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <select
                value={currentTenantId}
                onChange={handleToggleTenant}
                aria-label="Select active library tenant"
                className="max-w-[148px] sm:max-w-none truncate text-xs sm:text-sm font-bold text-[#0D2137] bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden cursor-pointer"
              >
                <option value="tenant-apex">Apex Study Library (APX)</option>
                <option value="tenant-zenith">Zenith Reading Hall (ZNT)</option>
              </select>
            </div>
            <p className="text-[11px] text-[#64748B] hidden sm:block mt-0.5 truncate">
              {tenantLocation}
            </p>
          </div>
        </div>
      </div>

      {/* Middle: Spotlight Command Palette Trigger */}
      <button
        type="button"
        onClick={onOpenCommandPalette}
        className="hidden md:flex items-center gap-3 px-3.5 py-1.5 rounded-xl bg-slate-100/80 hover:bg-slate-200/60 border border-slate-200/80 text-slate-500 hover:text-slate-800 text-xs transition-all cursor-pointer shadow-2xs group"
      >
        <span className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-[#00A896] animate-pulse" />
          <span className="font-medium text-slate-600 group-hover:text-slate-900">
            Quick Jump or Action...
          </span>
        </span>
        <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-slate-400 group-hover:text-slate-600 shadow-2xs">
          ⌘K
        </kbd>
      </button>

      {/* Right action dock: Mobile Search + Theme Switcher */}
      <div className="flex items-center gap-1.5 shrink-0">
        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Open quick search"
            className="md:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0D2137] transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
        )}

        <div
          role="group"
          aria-label="Language selector"
          className="inline-flex items-center rounded-xl border border-[#E2E8F0] bg-white p-0.5 text-xs font-semibold shrink-0"
        >
          {(
            [
              { code: "en", short: "EN", label: "English" },
              { code: "mr", short: "मरा", label: "Marathi" },
              { code: "hi", short: "हिं", label: "Hindi" },
            ] as Array<{ code: SupportedLocale; short: string; label: string }>
          ).map((lang) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => setLocale(lang.code)}
              aria-pressed={locale === lang.code}
              aria-label={`Switch language to ${lang.label}`}
              className={`px-2 py-1.5 rounded-lg transition-colors cursor-pointer ${
                locale === lang.code
                  ? "bg-[#0D2137] text-white"
                  : "text-[#64748B] hover:text-[#0D2137]"
              }`}
            >
              {lang.short}
            </button>
          ))}
        </div>

        <div
          role="group"
          aria-label="Theme selector"
          className="inline-flex items-center rounded-xl border border-[#E2E8F0] bg-white p-0.5 text-xs font-semibold shrink-0"
        >
        {themeOptions.map((opt) => {
          const Icon = opt.icon;
          const active = theme === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setTheme(opt.value)}
              aria-pressed={active}
              aria-label={`Switch to ${opt.label} theme`}
              title={`${opt.label} theme`}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                active
                  ? "bg-[#00A896] text-white"
                  : "text-[#64748B] hover:text-[#0D2137]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{opt.label}</span>
            </button>
          );
        })}
        </div>
      </div>
    </header>
  );
}
