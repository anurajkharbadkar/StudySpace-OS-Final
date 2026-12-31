"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, FlaskConical, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { Section } from "@/components/ui/Section";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { DEFAULT_LEADS_CONFIG } from "@/lib/domain/student-leads";
import { formatPaise, paiseToRupees, rupeesToPaise } from "@/lib/money";
import type { LeadsConfig } from "@/types";

interface DryRunPreview {
  staleLeadsMatched: Array<{ id: string; fullName: string; stage: string; daysIdle: number }>;
  uncontactedNewLeads: number;
  upcomingVisits24h: number;
  expiringSeatHolds: number;
  activeStaffCount: number;
}

export function LeadsSetupCard({
  canConfigure,
  showToast,
}: {
  canConfigure: boolean;
  showToast: (m: string, type?: "success" | "error" | "warning" | "info") => void;
}) {
  const [config, setConfig] = useState<LeadsConfig>(DEFAULT_LEADS_CONFIG);
  const [staffOptions, setStaffOptions] = useState<Array<{ id: string; fullName: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dryRun, setDryRun] = useState<DryRunPreview | null>(null);
  const [newSource, setNewSource] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newLostReason, setNewLostReason] = useState("");
  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [activeTemplateIdx, setActiveTemplateIdx] = useState(0);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/student-leads/config");
      if (res.ok) {
        const d = await res.json();
        if (d.config) setConfig(d.config);
        if (d.staffOptions) setStaffOptions(d.staffOptions);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/student-leads/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.success) {
        setConfig(d.config);
        showToast("Enquiry setup saved.", "success");
      } else {
        showToast(d.error || "Could not save Enquiry setup.", "error");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleApplyPreset = async (preset: "SIMPLE_DESK" | "EXAM_SEASON" | "MULTI_BRANCH") => {
    setSaving(true);
    try {
      const res = await fetch("/api/student-leads/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preset }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.success) {
        setConfig(d.config);
        showToast(`Applied ${preset.replace("_", " ")} preset.`, "success");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDryRun = async () => {
    const res = await fetch("/api/student-leads/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ config }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok && d.dryRun) {
      setDryRun(d.dryRun);
    }
  };

  if (loading) {
    return (
      <Section variant="card">
        <p className="text-caption text-fg-3">Loading Enquiry setup...</p>
      </Section>
    );
  }

  const tpl = config.templates[activeTemplateIdx] || config.templates[0];

  return (
    <div className="space-y-4">
      <Section variant="card" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-line">
          <div className="flex items-center gap-2 text-fg">
            <Sparkles className="w-4 h-4 text-accent" />
            <div>
              <h2 className="font-semibold text-sm">Enquiry Pipeline &amp; Playbooks</h2>
              <p className="text-caption text-fg-3">
                Presets, guardrailed automation toggles, custom fields, and EN/HI/MR WhatsApp replies.
              </p>
            </div>
          </div>
          {canConfigure && (
            <Button onClick={() => void handleSave()} disabled={saving}>
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? "Saving..." : "Save Enquiry Setup"}</span>
            </Button>
          )}
        </div>

        {/* One-Click Presets */}
        <div className="space-y-2">
          <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
            One-Click Workspace Presets
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-caption">
            {(
              [
                {
                  id: "SIMPLE_DESK",
                  title: "Simple Desk",
                  desc: "Lean 4-stage pipeline, creator owns enquiry, 2h callback.",
                },
                {
                  id: "EXAM_SEASON",
                  title: "Exam Season",
                  desc: "Full 8 stages, Round-Robin, 1h callback SLA, 2d cold alert.",
                },
                {
                  id: "MULTI_BRANCH",
                  title: "Multi-Branch",
                  desc: "Round-Robin routing, 3d cold alert, 18-month retention.",
                },
              ] as const
            ).map((p) => (
              <Button
                key={p.id}
                type="button"
                variant="ghost"
                disabled={!canConfigure || saving}
                onClick={() => void handleApplyPreset(p.id)}
                className={`!h-auto !p-3 !rounded-card !border !flex !flex-col !items-stretch !text-left !font-normal ${
                  config.preset === p.id
                    ? "!bg-accent-soft !border-accent !text-fg"
                    : "!bg-surface !border-line hover:!bg-sunken"
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-semibold text-fg w-full">
                  <span>{p.title}</span>
                  {config.preset === p.id && <Check className="w-3.5 h-3.5 text-accent" />}
                </div>
                <p className="text-overline text-fg-3 mt-1 w-full whitespace-normal">{p.desc}</p>
              </Button>
            ))}
          </div>
        </div>

        {/* Guardrailed Playbook Toggles */}
        <div className="pt-4 border-t border-line space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
              Automated Playbook Toggles
            </p>
            <Button variant="secondary" size="sm" onClick={() => void handleDryRun()}>
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Test Rule (Dry-Run)</span>
            </Button>
          </div>

          {dryRun && (
            <div className="p-3 rounded-control bg-accent-soft border border-line text-caption space-y-1">
              <p className="font-semibold text-fg">Live Dry-Run Impact Preview</p>
              <p className="text-fg-2 tabular-nums">
                Cold enquiries matching {config.playbooks.staleAfterDays}d threshold:{" "}
                <strong>{dryRun.staleLeadsMatched.length}</strong> | Uncontacted new:{" "}
                <strong>{dryRun.uncontactedNewLeads}</strong> | Visits in 24h:{" "}
                <strong>{dryRun.upcomingVisits24h}</strong> | Active desk staff:{" "}
                <strong>{dryRun.activeStaffCount}</strong>
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-caption">
            <div>
              <label className="block font-medium text-fg-2 mb-1">Auto-Assign New Enquiries</label>
              <SelectDropdown
                className="w-full"
                disabled={!canConfigure}
                value={config.playbooks.autoAssignMode}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    preset: "CUSTOM",
                    playbooks: {
                      ...prev.playbooks,
                      autoAssignMode: e.target.value as LeadsConfig["playbooks"]["autoAssignMode"],
                    },
                  }))
                }
                options={[
                  { value: "CREATOR", label: "Assign to creator / front desk" },
                  { value: "ROUND_ROBIN", label: "Round-robin across branch staff" },
                  { value: "SPECIFIC_STAFF", label: "Always assign to specific staff" },
                ]}
              />
            </div>

            {config.playbooks.autoAssignMode === "SPECIFIC_STAFF" && (
              <div>
                <label className="block font-medium text-fg-2 mb-1">Target Owner</label>
                <SelectDropdown
                  className="w-full"
                  disabled={!canConfigure}
                  value={config.playbooks.autoAssignStaffId || ""}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      playbooks: { ...prev.playbooks, autoAssignStaffId: e.target.value },
                    }))
                  }
                  options={[
                    { value: "", label: "Select staff" },
                    ...staffOptions.map((st) => ({ value: st.id, label: st.fullName })),
                  ]}
                />
              </div>
            )}

            <div>
              <label className="block font-medium text-fg-2 mb-1">First Callback Task Timing</label>
              <SelectDropdown
                className="w-full"
                disabled={!canConfigure}
                value={config.playbooks.firstTaskDelayPreset}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    preset: "CUSTOM",
                    playbooks: {
                      ...prev.playbooks,
                      firstTaskDelayPreset: e.target.value as LeadsConfig["playbooks"]["firstTaskDelayPreset"],
                    },
                  }))
                }
                options={[
                  { value: "1H", label: "Within 1 hour" },
                  { value: "2H", label: "Within 2 hours" },
                  { value: "EVENING", label: "Same day 6:00 PM IST" },
                  { value: "NEXT_MORNING", label: "Next morning 10:00 AM IST" },
                ]}
              />
            </div>

            <div>
              <label className="block font-medium text-fg-2 mb-1">Mark Cold After (Days)</label>
              <input
                type="number"
                min={1}
                max={30}
                disabled={!canConfigure}
                value={config.playbooks.staleAfterDays}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    preset: "CUSTOM",
                    playbooks: {
                      ...prev.playbooks,
                      staleAfterDays: Math.max(1, Math.min(30, Number(e.target.value) || 3)),
                    },
                  }))
                }
                className="w-full min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm"
              />
            </div>

            <div>
              <label className="block font-medium text-fg-2 mb-1">Referral Reward (Rupees)</label>
              <input
                type="number"
                min={0}
                step={10}
                disabled={!canConfigure}
                value={paiseToRupees(config.playbooks.referralRewardPaise)}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    playbooks: {
                      ...prev.playbooks,
                      referralRewardPaise: rupeesToPaise(Math.max(0, Number(e.target.value) || 0)),
                    },
                  }))
                }
                className="w-full min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm"
              />
              <span className="text-overline text-fg-3">
                Current reward: {formatPaise(config.playbooks.referralRewardPaise)}
              </span>
            </div>

            <div>
              <label className="block font-medium text-fg-2 mb-1">DPDP Data Retention (Months)</label>
              <input
                type="number"
                min={3}
                max={36}
                disabled={!canConfigure}
                value={config.retentionMonths}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    retentionMonths: Math.max(3, Math.min(36, Number(e.target.value) || 12)),
                  }))
                }
                className="w-full min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-caption pt-1">
            {(
              [
                ["autoCreateFirstTask", "Auto-create first callback task on new enquiry"],
                ["staleAlertEnabled", "Alert on cold enquiries without recent activity"],
                ["visitReminderEnabled", "Highlight same-day scheduled visits"],
                ["seatHoldExpiryAlertEnabled", "Alert before held seats expire"],
                ["referralAutoRewardEnabled", "Auto-credit referrer on enquiry conversion"],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="min-h-11 px-3 py-2 rounded-control border border-line flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="font-medium text-fg">{label}</span>
                <input
                  type="checkbox"
                  disabled={!canConfigure}
                  checked={Boolean(config.playbooks[key])}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      preset: "CUSTOM",
                      playbooks: { ...prev.playbooks, [key]: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-accent cursor-pointer"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Pipeline Stages */}
        <div className="pt-4 border-t border-line space-y-2.5 text-caption">
          <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
            Pipeline Stages
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {config.stages.map((st, idx) => (
              <div
                key={st.id}
                className="px-3 py-2 rounded-control border border-line flex items-center justify-between gap-2"
              >
                <input
                  type="text"
                  disabled={!canConfigure}
                  value={st.label}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      preset: "CUSTOM",
                      stages: prev.stages.map((x, i) =>
                        i === idx ? { ...x, label: e.target.value } : x
                      ),
                    }))
                  }
                  className="font-medium text-fg bg-transparent focus:outline-none flex-1 min-w-0"
                />
                {st.isTerminal ? (
                  <Badge variant={st.isTerminal === "WON" ? "active" : "overdue"}>
                    {st.isTerminal}
                  </Badge>
                ) : (
                  <input
                    type="checkbox"
                    aria-label={`Enable stage ${st.label}`}
                    disabled={!canConfigure}
                    checked={st.enabled}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        preset: "CUSTOM",
                        stages: prev.stages.map((x, i) =>
                          i === idx ? { ...x, enabled: e.target.checked } : x
                        ),
                      }))
                    }
                    className="w-4 h-4 accent-accent cursor-pointer"
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Custom Lists (Sources, Exam Categories, Lost Reasons) */}
        <div className="pt-4 border-t border-line grid grid-cols-1 sm:grid-cols-3 gap-4 text-caption">
          {[
            {
              title: "Sources",
              items: config.sources,
              val: newSource,
              setVal: setNewSource,
              key: "sources" as const,
            },
            {
              title: "Exam Categories",
              items: config.categories,
              val: newCategory,
              setVal: setNewCategory,
              key: "categories" as const,
            },
            {
              title: "Lost Reasons",
              items: config.lostReasons,
              val: newLostReason,
              setVal: setNewLostReason,
              key: "lostReasons" as const,
            },
          ].map((blk) => (
            <div key={blk.key} className="space-y-2">
              <p className="font-semibold text-fg">{blk.title}</p>
              <div className="flex flex-wrap gap-1">
                {blk.items.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-tag bg-sunken border border-line text-fg-2"
                  >
                    <span>{item}</span>
                    {canConfigure && blk.items.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          setConfig((prev) => ({
                            ...prev,
                            [blk.key]: prev[blk.key].filter((x) => x !== item),
                          }))
                        }
                        className="!w-5 !h-5 !min-h-5 !p-0 !border-transparent !text-fg-3 hover:!text-bad"
                        aria-label={`Remove ${item}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    )}
                  </span>
                ))}
              </div>
              {canConfigure && (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder={`Add ${blk.title.toLowerCase()}...`}
                    value={blk.val}
                    onChange={(e) => blk.setVal(e.target.value)}
                    className="flex-1 min-w-0 min-h-9 px-2.5 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const clean = blk.val.trim();
                      if (!clean || blk.items.includes(clean)) return;
                      setConfig((prev) => ({
                        ...prev,
                        [blk.key]: [...prev[blk.key], clean],
                      }));
                      blk.setVal("");
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Custom Quick-Add Fields */}
        <div className="pt-4 border-t border-line space-y-2.5 text-caption">
          <p className="text-fg font-semibold">Custom Enquiry Fields</p>
          <div className="flex flex-wrap gap-2">
            {config.customFields.map((cf) => (
              <div
                key={cf.id}
                className="px-3 py-1.5 rounded-control border border-line bg-sunken flex items-center gap-2"
              >
                <span className="font-medium text-fg">{cf.label}</span>
                <label className="inline-flex items-center gap-1 text-overline text-fg-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(cf.showInQuickAdd)}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        customFields: prev.customFields.map((x) =>
                          x.id === cf.id ? { ...x, showInQuickAdd: e.target.checked } : x
                        ),
                      }))
                    }
                  />
                  Quick-add
                </label>
                {canConfigure && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove custom field ${cf.label}`}
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        customFields: prev.customFields.filter((x) => x.id !== cf.id),
                      }))
                    }
                    className="!w-6 !h-6 !min-h-6 !p-0 !border-transparent !text-fg-3 hover:!text-bad"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            ))}
          </div>
          {canConfigure && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="New custom field label (e.g. Coaching Institute)"
                value={newFieldLabel}
                onChange={(e) => setNewFieldLabel(e.target.value)}
                className="flex-1 min-w-[200px] min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const lbl = newFieldLabel.trim();
                  if (!lbl) return;
                  const id = lbl.toLowerCase().replace(/[^a-z0-9]+/g, "_");
                  setConfig((prev) => ({
                    ...prev,
                    customFields: [
                      ...prev.customFields,
                      { id, label: lbl, type: "text", showInQuickAdd: true, enabled: true },
                    ],
                  }));
                  setNewFieldLabel("");
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Field</span>
              </Button>
            </div>
          )}
        </div>

        {/* Multilingual WhatsApp Templates */}
        {tpl && (
          <div className="pt-4 border-t border-line space-y-2.5 text-caption">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-fg">WhatsApp Message Templates (EN / HI / MR)</p>
                <p className="text-overline text-fg-3">
                  Variables: {"{name}"}, {"{library}"}, {"{branch}"}, {"{shift}"}, {"{visitTime}"}, {"{mapUrl}"}, {"{fees}"}
                </p>
              </div>
              <SelectDropdown
                value={String(activeTemplateIdx)}
                onChange={(e) => setActiveTemplateIdx(Number(e.target.value) || 0)}
                options={config.templates.map((t, idx) => ({
                  value: String(idx),
                  label: t.name,
                }))}
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {(["en", "hi", "mr"] as const).map((lang) => (
                <div key={lang}>
                  <label className="block text-overline font-semibold uppercase text-fg-3 mb-1">
                    {lang === "en" ? "English" : lang === "hi" ? "Hindi" : "Marathi"}
                  </label>
                  <textarea
                    rows={2}
                    disabled={!canConfigure}
                    value={tpl.bodies[lang]}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        templates: prev.templates.map((t, idx) =>
                          idx === activeTemplateIdx
                            ? { ...t, bodies: { ...t.bodies, [lang]: e.target.value } }
                            : t
                        ),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </Section>
    </div>
  );
}
