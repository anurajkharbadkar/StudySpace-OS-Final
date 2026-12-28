"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CreditCard,
  LogOut,
  Minus,
  PhoneCall,
  Plus,
  Send,
  UserPlus,
  CheckCircle2,
  RotateCcw,
  Zap,
} from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import { Button, buttonClasses } from "@/components/ui/Button";
import { FilterChips } from "@/components/ui/FilterChips";
import {
  FOCUS_RULE_ICON,
  FocusRow,
} from "@/components/dashboard/TodaysFocusSection";
import type {
  DashboardQuickAction,
  FocusItem,
} from "@/lib/domain/dashboard-engine";
import type {
  ActiveSession,
  DashboardTileId,
  FocusRuleId,
  PaymentMethod,
  Student,
} from "@/types";
import { formatPaise, paiseToRupees, rupeesToPaise } from "@/lib/money";

const TILE_LABELS: Record<DashboardTileId, { title: string; subtitle: string }> = {
  collection_today: {
    title: "Collection",
    subtitle: "Total payments in selected range",
  },
  dues_outstanding: {
    title: "Dues outstanding",
    subtitle: "Unpaid fee balance across passes",
  },
  active_students: {
    title: "Active members",
    subtitle: "Plans active or expiring today",
  },
  occupancy: {
    title: "Occupancy",
    subtitle: "Seats assigned vs seats in service",
  },
  inside_now: {
    title: "Inside now",
    subtitle: "Live checked-in students right now",
  },
  expiring_passes: {
    title: "Expiring passes",
    subtitle: "Passes ending within alert window",
  },
  renewal_rate: {
    title: "Renewal rate",
    subtitle: "Renewed within 7 days (last 30d)",
  },
  new_admissions: {
    title: "New admissions",
    subtitle: "Students joined in selected range",
  },
};

const DEFAULT_TILE_ORDER: DashboardTileId[] = [
  "collection_today",
  "dues_outstanding",
  "active_students",
  "occupancy",
  "inside_now",
  "expiring_passes",
  "renewal_rate",
  "new_admissions",
];

