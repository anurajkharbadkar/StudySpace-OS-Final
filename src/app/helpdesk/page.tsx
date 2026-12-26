"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, LifeBuoy, RefreshCw } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { Section } from "@/components/ui/Section";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { FilterChips } from "@/components/ui/FilterChips";
import { SearchBar } from "@/components/ui/SearchBar";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { Badge } from "@/components/ui/Badge";

interface TicketItem {
  id: string;
  studentId?: string;
  studentName: string;
  category: string;
  subject: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
  createdAt: string;
}

const CATEGORY_LABELS: Record<string, string> = {
  FACILITY: "Facility / AC / Desk",
  WIFI: "Wi-Fi / Power",
  BILLING: "Billing / Receipt",
  FEEDBACK: "Student Feedback",
};

export default function HelpdeskPage() {
  const { showToast } = useStudySpace();
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "OPEN" | "RESOLVED">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("FACILITY");
  const [studentName, setStudentName] = useState("");
  const [busy, setBusy] = useState(false);

  const loadTickets = useCallback(async () => {
    try {
      const res = await fetch("/api/helpdesk", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { tickets?: TicketItem[] };
        setTickets(data.tickets || []);
      }
    } catch {
      // Ignore transient errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/helpdesk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          subject: subject.trim(),
          studentName: studentName.trim() || undefined,
        }),
      });
      if (res.ok) {
        setSubject("");
        setStudentName("");
        await loadTickets();
        showToast("Support ticket created.", "success");
      } else {
        showToast("Could not create support ticket.", "error");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateStatus = async (
    ticketId: string,
    status: "OPEN" | "IN_PROGRESS" | "RESOLVED"
  ) => {
    setBusy(true);
    try {
      const res = await fetch("/api/helpdesk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "UPDATE_STATUS", ticketId, status }),
      });
      if (res.ok) {
        await loadTickets();
        showToast(
          status === "RESOLVED" ? "Ticket marked resolved." : "Ticket status updated.",
          "success"
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const counts = useMemo(() => {
    const open = tickets.filter((t) => t.status !== "RESOLVED").length;
    const resolved = tickets.filter((t) => t.status === "RESOLVED").length;
    return { all: tickets.length, open, resolved };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter === "OPEN" && t.status === "RESOLVED") return false;
      if (statusFilter === "RESOLVED" && t.status !== "RESOLVED") return false;
      if (q) {
        const hay = `${t.subject} ${t.studentName} ${t.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, statusFilter, searchQuery]);

  return (
    <div className="space-y-4 lg:space-y-5">
      <div data-guide="helpdesk-header">
      <PageHeader
        title="Helpdesk"
        subtitle="Manage member issues, Wi-Fi and power maintenance tickets, and billing support."
        hideOnMobile
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadTickets()}
            disabled={loading}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </Button>
        }
      />
      </div>

      <div data-guide="helpdesk-summary">
      <SummaryStrip
        mainLabel="open tickets"
        mainValue={counts.open}
        secondary={[
          { label: "Total", value: counts.all },
          { label: "Resolved", value: counts.resolved, tone: "ok" },
        ]}
        desktopItems={[
          { label: "Open / Active", value: counts.open, tone: counts.open > 0 ? "warn" : "default" },
          { label: "Resolved", value: counts.resolved, tone: "ok" },
          { label: "Total Tickets", value: counts.all },
        ]}
      />
      </div>

      <Section variant="card">
        <form
          onSubmit={handleCreateTicket}
          className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-secondary items-end"
        >
          <div className="sm:col-span-3">
            <label className="block font-medium text-fg mb-1.5">Category</label>
            <SelectDropdown
              className="w-full"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={[
                { value: "FACILITY", label: "Facility / AC / Desk" },
                { value: "WIFI", label: "Wi-Fi / Power" },
                { value: "BILLING", label: "Billing / Receipt" },
                { value: "FEEDBACK", label: "Student Feedback" },
              ]}
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block font-medium text-fg mb-1.5">Member (optional)</label>
            <input
              type="text"
              placeholder="e.g. Rohan Deshmukh"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block font-medium text-fg mb-1.5">Issue Summary</label>
            <input
              type="text"
              required
              placeholder="e.g. Desk S-12 power socket loose"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={busy} size="lg" className="w-full">
              Log Ticket
            </Button>
          </div>
        </form>
      </Section>

      <div className="flex flex-wrap items-center gap-2.5 justify-between">
        <FilterChips
          ariaLabel="Filter helpdesk tickets"
          value={statusFilter}
          onChange={(v) => setStatusFilter(v)}
          options={[
            { value: "ALL", label: "All", count: counts.all },
            { value: "OPEN", label: "Open", count: counts.open },
            { value: "RESOLVED", label: "Resolved", count: counts.resolved },
          ]}
          className="flex-1 min-w-0"
        />
        <SearchBar
          variant="minimal"
          size="sm"
          minimalLabel="Search tickets"
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search tickets, members, categories..."
        />
      </div>

      <Section variant="list">
        {loading ? (
          <div className="p-6 text-secondary text-fg-3">Loading support tickets...</div>
        ) : filteredTickets.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2">
            <LifeBuoy className="w-8 h-8 text-fg-3 mx-auto" strokeWidth={1.5} />
            <p className="text-secondary font-medium text-fg">No helpdesk tickets found</p>
            <p className="text-caption text-fg-3">
              Member facility requests and support issues appear here cleanly separated from enquiries.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-line">
            {filteredTickets.map((t) => (
              <div
                key={t.id}
                className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-row text-fg truncate">{t.subject}</div>
                  <div className="text-secondary text-fg-3 mt-0.5 tabular-nums flex flex-wrap items-center gap-1.5">
                    <span>{t.studentName || "Front Desk"}</span>
                    <span
                      aria-hidden="true"
                      className="w-[3px] h-[3px] rounded-full bg-line-strong shrink-0"
                    />
                    <span>{CATEGORY_LABELS[t.category] || t.category}</span>
                    <span
                      aria-hidden="true"
                      className="w-[3px] h-[3px] rounded-full bg-line-strong shrink-0"
                    />
                    <span>{t.createdAt.slice(0, 10)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant={t.status === "RESOLVED" ? "active" : "expiring"}>
                    {t.status === "RESOLVED"
                      ? "Resolved"
                      : t.status === "IN_PROGRESS"
                      ? "In progress"
                      : "Open"}
                  </Badge>
                  {t.status !== "RESOLVED" && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleUpdateStatus(t.id, "RESOLVED")}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Resolve</span>
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}
