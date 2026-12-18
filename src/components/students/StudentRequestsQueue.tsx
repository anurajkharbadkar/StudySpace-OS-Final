"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  MessageSquare,
  Megaphone,
  RefreshCw,
  Send,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Dropdown } from "@/components/ui/Dropdown";
import type { StudentRequest, StudentRequestStatus } from "@/types";

interface QueueItem extends StudentRequest {
  slaOverdue?: boolean;
}

interface StudentRequestsQueueProps {
  canDecide: boolean;
  showToast: (msg: string, tone?: "success" | "error" | "info") => void;
  onUpdated?: () => void;
}

function requestStatusBadge(status: StudentRequestStatus) {
  if (status === "APPROVED" || status === "DONE") return "active" as const;
  if (status === "DECLINED" || status === "WITHDRAWN") return "overdue" as const;
  if (status === "SEEN") return "expiring" as const;
  return "neutral" as const;
}

function formatRequestPayload(req: QueueItem): string {
  const p = req.payload || {};
  if (req.type === "PAUSE_PASS") {
    return `Pause ${String(p.fromDate || "")} to ${String(p.toDate || "")}${p.reason ? ` (${String(p.reason)})` : ""}`;
  }
  if (req.type === "SEAT_CHANGE") {
    return `Preferred seat: ${String(p.preferredSeatCode || p.seatZone || "Any")}${p.reason ? ` — ${String(p.reason)}` : ""}`;
  }
  if (req.type === "SHIFT_CHANGE") {
    return `Requested shift: ${String(p.requestedShiftName || p.requestedShiftId || "")}${p.reason ? ` — ${String(p.reason)}` : ""}`;
  }
  if (req.type === "COMPLAINT") {
    return `${String(p.category || "Desk")}: ${String(p.message || "")}`;
  }
  return String(p.details || p.reason || p.message || "Student request submitted.");
}