export function CustomizeTilesDrawer({
  isOpen,
  onClose,
  availableTileIds,
  selectedTileIds,
  onSave,
}: {
  isOpen: boolean;
  onClose: () => void;
  availableTileIds: DashboardTileId[];
  selectedTileIds: DashboardTileId[];
  onSave: (tileIds: DashboardTileId[]) => Promise<void>;
}) {
  const [draft, setDraft] = useState<DashboardTileId[]>(selectedTileIds);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(selectedTileIds);
      setNotice(null);
    }
  }, [isOpen, selectedTileIds]);

  const addTile = (id: DashboardTileId) => {
    if (draft.includes(id)) return;
    if (draft.length >= 4) {
      setNotice("Maximum 4 tiles selected. Remove one above first.");
      return;
    }
    setNotice(null);
    setDraft((prev) => [...prev, id]);
  };

  const removeTile = (id: DashboardTileId) => {
    if (draft.length <= 3) {
      setNotice("Keep at least 3 tiles on the dashboard.");
      return;
    }
    setNotice(null);
    setDraft((prev) => prev.filter((item) => item !== id));
  };

  const moveTile = (id: DashboardTileId, delta: -1 | 1) => {
    setNotice(null);
    setDraft((prev) => {
      const idx = prev.indexOf(id);
      if (idx === -1) return prev;
      const nextIdx = idx + delta;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const handleResetDefaults = () => {
    setNotice(null);
    const availableSet = new Set(availableTileIds);
    const defaults = DEFAULT_TILE_ORDER.filter((id) => availableSet.has(id)).slice(0, 4);
    setDraft(defaults.length >= 3 ? defaults : availableTileIds.slice(0, 4));
  };

  const handleSave = async () => {
    if (draft.length < 3) {
      setNotice("Keep at least 3 tiles on the dashboard.");
      return;
    }
    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const unselectedIds = availableTileIds.filter((id) => !draft.includes(id));

  return (
    <Drawer
      isOpen={isOpen}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="Customize Key Numbers"
      subtitle="Show 3 to 4 tiles and set their order."
      mobileMode="sheet"
      footer={
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-caption text-fg-3">
            <span className="tabular-nums font-medium">
              {draft.length} of 4 selected (min 3)
            </span>
            <Button
              type="button"
              variant="link"
              size="sm"
              disabled={saving}
              onClick={handleResetDefaults}
              className="!min-h-8"
            >
              Reset defaults
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={saving}
              onClick={onClose}
              className="flex-1 sm:flex-initial"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              loading={saving}
              disabled={saving || draft.length < 3}
              onClick={handleSave}
              className="flex-[2] sm:flex-initial"
            >
              {saving ? "Saving..." : "Save tiles"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-control bg-warn-bg border border-warn/25 px-3 py-2 text-caption font-medium text-warn"
          >
            {notice}
          </div>
        )}

        <div className="space-y-2">
          <p className="text-overline uppercase font-semibold tracking-wider text-fg-3 tabular-nums">
            Shown on dashboard ({draft.length}/4)
          </p>
          <div className="divide-y divide-line border border-line rounded-card overflow-hidden bg-surface">
            {draft.map((id, idx) => {
              const meta = TILE_LABELS[id];
              if (!meta) return null;
              const atMin = draft.length <= 3;
              return (
                <div
                  key={id}
                  className="min-h-[58px] px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2.5 bg-accent-soft/35"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-tag bg-accent text-on-accent text-caption font-bold tabular-nums inline-flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-row font-semibold text-ink truncate">
                        {meta.title}
                      </p>
                      <p className="text-caption text-ink-3 truncate">
                        {meta.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => moveTile(id, -1)}
                      disabled={idx === 0 || saving}
                      aria-label={`Move ${meta.title} up`}
                      className="!w-9 !h-9 !border-transparent hover:!bg-surface"
                    >
                      <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => moveTile(id, 1)}
                      disabled={idx === draft.length - 1 || saving}
                      aria-label={`Move ${meta.title} down`}
                      className="!w-9 !h-9 !border-transparent hover:!bg-surface"
                    >
                      <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-disabled={atMin}
                      disabled={saving}
                      onClick={() => removeTile(id)}
                      aria-label={`Remove ${meta.title}`}
                      className={`!w-9 !h-9 !border-transparent ${
                        atMin
                          ? "!text-fg-3 opacity-45"
                          : "!text-bad hover:!bg-bad-bg/60"
                      }`}
                    >
                      <Minus className="w-4 h-4" strokeWidth={1.75} />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {unselectedIds.length > 0 && (
          <div className="space-y-2">
            <p className="text-overline uppercase font-semibold tracking-wider text-fg-3">
              Available tiles
            </p>
            <div className="divide-y divide-line border border-line rounded-card overflow-hidden bg-surface">
              {unselectedIds.map((id) => {
                const meta = TILE_LABELS[id];
                const atMax = draft.length >= 4;
                return (
                  <Button
                    key={id}
                    type="button"
                    variant="ghost"
                    size="md"
                    disabled={saving}
                    aria-disabled={atMax}
                    onClick={() => addTile(id)}
                    className={`w-full !min-h-[58px] !px-3.5 sm:!px-4 !py-2.5 !rounded-none !border-0 !justify-between !text-left hover:!bg-sunken ${
                      atMax ? "opacity-60" : ""
                    }`}
                  >
                    <div className="min-w-0 text-left">
                      <p className="text-row font-semibold text-ink truncate">
                        {meta.title}
                      </p>
                      <p className="text-caption text-ink-3 truncate">
                        {meta.subtitle}
                      </p>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`w-8 h-8 rounded-tag flex items-center justify-center shrink-0 ${
                        atMax
                          ? "bg-sunken text-fg-3"
                          : "bg-accent-soft text-accent"
                      }`}
                    >
                      <Plus className="w-4 h-4" strokeWidth={2} />
                    </span>
                  </Button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}

export function FocusAllDrawer({
  isOpen,
  onClose,
  items,
  snoozedOrDismissedRules,
  onRunAction,
  onSnoozeOrDismiss,
  onRestoreRule,
}: {
  isOpen: boolean;
  onClose: () => void;
  items: FocusItem[];
  snoozedOrDismissedRules: FocusRuleId[];
  onRunAction: (item: FocusItem) => void;
  onSnoozeOrDismiss: (ruleId: FocusRuleId, mode: "snooze1" | "snooze7" | "dismiss", count: number) => void;
  onRestoreRule: (ruleId: FocusRuleId) => void;
}) {
  const [priorityFilter, setPriorityFilter] = useState<
    "all" | "high" | "medium" | "low"
  >("all");
  const [openMenuRule, setOpenMenuRule] = useState<FocusRuleId | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setOpenMenuRule(null);
      setPriorityFilter("all");
    }
  }, [isOpen]);

  useEffect(() => {
    if (!openMenuRule) return;
    const closeMenu = () => setOpenMenuRule(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpenMenuRule(null);
      }
    };
    window.addEventListener("click", closeMenu);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("click", closeMenu);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [openMenuRule]);

  const highCount = items.filter((i) => i.priority === "high").length;
  const mediumCount = items.filter((i) => i.priority === "medium").length;
  const lowCount = items.filter((i) => i.priority === "low").length;

  const filteredItems =
    priorityFilter === "all"
      ? items
      : items.filter((i) => i.priority === priorityFilter);

  const priorityFilterOptions = [
    { value: "all" as const, label: "All", count: items.length },
    ...(highCount > 0 ? [{ value: "high" as const, label: "Urgent", count: highCount }] : []),
    ...(mediumCount > 0
      ? [{ value: "medium" as const, label: "Follow up", count: mediumCount }]
      : []),
    ...(lowCount > 0 ? [{ value: "low" as const, label: "Heads up", count: lowCount }] : []),
  ];

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="All Focus Actions"
      subtitle="Ranked by priority, dues impact, and age."
      mobileMode="sheet"
    >
      <div className="space-y-4">
        {items.length > 0 && priorityFilterOptions.length > 2 && (
          <FilterChips
            ariaLabel="Filter focus actions by urgency"
            wrap
            value={priorityFilter}
            onChange={setPriorityFilter}
            options={priorityFilterOptions}
          />
        )}

        {filteredItems.length === 0 ? (
          <div className="py-6 px-4 rounded-card border border-line bg-surface flex items-center gap-3">
            <div className="w-9 h-9 rounded-tag bg-ok-bg border border-ok/15 text-ok flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-row font-semibold text-fg">All caught up</p>
              <p className="text-caption text-fg-3">
                No active focus items match this view right now.
              </p>
            </div>
          </div>
        ) : (
          <div className="border border-line rounded-card divide-y divide-line bg-surface">
            {filteredItems.map((item, idx) => (
              <FocusRow
                key={item.rule}
                item={item}
                isPrimary={priorityFilter === "all" && idx === 0}
                isMenuOpen={openMenuRule === item.rule}
                menuPlacement={
                  filteredItems.length > 2 && idx >= filteredItems.length - 2
                    ? "top"
                    : "bottom"
                }
                rowPaddingClassName="px-3.5 sm:px-4 py-3"
                onToggleMenu={(rule) =>
                  setOpenMenuRule((prev) => (prev === rule ? null : rule))
                }
                onRunAction={(chosen) => {
                  onClose();
                  onRunAction(chosen);
                }}
                onSnoozeOrDismiss={(ruleId, mode, count) => {
                  setOpenMenuRule(null);
                  onSnoozeOrDismiss(ruleId, mode, count);
                }}
              />
            ))}
          </div>
        )}

        {snoozedOrDismissedRules.length > 0 && (
          <div className="space-y-2 pt-1">
            <h3 className="text-overline font-semibold uppercase tracking-wider text-fg-3">
              Snoozed or dismissed
            </h3>
            <div className="divide-y divide-line border border-line rounded-card bg-surface">
              {snoozedOrDismissedRules.map((ruleId) => {
                const RuleIcon = FOCUS_RULE_ICON[ruleId] ?? RotateCcw;
                return (
                  <div
                    key={ruleId}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-caption"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-tag bg-sunken border border-line text-fg-3 flex items-center justify-center shrink-0">
                        <RuleIcon className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </span>
                      <span className="font-medium text-fg capitalize truncate">
                        {ruleId.replace(/_/g, " ")}
                      </span>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="!rounded-tag !min-h-8 shrink-0"
                      onClick={() => onRestoreRule(ruleId)}
                    >
                      <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Restore</span>
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}

export function CollectDueSheet({
  isOpen,
  onClose,
  studentsWithDues,
  onSubmitPayment,
}: {
  isOpen: boolean;
  onClose: () => void;
  studentsWithDues: Student[];
  onSubmitPayment: (params: {
    studentId: string;
    amountRupees: number;
    method: PaymentMethod;
  }) => Promise<boolean>;
}) {
  const [selectedId, setSelectedId] = useState<string>("");
  const [amountInput, setAmountInput] = useState<string>("");
  const [method, setMethod] = useState<PaymentMethod>("UPI");
  const [submitting, setSubmitting] = useState(false);

  const selectedStudent =
    studentsWithDues.find((s) => s.id === selectedId) || studentsWithDues[0] || null;

  useEffect(() => {
    if (!isOpen) return;
    const first = studentsWithDues[0];
    if (first?.activeMembership) {
      const duePaise =
        first.activeMembership.balanceDuePaise ??
        rupeesToPaise(first.activeMembership.balanceDue || 0);
      setSelectedId(first.id);
      setAmountInput(String(paiseToRupees(duePaise)));
    }
  }, [isOpen, studentsWithDues]);

  const handleSelectStudent = (s: Student) => {
    setSelectedId(s.id);
    const duePaise =
      s.activeMembership?.balanceDuePaise ??
      rupeesToPaise(s.activeMembership?.balanceDue || 0);
    setAmountInput(String(paiseToRupees(duePaise)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent) return;
    const rupees = Number(amountInput);
    if (!Number.isFinite(rupees) || rupees <= 0) return;
    setSubmitting(true);
    try {
      const ok = await onSubmitPayment({
        studentId: selectedStudent.id,
        amountRupees: rupees,
        method,
      });
      if (ok) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Collect Pending Dues"
      subtitle="Payment updates the focus queue and dues tile immediately."
      mobileMode="sheet"
    >
      {studentsWithDues.length === 0 ? (
        <p className="text-sm text-fg-3 py-6 text-center">
          No pending dues to collect.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <span className="text-overline font-semibold uppercase tracking-wider text-fg-3">
              Student owing dues
            </span>
            <div className="divide-y divide-line border border-line rounded-control max-h-48 overflow-y-auto">
              {studentsWithDues.map((s) => {
                const duePaise =
                  s.activeMembership?.balanceDuePaise ??
                  rupeesToPaise(s.activeMembership?.balanceDue || 0);
                const active = selectedStudent?.id === s.id;
                return (
                  <Button
                    key={s.id}
                    type="button"
                    variant="ghost"
                    size="md"
                    onClick={() => handleSelectStudent(s)}
                    className={`w-full !min-h-12 !px-3.5 !py-2.5 !rounded-none !border-0 !justify-between !text-left ${
                      active ? "!bg-accent-soft" : "!bg-surface hover:!bg-sunken"
                    }`}
                  >
                    <div className="min-w-0 text-left">
                      <p className="text-row font-semibold text-ink truncate">
                        {s.fullName}
                      </p>
                      <p className="text-secondary text-ink-3">
                        <span className="font-mono">{s.activeMembership?.seatCode || "FLEX"}</span> | {s.activeMembership?.planName}
                      </p>
                    </div>
                    <span className="tabular-nums text-secondary font-semibold text-bad shrink-0">
                      {formatPaise(duePaise)}
                    </span>
                  </Button>
                );
              })}
            </div>
          </div>

          {selectedStudent && (
            <>
              <div>
                <label className="block text-overline font-bold uppercase tracking-[0.07em] text-ink-3 mb-1.5">
                  Amount to collect (₹)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step="1"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2.5 rounded-control border-[1.5px] border-line-strong bg-surface text-input font-medium tabular-nums text-ink focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
                />
              </div>

              <div>
                <span className="block text-overline font-bold uppercase tracking-[0.07em] text-ink-3 mb-1.5">
                  Payment mode
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(["UPI", "CASH", "CARD"] as const).map((m) => (
                    <Button
                      key={m}
                      type="button"
                      variant={method === m ? "ghost" : "secondary"}
                      size="sm"
                      onClick={() => setMethod(m)}
                      className={`!min-h-11 !rounded-control !border-[1.5px] !text-secondary !font-semibold ${
                        method === m
                          ? "!bg-accent-soft !border-accent !text-accent"
                          : "!bg-sunken !border-line-strong !text-ink"
                      }`}
                    >
                      {m}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Button
                  type="submit"
                  size="lg"
                  disabled={submitting}
                  className="flex-1"
                >
                  {submitting ? "Recording..." : "Collect & Generate Receipt"}
                </Button>
                <Link
                  href="/memberships?filter=dues"
                  className={buttonClasses({ variant: "secondary" })}
                >
                  Open list
                </Link>
              </div>
            </>
          )}
        </form>
      )}
    </Drawer>
  );
}

export function OverstayCheckOutSheet({
  isOpen,
  onClose,
  sessions,
  onCheckOut,
}: {
  isOpen: boolean;
  onClose: () => void;
  sessions: ActiveSession[];
  onCheckOut: (studentId: string) => Promise<void>;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Students Still Inside"
      subtitle="Check out active sessions directly or open the attendance terminal."
      mobileMode="sheet"
    >
      <div className="space-y-4">
        {sessions.length === 0 ? (
          <p className="text-sm text-fg-3 py-6 text-center">
            No active sessions pending check-out.
          </p>
        ) : (
          <div className="divide-y divide-line border-y border-line">
            {sessions.map((sess) => (
              <div
                key={sess.studentId}
                className="py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-fg truncate">
                    {sess.studentName}
                  </p>
                  <p className="text-caption text-fg-3 tabular-nums">
                    Seat <span className="font-mono">{sess.seatCode}</span>
                    {sess.shiftName ? ` | ${sess.shiftName}` : ""} | In {sess.checkInTime}
                  </p>
                </div>
                <Button
                  variant="danger-outline"
                  disabled={busyId === sess.studentId}
                  onClick={async () => {
                    setBusyId(sess.studentId);
                    try {
                      await onCheckOut(sess.studentId);
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  className="shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{busyId === sess.studentId ? "..." : "Check out"}</span>
                </Button>
              </div>
            ))}
          </div>
        )}
        <Link
          href="/attendance"
          className={buttonClasses({ variant: "secondary", size: "lg", className: "w-full" })}
        >
          Open Attendance
        </Link>
      </div>
    </Drawer>
  );
}

export function QuickActionsSheet({
  isOpen,
  onClose,
  actions,
  onSendSelfJoinLink,
}: {
  isOpen: boolean;
  onClose: () => void;
  actions: DashboardQuickAction[];
  onSendSelfJoinLink?: () => void;
}) {
  const metaFor = (id: DashboardQuickAction["id"]) => {
    if (id === "add_student") {
      return { Icon: UserPlus, subtitle: "Full guided intake & KYC" };
    }
    if (id === "add_lead") {
      return { Icon: PhoneCall, subtitle: "Log walk-in or phone enquiry" };
    }
    if (id === "record_payment") {
      return { Icon: CreditCard, subtitle: "Collect fees, dues, or issue receipt" };
    }
    return { Icon: CheckCircle2, subtitle: "Mark student entry or exit on floor" };
  };

  const hasAddStudent = actions.some((a) => a.id === "add_student");
  const otherActions = actions.filter((a) => a.id !== "add_student");

  const rowClassName =
    "group min-h-[60px] px-4 py-3.5 flex items-center justify-between gap-3 bg-surface hover:bg-sunken/60 transition-colors";
  const iconBoxClassName =
    "w-9 h-9 rounded-tag bg-sunken border border-line text-fg-2 flex items-center justify-center shrink-0";

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Quick Actions"
      subtitle="Start a common desk flow in one tap."
      mobileMode="sheet"
    >
      <div className="divide-y divide-line border border-line rounded-card overflow-hidden bg-surface">
        {hasAddStudent && (
          <>
            <Link href="/admissions/new" onClick={onClose} className={rowClassName}>
              <div className="flex items-center gap-3 min-w-0">
                <span className={iconBoxClassName}>
                  <UserPlus className="w-4 h-4" strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <span className="text-row font-semibold text-fg block truncate">
                    New Admission
                  </span>
                  <span className="text-caption text-fg-3 block truncate">
                    Full guided intake &amp; KYC
                  </span>
                </div>
              </div>
              <ChevronRight
                className="w-4 h-4 text-fg-3 group-hover:text-fg transition-colors shrink-0"
                strokeWidth={1.75}
              />
            </Link>

            <Link
              href="/admissions/new?mode=quick"
              onClick={onClose}
              className={rowClassName}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className={iconBoxClassName}>
                  <Zap className="w-4 h-4" strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <span className="text-row font-semibold text-fg block truncate">
                    Quick Walk-In
                  </span>
                  <span className="text-caption text-fg-3 block truncate">
                    Name &amp; mobile only; complete details later
                  </span>
                </div>
              </div>
              <ChevronRight
                className="w-4 h-4 text-fg-3 group-hover:text-fg transition-colors shrink-0"
                strokeWidth={1.75}
              />
            </Link>

            {onSendSelfJoinLink && (
              <Button
                type="button"
                variant="ghost"
                size="lg"
                onClick={() => {
                  onClose();
                  onSendSelfJoinLink();
                }}
                className="group w-full !min-h-[60px] !px-4 !py-3.5 !justify-between !rounded-none !border-0 text-left hover:!bg-sunken/60"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className={iconBoxClassName}>
                    <Send className="w-4 h-4" strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0 text-left">
                    <span className="text-row font-semibold text-fg block truncate">
                      Send Self-Join Link
                    </span>
                    <span className="text-caption text-fg-3 font-normal block truncate">
                      Share registration link with student
                    </span>
                  </span>
                </span>
                <ChevronRight
                  className="w-4 h-4 text-fg-3 group-hover:text-fg transition-colors shrink-0"
                  strokeWidth={1.75}
                />
              </Button>
            )}
          </>
        )}

        {otherActions.map((act) => {
          const { Icon, subtitle } = metaFor(act.id);
          return (
            <Link
              key={act.id}
              href={act.href}
              onClick={onClose}
              className={rowClassName}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className={iconBoxClassName}>
                  <Icon className="w-4 h-4" strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <span className="text-row font-semibold text-fg block truncate">
                    {act.label}
                  </span>
                  <span className="text-caption text-fg-3 block truncate">
                    {subtitle}
                  </span>
                </div>
              </div>
              <ChevronRight
                className="w-4 h-4 text-fg-3 group-hover:text-fg transition-colors shrink-0"
                strokeWidth={1.75}
              />
            </Link>
          );
        })}
      </div>
    </Drawer>
  );
}
