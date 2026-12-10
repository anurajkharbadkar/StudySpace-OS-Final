"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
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
  const isSidebarLoading =
    !authReady || (isHydrating && !tenantMeta && !isPlatformAdmin);
  const isZenith = currentTenantId === "tenant-zenith";
  const tenantName = isPlatformAdmin
    ? "StudySpace Platform HQ"
    : tenantMeta?.name || (isZenith ? "Zenith Reading Hall" : "Study Library");
  const tenantSeats = `${totalSeatsCount} Seats`;
  const activeShift = shifts.find((s) => s.id === selectedShiftId) || shifts[0];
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
      name: locale === "en" ? "Attendance" : t.nav.attendance,
      href: "/attendance",
      icon: CheckSquare,
      visible: true,
      dotVariant: currentlyInsideCount > 0 ? "teal" : undefined,
      dotLabel: currentlyInsideCount > 0 ? `${currentlyInsideCount} currently inside` : undefined,
    },
    {
      name: locale === "en" ? "Seat Map" : t.nav.seats,
      href: "/seats",
      icon: Grid3X3,
      visible: true,
    },
    {
      name: locale === "en" ? "Students" : t.nav.members,
      href: "/students",
      icon: Users,
      visible: true,
      dotVariant: expiringMembershipsCount > 0 ? "amber" : undefined,
      dotLabel: expiringMembershipsCount > 0 ? `${expiringMembershipsCount} expiring` : undefined,
    },
    {
      name: "Memberships",
      href: "/memberships",
      icon: Receipt,
      visible: true,
    },
    {
      name: locale === "en" ? "Payments & Ledger" : t.nav.money,
      href: "/payments",
      icon: CreditCard,
      visible: true,
      dotVariant: duesOutstandingCount > 0 ? "red" : undefined,
      dotLabel: duesOutstandingCount > 0 ? `${duesOutstandingCount} pending dues` : undefined,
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
      name: "Helpdesk & Leads",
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
          className="fixed inset-0 bg-[#0D2137]/60 z-40 lg:hidden backdrop-blur-xs"
        />
      )}

      <aside
        aria-label="Main navigation"
        className={`fixed top-0 bottom-0 left-0 z-40 w-[18rem] max-w-[85vw] lg:w-64 bg-[#0D2137] text-white flex flex-col transition-transform duration-200 ease-in-out lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 flex items-center pl-6 pr-2 lg:pr-6 gap-3 border-b border-white/10 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-[#00A896] flex items-center justify-center shadow-lg shadow-[#00A896]/20 shrink-0">
            <BookOpen className="w-5 h-5 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-bold text-base tracking-tight flex items-center gap-1.5">
              <span>StudySpace</span>
              <span className="text-[10px] font-bold uppercase tracking-wider bg-[#00A896]/30 text-[#00A896] px-1.5 py-0.2 rounded border border-[#00A896]/40">
                OS
              </span>
            </div>
            <p className="text-xs text-slate-400 font-medium">Study Library Suite</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tenant & Branch Card */}
        <div className="p-4 mx-3 my-3 rounded-xl bg-white/5 border border-white/10 space-y-2">
          {isSidebarLoading ? (
            <div className="flex items-center justify-between gap-2" aria-label="Loading workspace">
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="h-3.5 w-32 rounded bg-white/15 animate-pulse" />
                <div className="h-3 w-24 rounded bg-white/10 animate-pulse" />
              </div>
              <div className="h-5 w-14 rounded bg-white/10 animate-pulse shrink-0" />
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="truncate">
                <p className="text-xs font-semibold text-white truncate">{tenantName}</p>
                <p className="text-[11px] text-[#00A896] flex items-center gap-1 mt-0.5 truncate">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse shrink-0" />
                  <span className="truncate">
                    {isPlatformAdmin
                      ? "SaaS Operations Console"
                      : activeBranchObj
                      ? `${activeBranchObj.name} (${activeBranchObj.code})`
                      : activeBranches.length > 1
                      ? `All Branches (${activeBranches.length})`
                      : "Main Branch | Active"}
                  </span>
                </p>
              </div>
              {!isPlatformAdmin && (
                <span className="text-[11px] text-slate-300 font-mono tabular-nums bg-white/10 px-1.5 py-0.5 rounded shrink-0">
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
              className="min-h-[36px] rounded-lg px-2.5 text-xs font-medium"
              value={currentBranchId}
              onChange={(next) => {
                setCurrentBranchId(next);
                const match = branches.find((b) => b.id === next);
                showToast(
                  next === "ALL"
                    ? "Showing all branches across the library."
                    : `Switched branch view to: ${match ? `${match.name} (${match.code})` : next}`,
                  "info"
                );
              }}
              options={[
                { value: "ALL", label: `All Branches (${activeBranches.length})` },
                ...activeBranches.map((b) => ({
                  value: b.id,
                  label: `${b.name} (${b.code})`,
                })),
              ]}
            />
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
          {!authReady ? (
            <div className="space-y-1.5 px-1 py-1" aria-label="Loading navigation" aria-busy="true">
              {[0, 1, 2, 3].map((slot) => (
                <div
                  key={slot}
                  className="h-10 rounded-xl bg-white/8 border border-white/5 animate-pulse"
                />
              ))}
            </div>
          ) : (
            navItems.map((item) => {
              const isActive = pathname === item.href;
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className={`flex items-center justify-between px-3.5 py-3 lg:py-2.5 min-h-[44px] rounded-xl text-sm font-medium transition-all group ${
                    isActive
                      ? "bg-[#00A896] text-white shadow-md shadow-[#00A896]/25 font-semibold"
                      : "text-slate-300 hover:text-white hover:bg-white/10"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon
                      className={`w-4 h-4 transition-transform group-hover:scale-110 ${
                        isActive ? "text-white" : "text-slate-400"
                      }`}
                    />
                    <span className="relative inline-flex items-center">
                      {item.dotVariant && (
                        <span
                          title={item.dotLabel}
                          aria-label={item.dotLabel}
                          className={`absolute -top-0.5 -left-2 w-1.5 h-1.5 rounded-full ${
                            isActive
                              ? "bg-white"
                              : item.dotVariant === "teal"
                              ? "bg-[#2DD4BF]"
                              : item.dotVariant === "amber"
                              ? "bg-amber-400"
                              : "bg-rose-400"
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

        {/* Shift Live Indicator (Library operators only) */}
        {authReady && !isPlatformAdmin && (
          <div className="p-3 mx-3 mb-3 rounded-xl bg-white/5 border border-white/10">
          <div className="flex items-center justify-between text-xs gap-1.5">
            <label htmlFor="sidebar-shift-select" className="text-[11px] text-slate-400 shrink-0">
              Current Shift:
            </label>
            <Dropdown
              id="sidebar-shift-select"
              ariaLabel="Current Shift"
              triggerVariant="ghost"
              surface="dark"
              menuPlacement="top"
              menuAlign="right"
              menuWidthClassName="w-48"
              wrapperClassName="min-w-0 flex justify-end"
              className="min-h-[28px] px-1.5 py-0.5 text-[11px] font-mono tabular-nums gap-1 rounded-md border-white/20"
              value={activeShift?.id || selectedShiftId}
              onChange={(nextShiftId) => setSelectedShiftId(nextShiftId)}
              options={shifts.map((s) => ({
                value: s.id,
                label: `${s.code} (${s.startTime})`,
              }))}
            />
          </div>
          <Link
            href="/seats"
            onClick={onClose}
            className="block group mt-2 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00A896] rounded"
            title="Open Seat Map for current shift"
          >
            <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-[#00A896] h-full transition-all duration-300 group-hover:bg-[#2DD4BF]"
                style={{ width: `${occupancyPct}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-slate-400 group-hover:text-slate-200 transition-colors mt-1.5">
              <span>Occupancy Rate</span>
              <span className="font-mono tabular-nums text-[#00A896] group-hover:text-[#2DD4BF]">
                {occupancyPct}% ({occupiedSeatsCount}/{totalSeatsCount})
              </span>
            </div>
          </Link>
        </div>
        )}

        {/* Staff / Operator Profile Footer */}
        <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/10 flex items-center justify-between gap-2 shrink-0 bg-[#081625]">
          <Link
            href="/settings"
            onClick={onClose}
            className="flex items-center gap-3 min-w-0 flex-1 rounded-xl p-1.5 hover:bg-white/5 transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-[#132A45] border border-white/20 flex items-center justify-center font-bold text-xs text-[#00A896] shrink-0">
              {!authReady || (isHydrating && !sessionUser)
                ? "··"
                : (sessionUser?.fullName || "Desk")
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0] ?? "")
                    .join("")
                    .toUpperCase() || "D"}
            </div>
            <div className="min-w-0">
              {!authReady || (isHydrating && !sessionUser) ? (
                <div className="space-y-1.5">
                  <div className="h-3 w-24 rounded bg-white/15 animate-pulse" />
                  <div className="h-2.5 w-16 rounded bg-white/10 animate-pulse" />
                </div>
              ) : (
                <>
                  <p className="text-xs font-semibold text-white truncate">
                    {sessionUser?.fullName || "StudySpace Desk"}
                  </p>
                  <p className="text-[11px] text-slate-400 flex items-center gap-1 truncate">
                    <ShieldCheck className="w-3 h-3 text-[#00A896] shrink-0" />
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
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:text-rose-300 hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>
    </>
  );
}
