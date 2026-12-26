"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Megaphone, RefreshCw, ShieldAlert } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { StudentRequestsQueue } from "@/components/students/StudentRequestsQueue";

interface ErasureRequestItem {
  id: string;
  studentId: string;
  studentCode: string;
  reason: string;
  status: "PENDING" | "COMPLETED" | "DECLINED";
  createdAt: string;
}

export default function StudentRequestsPage() {
  const router = useRouter();
  const { sessionUser, isAuthReady, hasUserPermission, retryHydration, showToast } =
    useStudySpace();
  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";

  const canViewRequests = hasUserPermission("STUDENT_APP_VIEW");
  const canDecideRequests = hasUserPermission("STUDENT_REQUEST_DECIDE");
  const canManagePrivacy =
    hasUserPermission("SETTINGS_MODIFY") ||
    hasUserPermission("STUDENT_APP_SETTINGS");
  const canPublishNotices =
    hasUserPermission("STUDENT_BROADCAST") ||
    hasUserPermission("STUDENT_APP_SETTINGS");

  const [activeTab, setActiveTab] = useState<"requests" | "erasure">("requests");
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [erasureRequests, setErasureRequests] = useState<ErasureRequestItem[]>([]);
  const [loadingErasure, setLoadingErasure] = useState(true);
  const [erasureBusyId, setErasureBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const tabParam = new URLSearchParams(window.location.search).get("tab");
    if (tabParam === "erasure" && canManagePrivacy) {
      setActiveTab("erasure");
    }
  }, [canManagePrivacy]);

  const fetchErasureRequests = useCallback(async () => {
    if (!canManagePrivacy) {
      setLoadingErasure(false);
      return;
    }
    setLoadingErasure(true);
    try {
      const res = await fetch("/api/students/erasure-requests", {
        cache: "no-store",
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        requests?: ErasureRequestItem[];
      } | null;
      if (res.ok && json?.success) {
        setErasureRequests(json.requests || []);
      }
    } finally {
      setLoadingErasure(false);
    }
  }, [canManagePrivacy]);

  useEffect(() => {
    void fetchErasureRequests();
  }, [fetchErasureRequests]);

  if (isPlatformAdmin) {
    return (
      <AccessRestrictedCard
        title="Platform Admin Console Scope"
        description="Student app requests belong to individual library tenants."
        backHref="/admin"
        backLabel="Open Platform Console"
      />
    );
  }

  if (authReady && !canViewRequests && !canManagePrivacy) {
    return (
      <AccessRestrictedCard
        title="Student Requests Access Restricted"
        description="You need Student App visibility permission to review member requests."
      />
    );
  }

  const pendingErasureCount = erasureRequests.filter(
    (r) => r.status === "PENDING"
  ).length;

  const handleErasureDecision = async (
    requestId: string,
    action: "APPROVE" | "DECLINE"
  ) => {
    setErasureBusyId(requestId);
    try {
      const res = await fetch("/api/students/erasure-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, action }),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        showToast(json?.error || "Could not process erasure request.", "error");
      } else {
        showToast(
          action === "APPROVE"
            ? "Student PII anonymized while preserving tax receipts."
            : "Erasure request declined.",
          action === "APPROVE" ? "success" : "info"
        );
      }
      await fetchErasureRequests();
      await retryHydration();
    } finally {
      setErasureBusyId(null);
    }
  };

  useRegisterMobileActions(
    {
      hideMobileSearch: true,
      menuItems: [
        ...(canPublishNotices
          ? [
              {
                id: "notices",
                label: "Notices & Broadcasts",
                icon: Megaphone,
                onClick: () => router.push("/notices"),
              },
            ]
          : []),
        {
          id: "refresh-requests",
          label: "Refresh Erasure Queue",
          icon: RefreshCw,
          onClick: () => void fetchErasureRequests(),
        },
      ],
    },
    [canPublishNotices, fetchErasureRequests]
  );

  const desktopOverflowItems: PageHeaderOverflowItem[] = [
    ...(canPublishNotices
      ? [
          {
            id: "notices",
            label: "Notices & Broadcasts",
            icon: Megaphone,
            onClick: () => router.push("/notices"),
          },
        ]
      : []),
    {
      id: "refresh-requests",
      label: "Refresh Erasure Queue",
      icon: RefreshCw,
      onClick: () => void fetchErasureRequests(),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-5">
      <div data-guide="requests-header">
      <PageHeader
        title="Student Requests"
        subtitle="Review pause, seat change, shift change, and privacy erasure requests from the student portal."
        hideOnMobile
        overflowItems={desktopOverflowItems}
      />
      </div>

      <div data-guide="requests-summary">
      <SummaryStrip
        mainValue={pendingRequestsCount}
        mainLabel="Pending portal requests"
        secondary={[
          {
            label: "DPDP erasure",
            value: pendingErasureCount,
            tone: pendingErasureCount > 0 ? "warn" : "default",
          },
          {
            label: canDecideRequests ? "Can approve" : "View only",
          },
        ]}
        desktopItems={[
          { label: "Pending Requests", value: pendingRequestsCount },
          {
            label: "DPDP Erasure Pending",
            value: pendingErasureCount,
            tone: pendingErasureCount > 0 ? "warn" : "default",
          },
          {
            label: "Queue Policy",
            value: canDecideRequests ? "Can approve" : "View only",
          },
        ]}
      />
      </div>

      {canManagePrivacy && (
        <SegmentedControl
          variant="underline"
          ariaLabel="Requests queues"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            {
              value: "requests",
              label: "Portal Requests",
              count: pendingRequestsCount,
            },
            {
              value: "erasure",
              label: "DPDP Erasure Queue",
              count: pendingErasureCount,
            },
          ]}
        />
      )}

      {activeTab === "requests" ? (
        <StudentRequestsQueue
          canDecide={canDecideRequests}
          showToast={showToast}
          onPendingCountChange={setPendingRequestsCount}
          onUpdated={() => void retryHydration()}
        />
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-caption text-fg-3 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-accent shrink-0" />
              <span>
                Approved requests anonymize student PII while keeping immutable tax receipts archived.
              </span>
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void fetchErasureRequests()}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </Button>
          </div>

          {loadingErasure ? (
            <div className="space-y-2 animate-pulse">
              <div className="h-16 bg-sunken rounded-control" />
              <div className="h-16 bg-sunken rounded-control" />
            </div>
          ) : erasureRequests.length === 0 ? (
            <Section variant="card" className="text-center py-8">
              <p className="text-secondary text-fg-3">
                No DPDP data erasure requests submitted.
              </p>
            </Section>
          ) : (
            <Section variant="list" className="divide-y divide-line overflow-hidden">
              {erasureRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3 text-secondary"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/students/${encodeURIComponent(req.studentId)}`}
                        className="font-mono font-semibold text-fg hover:text-accent hover:underline"
                      >
                        {req.studentCode}
                      </Link>
                      <Badge
                        variant={
                          req.status === "COMPLETED"
                            ? "active"
                            : req.status === "DECLINED"
                            ? "overdue"
                            : "expiring"
                        }
                      >
                        {req.status}
                      </Badge>
                    </div>
                    <p className="text-fg-2">{req.reason}</p>
                    <p className="text-caption text-fg-3 tabular-nums">
                      Requested {req.createdAt.slice(0, 10)}
                    </p>
                  </div>

                  {req.status === "PENDING" && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={erasureBusyId === req.id}
                        onClick={() => void handleErasureDecision(req.id, "DECLINE")}
                      >
                        Decline
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={erasureBusyId === req.id}
                        onClick={() => void handleErasureDecision(req.id, "APPROVE")}
                      >
                        Approve &amp; Erase PII
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </Section>
          )}
        </div>
      )}
    </div>
  );
}
