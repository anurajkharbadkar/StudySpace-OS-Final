"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  ExternalLink,
  MessageCircle,
  Phone,
  Grid3X3,
  Trash2,
  UserPlus,
} from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import { Button } from "@/components/ui/Button";
import { GuidingDot } from "@/components/ui/GuidingDot";
import { Badge } from "@/components/ui/Badge";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import {
  buildLeadWhatsAppHref,
  computeFirstTaskDueAt,
  isLeadCold,
  isLeadOverdue,
  renderLeadTemplate,
} from "@/lib/domain/student-leads";
import { formatPaise } from "@/lib/money";
import type {
  Branch,
  LeadActivity,
  LeadTask,
  LeadsConfig,
  MembershipPlan,
  Seat as SeatType,
  Shift,
  StudentLead,
} from "@/types";

type MaskedStudentLead = StudentLead & { phoneMasked?: boolean };

export function LeadInspectorDrawer({
  leadId,
  isOpen,
  onClose,
  config,
  shifts,
  seats,
  plans,
  activeBranch,
  libraryName,
  staffOptions,
  canEdit,
  canAssign,
  canConvert,
  canDelete,
  onLeadChanged,
  onLeadArchived,
  showToast,
}: {
  leadId: string | null;
  isOpen: boolean;
  onClose: () => void;
  config: LeadsConfig;
  shifts: Shift[];
  seats: SeatType[];
  plans: MembershipPlan[];
  activeBranch?: Branch | null;
  libraryName?: string;
  staffOptions: Array<{ id: string; fullName: string }>;
  canEdit: boolean;
  canAssign: boolean;
  canConvert: boolean;
  canDelete: boolean;
  onLeadChanged: () => void;
  onLeadArchived?: (leadId: string, leadName: string) => void;
  showToast: (
    message: string,
    type?: "success" | "error" | "warning" | "info",
    action?: { label: string; onClick: () => void }
  ) => void;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"overview" | "activity" | "tasks" | "whatsapp">("overview");
  const [loading, setLoading] = useState(false);
  const [lead, setLead] = useState<MaskedStudentLead | null>(null);
  const [activities, setActivities] = useState<LeadActivity[]>([]);
  const [tasks, setTasks] = useState<LeadTask[]>([]);
  const [seatHold, setSeatHold] = useState<{ id: string; seatId: string; shiftId: string; expiresAt: string } | null>(null);
  const [waitlistEntry, setWaitlistEntry] = useState<{ id: string; status: string } | null>(null);
  const [unmaskedPhone, setUnmaskedPhone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Quick call log + "What happens next?"
  const [callOutcome, setCallOutcome] = useState<"CONNECTED" | "NO_ANSWER" | "CALLBACK" | "WRONG_NUMBER" | "NOT_INTERESTED">("CONNECTED");
  const [callSummary, setCallSummary] = useState("");
  const [nextFollowUpPreset, setNextFollowUpPreset] = useState<"NONE" | "2H" | "EVENING" | "NEXT_MORNING">("NEXT_MORNING");

  // Visit scheduler
  const [visitDateTime, setVisitDateTime] = useState("");

  // Lost reason prompt
  const [showLostPrompt, setShowLostPrompt] = useState(false);
  const [lostReason, setLostReason] = useState(config.lostReasons[0] || "Fee / budget mismatch");

  // Seat hold picker
  const [showSeatHoldBox, setShowSeatHoldBox] = useState(false);
  const [holdShiftId, setHoldShiftId] = useState(shifts[0]?.id || "");
  const [holdSeatId, setHoldSeatId] = useState("");

  // WhatsApp composer
  const [waLocale, setWaLocale] = useState<"en" | "hi" | "mr">("en");
  const [waTemplateId, setWaTemplateId] = useState(config.templates[0]?.id || "");
  const [waBody, setWaBody] = useState("");

  // New task input
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDue, setNewTaskDue] = useState("");

  const fetchDetail = useCallback(async () => {
    if (!leadId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/student-leads/${encodeURIComponent(leadId)}`);
      if (res.ok) {
        const data = await res.json();
        setLead(data.lead);
        setActivities(data.activities || []);
        setTasks(data.tasks || []);
        setSeatHold(data.seatHold || null);
        setWaitlistEntry(data.waitlistEntry || null);
        if (data.lead && !data.lead.phoneMasked) {
          setUnmaskedPhone(data.lead.phone);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    if (isOpen && leadId) {
      setTab("overview");
      setShowLostPrompt(false);
      setShowSeatHoldBox(false);
      setUnmaskedPhone(null);
      void fetchDetail();
    }
  }, [isOpen, leadId, fetchDetail]);

  const minMonthlyFee = useMemo(() => {
    const prices = plans
      .map((p) => p.basePricePaise)
      .filter((v): v is number => typeof v === "number" && v > 0);
    if (prices.length === 0) return "Rs 1,200/month";
    return `${formatPaise(Math.min(...prices))}/month`;
  }, [plans]);

  useEffect(() => {
    if (!lead) return;
    const tpl = config.templates.find((t) => t.id === waTemplateId) || config.templates[0];
    if (!tpl) return;
    setWaBody(
      renderLeadTemplate({
        template: tpl,
        locale: waLocale,
        lead,
        libraryName,
        branch: activeBranch || null,
        minMonthlyFeeFormatted: minMonthlyFee,
      })
    );
  }, [lead, waTemplateId, waLocale, config.templates, libraryName, activeBranch, minMonthlyFee]);

  const handleUnmask = async () => {
    if (!lead) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/student-leads/${encodeURIComponent(lead.id)}/unmask`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.phone) {
        setUnmaskedPhone(data.phone);
        setLead((prev) => (prev ? { ...prev, phone: data.phone, phoneMasked: false } : prev));
        void fetchDetail();
        showToast("Contact number unmasked and logged to audit trail.", "info");
      } else {
        showToast(data.error || "Permission required to reveal number.", "error");
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePatch = async (payload: Record<string, unknown>, toastMsg?: string) => {
    if (!lead) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/student-leads/${encodeURIComponent(lead.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        await fetchDetail();
        onLeadChanged();
        if (toastMsg) showToast(toastMsg, "success");
      } else {
        showToast(data.error || "Could not update lead.", "error");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLogCall = async () => {
    if (!lead) return;
    setBusy(true);
    try {
      const nextAt =
        nextFollowUpPreset === "NONE" ? undefined : computeFirstTaskDueAt(nextFollowUpPreset);
      const outcomeLabels: Record<string, string> = {
        CONNECTED: "Connected on call",
        NO_ANSWER: "No answer",
        CALLBACK: "Requested callback",
        WRONG_NUMBER: "Wrong / invalid number",
        NOT_INTERESTED: "Not interested",
      };
      const summary = callSummary.trim()
        ? `${outcomeLabels[callOutcome]}: ${callSummary.trim()}`
        : outcomeLabels[callOutcome];

      const res = await fetch(`/api/student-leads/${encodeURIComponent(lead.id)}/activity`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "CALL",
          outcome: callOutcome,
          summary,
          completeOpenTasks: true,
          ...(nextAt ? { nextActionAt: nextAt, nextActionType: "CALL" } : {}),
        }),
      });
      if (res.ok) {
        setCallSummary("");
        await fetchDetail();
        onLeadChanged();
        showToast("Call logged and follow-up updated.", "success");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendWhatsApp = async () => {
    if (!lead) return;
    const phoneToUse = unmaskedPhone || (!lead.phoneMasked ? lead.phone : "");
    if (!phoneToUse) {
      showToast("Reveal phone number before opening WhatsApp.", "warning");
      return;
    }
    const tpl = config.templates.find((t) => t.id === waTemplateId) || config.templates[0];
    const built = buildLeadWhatsAppHref({
      phone: phoneToUse,
      template: tpl,
      locale: waLocale,
      lead,
      libraryName,
      branch: activeBranch || null,
      customMessage: waBody,
    });
    if (built.url) {
      window.open(built.url, "_blank", "noopener,noreferrer");
    }
    await fetch(`/api/student-leads/${encodeURIComponent(lead.id)}/activity`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "WHATSAPP",
        outcome: "SENT",
        summary: `Opened WhatsApp (${waLocale.toUpperCase()}): ${built.text.slice(0, 90)}`,
      }),
    });
    await fetchDetail();
    onLeadChanged();
  };

  const handleCreateSeatHold = async () => {
    if (!lead || !holdSeatId || (shifts.length > 0 && !holdShiftId)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/student-leads/${encodeURIComponent(lead.id)}/seat-hold`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seatId: holdSeatId, shiftId: holdShiftId, holdMinutes: 120 }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setShowSeatHoldBox(false);
        await fetchDetail();
        onLeadChanged();
        showToast("Seat held for 2 hours.", "success");
      } else {
        showToast(data.error || "Could not hold seat.", "error");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReleaseSeatHold = async () => {
    if (!lead) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/student-leads/${encodeURIComponent(lead.id)}/seat-hold`, {
        method: "DELETE",
      });
      if (res.ok) {
        await fetchDetail();
        onLeadChanged();
        showToast("Seat hold released.", "info");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAddToWaitlist = async () => {
    if (!lead) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/student-leads/${encodeURIComponent(lead.id)}/waitlist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredShiftId: lead.preferredShiftId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        await fetchDetail();
        onLeadChanged();
        showToast("Added prospect to shift waitlist.", "success");
      } else {
        showToast(data.error || "Failed to add to waitlist.", "error");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleTaskDone = async (task: LeadTask) => {
    if (!lead) return;
    setBusy(true);
    try {
      await fetch(`/api/student-leads/${encodeURIComponent(lead.id)}/tasks`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: task.id,
          status: task.status === "DONE" ? "OPEN" : "DONE",
        }),
      });
      await fetchDetail();
      onLeadChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead || !newTaskTitle.trim()) return;
    setBusy(true);
    try {
      const dueAt = newTaskDue
        ? new Date(newTaskDue).toISOString()
        : computeFirstTaskDueAt("NEXT_MORNING");
      await fetch(`/api/student-leads/${encodeURIComponent(lead.id)}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newTaskTitle.trim(), kind: "FOLLOW_UP", dueAt }),
      });
      setNewTaskTitle("");
      setNewTaskDue("");
      await fetchDetail();
      onLeadChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleArchive = async () => {
    if (!lead) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/student-leads/${encodeURIComponent(lead.id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        onClose();
        onLeadChanged();
        onLeadArchived?.(lead.id, lead.fullName);
      }
    } finally {
      setBusy(false);
    }
  };

  const stageCfg = config.stages.find((s) => s.id === lead?.stage);
  const badgeVariant =
    lead?.outcome === "WON"
      ? "active"
      : lead?.outcome === "LOST"
      ? "overdue"
      : stageCfg?.colorTone === "warn"
      ? "expiring"
      : stageCfg?.colorTone === "ok"
      ? "active"
      : "neutral";

  const displayPhone = unmaskedPhone || lead?.phone || "";
  const availableSeats = seats.filter((s) => s.status === "AVAILABLE" && s.isActive !== false);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={lead?.fullName || "Enquiry Details"}
      subtitle={lead ? `${lead.leadCode} | ${lead.source}` : "Loading enquiry..."}
      width="max-w-[480px]"
      mobileMode="sheet"
    >
      {loading && !lead ? (
        <div className="py-12 text-center text-secondary text-fg-3">Loading enquiry...</div>
      ) : !lead ? (
        <div className="py-12 text-center text-secondary text-fg-3">Enquiry could not be loaded.</div>
      ) : (
        <div className="space-y-5 text-sm">
          {/* Top Link & Status Strip */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Badge variant={badgeVariant} dot>{stageCfg?.label || lead.stage}</Badge>
                {lead.outcome === "OPEN" && isLeadCold(lead, config) && (
                  <Badge variant="expiring">Cold</Badge>
                )}
              </div>
              <Link
                href={`/leads/${encodeURIComponent(lead.id)}`}
                onClick={onClose}
                className="min-h-9 inline-flex items-center gap-1 text-caption font-semibold text-accent hover:underline shrink-0"
              >
                <span>Open Full Profile</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* 2-Column Facts Grid (matches MobileDetailSheet) */}
            <dl className="grid grid-cols-2 gap-2.5">
              <div className="bg-sunken rounded-control px-3 py-2.5 min-w-0">
                <dt className="text-caption text-fg-3">Phone</dt>
                <dd className="mt-0.5 text-sm font-semibold text-fg tabular-nums truncate">
                  {lead.phoneMasked && !unmaskedPhone ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span>{lead.phone}</span>
                      <Button
                        variant="link"
                        size="sm"
                        onClick={() => void handleUnmask()}
                        disabled={busy}
                        className="!min-h-0 !h-auto !p-0 !text-caption"
                      >
                        Reveal
                      </Button>
                    </span>
                  ) : (
                    <a
                      href={`tel:${displayPhone}`}
                      className="hover:text-accent transition-colors"
                    >
                      {displayPhone}
                    </a>
                  )}
                </dd>
              </div>

              <div className="bg-sunken rounded-control px-3 py-2.5 min-w-0">
                <dt className="text-caption text-fg-3">Goal &amp; Shift</dt>
                <dd className="mt-0.5 text-sm font-semibold text-fg truncate">
                  {lead.examGoal || lead.preferredShiftName || "Flexible"}
                </dd>
              </div>

              <div className="bg-sunken rounded-control px-3 py-2.5 min-w-0">
                <dt className="text-caption text-fg-3">Next follow-up</dt>
                <dd
                  className={`mt-0.5 text-sm font-semibold tabular-nums truncate ${
                    isLeadOverdue(lead) ? "text-bad" : "text-fg"
                  }`}
                >
                  {lead.nextActionAt
                    ? new Date(lead.nextActionAt).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "Not scheduled"}
                </dd>
              </div>

              <div className="bg-sunken rounded-control px-3 py-2.5 min-w-0">
                <dt className="text-caption text-fg-3">Enquiry score</dt>
                <dd className="mt-0.5 text-sm font-semibold text-fg tabular-nums">
                  {lead.score} / 100
                </dd>
              </div>
            </dl>

            {/* Primary Outcome / Conversion CTA */}
            {lead.outcome === "WON" && lead.convertedStudentId ? (
              <div className="px-3.5 py-2.5 rounded-control bg-ok-bg border border-ok/20 flex items-center justify-between gap-2">
                <span className="text-caption font-semibold text-ok flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Joined as student
                </span>
                <Link
                  href={`/students/${encodeURIComponent(lead.convertedStudentId)}`}
                  onClick={onClose}
                  className="text-caption font-semibold text-accent inline-flex items-center gap-1 hover:underline"
                >
                  <span>Open profile</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : lead.outcome === "LOST" ? (
              <div className="px-3.5 py-2.5 rounded-control bg-bad-bg border border-bad/20 flex items-center justify-between gap-2">
                <span className="text-caption text-bad font-medium truncate">
                  Lost: {lead.lostReason || "Not specified"}
                </span>
                {canEdit && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handlePatch({ stage: "follow_up" }, "Enquiry reopened.")}
                  >
                    Reopen
                  </Button>
                )}
              </div>
            ) : canConvert ? (
              <Button
                size="lg"
                className="w-full"
                onClick={() => {
                  onClose();
                  router.push(`/admissions/new?leadId=${encodeURIComponent(lead.id)}`);
                }}
              >
                <UserPlus className="w-4 h-4" />
                <span>Convert to Student</span>
              </Button>
            ) : null}
          </div>

          <div className="border-b border-line -mx-4 sm:-mx-6 px-4 sm:px-6">
            <SegmentedControl
              variant="underline"
              fullWidthOnMobile
              ariaLabel="Enquiry inspector views"
              value={tab}
              onChange={(v) => setTab(v)}
              options={[
                { value: "overview", label: "Desk" },
                { value: "activity", label: "History", count: activities.length },
                { value: "tasks", label: "Tasks", count: tasks.filter((t) => t.status === "OPEN").length },
                { value: "whatsapp", label: "WhatsApp" },
              ]}
            />
          </div>

          {tab === "overview" && (
            <div className="space-y-5">
              {/* Log Call & Next Step (flat on canvas, no nested card) */}
              {canEdit && lead.outcome === "OPEN" && (
                <div className="space-y-3">
                  <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                    Log call &amp; next step
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: "CONNECTED", label: "Connected" },
                        { id: "NO_ANSWER", label: "No Answer" },
                        { id: "CALLBACK", label: "Callback" },
                        { id: "NOT_INTERESTED", label: "Not Interested" },
                        { id: "WRONG_NUMBER", label: "Wrong No." },
                      ] as const
                    ).map((o) => {
                      const active = callOutcome === o.id;
                      return (
                        <Button
                          key={o.id}
                          type="button"
                          variant={active ? "primary" : "secondary"}
                          size="sm"
                          onClick={() => setCallOutcome(o.id)}
                          className={`!min-h-8 !px-3 !rounded-pill !text-caption !font-semibold ${
                            active
                              ? "!bg-accent !text-on-accent !border-accent"
                              : "!bg-sunken !text-fg-2 !border-line hover:!text-fg"
                          }`}
                        >
                          {o.label}
                        </Button>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    placeholder="Call note (optional, e.g. Wants morning seat)"
                    value={callSummary}
                    onChange={(e) => setCallSummary(e.target.value)}
                    className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: "2H", label: "+2 hrs" },
                          { id: "EVENING", label: "6 PM" },
                          { id: "NEXT_MORNING", label: "Tomorrow" },
                          { id: "NONE", label: "No task" },
                        ] as const
                      ).map((p) => {
                        const active = nextFollowUpPreset === p.id;
                        return (
                          <Button
                            key={p.id}
                            type="button"
                            variant={active ? "secondary" : "ghost"}
                            size="sm"
                            onClick={() => setNextFollowUpPreset(p.id)}
                            className={`!min-h-8 !px-2.5 !rounded-tag !text-caption !font-semibold ${
                              active
                                ? "!bg-accent-soft !text-accent !border-accent/40"
                                : "!bg-sunken !text-fg-2 !border-line hover:!text-fg"
                            }`}
                          >
                            {p.label}
                          </Button>
                        );
                      })}
                    </div>
                    <Button
                      variant="secondary"
                      size="md"
                      disabled={busy}
                      onClick={() => void handleLogCall()}
                      className="shrink-0"
                    >
                      {lead.outcome === "OPEN" &&
                        (isLeadOverdue(lead) ||
                          isLeadCold(lead, config) ||
                          (lead.stage === "new" && !lead.lastContactedAt)) && (
                          <GuidingDot
                            tone={isLeadOverdue(lead) ? "red" : "amber"}
                            size="xs"
                            placement="top-right"
                            ringSurface="surface"
                            pulse
                          />
                        )}
                      <Check className="w-3.5 h-3.5 text-accent" />
                      <span>Log Call</span>
                    </Button>
                  </div>
                </div>
              )}

              {/* Stage & Assigned Staff */}
              <div className="pt-4 border-t border-line grid grid-cols-2 gap-3 text-caption">
                <div>
                  <label className="block font-medium text-fg-2 mb-1.5">Stage</label>
                  <SelectDropdown
                    fullWidth
                    disabled={!canEdit || busy}
                    value={lead.stage}
                    onChange={(e) => {
                      const nextStage = e.target.value;
                      const st = config.stages.find((x) => x.id === nextStage);
                      if (st?.isTerminal === "LOST") {
                        setShowLostPrompt(true);
                        return;
                      }
                      if (st?.isTerminal === "WON" && canConvert) {
                        onClose();
                        router.push(`/admissions/new?leadId=${encodeURIComponent(lead.id)}`);
                        return;
                      }
                      void handlePatch({ stage: nextStage }, `Moved to ${st?.label || nextStage}.`);
                    }}
                    options={config.stages
                      .filter((s) => s.enabled)
                      .map((s) => ({ value: s.id, label: s.label }))}
                  />
                </div>
                <div>
                  <label className="block font-medium text-fg-2 mb-1.5">Assigned Staff</label>
                  <SelectDropdown
                    fullWidth
                    disabled={!canAssign || busy}
                    value={lead.assignedStaffId || ""}
                    onChange={(e) =>
                      void handlePatch({ assignedStaffId: e.target.value }, "Enquiry reassigned.")
                    }
                    options={[
                      { value: "", label: "Unassigned" },
                      ...staffOptions.map((st) => ({ value: st.id, label: st.fullName })),
                    ]}
                  />
                </div>
              </div>

              {showLostPrompt && (
                <div className="p-3 rounded-control bg-bad-tint border border-line space-y-2 text-caption">
                  <p className="font-semibold text-bad">Select reason before marking Lost</p>
                  <SelectDropdown
                    className="w-full"
                    value={lostReason}
                    onChange={(e) => setLostReason(e.target.value)}
                    options={config.lostReasons.map((r) => ({ value: r, label: r }))}
                  />
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setShowLostPrompt(false)}>
                      Cancel
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        setShowLostPrompt(false);
                        const lostId =
                          config.stages.find((s) => s.isTerminal === "LOST")?.id || "lost";
                        void handlePatch({ stage: lostId, lostReason }, "Enquiry marked Lost.");
                      }}
                    >
                      Mark Lost
                    </Button>
                  </div>
                </div>
              )}

              {/* Visit & Seat Actions */}
              {canEdit && lead.outcome === "OPEN" && (
                <div className="space-y-3 pt-4 border-t border-line text-caption">
                  <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                    Seat &amp; visit actions
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() => setShowSeatHoldBox((v) => !v)}
                    >
                      <Grid3X3 className="w-3.5 h-3.5" />
                      <span>{seatHold ? "Change Held Seat" : "Hold Seat (2h)"}</span>
                    </Button>
                    {seatHold && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleReleaseSeatHold()}
                      >
                        Release Hold
                      </Button>
                    )}
                    {!waitlistEntry && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleAddToWaitlist()}
                      >
                        Add to Waitlist
                      </Button>
                    )}
                    {waitlistEntry && <Badge variant="neutral">Waitlisted</Badge>}
                  </div>

                  {showSeatHoldBox && (
                    <div className="p-3 rounded-control bg-sunken border border-line space-y-2.5">
                      <div className={`grid grid-cols-1 ${shifts.length > 0 ? "sm:grid-cols-2" : ""} gap-2`}>
                        {shifts.length > 0 && (
                          <SelectDropdown
                            fullWidth
                            value={holdShiftId}
                            onChange={(e) => setHoldShiftId(e.target.value)}
                            options={shifts.map((s) => ({ value: s.id, label: s.name }))}
                          />
                        )}
                        <SelectDropdown
                          fullWidth
                          value={holdSeatId}
                          onChange={(e) => setHoldSeatId(e.target.value)}
                          options={[
                            { value: "", label: "Select available seat" },
                            ...availableSeats.map((s) => ({
                              value: s.id,
                              label: `${s.seatCode} (Floor ${s.floor})`,
                            })),
                          ]}
                        />
                      </div>
                      <Button
                        size="sm"
                        disabled={!holdSeatId || (shifts.length > 0 && !holdShiftId) || busy}
                        onClick={() => void handleCreateSeatHold()}
                      >
                        Lock Seat for 2 Hours
                      </Button>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-fg-3 shrink-0" />
                    <input
                      type="datetime-local"
                      value={visitDateTime}
                      onChange={(e) => setVisitDateTime(e.target.value)}
                      className="flex-1 min-w-0 min-h-11 lg:min-h-10 px-2.5 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm tabular-nums"
                    />
                    <Button
                      variant="secondary"
                      size="md"
                      disabled={!visitDateTime || busy}
                      onClick={() => {
                        const iso = new Date(visitDateTime).toISOString();
                        void handlePatch({ visitScheduledAt: iso }, "Visit booked.");
                      }}
                      className="shrink-0"
                    >
                      Book Visit
                    </Button>
                  </div>
                </div>
              )}

              {/* Lead Profile Details */}
              {(lead.notes || lead.preferredShiftName) && (
                <div className="pt-4 border-t border-line space-y-2 text-caption">
                  {lead.preferredShiftName && (
                    <div className="flex justify-between gap-2">
                      <span className="text-fg-3">Preferred Shift</span>
                      <span className="font-medium text-fg">{lead.preferredShiftName}</span>
                    </div>
                  )}
                  {lead.notes && (
                    <div>
                      <span className="text-fg-3 block mb-1">Notes</span>
                      <p className="text-fg-2 whitespace-pre-wrap bg-sunken p-3 rounded-control">
                        {lead.notes}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {canDelete && !lead.isArchived && (
                <div className="pt-3 border-t border-line flex justify-end">
                  <Button variant="danger" size="sm" disabled={busy} onClick={() => void handleArchive()}>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Archive Enquiry</span>
                  </Button>
                </div>
              )}
            </div>
          )}

          {tab === "activity" && (
            <div className="divide-y divide-line border border-line rounded-container bg-surface">
              {activities.length === 0 ? (
                <p className="p-6 text-center text-caption text-fg-3">No activity recorded yet.</p>
              ) : (
                activities.map((act) => (
                  <div key={act.id} className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-caption">
                      <span className="font-semibold text-fg">{act.type.replace("_", " ")}</span>
                      <span className="tabular-nums text-fg-3">
                        {new Date(act.createdAt).toLocaleString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="text-secondary text-fg-2">{act.summary}</p>
                    {act.actorName && (
                      <p className="text-overline text-fg-3">By {act.actorName}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "tasks" && (
            <div className="space-y-3">
              {canEdit && (
                <form onSubmit={handleCreateTask} className="space-y-2 p-3 rounded-container border border-line bg-sunken">
                  <input
                    type="text"
                    placeholder="Add follow-up reminder..."
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    className="w-full min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="datetime-local"
                      value={newTaskDue}
                      onChange={(e) => setNewTaskDue(e.target.value)}
                      className="flex-1 min-h-10 px-2.5 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm tabular-nums"
                    />
                    <Button type="submit" size="sm" disabled={!newTaskTitle.trim() || busy}>
                      Add Task
                    </Button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-line border border-line rounded-container bg-surface">
                {tasks.length === 0 ? (
                  <p className="p-6 text-center text-caption text-fg-3">No follow-up tasks yet.</p>
                ) : (
                  tasks.map((t) => (
                    <div key={t.id} className="p-3.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p
                          className={`text-secondary font-medium ${
                            t.status === "DONE" ? "line-through text-fg-3" : "text-fg"
                          }`}
                        >
                          {t.title}
                        </p>
                        <p className="text-caption text-fg-3 tabular-nums mt-0.5">
                          Due {new Date(t.dueAt).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                        </p>
                      </div>
                      {canEdit && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleToggleTaskDone(t)}
                        >
                          {t.status === "DONE" ? "Reopen" : "Done"}
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === "whatsapp" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SelectDropdown
                  value={waTemplateId}
                  onChange={(e) => setWaTemplateId(e.target.value)}
                  options={config.templates.map((t) => ({ value: t.id, label: t.name }))}
                />
                <div className="flex items-center gap-1 rounded-control border border-line p-0.5 bg-sunken">
                  {(
                    [
                      { code: "en", label: "English" },
                      { code: "hi", label: "हिन्दी" },
                      { code: "mr", label: "मराठी" },
                    ] as const
                  ).map((lang) => (
                    <Button
                      key={lang.code}
                      type="button"
                      variant={waLocale === lang.code ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => setWaLocale(lang.code)}
                      className={`!min-h-8 !px-2.5 !py-1 !rounded-tag !text-caption !font-semibold ${
                        waLocale === lang.code
                          ? "!bg-surface !text-accent !border-transparent elevation-1"
                          : "!border-transparent !text-fg-3"
                      }`}
                    >
                      {lang.label}
                    </Button>
                  ))}
                </div>
              </div>

              <textarea
                rows={5}
                value={waBody}
                onChange={(e) => setWaBody(e.target.value)}
                className="w-full px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
              />

              <Button
                size="lg"
                className="w-full"
                disabled={busy}
                onClick={() => void handleSendWhatsApp()}
              >
                <MessageCircle className="w-4 h-4" />
                <span>Send via WhatsApp &amp; Log</span>
              </Button>
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}
