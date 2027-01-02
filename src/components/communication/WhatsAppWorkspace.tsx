"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Megaphone,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { TableActionPill } from "@/components/ui/DataTable";
import { DismissibleBanner } from "@/components/ui/DismissibleBanner";
import { Drawer } from "@/components/ui/Drawer";
import { Dropdown } from "@/components/ui/Dropdown";
import { FilterChips } from "@/components/ui/FilterChips";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { RecordRow } from "@/components/ui/RecordRow";
import { Section } from "@/components/ui/Section";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { LocaleToggle } from "@/components/communication/LocaleToggle";
import {
  DEFAULT_COMMUNICATION_AUTOMATION,
  TEMPLATE_MERGE_VARIABLES,
  interpolateCommunicationTemplate,
  type CommunicationAutomationConfig,
  type CommunicationTemplate,
  type CommunicationTemplateCategory,
} from "@/lib/domain/communication";
import { formatPaise } from "@/lib/money";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import type { ActionQueueReason, CommunicationActionQueueItem } from "@/app/api/communication/route";
import type { NotificationLog } from "@/types";

type HubTab = "queue" | "templates" | "automations" | "logs";

interface OptedOutRow {
  studentId: string;
  fullName: string;
  studentCode: string;
  purpose: string;
  withdrawnAt: string;
}

interface CommunicationHubPayload {
  success: boolean;
  libraryName: string;
  upiId: string;
  wifiDetails: string;
  templates: CommunicationTemplate[];
  automation: CommunicationAutomationConfig;
  quietHours: {
    startHourIst: number;
    endHourIst: number;
    weeklyNonServiceCap: number;
    absentDaysTrigger: number | null;
  };
  gateway: {
    provider: string;
    whatsappConfigured: boolean;
    smsFallbackConfigured: boolean;
    webhookVerificationConfigured: boolean;
  };
  hasWhatsAppPack: boolean;
  hasStudentAppAccess: boolean;
  creditWalletPaise: number;
  monthlyApiSentCount?: number;
  monthlyUtilityQuota?: number;
  invalidPhoneStudents?: Array<{
    studentId: string;
    studentCode: string;
    fullName: string;
  }>;
  actionQueue: CommunicationActionQueueItem[];
  logs: Array<NotificationLog & { studentName?: string; studentCode?: string }>;
  optedOutStudents: OptedOutRow[];
  sentLast7Days: number;
  canManageConfig: boolean;
  canSendBroadcast: boolean;
}

const HUB_TABS: Array<{
  id: HubTab;
  label: string;
}> = [
  { id: "queue", label: "Outreach Queue" },
  { id: "templates", label: "Templates" },
  { id: "automations", label: "Automations" },
  { id: "logs", label: "Delivery Logs" },
];

const REASON_LABELS: Record<ActionQueueReason, string> = {
  OVERSTAYING: "Overstaying",
  OVERDUE: "Expired / Overdue",
  DUES: "Pending Dues",
  EXPIRING: "Expiring Soon",
};

const CATEGORY_LABELS: Record<CommunicationTemplateCategory, string> = {
  REMINDERS: "Reminders & Dues",
  WELCOME: "Welcome & Desk",
  ATTENDANCE: "Attendance & Overstay",
  ENQUIRIES: "Enquiries & Waitlist",
  NOTICES: "Notices & Holidays",
};

const TEMPLATE_LABEL_MAP: Record<string, string> = {
  PASS_EXPIRING: "Pass Expiring",
  DUES_REMINDER: "Dues Reminder",
  PAYMENT_RECEIPT: "Payment Receipt",
  OVERSTAY_ALERT: "Overstay Alert",
  GENERAL_REMINDER: "General Notice",
  OTP_LOGIN: "Login Code",
  NOTICE_PUBLISHED: "Noticeboard",
  PENDING_REJECTED: "Enrollment Declined",
  PENDING_EXPIRED: "Hold Expired",
};

function formatLogTemplateLabel(raw: string): string {
  const upper = raw.trim().toUpperCase();
  return TEMPLATE_LABEL_MAP[upper] || raw;
}

function formatLogChannelLabel(ch: NotificationLog["channel"]): string {
  if (ch === "WHATSAPP") return "WhatsApp";
  if (ch === "IN_APP") return "In-App";
  if (ch === "SMS") return "SMS";
  return "Push";
}

function formatLogStatusMeta(status: NotificationLog["status"]): {
  label: string;
  tone: "ok" | "warn" | "bad" | "neutral";
  badge: "active" | "expiring" | "overdue" | "neutral";
} {
  if (status === "DELIVERED") {
    return { label: "Delivered", tone: "ok", badge: "active" };
  }
  if (status === "SENT") {
    return { label: "Sent", tone: "ok", badge: "active" };
  }
  if (status === "FAILED") {
    return { label: "Failed", tone: "bad", badge: "overdue" };
  }
  if (status.startsWith("SKIPPED")) {
    return { label: "Skipped", tone: "warn", badge: "expiring" };
  }
  return { label: "Queued", tone: "neutral", badge: "neutral" };
}

function formatCompactLogTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function WhatsAppWorkspace() {
  const router = useRouter();
  const {
    sessionUser,
    isAuthReady,
    branches,
    currentBranchId,
    students,
    showToast,
  } = useStudySpace();

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";

  const [tab, setTab] = useState<HubTab>("templates");
  const hasInitializedTabRef = useRef(false);
  const [branchFilter, setBranchFilter] = useState<string>(
    currentBranchId !== "ALL" ? currentBranchId : "ALL"
  );
  const [data, setData] = useState<CommunicationHubPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Queue state
  const [reasonFilter, setReasonFilter] = useState<"ALL" | ActionQueueReason>("ALL");
  const [queueTemplateId, setQueueTemplateId] = useState<string>("AUTO");
  const [queueLocale, setQueueLocale] = useState<"AUTO" | "en" | "hi" | "mr">("AUTO");
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [bulkSending, setBulkSending] = useState(false);

  // Templates state
  const [categoryFilter, setCategoryFilter] = useState<
    "ALL" | CommunicationTemplateCategory
  >("ALL");
  const [templatePreviewLocale, setTemplatePreviewLocale] = useState<"en" | "hi" | "mr">("en");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCategory, setEditCategory] =
    useState<CommunicationTemplateCategory>("REMINDERS");
  const [editLocaleTab, setEditLocaleTab] = useState<"en" | "hi" | "mr">("en");
  const [editBodies, setEditBodies] = useState<{ en: string; hi: string; mr: string }>({
    en: "",
    hi: "",
    mr: "",
  });
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Automation form state
  const [autoDraft, setAutoDraft] = useState<CommunicationAutomationConfig>(
    DEFAULT_COMMUNICATION_AUTOMATION
  );
  const [quietDraft, setQuietDraft] = useState({
    startHourIst: 21,
    endHourIst: 7,
    weeklyNonServiceCap: 2,
  });
  const [savingAutomation, setSavingAutomation] = useState(false);

  // Logs filter state
  const [logChannelFilter, setLogChannelFilter] = useState<
    "ALL" | "WHATSAPP" | "IN_APP" | "SMS"
  >("ALL");
  const [logStatusFilter, setLogStatusFilter] = useState<
    "ALL" | "SENT_DELIVERED" | "FAILED" | "SKIPPED"
  >("ALL");
  const [selectedLog, setSelectedLog] = useState<
    (NotificationLog & { studentName?: string; studentCode?: string }) | null
  >(null);

  const loadHub = useCallback(async () => {
    if (!authReady || isPlatformAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (branchFilter !== "ALL") qs.set("branchId", branchFilter);
      const res = await fetch(
        `/api/communication${qs.toString() ? `?${qs.toString()}` : ""}`,
        { cache: "no-store" }
      );
      const json = (await res.json().catch(() => null)) as
        | (CommunicationHubPayload & { error?: string })
        | null;
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || `Failed to load WhatsApp hub (HTTP ${res.status})`);
      }
      setData(json);
      if (!hasInitializedTabRef.current) {
        hasInitializedTabRef.current = true;
        if (json.hasWhatsAppPack && json.gateway.whatsappConfigured) {
          setTab("queue");
        } else {
          setTab("templates");
        }
      }
      setAutoDraft(json.automation);
      setQuietDraft({
        startHourIst: json.quietHours.startHourIst,
        endHourIst: json.quietHours.endHourIst,
        weeklyNonServiceCap: json.quietHours.weeklyNonServiceCap,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load WhatsApp module.");
    } finally {
      setLoading(false);
    }
  }, [authReady, isPlatformAdmin, branchFilter]);

  useEffect(() => {
    void loadHub();
  }, [loadHub]);

  useRegisterMobileActions(
    {
      hideMobileSearch: true,
      menuItems: [
        ...(data?.canManageConfig
          ? [
              {
                id: "new-template",
                label: "New Template",
                icon: Plus,
                onClick: () => openTemplateEditor(),
              },
            ]
          : []),
        {
          id: "open-notices",
          label: "Notices & Broadcasts",
          icon: Megaphone,
          onClick: () => router.push("/notices"),
        },
        {
          id: "refresh-whatsapp",
          label: "Refresh",
          icon: RefreshCw,
          onClick: () => void loadHub(),
        },
      ],
    },
    [loadHub, data?.canManageConfig]
  );

  const filteredQueue = useMemo(() => {
    const list = data?.actionQueue || [];
    if (reasonFilter === "ALL") return list;
    return list.filter((item) => item.reason === reasonFilter);
  }, [data?.actionQueue, reasonFilter]);

  const filteredTemplates = useMemo(() => {
    const list = data?.templates || [];
    if (categoryFilter === "ALL") return list;
    return list.filter((t) => t.category === categoryFilter);
  }, [data?.templates, categoryFilter]);

  const filteredLogs = useMemo(() => {
    const list = data?.logs || [];
    return list.filter((log) => {
      if (logChannelFilter !== "ALL" && log.channel !== logChannelFilter) {
        return false;
      }
      if (logStatusFilter === "SENT_DELIVERED") {
        return log.status === "SENT" || log.status === "DELIVERED";
      }
      if (logStatusFilter === "FAILED") {
        return log.status === "FAILED";
      }
      if (logStatusFilter === "SKIPPED") {
        return log.status.startsWith("SKIPPED");
      }
      return true;
    });
  }, [data?.logs, logChannelFilter, logStatusFilter]);

  const openTemplateEditor = (tpl?: CommunicationTemplate) => {
    if (tpl) {
      setEditingTemplateId(tpl.id);
      setEditName(tpl.name);
      setEditDescription(tpl.description);
      setEditCategory(tpl.category);
      setEditBodies({ ...tpl.bodies });
    } else {
      setEditingTemplateId(null);
      setEditName("");
      setEditDescription("");
      setEditCategory("REMINDERS");
      setEditBodies({ en: "", hi: "", mr: "" });
    }
    setEditLocaleTab("en");
    setEditorOpen(true);
  };

  const insertMergeToken = (token: string) => {
    setEditBodies((prev) => ({
      ...prev,
      [editLocaleTab]: prev[editLocaleTab]
        ? `${prev[editLocaleTab]} ${token}`
        : token,
    }));
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim() || !editBodies.en.trim()) {
      showToast("Template name and English body are required.", "warning");
      return;
    }
    setSavingTemplate(true);
    try {
      const res = await fetch("/api/communication", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_TEMPLATE",
          template: {
            id: editingTemplateId || undefined,
            name: editName.trim(),
            description: editDescription.trim(),
            category: editCategory,
            purpose: "WHATSAPP_SERVICE",
            bodies: editBodies,
          },
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        showToast(json?.error || "Failed to save template.", "error");
        return;
      }
      showToast("Template saved cleanly.", "success");
      setEditorOpen(false);
      await loadHub();
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleResetOrDeleteTemplate = async (tpl: CommunicationTemplate) => {
    const action = tpl.isSystem ? "RESET_TEMPLATE" : "DELETE_TEMPLATE";
    const res = await fetch("/api/communication", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, templateId: tpl.id }),
    });
    const json = (await res.json().catch(() => null)) as {
      success?: boolean;
      error?: string;
    } | null;
    if (!res.ok || !json?.success) {
      showToast(json?.error || "Action failed.", "error");
      return;
    }
    showToast(
      tpl.isSystem ? "System template reset to default." : "Custom template deleted.",
      "success"
    );
    await loadHub();
  };

  const handleQueueSend = async (
    item: CommunicationActionQueueItem,
    channel: "WA_ME" | "WHATSAPP_API"
  ) => {
    const templates = data?.templates || [];
    const chosenTplId =
      queueTemplateId !== "AUTO" ? queueTemplateId : item.suggestedTemplateId;
    const chosenLoc =
      queueLocale !== "AUTO" ? queueLocale : item.preferredLocale || "en";
    const tpl = templates.find((t) => t.id === chosenTplId) || templates[0];

    // If local student phone is unmasked in client context, build synchronously for reliable popup opening
    if (channel === "WA_ME" && tpl && data) {
      const localStudent = students.find((s) => s.id === item.studentId);
      const hasDirectPhone = Boolean(
        localStudent?.phone && buildWhatsAppUrl(localStudent.phone, "test")
      );
      if (hasDirectPhone && localStudent) {
        const text = interpolateCommunicationTemplate(
          tpl.bodies[chosenLoc] || tpl.bodies.en,
          {
            memberName: item.fullName,
            libraryName: data.libraryName,
            seatCode: item.seatCode,
            shiftName: item.shiftName,
            dueAmount: formatPaise(item.balanceDuePaise),
            expiryDate: item.expiryDate || "",
            daysRemaining: String(Math.max(0, item.daysRemaining ?? 0)),
            upiId: data.upiId || "Available at desk",
            wifiDetails: data.wifiDetails || "Available at desk",
            portalLink: "/student/login",
          }
        );
        const directUrl = buildWhatsAppUrl(localStudent.phone, text);
        if (directUrl) {
          window.open(directUrl, "_blank", "noopener,noreferrer");
        }
      }
    }

    setSendingId(item.studentId);
    try {
      const res = await fetch("/api/communication/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentIds: [item.studentId],
          channel,
          templateId: chosenTplId,
          locale: chosenLoc,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        waUrl?: string | null;
        skippedConsentCount?: number;
      } | null;
      if (!res.ok || !json?.success) {
        showToast(json?.error || "Could not send reminder.", "error");
        return;
      }
      if (channel === "WA_ME" && json.waUrl) {
        const localStudent = students.find((s) => s.id === item.studentId);
        if (!localStudent?.phone || !buildWhatsAppUrl(localStudent.phone, "test")) {
          window.open(json.waUrl, "_blank", "noopener,noreferrer");
        }
      }
      if ((json.skippedConsentCount ?? 0) > 0) {
        showToast(`${item.fullName} has opted out of WhatsApp messages.`, "warning");
      } else {
        showToast(
          channel === "WHATSAPP_API"
            ? `Dispatched official WhatsApp message to ${item.fullName}.`
            : `Opened WhatsApp for ${item.fullName} and recorded log.`,
          "success"
        );
      }
      await loadHub();
    } finally {
      setSendingId(null);
    }
  };

  const handleBulkApiSend = async () => {
    const eligibleIds = filteredQueue
      .filter((i) => !i.optedOutService && i.hasPhone)
      .map((i) => i.studentId);
    if (eligibleIds.length === 0) {
      showToast("No eligible opted-in members with valid numbers in this view.", "warning");
      return;
    }
    setBulkSending(true);
    try {
      const res = await fetch("/api/communication/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentIds: eligibleIds,
          channel: "WHATSAPP_API",
          templateId: queueTemplateId !== "AUTO" ? queueTemplateId : undefined,
          locale: queueLocale !== "AUTO" ? queueLocale : undefined,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        sentCount?: number;
        skippedConsentCount?: number;
        skippedQuietOrCapCount?: number;
      } | null;
      if (!res.ok || !json?.success) {
        showToast(json?.error || "Bulk dispatch failed.", "error");
        return;
      }
      showToast(
        `Sent ${json.sentCount ?? 0} message(s). Skipped: ${(json.skippedConsentCount ?? 0) + (json.skippedQuietOrCapCount ?? 0)}.`,
        "success"
      );
      await loadHub();
    } finally {
      setBulkSending(false);
    }
  };

  const handleSaveAutomations = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAutomation(true);
    try {
      const res = await fetch("/api/communication", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_AUTOMATION",
          automation: autoDraft,
          quietHours: quietDraft,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        showToast(json?.error || "Could not save automation settings.", "error");
        return;
      }
      showToast("Automation rules and quiet hours updated.", "success");
      await loadHub();
    } finally {
      setSavingAutomation(false);
    }
  };

  const toggleLeadDay = (day: number) => {
    setAutoDraft((prev) => {
      const exists = prev.expiryLeadDays.includes(day);
      const next = exists
        ? prev.expiryLeadDays.filter((d) => d !== day)
        : [...prev.expiryLeadDays, day].sort((a, b) => b - a);
      return {
        ...prev,
        expiryLeadDays: next.length > 0 ? next : [3],
      };
    });
  };

  if (!authReady) {
    return (
      <div data-testid="loading-skeleton" aria-busy="true" className="space-y-4 animate-pulse">
        <div className="h-8 w-48 rounded-control bg-sunken" />
        <div className="h-24 rounded-card bg-sunken" />
        <div className="h-64 rounded-card bg-sunken" />
      </div>
    );
  }

  if (isPlatformAdmin) {
    return (
      <AccessRestrictedCard
        title="Access Restricted"
        description="WhatsApp messaging belongs to individual library workspaces."
        backHref="/settings"
        backLabel="Open Settings"
      />
    );
  }

  const activeBranches = branches.filter((b) => b.isActive);
  const canManageConfig = data?.canManageConfig ?? false;
  const templatesList = data?.templates || [];
  const isCloudApiMode = Boolean(
    data?.hasWhatsAppPack && data?.gateway.whatsappConfigured
  );
  const effectiveTab: HubTab =
    !isCloudApiMode && (tab === "queue" || tab === "automations")
      ? "templates"
      : tab;
  const visibleTabs = useMemo(
    () =>
      isCloudApiMode
        ? HUB_TABS
        : HUB_TABS.filter((t) => t.id === "templates" || t.id === "logs"),
    [isCloudApiMode]
  );

  const desktopOverflowItems: PageHeaderOverflowItem[] = [
    {
      id: "open-notices",
      label: "Notices & Broadcasts",
      icon: Megaphone,
      onClick: () => router.push("/notices"),
    },
    {
      id: "refresh-whatsapp",
      label: "Refresh",
      icon: RefreshCw,
      onClick: () => void loadHub(),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-5 max-w-full overflow-x-hidden">
      <PageHeader
        title="WhatsApp"
        subtitle={
          isCloudApiMode
            ? "Automated campaigns, multi-language templates, and delivery history."
            : "Multi-language templates and delivery logs. Tap the WhatsApp icon on any member row for quick wa.me outreach."
        }
        hideOnMobile
        overflowItems={desktopOverflowItems}
        actions={
          canManageConfig ? (
            <Button
              type="button"
              variant="primary"
              onClick={() => openTemplateEditor()}
            >
              <Plus className="w-4 h-4" />
              <span>New Template</span>
            </Button>
          ) : undefined
        }
      />

      {/* Layer 1: Calm Hairline SummaryStrip (desktop lg+ only; hidden on mobile/tablet) */}
      <SummaryStrip
        className="hidden lg:block"
        mainLabel={isCloudApiMode ? "Needs outreach" : "Templates"}
        mainValue={
          isCloudApiMode
            ? data
              ? data.actionQueue.length
              : "—"
            : data
              ? templatesList.length
              : "—"
        }
        secondary={
          isCloudApiMode
            ? [
                { label: "sent (7d)", value: data?.sentLast7Days ?? 0 },
                {
                  label: "quota",
                  value: `${data?.monthlyApiSentCount ?? 0}/${data?.monthlyUtilityQuota ?? 1000}`,
                },
              ]
            : [
                { label: "sent (7d)", value: data?.sentLast7Days ?? 0 },
                {
                  label: "opted out",
                  value: data?.optedOutStudents.length ?? 0,
                  tone: (data?.optedOutStudents.length ?? 0) > 0 ? "warn" : "default",
                },
              ]
        }
        desktopItems={
          isCloudApiMode
            ? [
                {
                  label: "Needs Outreach",
                  value: data ? data.actionQueue.length : "—",
                  tone: (data?.actionQueue.length ?? 0) > 0 ? "warn" : "ok",
                },
                { label: "Sent (7 days)", value: data ? data.sentLast7Days : "—" },
                { label: "Templates", value: data ? templatesList.length : "—" },
                {
                  label: "Monthly Quota",
                  value: `${data?.monthlyApiSentCount ?? 0} / ${data?.monthlyUtilityQuota ?? 1000}`,
                  tone: "ok",
                },
              ]
            : [
                { label: "Templates", value: data ? templatesList.length : "—" },
                { label: "Sent (7 days)", value: data ? data.sentLast7Days : "—" },
                {
                  label: "Opted Out",
                  value: data ? data.optedOutStudents.length : "—",
                  tone: (data?.optedOutStudents.length ?? 0) > 0 ? "warn" : "default",
                },
                { label: "Delivery Mode", value: "wa.me Mode" },
              ]
        }
        breakdownTitle="WhatsApp Channel Summary"
        breakdownRows={[
          { label: "Mode", value: isCloudApiMode ? "Official Cloud API" : "wa.me Quick Links" },
          { label: "Active Templates", value: templatesList.length },
          { label: "Sent (Last 7 Days)", value: data?.sentLast7Days ?? 0 },
          { label: "DPDP Opt-Outs", value: data?.optedOutStudents.length ?? 0 },
        ]}
      />

      {(data?.invalidPhoneStudents?.length ?? 0) > 0 && (
        <DismissibleBanner
          tone="warn"
          storageKey={`dismiss_invalid_wa_phones_${data!.invalidPhoneStudents!.length}`}
          dismissLabel="Dismiss missing mobile number notice"
          action={
            <Link href="/students" className="font-semibold text-accent hover:underline">
              Fix in Members
            </Link>
          }
        >
          <span>
            <strong className="tabular-nums">
              {data!.invalidPhoneStudents!.length} active member(s)
            </strong>{" "}
            missing a valid 10-digit WhatsApp number:{" "}
            {data!.invalidPhoneStudents!.slice(0, 3).map((s, idx) => (
              <React.Fragment key={s.studentId}>
                {idx > 0 ? ", " : ""}
                <Link
                  href={`/students/${encodeURIComponent(s.studentId)}`}
                  className="font-semibold text-accent hover:underline"
                >
                  {s.fullName}
                </Link>
              </React.Fragment>
            ))}
            {data!.invalidPhoneStudents!.length > 3
              ? ` (+${data!.invalidPhoneStudents!.length - 3} more)`
              : ""}
          </span>
        </DismissibleBanner>
      )}

      {error && (
        <div
          role="alert"
          className="py-2 flex items-center justify-between gap-3 text-secondary text-bad"
        >
          <span>{error}</span>
          <Button variant="link" size="sm" onClick={() => void loadHub()}>
            Retry
          </Button>
        </div>
      )}

      {/* Canonical Underline Tabs + Optional Branch Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line">
        <SegmentedControl<HubTab>
          variant="underline"
          ariaLabel="WhatsApp hub sections"
          value={effectiveTab}
          onChange={setTab}
          options={visibleTabs.map((t) => ({
            value: t.id,
            label: t.label,
            count:
              t.id === "templates"
                ? templatesList.length
                : t.id === "logs"
                  ? data?.logs.length
                  : t.id === "queue"
                    ? data?.actionQueue.length
                    : undefined,
          }))}
        />

        {activeBranches.length > 1 && (
          <div className="pb-1.5 shrink-0">
            <Dropdown
              triggerVariant="field"
              size="sm"
              ariaLabel="Branch filter"
              value={branchFilter}
              onChange={setBranchFilter}
              options={[
                { value: "ALL", label: "All Branches" },
                ...activeBranches.map((b) => ({ value: b.id, label: b.name })),
              ]}
            />
          </div>
        )}
      </div>

      {/* TAB 1: OUTREACH QUEUE (Cloud API mode only) */}
      {isCloudApiMode && effectiveTab === "queue" && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <FilterChips<"ALL" | ActionQueueReason>
              ariaLabel="Filter outreach queue"
              value={reasonFilter}
              onChange={setReasonFilter}
              options={[
                { value: "ALL", label: "All Actionable", count: data?.actionQueue.length ?? 0 },
                { value: "DUES", label: "Pending Dues" },
                { value: "EXPIRING", label: "Expiring Soon" },
                { value: "OVERDUE", label: "Expired" },
                { value: "OVERSTAYING", label: "Overstaying" },
              ]}
            />

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Dropdown
                triggerVariant="field"
                size="sm"
                ariaLabel="Template override"
                value={queueTemplateId}
                onChange={setQueueTemplateId}
                options={[
                  { value: "AUTO", label: "Auto-pick template" },
                  ...templatesList.map((t) => ({
                    value: t.id,
                    label: t.name,
                  })),
                ]}
              />
              <Dropdown
                triggerVariant="field"
                size="sm"
                ariaLabel="Language preference"
                value={queueLocale}
                onChange={(v) => setQueueLocale(v as typeof queueLocale)}
                options={[
                  { value: "AUTO", label: "Member Language" },
                  { value: "en", label: "English" },
                  { value: "hi", label: "Hindi" },
                  { value: "mr", label: "Marathi" },
                ]}
              />
              {data?.hasWhatsAppPack && data?.gateway.whatsappConfigured && filteredQueue.length > 0 && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={bulkSending}
                  onClick={() => void handleBulkApiSend()}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{bulkSending ? "Dispatching..." : `Send All (${filteredQueue.length})`}</span>
                </Button>
              )}
            </div>
          </div>

          {loading && !data ? (
            <div className="space-y-2 animate-pulse">
              <div className="h-16 bg-sunken rounded-card" />
              <div className="h-16 bg-sunken rounded-card" />
            </div>
          ) : filteredQueue.length === 0 ? (
            <Section variant="card" className="text-center py-10 space-y-2">
              <CheckCircle2 className="w-8 h-8 text-ok mx-auto" />
              <p className="text-sm font-semibold text-fg">All caught up</p>
              <p className="text-caption text-fg-3">
                No members match this outreach filter right now.
              </p>
            </Section>
          ) : (
            <Section variant="list" className="divide-y divide-line overflow-hidden">
              {filteredQueue.map((item) => (
                <div
                  key={item.studentId}
                  className="p-3.5 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/students/${encodeURIComponent(item.studentId)}`}
                        className="text-sm font-semibold text-fg hover:text-accent hover:underline truncate"
                      >
                        {item.fullName}
                      </Link>
                      <span className="font-mono text-caption text-fg-3">
                        {item.studentCode}
                      </span>
                      <Badge
                        variant={
                          item.reason === "OVERSTAYING" ||
                          item.reason === "OVERDUE" ||
                          item.reason === "DUES"
                            ? "overdue"
                            : "expiring"
                        }
                      >
                        {REASON_LABELS[item.reason]}
                      </Badge>
                      {item.optedOutService && (
                        <Badge variant="neutral">Opted out</Badge>
                      )}
                    </div>
                    <p className="text-caption text-fg-3 tabular-nums">
                      {item.seatCode} | {item.shiftName}
                      {item.balanceDuePaise > 0 ? ` | Due ${formatPaise(item.balanceDuePaise)}` : ""}
                      {item.expiryDate ? ` | Ends ${item.expiryDate}` : ""}
                      {item.maskedPhone ? ` | ${item.maskedPhone}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {data?.hasWhatsAppPack && data?.gateway.whatsappConfigured && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={
                          sendingId === item.studentId ||
                          item.optedOutService ||
                          !item.hasPhone
                        }
                        onClick={() => void handleQueueSend(item, "WHATSAPP_API")}
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>API Send</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={
                        sendingId === item.studentId ||
                        item.optedOutService ||
                        !item.hasPhone
                      }
                      onClick={() => void handleQueueSend(item, "WA_ME")}
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>
                        {sendingId === item.studentId ? "Opening..." : "WhatsApp"}
                      </span>
                    </Button>
                  </div>
                </div>
              ))}
            </Section>
          )}
        </div>
      )}

      {/* TAB 2: TEMPLATES */}
      {effectiveTab === "templates" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <FilterChips<"ALL" | CommunicationTemplateCategory>
              ariaLabel="Filter templates by category"
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={[
                { value: "ALL", label: "All Categories", count: templatesList.length },
                { value: "REMINDERS", label: CATEGORY_LABELS.REMINDERS },
                { value: "WELCOME", label: CATEGORY_LABELS.WELCOME },
                { value: "ATTENDANCE", label: CATEGORY_LABELS.ATTENDANCE },
                { value: "NOTICES", label: CATEGORY_LABELS.NOTICES },
              ]}
            />

            <div className="shrink-0">
              <LocaleToggle
                value={templatePreviewLocale}
                onChange={setTemplatePreviewLocale}
                ariaLabel="Template preview language"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:gap-4">
            {filteredTemplates.map((tpl) => {
              const rawBody = tpl.bodies[templatePreviewLocale] || tpl.bodies.en;
              const portalLink =
                typeof window !== "undefined" && window.location?.origin
                  ? `${window.location.origin}/student/login`
                  : "/student/login";
              const samplePreview = interpolateCommunicationTemplate(rawBody, {
                memberName: "Aarav Sharma",
                libraryName: data?.libraryName || "Apex Study Library",
                seatCode: "S-012",
                shiftName: "Morning Shift",
                dueAmount: "₹1,200.00",
                expiryDate: "2027-01-10",
                daysRemaining: "3",
                upiId: data?.upiId || "apex@upi",
                wifiDetails: data?.wifiDetails || "ApexStudy5G",
                portalLink,
              });

              return (
                <Section key={tpl.id} variant="card" className="flex flex-col justify-between gap-3">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-fg truncate">
                          {tpl.name}
                        </p>
                        <p className="text-caption text-fg-3">
                          {tpl.description}
                        </p>
                      </div>
                      <Badge variant={tpl.isSystem ? "neutral" : "active"}>
                        {tpl.isSystem ? "Default + API" : "Custom"}
                      </Badge>
                    </div>

                    <div className="rounded-control bg-sunken/70 border border-line p-3 text-caption text-fg-2 whitespace-pre-line font-normal">
                      {samplePreview}
                    </div>
                  </div>

                  {canManageConfig && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
                      <span className="text-overline uppercase tracking-wider text-fg-3 font-semibold">
                        {CATEGORY_LABELS[tpl.category]}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openTemplateEditor(tpl)}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => void handleResetOrDeleteTemplate(tpl)}
                          aria-label={tpl.isSystem ? `Reset ${tpl.name}` : `Delete ${tpl.name}`}
                        >
                          {tpl.isSystem ? (
                            <RotateCcw className="w-3.5 h-3.5" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5 text-bad" />
                          )}
                        </Button>
                      </div>
                    </div>
                  )}
                </Section>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: AUTOMATIONS (Cloud API mode only) */}
      {isCloudApiMode && effectiveTab === "automations" && (
        <form onSubmit={handleSaveAutomations} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Section variant="card" className="lg:col-span-7 space-y-4">
            <div>
              <h2 className="text-section font-semibold text-fg">
                Lifecycle & Event Automations
              </h2>
              <p className="text-caption text-fg-3">
                Govern scheduled reminders and instant notifications. Background WhatsApp Cloud API delivery runs when WhatsApp Automation Pack is active.
              </p>
            </div>

            <div className="divide-y divide-line border border-line rounded-control overflow-hidden">
              {(
                [
                  {
                    key: "autoExpiryReminders",
                    title: "Pass Expiring Reminders",
                    desc: "Notify members automatically before their pass expires.",
                  },
                  {
                    key: "autoDuesReminders",
                    title: "Pending Dues Follow-up",
                    desc: "Send balance recovery reminders for unpaid partial dues.",
                  },
                  {
                    key: "autoReceiptOnPayment",
                    title: "Instant Payment Receipt",
                    desc: "Deliver digital fee receipt immediately on payment capture.",
                  },
                  {
                    key: "autoWelcomeOnApproval",
                    title: "Enrollment Welcome & Portal Link",
                    desc: "Share seat confirmation, Wi-Fi details, and Student App login on approval.",
                  },
                  {
                    key: "autoOverstayAlerts",
                    title: "Shift Overstay Alerts",
                    desc: "Nudge checked-in members who remain past shift hours.",
                  },
                  {
                    key: "guardianCcForMinors",
                    title: "Guardian CC for Minors",
                    desc: "Copy verified guardians on expiry and dues notices for minor members.",
                  },
                  {
                    key: "smsFallbackOnOtpFailure",
                    title: "SMS Fallback for Login OTP",
                    desc: "Automatically fall back to MSG91 SMS if WhatsApp OTP fails.",
                  },
                ] as const
              ).map((rule) => {
                const checked = Boolean(autoDraft[rule.key]);
                return (
                  <label
                    key={rule.key}
                    className="flex items-center justify-between gap-4 p-3.5 bg-surface cursor-pointer hover:bg-sunken/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-fg">{rule.title}</p>
                      <p className="text-caption text-fg-3">{rule.desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!canManageConfig}
                      onChange={(e) =>
                        setAutoDraft((prev) => ({
                          ...prev,
                          [rule.key]: e.target.checked,
                        }))
                      }
                      className="w-5 h-5 accent-accent rounded-seat-sm shrink-0"
                    />
                  </label>
                );
              })}
            </div>

            {autoDraft.autoExpiryReminders && (
              <div className="p-3.5 rounded-control bg-sunken/60 border border-line space-y-2">
                <p className="text-caption font-semibold text-fg-2">
                  Send Expiry Reminder Days Before Expiry
                </p>
                <div className="flex flex-wrap gap-2">
                  {[7, 3, 1, 0].map((day) => {
                    const active = autoDraft.expiryLeadDays.includes(day);
                    return (
                      <Button
                        key={day}
                        type="button"
                        variant={active ? "primary" : "secondary"}
                        size="sm"
                        disabled={!canManageConfig}
                        onClick={() => toggleLeadDay(day)}
                        className="!rounded-tag !text-caption font-semibold"
                      >
                        {day === 0 ? "Expiry day" : `${day} day${day === 1 ? "" : "s"} before`}
                      </Button>
                    );
                  })}
                </div>
              </div>
            )}
          </Section>

          <div className="lg:col-span-5 space-y-4">
            <Section variant="card" className="space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-accent" />
                <h2 className="text-section font-semibold text-fg">
                  Quiet Hours & Guardrails
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-caption font-semibold text-fg-2 mb-1">
                    Quiet Start (IST Hr)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    disabled={!canManageConfig}
                    value={quietDraft.startHourIst}
                    onChange={(e) =>
                      setQuietDraft((p) => ({
                        ...p,
                        startHourIst: Number(e.target.value),
                      }))
                    }
                    className="w-full h-11 lg:h-9 rounded-control border border-line bg-page px-3 text-base sm:text-sm text-fg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-caption font-semibold text-fg-2 mb-1">
                    Quiet End (IST Hr)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    disabled={!canManageConfig}
                    value={quietDraft.endHourIst}
                    onChange={(e) =>
                      setQuietDraft((p) => ({
                        ...p,
                        endHourIst: Number(e.target.value),
                      }))
                    }
                    className="w-full h-11 lg:h-9 rounded-control border border-line bg-page px-3 text-base sm:text-sm text-fg tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-caption font-semibold text-fg-2 mb-1">
                  Weekly Promotional Cap per Member
                </label>
                <input
                  type="number"
                  min={1}
                  max={14}
                  disabled={!canManageConfig}
                  value={quietDraft.weeklyNonServiceCap}
                  onChange={(e) =>
                    setQuietDraft((p) => ({
                      ...p,
                      weeklyNonServiceCap: Number(e.target.value),
                    }))
                  }
                  className="w-full h-11 lg:h-9 rounded-control border border-line bg-page px-3 text-base sm:text-sm text-fg tabular-nums"
                />
              </div>

              <div className="p-3 rounded-control bg-sunken border border-line space-y-1.5 text-caption">
                <div className="flex items-center justify-between">
                  <span className="text-fg-2">Meta Cloud API</span>
                  <Badge variant={data?.gateway.whatsappConfigured ? "active" : "neutral"}>
                    {data?.gateway.whatsappConfigured ? "Configured" : "Not configured"}
                  </Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-fg-2">MSG91 SMS Fallback</span>
                  <Badge variant={data?.gateway.smsFallbackConfigured ? "active" : "neutral"}>
                    {data?.gateway.smsFallbackConfigured ? "Ready" : "Off"}
                  </Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-fg-2">DPDP Opt-outs</span>
                  <span className="font-semibold text-fg tabular-nums">
                    {data?.optedOutStudents.length ?? 0} member(s)
                  </span>
                </div>
              </div>

              {canManageConfig && (
                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  disabled={savingAutomation}
                >
                  <span>{savingAutomation ? "Saving..." : "Save Automation Rules"}</span>
                </Button>
              )}
            </Section>

            {(data?.optedOutStudents.length ?? 0) > 0 && (
              <Section variant="card" className="space-y-2">
                <h3 className="text-sm font-semibold text-fg">
                  Recent Opt-Outs (STOP)
                </h3>
                <div className="divide-y divide-line text-caption">
                  {data!.optedOutStudents.slice(0, 6).map((opt) => (
                    <div
                      key={`${opt.studentId}-${opt.purpose}`}
                      className="py-2 flex items-center justify-between gap-2"
                    >
                      <span className="font-medium text-fg truncate">
                        {opt.fullName} ({opt.studentCode})
                      </span>
                      <span className="text-fg-3 tabular-nums shrink-0">
                        {opt.withdrawnAt.slice(0, 10)}
                      </span>
                    </div>
                  ))}
                </div>
              </Section>
            )}
          </div>
        </form>
      )}

      {/* TAB 4: DELIVERY LOGS */}
      {effectiveTab === "logs" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <FilterChips<"ALL" | "SENT_DELIVERED" | "FAILED" | "SKIPPED">
              ariaLabel="Filter delivery status"
              value={logStatusFilter}
              onChange={setLogStatusFilter}
              options={[
                { value: "ALL", label: "All Statuses" },
                { value: "SENT_DELIVERED", label: "Sent / Delivered" },
                { value: "FAILED", label: "Failed" },
                { value: "SKIPPED", label: "Skipped" },
              ]}
            />

            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
              <Dropdown
                triggerVariant="field"
                size="sm"
                ariaLabel="Filter channel"
                value={logChannelFilter}
                onChange={(v) => setLogChannelFilter(v as typeof logChannelFilter)}
                options={[
                  { value: "ALL", label: "All Channels" },
                  { value: "WHATSAPP", label: "WhatsApp" },
                  { value: "IN_APP", label: "In-App" },
                  { value: "SMS", label: "SMS" },
                ]}
              />
              <span className="text-caption text-fg-3 tabular-nums whitespace-nowrap">
                {filteredLogs.length} {filteredLogs.length === 1 ? "entry" : "entries"}
              </span>
            </div>
          </div>

          {filteredLogs.length === 0 ? (
            <Section variant="card" className="text-center py-10 space-y-2">
              <p className="text-sm font-semibold text-fg">No delivery logs yet</p>
              <p className="text-caption text-fg-3">
                Messages sent from Members, Outreach Queue, or Automations appear here.
              </p>
            </Section>
          ) : (
            <>
              {/* Mobile (< lg): Compact scannable RecordRow list */}
              <Section variant="list" className="lg:hidden divide-y divide-line overflow-hidden">
                {filteredLogs.map((log, idx) => {
                  const statusMeta = formatLogStatusMeta(log.status);
                  const tplLabel = formatLogTemplateLabel(log.template);
                  const chLabel = formatLogChannelLabel(log.channel);
                  const timeLabel = formatCompactLogTime(log.sentAt);
                  return (
                    <RecordRow
                      key={log.id}
                      showDivider={idx > 0}
                      title={log.studentName || "Member"}
                      status={{ tone: statusMeta.tone, label: statusMeta.label }}
                      context={[
                        tplLabel,
                        chLabel,
                        timeLabel,
                        log.status === "FAILED" ? "Tap for reason" : null,
                      ]}
                      keyMetric=""
                      onPress={() => setSelectedLog(log)}
                    />
                  );
                })}
              </Section>

              {/* Desktop (lg+): Clean tabular audit ledger */}
              <div className="hidden lg:block overflow-x-auto bg-surface border border-line rounded-card">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="h-10 bg-page text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 border-b border-line">
                      <th className="py-2 px-4">Member</th>
                      <th className="py-2 px-4">Message</th>
                      <th className="py-2 px-4">Channel</th>
                      <th className="py-2 px-4">Status</th>
                      <th className="py-2 px-4">Sent At</th>
                      <th className="py-2 px-4 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredLogs.map((log) => {
                      const statusMeta = formatLogStatusMeta(log.status);
                      const tplLabel = formatLogTemplateLabel(log.template);
                      const chLabel = formatLogChannelLabel(log.channel);
                      const timeLabel = formatCompactLogTime(log.sentAt);
                      return (
                        <tr
                          key={log.id}
                          onClick={() => setSelectedLog(log)}
                          className="hover:bg-sunken/40 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-4">
                            <p className="font-semibold text-fg truncate max-w-[180px]">
                              {log.studentName || "Member"}
                            </p>
                            <p className="text-caption text-fg-3 tabular-nums">
                              {log.recipientPhoneMasked}
                            </p>
                          </td>
                          <td className="py-2.5 px-4">
                            <p className="font-medium text-fg truncate max-w-[260px]">
                              {tplLabel}
                            </p>
                            {log.errorReason && (
                              <p className="text-caption text-bad truncate max-w-[260px]">
                                {log.errorReason}
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <Badge variant="neutral">{chLabel}</Badge>
                          </td>
                          <td className="py-2.5 px-4">
                            <Badge variant={statusMeta.badge} dot>
                              {statusMeta.label}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-4 text-caption text-fg-2 tabular-nums whitespace-nowrap">
                            {timeLabel}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <TableActionPill
                              label="View"
                              showChevron
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedLog(log);
                              }}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Delivery Log Details Drawer */}
      <Drawer
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={selectedLog?.studentName || "Message Details"}
        subtitle={
          selectedLog
            ? `${formatLogTemplateLabel(selectedLog.template)} | ${formatLogChannelLabel(selectedLog.channel)}`
            : undefined
        }
        width="max-w-[440px]"
        mobileMode="sheet"
        footer={
          selectedLog ? (
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setSelectedLog(null)}
              >
                Close
              </Button>
              {selectedLog.studentId && (
                <Link
                  href={`/students/${encodeURIComponent(selectedLog.studentId)}`}
                  className="inline-flex items-center justify-center gap-2 min-h-10 px-4 rounded-control bg-accent hover:bg-accent-hover text-on-accent text-secondary font-semibold transition-colors"
                >
                  <span>Open Profile</span>
                </Link>
              )}
            </div>
          ) : undefined
        }
      >
        {selectedLog && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant={formatLogStatusMeta(selectedLog.status).badge} dot>
                {formatLogStatusMeta(selectedLog.status).label}
              </Badge>
              <span className="text-caption text-fg-3 tabular-nums">
                {new Date(selectedLog.sentAt).toLocaleString("en-IN")}
              </span>
            </div>

            {selectedLog.errorReason && (
              <div className="p-3 rounded-control bg-bad-tint/40 border border-bad/30 text-caption text-bad">
                {selectedLog.errorReason}
              </div>
            )}

            <div>
              <p className="text-overline uppercase tracking-wider font-semibold text-fg-3 mb-1.5">
                Message Content
              </p>
              <div className="rounded-control bg-sunken/70 border border-line p-3.5 text-secondary text-fg whitespace-pre-line">
                {selectedLog.body}
              </div>
            </div>

            <div className="divide-y divide-line border-t border-b border-line text-caption">
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-fg-3">Recipient</span>
                <span className="font-medium text-fg tabular-nums">
                  {selectedLog.recipientPhoneMasked}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-fg-3">Language</span>
                <span className="font-medium text-fg uppercase">
                  {selectedLog.locale}
                </span>
              </div>
              {selectedLog.readAt && (
                <div className="py-2 flex items-center justify-between gap-2">
                  <span className="text-fg-3">Read At</span>
                  <span className="font-medium text-fg tabular-nums">
                    {new Date(selectedLog.readAt).toLocaleString("en-IN")}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Template Editor Drawer */}
      <Drawer
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingTemplateId ? "Edit Template" : "Create Quick-Send Template"}
        subtitle="Powers both In-App Notices and wa.me Quick Send across English, Hindi, and Marathi."
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setEditorOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="comm-template-form"
              variant="primary"
              disabled={savingTemplate}
            >
              <span>{savingTemplate ? "Saving..." : "Save Template"}</span>
            </Button>
          </div>
        }
      >
        <form id="comm-template-form" onSubmit={handleSaveTemplate} className="space-y-4">
          <div>
            <label className="block text-caption font-semibold text-fg-2 mb-1">
              Template Name
            </label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="e.g. Exam Week Silence Notice"
              className="w-full h-11 lg:h-9 rounded-control border border-line bg-page px-3 text-base sm:text-sm text-fg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-caption font-semibold text-fg-2 mb-1">
                Category
              </label>
              <Dropdown
                triggerVariant="field"
                fullWidth
                ariaLabel="Template category"
                value={editCategory}
                onChange={(v) => setEditCategory(v as CommunicationTemplateCategory)}
                options={[
                  { value: "REMINDERS", label: "Reminders & Dues" },
                  { value: "WELCOME", label: "Welcome & Desk" },
                  { value: "ATTENDANCE", label: "Attendance & Overstay" },
                  { value: "ENQUIRIES", label: "Enquiries & Waitlist" },
                  { value: "NOTICES", label: "Notices & Holidays" },
                ]}
              />
            </div>
            <div>
              <label className="block text-caption font-semibold text-fg-2 mb-1">
                Short Description
              </label>
              <input
                type="text"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="When should staff use this?"
                className="w-full h-11 lg:h-9 rounded-control border border-line bg-page px-3 text-base sm:text-sm text-fg"
              />
            </div>
          </div>

          <div>
            <p className="text-caption font-semibold text-fg-2 mb-1.5">
              Insert Dynamic Placeholder
            </p>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATE_MERGE_VARIABLES.map((v) => (
                <Button
                  key={v.token}
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => insertMergeToken(v.token)}
                  className="!min-h-0 !px-2 !py-1 !rounded-tag bg-sunken !text-overline font-mono"
                >
                  + {v.label}
                </Button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="text-caption font-semibold text-fg-2">
                Message Body ({editLocaleTab.toUpperCase()})
              </label>
              <LocaleToggle
                value={editLocaleTab}
                onChange={setEditLocaleTab}
                ariaLabel="Template editor language"
              />
            </div>
            <textarea
              rows={6}
              value={editBodies[editLocaleTab]}
              onChange={(e) =>
                setEditBodies((prev) => ({
                  ...prev,
                  [editLocaleTab]: e.target.value,
                }))
              }
              placeholder="Write clean text without emojis..."
              className="w-full rounded-control border border-line bg-page p-3 text-base sm:text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </form>
      </Drawer>
    </div>
  );
}
