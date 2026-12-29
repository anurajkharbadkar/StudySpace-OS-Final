"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  MessageSquare,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { GuidingDot } from "@/components/ui/GuidingDot";
import { Badge } from "@/components/ui/Badge";
import { FilterChips } from "@/components/ui/FilterChips";
import type { StudentRequest, StudentRequestStatus } from "@/types";

interface QueueItem extends StudentRequest {
  slaOverdue?: boolean;
}

interface StudentRequestsQueueProps {
  canDecide: boolean;
  showToast: (msg: string, tone?: "success" | "error" | "info") => void;
  onUpdated?: () => void;
  onPendingCountChange?: (pendingCount: number) => void;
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
    return `Pause ${String(p.fromDate || "")} to ${String(p.toDate || "")}${
      p.reason ? ` (${String(p.reason)})` : ""
    }`;
  }
  if (req.type === "SEAT_CHANGE") {
    return `Preferred seat: ${String(p.preferredSeatCode || p.seatZone || "Any")}${
      p.reason ? ` — ${String(p.reason)}` : ""
    }`;
  }
  if (req.type === "SHIFT_CHANGE") {
    return `Requested shift: ${String(p.requestedShiftName || p.requestedShiftId || "")}${
      p.reason ? ` — ${String(p.reason)}` : ""
    }`;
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
  onPendingCountChange,
}: StudentRequestsQueueProps) {
  const [requests, setRequests] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"PENDING" | "ALL" | "APPROVED" | "DECLINED">("PENDING");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [declineTargetId, setDeclineTargetId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const [commentTargetId, setCommentTargetId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/student-requests", { cache: "no-store" });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        requests?: QueueItem[];
      } | null;
      if (res.ok && json?.success) {
        const list = json.requests || [];
        setRequests(list);
        onPendingCountChange?.(
          list.filter((r) => r.status === "SENT" || r.status === "SEEN").length
        );
      }
    } finally {
      setLoading(false);
    }
  }, [onPendingCountChange]);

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

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <FilterChips
          value={filter}
          onChange={setFilter}
          options={[
            {
              value: "PENDING",
              label: "Pending",
              count: pendingCount,
              dotTone: pendingCount > 0 ? "amber" : undefined,
            },
            { value: "ALL", label: "All", count: requests.length },
            { value: "APPROVED", label: "Resolved" },
            { value: "DECLINED", label: "Declined" },
          ]}
        />
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void fetchRequests()}
          className="shrink-0 self-start sm:self-center"
        >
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
        <div className="p-8 rounded-container border border-line bg-sunken text-center text-secondary text-fg-2">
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

                <Badge variant={requestStatusBadge(req.status)}>{req.status}</Badge>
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
                    <GuidingDot
                      tone={req.slaOverdue ? "red" : "amber"}
                      size="xs"
                      placement="top-right"
                      ringSurface="surface"
                      pulse={Boolean(req.slaOverdue)}
                    />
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
    </div>
  );
}
