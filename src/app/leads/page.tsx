"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Download,
  Plus,
  QrCode,
  Settings,
  Upload,
  UserPlus,
  RefreshCw,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { ControlsRow } from "@/components/ui/ControlsRow";
import { RecordRow, type RecordRowTone } from "@/components/ui/RecordRow";
import { EntityCell, TableActionPill } from "@/components/ui/DataTable";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { QuickAddLeadDrawer } from "@/components/leads/QuickAddLeadDrawer";

const LeadInspectorDrawer = dynamic(
  () =>
    import("@/components/leads/LeadInspectorDrawer").then(
      (m) => m.LeadInspectorDrawer
    ),
  { ssr: false }
);
const BulkImportLeadsDrawer = dynamic(
  () =>
    import("@/components/leads/EnquiryShareAndImportDrawers").then(
      (m) => m.BulkImportLeadsDrawer
    ),
  { ssr: false }
);
const EnquiryShareDrawer = dynamic(
  () =>
    import("@/components/leads/EnquiryShareAndImportDrawers").then(
      (m) => m.EnquiryShareDrawer
    ),
  { ssr: false }
);
import {
  DEFAULT_LEADS_CONFIG,
  getLeadGroup,
  isLeadCold,
  isLeadOverdue,
  type LeadListGroup,
  type LeadSummaryMetrics,
} from "@/lib/domain/student-leads";
import { matchesSearchQuery } from "@/lib/domain/formatters";
import type { LeadsConfig, StudentLead } from "@/types";

type LeadWithMask = StudentLead & { phoneMasked?: boolean };
type LeadFilterKey =
  | "ALL"
  | "uncontacted"
  | "due_now"
  | "overdue"
  | "cold"
  | "visits_today"
  | "WON"
  | "LOST"
  | "archived";
type LeadSortKey = "urgency" | "score_desc" | "newest" | "name_asc";

