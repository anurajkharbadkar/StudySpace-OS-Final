"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronRight,
  Clock,
  ListChecks,
  Lock,
  LogOut,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useLanguage } from "@/context/LanguageContext";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { MoreShortcutsSection } from "@/components/more/MoreShortcutsSection";
import {
  APP_NAV_GROUP_LABELS,
  OFF_MODULES_GROUP_ICON,
  getAppNavItems,
  getDisabledModuleNavItems,
  type AppNavGroup,
} from "@/lib/domain/app-nav";
import { sortShiftsChronologically } from "@/lib/domain/overstay";
import { CANONICAL_ROLE_META } from "@/lib/auth/permissions";
import { normalizePublicImageUrl } from "@/lib/domain/public-branch-catalog";

export default function MoreNavigationPage() {
  const {
    expiringMembershipsCount,
    currentlyInsideCount,
    duesOutstandingCount,
    currentTenantId,
    tenantMeta,
    modules,
    isAuthReady,
    isHydrating,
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

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const canViewLeads = authReady && !isPlatformAdmin && hasUserPermission("LEAD_VIEW");
  const [leadsDueCount, setLeadsDueCount] = useState(0);
  const [isOffModulesOpen, setIsOffModulesOpen] = useState(false);

  useEffect(() => {
    if (!canViewLeads || modules?.leads === false) return;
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
  }, [canViewLeads, modules?.leads]);

  const tenantName = isPlatformAdmin
    ? "StudySpace Platform HQ"
    : tenantMeta?.name ||
      (currentTenantId === "tenant-zenith" ? "Zenith Reading Hall" : "Study Library");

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

  const navItems = authReady
    ? getAppNavItems({
        isPlatformAdmin,
        locale,
        labels: t.nav,
        hasPermission: hasUserPermission,
        modules,
        expiringMembershipsCount,
        leadsDueCount,
        currentlyInsideCount,
        duesOutstandingCount,
      })
    : [];

  const offModuleItems = authReady
    ? getDisabledModuleNavItems({
        isPlatformAdmin,
        hasPermission: hasUserPermission,
        modules,
      })
    : [];
  const OffModulesIcon = OFF_MODULES_GROUP_ICON;

  const groups: AppNavGroup[] = isPlatformAdmin
    ? ["platform"]
    : ["operations", "finance", "workspace", "account"];

  const initials =
    (sessionUser?.fullName || "Desk")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] ?? "")
      .join("")
      .toUpperCase() || "D";

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="More"
        subtitle={`${tenantName}${activeBranchObj ? ` (${activeBranchObj.name})` : ""}`}
        hideOnMobile
      />

      {/* Operator & Workspace Context Strip */}
      <Section variant="card" className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {(() => {
              const avatarUrl = normalizePublicImageUrl(
                sessionUser?.avatarUrl || ""
              );
              const roleLabel =
                (sessionUser?.canonicalRole &&
                  CANONICAL_ROLE_META[sessionUser.canonicalRole]?.label) ||
                currentRole;
              return (
                <>
                  <div className="w-11 h-11 rounded-full bg-sunken border border-line flex items-center justify-center font-semibold text-secondary text-fg-2 overflow-hidden shrink-0">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={sessionUser?.fullName || "User avatar"}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : isHydrating && !sessionUser ? (
                      "--"
                    ) : (
                      initials
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-row font-semibold text-fg truncate">
                      {sessionUser?.fullName || "StudySpace Desk"}
                    </p>
                    <p className="text-caption text-fg-3 flex items-center gap-1.5 mt-0.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-accent shrink-0" />
                      <span>{roleLabel}</span>
                    </p>
                  </div>
                </>
              );
            })()}
          </div>

          {!isPlatformAdmin &&
            (isHydrating && totalSeatsCount === 0 ? (
              <div
                aria-label="Loading occupancy"
                className="h-10 w-36 rounded-control bg-sunken animate-pulse"
              />
            ) : (
              <Link
                href="/seats"
                className="min-h-11 lg:min-h-9 inline-flex items-center gap-2 px-3.5 py-2 rounded-control bg-sunken border border-line hover:border-line-strong transition-colors"
              >
                <span className="text-caption font-semibold text-fg tabular-nums">
                  {occupancyPct}% occupied ({occupiedSeatsCount}/{totalSeatsCount})
                </span>
              </Link>
            ))}
        </div>

        {!isPlatformAdmin && (activeBranches.length > 0 || sortedShifts.length > 0) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-line">
            {activeBranches.length > 0 && (
              <div className="min-w-0 space-y-1">
                <label className="text-overline uppercase font-semibold text-fg-3 flex items-center gap-1.5">
                  <MapPin className="w-3 h-3" />
                  <span>Active Branch</span>
                </label>
                {isBranchLocked ? (
                  <div className="min-h-11 px-3 rounded-control bg-sunken border border-line flex items-center gap-2 text-caption font-medium text-fg">
                    <Lock className="w-3.5 h-3.5 text-fg-3 shrink-0" />
                    <span className="truncate">
                      {activeBranchObj
                        ? `${activeBranchObj.name} (${activeBranchObj.code})`
                        : "Assigned Branch"}
                    </span>
                  </div>
                ) : (
                  <Dropdown
                    ariaLabel="Active Branch"
                    triggerVariant="field"
                    size="lg"
                    fullWidth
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
            )}

            {sortedShifts.length > 0 && (
              <div className="min-w-0 space-y-1">
                <label className="text-overline uppercase font-semibold text-fg-3 flex items-center gap-1.5">
                  <Clock className="w-3 h-3" />
                  <span>Current Shift</span>
                </label>
                <Dropdown
                  ariaLabel="Current Shift"
                  triggerVariant="field"
                  size="lg"
                  fullWidth
                  value={activeShift?.id || selectedShiftId}
                  onChange={(nextShiftId) => setSelectedShiftId(nextShiftId)}
                  options={sortedShifts.map((s) => ({
                    value: s.id,
                    label: `${s.name} (${s.startTime})`,
                  }))}
                />
              </div>
            )}
          </div>
        )}
      </Section>

      {/* Editable App-Like Shortcuts Menu */}
      <MoreShortcutsSection
        authReady={authReady}
        isPlatformAdmin={isPlatformAdmin}
        isOwner={
          sessionUser?.canonicalRole === "LIBRARY_OWNER" ||
          currentRole === "OWNER"
        }
        tenantId={currentTenantId}
        userId={sessionUser?.id}
        hasPermission={hasUserPermission}
        modules={modules}
        showToast={showToast}
      />

      {/* Grouped Navigation Sections */}
      {!authReady ? (
        <div className="space-y-3 animate-pulse" aria-busy="true">
          <div className="h-14 rounded-card bg-sunken" />
          <div className="h-14 rounded-card bg-sunken" />
          <div className="h-14 rounded-card bg-sunken" />
        </div>
      ) : (
        groups.map((groupKey) => {
          const groupItems = navItems.filter((item) => item.group === groupKey);
          if (groupItems.length === 0) return null;

          return (
            <React.Fragment key={groupKey}>
              {groupKey === "account" && offModuleItems.length > 0 && (
                <div className="space-y-2">
                  <p className="text-overline uppercase font-semibold tracking-wider text-fg-3 px-1">
                    More Features
                  </p>
                  <Section variant="list" className="overflow-hidden">
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setIsOffModulesOpen((prev) => !prev)}
                      aria-expanded={isOffModulesOpen}
                      className="!w-full !min-h-[60px] !px-4 !py-3 !justify-between !gap-3 !rounded-none !border-0 !text-left !font-normal hover:!bg-sunken"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-control bg-sunken border border-line flex items-center justify-center text-fg-3 shrink-0">
                          <OffModulesIcon className="w-4 h-4" strokeWidth={1.75} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-row font-semibold text-fg truncate">
                            More ({offModuleItems.length})
                          </p>
                          <p className="text-caption text-fg-3 truncate">
                            Tap any item to enable in Settings
                          </p>
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-fg-3 shrink-0 transition-transform duration-[150ms] ${
                          isOffModulesOpen ? "rotate-180" : ""
                        }`}
                      />
                    </Button>

                    {isOffModulesOpen && (
                      <div className="divide-y divide-line border-t border-line">
                        {offModuleItems.map((item) => {
                          const Icon = item.icon;
                          return (
                            <Link
                              key={item.key}
                              href={item.href}
                              className="min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-sunken active:bg-sunken transition-colors duration-[120ms]"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-9 h-9 rounded-control bg-sunken border border-line flex items-center justify-center text-fg-3 shrink-0">
                                  <Icon className="w-4 h-4" strokeWidth={1.75} />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-row font-semibold text-fg truncate">
                                    {item.name}
                                  </p>
                                  <p className="text-caption text-fg-3 truncate">
                                    {item.description}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <Badge variant="neutral">Off</Badge>
                                <ChevronRight className="w-4 h-4 text-fg-3 shrink-0" />
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </Section>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-overline uppercase font-semibold tracking-wider text-fg-3 px-1">
                  {APP_NAV_GROUP_LABELS[groupKey]}
                </p>
                <Section variant="list" className="divide-y divide-line overflow-hidden">
                {groupItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-sunken active:bg-sunken transition-colors duration-[120ms]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-control bg-sunken border border-line flex items-center justify-center text-fg-2 shrink-0">
                          <Icon className="w-4 h-4" strokeWidth={1.75} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-row font-semibold text-fg truncate">
                            {item.name}
                          </p>
                          <p className="text-caption text-fg-3 truncate">
                            {item.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {item.dotLabel && (
                          <Badge
                            variant={
                              item.dotVariant === "red"
                                ? "overdue"
                                : item.dotVariant === "amber"
                                ? "expiring"
                                : "active"
                            }
                            dot
                          >
                            {item.dotLabel}
                          </Badge>
                        )}
                        <ChevronRight className="w-4 h-4 text-fg-3 shrink-0" />
                      </div>
                    </Link>
                  );
                })}
                </Section>
              </div>
            </React.Fragment>
          );
        })
      )}

      {/* Session & Onboarding Footer */}
      {!isPlatformAdmin &&
        (sessionUser?.canonicalRole === "LIBRARY_OWNER" ||
          currentRole === "OWNER") && (
          <div className="space-y-2">
            <p className="text-overline uppercase font-semibold tracking-wider text-fg-3 px-1">
              Onboarding &amp; Setup
            </p>
            <Section variant="list" className="divide-y divide-line overflow-hidden">
              <Link
                href="/setup"
                className="min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-sunken active:bg-sunken transition-colors duration-[120ms]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-control bg-accent-soft border border-line flex items-center justify-center text-accent shrink-0">
                    <ListChecks className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-secondary font-semibold text-fg truncate">
                      Guided Setup Wizard
                    </p>
                    <p className="text-caption text-fg-3 truncate">
                      Configure branch, seats, shifts, UPI, QR poster &amp; public page
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-fg-3 shrink-0" />
              </Link>
            </Section>
          </div>
        )}

      {/* Session Footer */}
      <div className="pt-1">
        <Button
          variant="secondary"
          size="lg"
          onClick={() => void logout()}
          className="w-full justify-center text-bad"
        >
          <LogOut className="w-4 h-4" strokeWidth={1.75} />
          <span>Sign out</span>
        </Button>
      </div>
    </div>
  );
}
