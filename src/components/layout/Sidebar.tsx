"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Building2,
  ChevronDown,
  FileSpreadsheet,
  Globe,
  LayoutGrid,
  LogOut,
  Receipt,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useLanguage } from "@/context/LanguageContext";
import { BrandMark } from "@/components/ui/BrandMark";
import { Dropdown } from "@/components/ui/Dropdown";
import { Button } from "@/components/ui/Button";
import {
  APP_NAV_GROUP_LABELS,
  OFF_MODULES_GROUP_ICON,
  getAppNavItems,
  getDisabledModuleNavItems,
  type AppNavGroup,
  type AppNavItem,
} from "@/lib/domain/app-nav";
import { prewarmDashboardFetch } from "@/lib/dashboard-client-cache";

export default function Sidebar({ isOpen, onClose }: { isOpen?: boolean; onClose?: () => void }) {
  const pathname = usePathname();
  const {
    expiringMembershipsCount,
    studentsNeedsActionCount = 0,
    currentlyInsideCount,
    duesOutstandingCount,
    currentTenantId,
    tenantMeta,
    modules,
    isHydrating,
    isAuthReady,
    branches,
    currentBranchId,
    setCurrentBranchId,
    sessionUser,
    currentRole,
    hasUserPermission,
    totalSeatsCount,
    leadsDueCount: contextLeadsDueCount = 0,
    pendingAdmissionsCount = 0,
    waitingWaitlistCount = 0,
    overstaysCount = 0,
    pendingRequestsCount = 0,
    openHelpdeskCount = 0,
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
  const [leadsDueOverride, setLeadsDueOverride] = useState<number | null>(null);
  const [logoLoadErrorUrl, setLogoLoadErrorUrl] = useState<string | null>(null);
  const [isOffModulesOpen, setIsOffModulesOpen] = useState(false);
  const leadsDueCount = leadsDueOverride ?? contextLeadsDueCount;

  useEffect(() => {
    setLeadsDueOverride(null);
  }, [contextLeadsDueCount]);

  useEffect(() => {
    if (!canViewLeads || modules?.leads === false) return;
    let cancelled = false;
    const loadLeadsBadge = () => {
      fetch("/api/student-leads?limit=25")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!cancelled && d?.summary?.dueNow !== undefined) {
            setLeadsDueOverride(Number(d.summary.dueNow) || 0);
          }
        })
        .catch(() => {});
    };
    window.addEventListener("studyspace:leads-updated", loadLeadsBadge);
    return () => {
      cancelled = true;
      window.removeEventListener("studyspace:leads-updated", loadLeadsBadge);
    };
  }, [canViewLeads, modules?.leads]);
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

  const navItems = useMemo(
    () =>
      getAppNavItems({
        isPlatformAdmin,
        locale,
        labels: t.nav,
        hasPermission: hasUserPermission,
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
      }),
    [
      isPlatformAdmin,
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

  const offModuleItems = getDisabledModuleNavItems({
    isPlatformAdmin,
    hasPermission: hasUserPermission,
    modules,
  });
  const OffModulesIcon = OFF_MODULES_GROUP_ICON;

  type SidebarGroupKey = AppNavGroup | "reports";

  const navGroups: SidebarGroupKey[] = isPlatformAdmin
    ? ["platform"]
    : ["operations", "finance", "reports", "workspace"];

  const GROUP_ICONS: Record<
    SidebarGroupKey,
    React.ComponentType<{ className?: string; strokeWidth?: number }>
  > = {
    operations: LayoutGrid,
    finance: Wallet,
    reports: BarChart3,
    workspace: Globe,
    account: LayoutGrid,
    platform: ShieldCheck,
  };

  const STANDALONE_HREFS = useMemo(
    () =>
      new Set([
        "/dashboard",
        "/seats",
        "/students",
        "/links",
        "/subscription",
        "/settings",
        "/need-help",
      ]),
    []
  );

  const topPrimaryNavItems = useMemo(() => {
    const order = ["/dashboard", "/seats", "/students"];
    return navItems
      .filter((item) => order.includes(item.href))
      .sort((a, b) => order.indexOf(a.href) - order.indexOf(b.href));
  }, [navItems]);

  const canModifySettings =
    authReady && !isPlatformAdmin && hasUserPermission("SETTINGS_MODIFY");

  const canViewReports = useMemo(
    () => navItems.some((item) => item.href === "/reports"),
    [navItems]
  );

  const reportSubItems = useMemo<AppNavItem[]>(() => {
    if (!canViewReports) return [];
    return [
      {
        name: "Collections & Exports",
        description: "Tender split, CSV, and Excel downloads",
        href: "/reports",
        icon: FileSpreadsheet,
        group: "finance",
      },
      {
        name: "Profit & Loss",
        description: "Monthly revenue, overhead, and margin",
        href: "/reports/pnl",
        icon: TrendingUp,
        group: "finance",
      },
      {
        name: "GST & Tax Register",
        description: "SAC 998451 output GST and credit notes",
        href: "/reports/tax",
        icon: Receipt,
        group: "finance",
      },
      {
        name: "Retention & Occupancy",
        description: "Renewal rate, shifts, and join cohorts",
        href: "/reports/retention",
        icon: Users,
        group: "finance",
      },
      {
        name: "Attendance & Funnel",
        description: "Peak hours and enquiry conversion",
        href: "/reports/analytics",
        icon: BarChart3,
        group: "finance",
      },
      {
        name: "Custom Report",
        description: "Build filtered reports with custom columns",
        href: "/reports/custom",
        icon: SlidersHorizontal,
        group: "finance",
      },
    ];
  }, [canViewReports]);

  const groupedNavItems = useMemo(
    () =>
      navItems.filter(
        (item) => !STANDALONE_HREFS.has(item.href) && item.href !== "/reports"
      ),
    [navItems, STANDALONE_HREFS]
  );

  const standaloneNavItems = useMemo(() => {
    const order = ["/links", "/subscription", "/settings", "/need-help"];
    return navItems
      .filter(
        (item) =>
          item.href !== "/dashboard" &&
          item.href !== "/seats" &&
          item.href !== "/students" &&
          STANDALONE_HREFS.has(item.href)
      )
      .sort((a, b) => order.indexOf(a.href) - order.indexOf(b.href));
  }, [navItems, STANDALONE_HREFS]);

  const isNavItemActive = (href: string) => {
    if (href === "/reports") {
      return pathname === "/reports";
    }
    const hasMoreSpecificMatch = navItems.some(
      (other) =>
        other.href !== href &&
        other.href.startsWith(`${href}/`) &&
        (pathname === other.href || pathname.startsWith(`${other.href}/`))
    );
    return (
      !hasMoreSpecificMatch &&
      (pathname === href ||
        (href !== "/dashboard" && pathname.startsWith(`${href}/`)))
    );
  };

  const visibleGroups = navGroups
    .map((group) => ({
      group,
      label:
        group === "reports"
          ? "Reports"
          : group === "finance"
          ? "Finance"
          : APP_NAV_GROUP_LABELS[group],
      icon: GROUP_ICONS[group],
      items:
        group === "reports"
          ? reportSubItems
          : groupedNavItems.filter((item) => item.group === group),
    }))
    .filter((section) => section.items.length > 0);

  const activeGroup = useMemo<SidebarGroupKey | null>(() => {
    for (const section of visibleGroups) {
      if (section.items.some((item) => isNavItemActive(item.href))) {
        return section.group;
      }
    }
    return null;
  }, [pathname, visibleGroups, navItems]);

  const [openGroups, setOpenGroups] = useState<Partial<Record<SidebarGroupKey, boolean>>>(
    () => (activeGroup ? { [activeGroup]: true } : {})
  );

  useEffect(() => {
    if (!activeGroup) return;
    setOpenGroups((prev) =>
      prev[activeGroup] ? prev : { ...prev, [activeGroup]: true }
    );
  }, [activeGroup]);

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
        className={`fixed top-0 bottom-0 left-0 z-40 w-[18rem] max-w-[85vw] lg:w-[72px] xl:w-[256px] bg-night text-white flex flex-col transition-transform duration-200 ease-in-out lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="h-14 flex items-center pl-5 pr-2 lg:px-0 lg:justify-center xl:justify-start xl:pl-5 xl:pr-4 gap-3 border-b border-white/10 shrink-0">
          <BrandMark size="md" variant="night" />
          <div className="flex-1 min-w-0 block lg:hidden xl:block">
            <div className="font-display font-bold text-base tracking-tight">
              StudySpace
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

        {/* Library Top Card (hidden in compact 72px tablet rail) */}
        <div className="block lg:hidden xl:block p-3.5 mx-3 my-3 rounded-card bg-white/5 border border-white/10 space-y-3">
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
            <>
              <Link
                href={canModifySettings ? "/settings?section=library" : "/settings?section=profile"}
                onClick={onClose}
                className="flex items-center gap-2.5 rounded-control px-1.5 py-1 -mx-1.5 -my-1 hover:bg-white/10 transition-colors"
              >
                {!isPlatformAdmin &&
                  tenantMeta?.logoUrl &&
                  logoLoadErrorUrl !== tenantMeta.logoUrl && (
                    <img
                      src={tenantMeta.logoUrl}
                      alt={`${tenantName} logo`}
                      referrerPolicy="no-referrer"
                      onError={() => setLogoLoadErrorUrl(tenantMeta.logoUrl || null)}
                      className="w-9 h-9 rounded-control object-cover border border-white/15 shrink-0"
                    />
                  )}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-sm font-semibold text-white truncate">
                    {tenantName}
                  </p>
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <p className="text-caption text-lamp truncate">
                      {isPlatformAdmin
                        ? "SaaS Operations Console"
                        : activeBranchObj
                        ? `${activeBranchObj.name} (${activeBranchObj.code})`
                        : activeBranches.length > 1
                        ? `All Branches (${activeBranches.length})`
                        : "Main Branch"}
                    </p>
                    {!isPlatformAdmin && (
                      <span className="text-overline text-white/85 tabular-nums bg-white/10 px-1.5 py-0.5 rounded-tag shrink-0">
                        {tenantSeats}
                      </span>
                    )}
                  </div>
                </div>
              </Link>

              {canModifySettings && (
                <div className="pt-2.5 border-t border-white/10">
                  <Link
                    href="/settings?section=library"
                    onClick={onClose}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-9 px-3 rounded-card bg-white/8 hover:bg-white/15 text-caption font-medium text-white/90 hover:text-white transition-colors"
                  >
                    <Building2 className="w-4 h-4 text-white/75 shrink-0" />
                    <span className="truncate">Library</span>
                  </Link>
                </div>
              )}
            </>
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
        <nav className="flex-1 px-2.5 xl:px-3 py-2 overflow-y-auto space-y-1.5">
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
            <>
              {topPrimaryNavItems.map((item) => {
                const isActive = isNavItemActive(item.href);
                const Icon = item.icon;
                const hasAttentionDot =
                  item.dotVariant === "amber" || item.dotVariant === "red";
                const dotColorClass =
                  item.dotVariant === "red"
                    ? "bg-bad-dot"
                    : item.dotVariant === "amber"
                    ? "bg-warn-dot"
                    : "";
                const tooltipTitle =
                  hasAttentionDot && item.dotLabel
                    ? `${item.name} — ${item.dotLabel}`
                    : item.name;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    data-guide={
                      item.href === "/seats"
                        ? "nav-seats"
                        : item.href === "/students"
                          ? "nav-students"
                          : undefined
                    }
                    onClick={onClose}
                    onMouseEnter={
                      item.href === "/dashboard"
                        ? () => prewarmDashboardFetch(currentBranchId)
                        : undefined
                    }
                    onFocus={
                      item.href === "/dashboard"
                        ? () => prewarmDashboardFetch(currentBranchId)
                        : undefined
                    }
                    title={tooltipTitle}
                    aria-label={item.name}
                    aria-current={isActive ? "page" : undefined}
                    className={`relative flex items-center lg:justify-center xl:justify-start px-3.5 lg:px-0 xl:px-3.5 min-h-11 rounded-card text-sm transition-colors duration-[120ms] group ${
                      isActive
                        ? "bg-brand text-white font-semibold shadow-card"
                        : "text-white/85 hover:text-white hover:bg-white/10 font-medium"
                    }`}
                  >
                    <div className="flex items-center justify-between lg:justify-center xl:justify-between gap-2 w-full lg:w-auto xl:w-full min-w-0">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="relative inline-flex items-center justify-center shrink-0">
                          <Icon
                            className={`w-5 h-5 shrink-0 ${
                              isActive ? "text-white" : "text-white/75"
                            }`}
                          />
                          {hasAttentionDot && (
                            <span
                              aria-hidden="true"
                              className={`hidden lg:block xl:hidden absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-night ${dotColorClass}`}
                            />
                          )}
                        </span>
                        <span className="truncate lg:hidden xl:inline">
                          {item.name}
                        </span>
                      </div>
                      {hasAttentionDot && (
                        <span
                          aria-hidden="true"
                          data-testid={`nav-dot-${item.href.replace(/^\//, "").replace(/\//g, "-")}`}
                          className={`block lg:hidden xl:block w-2 h-2 rounded-full shrink-0 ${
                            isActive ? "bg-white" : dotColorClass
                          }`}
                        />
                      )}
                    </div>
                  </Link>
                );
              })}

              {visibleGroups.map((section, sectionIdx) => {
                const isGroupOpen = Boolean(openGroups[section.group]);
                const GroupIcon = section.icon;
                const groupHasRedDot = section.items.some(
                  (i) => i.dotVariant === "red"
                );
                const groupHasAmberDot = section.items.some(
                  (i) => i.dotVariant === "amber"
                );
                const groupDotClass = groupHasRedDot
                  ? "bg-bad-dot"
                  : groupHasAmberDot
                  ? "bg-warn-dot"
                  : "";

                return (
                  <div
                    key={section.group}
                    role="group"
                    aria-label={section.label}
                    className="space-y-1"
                  >
                    {sectionIdx > 0 && (
                      <div
                        aria-hidden="true"
                        className="hidden lg:block xl:hidden mx-2 my-2 border-t border-white/10"
                      />
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      aria-expanded={isGroupOpen}
                      onClick={() =>
                        setOpenGroups((prev) => ({
                          ...prev,
                          [section.group]: !prev[section.group],
                        }))
                      }
                      className={`flex lg:hidden xl:flex !w-full !justify-between !px-3.5 !min-h-11 !rounded-card !border-transparent transition-colors duration-[120ms] ${
                        isGroupOpen
                          ? "!bg-white/10 !text-white !font-semibold"
                          : "!text-white/80 hover:!text-white hover:!bg-white/10 !font-medium"
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <GroupIcon
                          className={`w-5 h-5 shrink-0 ${
                            isGroupOpen ? "text-white" : "text-white/70"
                          }`}
                        />
                        <span className="text-sm truncate">{section.label}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        {!isGroupOpen && groupDotClass && (
                          <span
                            aria-hidden="true"
                            className={`w-2 h-2 rounded-full ${groupDotClass}`}
                          />
                        )}
                        <ChevronDown
                          className={`w-4 h-4 text-white/60 transition-transform duration-[150ms] ${
                            isGroupOpen ? "rotate-180 text-white" : ""
                          }`}
                        />
                      </span>
                    </Button>

                    <div
                      className={
                        isGroupOpen
                          ? "space-y-1 pl-2 ml-2.5 border-l border-white/10 lg:pl-0 lg:ml-0 lg:border-l-0 xl:pl-2 xl:ml-2.5 xl:border-l xl:border-white/10"
                          : "hidden lg:block xl:hidden space-y-1"
                      }
                    >
                      {section.items.map((item) => {
                        const isActive = isNavItemActive(item.href);
                        const Icon = item.icon;
                        const guideAttr =
                          item.href === "/seats"
                            ? "nav-seats"
                            : item.href === "/students"
                              ? "nav-students"
                              : item.href === "/payments"
                                ? "nav-payments"
                                : undefined;
                        const hasAttentionDot =
                          item.dotVariant === "amber" || item.dotVariant === "red";
                        const dotColorClass =
                          item.dotVariant === "red"
                            ? "bg-bad-dot"
                            : item.dotVariant === "amber"
                            ? "bg-warn-dot"
                            : "";
                        const tooltipTitle =
                          hasAttentionDot && item.dotLabel
                            ? `${item.name} — ${item.dotLabel}`
                            : item.name;

                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            data-guide={guideAttr}
                            onClick={onClose}
                            onMouseEnter={
                              item.href === "/dashboard"
                                ? () => prewarmDashboardFetch(currentBranchId)
                                : undefined
                            }
                            onFocus={
                              item.href === "/dashboard"
                                ? () => prewarmDashboardFetch(currentBranchId)
                                : undefined
                            }
                            title={tooltipTitle}
                            aria-label={item.name}
                            aria-current={isActive ? "page" : undefined}
                            className={`relative flex items-center lg:justify-center xl:justify-start px-3 lg:px-0 xl:px-3 min-h-10 rounded-card text-sm transition-colors duration-[120ms] group ${
                              isActive
                                ? "bg-brand text-white font-semibold shadow-card"
                                : "text-white/75 hover:text-white hover:bg-white/10 font-medium"
                            }`}
                          >
                            <div className="flex items-center justify-between lg:justify-center xl:justify-between gap-2 w-full lg:w-auto xl:w-full min-w-0">
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="relative inline-flex items-center justify-center shrink-0">
                                  <Icon
                                    className={`w-4 h-4 lg:w-5 lg:h-5 xl:w-4 xl:h-4 ${
                                      isActive ? "text-white" : "text-white/70"
                                    }`}
                                  />
                                  {hasAttentionDot && (
                                    <span
                                      aria-hidden="true"
                                      className={`hidden lg:block xl:hidden absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-night ${dotColorClass}`}
                                    />
                                  )}
                                </span>
                                <span className="relative inline-flex items-center truncate lg:hidden xl:inline-flex">
                                  <span className="truncate">{item.name}</span>
                                </span>
                              </div>
                              {hasAttentionDot && (
                                <span
                                  aria-hidden="true"
                                  data-testid={`nav-dot-${item.href.replace(/^\//, "").replace(/\//g, "-")}`}
                                  className={`block lg:hidden xl:block w-2 h-2 rounded-full shrink-0 ${
                                    isActive ? "bg-white" : dotColorClass
                                  }`}
                                />
                              )}
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Promoted Primary Top-Level Options */}
              {standaloneNavItems.length > 0 && (
                <div
                  role="group"
                  aria-label="Primary shortcuts"
                  className="pt-2 mt-2 border-t border-white/10 space-y-1"
                >
                  {standaloneNavItems.map((item) => {
                    const isActive = isNavItemActive(item.href);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={onClose}
                        title={item.name}
                        aria-label={item.name}
                        aria-current={isActive ? "page" : undefined}
                        className={`relative flex items-center lg:justify-center xl:justify-start px-3.5 lg:px-0 xl:px-3.5 min-h-11 rounded-card text-sm transition-colors duration-[120ms] group ${
                          isActive
                            ? "bg-brand text-white font-semibold shadow-card"
                            : "text-white/80 hover:text-white hover:bg-white/10 font-medium"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Icon
                            className={`w-5 h-5 shrink-0 ${
                              isActive ? "text-white" : "text-white/70"
                            }`}
                          />
                          <span className="truncate lg:hidden xl:inline">
                            {item.name}
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}

              {/* Turned-Off Modules */}
              {offModuleItems.length > 0 && (
                <div
                  role="group"
                  aria-label="More features"
                  className="pt-1 space-y-1"
                >
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setIsOffModulesOpen((prev) => !prev)}
                    aria-expanded={isOffModulesOpen}
                    title={`More (${offModuleItems.length})`}
                    className="!w-full !justify-between lg:!justify-center xl:!justify-between !px-3.5 lg:!px-0 xl:!px-3.5 !min-h-11 !rounded-card !text-white/70 hover:!text-white hover:!bg-white/10 !font-medium !border-transparent"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <OffModulesIcon className="w-5 h-5 shrink-0 text-white/60" />
                      <span className="text-sm lg:hidden xl:inline truncate">
                        More ({offModuleItems.length})
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-white/50 lg:hidden xl:block transition-transform duration-[150ms] ${
                        isOffModulesOpen ? "rotate-180" : ""
                      }`}
                    />
                  </Button>

                  {isOffModulesOpen && (
                    <div className="space-y-1 pt-0.5 pl-2 ml-2.5 border-l border-white/10 lg:pl-0 lg:ml-0 lg:border-l-0 xl:pl-2 xl:ml-2.5 xl:border-l xl:border-white/10">
                      {offModuleItems.map((item) => {
                        const Icon = item.icon;
                        return (
                          <Link
                            key={item.key}
                            href={item.href}
                            onClick={onClose}
                            title={`${item.name} — Enable in Settings`}
                            className="flex items-center justify-between lg:justify-center xl:justify-between px-3 lg:px-0 xl:px-3 min-h-10 rounded-card text-caption text-white/60 hover:text-white hover:bg-white/10 transition-colors duration-[120ms]"
                          >
                            <span className="flex items-center gap-3 min-w-0">
                              <Icon className="w-4 h-4 shrink-0 text-white/50" />
                              <span className="lg:hidden xl:inline truncate">
                                {item.name}
                              </span>
                            </span>
                            <span className="lg:hidden xl:inline text-overline uppercase tracking-wider text-white/40 shrink-0">
                              Off
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
              {/* Logout Action (scrolls cleanly with nav items) */}
              <div className="pt-2 mt-2 border-t border-white/10">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    onClose?.();
                    void logout?.();
                  }}
                  title="Logout"
                  aria-label="Logout"
                  className="!w-full !justify-start lg:!justify-center xl:!justify-start !gap-3 !px-3.5 lg:!px-0 xl:!px-3.5 !min-h-11 !rounded-card !border-transparent !text-white/80 hover:!text-white hover:!bg-bad/20 !font-medium"
                >
                  <LogOut className="w-5 h-5 shrink-0 text-white/70" />
                  <span className="text-sm lg:hidden xl:inline truncate">Logout</span>
                </Button>
              </div>
            </>
          )}
        </nav>
      </aside>
    </>
  );
}
