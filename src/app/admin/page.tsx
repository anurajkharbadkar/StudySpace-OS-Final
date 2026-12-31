"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldCheck,
  Plus,
  Download,
  Trash2,
  AlertTriangle,
  PauseCircle,
  PlayCircle,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { PageHeader } from "@/components/ui/PageHeader";
import { SummaryBar } from "@/components/ui/SummaryBar";
import { RecordRow } from "@/components/ui/RecordRow";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";
import { Dropdown } from "@/components/ui/Dropdown";
import { FilterChips } from "@/components/ui/FilterChips";
import { SearchBar } from "@/components/ui/SearchBar";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { formatShortDate, matchesSearchQuery } from "@/lib/domain/formatters";
import type { LeadRequest } from "@/types";

interface AdminTenantRow {
  id: string;
  name: string;
  code: string;
  status: "ACTIVE" | "SUSPENDED";
  subscriptionPlan: "BASIC" | "PRO" | "ENTERPRISE";
  receiptPrefix: string;
  seatsCount: number;
  studentsCount: number;
  staffCount: number;
}

interface HealthSummary {
  status: string;
  uptimeSeconds: number;
  latencyMs: number;
  database: { mode: string; status: string };
  memory: { heapUsedMb: number };
}

export default function PlatformAdminPage() {
  const {
    currentTenantId,
    currentRole,
    sessionUser,
    isAuthReady,
    hasUserPermission,
    showToast,
  } = useStudySpace();
  const authReady = isAuthReady !== false;
  const canManageTenants = authReady && hasUserPermission("TENANT_MANAGE");
  const [tenants, setTenants] = useState<AdminTenantRow[]>([]);
  const [leads, setLeads] = useState<LeadRequest[]>([]);
  const [adminTab, setAdminTab] = useState<"TENANTS" | "LEADS">("TENANTS");
  const [health, setHealth] = useState<HealthSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newPlan, setNewPlan] = useState<"BASIC" | "PRO" | "ENTERPRISE">("PRO");
  const [isCreating, setIsCreating] = useState(false);
  const [selectedTenant, setSelectedTenant] = useState<AdminTenantRow | null>(null);
  const [selectedLead, setSelectedLead] = useState<LeadRequest | null>(null);
  const [tenantSearch, setTenantSearch] = useState("");
  const [tenantStatusFilter, setTenantStatusFilter] = useState<"ALL" | "ACTIVE" | "SUSPENDED">("ALL");
  const [leadSearch, setLeadSearch] = useState("");
  const [leadStatusFilter, setLeadStatusFilter] = useState<
    "ALL" | "NEW" | "CONTACTED" | "CONVERTED" | "ARCHIVED"
  >("ALL");

  const filteredTenants = tenants.filter((t) => {
    if (tenantStatusFilter !== "ALL" && t.status !== tenantStatusFilter) return false;
    return matchesSearchQuery(tenantSearch, [t.name, t.code, t.receiptPrefix, t.id]);
  });

  const filteredLeads = leads.filter((lead) => {
    if (leadStatusFilter !== "ALL" && lead.status !== leadStatusFilter) return false;
    return matchesSearchQuery(
      leadSearch,
      [lead.libraryName, lead.fullName, lead.city, lead.email],
      [lead.phone]
    );
  });

  const testSecurityHeaders = React.useMemo<Record<string, string>>((): Record<string, string> => {
    if (process.env.NODE_ENV === "test" && !sessionUser?.authenticatedByCookie) {
      return {
        "x-tenant-id": currentTenantId,
        "x-user-role": String(currentRole),
      };
    }
    return {};
  }, [currentTenantId, currentRole, sessionUser?.authenticatedByCookie]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tRes, hRes, lRes] = await Promise.all([
        fetch("/api/admin/tenants", { headers: testSecurityHeaders }),
        fetch("/api/health"),
        fetch("/api/leads", { headers: testSecurityHeaders }),
      ]);
      const tData = (await tRes.json()) as { tenants?: AdminTenantRow[]; error?: string };
      if (!tRes.ok) {
        setError(tData.error || "Unable to load tenants.");
      } else {
        setTenants(tData.tenants ?? []);
      }

      if (hRes.ok) {
        setHealth((await hRes.json()) as HealthSummary);
      }

      if (lRes.ok) {
        const lData = (await lRes.json()) as { leads?: LeadRequest[] };
        setLeads(lData.leads ?? []);
      }
    } catch {
      setError("Network error while loading platform admin console.");
    } finally {
      setLoading(false);
    }
  }, [testSecurityHeaders]);

  useEffect(() => {
    if (!authReady || !canManageTenants) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadData();
    });
    return () => {
      active = false;
    };
  }, [canManageTenants, loadData]);

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newCode.trim()) {
      showToast("Tenant name and code are required.", "warning");
      return;
    }

    setIsCreating(true);
    try {
      const res = await fetch("/api/admin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...testSecurityHeaders },
        body: JSON.stringify({
          name: newName.trim(),
          code: newCode.trim(),
          subscriptionPlan: newPlan,
        }),
      });
      const data = (await res.json()) as { error?: string; success?: boolean };
      if (!res.ok || !data.success) {
        showToast(data.error || "Failed to create tenant.", "error");
        return;
      }
      showToast(`Provisioned tenant ${newName.trim()}.`, "success");
      setNewName("");
      setNewCode("");
      await loadData();
    } catch {
      showToast("Network error while creating tenant.", "error");
    } finally {
      setIsCreating(false);
    }
  };

  const handleToggleStatus = async (tenant: AdminTenantRow) => {
    const nextStatus = tenant.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    const res = await fetch("/api/admin/tenants", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...testSecurityHeaders },
      body: JSON.stringify({ tenantId: tenant.id, status: nextStatus }),
    });
    if (res.ok) {
      showToast(`Tenant ${tenant.name} marked ${nextStatus}.`, "info");
      await loadData();
    }
  };

  const handleExportTenant = async (tenantId: string) => {
    const res = await fetch(`/api/admin/tenants?exportTenantId=${encodeURIComponent(tenantId)}`, {
      headers: testSecurityHeaders,
    });
    if (!res.ok) {
      showToast("Failed to export tenant data.", "error");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tenant-export-${tenantId}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported full data archive for ${tenantId}.`, "success");
  };

  const handleDeleteTenant = async (tenant: AdminTenantRow) => {
    if (!confirm(`Confirm verified deletion of ${tenant.name} (${tenant.id})?`)) {
      return;
    }
    const res = await fetch("/api/admin/tenants", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", ...testSecurityHeaders },
      body: JSON.stringify({ tenantId: tenant.id, confirmTenantId: tenant.id }),
    });
    if (res.ok) {
      showToast(`Deleted tenant ${tenant.name}.`, "success");
      await loadData();
    } else {
      showToast("Failed to delete tenant.", "error");
    }
  };

  const handleUpdateLeadStatus = async (
    lead: LeadRequest,
    status: LeadRequest["status"]
  ) => {
    const res = await fetch("/api/leads", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...testSecurityHeaders },
      body: JSON.stringify({ id: lead.id, status }),
    });
    if (res.ok) {
      showToast(`Request ${lead.id} marked ${status}.`, "success");
      await loadData();
    } else {
      showToast("Failed to update request status.", "error");
    }
  };

  const newLeadsCount = leads.filter((l) => l.status === "NEW").length;

  if (!authReady) {
    return (
      <div
        data-testid="admin-loading-skeleton"
        aria-busy="true"
        className="space-y-6 animate-pulse"
      >
        <div className="h-7 w-56 rounded-control bg-sunken" />
        <div className="h-24 rounded-card bg-sunken" />
        <div className="h-48 rounded-card bg-surface border border-line" />
      </div>
    );
  }

  if (!canManageTenants) {
    return (
      <AccessRestrictedCard
        title="Platform Admin Access Required"
        description="Only Platform Admin accounts can provision or manage SaaS tenants."
      />
    );
  }

  return (
    <div className="space-y-5 lg:space-y-6">
      <PageHeader
        title="Platform Admin Console"
        subtitle="Provision tenants, monitor system health, export archives, and execute verified deletions."
        hideOnMobile
      />

      {/* Health Telemetry */}
      <SummaryBar
        items={[
          {
            label: "System Health",
            value: health ? (health.status.toLowerCase() === "ok" ? "Healthy" : health.status) : "Checking",
            subLabel: health ? `DB: ${health.database.mode}` : "Fetching telemetry",
            tone: "ok",
          },
          {
            label: "Active Tenants",
            value: tenants.filter((t) => t.status === "ACTIVE").length,
            subLabel: `${tenants.length} total provisioned`,
          },
          {
            label: "Open Requests",
            value: newLeadsCount,
            subLabel: `${leads.length} total enquiries & signups`,
            tone: newLeadsCount > 0 ? "warn" : "default",
          },
        ]}
      />

      <FilterChips
        ariaLabel="Admin console sections"
        value={adminTab}
        onChange={setAdminTab}
        options={[
          { value: "TENANTS", label: "Tenants & Trials", count: tenants.length },
          { value: "LEADS", label: "Requests & Enquiries", count: leads.length },
        ]}
      />

      {adminTab === "TENANTS" && (
        <>
          {/* Provision Tenant */}
      <Section variant="card">
        <form
          onSubmit={handleCreateTenant}
          className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-caption"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New library name"
            className="min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg focus:outline-none focus:border-accent text-base lg:text-sm"
          />
          <input
            type="text"
            value={newCode}
            onChange={(e) => setNewCode(e.target.value)}
            placeholder="Code / Prefix (e.g. KTH)"
            className="min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg font-mono uppercase focus:outline-none focus:border-accent text-base lg:text-sm"
          />
          <Dropdown
            triggerVariant="field"
            fullWidth
            ariaLabel="Subscription plan"
            value={newPlan}
            onChange={(val) => setNewPlan(val as "BASIC" | "PRO" | "ENTERPRISE")}
            options={[
              { value: "BASIC", label: "Starter / Basic" },
              { value: "PRO", label: "Growth / Pro" },
              { value: "ENTERPRISE", label: "Enterprise" },
            ]}
          />
          <Button type="submit" disabled={isCreating}>
            <Plus className="w-4 h-4" />
            <span>{isCreating ? "Provisioning..." : "Create Tenant"}</span>
          </Button>
        </form>
      </Section>

      {error && (
        <div className="p-4 rounded-control bg-bad-bg border border-line flex items-center gap-2 text-caption text-bad">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Tenant Directory Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 min-w-0 flex-1">
          <div className="w-full sm:w-64 lg:w-72 shrink-0">
            <SearchBar
              variant="default"
              value={tenantSearch}
              onChange={setTenantSearch}
              placeholder="Search library, code, prefix..."
            />
          </div>
          <FilterChips
            ariaLabel="Filter tenants"
            value={tenantStatusFilter}
            onChange={(next) =>
              setTenantStatusFilter((prev) =>
                next === "ALL" ? "ALL" : prev === next ? "ALL" : next
              )
            }
            options={[
              { value: "ALL", label: "All", count: tenants.length },
              {
                value: "ACTIVE",
                label: "Active",
                count: tenants.filter((t) => t.status === "ACTIVE").length,
              },
              {
                value: "SUSPENDED",
                label: "Suspended",
                count: tenants.filter((t) => t.status === "SUSPENDED").length,
              },
            ]}
          />
        </div>
        <p className="text-caption text-fg-3 tabular-nums shrink-0">
          {filteredTenants.length} {filteredTenants.length === 1 ? "tenant" : "tenants"}
        </p>
      </div>

      {/* Tenant Directory */}
      <Section variant="bleed">
        {/* Mobile & Tablet Tenant Rows */}
        <div className="lg:hidden">
          {loading ? (
            <div className="py-8 text-center text-fg-3 text-caption">Loading tenants...</div>
          ) : filteredTenants.length === 0 ? (
            <div className="py-8 text-center text-fg-3 text-caption space-y-2">
              <p>
                {tenants.length === 0
                  ? "No tenants provisioned yet."
                  : "No tenants match these filters."}
              </p>
              {tenants.length > 0 && (
                <Button
                  variant="link"
                  size="sm"
                  onClick={() => {
                    setTenantSearch("");
                    setTenantStatusFilter("ALL");
                  }}
                >
                  Clear filters
                </Button>
              )}
            </div>
          ) : (
            filteredTenants.map((t, idx) => (
              <RecordRow
                key={t.id}
                title={t.name}
                avatarText=""
                status={{
                  tone: t.status === "ACTIVE" ? "ok" : "bad",
                  label: t.status === "ACTIVE" ? "Active" : "Suspended",
                }}
                context={[t.receiptPrefix, t.subscriptionPlan]}
                keyMetric={`${t.seatsCount}`}
                keyUnit="seats"
                subNote={`${t.studentsCount} students`}
                onPress={() => setSelectedTenant(t)}
                pressAriaLabel={`Inspect ${t.name}`}
                showDivider={idx > 0}
              />
            ))
          )}
        </div>

        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left text-caption">
            <thead className="sticky top-0 z-10 bg-page">
              <tr className="h-10 border-b border-line text-fg-3 text-overline uppercase tracking-wider">
                <th className="py-2 px-6">Tenant</th>
                <th className="py-2 px-4">Prefix</th>
                <th className="py-2 px-4">Plan</th>
                <th className="py-2 px-4">Seats / Students</th>
                <th className="py-2 px-4">Status</th>
                <th className="py-2 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-fg-3">
                    Loading tenants...
                  </td>
                </tr>
              ) : filteredTenants.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-fg-3 space-y-2">
                    <p>
                      {tenants.length === 0
                        ? "No tenants provisioned yet."
                        : "No tenants match these filters."}
                    </p>
                    {tenants.length > 0 && (
                      <Button
                        variant="link"
                        size="sm"
                        onClick={() => {
                          setTenantSearch("");
                          setTenantStatusFilter("ALL");
                        }}
                      >
                        Clear filters
                      </Button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredTenants.map((t) => (
                  <tr key={t.id} className="h-[52px] hover:bg-sunken transition-colors">
                    <td className="py-2 px-6">
                      <div className="font-semibold text-fg">{t.name}</div>
                      <div className="text-overline font-mono text-fg-3">{t.id}</div>
                    </td>
                    <td className="py-2 px-4 font-mono text-fg">{t.receiptPrefix}</td>
                    <td className="py-2 px-4 text-fg-2">{t.subscriptionPlan}</td>
                    <td className="py-2 px-4 tabular-nums text-fg-2">
                      {t.seatsCount} seats / {t.studentsCount} students
                    </td>
                    <td className="py-2 px-4">
                      <Badge variant={t.status === "ACTIVE" ? "active" : "overdue"}>
                        {t.status === "ACTIVE" ? "Active" : "Suspended"}
                      </Badge>
                    </td>
                    <td className="py-2 px-6 text-right space-x-2 whitespace-nowrap">
                      <Button variant="secondary" size="sm" onClick={() => void handleToggleStatus(t)}>
                        {t.status === "ACTIVE" ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5 text-warn" />
                            <span>Suspend</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5 text-ok" />
                            <span>Activate</span>
                          </>
                        )}
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => void handleExportTenant(t.id)}>
                        <Download className="w-3.5 h-3.5 text-accent" />
                        <span>Export</span>
                      </Button>
                      <Button variant="danger-outline" size="sm" onClick={() => void handleDeleteTenant(t)}>
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Section>
        </>
      )}

      {adminTab === "LEADS" && (
        <>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 min-w-0 flex-1">
              <div className="w-full sm:w-64 lg:w-72 shrink-0">
                <SearchBar
                  variant="default"
                  value={leadSearch}
                  onChange={setLeadSearch}
                  placeholder="Search library, contact, city, phone..."
                />
              </div>
              <FilterChips
                ariaLabel="Filter requests and enquiries"
                value={leadStatusFilter}
                onChange={(next) =>
                  setLeadStatusFilter((prev) =>
                    next === "ALL" ? "ALL" : prev === next ? "ALL" : next
                  )
                }
                options={[
                  { value: "ALL", label: "All", count: leads.length },
                  {
                    value: "NEW",
                    label: "New",
                    count: leads.filter((l) => l.status === "NEW").length,
                  },
                  {
                    value: "CONTACTED",
                    label: "Contacted",
                    count: leads.filter((l) => l.status === "CONTACTED").length,
                  },
                  {
                    value: "CONVERTED",
                    label: "Converted",
                    count: leads.filter((l) => l.status === "CONVERTED").length,
                  },
                  {
                    value: "ARCHIVED",
                    label: "Archived",
                    count: leads.filter((l) => l.status === "ARCHIVED").length,
                  },
                ]}
              />
            </div>
            <p className="text-caption text-fg-3 tabular-nums shrink-0">
              {filteredLeads.length} {filteredLeads.length === 1 ? "request" : "requests"}
            </p>
          </div>

        <Section variant="bleed">
          <div className="lg:hidden">
            {loading ? (
              <div className="py-8 text-center text-fg-3 text-caption">Loading requests...</div>
            ) : filteredLeads.length === 0 ? (
              <div className="py-8 text-center text-fg-3 text-caption space-y-2">
                <p>
                  {leads.length === 0
                    ? "No trial signups or callback requests yet."
                    : "No requests match these filters."}
                </p>
                {leads.length > 0 && (
                  <Button
                    variant="link"
                    size="sm"
                    onClick={() => {
                      setLeadSearch("");
                      setLeadStatusFilter("ALL");
                    }}
                  >
                    Clear filters
                  </Button>
                )}
              </div>
            ) : (
              filteredLeads.map((lead, idx) => (
                <RecordRow
                  key={lead.id}
                  title={lead.libraryName}
                  avatarText=""
                  status={{
                    tone:
                      lead.status === "CONVERTED"
                        ? "ok"
                        : lead.status === "NEW"
                        ? "warn"
                        : "neutral",
                    label:
                      lead.status === "NEW"
                        ? "New"
                        : lead.status === "CONTACTED"
                        ? "Contacted"
                        : lead.status === "CONVERTED"
                        ? "Converted"
                        : "Archived",
                  }}
                  context={[lead.fullName, lead.city, lead.seatCount]}
                  keyMetric={formatShortDate(lead.createdAt)}
                  subNote={lead.type === "TRIAL_SIGNUP" ? "Trial signup" : "Callback"}
                  onPress={() => setSelectedLead(lead)}
                  pressAriaLabel={`Inspect request from ${lead.libraryName}`}
                  showDivider={idx > 0}
                />
              ))
            )}
          </div>

          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left text-caption">
              <thead className="sticky top-0 z-10 bg-page">
                <tr className="h-10 border-b border-line text-fg-3 text-overline uppercase tracking-wider">
                  <th className="py-2 px-6">Library &amp; Contact</th>
                  <th className="py-2 px-4">Type</th>
                  <th className="py-2 px-4">Seats / Plan</th>
                  <th className="py-2 px-4">Status</th>
                  <th className="py-2 px-4">Date</th>
                  <th className="py-2 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredLeads.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-fg-3 space-y-2">
                      <p>
                        {leads.length === 0
                          ? "No trial signups or callback requests yet."
                          : "No requests match these filters."}
                      </p>
                      {leads.length > 0 && (
                        <Button
                          variant="link"
                          size="sm"
                          onClick={() => {
                            setLeadSearch("");
                            setLeadStatusFilter("ALL");
                          }}
                        >
                          Clear filters
                        </Button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map((lead) => (
                    <tr key={lead.id} className="h-[52px] hover:bg-sunken transition-colors">
                      <td className="py-2 px-6">
                        <div className="font-semibold text-fg">
                          {lead.libraryName} ({lead.city})
                        </div>
                        <div className="text-overline text-fg-3 tabular-nums">
                          {lead.fullName} | <span>{lead.phone}</span>
                          {lead.email ? ` | ${lead.email}` : ""}
                        </div>
                      </td>
                      <td className="py-2 px-4 font-medium text-fg-2">
                        {lead.type === "TRIAL_SIGNUP" ? "Self-Serve Signup" : "Demo / Contact"}
                      </td>
                      <td className="py-2 px-4 tabular-nums text-fg-2">
                        {lead.seatCount} | {lead.planInterest}
                      </td>
                      <td className="py-2 px-4">
                        <Badge
                          variant={
                            lead.status === "CONVERTED"
                              ? "active"
                              : lead.status === "NEW"
                              ? "expiring"
                              : "neutral"
                          }
                        >
                          {lead.status === "NEW"
                            ? "New"
                            : lead.status === "CONTACTED"
                            ? "Contacted"
                            : lead.status === "CONVERTED"
                            ? "Converted"
                            : "Archived"}
                        </Badge>
                      </td>
                      <td className="py-2 px-4 tabular-nums text-fg-2">
                        {formatShortDate(lead.createdAt)}
                      </td>
                      <td className="py-2 px-6 text-right space-x-2 whitespace-nowrap">
                        {lead.status !== "CONTACTED" && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void handleUpdateLeadStatus(lead, "CONTACTED")}
                          >
                            Mark Contacted
                          </Button>
                        )}
                        {lead.status !== "ARCHIVED" && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void handleUpdateLeadStatus(lead, "ARCHIVED")}
                          >
                            Archive
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Section>
        </>
      )}

      {selectedLead && (
        <MobileDetailSheet
          isOpen={true}
          onClose={() => setSelectedLead(null)}
          title={selectedLead.libraryName}
          subtitle={`${selectedLead.fullName} (${selectedLead.city})`}
          fields={[
            { label: "Phone", value: selectedLead.phone, mono: true },
            { label: "Email", value: selectedLead.email || "Not provided" },
            { label: "Type", value: selectedLead.type === "TRIAL_SIGNUP" ? "Self-Serve Signup" : "Demo / Contact" },
            { label: "Seats / Plan", value: `${selectedLead.seatCount} | ${selectedLead.planInterest}` },
            { label: "Status", value: selectedLead.status },
            ...(selectedLead.notes ? [{ label: "Notes", value: selectedLead.notes }] : []),
          ]}
          primaryAction={{
            label: "Mark Contacted",
            tone: "soft",
            onClick: () => {
              const target = selectedLead;
              setSelectedLead(null);
              void handleUpdateLeadStatus(target, "CONTACTED");
            },
          }}
          secondaryActions={[
            {
              id: "archive",
              label: "Archive Request",
              onClick: () => {
                const target = selectedLead;
                setSelectedLead(null);
                void handleUpdateLeadStatus(target, "ARCHIVED");
              },
            },
          ]}
        />
      )}

      {selectedTenant && (
        <MobileDetailSheet
          isOpen={true}
          onClose={() => setSelectedTenant(null)}
          title={selectedTenant.name}
          subtitle={selectedTenant.id}
          fields={[
            { label: "Status", value: selectedTenant.status === "ACTIVE" ? "Active" : "Suspended" },
            { label: "Plan", value: selectedTenant.subscriptionPlan },
            { label: "Receipt Prefix", value: selectedTenant.receiptPrefix, mono: true },
            { label: "Capacity", value: `${selectedTenant.seatsCount} seats`, mono: true },
            { label: "Students", value: `${selectedTenant.studentsCount}`, mono: true },
          ]}
          primaryAction={{
            label: selectedTenant.status === "ACTIVE" ? "Suspend Tenant" : "Activate Tenant",
            tone: "soft",
            onClick: () => {
              const target = selectedTenant;
              setSelectedTenant(null);
              void handleToggleStatus(target);
            },
          }}
          secondaryActions={[
            {
              id: "export",
              label: "Export Tenant Archive",
              icon: Download,
              onClick: () => {
                const id = selectedTenant.id;
                setSelectedTenant(null);
                void handleExportTenant(id);
              },
            },
            {
              id: "delete",
              label: "Delete Tenant",
              icon: Trash2,
              danger: true,
              confirmTitle: `Delete ${selectedTenant.name}?`,
              confirmDescription: "This permanently removes the tenant and its records.",
              confirmLabel: "Delete Tenant",
              onClick: () => {
                const target = selectedTenant;
                setSelectedTenant(null);
                void handleDeleteTenant(target);
              },
            },
          ]}
        />
      )}
    </div>
  );
}
