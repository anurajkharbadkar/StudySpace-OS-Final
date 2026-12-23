"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Menu,
  Building2,
  MapPin,
  Lock,
  MoreVertical,
  Sun,
  Moon,
  HelpCircle,
  Settings,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useTheme } from "@/context/ThemeContext";
import { useOptionalTopbarActions } from "@/context/TopbarActionsContext";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { OfflineSyncChip } from "@/components/ui/OfflineSyncChip";
import { Button, buttonClasses } from "@/components/ui/Button";
import { ProfileMenu } from "./ProfileMenu";

export default function TopNavbar({
  onMenuClick,
  onOpenCommandPalette,
  onOpenHelp,
}: {
  onMenuClick: () => void;
  onOpenCommandPalette?: () => void;
  onOpenHelp?: () => void;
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
    currentRole,
    logout,
    showToast,
  } = useStudySpace();
  const { resolvedTheme, setTheme } = useTheme();
  const topbarActions = useOptionalTopbarActions();
  const mobileMenuItems = topbarActions?.config.menuItems ?? [];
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
  const isHomeRoute =
    !pathname || pathname === "/" || pathname.startsWith("/dashboard");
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
    if (pathname.startsWith("/seats/builder")) return "Seat Map Builder";
    if (pathname.startsWith("/seats")) return "Seat Matrix";
    if (pathname.startsWith("/lockers")) return "Lockers";
    if (pathname.startsWith("/waitlist")) return "Seat Waitlist";
    if (pathname.startsWith("/students/")) return "Student Profile";
    if (pathname.startsWith("/students")) return "Student Registry";
    if (pathname.startsWith("/admissions/new")) return "New Admission";
    if (pathname.startsWith("/admissions")) return "Admissions & Approvals";
    if (pathname.startsWith("/requests")) return "Student Requests";
    if (pathname.startsWith("/notices")) return "Notices & Broadcasts";
    if (pathname.startsWith("/leads/")) return "Lead Profile";
    if (pathname.startsWith("/leads")) return "Leads Pipeline";
    if (pathname.startsWith("/helpdesk")) return "Helpdesk";
    if (pathname.startsWith("/attendance")) return "Attendance Terminal";
    if (pathname.startsWith("/payments/closings")) return "Daily Cash Closings";
    if (pathname.startsWith("/payments/controls")) return "Finance Controls";
    if (pathname.startsWith("/payments")) return "Payments & Ledger";
    if (pathname.startsWith("/memberships")) return "Membership Lifecycle";
    if (pathname.startsWith("/expenses")) return "Operating Expenses";
    if (pathname.startsWith("/reports")) return "Reports & Data Exports";
    if (pathname.startsWith("/setup")) return "Guided Setup";
    if (pathname.startsWith("/public-page")) return "Public Page";
    if (pathname.startsWith("/student-app")) return "Student App";
    if (pathname.startsWith("/subscription")) return "Subscription & Plans";
    if (pathname.startsWith("/settings")) return "Settings";
    if (pathname.startsWith("/more")) return "More";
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
  const selectedBranch =
    currentBranchId && currentBranchId !== "ALL"
      ? branches.find((b) => b.id === currentBranchId)
      : branches.find((b) => b.isDefault) || activeBranches[0] || branches[0];
  const branchScopeLabel = isPlatformAdmin
    ? "Platform Scope"
    : isBranchLocked
    ? lockedBranch?.name || lockedBranch?.code || "Locked Branch"
    : currentBranchId === "ALL" && activeBranches.length > 1
    ? `All Branches (${activeBranches.length})`
    : selectedBranch?.name || "";

  return (
    <header className="min-h-12 sm:min-h-14 pt-[env(safe-area-inset-top)] bg-surface border-b border-line px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sticky top-0 z-30">
      {/* Left section: mobile hamburger + module/library title + branch selector */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onMenuClick}
          className="lg:hidden relative !w-9 !h-9 !p-0 -ml-1.5 !border-0 !bg-transparent !text-ink hover:!bg-sunken after:content-[''] after:absolute after:-inset-1"
          aria-label="Toggle navigation menu"
        >
          <Menu className="w-5 h-5" strokeWidth={1.75} />
        </Button>

        {/* Mobile (< lg): Module Title in Topbar | Desktop (lg+): Library Name */}
        <h1 className="lg:hidden min-w-0 flex-1 truncate text-row font-medium text-ink">
          {isLibraryLoading && isHomeRoute ? (
            <span
              className="inline-block h-4 w-36 rounded-tag bg-sunken animate-pulse align-middle"
              aria-label="Loading library"
            />
          ) : (
            mobileTitle
          )}
        </h1>
        <div className="hidden lg:flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-tag bg-accent-soft border border-line flex items-center justify-center text-accent shrink-0">
            <Building2 className="w-4 h-4" strokeWidth={1.75} />
          </div>
          {isLibraryLoading ? (
            <span
              className="inline-block h-4 w-40 rounded-tag bg-sunken animate-pulse"
              aria-label="Loading library"
            />
          ) : (
            <span className="truncate text-row font-medium text-ink">
              {libraryTitle}
            </span>
          )}
        </div>

        {/* Multi-Branch Switcher */}
        {authReady && !isPlatformAdmin && activeBranches.length > 0 && (
          <div className="hidden sm:flex items-center gap-1.5 pl-2 border-l border-line min-w-0">
            {isBranchLocked ? (
              <span
                title="Branch locked by staff assignment"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-tag bg-sunken text-caption font-medium text-fg whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5 text-fg-3" strokeWidth={1.75} />
                <span>{lockedBranch ? lockedBranch.code : "Locked Branch"}</span>
              </span>
            ) : (
              <div className="flex items-center gap-1 text-caption text-fg-3">
                <MapPin className="w-3.5 h-3.5 text-accent shrink-0" strokeWidth={1.75} />
                <SelectDropdown
                  variant="ghost"
                  value={currentBranchId}
                  onChange={handleBranchChange}
                  aria-label="Select active branch"
                  className="max-w-[175px] truncate text-caption font-semibold"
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

      {/* Right: Sync Status + Desktop Quick Utilities + Profile Menu + Mobile Page Overflow */}
      <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
        {authReady && <OfflineSyncChip />}

        <div className="hidden lg:flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            aria-label={
              resolvedTheme === "dark"
                ? "Switch to light mode"
                : "Switch to dark mode"
            }
            title={
              resolvedTheme === "dark"
                ? "Switch to light mode"
                : "Switch to dark mode"
            }
            className="!w-9 !h-9 !p-0 !border-0 !bg-transparent !text-ink-2 hover:!text-ink hover:!bg-sunken"
          >
            {resolvedTheme === "dark" ? (
              <Sun className="w-[18px] h-[18px]" strokeWidth={1.75} />
            ) : (
              <Moon className="w-[18px] h-[18px]" strokeWidth={1.75} />
            )}
          </Button>

          {authReady && onOpenHelp && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onOpenHelp}
              aria-label="Help and guide"
              title="Help & Guide"
              className="!w-9 !h-9 !p-0 !border-0 !bg-transparent !text-ink-2 hover:!text-ink hover:!bg-sunken"
            >
              <HelpCircle className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </Button>
          )}

          {authReady && (
            <Link
              href="/settings"
              aria-label="Settings"
              title="Settings"
              className={buttonClasses({
                variant: "ghost",
                size: "icon",
                className:
                  "!w-9 !h-9 !p-0 !border-0 !bg-transparent !text-ink-2 hover:!text-ink hover:!bg-sunken",
              })}
            >
              <Settings className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </Link>
          )}
        </div>

        <div className={isHomeRoute ? "shrink-0" : "hidden lg:block shrink-0"}>
          <ProfileMenu
            sessionUser={sessionUser}
            currentRole={currentRole}
            branchScopeLabel={branchScopeLabel}
            publicBranchSlug={selectedBranch?.slug}
            subscriptionTier={tenantMeta?.subscriptionPlan}
            isLoading={!authReady || (isHydrating && !sessionUser && !isPlatformAdmin)}
            isPlatformAdmin={isPlatformAdmin}
            onOpenCommandPalette={authReady ? onOpenCommandPalette : undefined}
            onOpenHelp={authReady ? onOpenHelp : undefined}
            onLogout={logout}
          />
        </div>

        {mobileMenuItems.length > 0 && (
          <div ref={menuRef} className="relative lg:hidden">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="More actions"
              aria-expanded={menuOpen}
              className="relative !w-9 !h-9 !p-0 -mr-1 !border-0 !bg-transparent !text-ink-2 hover:!text-ink hover:!bg-sunken after:content-[''] after:absolute after:-inset-1"
            >
              <MoreVertical className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </Button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1.5 w-52 rounded-control border border-line bg-surface shadow-lift p-2 z-40 space-y-0.5"
              >
                {mobileMenuItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      variant="ghost"
                      size="sm"
                      icon={Icon}
                      onClick={() => {
                        setMenuOpen(false);
                        item.onClick();
                      }}
                      className="w-full !justify-start !border-0 !text-ink hover:!bg-sunken"
                    >
                      <span className="truncate">{item.label}</span>
                    </Button>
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
