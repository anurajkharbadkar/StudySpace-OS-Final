"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Menu,
  Building2,
  Search,
  MapPin,
  Lock,
  MoreHorizontal,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useOptionalTopbarActions } from "@/context/TopbarActionsContext";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { OfflineSyncChip } from "@/components/ui/OfflineSyncChip";

export default function TopNavbar({
  onMenuClick,
  onOpenCommandPalette,
}: {
  onMenuClick: () => void;
  onOpenCommandPalette?: () => void;
}) {
  const {
    currentTenantId,
    tenantMeta,
    isHydrating,
    isAuthReady,
    branches,
    currentBranchId,
    setCurrentBranchId,
    sessionUser,
    showToast,
  } = useStudySpace();
  const topbarActions = useOptionalTopbarActions();
  const mobileMenuItems = topbarActions?.config.menuItems ?? [];
  const hideMobileSearch = Boolean(topbarActions?.config.hideMobileSearch);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [menuOpen]);

  const authReady = isAuthReady !== false;
  const isAuthenticatedCookie = Boolean(sessionUser?.authenticatedByCookie);
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const isOwnerOrAdmin =
    sessionUser?.canonicalRole === "LIBRARY_OWNER" || isPlatformAdmin;
  const isBranchLocked =
    isAuthenticatedCookie &&
    !isOwnerOrAdmin &&
    sessionUser?.branchAccessMode === "LOCKED" &&
    Boolean(sessionUser?.defaultBranchId);

  const pathname = usePathname();
  const isLibraryLoading =
    !authReady || (isHydrating && !tenantMeta && !isPlatformAdmin);
  const libraryTitle = isPlatformAdmin
    ? "StudySpace Platform HQ"
    : tenantMeta
    ? `${tenantMeta.name} (${tenantMeta.receiptPrefix})`
    : currentTenantId === "tenant-zenith"
    ? "Zenith Reading Hall (ZNT)"
    : "Study Library";

  const getMobileModuleTitle = (): string => {
    if (!pathname || pathname === "/" || pathname.startsWith("/dashboard")) {
      return libraryTitle;
    }
    if (pathname.startsWith("/seats")) return "Seat Matrix";
    if (pathname.startsWith("/students/")) return "Student Profile";
    if (pathname.startsWith("/students")) return "Student Registry";
    if (pathname.startsWith("/admissions")) return "New Admission";
    if (pathname.startsWith("/attendance")) return "Attendance Terminal";
    if (pathname.startsWith("/payments")) return "Payments & Daily Closing";
    if (pathname.startsWith("/memberships")) return "Membership Lifecycle";
    if (pathname.startsWith("/expenses")) return "Operating Expenses";
    if (pathname.startsWith("/reports")) return "Reports & Data Exports";
    if (pathname.startsWith("/settings")) return "Settings";
    if (pathname.startsWith("/admin")) return "Platform Admin Console";
    return libraryTitle;
  };

  const mobileTitle = getMobileModuleTitle();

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
    <header className="h-14 bg-white border-b border-[#E2E8F0] px-3 sm:px-6 flex items-center justify-between gap-2 sticky top-0 z-30 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
      {/* Left section: mobile hamburger + module/library title + branch selector */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <button
          onClick={onMenuClick}
          className="lg:hidden min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0D2137] transition-colors shrink-0 cursor-pointer"
          aria-label="Toggle navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Mobile (< lg): Module Title in Topbar (no icon) | Desktop (lg+): Global Library Name */}
        <h1 className="lg:hidden max-w-[220px] truncate text-base font-bold tracking-tight text-[#0D2137] dark:text-slate-100">
          {isLibraryLoading &&
          (!pathname || pathname === "/" || pathname.startsWith("/dashboard")) ? (
            <span
              className="inline-block h-4 w-36 rounded bg-slate-200 animate-pulse align-middle"
              aria-label="Loading library"
            />
          ) : (
            mobileTitle
          )}
        </h1>
        <div className="hidden lg:flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#E6F7F5] border border-[#99E2D8] flex items-center justify-center text-[#00A896] shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          {isLibraryLoading ? (
            <span
              className="inline-block h-4 w-40 rounded bg-slate-200 animate-pulse"
              aria-label="Loading library"
            />
          ) : (
            <span className="truncate text-sm font-bold text-[#0D2137] dark:text-slate-100">
              {libraryTitle}
            </span>
          )}
        </div>

        {/* Multi-Branch Switcher (Tenant operators only, not Platform Admin) */}
        {authReady && !isPlatformAdmin && activeBranches.length > 0 && (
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

      {/* Right: Spotlight Command Palette Trigger + Mobile Overflow Menu */}
      <div className="flex items-center gap-1.5 shrink-0">
        {onOpenCommandPalette && (
          <>
            <OfflineSyncChip />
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

            {!hideMobileSearch && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                aria-label="Open quick search"
                className="md:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0D2137] transition-colors cursor-pointer shrink-0"
              >
                <Search className="w-4 h-4" />
              </button>
            )}
          </>
        )}

        {mobileMenuItems.length > 0 && (
          <div ref={menuRef} className="relative lg:hidden">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="More actions"
              aria-expanded={menuOpen}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#475569] hover:text-[#0D2137] hover:bg-[#F8FAFC] transition-colors cursor-pointer shrink-0"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1.5 w-48 rounded-xl border border-[#E2E8F0] bg-white shadow-xl py-1 z-50"
              >
                {mobileMenuItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        item.onClick();
                      }}
                      className="w-full min-h-[42px] px-3.5 py-2 text-left text-xs font-semibold text-[#0D2137] hover:bg-[#F8FAFC] flex items-center gap-2.5 cursor-pointer"
                    >
                      {Icon && <Icon className="w-4 h-4 text-[#00A896] shrink-0" />}
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
