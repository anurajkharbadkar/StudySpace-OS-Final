"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  ChevronRight,
  ShieldCheck,
  LogOut,
  X,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useLanguage } from "@/context/LanguageContext";
import { Dropdown } from "@/components/ui/Dropdown";
import { Button } from "@/components/ui/Button";
import {
  APP_NAV_GROUP_LABELS,
  getAppNavItems,
  type AppNavGroup,
} from "@/lib/domain/app-nav";

export default function Sidebar({ isOpen, onClose }: { isOpen?: boolean; onClose?: () => void }) {
  const pathname = usePathname();
  const {
    expiringMembershipsCount,
    currentlyInsideCount,
    duesOutstandingCount,
    currentTenantId,
    tenantMeta,
    isHydrating,
    isAuthReady,
    branches,
    currentBranchId,
    setCurrentBranchId,
    sessionUser,
    currentRole,
    hasUserPermission,
    totalSeatsCount,
    logout,
    showToast,
  } = useStudySpace();
  const { locale, t } = useLanguage();

  // Drawer behaviour below lg: Escape closes, body scroll is locked while open.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [isOpen, onClose]);

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const canViewLeads = authReady && !isPlatformAdmin && hasUserPermission("LEAD_VIEW");
  const [leadsDueCount, setLeadsDueCount] = useState(0);
  const [avatarLoadErrorUrl, setAvatarLoadErrorUrl] = useState<string | null>(null);
  const [logoLoadErrorUrl, setLogoLoadErrorUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!canViewLeads) return;
    let cancelled = false;
    fetch("/api/student-leads?limit=25")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d?.summary?.dueNow) {
          setLeadsDueCount(Number(d.summary.dueNow) || 0);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canViewLeads, pathname]);
  const isSidebarLoading =
    !authReady || (isHydrating && !tenantMeta && !isPlatformAdmin);
  const isZenith = currentTenantId === "tenant-zenith";
  const tenantName = isPlatformAdmin
    ? "StudySpace Platform HQ"
    : tenantMeta?.name || (isZenith ? "Zenith Reading Hall" : "Study Library");
  const tenantSeats = `${totalSeatsCount} Seats`;

  const activeBranches = branches.filter((b) => b.isActive);
  const activeBranchObj =
    currentBranchId === "ALL"
      ? null
      : branches.find((b) => b.id === currentBranchId) || null;
  const isBranchLocked =
    Boolean(sessionUser?.authenticatedByCookie) &&
    sessionUser?.canonicalRole !== "LIBRARY_OWNER" &&
    sessionUser?.canonicalRole !== "PLATFORM_ADMIN" &&
    sessionUser?.branchAccessMode === "LOCKED" &&
    Boolean(sessionUser?.defaultBranchId);

  const navItems = getAppNavItems({
    isPlatformAdmin,
    locale,
    labels: t.nav,
    hasPermission: hasUserPermission,
    expiringMembershipsCount,
    leadsDueCount,
    currentlyInsideCount,
    duesOutstandingCount,
  });

  const navGroups: AppNavGroup[] = isPlatformAdmin
    ? ["platform"]
    : ["operations", "finance", "workspace"];

  const visibleGroups = navGroups
    .map((group) => ({
      group,
      label: APP_NAV_GROUP_LABELS[group],
      items: navItems.filter((item) => item.group === group),
    }))
    .filter((section) => section.items.length > 0);

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-night/50 z-40 lg:hidden backdrop-blur-xs"
        />
      )}

      <aside
        aria-label="Main navigation"
        className={`fixed top-0 bottom-0 left-0 z-40 w-[18rem] max-w-[85vw] lg:w-[72px] xl:w-[232px] bg-night text-white flex flex-col transition-transform duration-200 ease-in-out lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="h-14 flex items-center pl-5 pr-2 lg:px-0 lg:justify-center xl:justify-start xl:pl-5 xl:pr-4 gap-3 border-b border-white/10 shrink-0">
          <div className="w-9 h-9 rounded-control bg-accent flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5 text-on-accent" strokeWidth={1.75} />
          </div>
          <div className="flex-1 min-w-0 block lg:hidden xl:block">
            <div className="font-display font-bold text-base tracking-tight flex items-center gap-1.5">
              <span>StudySpace</span>
              <span className="text-overline uppercase tracking-[0.07em] bg-white/12 text-lamp px-1.5 rounded-tag">
                OS
              </span>
            </div>
            <p className="text-caption text-white/70">Study Library Suite</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="lg:hidden !text-white/80 hover:!text-white hover:!bg-white/10"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </Button>
        </div>

        {/* Tenant & Branch Card (hidden in compact 72px tablet rail) */}
        <div className="block lg:hidden xl:block p-3.5 mx-3 my-3 rounded-card bg-white/5 border border-white/10 space-y-2">
          {isSidebarLoading ? (
            <div
              className="flex items-center justify-between gap-2"
              aria-label="Loading workspace"
            >
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="h-3.5 w-32 rounded-tag bg-white/15 animate-pulse" />
                <div className="h-3 w-24 rounded-tag bg-white/10 animate-pulse" />
              </div>
              <div className="h-5 w-14 rounded-tag bg-white/10 animate-pulse shrink-0" />
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {!isPlatformAdmin &&
                  tenantMeta?.logoUrl &&
                  logoLoadErrorUrl !== tenantMeta.logoUrl && (
                    <img
                      src={tenantMeta.logoUrl}
                      alt={`${tenantName} logo`}
                      referrerPolicy="no-referrer"
                      onError={() => setLogoLoadErrorUrl(tenantMeta.logoUrl || null)}
                      className="w-8 h-8 rounded-control object-cover border border-white/15 shrink-0"
                    />
                  )}
                <div className="truncate">
                  <p className="text-caption font-semibold text-white truncate">
                    {tenantName}
                  </p>
                  <p className="text-caption text-lamp mt-0.5 truncate">
                    {isPlatformAdmin
                      ? "SaaS Operations Console"
                      : activeBranchObj
                      ? `${activeBranchObj.name} (${activeBranchObj.code})`
                      : activeBranches.length > 1
                      ? `All Branches (${activeBranches.length})`
                      : "Main Branch"}
                  </p>
                </div>
              </div>
              {!isPlatformAdmin && (
                <span className="text-caption text-white/85 tabular-nums bg-white/10 px-2 py-0.5 rounded-tag shrink-0">
                  {tenantSeats}
                </span>
              )}
            </div>
          )}

          {!isPlatformAdmin && activeBranches.length > 0 && !isBranchLocked && (
            <Dropdown
              ariaLabel="Sidebar active branch"
              triggerVariant="dark"
              surface="dark"
              fullWidth
              wrapperClassName="sm:hidden"
              menuWidthClassName="w-full"
              className="min-h-9 rounded-control px-2.5 text-caption font-medium"
              value={currentBranchId}
              onChange={(next) => {
                setCurrentBranchId(next);
                const match = branches.find((b) => b.id === next);
                showToast(
                  next === "ALL"
                    ? "Showing all branches across the library."
                    : `Switched branch view to: ${
                        match ? `${match.name} (${match.code})` : next
                      }`,
                  "info"
                );
              }}
              options={[
                {
                  value: "ALL",
                  label: `All Branches (${activeBranches.length})`,
                },
                ...activeBranches.map((b) => ({
                  value: b.id,
                  label: `${b.name} (${b.code})`,
                })),
              ]}
            />
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-2.5 xl:px-3 py-2 overflow-y-auto space-y-3 lg:space-y-2 xl:space-y-3">
          {!authReady ? (
            <div
              className="space-y-1.5 px-1 py-1"
              aria-label="Loading navigation"
              aria-busy="true"
            >
              {[0, 1, 2, 3].map((slot) => (
                <div
                  key={slot}
                  className="h-11 rounded-control bg-white/10 animate-pulse"
                />
              ))}
            </div>
          ) : (
            visibleGroups.map((section, sectionIdx) => (
              <div
                key={section.group}
                role="group"
                aria-label={section.label}
                className="space-y-0.5"
              >
                {sectionIdx > 0 && (
                  <div
                    aria-hidden="true"
                    className="hidden lg:block xl:hidden mx-2 my-2 border-t border-white/10"
                  />
                )}
                <p
                  className={`block lg:hidden xl:block px-3.5 text-overline uppercase tracking-[0.06em] font-semibold text-white/45 ${
                    sectionIdx === 0 ? "pt-1 pb-1" : "pt-2 pb-1"
                  }`}
                >
                  {section.label}
                </p>
                {section.items.map((item) => {
                  const hasMoreSpecificMatch = navItems.some(
                    (other) =>
                      other.href !== item.href &&
                      other.href.startsWith(`${item.href}/`) &&
                      (pathname === other.href || pathname.startsWith(`${other.href}/`))
                  );
                  const isActive =
                    !hasMoreSpecificMatch &&
                    (pathname === item.href ||
                      (item.href !== "/dashboard" &&
                        pathname.startsWith(`${item.href}/`)));
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onClose}
                      title={item.name}
                      aria-label={item.name}
                      aria-current={isActive ? "page" : undefined}
                      className={`relative flex items-center lg:justify-center xl:justify-start px-3.5 lg:px-0 xl:px-3.5 min-h-11 rounded-control text-sm transition-colors duration-[120ms] group ${
                        isActive
                          ? "bg-white/12 text-white font-semibold"
                          : "text-white/75 hover:text-white hover:bg-white/10 font-medium"
                      }`}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-brand"
                        />
                      )}
                      <div className="flex items-center gap-3">
                        <span className="relative inline-flex items-center justify-center shrink-0">
                          <Icon
                            className={`w-5 h-5 ${
                              isActive ? "text-white" : "text-white/70"
                            }`}
                          />
                        </span>
                        <span className="relative inline-flex items-center lg:hidden xl:inline-flex">
                          <span>{item.name}</span>
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ))
          )}
        </nav>

        {/* Staff / Operator Profile Footer */}
        <div className="p-3 lg:px-2 xl:p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/10 flex lg:flex-col xl:flex-row items-center justify-between gap-2 shrink-0 bg-night">
          <Link
            href="/settings"
            onClick={onClose}
            title={sessionUser?.fullName || "Settings"}
            className="flex lg:justify-center xl:justify-start items-center gap-3 min-w-0 flex-1 rounded-control p-1.5 hover:bg-white/10 transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-white/12 flex items-center justify-center font-semibold text-caption text-white overflow-hidden shrink-0">
              {!authReady || (isHydrating && !sessionUser) ? (
                "--"
              ) : sessionUser?.avatarUrl && avatarLoadErrorUrl !== sessionUser.avatarUrl ? (
                <img
                  src={sessionUser.avatarUrl}
                  alt={sessionUser.fullName || "Profile photo"}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarLoadErrorUrl(sessionUser.avatarUrl || null)}
                  className="w-full h-full object-cover"
                />
              ) : (
                (sessionUser?.fullName || "Desk")
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((p) => p[0] ?? "")
                  .join("")
                  .toUpperCase() || "D"
              )}
            </div>
            <div className="min-w-0 block lg:hidden xl:block">
              {!authReady || (isHydrating && !sessionUser) ? (
                <div className="space-y-1.5">
                  <div className="h-3 w-24 rounded-tag bg-white/15 animate-pulse" />
                  <div className="h-2.5 w-16 rounded-tag bg-white/10 animate-pulse" />
                </div>
              ) : (
                <>
                  <p className="text-caption font-semibold text-white truncate">
                    {sessionUser?.fullName || "StudySpace Desk"}
                  </p>
                  <p className="text-caption text-white/75 flex items-center gap-1 truncate">
                    <ShieldCheck className="w-3.5 h-3.5 text-lamp shrink-0" />
                    <span className="truncate">{currentRole}</span>
                  </p>
                </>
              )}
            </div>
          </Link>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => void logout()}
            aria-label="Sign out"
            title="Sign out"
            className="!text-white/80 hover:!text-bad-dot hover:!bg-white/10"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.75} />
          </Button>
        </div>
      </aside>
    </>
  );
}
