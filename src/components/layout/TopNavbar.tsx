"use client";

import React from "react";
import { Menu, Building2, Search, MapPin, Lock } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { SelectDropdown } from "@/components/ui/Dropdown";

export default function TopNavbar({
  onMenuClick,
  onOpenCommandPalette,
}: {
  onMenuClick: () => void;
  onOpenCommandPalette?: () => void;
}) {
  const {
    currentTenantId,
    setCurrentTenantId,
    branches,
    currentBranchId,
    setCurrentBranchId,
    sessionUser,
    showToast,
  } = useStudySpace();

  const isAuthenticatedCookie = Boolean(sessionUser?.authenticatedByCookie);
  const isPlatformAdmin = sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const isOwnerOrAdmin =
    sessionUser?.canonicalRole === "LIBRARY_OWNER" || isPlatformAdmin;
  const isBranchLocked =
    isAuthenticatedCookie &&
    !isOwnerOrAdmin &&
    sessionUser?.branchAccessMode === "LOCKED" &&
    Boolean(sessionUser?.defaultBranchId);

  const canSwitchTenant = !isAuthenticatedCookie || isPlatformAdmin;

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

  const handleBranchChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextBranch = e.target.value;
    setCurrentBranchId(nextBranch);
    if (nextBranch === "ALL") {
      showToast("Showing all branches across the library.", "info");
    } else {
      const match = branches.find((b) => b.id === nextBranch);
      showToast(
        `Switched branch view to: ${match ? `${match.name} (${match.code})` : nextBranch}`,
        "info"
      );
    }
  };

  const activeBranches = branches.filter((b) => b.isActive);
  const lockedBranch = branches.find(
    (b) => b.id === (sessionUser?.defaultBranchId || currentBranchId)
  );

  return (
    <header className="h-16 bg-white border-b border-[#E2E8F0] px-3 sm:px-6 flex items-center justify-between gap-2 sticky top-0 z-30 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
      {/* Left section: mobile hamburger + tenant selector + branch selector */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <button
          onClick={onMenuClick}
          className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0D2137] transition-colors shrink-0 cursor-pointer"
          aria-label="Toggle navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#E6F7F5] border border-[#99E2D8] hidden sm:flex items-center justify-center text-[#00A896] shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          {canSwitchTenant ? (
            <SelectDropdown
              variant="ghost"
              value={currentTenantId}
              onChange={handleToggleTenant}
              aria-label="Select active library tenant"
              className="max-w-[165px] sm:max-w-[230px] truncate"
            >
              <option value="tenant-apex">Apex Study Library (APX)</option>
              <option value="tenant-zenith">Zenith Reading Hall (ZNT)</option>
            </SelectDropdown>
          ) : (
            <span className="max-w-[165px] sm:max-w-none truncate text-xs sm:text-sm font-bold text-[#0D2137]">
              {currentTenantId === "tenant-zenith"
                ? "Zenith Reading Hall (ZNT)"
                : "Apex Study Library (APX)"}
            </span>
          )}
        </div>

        {/* Multi-Branch Switcher */}
        {activeBranches.length > 0 && (
          <div className="hidden sm:flex items-center gap-1.5 pl-2 border-l border-[#E2E8F0] min-w-0">
            {isBranchLocked ? (
              <span
                title="Branch locked by staff assignment"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1F5F9] text-[11px] font-semibold text-[#0D2137] whitespace-nowrap"
              >
                <Lock className="w-3 h-3 text-[#64748B]" />
                <span>{lockedBranch ? lockedBranch.code : "Locked Branch"}</span>
              </span>
            ) : (
              <div className="flex items-center gap-1 text-xs text-[#64748B]">
                <MapPin className="w-3.5 h-3.5 text-[#00A896] shrink-0" />
                <SelectDropdown
                  variant="ghost"
                  value={currentBranchId}
                  onChange={handleBranchChange}
                  aria-label="Select active branch"
                  className="max-w-[175px] truncate text-xs font-semibold"
                >
                  <option value="ALL">All Branches ({activeBranches.length})</option>
                  {activeBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </SelectDropdown>
              </div>
            )}
          </div>
        )}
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
            className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0D2137] transition-colors cursor-pointer shrink-0"
          >
            <Search className="w-4 h-4" />
          </button>
        </>
      )}
    </header>
  );
}
