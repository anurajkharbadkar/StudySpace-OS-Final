"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  ListChecks,
  PhoneCall,
  X,
} from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Drawer } from "@/components/ui/Drawer";
import { Section } from "@/components/ui/Section";
import { SegmentedMeter } from "@/components/ui/SegmentedMeter";
import type {
  SetupChecklistPayload,
  SetupStepId,
  SetupStepItem,
} from "@/lib/domain/dashboard-engine";

interface SetupChecklistPanelProps {
  checklist: SetupChecklistPayload;
  tenantId: string;
  userRole: string;
  onRefreshDashboard: () => Promise<void> | void;
}

const GROUP_DISPLAY_NAMES: Record<SetupStepItem["group"], string> = {
  Start: "Foundation",
  Earn: "Collections",
  Run: "Daily Desk",
  Grow: "Growth",
};

const STEP_HINTS: Partial<Record<SetupStepId, string>> = {
  account_created: "Workspace and owner account verified",
  branch_details: "Shown on receipts, gate QR posters, and public page",
  add_seats: "Lay out floors, rooms, and study cabins",
  shifts_plans: "Set morning, afternoon, evening, and full-day rates",
  payment_method: "Generate exact-amount UPI QRs on fee bills",
  add_student: "Add your first member or import from register",
  first_payment: "Record cash or UPI collection into the ledger",
  first_checkin: "Verify desk check-in or gate QR attendance",
  reminders: "Send fee due alerts with quiet-hours guard",
  team_invited: "Add desk operators with branch-scoped access",
  gate_qr: "Download printable QR for student self check-in",
  public_page: "Publish live shift availability and enquiry page",
};

