"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  MessageCircle,
  Phone,
  UserPlus,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { Section } from "@/components/ui/Section";
import { SubpageHeader } from "@/components/ui/SubpageHeader";
import { useElementScrolledPast } from "@/components/ui/StickyScrollRail";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import {
  DEFAULT_LEADS_CONFIG,
  buildLeadWhatsAppHref,
} from "@/lib/domain/student-leads";
import type {
  LeadActivity,
  LeadTask,
  LeadsConfig,
  StudentLead,
} from "@/types";

export default function LeadDetailPage() {
  const params = useParams();
  const router = useRouter();
  const leadId = decodeURIComponent(String(params?.id || "")).trim();
  const { hasUserPermission, showToast, branches, currentBranchId, tenantMeta } =
    useStudySpace();

  const [tab, setTab] = useState<"overview" | "activity" | "tasks">("overview");
  const [lead, setLead] = useState<(StudentLead & { phoneMasked?: boolean }) | null>(
    null
  );
  const [activities, setActivities] = useState<LeadActivity[]>([]);
  const [tasks, setTasks] = useState<LeadTask[]>([]);
  const [config, setConfig] = useState<LeadsConfig>(DEFAULT_LEADS_CONFIG);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const { sentinelRef: heroSentinelRef, isPast: isHeroScrolled } =
    useElementScrolledPast();

  const canConvert = hasUserPermission("LEAD_CONVERT");
  const canEdit = hasUserPermission("LEAD_EDIT");

  const loadAll = useCallback(async () => {
    if (!leadId) return;
    setLoading(true);
    try {
      const [detailRes, cfgRes] = await Promise.all([
        fetch(`/api/student-leads/${encodeURIComponent(leadId)}`),
        fetch("/api/student-leads/config"),
      ]);
      if (detailRes.ok) {
        const d = await detailRes.json();
        setLead(d.lead);
        setActivities(d.activities || []);
        setTasks(d.tasks || []);
      }
      if (cfgRes.ok) {
        const c = await cfgRes.json();
        if (c.config) setConfig(c.config);
      }
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleReveal = async () => {
    if (!lead) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/student-leads/${encodeURIComponent(lead.id)}/unmask`,
        { method: "POST" }
      );
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.phone) {
        setLead((prev) =>
          prev ? { ...prev, phone: d.phone, phoneMasked: false } : prev
        );
        void loadAll();
      } else {
        showToast(d.error || "Unable to reveal number.", "error");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead || !note.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/student-leads/${encodeURIComponent(lead.id)}/activity`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "NOTE", summary: note.trim() }),
        }
      );
      if (res.ok) {
        setNote("");
        await loadAll();
        showToast("Note logged.", "success");
      }
    } finally {
      setBusy(false);
    }
  };

  const activeBranch =
    branches.find((b) => b.id === (lead?.branchId || currentBranchId)) ||
    branches[0] ||
    null;

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto py-10 text-secondary text-fg-3">
        Loading enquiry profile...
      </div>
    );
  }

  if (!lead) {
    return (
      <div className="max-w-xl mx-auto mt-10">
        <Section variant="card" className="text-center space-y-4">
          <p className="text-sm font-semibold text-fg">Enquiry not found</p>
          <Button onClick={() => router.push("/leads")}>
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Enquiries</span>
          </Button>
        </Section>
      </div>
    );
  }

  const stageCfg = config.stages.find((s) => s.id === lead.stage);
  const waHref =
    !lead.phoneMasked && config.templates[0]
      ? buildLeadWhatsAppHref({
          phone: lead.phone,
          template: config.templates[0],
          locale: "en",
          lead,
          libraryName: tenantMeta?.name,
          branch: activeBranch,
        }).url
      : null;

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <SubpageHeader
        bleed="default"
        backHref="/leads"
        backAriaLabel="Back to Enquiries"
        title="Enquiry"
        compactTitle={lead.fullName}
        compactBadge={
          <Badge
            variant={
              lead.outcome === "WON"
                ? "active"
                : lead.outcome === "LOST"
                ? "overdue"
                : "neutral"
            }
          >
            {stageCfg?.label || lead.stage}
          </Badge>
        }
        isScrolledPastHero={isHeroScrolled}
        subtitle={lead.leadCode}
        badge={
          <Badge
            variant={
              lead.outcome === "WON"
                ? "active"
                : lead.outcome === "LOST"
                ? "overdue"
                : "neutral"
            }
          >
            {stageCfg?.label || lead.stage}
          </Badge>
        }
        rightActions={
          canConvert && lead.outcome === "OPEN" ? (
            <Button
              size="sm"
              onClick={() =>
                router.push(`/admissions/new?leadId=${encodeURIComponent(lead.id)}`)
              }
            >
              <UserPlus className="w-4 h-4" />
              <span className="hidden sm:inline">Convert to Enrollment</span>
              <span className="sm:hidden">Convert</span>
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sticky Summary */}
        <Section variant="card" className="lg:col-span-4 space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-caption text-fg-3">{lead.leadCode}</span>
              <Badge
                variant={
                  lead.outcome === "WON"
                    ? "active"
                    : lead.outcome === "LOST"
                    ? "overdue"
                    : "neutral"
                }
              >
                {stageCfg?.label || lead.stage}
              </Badge>
            </div>
            <h1 className="text-lg font-semibold text-fg mt-1">{lead.fullName}</h1>
            <p className="text-caption text-fg-3 mt-0.5">
              Source: {lead.source}
              {lead.examGoal ? ` | ${lead.examGoal}` : ""}
            </p>
          </div>

          <div className="pt-3 border-t border-line space-y-2 text-caption">
            <div className="flex items-center justify-between gap-2">
              <span className="text-fg-3 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" />
                Mobile
              </span>
              {lead.phoneMasked ? (
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => void handleReveal()}>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Reveal ({lead.phone})</span>
                </Button>
              ) : (
                <span className="font-semibold tabular-nums text-fg">{lead.phone}</span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-fg-3">Shift Pref</span>
              <span className="text-fg font-medium">{lead.preferredShiftName || "Flexible"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-fg-3">Owner</span>
              <span className="text-fg font-medium">{lead.assignedStaffName || "Unassigned"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-fg-3">Score</span>
              <span className="text-fg font-semibold tabular-nums">{lead.score}/100</span>
            </div>
          </div>

          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-10 rounded-control bg-ok-tint text-ok font-semibold text-caption inline-flex items-center justify-center gap-2 hover:brightness-95"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Message on WhatsApp</span>
            </a>
          )}

          {lead.outcome === "WON" && lead.convertedStudentId && (
            <Link
              href={`/students/${encodeURIComponent(lead.convertedStudentId)}`}
              className="p-3 rounded-control bg-ok-tint text-ok text-caption font-semibold flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>View Joined Student Record</span>
            </Link>
          )}
        </Section>
        <div ref={heroSentinelRef} aria-hidden="true" className="lg:hidden h-px -mt-px pointer-events-none" />

        {/* Right Tabs */}
        <div className="lg:col-span-8 space-y-4">
          <div className="sticky top-12 sm:top-14 z-10 lg:static -mx-3.5 px-3.5 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 py-1.5 lg:py-0 bg-surface/95 backdrop-blur-md lg:bg-transparent border-b border-line lg:border-0">
            <SegmentedControl
              value={tab}
              onChange={(v) => setTab(v)}
              options={[
                { value: "overview", label: "Overview & Notes" },
                { value: "activity", label: "Activity", count: activities.length },
                { value: "tasks", label: "Tasks", count: tasks.filter((t) => t.status === "OPEN").length },
              ]}
            />
          </div>

          {tab === "overview" && (
            <Section variant="card" className="space-y-4">
              {lead.notes && (
                <div className="space-y-1">
                  <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
                    Saved Notes
                  </p>
                  <p className="text-secondary text-fg-2 whitespace-pre-wrap bg-sunken p-3 rounded-control border border-line">
                    {lead.notes}
                  </p>
                </div>
              )}

              {canEdit && (
                <form onSubmit={handleAddNote} className="space-y-2.5">
                  <label className="block text-caption font-semibold text-fg">
                    Add Desk Note
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Record enquiry preferences, fee discussion, or seat requirements..."
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm"
                  />
                  <Button type="submit" disabled={!note.trim() || busy}>
                    Save Note
                  </Button>
                </form>
              )}
            </Section>
          )}

          {tab === "activity" && (
            <Section variant="bleed">
              <div className="divide-y divide-line">
                {activities.length === 0 ? (
                  <p className="p-6 text-center text-caption text-fg-3">No activities yet.</p>
                ) : (
                  activities.map((a) => (
                    <div key={a.id} className="p-4 space-y-1">
                      <div className="flex justify-between text-caption">
                        <span className="font-semibold text-fg">{a.type}</span>
                        <span className="tabular-nums text-fg-3">
                          {new Date(a.createdAt).toLocaleString("en-IN")}
                        </span>
                      </div>
                      <p className="text-secondary text-fg-2">{a.summary}</p>
                      {a.actorName && (
                        <p className="text-overline text-fg-3">By {a.actorName}</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </Section>
          )}

          {tab === "tasks" && (
            <Section variant="bleed">
              <div className="divide-y divide-line">
                {tasks.length === 0 ? (
                  <p className="p-6 text-center text-caption text-fg-3">No tasks created.</p>
                ) : (
                  tasks.map((t) => (
                    <div key={t.id} className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-secondary font-medium text-fg">{t.title}</p>
                        <p className="text-caption text-fg-3 tabular-nums">
                          Due {new Date(t.dueAt).toLocaleString("en-IN")}
                        </p>
                      </div>
                      <Badge variant={t.status === "DONE" ? "active" : "expiring"}>
                        {t.status}
                      </Badge>
                    </div>
                  ))
                )}
              </div>
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}
