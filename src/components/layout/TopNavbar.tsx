"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Menu,
  Building2,
  Lock,
  MoreVertical,
  Sun,
  Moon,
  HelpCircle,
  Settings,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import { useOptionalTopbarActions } from "@/context/TopbarActionsContext";
import { Dropdown } from "@/components/ui/Dropdown";
import { OfflineSyncChip } from "@/components/ui/OfflineSyncChip";
import { Button, buttonClasses } from "@/components/ui/Button";
import { GuidingDot } from "@/components/ui/GuidingDot";
import { getAppNavItems, getHighestNavAttentionDot } from "@/lib/domain/app-nav";
import { ProfileMenu } from "./ProfileMenu";

const TOPBAR_MENU_WIDTH = 224;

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
    modules,
    hasUserPermission,
    expiringMembershipsCount,
    studentsNeedsActionCount,
    leadsDueCount,
    currentlyInsideCount,
    duesOutstandingCount,
    pendingAdmissionsCount,
    waitingWaitlistCount,
    overstaysCount,
    pendingRequestsCount,
    openHelpdeskCount,
    logout,
    showToast,
  } = useStudySpace();
  const { locale, t } = useLanguage();
  const { resolvedTheme, setTheme } = useTheme();
  const topbarActions = useOptionalTopbarActions();
  const mobileMenuItems = topbarActions?.config.menuItems ?? [];
  const [menuOpen, setMenuOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuCoords, setMenuCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  const updateMenuPosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect || typeof window === "undefined") return;
    const width = Math.min(TOPBAR_MENU_WIDTH, window.innerWidth - 16);
    const left = Math.max(
      8,
      Math.min(rect.right - width, window.innerWidth - width - 8)
    );
    const top = Math.min(rect.bottom + 6, Math.max(8, window.innerHeight - 200));
    setMenuCoords({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!menuOpen) return;
    updateMenuPosition();
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [menuOpen, updateMenuPosition]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setMenuOpen(false);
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

  const handleBranchChange = (nextBranch: string) => {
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
  const showBranchTitleDropdown =
    authReady && !isPlatformAdmin && !isBranchLocked && activeBranches.length > 0;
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

  const menuAttentionDot = useMemo(
    () =>
      getHighestNavAttentionDot(
        getAppNavItems({
          isPlatformAdmin:
            authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN",
          locale,
          labels: t.nav,
          hasPermission: hasUserPermission,
          modules,
          expiringMembershipsCount,
          studentsNeedsActionCount,
          leadsDueCount: leadsDueCount ?? 0,
          currentlyInsideCount,
          duesOutstandingCount,
          pendingAdmissionsCount,
          waitingWaitlistCount,
          overstaysCount,
          pendingRequestsCount,
          openHelpdeskCount,
        })
      ),
    [
      authReady,
      sessionUser?.canonicalRole,
      locale,
      t.nav,
      hasUserPermission,
      modules,
      expiringMembershipsCount,
      studentsNeedsActionCount,
      leadsDueCount,
      currentlyInsideCount,
      duesOutstandingCount,
      pendingAdmissionsCount,
      waitingWaitlistCount,
      overstaysCount,
      pendingRequestsCount,
      openHelpdeskCount,
    ]
  );

  return (
    <header className="min-h-14 sm:min-h-16 pt-[calc(0.625rem+env(safe-area-inset-top))] pb-2.5 sm:py-3 bg-surface border-b border-line px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sticky top-0 z-30">
      {/* Left section: mobile hamburger + persistent workspace identity + branch selector */}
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
          {menuAttentionDot && (
            <GuidingDot
              tone={menuAttentionDot}
              size="xs"
              placement="inset-top-right"
              ringSurface="surface"
            />
          )}
        </Button>

        {/* Persistent Workspace Identity (acts as branch switcher dropdown when multi-branch) */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 lg:flex-initial">
          <div className="w-7 h-7 rounded-tag bg-accent-soft border border-line flex items-center justify-center text-accent shrink-0">
            <Building2 className="w-4 h-4" strokeWidth={1.75} />
          </div>
          {isLibraryLoading ? (
            <span
              className="inline-block h-4 w-32 sm:w-40 rounded-tag bg-sunken animate-pulse"
              aria-label="Loading library"
            />
          ) : showBranchTitleDropdown ? (
            <Dropdown
              triggerVariant="ghost"
              size="sm"
              menuAlign="left"
              triggerLabel={libraryTitle}
              value={currentBranchId}
              onChange={handleBranchChange}
              ariaLabel={`Select active branch (${branchScopeLabel || libraryTitle})`}
              menuAriaLabel="Select active branch"
              options={[
                { value: "ALL", label: `All Branches (${activeBranches.length})` },
                ...activeBranches.map((b) => ({
                  value: b.id,
                  label: `${b.name} (${b.code})`,
                })),
              ]}
              wrapperClassName="min-w-0"
              className="!border-0 !bg-transparent hover:!bg-sunken/70 !px-1.5 !-mx-1.5 !py-1 !min-h-8 !rounded-tag !text-row !font-medium !text-ink"
            />
          ) : (
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <span className="truncate text-row font-medium text-ink">
                {libraryTitle}
              </span>
              {authReady && !isPlatformAdmin && isBranchLocked && (
                <span
                  title={`Branch locked: ${lockedBranch ? lockedBranch.code : "Locked Branch"}`}
                  className="inline-flex items-center text-fg-3 shrink-0"
                >
                  <Lock className="w-3.5 h-3.5" strokeWidth={1.75} />
                </span>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Right: Sync Status + Desktop Utilities + Profile Menu (Home on mobile, all routes desktop) + Subpage 3-dot Menu (Mobile) */}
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
            onNotify={showToast}
            onLogout={logout}
          />
        </div>

        {!isHomeRoute && mobileMenuItems.length > 0 && (
          <div ref={triggerRef} className="relative lg:hidden">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="More actions"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="relative !w-9 !h-9 !p-0 -mr-1 !border-0 !bg-transparent !text-ink-2 hover:!text-ink hover:!bg-sunken after:content-[''] after:absolute after:-inset-1"
            >
              <MoreVertical className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </Button>

            {menuOpen &&
              typeof document !== "undefined" &&
              createPortal(
                <div
                  ref={menuRef}
                  role="menu"
                  aria-label="More actions"
                  style={{
                    position: "fixed",
                    top: menuCoords.top,
                    left: menuCoords.left,
                    width: TOPBAR_MENU_WIDTH,
                  }}
                  className="rounded-control border border-line bg-surface shadow-lift p-2 z-[65] space-y-0.5"
                >
                  {mobileMenuItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        variant="ghost"
                        size="md"
                        icon={Icon}
                        onClick={() => {
                          setMenuOpen(false);
                          item.onClick();
                        }}
                        className="!flex w-full !justify-start !text-left !border-0 !text-row !font-medium !text-ink hover:!bg-sunken"
                      >
                        <span className="min-w-0 flex-1 text-left truncate">
                          {item.label}
                        </span>
                      </Button>
                    );
                  })}
                </div>,
                document.body
              )}
          </div>
        )}
      </div>
    </header>
  );
}
