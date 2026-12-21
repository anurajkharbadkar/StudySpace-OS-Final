"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Inbox, Plus, MessageSquare, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";
import type { StudentRequest, StudentRequestStatus, StudentRequestType } from "@/types";
import type { StudentPortalCopy } from "@/lib/i18n/student-translations";
import type { StudentPassesPayload, StudentPortalMeResponse } from "./types";

interface StudentRequestsTabProps {
  me: StudentPortalMeResponse;
  copy: StudentPortalCopy;
  initialPreset?: StudentRequestType | null;
  onClearPreset: () => void;
  onRefreshMe: () => Promise<void>;
}

const STATUS_BADGE_VARIANT: Record<StudentRequestStatus, "neutral" | "active" | "expiring" | "overdue"> = {
  SENT: "expiring",
  SEEN: "neutral",
  APPROVED: "active",
  DECLINED: "overdue",
  DONE: "active",
  WITHDRAWN: "neutral",
};

export function StudentRequestsTab({
  me,
  copy,
  initialPreset,
  onClearPreset,
  onRefreshMe,
}: StudentRequestsTabProps) {
  const [requests, setRequests] = useState<StudentRequest[]>([]);
  const [passesInfo, setPassesInfo] = useState<StudentPassesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [composerOpen, setComposerOpen] = useState(false);
  const [selectedReq, setSelectedReq] = useState<StudentRequest | null>(null);

  const [reqType, setReqType] = useState<StudentRequestType>("PAUSE_PASS");
  const [fromDate, setFromDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");
  const [preferredSeatId, setPreferredSeatId] = useState("");
  const [joinWaitlist, setJoinWaitlist] = useState(false);
  const [newShiftId, setNewShiftId] = useState("");
  const [corrDate, setCorrDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [corrInTime, setCorrInTime] = useState("09:00 AM");
  const [complaintText, setComplaintText] = useState("");
  const [anonymousComplaint, setAnonymousComplaint] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [reqRes, passRes] = await Promise.all([
        fetch("/api/student/requests", { cache: "no-store" }),
        fetch("/api/student/passes", { cache: "no-store" }),
      ]);
      if (reqRes.ok) {
        const json = (await reqRes.json()) as { requests?: StudentRequest[] };
        setRequests(json.requests || []);
      }
      if (passRes.ok) {
        const passJson = (await passRes.json()) as StudentPassesPayload;
        setPassesInfo(passJson);
        if (passJson.freeSeats?.[0]) {
          setPreferredSeatId((prev) => prev || passJson.freeSeats[0].id);
        }
        if (passJson.availableShifts?.[0]) {
          setNewShiftId((prev) => prev || passJson.availableShifts[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (initialPreset) {
      setReqType(initialPreset);
      setComposerOpen(true);
      onClearPreset();
    }
  }, [initialPreset, onClearPreset]);

  const handleSubmitNew = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      let payload: Record<string, unknown> = { reason };
      if (reqType === "PAUSE_PASS") payload = { fromDate, toDate, reason };
      if (reqType === "RESUME_EARLY") payload = { resumeDate: fromDate, reason };
      if (reqType === "SEAT_CHANGE") {
        payload = {
          preferredSeatId: joinWaitlist ? "" : preferredSeatId,
          waitlist: joinWaitlist,
          reason,
        };
      }
      if (reqType === "SHIFT_CHANGE") payload = { newShiftId, fromDate, reason };
      if (reqType === "ATTENDANCE_CORRECTION") {
        payload = { date: corrDate, inTime: corrInTime, note: reason };
      }
      if (reqType === "COMPLAINT") {
        payload = { text: complaintText, anonymous: anonymousComplaint, category: "FACILITY" };
      }
      if (reqType === "LEAVE_LIBRARY") {
        payload = { lastDay: fromDate, reason };
      }

      const res = await fetch("/api/student/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: reqType, payload }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        setError(data.error || "Could not submit request.");
        return;
      }
      setComposerOpen(false);
      setReason("");
      setComplaintText("");
      await loadAll();
      await onRefreshMe();
    } catch {
      setError("Network error while submitting request.");
    } finally {
      setBusy(false);
    }
  };

  const handleActionOnReq = async (
    requestId: string,
    action: "WITHDRAW" | "COMMENT",
    extra?: { commentText?: string }
  ) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/student/requests/${encodeURIComponent(requestId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = (await res.json()) as { success?: boolean; request?: StudentRequest };
      if (res.ok && data.success) {
        setCommentText("");
        if (data.request) setSelectedReq(data.request);
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  };

  const features = me.appConfig?.features;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-base font-semibold text-fg flex items-center gap-2">
          <Inbox className="w-4 h-4 text-accent" />
          <span>{copy.tabs.requests}</span>
        </h1>
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={() => {
            setError(null);
            setComposerOpen(true);
          }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{copy.newRequest}</span>
        </Button>
      </div>

      {loading && requests.length === 0 ? (
        <Section className="p-4 space-y-3">
          <div className="h-10 rounded bg-sunken animate-pulse" />
          <div className="h-10 rounded bg-sunken animate-pulse" />
        </Section>
      ) : requests.length === 0 ? (
        <Section className="p-5 text-center space-y-2">
          <p className="text-caption text-fg-3">
            Pause passes, seat/shift changes, attendance fixes, and complaints appear here.
          </p>
        </Section>
      ) : (
        <Section variant="bleed">
          <div className="divide-y divide-line">
            {requests.map((r) => (
              <Button
                key={r.id}
                type="button"
                variant="ghost"
                size="md"
                onClick={() => setSelectedReq(r)}
                className="w-full !min-h-15 !px-4 !py-3 !rounded-none !border-0 !justify-between !font-normal hover:!bg-sunken"
              >
                <div className="min-w-0 text-left">
                  <p className="text-row font-semibold text-ink truncate">{r.title}</p>
                  <p className="text-secondary text-ink-3 tabular-nums mt-0.5">
                    {r.createdAt.slice(0, 10)}
                    {r.reason ? ` — ${r.reason}` : ""}
                  </p>
                </div>
                <Badge variant={STATUS_BADGE_VARIANT[r.status]}>{r.status}</Badge>
              </Button>
            ))}
          </div>
        </Section>
      )}

      {/* New Request Bottom Sheet */}
      <MobileDetailSheet
        isOpen={composerOpen}
        onClose={() => setComposerOpen(false)}
        title={copy.newRequest}
        subtitle="Sent straight to the library front desk."
        fields={[]}
      >
        <form onSubmit={handleSubmitNew} className="space-y-4 text-caption">
          {error && (
            <div role="alert" className="p-3 rounded-container bg-bad-tint border border-bad/30 text-bad font-medium">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="req-type-select" className="block font-semibold text-fg mb-1">
              What do you need?
            </label>
            <select
              id="req-type-select"
              value={reqType}
              onChange={(e) => setReqType(e.target.value as StudentRequestType)}
              className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm outline-none focus:border-accent"
            >
              {features?.pausePass !== false && <option value="PAUSE_PASS">Pause Pass</option>}
              {passesInfo?.pauseSummary.activePause && <option value="RESUME_EARLY">Resume Early</option>}
              {features?.seatChange !== false && <option value="SEAT_CHANGE">Change Seat</option>}
              {features?.shiftChange !== false && <option value="SHIFT_CHANGE">Change Shift</option>}
              {features?.lockerRequests && <option value="LOCKER">Locker Request</option>}
              <option value="ATTENDANCE_CORRECTION">Attendance Correction</option>
              <option value="COMPLAINT">Complaint / Feedback (Helpdesk)</option>
              <option value="LEAVE_LIBRARY">Leave Library</option>
            </select>
          </div>

          {reqType === "PAUSE_PASS" && (
            <div className="space-y-3">
              {passesInfo && (
                <p className="text-caption text-fg-2 tabular-nums">
                  Pause allowance left: <strong>{passesInfo.pauseSummary.remainingPauseDays} days</strong>
                </p>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-fg-2 mb-1">From</label>
                  <input
                    type="date"
                    required
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-fg-2 mb-1">To</label>
                  <input
                    type="date"
                    required
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {reqType === "SEAT_CHANGE" && (
            <div className="space-y-2.5">
              {passesInfo && passesInfo.freeSeats.length > 0 ? (
                <div>
                  <label className="block font-semibold text-fg-2 mb-1">Available Seats</label>
                  <select
                    disabled={joinWaitlist}
                    value={preferredSeatId}
                    onChange={(e) => setPreferredSeatId(e.target.value)}
                    className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm"
                  >
                    {passesInfo.freeSeats.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.seatCode} (Floor {s.floor}, {s.zone})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <p className="text-caption text-warn font-medium">
                  No matching seats free right now. Join the waitlist below.
                </p>
              )}
              <label className="min-h-10 flex items-center gap-2 cursor-pointer text-fg-2">
                <input
                  type="checkbox"
                  checked={joinWaitlist || (passesInfo?.freeSeats.length ?? 0) === 0}
                  onChange={(e) => setJoinWaitlist(e.target.checked)}
                  className="w-4 h-4 accent-accent"
                />
                <span>Add me to the seat waitlist if my preferred seat is taken</span>
              </label>
            </div>
          )}

          {reqType === "SHIFT_CHANGE" && passesInfo && (
            <div>
              <label className="block font-semibold text-fg-2 mb-1">Target Shift</label>
              <select
                value={newShiftId}
                onChange={(e) => setNewShiftId(e.target.value)}
                className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm"
              >
                {passesInfo.availableShifts.map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    {sh.name} ({sh.startTime} - {sh.endTime})
                  </option>
                ))}
              </select>
            </div>
          )}

          {reqType === "ATTENDANCE_CORRECTION" && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-fg-2 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={corrDate}
                  onChange={(e) => setCorrDate(e.target.value)}
                  className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-fg-2 mb-1">Actual In Time</label>
                <input
                  type="text"
                  required
                  value={corrInTime}
                  onChange={(e) => setCorrInTime(e.target.value)}
                  className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm"
                />
              </div>
            </div>
          )}

          {reqType === "COMPLAINT" ? (
            <div className="space-y-2.5">
              <div>
                <label className="block font-semibold text-fg-2 mb-1">Describe your issue or feedback</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Share AC, Wi-Fi, lighting, or desk feedback..."
                  value={complaintText}
                  onChange={(e) => setComplaintText(e.target.value)}
                  className="w-full p-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm outline-none focus:border-accent"
                />
              </div>
              <label className="min-h-10 flex items-center gap-2 cursor-pointer text-fg-2">
                <input
                  type="checkbox"
                  checked={anonymousComplaint}
                  onChange={(e) => setAnonymousComplaint(e.target.checked)}
                  className="w-4 h-4 accent-accent"
                />
                <span>Send anonymously (hides your name from desk ticket)</span>
              </label>
            </div>
          ) : (
            <div>
              <label className="block font-semibold text-fg-2 mb-1">Note / Reason</label>
              <input
                type="text"
                placeholder="Optional note for the desk"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm"
              />
            </div>
          )}

          <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full min-h-12 justify-center">
            Submit Request
          </Button>
        </form>
      </MobileDetailSheet>

      {/* Request Detail & Thread Sheet */}
      <MobileDetailSheet
        isOpen={Boolean(selectedReq)}
        onClose={() => setSelectedReq(null)}
        title={selectedReq?.title || "Request"}
        subtitle={`Status: ${selectedReq?.status || ""}`}
        fields={[]}
      >
        {selectedReq && (
          <div className="space-y-4 text-caption">
            {selectedReq.reason && (
              <div className="p-3 rounded-container bg-sunken border border-line text-fg-2">
                {selectedReq.reason}
              </div>
            )}

            <div className="space-y-2">
              <p className="font-semibold text-fg flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-accent" />
                <span>Updates &amp; Replies</span>
              </p>
              {(selectedReq.comments || []).length === 0 ? (
                <p className="text-fg-3">No messages yet.</p>
              ) : (
                <div className="space-y-2">
                  {selectedReq.comments.map((c) => (
                    <div key={c.id} className="p-2.5 rounded-control bg-sunken border border-line">
                      <p className="font-semibold text-fg">
                        {c.authorName}{" "}
                        <span className="font-normal text-fg-3 tabular-nums">
                          {c.createdAt.slice(0, 10)}
                        </span>
                      </p>
                      <p className="text-fg-2 mt-0.5">{c.text}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {selectedReq.status !== "WITHDRAWN" && (
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Write a reply..."
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  className="flex-1 min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  disabled={busy || !commentText.trim()}
                  onClick={() =>
                    void handleActionOnReq(selectedReq.id, "COMMENT", { commentText })
                  }
                >
                  Send
                </Button>
              </div>
            )}

            {(selectedReq.status === "SENT" || selectedReq.status === "SEEN") && (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={busy}
                onClick={() => void handleActionOnReq(selectedReq.id, "WITHDRAW")}
                className="w-full justify-center text-bad border-bad/30"
              >
                <XCircle className="w-4 h-4" />
                <span>{copy.withdraw}</span>
              </Button>
            )}
          </div>
        )}
      </MobileDetailSheet>
    </div>
  );
}