function formatShortDueTime(iso?: string): string {
  if (!iso) return "Not set";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "Not set";
  return new Date(ms).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function LeadsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    shifts,
    seats,
    plans,
    branches,
    currentBranchId,
    tenantMeta,
    sessionUser,
    isAuthReady,
    hasUserPermission,
    showToast,
  } = useStudySpace();

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const canViewLeads = authReady && !isPlatformAdmin && hasUserPermission("LEAD_VIEW");
  const canCreate = canViewLeads && hasUserPermission("LEAD_CREATE");
  const canEdit = canViewLeads && hasUserPermission("LEAD_EDIT");
  const canAssign = canViewLeads && hasUserPermission("LEAD_ASSIGN");
  const canConvert = canViewLeads && hasUserPermission("LEAD_CONVERT");
  const canDelete = canViewLeads && hasUserPermission("LEAD_DELETE");
  const canExport = canViewLeads && hasUserPermission("LEAD_EXPORT");
  const canSetup = canViewLeads && hasUserPermission("LEAD_SETUP");

  const initialFilter = (searchParams.get("filter") as LeadFilterKey) || "ALL";
  const initialStage = searchParams.get("stage") || "ALL";

  const [leads, setLeads] = useState<LeadWithMask[]>([]);
  const [config, setConfig] = useState<LeadsConfig>(DEFAULT_LEADS_CONFIG);
  const [summary, setSummary] = useState<LeadSummaryMetrics>({
    total: 0,
    open: 0,
    dueNow: 0,
    overdue: 0,
    newCount: 0,
    goingCold: 0,
    visitsToday: 0,
    wonThisMonth: 0,
    lostThisMonth: 0,
    conversionRatePercent: 0,
  });
  const [staffOptions, setStaffOptions] = useState<Array<{ id: string; fullName: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [filterKey, setFilterKey] = useState<LeadFilterKey>(
    [
      "ALL",
      "uncontacted",
      "due_now",
      "overdue",
      "cold",
      "visits_today",
      "WON",
      "LOST",
      "archived",
    ].includes(initialFilter)
      ? initialFilter
      : "ALL"
  );
  const [stageFilter, setStageFilter] = useState<string>(initialStage);
  const [sourceFilter, setSourceFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortKey, setSortKey] = useState<LeadSortKey>("urgency");

  const [quickAddOpen, setQuickAddOpen] = useState(searchParams.get("quickAdd") === "1");
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const fetchLeads = useCallback(async () => {
    if (!canViewLeads) return;
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      params.set("limit", "500");
      if (currentBranchId && currentBranchId !== "ALL") {
        params.set("branchId", currentBranchId);
      }
      if (filterKey === "archived") {
        params.set("filter", "archived");
      }
      const res = await fetch(`/api/student-leads?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setLoadError(data.error || "Failed to load enquiries.");
        return;
      }
      setLeads(data.leads || []);
      if (data.summary) setSummary(data.summary);
      if (data.config) setConfig(data.config);
      if (data.staffOptions) setStaffOptions(data.staffOptions);
    } catch {
      setLoadError("Network error while loading enquiries.");
    } finally {
      setLoading(false);
    }
  }, [canViewLeads, currentBranchId, filterKey]);

  useEffect(() => {
    void fetchLeads();
  }, [fetchLeads]);

  const activeBranch = useMemo(
    () =>
      branches.find((b) => b.id === currentBranchId) ||
      branches.find((b) => b.isDefault) ||
      branches[0] ||
      null,
    [branches, currentBranchId]
  );

  const handleExportCsv = useCallback(() => {
    const header = ["Code", "Name", "Phone", "Stage", "Outcome", "Source", "Exam Goal", "Assigned", "Created At"];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [
      header.join(","),
      ...leads.map((l) =>
        [
          l.leadCode,
          l.fullName,
          l.phone,
          l.stage,
          l.outcome,
          l.source,
          l.examGoal || "",
          l.assignedStaffName || "",
          l.createdAt.slice(0, 10),
        ]
          .map(esc)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `studyspace-enquiries-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [leads]);

  const overflowItems: PageHeaderOverflowItem[] = useMemo(() => {
    const items: PageHeaderOverflowItem[] = [
      {
        id: "share-enquire-qr",
        label: "Public Enquiry QR & Link",
        icon: QrCode,
        onClick: () => setShareOpen(true),
      },
    ];
    if (canCreate) {
      items.push({
        id: "import-leads-csv",
        label: "Bulk CSV Import",
        icon: Upload,
        onClick: () => setImportOpen(true),
      });
    }
    if (canExport) {
      items.push({
        id: "export-leads-csv",
        label: "Export Enquiries CSV",
        icon: Download,
        onClick: handleExportCsv,
      });
    }
    if (canSetup) {
      items.push({
        id: "leads-setup",
        label: "Enquiry Setup & Playbooks",
        icon: Settings,
        onClick: () => router.push("/settings?section=leads"),
      });
    }
    return items;
  }, [canCreate, canExport, canSetup, handleExportCsv, router]);

  useRegisterMobileActions(
    {
      hideMobileSearch: true,
      fab: canCreate
        ? {
            label: "Add Enquiry",
            onClick: () => setQuickAddOpen(true),
          }
        : null,
      menuItems: overflowItems.map((it) => ({
        id: it.id,
        label: it.label,
        icon: it.icon,
        onClick: it.onClick,
      })),
    },
    [canCreate, canExport, canSetup, leads.length]
  );

  const visibleLeads = useMemo(() => {
    const nowMs = Date.now();
    const list = leads.filter((l) => {
      if (filterKey === "WON" && l.outcome !== "WON") return false;
      if (filterKey === "LOST" && l.outcome !== "LOST") return false;
      if (
        filterKey === "uncontacted" &&
        (l.outcome !== "OPEN" || l.stage !== "new" || Boolean(l.lastContactedAt))
      ) {
        return false;
      }
      if (filterKey === "due_now" && getLeadGroup(l, nowMs) !== "due_now") return false;
      if (filterKey === "overdue" && !isLeadOverdue(l, nowMs)) return false;
      if (filterKey === "cold" && !isLeadCold(l, config, nowMs)) return false;
      if (filterKey === "visits_today") {
        if (l.outcome !== "OPEN" || !l.visitScheduledAt) return false;
        const todayIst = new Date(nowMs + 330 * 60_000).toISOString().slice(0, 10);
        const visitIst = new Date(Date.parse(l.visitScheduledAt) + 330 * 60_000)
          .toISOString()
          .slice(0, 10);
        if (visitIst !== todayIst) return false;
      }
      if (stageFilter !== "ALL" && l.stage !== stageFilter) return false;
      if (sourceFilter !== "ALL" && l.source !== sourceFilter) return false;
      if (
        !matchesSearchQuery(
          searchQuery,
          [
            l.fullName,
            l.leadCode,
            l.examGoal || "",
            l.source,
            l.preferredShiftName || "",
            l.assignedStaffName || "",
          ],
          [l.phone]
        )
      ) {
        return false;
      }
      return true;
    });

    const groupWeight: Record<LeadListGroup, number> = {
      due_now: 0,
      upcoming: 1,
      no_next_step: 2,
      closed: 3,
    };

    return [...list].sort((a, b) => {
      if (sortKey === "name_asc") return a.fullName.localeCompare(b.fullName);
      if (sortKey === "score_desc") return b.score - a.score;
      if (sortKey === "newest") return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      const ga = groupWeight[getLeadGroup(a, nowMs)];
      const gb = groupWeight[getLeadGroup(b, nowMs)];
      if (ga !== gb) return ga - gb;
      const ta = a.nextActionAt ? Date.parse(a.nextActionAt) : Date.parse(a.createdAt);
      const tb = b.nextActionAt ? Date.parse(b.nextActionAt) : Date.parse(b.createdAt);
      return ga <= 1 ? ta - tb : tb - ta;
    });
  }, [leads, filterKey, stageFilter, sourceFilter, searchQuery, sortKey, config]);

  const groupedLeads = useMemo(() => {
    const nowMs = Date.now();
    const groups: Array<{ key: LeadListGroup; label: string; items: LeadWithMask[] }> = [
      { key: "due_now", label: "Due now", items: [] },
      { key: "upcoming", label: "Upcoming follow-ups", items: [] },
      { key: "no_next_step", label: "No next step", items: [] },
      { key: "closed", label: "Joined or closed", items: [] },
    ];
    for (const lead of visibleLeads) {
      const g = getLeadGroup(lead, nowMs);
      groups.find((x) => x.key === g)?.items.push(lead);
    }
    return groups.filter((g) => g.items.length > 0);
  }, [visibleLeads]);

  const handleRestoreArchived = async (leadId: string) => {
    const res = await fetch(`/api/student-leads/${encodeURIComponent(leadId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restore: true }),
    });
    if (res.ok) {
      await fetchLeads();
      showToast("Enquiry restored to pipeline.", "success");
    }
  };

  if (!authReady) {
    return (
      <div className="space-y-4 animate-pulse" aria-busy="true">
        <div className="h-8 w-44 rounded-control bg-sunken" />
        <div className="h-40 rounded-container bg-surface border border-line" />
      </div>
    );
  }

  if (isPlatformAdmin || !canViewLeads) {
    return (
      <AccessRestrictedCard
        title={isPlatformAdmin ? "Platform Console Scope" : "Enquiries Access Restricted"}
        description={
          isPlatformAdmin
            ? "Student enquiries are managed inside individual library tenant workspaces."
            : "Your role does not have LEAD_VIEW permission. Ask the owner to enable it in Settings."
        }
        backHref={isPlatformAdmin ? "/admin" : "/dashboard"}
        backLabel={isPlatformAdmin ? "Back to Console" : "Back to Dashboard"}
      />
    );
  }

  const hasActiveFilters =
    filterKey !== "ALL" ||
    stageFilter !== "ALL" ||
    sourceFilter !== "ALL" ||
    searchQuery.trim().length > 0;

  return (
    <div className="space-y-4 lg:space-y-5">
      <div data-guide="leads-header">
        <PageHeader
          title="Enquiries"
          subtitle="Capture walk-ins and online enquiries, track follow-ups, and convert into enrollments."
          hideOnMobile
          overflowItems={overflowItems}
          actions={
            canCreate ? (
              <Button onClick={() => setQuickAddOpen(true)}>
                <UserPlus className="w-4 h-4" />
                <span>Add Enquiry</span>
              </Button>
            ) : null
          }
        />
      </div>

      <ControlsRow
        dataGuide="leads-controls"
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search name, phone tail, code, exam..."
        filterAriaLabel="Filter enquiries"
        filterValue={filterKey}
        guidedFilterValue={
          searchParams.get("guide")
            ? (searchParams.get("guide") as LeadFilterKey)
            : undefined
        }
        onFilterChange={(v) =>
          setFilterKey((prev) => (v === "ALL" ? "ALL" : prev === v ? "ALL" : v))
        }
        chips={[
          { value: "ALL", label: "All", count: summary.total },
          ...(filterKey === "uncontacted"
            ? [
                {
                  value: "uncontacted" as LeadFilterKey,
                  label: "Uncontacted",
                  count: visibleLeads.length,
                  dotTone: visibleLeads.length > 0 ? ("red" as const) : undefined,
                  dotPulse: searchParams.get("guide") === "uncontacted",
                },
              ]
            : []),
          {
            value: "due_now",
            label: "Due now",
            count: summary.dueNow,
            dotTone: summary.dueNow > 0 ? "red" : undefined,
          },
          ...(filterKey === "overdue"
            ? [
                {
                  value: "overdue" as LeadFilterKey,
                  label: "Overdue",
                  count: summary.overdue,
                  dotTone: summary.overdue > 0 ? ("red" as const) : undefined,
                },
              ]
            : []),
          {
            value: "cold",
            label: "Going cold",
            count: summary.goingCold,
            dotTone: summary.goingCold > 0 ? "amber" : undefined,
          },
          { value: "visits_today", label: "Visits", count: summary.visitsToday },
          { value: "WON", label: "Joined" },
          { value: "LOST", label: "Lost" },
          {
            value: "archived",
            label: "Archived",
            count: filterKey === "archived" ? leads.length : undefined,
          },
        ]}
        resultCount={visibleLeads.length}
        resultNoun={visibleLeads.length === 1 ? "enquiry" : "enquiries"}
        sortOptions={[
          { key: "urgency", label: "Urgency" },
          { key: "score_desc", label: "Enquiry score" },
          { key: "newest", label: "Newest" },
          { key: "name_asc", label: "Name A-Z" },
        ]}
        sortValue={sortKey}
        defaultSortValue="urgency"
        onSortChange={setSortKey}
        onSortReset={() => setSortKey("urgency")}
      />

      {/* Secondary Stage & Source Dropdowns */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <SelectDropdown
          aria-label="Filter by stage"
          variant="compact"
          containerClassName="shrink-0"
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          options={[
            { value: "ALL", label: "All Stages" },
            ...config.stages.filter((s) => s.enabled).map((s) => ({ value: s.id, label: s.label })),
          ]}
        />
        <SelectDropdown
          aria-label="Filter by source"
          variant="compact"
          containerClassName="shrink-0"
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          options={[
            { value: "ALL", label: "All Sources" },
            ...config.sources.map((src) => ({ value: src, label: src })),
          ]}
        />
        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0"
            onClick={() => {
              setFilterKey("ALL");
              setStageFilter("ALL");
              setSourceFilter("ALL");
              setSearchQuery("");
            }}
          >
            Clear filters
          </Button>
        )}
      </div>

      {loadError ? (
        <div className="py-10 text-center space-y-3 border border-line rounded-card bg-surface">
          <p className="text-secondary text-bad font-medium">{loadError}</p>
          <Button variant="secondary" size="sm" onClick={() => void fetchLeads()}>
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      ) : loading ? (
        <div className="space-y-2 py-4 animate-pulse" aria-busy="true">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="h-14 rounded-control bg-sunken" />
          ))}
        </div>
      ) : groupedLeads.length === 0 ? (
        <div className="py-12 px-4 text-center border border-line rounded-card bg-surface space-y-3">
          <p className="text-sm font-semibold text-fg">
            {hasActiveFilters ? "No enquiries match these filters" : "No student enquiries yet"}
          </p>
          <p className="text-caption text-fg-3 max-w-md mx-auto">
            {hasActiveFilters
              ? "Try clearing your stage, source, or search filters."
              : "Log walk-ins in under 10 seconds or print a QR poster so visiting aspirants enquire themselves."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {hasActiveFilters ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setFilterKey("ALL");
                  setStageFilter("ALL");
                  setSourceFilter("ALL");
                  setSearchQuery("");
                }}
              >
                Clear filters
              </Button>
            ) : (
              <>
                {canCreate && (
                  <Button onClick={() => setQuickAddOpen(true)}>
                    <Plus className="w-4 h-4" />
                    <span>Add First Enquiry</span>
                  </Button>
                )}
                <Button variant="secondary" onClick={() => setShareOpen(true)}>
                  <QrCode className="w-4 h-4" />
                  <span>Enquiry QR &amp; Link</span>
                </Button>
              </>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Mobile Grouped List */}
          <div className="lg:hidden space-y-4">
            {groupedLeads.map((group) => (
              <div key={group.key}>
                <div className="px-1 pb-1.5 text-overline font-semibold uppercase tracking-[0.06em] text-fg-3">
                  {group.label} ({group.items.length})
                </div>
                <div className="divide-y divide-line border-t border-b border-line bg-surface">
                  {group.items.map((lead, idx) => {
                    const stCfg = config.stages.find((s) => s.id === lead.stage);
                    const overdue = isLeadOverdue(lead);
                    const tone: RecordRowTone =
                      lead.outcome === "WON"
                        ? "ok"
                        : lead.outcome === "LOST"
                        ? "bad"
                        : overdue
                        ? "warn"
                        : "neutral";

                    return (
                      <RecordRow
                        key={lead.id}
                        showDivider={idx > 0}
                        title={lead.fullName}
                        status={{ tone, label: stCfg?.label || lead.stage }}
                        context={[lead.source, lead.preferredShiftName, lead.examGoal].filter(
                          (v): v is string =>
                            Boolean(v && v.trim() && !/^[\u2022\u00B7\-\u2013\u2014|]+$/.test(v.trim()))
                        )}
                        keyMetric={
                          lead.outcome === "WON"
                            ? "Joined"
                            : lead.outcome === "LOST"
                            ? "Lost"
                            : lead.nextActionAt
                            ? formatShortDueTime(lead.nextActionAt)
                            : `Score ${lead.score}`
                        }
                        keyTone={overdue ? "bad" : lead.outcome === "WON" ? "ok" : "default"}
                        actionDotTone={
                          lead.outcome === "OPEN"
                            ? overdue
                              ? "red"
                              : isLeadCold(lead, config) ||
                                  (lead.stage === "new" && !lead.lastContactedAt)
                                ? "amber"
                                : undefined
                            : undefined
                        }
                        subNote={lead.phone}
                        onPress={() => setSelectedLeadId(lead.id)}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Open-Canvas Table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="h-10 bg-page sticky top-0 z-20 border-b border-line text-fg-3 text-overline font-semibold uppercase tracking-[0.06em]">
                  <th className="py-2 px-4">Prospect</th>
                  <th className="py-2 px-4">Source &amp; Goal</th>
                  <th className="py-2 px-4">Shift Pref</th>
                  <th className="py-2 px-4">Stage</th>
                  <th className="py-2 px-4">Next Step</th>
                  <th className="py-2 px-4">Owner</th>
                  <th className="py-2 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {groupedLeads.map((group) => (
                  <React.Fragment key={group.key}>
                    <tr className="bg-page border-b border-line">
                      <td
                        colSpan={7}
                        className="py-2 px-4 text-overline font-semibold uppercase tracking-[0.06em] text-fg-3"
                      >
                        {group.label} ({group.items.length})
                      </td>
                    </tr>
                    {group.items.map((lead) => {
                      const stCfg = config.stages.find((s) => s.id === lead.stage);
                      const overdue = isLeadOverdue(lead);
                      const variant =
                        lead.outcome === "WON"
                          ? "active"
                          : lead.outcome === "LOST"
                          ? "overdue"
                          : stCfg?.colorTone === "warn" || overdue
                          ? "expiring"
                          : stCfg?.colorTone === "ok"
                          ? "active"
                          : "neutral";

                      return (
                        <tr
                          key={lead.id}
                          onClick={() => setSelectedLeadId(lead.id)}
                          className="group h-[58px] border-b border-line hover:bg-sunken/70 transition-colors cursor-pointer"
                        >
                          <td className="py-2.5 px-4">
                            <EntityCell
                              title={lead.fullName}
                              code={lead.leadCode}
                              subtitle={lead.phone}
                            />
                          </td>
                          <td className="py-2.5 px-4 text-caption">
                            <p className="font-medium text-fg">{lead.source}</p>
                            <p className="text-fg-3">{lead.examGoal || "General study"}</p>
                          </td>
                          <td className="py-2.5 px-4 text-caption text-fg-2">
                            {lead.preferredShiftName || "Flexible"}
                          </td>
                          <td className="py-2.5 px-4">
                            <Badge variant={variant}>{stCfg?.label || lead.stage}</Badge>
                          </td>
                          <td className="py-2.5 px-4 text-caption tabular-nums">
                            {lead.outcome === "OPEN" ? (
                              <span className={overdue ? "text-bad font-semibold" : "text-fg-2"}>
                                {lead.nextActionAt ? formatShortDueTime(lead.nextActionAt) : "Not set"}
                              </span>
                            ) : (
                              <span className="text-fg-3">Closed</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-caption text-fg-2">
                            {lead.assignedStaffName || "Unassigned"}
                          </td>
                          <td
                            className="py-2.5 px-4 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <TableActionPill
                              label="Open"
                              showChevron
                              dotTone={
                                lead.outcome === "OPEN"
                                  ? overdue
                                    ? "red"
                                    : isLeadCold(lead, config) ||
                                        (lead.stage === "new" && !lead.lastContactedAt)
                                      ? "amber"
                                      : undefined
                                  : undefined
                              }
                              onClick={() => setSelectedLeadId(lead.id)}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <QuickAddLeadDrawer
        isOpen={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        config={config}
        shifts={shifts}
        staffOptions={staffOptions}
        canAssign={canAssign}
        branchId={currentBranchId}
        onOpenExistingLead={(existingId) => setSelectedLeadId(existingId)}
        onCreated={(lead, addAnother) => {
          void fetchLeads();
          showToast(`Enquiry ${lead.fullName} (${lead.leadCode}) saved.`, "success");
          if (addAnother) setQuickAddOpen(true);
        }}
      />

      <LeadInspectorDrawer
        leadId={selectedLeadId}
        isOpen={Boolean(selectedLeadId)}
        onClose={() => setSelectedLeadId(null)}
        config={config}
        shifts={shifts}
        seats={seats}
        plans={plans}
        activeBranch={activeBranch}
        libraryName={tenantMeta?.name}
        staffOptions={staffOptions}
        canEdit={canEdit}
        canAssign={canAssign}
        canConvert={canConvert}
        canDelete={canDelete}
        onLeadChanged={() => void fetchLeads()}
        onLeadArchived={(archivedId, archivedName) => {
          showToast(`Archived ${archivedName}.`, "info", {
            label: "Undo",
            onClick: () => void handleRestoreArchived(archivedId),
          });
        }}
        showToast={showToast}
      />

      <EnquiryShareDrawer
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        branches={branches}
        defaultBranchId={activeBranch?.id}
      />

      <BulkImportLeadsDrawer
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        branchId={currentBranchId}
        onImported={(count) => {
          if (count > 0) void fetchLeads();
        }}
      />
    </div>
  );
}

export default function LeadsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-secondary text-fg-3">Loading enquiries...</div>
      }
    >
      <LeadsContent />
    </Suspense>
  );
}
