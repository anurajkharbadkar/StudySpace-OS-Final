"use client";

import React, { useCallback, useEffect, useState } from "react";
import { LifeBuoy, UserPlus, CheckCircle2 } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { Section } from "@/components/ui/Section";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { Badge } from "@/components/ui/Badge";

interface TicketItem {
  id: string;
  studentName: string;
  category: string;
  subject: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
  createdAt: string;
}

interface LeadItem {
  id: string;
  fullName: string;
  phone: string;
  city: string;
  seatCount: string;
  planInterest: string;
  status: string;
  createdAt: string;
}

export default function HelpdeskAndLeadsPage() {
  const { showToast, currentBranchId, branches } = useStudySpace();
  const [tab, setTab] = useState<"tickets" | "leads">("tickets");
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("FACILITY");
  const [leadName, setLeadName] = useState("");
  const [leadPhone, setLeadPhone] = useState("");
  const [leadPlan, setLeadPlan] = useState("Monthly Pass");
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [tRes, lRes] = await Promise.all([
        fetch("/api/helpdesk"),
        fetch("/api/leads"),
      ]);
      if (tRes.ok) {
        const tj = (await tRes.json()) as { tickets?: TicketItem[] };
        setTickets(tj.tickets || []);
      }
      if (lRes.ok) {
        const lj = (await lRes.json()) as { leads?: LeadItem[] };
        setLeads(lj.leads || []);
      }
    } catch {
      // Ignore transient errors
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/helpdesk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, subject: subject.trim() }),
      });
      if (res.ok) {
        setSubject("");
        await loadData();
        showToast("Support ticket created.", "success");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResolveTicket = async (ticketId: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/helpdesk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "UPDATE_STATUS", ticketId, status: "RESOLVED" }),
      });
      if (res.ok) {
        await loadData();
        showToast("Ticket marked resolved.", "success");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadName.trim() || !leadPhone.trim()) return;
    setBusy(true);
    const activeBranch = branches.find((b) => b.id === currentBranchId) || branches[0];
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "CONTACT",
          fullName: leadName.trim(),
          libraryName: activeBranch?.name || "Walk-In Enquiry",
          city: "Local",
          phone: leadPhone.trim(),
          seatCount: "1",
          planInterest: leadPlan,
        }),
      });
      if (res.ok) {
        setLeadName("");
        setLeadPhone("");
        await loadData();
        showToast("Walk-in enquiry logged.", "success");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0D2137]">
            Helpdesk &amp; Walk-In Leads
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Track facility maintenance tickets and prospective student enquiries.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("tickets")}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold border cursor-pointer inline-flex items-center gap-1.5 ${
              tab === "tickets"
                ? "bg-[#E6F7F5] border-[#00A896] text-[#008F80]"
                : "bg-white border-slate-200 text-slate-600"
            }`}
          >
            <LifeBuoy className="w-4 h-4" />
            <span>Tickets ({tickets.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("leads")}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold border cursor-pointer inline-flex items-center gap-1.5 ${
              tab === "leads"
                ? "bg-[#E6F7F5] border-[#00A896] text-[#008F80]"
                : "bg-white border-slate-200 text-slate-600"
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>Enquiries ({leads.length})</span>
          </button>
        </div>
      </div>

      {tab === "tickets" ? (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateTicket}
            className="bg-white rounded-2xl border border-[#E2E8F0] p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs items-end"
          >
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Category</label>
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
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-600 mb-1">Issue Summary</label>
              <input
                type="text"
                required
                placeholder="e.g. Desk S-12 power socket loose"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-4 rounded-xl bg-[#00A896] text-white font-semibold cursor-pointer"
            >
              Log Ticket
            </button>
          </form>

          <Section variant="bleed">
            {tickets.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">No support tickets logged yet.</p>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {tickets.map((t) => (
                  <div
                    key={t.id}
                    className="px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#0D2137]">{t.subject}</div>
                      <div className="text-slate-500 mt-0.5 font-mono">
                        {t.category} | {t.studentName} | {t.createdAt.slice(0, 10)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant={t.status === "RESOLVED" ? "active" : "expiring"}>
                        {t.status}
                      </Badge>
                      {t.status !== "RESOLVED" && (
                        <button
                          type="button"
                          onClick={() => void handleResolveTicket(t.id)}
                          className="min-h-[36px] px-3 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Resolve</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>
      ) : (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateLead}
            className="bg-white rounded-2xl border border-[#E2E8F0] p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs items-end"
          >
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Prospect Name</label>
              <input
                type="text"
                required
                value={leadName}
                onChange={(e) => setLeadName(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Mobile</label>
              <input
                type="tel"
                inputMode="numeric"
                required
                value={leadPhone}
                onChange={(e) => setLeadPhone(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Interested Plan</label>
              <input
                type="text"
                value={leadPlan}
                onChange={(e) => setLeadPlan(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-4 rounded-xl bg-[#00A896] text-white font-semibold cursor-pointer"
            >
              Add Enquiry
            </button>
          </form>

          <Section variant="bleed">
            {leads.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">No enquiries logged yet.</p>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {leads.map((l) => (
                  <div
                    key={l.id}
                    className="px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#0D2137]">{l.fullName}</div>
                      <div className="font-mono text-slate-500 mt-0.5">
                        {l.phone} | {l.planInterest}
                      </div>
                    </div>
                    <Badge variant="available">{l.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>
      )}
    </div>
  );
}
