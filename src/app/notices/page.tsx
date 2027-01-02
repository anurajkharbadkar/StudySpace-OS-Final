"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Inbox, Megaphone, MessageCircle, RefreshCw, Send } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import {
  interpolateCommunicationTemplate,
  type CommunicationTemplate,
} from "@/lib/domain/communication";
import { isModuleIncludedInSubscription } from "@/lib/domain/subscription-plans";
import type { Notice } from "@/types";

interface BroadcastPreview {
  totalMatched: number;
  eligibleCount: number;
  skippedNoConsentCount: number;
  inQuietHoursNow: boolean;
}

export default function NoticesAndBroadcastsPage() {
  const router = useRouter();
  const {
    sessionUser,
    isAuthReady,
    hasUserPermission,
    tenantMeta,
    branches,
    currentBranchId,
    shifts,
    showToast,
  } = useStudySpace();

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const canViewNotices =
    hasUserPermission("STUDENT_APP_VIEW") ||
    hasUserPermission("STUDENT_BROADCAST") ||
    hasUserPermission("SETTINGS_MODIFY");
  const canPublish =
    hasUserPermission("STUDENT_BROADCAST") ||
    hasUserPermission("STUDENT_APP_SETTINGS");
  const canManageSubscription = hasUserPermission("SETTINGS_MODIFY");

  const hasInAppAccess = isModuleIncludedInSubscription({
    key: "studentApp",
    tier: tenantMeta?.subscriptionPlan,
    addons: tenantMeta?.subscriptionAddons,
  }).included;
  const hasWhatsAppPack = Boolean(
    tenantMeta?.subscriptionAddons?.includes("WHATSAPP_PACK")
  );
  const hasAnyDeliveryChannel = hasInAppAccess || hasWhatsAppPack;

  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeBody, setNoticeBody] = useState("");
  const [noticeCategory, setNoticeCategory] = useState<NonNullable<Notice["category"]>>("GENERAL");
  const [audienceBranchId, setAudienceBranchId] = useState<string>(
    currentBranchId !== "ALL" ? currentBranchId : "ALL"
  );
  const [audienceShiftId, setAudienceShiftId] = useState<string>("ALL");
  const [broadcastAudience, setBroadcastAudience] = useState<
    "ALL" | "EXPIRING" | "OVERDUE" | "DUES"
  >("ALL");
  const [broadcastChannel, setBroadcastChannel] = useState<"IN_APP" | "WHATSAPP">(
    "IN_APP"
  );
  const [preview, setPreview] = useState<BroadcastPreview | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [commTemplates, setCommTemplates] = useState<CommunicationTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [libraryNameForTpl, setLibraryNameForTpl] = useState("StudySpace Library");
  const [wifiDetailsForTpl, setWifiDetailsForTpl] = useState("");

  const fetchNotices = useCallback(async () => {
    if (!canViewNotices) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/notices", { cache: "no-store" });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        notices?: Notice[];
      } | null;
      if (res.ok && json?.success) {
        setNotices(json.notices || []);
      }
      const commRes = await fetch("/api/communication", { cache: "no-store" });
      const commJson = (await commRes.json().catch(() => null)) as {
        success?: boolean;
        templates?: CommunicationTemplate[];
        libraryName?: string;
        wifiDetails?: string;
      } | null;
      if (commRes.ok && commJson?.success) {
        setCommTemplates(commJson.templates || []);
        if (commJson.libraryName) setLibraryNameForTpl(commJson.libraryName);
        if (commJson.wifiDetails) setWifiDetailsForTpl(commJson.wifiDetails);
      }
    } finally {
      setLoading(false);
    }
  }, [canViewNotices]);

  const fetchPreview = useCallback(async () => {
    if (!canPublish) return;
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
        preview?: BroadcastPreview;
      } | null;
      if (res.ok && json?.success && json.preview) {
        setPreview(json.preview);
      }
    } catch {
      // Ignore silent preview error
    }
  }, [broadcastAudience, broadcastChannel, canPublish]);

  useEffect(() => {
    if (!hasInAppAccess && hasWhatsAppPack && broadcastChannel === "IN_APP") {
      setBroadcastChannel("WHATSAPP");
    } else if (hasInAppAccess && !hasWhatsAppPack && broadcastChannel === "WHATSAPP") {
      setBroadcastChannel("IN_APP");
    }
  }, [hasInAppAccess, hasWhatsAppPack, broadcastChannel]);

  useEffect(() => {
    void fetchNotices();
  }, [fetchNotices]);

  useEffect(() => {
    void fetchPreview();
  }, [fetchPreview]);

  if (isPlatformAdmin) {
    const handleApplyNoticeTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const tpl = commTemplates.find((t) => t.id === templateId);
    if (!tpl) return;
    setNoticeTitle((prev) => prev.trim() || tpl.name);
    setNoticeBody(
      interpolateCommunicationTemplate(tpl.bodies.en, {
        memberName: "Member",
        libraryName: libraryNameForTpl,
        wifiDetails: wifiDetailsForTpl || "Available at desk",
        portalLink: "/student/login",
      })
    );
  };

  return (
      <AccessRestrictedCard
        title="Access Restricted"
        description="Member notices and broadcasts belong to individual library tenants."
        backHref="/settings"
        backLabel="Open Settings"
      />
    );
  }

  if (authReady && !canViewNotices) {
    const handleApplyNoticeTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const tpl = commTemplates.find((t) => t.id === templateId);
    if (!tpl) return;
    setNoticeTitle((prev) => prev.trim() || tpl.name);
    setNoticeBody(
      interpolateCommunicationTemplate(tpl.bodies.en, {
        memberName: "Member",
        libraryName: libraryNameForTpl,
        wifiDetails: wifiDetailsForTpl || "Available at desk",
        portalLink: "/student/login",
      })
    );
  };

  return (
      <AccessRestrictedCard
        title="Notices Access Restricted"
        description="You need Student App or Broadcast permission to manage library notices."
      />
    );
  }

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeTitle.trim() || !noticeBody.trim() || !canPublish || !hasAnyDeliveryChannel) {
      return;
    }
    if (broadcastChannel === "IN_APP" && !hasInAppAccess) {
      showToast(
        "In-App Noticeboard requires Scale or Public Student Portal add-on.",
        "error"
      );
      return;
    }
    if (broadcastChannel === "WHATSAPP" && !hasWhatsAppPack) {
      showToast(
        "WhatsApp broadcasts require the WhatsApp Automation Pack add-on.",
        "error"
      );
      return;
    }

    setPublishing(true);
    try {
      if (hasInAppAccess) {
        const noticeRes = await fetch("/api/notices", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: noticeTitle.trim(),
            body: noticeBody.trim(),
            category: noticeCategory,
            audienceBranchId: audienceBranchId !== "ALL" ? audienceBranchId : undefined,
            audienceShiftId: audienceShiftId !== "ALL" ? audienceShiftId : undefined,
            notifyStudents:
              broadcastAudience === "ALL" && broadcastChannel === "IN_APP",
          }),
        });
        const noticeJson = (await noticeRes.json().catch(() => null)) as {
          success?: boolean;
          error?: string;
        } | null;
        if (!noticeRes.ok || !noticeJson?.success) {
          showToast(noticeJson?.error || "Could not publish notice.", "error");
          return;
        }
      }

      if (broadcastChannel === "WHATSAPP" || (hasInAppAccess && broadcastAudience !== "ALL")) {
        const broadcastRes = await fetch("/api/students/broadcast", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filter: broadcastAudience,
            channel: broadcastChannel,
            title: noticeTitle.trim(),
            message: noticeBody.trim(),
          }),
        });
        const broadcastJson = (await broadcastRes.json().catch(() => null)) as {
          success?: boolean;
          error?: string;
        } | null;
        if (!broadcastRes.ok || !broadcastJson?.success) {
          showToast(
            broadcastJson?.error || "Broadcast delivery could not be completed.",
            "error"
          );
          return;
        }
      }

      setNoticeTitle("");
      setNoticeBody("");
      showToast(
        broadcastChannel === "WHATSAPP"
          ? hasInAppAccess
            ? "Notice published to Student App and WhatsApp."
            : "Notice broadcast sent via WhatsApp."
          : "Notice published to Student App.",
        "success"
      );
      await fetchNotices();
      await fetchPreview();
    } finally {
      setPublishing(false);
    }
  };

  const activeBranches = branches.filter((b) => b.isActive);

  useRegisterMobileActions(
    {
      hideMobileSearch: true,
      menuItems: [
        {
          id: "whatsapp-hub",
          label: "WhatsApp Outreach",
          icon: MessageCircle,
          onClick: () => router.push("/whatsapp"),
        },
        {
          id: "student-requests",
          label: "Member Requests",
          icon: Inbox,
          onClick: () => router.push("/requests"),
        },
        {
          id: "refresh-notices",
          label: "Refresh Noticeboard",
          icon: RefreshCw,
          onClick: () => void fetchNotices(),
        },
      ],
    },
    [fetchNotices]
  );

  const desktopOverflowItems: PageHeaderOverflowItem[] = [
    {
      id: "whatsapp-hub",
      label: "WhatsApp Outreach",
      icon: MessageCircle,
      onClick: () => router.push("/whatsapp"),
    },
    {
      id: "student-requests",
      label: "Member Requests",
      icon: Inbox,
      onClick: () => router.push("/requests"),
    },
    {
      id: "refresh-notices",
      label: "Refresh Noticeboard",
      icon: RefreshCw,
      onClick: () => void fetchNotices(),
    },
  ];

  const handleApplyNoticeTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const tpl = commTemplates.find((t) => t.id === templateId);
    if (!tpl) return;
    setNoticeTitle((prev) => prev.trim() || tpl.name);
    setNoticeBody(
      interpolateCommunicationTemplate(tpl.bodies.en, {
        memberName: "Member",
        libraryName: libraryNameForTpl,
        wifiDetails: wifiDetailsForTpl || "Available at desk",
        portalLink: "/student/login",
      })
    );
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <div data-guide="notices-header">
        <PageHeader
          title="Notices & Broadcasts"
          subtitle="Send member portal notices and WhatsApp announcements."
          hideOnMobile
          overflowItems={desktopOverflowItems}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {canPublish && (
          <Section variant="card" className="lg:col-span-5 space-y-4">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-accent" />
              <h2 className="text-section font-semibold text-fg">
                Compose Announcement
              </h2>
            </div>

            <form onSubmit={handlePublish} className="space-y-3 text-secondary">
              {commTemplates.length > 0 && (
                <div>
                  <label className="block text-caption font-semibold text-fg-2 mb-1">
                    Insert Custom Template
                  </label>
                  <Dropdown
                    triggerVariant="field"
                    ariaLabel="Insert communication template"
                    fullWidth
                    placeholder="Choose a saved template..."
                    value={selectedTemplateId}
                    onChange={handleApplyNoticeTemplate}
                    options={commTemplates.map((t) => ({
                      value: t.id,
                      label: t.name,
                    }))}
                  />
                </div>
              )}
              <div>
                <label className="block text-caption font-semibold text-fg-2 mb-1">
                  Notice Title
                </label>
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
                <label className="block text-caption font-semibold text-fg-2 mb-1">
                  Message
                </label>
                <textarea
                  rows={4}
                  required
                  value={noticeBody}
                  onChange={(e) => setNoticeBody(e.target.value)}
                  placeholder="Share timing changes, holiday dates, or exam updates..."
                  className="w-full p-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-caption font-semibold text-fg-2 mb-1">
                    Category
                  </label>
                  <Dropdown
                    triggerVariant="field"
                    ariaLabel="Notice category"
                    fullWidth
                    value={noticeCategory}
                    onChange={(v) => setNoticeCategory(v as NonNullable<Notice["category"]>)}
                    options={[
                      { value: "GENERAL", label: "General" },
                      { value: "HOLIDAY", label: "Holiday" },
                      { value: "EXAM", label: "Exam Update" },
                      { value: "MAINTENANCE", label: "Maintenance" },
                    ]}
                  />
                </div>
                <div>
                  <label className="block text-caption font-semibold text-fg-2 mb-1">
                    Cohort Filter
                  </label>
                  <Dropdown
                    triggerVariant="field"
                    ariaLabel="Broadcast audience"
                    fullWidth
                    value={broadcastAudience}
                    onChange={(v) =>
                      setBroadcastAudience(v as typeof broadcastAudience)
                    }
                    options={[
                      { value: "ALL", label: "All Active Members" },
                      { value: "EXPIRING", label: "Expiring Soon" },
                      { value: "OVERDUE", label: "Overdue" },
                      { value: "DUES", label: "Pending Dues" },
                    ]}
                  />
                </div>
                {activeBranches.length > 1 && (
                  <div>
                    <label className="block text-caption font-semibold text-fg-2 mb-1">
                      Branch Scope
                    </label>
                    <Dropdown
                      triggerVariant="field"
                      ariaLabel="Branch audience"
                      fullWidth
                      value={audienceBranchId}
                      onChange={setAudienceBranchId}
                      options={[
                        { value: "ALL", label: "All Branches" },
                        ...activeBranches.map((b) => ({
                          value: b.id,
                          label: b.name,
                        })),
                      ]}
                    />
                  </div>
                )}
                {shifts.length > 0 && (
                  <div>
                    <label className="block text-caption font-semibold text-fg-2 mb-1">
                      Shift Scope
                    </label>
                    <Dropdown
                      triggerVariant="field"
                      ariaLabel="Shift audience"
                      fullWidth
                      value={audienceShiftId}
                      onChange={setAudienceShiftId}
                      options={[
                        { value: "ALL", label: "All Shifts" },
                        ...shifts.map((s) => ({ value: s.id, label: s.name })),
                      ]}
                    />
                  </div>
                )}
                <div className="sm:col-span-2">
                  <label className="block text-caption font-semibold text-fg-2 mb-1">
                    Delivery Channel
                  </label>
                  <Dropdown
                    triggerVariant="field"
                    ariaLabel="Delivery channel"
                    fullWidth
                    value={broadcastChannel}
                    onChange={(v) =>
                      setBroadcastChannel(v as typeof broadcastChannel)
                    }
                    options={[
                      {
                        value: "IN_APP",
                        label: hasInAppAccess
                          ? "In-App Noticeboard"
                          : "In-App Noticeboard (Scale / Portal add-on)",
                        disabled: !hasInAppAccess,
                      },
                      {
                        value: "WHATSAPP",
                        label: hasWhatsAppPack
                          ? hasInAppAccess
                            ? "In-App + WhatsApp"
                            : "WhatsApp Broadcast"
                          : "In-App + WhatsApp (WhatsApp Pack add-on)",
                        disabled: !hasWhatsAppPack,
                      },
                    ]}
                  />
                  {(!hasInAppAccess || !hasWhatsAppPack) && (
                    <p className="mt-1.5 text-caption text-fg-3">
                      {!hasInAppAccess && !hasWhatsAppPack
                        ? "Unlock In-App Noticeboard (Scale / Student Portal add-on) or WhatsApp broadcasts (WhatsApp Pack add-on)."
                        : !hasWhatsAppPack
                          ? "WhatsApp broadcasts require the WhatsApp Automation Pack add-on."
                          : "In-App Noticeboard requires Scale or the Public Student Portal add-on."}{" "}
                      {canManageSubscription && (
                        <Link
                          href="/subscription"
                          className="font-semibold text-accent hover:underline"
                        >
                          Manage plan
                        </Link>
                      )}
                    </p>
                  )}
                </div>
              </div>

              {preview && (
                <div
                  data-guide="notices-audience"
                  className="p-3 rounded-control bg-sunken border border-line text-caption text-fg-2 space-y-1 tabular-nums"
                >
                  <p>
                    Matched: <strong className="text-fg">{preview.totalMatched}</strong> | Eligible:{" "}
                    <strong className="text-ok">{preview.eligibleCount}</strong> | Opted out:{" "}
                    <strong className="text-warn">{preview.skippedNoConsentCount}</strong>
                  </p>
                  {preview.inQuietHoursNow && (
                    <p className="text-warn">
                      Quiet hours active right now (WhatsApp dispatches pause until morning; In-App stays live).
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void fetchPreview()}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh Audience</span>
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={
                    publishing ||
                    !hasAnyDeliveryChannel ||
                    !noticeTitle.trim() ||
                    !noticeBody.trim()
                  }
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {publishing
                      ? "Publishing..."
                      : broadcastChannel === "WHATSAPP" && !hasInAppAccess
                        ? "Send WhatsApp"
                        : "Publish to Portal"}
                  </span>
                </Button>
              </div>
            </form>
          </Section>
        )}

        <div className={canPublish ? "lg:col-span-7 space-y-3" : "lg:col-span-12 space-y-3"}>
          <div className="flex items-center justify-between">
            <h2 className="text-section font-semibold text-fg">
              Published Noticeboard
            </h2>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void fetchNotices()}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </Button>
          </div>

          {loading ? (
            <div className="space-y-2 animate-pulse">
              <div className="h-24 bg-sunken rounded-card" />
              <div className="h-24 bg-sunken rounded-card" />
            </div>
          ) : notices.length === 0 ? (
            <Section variant="card" className="text-center py-10 space-y-2">
              <p className="text-sm font-semibold text-fg">No notices published yet</p>
              <p className="text-caption text-fg-3">
                Publish a holiday notice, maintenance window, or exam schedule to alert active members.
              </p>
            </Section>
          ) : (
            <Section variant="list" className="divide-y divide-line overflow-hidden">
              {notices.map((notice) => (
                <div key={notice.id} className="p-4 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-fg">{notice.title}</p>
                      <p className="text-caption text-fg-3 tabular-nums">
                        {new Date(notice.createdAt).toLocaleString("en-IN")} | By{" "}
                        {notice.createdBy}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant={notice.category === "MAINTENANCE" ? "expiring" : "neutral"}>
                        {notice.category}
                      </Badge>
                      <span className="text-caption text-fg-3 tabular-nums">
                        {notice.readByStudentIds?.length || 0} read
                      </span>
                    </div>
                  </div>
                  <p className="text-secondary text-fg-2 whitespace-pre-line">
                    {notice.body}
                  </p>
                </div>
              ))}
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}
