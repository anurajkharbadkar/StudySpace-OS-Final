"use client";

import React from "react";
import { Menu, Building2, Search } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";

export default function TopNavbar({
  onMenuClick,
  onOpenCommandPalette,
}: {
  onMenuClick: () => void;
  onOpenCommandPalette?: () => void;
}) {
  const { currentTenantId, setCurrentTenantId, showToast } = useStudySpace();

  const handleToggleTenant = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextTenant = e.target.value;
    setCurrentTenantId(nextTenant);
    showToast(
      `Switched active tenant to: ${
        nextTenant === "tenant-zenith"
          ? "Zenith Reading Hall"
          : "Apex Study Library"
      }`,
      "info"
    );
  };

  return (
    <header className="h-16 bg-white border-b border-[#E2E8F0] px-3 sm:px-6 flex items-center justify-between gap-2 sticky top-0 z-30 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
      {/* Left section: mobile hamburger + tenant selector */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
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
          <select
            value={currentTenantId}
            onChange={handleToggleTenant}
            aria-label="Select active library tenant"
            className="max-w-[210px] sm:max-w-none truncate text-sm font-bold text-[#0D2137] bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden cursor-pointer py-1"
          >
            <option value="tenant-apex">Apex Study Library (APX)</option>
            <option value="tenant-zenith">Zenith Reading Hall (ZNT)</option>
          </select>
        </div>
      </div>

      {/* Right: Spotlight Command Palette Trigger */}
      {onOpenCommandPalette && (
        <>
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="hidden md:flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-slate-100/80 hover:bg-slate-200/60 border border-slate-200/80 text-slate-500 hover:text-slate-800 text-xs transition-all cursor-pointer shadow-2xs group whitespace-nowrap shrink-0"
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

          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Open quick search"
            className="md:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0D2137] transition-colors cursor-pointer shrink-0"
          >
            <Search className="w-4 h-4" />
          </button>
        </>
      )}
    </header>
  );
}
