"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  CreditCard,
  LogOut,
  RefreshCw,
  UserPlus,
  CheckCircle2,
  RotateCcw,
} from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import { Button, buttonClasses } from "@/components/ui/Button";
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
    title: "Active students",
    subtitle: "Passes active or expiring today",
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

  useEffect(() => {
    if (isOpen) {
      setDraft(selectedTileIds);
    }
  }, [isOpen, selectedTileIds]);

  const toggleTile = (id: DashboardTileId) => {
    setDraft((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 3) return prev;
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const handleSave = async () => {
    if (draft.length < 3) return;
    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Customize Key Numbers"
      subtitle="Choose 3 to 4 tiles allowed for your role."
      mobileMode="sheet"
    >
      <div className="space-y-4">
        <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-xl overflow-hidden bg-white">
          {availableTileIds.map((id) => {
            const meta = TILE_LABELS[id];
            const selected = draft.includes(id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => toggleTile(id)}
                className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0D2137]">{meta.title}</p>
                  <p className="text-xs text-[#64748B]">{meta.subtitle}</p>
                </div>
                <span
                  aria-hidden="true"
                  className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border ${
                    selected
                      ? "bg-[#00A896] border-[#00A896] text-white"
                      : "border-[#CBD5E1] bg-white text-transparent"
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-xs text-[#64748B]">
          <span className="tabular-nums">{draft.length} of 4 selected (min 3)</span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={saving || draft.length < 3}
              onClick={handleSave}
            >
              {saving ? "Saving..." : "Save tiles"}
            </Button>
          </div>
        </div>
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
  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="All Focus Actions"
      subtitle="Ranked by priority, dues impact, and age."
      mobileMode="sheet"
    >
      <div className="space-y-5">
        {items.length === 0 ? (
          <p className="text-sm text-[#64748B] py-6 text-center">
            All caught up. No active focus items right now.
          </p>
        ) : (
          <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
            {items.map((item) => (
              <div key={item.rule} className="py-3.5 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider ${
                        item.priority === "high"
                          ? "text-[#B91C1C]"
                          : item.priority === "medium"
                            ? "text-[#B45309]"
                            : "text-[#475569]"
                      }`}
                    >
                      {item.priority}
                    </span>
                    <p className="text-sm font-semibold text-[#0D2137] mt-0.5">
                      {item.message}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      onClose();
                      onRunAction(item);
                    }}
                    className="shrink-0"
                  >
                    {item.actionLabel}
                  </Button>
                </div>

                {item.dismissible && (
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B]">
                    <button
                      type="button"
                      onClick={() => onSnoozeOrDismiss(item.rule, "snooze1", item.count)}
                      className="min-h-[36px] hover:text-[#0D2137] underline cursor-pointer"
                    >
                      Snooze 1 day
                    </button>
                    <button
                      type="button"
                      onClick={() => onSnoozeOrDismiss(item.rule, "snooze7", item.count)}
                      className="min-h-[36px] hover:text-[#0D2137] underline cursor-pointer"
                    >
                      Snooze 7 days
                    </button>
                    <button
                      type="button"
                      onClick={() => onSnoozeOrDismiss(item.rule, "dismiss", item.count)}
                      className="min-h-[36px] hover:text-[#B91C1C] underline cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {snoozedOrDismissedRules.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
              Snoozed or dismissed
            </h3>
            <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-xl">
              {snoozedOrDismissedRules.map((ruleId) => (
                <div
                  key={ruleId}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-medium text-[#0D2137] capitalize">
                    {ruleId.replace(/_/g, " ")}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRestoreRule(ruleId)}
                    className="min-h-[36px] inline-flex items-center gap-1 font-semibold text-[#00877A] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore
                  </button>
                </div>
              ))}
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
        <p className="text-sm text-[#64748B] py-6 text-center">
          No pending dues to collect.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
              Student owing dues
            </span>
            <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-xl max-h-48 overflow-y-auto">
              {studentsWithDues.map((s) => {
                const duePaise =
                  s.activeMembership?.balanceDuePaise ??
                  rupeesToPaise(s.activeMembership?.balanceDue || 0);
                const active = selectedStudent?.id === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectStudent(s)}
                    className={`w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer ${
                      active ? "bg-[#E6F7F5]/60" : "bg-white hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0D2137] truncate">
                        {s.fullName}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {s.activeMembership?.seatCode || "FLEX"} | {s.activeMembership?.planName}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-bold text-[#B91C1C] shrink-0">
                      {formatPaise(duePaise)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedStudent && (
            <>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#64748B] mb-1">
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
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm font-mono tabular-nums text-[#0D2137]"
                />
              </div>

              <div>
                <span className="block text-xs font-bold uppercase tracking-wider text-[#64748B] mb-1.5">
                  Payment mode
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(["UPI", "CASH", "CARD"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMethod(m)}
                      className={`min-h-[44px] rounded-xl border text-xs font-bold cursor-pointer ${
                        method === m
                          ? "bg-[#00A896] border-[#00A896] text-white"
                          : "bg-white border-[#CBD5E1] text-[#0D2137]"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Button
                  type="submit"
                  size="lg"
                  disabled={submitting}
                  className="flex-1 font-bold"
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
          <p className="text-sm text-[#64748B] py-6 text-center">
            No active sessions pending check-out.
          </p>
        ) : (
          <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
            {sessions.map((sess) => (
              <div
                key={sess.studentId}
                className="py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0D2137] truncate">
                    {sess.studentName}
                  </p>
                  <p className="text-xs text-[#64748B] font-mono tabular-nums">
                    Seat {sess.seatCode} | {sess.shiftName} | In {sess.checkInTime}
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
          className="min-h-[44px] w-full inline-flex items-center justify-center rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#0D2137] hover:bg-[#F8FAFC]"
        >
          Open Attendance Terminal
        </Link>
      </div>
    </Drawer>
  );
}

export function QuickActionsSheet({
  isOpen,
  onClose,
  actions,
}: {
  isOpen: boolean;
  onClose: () => void;
  actions: DashboardQuickAction[];
}) {
  const iconFor = (id: DashboardQuickAction["id"]) => {
    if (id === "add_student") return UserPlus;
    if (id === "record_payment") return CreditCard;
    return CheckCircle2;
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Quick Actions"
      subtitle="Start a common desk flow in one tap."
      mobileMode="sheet"
    >
      <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-xl overflow-hidden bg-white">
        {actions.map((act) => {
          const Icon = iconFor(act.id);
          return (
            <Link
              key={act.id}
              href={act.href}
              onClick={onClose}
              className="min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFC]"
            >
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-[#E6F7F5] text-[#00877A] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </span>
                <span className="text-sm font-semibold text-[#0D2137]">
                  {act.label}
                </span>
              </div>
              <RefreshCw className="w-3.5 h-3.5 text-transparent" />
            </Link>
          );
        })}
      </div>
    </Drawer>
  );
}
