"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  UserPlus,
  Grid3X3,
  CheckSquare,
  CreditCard,
  BookOpen,
  ChevronRight,
  ShieldCheck,
  Receipt,
  Wallet,
  BarChart3,
  Settings,
  LogOut,
  X,
  LifeBuoy,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useLanguage } from "@/context/LanguageContext";
import { Dropdown } from "@/components/ui/Dropdown";
import { sortShiftsChronologically } from "@/lib/domain/overstay";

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
    occupiedSeatsCount,
    totalSeatsCount,
    shifts,
    selectedShiftId,
    setSelectedShiftId,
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
  const sortedShifts = sortShiftsChronologically(shifts);
  const activeShift =
    sortedShifts.find((s) => s.id === selectedShiftId) || sortedShifts[0];
  const occupancyPct =
    totalSeatsCount > 0 ? Math.round((occupiedSeatsCount / totalSeatsCount) * 100) : 0;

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

  type SidebarNavItem = {
    name: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    visible?: boolean;
    dotVariant?: "teal" | "amber" | "red";
    dotLabel?: string;
  };

  const rawNavItems: SidebarNavItem[] = isPlatformAdmin
    ? [
        {
          name: "Platform Console",
          href: "/admin",
          icon: ShieldCheck,
          visible: true,
        },
        {
          name: "Settings",
          href: "/settings",
          icon: Settings,
          visible: true,
        },
      ]
    : [
        {
          name: locale === "en" ? "Dashboard" : t.nav.home,
          href: "/dashboard",
          icon: LayoutDashboard,
          visible: true,
        },
        {
          name: locale === "en" ? "Students" : t.nav.members,
          href: "/students",
          icon: Users,
          visible: true,
          dotVariant: expiringMembershipsCount > 0 ? "amber" : undefined,
          dotLabel:
            expiringMembershipsCount > 0
              ? `${expiringMembershipsCount} expiring`
              : undefined,
        },
        {
          name: "Memberships",
          href: "/memberships",
          icon: Receipt,
          visible: true,
        },
        {
          name: "Leads",
          href: "/leads",
          icon: UserPlus,
          visible: hasUserPermission("LEAD_VIEW"),
          dotVariant: leadsDueCount > 0 ? "amber" : undefined,
          dotLabel:
            leadsDueCount > 0 ? `${leadsDueCount} follow-ups due` : undefined,
        },
        {
          name: locale === "en" ? "Seat Map" : t.nav.seats,
          href: "/seats",
          icon: Grid3X3,
          visible: true,
        },
        {
          name: locale === "en" ? "Attendance" : t.nav.attendance,
          href: "/attendance",
          icon: CheckSquare,
          visible: true,
          dotVariant: currentlyInsideCount > 0 ? "teal" : undefined,
          dotLabel:
            currentlyInsideCount > 0
              ? `${currentlyInsideCount} currently inside`
              : undefined,
        },
        {
          name: locale === "en" ? "Payments & Ledger" : t.nav.money,
          href: "/payments",
          icon: CreditCard,
          visible: true,
          dotVariant: duesOutstandingCount > 0 ? "red" : undefined,
          dotLabel:
            duesOutstandingCount > 0
              ? `${duesOutstandingCount} pending dues`
              : undefined,
        },
        {
          name: "Expenses",
          href: "/expenses",
          icon: Wallet,
          visible:
            hasUserPermission("EXPENSE_CREATE") ||
            hasUserPermission("REPORTS_FINANCIAL_VIEW"),
        },
        {
          name: locale === "en" ? "Reports & Exports" : t.nav.reports,
          href: "/reports",
          icon: BarChart3,
          visible:
            hasUserPermission("REPORTS_FINANCIAL_VIEW") ||
            hasUserPermission("CSV_EXPORT"),
        },
        {
          name: "Helpdesk",
          href: "/helpdesk",
          icon: LifeBuoy,
          visible: true,
        },
        {
          name: locale === "en" ? "Settings" : t.nav.settings,
          href: "/settings",
          icon: Settings,
          visible: true,
        },
  ];
  const navItems = rawNavItems.filter((item) => item.visible !== false);

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-navy/50 z-40 lg:hidden backdrop-blur-xs"
        />
      )}

      <aside
        aria-label="Main navigation"
        className={`fixed top-0 bottom-0 left-0 z-40 w-[18rem] max-w-[85vw] lg:w-[72px] xl:w-64 bg-navy text-white flex flex-col transition-transform duration-200 ease-in-out lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="h-14 flex items-center pl-5 pr-2 lg:px-0 lg:justify-center xl:justify-start xl:pl-5 xl:pr-4 gap-3 border-b border-white/10 shrink-0">
          <div className="w-9 h-9 rounded-control bg-brand flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5 text-white" strokeWidth={1.75} />
          </div>
          <div className="flex-1 min-w-0 block lg:hidden xl:block">
            <div className="font-bold text-base tracking-tight flex items-center gap-1.5">
              <span>StudySpace</span>
              <span className="text-overline uppercase tracking-[0.06em] bg-white/12 text-brand px-1.5 rounded-tag">
                OS
              </span>
            </div>
            <p className="text-caption text-white/60">Study Library Suite</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="lg:hidden w-11 h-11 flex items-center justify-center rounded-control text-white/75 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>

        {/* Tenant & Branch Card (hidden in compact 72px tablet rail) */}
        <div className="block lg:hidden xl:block p-3.5 mx-3 my-3 rounded-container bg-white/5 border border-white/10 space-y-2">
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
              <div className="truncate">
                <p className="text-caption font-semibold text-white truncate">
                  {tenantName}
                </p>
                <p className="text-caption text-brand flex items-center gap-1.5 mt-0.5 truncate">
                  <span className="w-1.5 h-1.5 rounded-full bg-ok-dot shrink-0" />
                  <span className="truncate">
                    {isPlatformAdmin
                      ? "SaaS Operations Console"
                      : activeBranchObj
                      ? `${activeBranchObj.name} (${activeBranchObj.code})`
                      : activeBranches.length > 1
                      ? `All Branches (${activeBranches.length})`
                      : "Main Branch"}
                  </span>
                </p>
              </div>
              {!isPlatformAdmin && (
                <span className="text-caption text-white/80 tabular-nums bg-white/10 px-2 py-0.5 rounded-tag shrink-0">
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
        <nav className="flex-1 px-2.5 xl:px-3 py-2 space-y-1 overflow-y-auto">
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
            navItems.map((item) => {
              const isActive =
                pathname === item.href ||
                (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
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
                      {item.dotVariant && (
                        <span
                          title={item.dotLabel}
                          aria-label={item.dotLabel}
                          className={`xl:hidden lg:block hidden absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ${
                            item.dotVariant === "teal"
                              ? "bg-brand"
                              : item.dotVariant === "amber"
                              ? "bg-warn-dot"
                              : "bg-bad-dot"
                          }`}
                        />
                      )}
                    </span>
                    <span className="relative inline-flex items-center lg:hidden xl:inline-flex">
                      {item.dotVariant && (
                        <span
                          title={item.dotLabel}
                          aria-label={item.dotLabel}
                          className={`mr-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                            isActive
                              ? "bg-white"
                              : item.dotVariant === "teal"
                              ? "bg-brand"
                              : item.dotVariant === "amber"
                              ? "bg-warn-dot"
                              : "bg-bad-dot"
                          }`}
                        />
                      )}
                      <span>{item.name}</span>
                    </span>
                  </div>
                </Link>
              );
            })
          )}
        </nav>

        {/* Shift Live Indicator (full sidebar + mobile drawer only) */}
        {authReady && !isPlatformAdmin && (
          <div className="block lg:hidden xl:block p-3 mx-3 mb-3 rounded-container bg-white/5 border border-white/10 space-y-2.5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-caption">
                <label
                  htmlFor="sidebar-shift-select"
                  className="text-caption text-white/65 shrink-0"
                >
                  Current Shift
                </label>
                {activeShift && (
                  <span className="font-mono text-caption text-white/80 tabular-nums shrink-0">
                    {activeShift.code}
                  </span>
                )}
              </div>
              {sortedShifts.length > 0 ? (
                <Dropdown
                  id="sidebar-shift-select"
                  ariaLabel="Current Shift"
                  triggerVariant="dark"
                  surface="dark"
                  fullWidth
                  menuPlacement="top"
                  menuAlign="left"
                  menuWidthClassName="w-full"
                  className="min-h-11 xl:min-h-9 px-2.5 py-1 text-caption font-medium tabular-nums rounded-control"
                  value={activeShift?.id || selectedShiftId}
                  onChange={(nextShiftId) => setSelectedShiftId(nextShiftId)}
                  options={sortedShifts.map((s) => ({
                    value: s.id,
                    label: `${s.name} (${s.startTime})`,
                  }))}
                />
              ) : (
                <p className="text-caption text-white/50">No shifts configured</p>
              )}
            </div>
            <Link
              href="/seats"
              onClick={onClose}
              className="block group focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-tag"
              title={
                activeShift
                  ? `Open Seat Map for ${activeShift.name}`
                  : "Open Seat Map for current shift"
              }
            >
              <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-brand h-full transition-all duration-300"
                  style={{ width: `${occupancyPct}%` }}
                />
              </div>
              <div className="flex justify-between text-caption text-white/65 group-hover:text-white transition-colors mt-1.5">
                <span>Occupancy Rate</span>
                <span className="tabular-nums text-brand">
                  {occupancyPct}% ({occupiedSeatsCount}/{totalSeatsCount})
                </span>
              </div>
            </Link>
          </div>
        )}

        {/* Staff / Operator Profile Footer */}
        <div className="p-3 lg:px-2 xl:p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/10 flex lg:flex-col xl:flex-row items-center justify-between gap-2 shrink-0 bg-navy">
          <Link
            href="/settings"
            onClick={onClose}
            title={sessionUser?.fullName || "Settings"}
            className="flex lg:justify-center xl:justify-start items-center gap-3 min-w-0 flex-1 rounded-control p-1.5 hover:bg-white/10 transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-white/12 flex items-center justify-center font-semibold text-caption text-white shrink-0">
              {!authReady || (isHydrating && !sessionUser)
                ? "--"
                : (sessionUser?.fullName || "Desk")
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0] ?? "")
                    .join("")
                    .toUpperCase() || "D"}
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
                  <p className="text-caption text-white/65 flex items-center gap-1 truncate">
                    <ShieldCheck className="w-3.5 h-3.5 text-brand shrink-0" />
                    <span className="truncate">{currentRole}</span>
                  </p>
                </>
              )}
            </div>
          </Link>
          <button
            type="button"
            onClick={() => void logout()}
            aria-label="Sign out"
            title="Sign out"
            className="w-10 h-10 flex items-center justify-center rounded-control text-white/75 hover:text-bad-dot hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
      </aside>
    </>
  );
}