export function StudentRequestsQueue({
  canDecide,
  showToast,
  onUpdated,
}: StudentRequestsQueueProps) {
  const [requests, setRequests] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [drawerTab, setDrawerTab] = useState<"REQUESTS" | "NOTICES">("REQUESTS");
  const [filter, setFilter] = useState<"PENDING" | "ALL" | "APPROVED" | "DECLINED">("PENDING");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [declineTargetId, setDeclineTargetId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const [commentTargetId, setCommentTargetId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");

  // Broadcast & Noticeboard state
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeBody, setNoticeBody] = useState("");
  const [noticeCategory, setNoticeCategory] = useState<"GENERAL" | "HOLIDAY" | "EXAM" | "MAINTENANCE">("GENERAL");
  const [broadcastAudience, setBroadcastAudience] = useState<"ALL" | "EXPIRING" | "OVERDUE" | "DUES">("ALL");
  const [broadcastChannel, setBroadcastChannel] = useState<"IN_APP" | "WHATSAPP">("IN_APP");
  const [broadcastPreview, setBroadcastPreview] = useState<{
    totalMatched: number;
    eligibleCount: number;
    skippedNoConsentCount: number;
    inQuietHoursNow: boolean;
  } | null>(null);
  const [publishingNotice, setPublishingNotice] = useState(false);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/student-requests", { cache: "no-store" });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        requests?: QueueItem[];
      } | null;
      if (res.ok && json?.success) {
        setRequests(json.requests || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRequests();
  }, [fetchRequests]);

  const handleTransition = async (
    requestId: string,
    action: "MARK_SEEN" | "APPROVE" | "DECLINE" | "MARK_DONE" | "COMMENT",
    extra?: { reason?: string; commentText?: string }
  ) => {
    setBusyId(requestId);
    try {
      const res = await fetch("/api/student-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, action, ...extra }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        showToast(json?.error || "Could not update request.", "error");
        return;
      }
      setDeclineTargetId(null);
      setDeclineReason("");
      setCommentTargetId(null);
      setCommentText("");
      await fetchRequests();
      onUpdated?.();
      showToast("Request updated.", "success");
    } catch {
      showToast("Network error while updating request.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const visible = requests.filter((r) => {
    if (filter === "PENDING") return r.status === "SENT" || r.status === "SEEN";
    if (filter === "APPROVED") return r.status === "APPROVED" || r.status === "DONE";
    if (filter === "DECLINED") return r.status === "DECLINED" || r.status === "WITHDRAWN";
    return true;
  });

  const pendingCount = requests.filter((r) => r.status === "SENT" || r.status === "SEEN").length;

  const handlePreviewBroadcast = async () => {
    try {
      const res = await fetch("/api/students/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filter: broadcastAudience,
          channel: broadcastChannel,
          previewOnly: true,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        preview?: {
          totalMatched: number;
          eligibleCount: number;
          skippedNoConsentCount: number;
          inQuietHoursNow: boolean;
        };
      } | null;
      if (res.ok && json?.success && json.preview) {
        setBroadcastPreview(json.preview);
      }
    } catch {
      showToast("Could not load recipient preview.", "error");
    }
  };

  const handlePublishNoticeAndBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeTitle.trim() || !noticeBody.trim()) return;
    setPublishingNotice(true);
    try {
      const noticeRes = await fetch("/api/notices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: noticeTitle.trim(),
          body: noticeBody.trim(),
          category: noticeCategory,
          notifyStudents: broadcastAudience === "ALL" && broadcastChannel === "IN_APP",
        }),
      });
      if (!noticeRes.ok) {
        const err = (await noticeRes.json().catch(() => ({}))) as { error?: string };
        showToast(err.error || "Could not publish notice.", "error");
        return;
      }

      if (broadcastChannel === "WHATSAPP" || broadcastAudience !== "ALL") {
        await fetch("/api/students/broadcast", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filter: broadcastAudience,
            channel: broadcastChannel,
            title: noticeTitle.trim(),
            message: noticeBody.trim(),
          }),
        });
      }

      setNoticeTitle("");
      setNoticeBody("");
      setBroadcastPreview(null);
      showToast("Notice published to Student App.", "success");
    } finally {
      setPublishingNotice(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 pb-2 border-b border-line">
        <button
          type="button"
          onClick={() => setDrawerTab("REQUESTS")}
          className={`min-h-9 px-3 rounded-control text-caption font-semibold cursor-pointer ${
            drawerTab === "REQUESTS"
              ? "bg-accent text-on-accent"
              : "bg-sunken text-fg-2 hover:text-fg"
          }`}
        >
          Student Requests ({pendingCount})
        </button>
        <button
          type="button"
          onClick={() => {
            setDrawerTab("NOTICES");
            void handlePreviewBroadcast();
          }}
          className={`min-h-9 px-3 rounded-control text-caption font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
            drawerTab === "NOTICES"
              ? "bg-accent text-on-accent"
              : "bg-sunken text-fg-2 hover:text-fg"
          }`}
        >
          <Megaphone className="w-3.5 h-3.5" />
          Notice &amp; Broadcast
        </button>
      </div>

      {drawerTab === "NOTICES" ? (
        <form onSubmit={handlePublishNoticeAndBroadcast} className="space-y-3 text-secondary">
          <div>
            <label className="block font-semibold text-fg-2 mb-1">Notice Title</label>
            <input
              type="text"
              required
              value={noticeTitle}
              onChange={(e) => setNoticeTitle(e.target.value)}
              placeholder="e.g. Sunday Deep Cleaning Schedule"
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block font-semibold text-fg-2 mb-1">Message</label>
            <textarea
              rows={3}
              required
              value={noticeBody}
              onChange={(e) => setNoticeBody(e.target.value)}
              placeholder="Share timing changes, holiday dates, or exam announcements..."
              className="w-full p-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold text-fg-2 mb-1">Category</label>
              <Dropdown
                triggerVariant="field"
                ariaLabel="Notice category"
                fullWidth
                value={noticeCategory}
                onChange={(v) => setNoticeCategory(v as typeof noticeCategory)}
                options={[
                  { value: "GENERAL", label: "General" },
                  { value: "HOLIDAY", label: "Holiday" },
                  { value: "EXAM", label: "Exam Update" },
                  { value: "MAINTENANCE", label: "Maintenance" },
                ]}
              />
            </div>
            <div>
              <label className="block font-semibold text-fg-2 mb-1">Audience</label>
              <Dropdown
                triggerVariant="field"
                ariaLabel="Broadcast audience"
                fullWidth
                value={broadcastAudience}
                onChange={(v) => {
                  setBroadcastAudience(v as typeof broadcastAudience);
                }}
                options={[
                  { value: "ALL", label: "All Active Students" },
                  { value: "EXPIRING", label: "Expiring Soon" },
                  { value: "OVERDUE", label: "Overdue" },
                  { value: "DUES", label: "Pending Dues" },
                ]}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-fg-2 mb-1">Delivery</label>
              <Dropdown
                triggerVariant="field"
                ariaLabel="Delivery channel"
                fullWidth
                value={broadcastChannel}
                onChange={(v) => setBroadcastChannel(v as typeof broadcastChannel)}
                options={[
                  { value: "IN_APP", label: "In-App Noticeboard" },
                  { value: "WHATSAPP", label: "In-App + WhatsApp" },
                ]}
              />
            </div>
          </div>
          {broadcastPreview && (
            <div className="p-3 rounded-control bg-sunken border border-line text-caption text-fg-2 space-y-1 tabular-nums">
              <p>
                Matched: <strong className="text-fg">{broadcastPreview.totalMatched}</strong> | Eligible:{" "}
                <strong className="text-ok">{broadcastPreview.eligibleCount}</strong> | Opted out:{" "}
                <strong className="text-warn">{broadcastPreview.skippedNoConsentCount}</strong>
              </p>
              {broadcastPreview.inQuietHoursNow && (
                <p className="text-warn">
                  Quiet hours active right now (WhatsApp dispatches pause until morning; In-App stays live).
                </p>
              )}
            </div>
          )}
          <div className="flex flex-wrap justify-between gap-2 pt-1">
            <Button type="button" variant="secondary" size="sm" onClick={() => void handlePreviewBroadcast()}>
              Refresh Audience Count
            </Button>
            <Button type="submit" variant="primary" disabled={publishingNotice || !noticeTitle.trim() || !noticeBody.trim()}>
              <Send className="w-3.5 h-3.5" />
              <span>{publishingNotice ? "Publishing..." : "Publish to Portal"}</span>
            </Button>
          </div>
        </form>
      ) : (
        <>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
        <div className="flex flex-wrap gap-1.5 min-w-0">
          {(
            [
              { id: "PENDING", label: `Pending (${pendingCount})` },
              { id: "ALL", label: `All (${requests.length})` },
              { id: "APPROVED", label: "Resolved" },
              { id: "DECLINED", label: "Declined" },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={`min-h-9 px-3 rounded-full border text-caption font-semibold cursor-pointer ${
                filter === chip.id
                  ? "bg-accent text-on-accent border-accent"
                  : "bg-surface text-fg-2 border-line hover:bg-sunken"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
        <Button variant="secondary" size="sm" onClick={() => void fetchRequests()} className="shrink-0 self-start">
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </Button>
      </div>

      {loading ? (
        <div className="space-y-2 animate-pulse">
          <div className="h-20 bg-sunken rounded-control" />
          <div className="h-20 bg-sunken rounded-control" />
        </div>
      ) : visible.length === 0 ? (
        <div className="p-6 rounded-container border border-line bg-sunken text-center text-secondary text-fg-2">
          No requests in this queue.
        </div>
      ) : (
        <div className="divide-y divide-line border border-line rounded-container bg-surface overflow-hidden">
          {visible.map((req) => (
            <div key={req.id} className="p-4 space-y-2.5 text-secondary">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/students/${encodeURIComponent(req.studentId)}`}
                      className="font-semibold text-fg hover:text-accent hover:underline"
                    >
                      {req.studentName}
                    </Link>
                    <span className="text-overline uppercase font-semibold tracking-wider text-fg-3">
                      {req.type.replace(/_/g, " ")}
                    </span>
                    {req.slaOverdue && (
                      <span className="inline-flex items-center gap-1 text-overline uppercase font-semibold text-bad">
                        <AlertCircle className="w-3 h-3" />
                        SLA Overdue
                      </span>
                    )}
                  </div>
                  <p className="text-caption text-fg-3 tabular-nums inline-flex items-center gap-1 mt-0.5">
                    <Clock className="w-3 h-3" />
                    {new Date(req.createdAt).toLocaleString("en-IN")}
                  </p>
                </div>

                <Badge variant={requestStatusBadge(req.status)}>
                  {req.status}
                </Badge>
              </div>

              <p className="text-fg-2 leading-relaxed">{formatRequestPayload(req)}</p>

              {req.comments && req.comments.length > 0 && (
                <div className="space-y-1 pl-3 border-l-2 border-line text-caption">
                  {req.comments.map((c) => (
                    <p key={c.id} className="text-fg-2">
                      <span className="font-semibold text-fg">{c.authorName}:</span> {c.text}
                    </p>
                  ))}
                </div>
              )}

              {canDecide && (req.status === "SENT" || req.status === "SEEN") && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {req.status === "SENT" && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busyId === req.id}
                      onClick={() => void handleTransition(req.id, "MARK_SEEN")}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Mark seen
                    </Button>
                  )}
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={busyId === req.id}
                    onClick={() => void handleTransition(req.id, "APPROVE")}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setDeclineTargetId((prev) => (prev === req.id ? null : req.id))}
                  >
                    <XCircle className="w-3.5 h-3.5 text-bad" />
                    Decline
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setCommentTargetId((prev) => (prev === req.id ? null : req.id))}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Reply
                  </Button>
                </div>
              )}

              {canDecide && req.status === "APPROVED" && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busyId === req.id}
                    onClick={() => void handleTransition(req.id, "MARK_DONE")}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-ok" />
                    Mark completed
                  </Button>
                </div>
              )}

              {declineTargetId === req.id && (
                <div className="p-3 rounded-control bg-sunken border border-line space-y-2 text-caption">
                  <input
                    type="text"
                    value={declineReason}
                    onChange={(e) => setDeclineReason(e.target.value)}
                    placeholder="Optional reason shown to student"
                    className="w-full min-h-11 lg:min-h-9 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
                  />
                  <div className="flex gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setDeclineTargetId(null)}>
                      Cancel
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={busyId === req.id}
                      onClick={() =>
                        void handleTransition(req.id, "DECLINE", {
                          reason: declineReason.trim() || "Declined by desk",
                        })
                      }
                    >
                      Confirm Decline
                    </Button>
                  </div>
                </div>
              )}

              {commentTargetId === req.id && (
                <div className="p-3 rounded-control bg-sunken border border-line space-y-2 text-caption">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Send a reply to the student..."
                    className="w-full min-h-11 lg:min-h-9 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
                  />
                  <div className="flex gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setCommentTargetId(null)}>
                      Cancel
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={!commentText.trim() || busyId === req.id}
                      onClick={() =>
                        void handleTransition(req.id, "COMMENT", { commentText: commentText.trim() })
                      }
                    >
                      Send Reply
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
        </>
      )}
    </div>
  );
}
