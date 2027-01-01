"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, Check, Phone, UserCheck } from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import { Button } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { computeFirstTaskDueAt, normalizeLeadPhone } from "@/lib/domain/student-leads";
import type { LeadsConfig, Shift, StudentLead } from "@/types";

interface DuplicateCheckState {
  existingStudents: Array<{
    id: string;
    studentCode: string;
    fullName: string;
    status: string;
    seatCode?: string;
  }>;
  existingLeads: Array<{
    id: string;
    leadCode: string;
    fullName: string;
    stage: string;
    outcome: StudentLead["outcome"];
    assignedStaffName?: string;
    isOwnedByMe?: boolean;
  }>;
}

export function QuickAddLeadDrawer({
  isOpen,
  onClose,
  config,
  shifts,
  staffOptions,
  canAssign,
  branchId,
  onCreated,
  onOpenExistingLead,
}: {
  isOpen: boolean;
  onClose: () => void;
  config: LeadsConfig;
  shifts: Shift[];
  staffOptions: Array<{ id: string; fullName: string }>;
  canAssign: boolean;
  branchId?: string | null;
  onCreated: (lead: StudentLead, addAnother: boolean) => void;
  onOpenExistingLead?: (leadId: string) => void;
}) {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [source, setSource] = useState("Walk-in");
  const [preferredShiftId, setPreferredShiftId] = useState("");
  const [examGoal, setExamGoal] = useState("");
  const [priority, setPriority] = useState<"HOT" | "WARM" | "COLD">("WARM");
  const [followUpPreset, setFollowUpPreset] = useState<"AUTO" | "2H" | "EVENING" | "NEXT_MORNING" | "CUSTOM">("AUTO");
  const [customNextActionAt, setCustomNextActionAt] = useState("");
  const [assignedStaffId, setAssignedStaffId] = useState("");
  const [notes, setNotes] = useState("");
  const [customFields, setCustomFields] = useState<Record<string, string>>({});
  const [dupCheck, setDupCheck] = useState<DuplicateCheckState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const resetForm = () => {
    setFullName("");
    setPhone("");
    setSource(config.sources[0] || "Walk-in");
    setPreferredShiftId("");
    setExamGoal("");
    setPriority("WARM");
    setFollowUpPreset("AUTO");
    setCustomNextActionAt("");
    setAssignedStaffId("");
    setNotes("");
    setCustomFields({});
    setDupCheck(null);
    setError(null);
  };

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
  }, [isOpen]);

  // Live duplicate check when 10 digits are entered
  useEffect(() => {
    const norm = normalizeLeadPhone(phone);
    if (norm.length < 10) {
      setDupCheck(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      fetch(`/api/student-leads/check-phone?phone=${encodeURIComponent(norm)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!cancelled && data?.success) {
            if (
              (data.existingStudents?.length ?? 0) > 0 ||
              (data.existingLeads?.length ?? 0) > 0
            ) {
              setDupCheck({
                existingStudents: data.existingStudents || [],
                existingLeads: data.existingLeads || [],
              });
            } else {
              setDupCheck(null);
            }
          }
        })
        .catch(() => {});
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phone]);

  const resolveNextActionIso = (): string | undefined => {
    if (followUpPreset === "AUTO") return undefined;
    if (followUpPreset === "CUSTOM") {
      if (!customNextActionAt) return undefined;
      const ms = Date.parse(customNextActionAt);
      return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
    }
    return computeFirstTaskDueAt(followUpPreset);
  };

  const handleSubmit = async (
    duplicateAction: "merge" | "create_anyway" | null,
    addAnother: boolean
  ) => {
    setError(null);
    if (fullName.trim().length < 2) {
      setError("Enter the prospect's name (at least 2 characters).");
      return;
    }
    if (normalizeLeadPhone(phone).length < 10) {
      setError("Enter a valid 10-digit mobile number.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/student-leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          source,
          ...(preferredShiftId ? { preferredShiftId } : {}),
          ...(examGoal ? { examGoal } : {}),
          priority,
          ...(resolveNextActionIso() ? { nextActionAt: resolveNextActionIso() } : {}),
          ...(canAssign && assignedStaffId ? { assignedStaffId } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
          ...(Object.keys(customFields).length > 0 ? { customFields } : {}),
          ...(branchId && branchId !== "ALL" ? { branchId } : {}),
          ...(duplicateAction ? { duplicateAction } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        lead?: StudentLead;
      };
      if (!res.ok || !data.success || !data.lead) {
        setError(data.error || "Could not save enquiry.");
        return;
      }
      const saved = data.lead;
      resetForm();
      onCreated(saved, addAnother);
      if (!addAnother) onClose();
    } catch {
      setError("Network error — could not reach the server. Your details are still here.");
    } finally {
      setSubmitting(false);
    }
  };

  const quickSources = ["Walk-in", "Phone Call", "WhatsApp", "Referral"];
  const quickAddCustomFields = config.customFields.filter(
    (cf) => cf.enabled && cf.showInQuickAdd
  );
  const openDupLead = dupCheck?.existingLeads.find((l) => l.outcome === "OPEN");
  const activeDupStudent = dupCheck?.existingStudents[0];

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Quick Add Enquiry"
      subtitle="Name and mobile number are enough to save in seconds."
      width="max-w-[480px]"
      mobileMode="sheet"
    >
      <div className="space-y-4 text-sm">
        {error && (
          <div className="p-3 rounded-control bg-bad-tint border border-line text-bad text-caption font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Primary 2 Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="ql-name" className="block text-caption font-medium text-fg mb-1.5">
              Full Name <span className="text-bad">*</span>
            </label>
            <input
              id="ql-name"
              type="text"
              autoFocus
              placeholder="e.g. Aarav Joshi"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
            />
          </div>
          <div>
            <label htmlFor="ql-phone" className="block text-caption font-medium text-fg mb-1.5">
              Mobile Number <span className="text-bad">*</span>
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="ql-phone"
                type="tel"
                inputMode="tel"
                placeholder="98765 43210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-11 lg:min-h-10 pl-9 pr-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm tabular-nums focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
              />
            </div>
          </div>
        </div>

        {/* Live Duplicate / Existing Member Warning */}
        {(openDupLead || activeDupStudent) && (
          <div className="p-3 rounded-control bg-warn-tint border border-line space-y-2 text-caption">
            <div className="flex items-start gap-2 text-warn font-semibold">
              <UserCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                {openDupLead ? (
                  <p>
                    Open enquiry {openDupLead.leadCode} for {openDupLead.fullName}
                    {openDupLead.assignedStaffName ? ` (${openDupLead.assignedStaffName})` : ""} already exists.
                  </p>
                ) : activeDupStudent ? (
                  <p>
                    Existing student {activeDupStudent.fullName} ({activeDupStudent.studentCode}) already uses this mobile.
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {openDupLead && (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={submitting}
                    onClick={() => void handleSubmit("merge", false)}
                  >
                    Merge Notes
                  </Button>
                  {openDupLead.isOwnedByMe && onOpenExistingLead && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        onClose();
                        onOpenExistingLead(openDupLead.id);
                      }}
                    >
                      Open Existing
                    </Button>
                  )}
                </>
              )}
              <Button
                variant="ghost"
                size="sm"
                disabled={submitting}
                onClick={() => void handleSubmit("create_anyway", false)}
              >
                Save Separate Enquiry
              </Button>
            </div>
          </div>
        )}

        {/* Source Pills + Overflow */}
        <div>
          <label className="block text-caption font-medium text-fg mb-1.5">Enquiry Source</label>
          <div className="flex flex-wrap items-center gap-1.5">
            {quickSources.map((src) => {
              const selected = source === src;
              return (
                <Button
                  key={src}
                  type="button"
                  variant={selected ? "primary" : "secondary"}
                  size="sm"
                  onClick={() => setSource(src)}
                  className={`!min-h-9 !px-3 !rounded-pill !text-caption !font-medium ${
                    selected
                      ? "!bg-accent !text-on-accent !border-accent"
                      : "!bg-surface !text-fg-2 !border-line hover:!bg-sunken"
                  }`}
                >
                  {src}
                </Button>
              );
            })}
            <SelectDropdown
              aria-label="More enquiry sources"
              variant="compact"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              options={config.sources.map((s) => ({ value: s, label: s }))}
            />
          </div>
        </div>

        {/* Preferred Shift Pills */}
        {shifts.length > 0 && (
          <div>
            <label className="block text-caption font-medium text-fg mb-1.5">Preferred Shift</label>
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                variant={!preferredShiftId ? "primary" : "secondary"}
                size="sm"
                onClick={() => setPreferredShiftId("")}
                className={`!min-h-9 !px-3 !rounded-pill !text-caption !font-medium ${
                  !preferredShiftId
                    ? "!bg-accent !text-on-accent !border-accent"
                    : "!bg-surface !text-fg-2 !border-line hover:!bg-sunken"
                }`}
              >
                Any shift
              </Button>
              {shifts.map((sh) => {
                const selected = preferredShiftId === sh.id;
                return (
                  <Button
                    key={sh.id}
                    type="button"
                    variant={selected ? "primary" : "secondary"}
                    size="sm"
                    onClick={() => setPreferredShiftId(sh.id)}
                    className={`!min-h-9 !px-3 !rounded-pill !text-caption !font-medium ${
                      selected
                        ? "!bg-accent !text-on-accent !border-accent"
                        : "!bg-surface !text-fg-2 !border-line hover:!bg-sunken"
                    }`}
                  >
                    {sh.name}
                  </Button>
                );
              })}
            </div>
          </div>
        )}

        {/* Exam Goal & Priority */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-caption font-medium text-fg mb-1.5">Exam / Study Goal</label>
            <SelectDropdown
              className="w-full"
              value={examGoal}
              onChange={(e) => setExamGoal(e.target.value)}
              options={[
                { value: "", label: "Not specified" },
                ...config.categories.map((c) => ({ value: c, label: c })),
              ]}
            />
          </div>
          <div>
            <label className="block text-caption font-medium text-fg mb-1.5">Interest Level</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(["HOT", "WARM", "COLD"] as const).map((p) => (
                <Button
                  key={p}
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setPriority(p)}
                  className={`!min-h-10 !rounded-control !text-caption !font-semibold ${
                    priority === p
                      ? p === "HOT"
                        ? "!bg-bad-bg !text-bad !border-line-strong"
                        : p === "WARM"
                        ? "!bg-warn-bg !text-warn !border-line-strong"
                        : "!bg-sunken !text-fg !border-line-strong"
                      : "!bg-surface !text-fg-3 !border-line hover:!bg-sunken"
                  }`}
                >
                  {p === "HOT" ? "Hot" : p === "WARM" ? "Warm" : "Cold"}
                </Button>
              ))}
            </div>
          </div>
        </div>

        {/* Next Follow-up Timing */}
        <div>
          <label className="block text-caption font-medium text-fg mb-1.5">
            Next Follow-up
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "AUTO", label: "Auto rule" },
                { id: "2H", label: "In 2 hrs" },
                { id: "EVENING", label: "Evening 6 PM" },
                { id: "NEXT_MORNING", label: "Tomorrow 10 AM" },
                { id: "CUSTOM", label: "Pick time" },
              ] as const
            ).map((opt) => (
              <Button
                key={opt.id}
                type="button"
                variant={followUpPreset === opt.id ? "primary" : "secondary"}
                size="sm"
                onClick={() => setFollowUpPreset(opt.id)}
                className={`!min-h-9 !px-3 !rounded-pill !text-caption !font-medium ${
                  followUpPreset === opt.id
                    ? "!bg-accent !text-on-accent !border-accent"
                    : "!bg-surface !text-fg-2 !border-line hover:!bg-sunken"
                }`}
              >
                {opt.label}
              </Button>
            ))}
          </div>
          {followUpPreset === "CUSTOM" && (
            <input
              type="datetime-local"
              value={customNextActionAt}
              onChange={(e) => setCustomNextActionAt(e.target.value)}
              className="mt-2 w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm tabular-nums focus:outline-none focus:border-accent"
            />
          )}
        </div>

        {canAssign && staffOptions.length > 1 && (
          <div>
            <label className="block text-caption font-medium text-fg mb-1.5">
              Assign Owner
            </label>
            <SelectDropdown
              className="w-full"
              value={assignedStaffId}
              onChange={(e) => setAssignedStaffId(e.target.value)}
              options={[
                { value: "", label: "Use library assignment rule" },
                ...staffOptions.map((st) => ({ value: st.id, label: st.fullName })),
              ]}
            />
          </div>
        )}

        {quickAddCustomFields.map((cf) => (
          <div key={cf.id}>
            <label className="block text-caption font-medium text-fg mb-1.5">{cf.label}</label>
            {cf.type === "select" && cf.options?.length ? (
              <SelectDropdown
                className="w-full"
                value={customFields[cf.id] || ""}
                onChange={(e) =>
                  setCustomFields((prev) => ({ ...prev, [cf.id]: e.target.value }))
                }
                options={[
                  { value: "", label: `Select ${cf.label}` },
                  ...cf.options.map((o) => ({ value: o, label: o })),
                ]}
              />
            ) : (
              <input
                type={cf.type === "date" ? "date" : "text"}
                value={customFields[cf.id] || ""}
                onChange={(e) =>
                  setCustomFields((prev) => ({ ...prev, [cf.id]: e.target.value }))
                }
                className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
              />
            )}
          </div>
        ))}

        <div>
          <label htmlFor="ql-notes" className="block text-caption font-medium text-fg mb-1.5">
            Quick Note (optional)
          </label>
          <textarea
            id="ql-notes"
            rows={2}
            placeholder="e.g. Wants quiet window seat from Monday"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
          />
        </div>

        <div className="pt-3 border-t border-line flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            disabled={submitting}
            onClick={() => void handleSubmit(openDupLead || activeDupStudent ? "create_anyway" : null, true)}
          >
            Save &amp; Add Another
          </Button>
          <Button
            type="button"
            size="lg"
            disabled={submitting}
            onClick={() => void handleSubmit(openDupLead || activeDupStudent ? "create_anyway" : null, false)}
          >
            <Check className="w-4 h-4" />
            <span>{submitting ? "Saving..." : "Save Enquiry"}</span>
          </Button>
        </div>
      </div>
    </Drawer>
  );
}