export function SetupChecklistPanel({
  checklist,
  tenantId,
  userRole,
  onRefreshDashboard,
}: SetupChecklistPanelProps) {
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [showCompletedInDrawer, setShowCompletedInDrawer] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<"branch" | "shifts" | null>(
    null
  );
  const [drawerError, setDrawerError] = useState<string | null>(null);

  // Branch quick-confirm state
  const shiftsEnabled = checklist.shiftsEnabled !== false;
  const [branchAddress, setBranchAddress] = useState("");
  const [branchPhone, setBranchPhone] = useState("");
  const [branchHours, setBranchHours] = useState("06:00 AM - 11:00 PM");

  // Shifts & UPI quick-confirm state
  const [upiId, setUpiId] = useState("");

  if (checklist.roleMode === "HIDDEN" || checklist.isDismissed) {
    return null;
  }

  const headers = {
    "Content-Type": "application/json",
    "x-tenant-id": tenantId,
    "x-user-role": userRole,
  };

  const openBranchDrawer = async () => {
    setDrawerError(null);
    setChecklistOpen(false);
    setActiveDrawer("branch");
    try {
      const res = await fetch("/api/onboarding/state", {
        headers: { "x-tenant-id": tenantId, "x-user-role": userRole },
      });
      if (res.ok) {
        const json = (await res.json()) as {
          branchDefaults?: {
            address?: string;
            phone?: string;
            openingHours?: string;
          } | null;
        };
        if (json.branchDefaults) {
          setBranchAddress(json.branchDefaults.address || "");
          setBranchPhone(json.branchDefaults.phone || "");
          setBranchHours(
            json.branchDefaults.openingHours || "06:00 AM - 11:00 PM"
          );
        }
      }
    } catch {
      // Non-blocking fallback to blank defaults
    }
  };

  const openShiftsDrawer = async () => {
    setDrawerError(null);
    setChecklistOpen(false);
    setActiveDrawer("shifts");
    try {
      const res = await fetch("/api/onboarding/state", {
        headers: { "x-tenant-id": tenantId, "x-user-role": userRole },
      });
      if (res.ok) {
        const json = (await res.json()) as { paymentUpiId?: string };
        setUpiId(json.paymentUpiId || "");
      }
    } catch {
      // Ignore prefill network error
    }
  };

  const handleConfirmBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setDrawerError(null);
    if (!branchAddress.trim() || !branchPhone.trim()) {
      setDrawerError("Branch address and desk phone number are required.");
      return;
    }
    setBusyAction(true);
    try {
      const res = await fetch("/api/onboarding/state", {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          confirmBranchDetails: true,
          branchDetails: {
            address: branchAddress.trim(),
            phone: branchPhone.trim(),
            openingHours: branchHours.trim() || "06:00 AM - 11:00 PM",
          },
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        setDrawerError(json?.error || "Could not save branch details.");
        return;
      }
      setActiveDrawer(null);
      await onRefreshDashboard();
    } catch {
      setDrawerError("Network error while saving branch details.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmShiftsAndUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    setDrawerError(null);
    setBusyAction(true);
    try {
      const res = await fetch("/api/onboarding/state", {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          confirmShiftsAndFees: true,
          upiId: upiId.trim(),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        setDrawerError(json?.error || "Could not save payment settings.");
        return;
      }
      setActiveDrawer(null);
      await onRefreshDashboard();
    } catch {
      setDrawerError("Network error while saving launch settings.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleDismissChecklist = async () => {
    setBusyAction(true);
    try {
      await fetch("/api/onboarding/state", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ dismissChecklistDays: 14 }),
      });
      await onRefreshDashboard();
    } finally {
      setBusyAction(false);
    }
  };

  if (checklist.roleMode === "READ_ONLY") {
    return (
      <Section variant="bleed">
        <div className="px-4 sm:px-5 py-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-caption">
            <span className="font-semibold text-fg">Library setup</span>
            <span className="font-semibold text-accent tabular-nums">
              {checklist.completedCount} of {checklist.totalCount} ready (
              {checklist.percentComplete}%)
            </span>
          </div>
          <SegmentedMeter
            value={checklist.completedCount}
            max={Math.max(1, checklist.totalCount)}
            segments={12}
            tone="accent"
            heightClass="h-1.5"
          />
        </div>
      </Section>
    );
  }

  const requiredSteps = checklist.steps.filter((s) => s.required);
  const needsLaunchEssentials =
    checklist.requiredCompletedCount < checklist.requiredTotalCount;
  const remainingSteps = checklist.steps.filter((s) => !s.completed);
  const completedSteps = checklist.steps.filter((s) => s.completed);
  const remainingMinutes = remainingSteps.reduce(
    (sum, s) => sum + s.estimateMinutes,
    0
  );
  const nextStep = checklist.nextAction;
  const queuedSteps = nextStep
    ? remainingSteps.filter((s) => s.id !== nextStep.id)
    : remainingSteps;

  const renderStepCta = (
    step: SetupStepItem,
    variant: "primary" | "secondary" = "secondary",
    label?: string
  ) => {
    if (step.id === "branch_details" && !step.completed) {
      return (
        <Button
          size="sm"
          variant={variant}
          onClick={() => void openBranchDrawer()}
        >
          <span>{label || "Confirm details"}</span>
          <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
        </Button>
      );
    }
    if (step.id === "shifts_plans" && !step.completed) {
      return (
        <Button
          size="sm"
          variant={variant}
          onClick={() => void openShiftsDrawer()}
        >
          <span>{label || "Confirm & UPI"}</span>
          <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
        </Button>
      );
    }
    return (
      <Link
        href={step.href}
        onClick={() => setChecklistOpen(false)}
        className={buttonClasses({ variant, size: "sm", className: "whitespace-nowrap shrink-0" })}
      >
        <span>{label || "Set up"}</span>
        <ChevronRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
      </Link>
    );
  };

  return (
    <section aria-labelledby="setup-heading" className="space-y-3">
      {needsLaunchEssentials ? (
        <div className="rounded-card bg-gradient-to-br from-night to-night-2 text-white overflow-hidden">
          {/* Night Hero Header + Accent-to-Lamp Progress */}
          <div className="p-4 sm:p-5 space-y-3 border-b border-white/12">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2
                    id="setup-heading"
                    className="font-sans text-row sm:text-section font-medium text-white tracking-tight"
                  >
                    Finish setting up
                  </h2>
                  <span className="font-sans text-section sm:text-price font-bold text-white tabular-nums">
                    {checklist.percentComplete}%
                  </span>
                </div>
                <p className="text-secondary text-white/80 tabular-nums">
                  Finish{" "}
                  {checklist.requiredTotalCount -
                    checklist.requiredCompletedCount}{" "}
                  essential{" "}
                  {checklist.requiredTotalCount -
                    checklist.requiredCompletedCount ===
                  1
                    ? "step"
                    : "steps"}{" "}
                  to admit your first student (~{Math.max(1, remainingMinutes)}{" "}
                  min total)
                </p>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Hide setup checklist for 14 days"
                disabled={busyAction}
                onClick={() => void handleDismissChecklist()}
                className="!text-white/75 hover:!text-white hover:!bg-white/12 shrink-0"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            <div
              aria-hidden="true"
              className="h-2 rounded-full bg-white/12 overflow-hidden"
            >
              <div
                style={{ width: `${Math.min(100, Math.max(0, checklist.percentComplete))}%` }}
                className="h-full rounded-full bg-gradient-to-r from-accent to-lamp transition-[width] duration-500 motion-reduce:transition-none"
              />
            </div>
          </div>

          <div className="divide-y divide-line bg-surface text-ink">
            {requiredSteps.map((step, idx) => {
              const firstIncompleteIdx = requiredSteps.findIndex((s) => !s.completed);
              const isNextIncomplete = idx === firstIncompleteIdx;
              return (
                <div
                  key={step.id}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 bg-surface"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    {step.completed ? (
                      <span className="w-6 h-6 rounded-full bg-ok-bg text-ok inline-flex items-center justify-center shrink-0 mt-0.5">
                        <Check className="w-3.5 h-3.5" strokeWidth={2.25} />
                      </span>
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-sunken border border-line text-caption font-semibold text-fg-2 inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {idx + 1}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p
                        className={`text-sm leading-snug ${
                          step.completed
                            ? "text-ink-3"
                            : "font-semibold text-fg"
                        }`}
                      >
                        {step.label}
                      </p>
                      <p className="text-caption text-fg-3 mt-0.5 inline-flex items-center gap-2">
                        <span>{GROUP_DISPLAY_NAMES[step.group]}</span>
                        {!step.completed && step.estimateMinutes > 0 && (
                          <>
                            <span
                              aria-hidden="true"
                              className="inline-block w-1 h-1 rounded-full bg-line-strong shrink-0"
                            />
                            <span className="tabular-nums">
                              ~{step.estimateMinutes} min
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    {step.completed ? (
                      <Badge variant="active">Done</Badge>
                    ) : (
                      renderStepCta(
                        step,
                        isNextIncomplete ? "primary" : "secondary",
                        "Set up"
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="px-4 sm:px-5 py-1.5 sm:py-2 bg-sunken border-t border-line text-ink flex items-center justify-between gap-2 text-caption">
            <div className="flex items-center gap-3 min-w-0">
              <Button
                type="button"
                variant="link"
                size="sm"
                icon={ListChecks}
                onClick={() => setChecklistOpen(true)}
                className="!min-h-8 !py-0 !text-caption !font-semibold whitespace-nowrap shrink-0"
              >
                <span className="tabular-nums">
                  <span className="sm:hidden">
                    Checklist ({checklist.completedCount}/{checklist.totalCount})
                  </span>
                  <span className="hidden sm:inline">
                    Full checklist ({checklist.completedCount}/{checklist.totalCount})
                  </span>
                </span>
              </Button>

              <Link
                href="/setup"
                aria-label="Open 8-step setup wizard"
                className="min-h-8 inline-flex items-center gap-1 font-medium text-ink-2 hover:text-ink hover:underline whitespace-nowrap shrink-0"
              >
                <span className="sm:hidden">Wizard</span>
                <span className="hidden sm:inline">Open 8-step wizard</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
              </Link>
            </div>

            <Link
              href="/request-demo"
              aria-label="Book a 20-min setup call"
              className="min-h-8 inline-flex items-center gap-1.5 font-medium text-ink-2 hover:text-ink whitespace-nowrap shrink-0"
            >
              <PhoneCall className="w-3.5 h-3.5 text-accent shrink-0" />
              <span className="sm:hidden">Setup call</span>
              <span className="hidden sm:inline">Book a 20-min setup call</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="rounded-card bg-gradient-to-br from-night to-night-2 text-white px-4 sm:px-5 py-3.5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 w-full sm:w-auto sm:flex-1">
              <span className="font-sans text-section sm:text-price font-bold text-white tabular-nums shrink-0">
                {checklist.percentComplete}%
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between sm:justify-start gap-2">
                  <h2
                    id="setup-heading"
                    className="font-sans text-caption sm:text-row font-medium text-white truncate"
                  >
                    {nextStep
                      ? `Up next: ${nextStep.label}`
                      : "Finish setting up"}
                  </h2>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Hide setup checklist for 14 days"
                    disabled={busyAction}
                    onClick={() => void handleDismissChecklist()}
                    className="sm:hidden !w-7 !h-7 !border-0 !text-white/75 hover:!text-white hover:!bg-white/12 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </Button>
                </div>
                <p className="text-caption text-white/75 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                  <span>
                    {remainingSteps.length} remaining
                    {remainingMinutes > 0
                      ? ` (~${Math.max(1, remainingMinutes)} min)`
                      : ""}
                  </span>
                  <span
                    aria-hidden="true"
                    className="inline-block w-1 h-1 rounded-full bg-white/40 shrink-0"
                  />
                  <span>
                    {checklist.completedCount} of {checklist.totalCount} ready
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto shrink-0">
              {nextStep && renderStepCta(nextStep, "primary", "Set up")}

              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setChecklistOpen(true)}
                  className="!border-0 !bg-white/10 !text-white/90 hover:!bg-white/18 whitespace-nowrap shrink-0"
                >
                  <ListChecks className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span className="tabular-nums">
                    Checklist ({checklist.completedCount}/
                    {checklist.totalCount})
                  </span>
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Hide setup checklist for 14 days"
                  disabled={busyAction}
                  onClick={() => void handleDismissChecklist()}
                  className="hidden sm:inline-flex !border-0 !text-white/75 hover:!text-white hover:!bg-white/12"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="h-1.5 rounded-full bg-white/12 overflow-hidden"
          >
            <div
              style={{ width: `${Math.min(100, Math.max(0, checklist.percentComplete))}%` }}
              className="h-full rounded-full bg-gradient-to-r from-accent to-lamp transition-[width] duration-500 motion-reduce:transition-none"
            />
          </div>
        </div>
      )}

      {/* Full Setup Milestones Drawer / Bottom Sheet */}
      <Drawer
        isOpen={checklistOpen}
        onClose={() => setChecklistOpen(false)}
        title="Library setup"
        subtitle={`${checklist.completedCount} of ${checklist.totalCount} milestones complete`}
        width="max-w-[520px]"
      >
        <div className="space-y-6">
          {/* Tier 1: Overall Progress + Segmented Meter */}
          <div className="space-y-2.5 pb-4 border-b border-line">
            <div className="flex items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2">
                <span className="text-figure-xl font-semibold tabular-nums tracking-tight text-fg">
                  {checklist.percentComplete}%
                </span>
                <span className="text-caption text-fg-3">ready</span>
              </div>
              <span className="text-caption text-fg-2 tabular-nums inline-flex items-center gap-2">
                <span>{remainingSteps.length} left</span>
                {remainingMinutes > 0 && (
                  <>
                    <span
                      aria-hidden="true"
                      className="inline-block w-1 h-1 rounded-full bg-line-strong shrink-0"
                    />
                    <span>~{Math.max(1, remainingMinutes)} min</span>
                  </>
                )}
              </span>
            </div>

            <SegmentedMeter
              value={checklist.completedCount}
              max={Math.max(1, checklist.totalCount)}
              segments={checklist.totalCount}
              tone="accent"
              heightClass="h-2"
            />
          </div>

          {/* Tier 2: Up Next Spotlight Card */}
          {nextStep && (
            <div className="p-4 rounded-container bg-sunken border border-line space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-overline uppercase tracking-[0.06em] font-semibold text-accent inline-flex items-center gap-2">
                  <span>Up next</span>
                  <span
                    aria-hidden="true"
                    className="inline-block w-1 h-1 rounded-full bg-line-strong shrink-0"
                  />
                  <span>{GROUP_DISPLAY_NAMES[nextStep.group]}</span>
                </span>
                {nextStep.estimateMinutes > 0 && (
                  <span className="inline-flex items-center gap-1 text-caption text-fg-3 tabular-nums">
                    <Clock className="w-3 h-3" strokeWidth={1.75} />
                    <span>~{nextStep.estimateMinutes} min</span>
                  </span>
                )}
              </div>

              <div>
                <h3 className="text-row font-semibold text-fg">
                  {nextStep.label}
                </h3>
                <p className="text-caption text-fg-2 mt-0.5 leading-relaxed">
                  {STEP_HINTS[nextStep.id] ||
                    "Complete this step to unlock more of your workspace."}
                </p>
              </div>

              <div className="pt-0.5">
                {renderStepCta(nextStep, "primary", "Start this step")}
              </div>
            </div>
          )}

          {/* Tier 3: Remaining Queue */}
          {queuedSteps.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                  Remaining ({queuedSteps.length})
                </h3>
              </div>

              <div className="rounded-container border border-line bg-surface divide-y divide-line overflow-hidden">
                {queuedSteps.map((step, idx) => (
                  <div
                    key={step.id}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="w-6 h-6 rounded-full bg-sunken border border-line text-caption font-semibold text-fg-2 inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {idx + 2}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-fg leading-snug">
                          {step.label}
                        </p>
                        <p className="text-caption text-fg-3 mt-0.5 inline-flex items-center gap-2">
                          <span>{GROUP_DISPLAY_NAMES[step.group]}</span>
                          {step.estimateMinutes > 0 && (
                            <>
                              <span
                                aria-hidden="true"
                                className="inline-block w-1 h-1 rounded-full bg-line-strong shrink-0"
                              />
                              <span className="tabular-nums">
                                ~{step.estimateMinutes} min
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {renderStepCta(step, "secondary")}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tier 4: Completed Milestones (Calm Checkmarks, Zero Strikethrough) */}
          {completedSteps.length > 0 && (
            <div className="space-y-2">
              <Button
                type="button"
                variant="link"
                size="sm"
                aria-expanded={showCompletedInDrawer}
                onClick={() => setShowCompletedInDrawer((v) => !v)}
                className="w-full !min-h-10 !px-1 !justify-between !no-underline group"
              >
                <span className="text-overline uppercase tracking-[0.07em] font-bold text-ink-3 group-hover:text-ink">
                  Completed ({completedSteps.length})
                </span>
                <span className="inline-flex items-center gap-1 text-caption font-medium text-ink-3 group-hover:text-ink">
                  <span>{showCompletedInDrawer ? "Hide" : "Show"}</span>
                  {showCompletedInDrawer ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </span>
              </Button>

              {showCompletedInDrawer && (
                <div className="rounded-container border border-line bg-surface divide-y divide-line overflow-hidden">
                  {completedSteps.map((step) => (
                    <Link
                      key={step.id}
                      href={step.href}
                      onClick={() => setChecklistOpen(false)}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-sunken/60 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-ok-tint text-ok inline-flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3" strokeWidth={2.5} />
                        </span>
                        <span className="text-sm font-medium text-fg-2 truncate">
                          {step.label}
                        </span>
                      </div>
                      <span className="text-caption text-fg-3 shrink-0">
                        {GROUP_DISPLAY_NAMES[step.group]}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Setup Call & Guided Wizard Footer */}
          <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-3 text-caption">
            <Link
              href="/setup"
              onClick={() => setChecklistOpen(false)}
              className="inline-flex items-center gap-1.5 font-semibold text-fg hover:text-accent shrink-0"
            >
              <span>Reopen 8-step setup wizard</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </Link>
            <Link
              href="/request-demo"
              onClick={() => setChecklistOpen(false)}
              className="inline-flex items-center gap-1.5 font-semibold text-accent hover:underline shrink-0"
            >
              <PhoneCall className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Book a 20-min call</span>
            </Link>
          </div>
        </div>
      </Drawer>

      {/* Step 1 Inline Quick-Confirm Drawer: Branch Details */}
      <Drawer
        isOpen={activeDrawer === "branch"}
        onClose={() => setActiveDrawer(null)}
        title="Confirm branch address & hours"
        subtitle="Shown on receipts, gate QR posters, and your public page."
        width="max-w-[460px]"
      >
        <form onSubmit={handleConfirmBranch} className="space-y-4 text-caption">
          {drawerError && (
            <div className="p-3 rounded-control bg-bad-tint border border-line text-bad font-medium">
              {drawerError}
            </div>
          )}
          <div>
            <label
              htmlFor="launch-branch-addr"
              className="block font-semibold text-fg-2 mb-1"
            >
              Street Address &amp; Landmark *
            </label>
            <input
              id="launch-branch-addr"
              type="text"
              required
              value={branchAddress}
              onChange={(e) => setBranchAddress(e.target.value)}
              placeholder="e.g. Floor 2, Karve Road, near Metro"
              className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-base sm:text-sm text-fg focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label
              htmlFor="launch-branch-phone"
              className="block font-semibold text-fg-2 mb-1"
            >
              Desk Phone / WhatsApp *
            </label>
            <input
              id="launch-branch-phone"
              type="tel"
              inputMode="tel"
              required
              value={branchPhone}
              onChange={(e) => setBranchPhone(e.target.value)}
              placeholder="9876543210"
              className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-base sm:text-sm tabular-nums text-fg focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label
              htmlFor="launch-branch-hours"
              className="block font-semibold text-fg-2 mb-1"
            >
              Opening Hours
            </label>
            <input
              id="launch-branch-hours"
              type="text"
              value={branchHours}
              onChange={(e) => setBranchHours(e.target.value)}
              placeholder="06:00 AM - 11:00 PM"
              className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-base sm:text-sm tabular-nums text-fg focus:outline-none focus:border-accent"
            />
          </div>
          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line">
            <Link
              href="/settings?section=branches"
              className={buttonClasses({ variant: "link", size: "sm" })}
            >
              Open full Branch Settings
            </Link>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setActiveDrawer(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busyAction}>
                {busyAction ? "Saving..." : "Confirm Branch"}
              </Button>
            </div>
          </div>
        </form>
      </Drawer>

      {/* Step 3 Inline Quick-Confirm Drawer: Shifts, Rates & UPI ID */}
      <Drawer
        isOpen={activeDrawer === "shifts"}
        onClose={() => setActiveDrawer(null)}
        title={shiftsEnabled ? "Confirm shifts, fees & UPI ID" : "Confirm fee plans & UPI ID"}
        subtitle={
          shiftsEnabled
            ? "Your starter shifts and monthly/quarterly plans are already created."
            : "Your starter monthly and quarterly plans are already created."
        }
        width="max-w-[460px]"
      >
        <form
          onSubmit={handleConfirmShiftsAndUpi}
          className="space-y-4 text-caption"
        >
          {drawerError && (
            <div className="p-3 rounded-control bg-bad-tint border border-line text-bad font-medium">
              {drawerError}
            </div>
          )}
          <div className="p-3.5 rounded-control bg-sunken border border-line space-y-1 text-fg-2">
            <p className="font-semibold text-fg">
              {shiftsEnabled ? "Starter schedule & rates" : "Starter fee plans"}
            </p>
            <p>
              {shiftsEnabled
                ? `Shifts (${checklist.shiftPattern || "3_SHIFTS"}) and plans (Monthly ₹1,200 / Quarterly ₹3,200 / 15-Day ₹750) are active. You can customize exact fees anytime in Settings.`
                : "Plans (Monthly ₹1,200 / Quarterly ₹3,200 / 15-Day ₹750) are active for all-day seating. You can customize exact fees anytime in Settings."}
            </p>
          </div>
          <div>
            <label
              htmlFor="launch-upi-id"
              className="block font-semibold text-fg-2 mb-1"
            >
              Library UPI ID (Optional — generates exact-amount fee QRs)
            </label>
            <input
              id="launch-upi-id"
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="e.g. mylibrary@okicici"
              className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface font-mono text-base sm:text-sm text-fg focus:outline-none focus:border-accent"
            />
          </div>
          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line">
            <Link
              href="/settings?section=plans"
              className={buttonClasses({ variant: "link", size: "sm" })}
            >
              {shiftsEnabled ? "Edit shift times & plan prices" : "Edit plan prices"}
            </Link>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setActiveDrawer(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busyAction}>
                {busyAction ? "Saving..." : "Confirm & Continue"}
              </Button>
            </div>
          </div>
        </form>
      </Drawer>
    </section>
  );
}
