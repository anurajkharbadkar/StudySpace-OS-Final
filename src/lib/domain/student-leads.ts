import type {
  Branch,
  LeadActivity,
  LeadMessageTemplate,
  LeadPlaybookToggles,
  LeadPriority,
  LeadStageConfig,
  LeadTask,
  LeadTaskKind,
  LeadsConfig,
  Student,
  StudentLead,
  StudySpaceDatabase,
  Tenant,
  User,
} from "@/types";
import { normalizeIndianPhone } from "@/lib/domain/bulk-import";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { getTenantExtensionMeta, setTenantExtensionMeta } from "@/lib/domain/tenant-meta";
import { pruneExpiredHolds } from "@/lib/domain/seat-holds";

const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

export const DEFAULT_LEAD_STAGES: LeadStageConfig[] = [
  { id: "new", label: "New", colorTone: "accent", order: 1, enabled: true, isTerminal: null },
  { id: "contacted", label: "Contacted", colorTone: "neutral", order: 2, enabled: true, isTerminal: null },
  { id: "visit_booked", label: "Visit Booked", colorTone: "warn", order: 3, enabled: true, isTerminal: null },
  { id: "visited", label: "Visited", colorTone: "accent", order: 4, enabled: true, isTerminal: null },
  { id: "follow_up", label: "Follow-up", colorTone: "warn", order: 5, enabled: true, isTerminal: null },
  { id: "ready_to_join", label: "Ready to Join", colorTone: "ok", order: 6, enabled: true, isTerminal: null },
  { id: "converted", label: "Joined", colorTone: "ok", order: 7, enabled: true, isTerminal: "WON" },
  { id: "lost", label: "Lost", colorTone: "bad", order: 8, enabled: true, isTerminal: "LOST" },
];

export const DEFAULT_LEAD_SOURCES: string[] = [
  "Walk-in",
  "WhatsApp",
  "Phone Call",
  "Referral",
  "Website / QR",
  "Instagram",
  "Coaching Partner",
  "Justdial / Google",
  "CSV Import",
];

export const DEFAULT_LEAD_CATEGORIES: string[] = [
  "UPSC",
  "NEET",
  "JEE",
  "SSC",
  "Banking",
  "CA",
  "Coding",
  "Other",
];

export const DEFAULT_LOST_REASONS: string[] = [
  "Fee / budget mismatch",
  "Preferred shift full",
  "Distance / commute",
  "Joined another reading room",
  "Dropped exam / study plan",
  "Unreachable / wrong number",
];

export const DEFAULT_LEAD_TEMPLATES: LeadMessageTemplate[] = [
  {
    id: "tpl-first-reply",
    key: "first_reply",
    name: "First Welcome Reply",
    purpose: "new",
    bodies: {
      en: "Hello {name}, thank you for enquiring at {library} ({branch}). Please reply with your preferred study shift (Morning/Afternoon/Evening/Full Day) and exam target so we can reserve a quiet desk visit for you.",
      hi: "नमस्ते {name}, {library} ({branch}) में पूछताछ के लिए धन्यवाद। कृपया अपनी पसंदीदा स्टडी शिफ्ट और परीक्षा लक्ष्य बताएं ताकि हम आपके लिए विज़िट बुक कर सकें।",
      mr: "नमस्कार {name}, {library} ({branch}) येथे चौकशी केल्याबद्दल धन्यवाद। कृपया तुमची आवडती शिफ्ट आणि परीक्षेचे ध्येय कळवा, म्हणजे आम्ही तुमच्यासाठी भेट बुक करू शकू.",
    },
  },
  {
    id: "tpl-visit-confirm",
    key: "visit_confirm",
    name: "Visit & Location Details",
    purpose: "visit_booked",
    bodies: {
      en: "Hello {name}, your desk tour at {library} ({branch}) is scheduled for {visitTime}. Location: {mapUrl}. Call us at the front desk when you arrive.",
      hi: "नमस्ते {name}, {library} ({branch}) में आपका डेस्क विज़िट {visitTime} को तय है। लोकेशन: {mapUrl}। पहुंचने पर फ्रंट डेस्क पर संपर्क करें।",
      mr: "नमस्कार {name}, {library} ({branch}) येथे तुमची डेस्क भेट {visitTime} ला निश्चित झाली आहे. लोकेशन: {mapUrl}. आल्यावर रिसेप्शनवर संपर्क साधा.",
    },
  },
  {
    id: "tpl-post-visit-followup",
    key: "post_visit",
    name: "Post-Visit Offer & Fees",
    purpose: "visited",
    bodies: {
      en: "Hello {name}, great meeting you at {library}. For your preferred {shift} pass, monthly fees start at {fees}. Let us know if you would like us to hold a desk for you today.",
      hi: "नमस्ते {name}, {library} में आपसे मिलकर खुशी हुई। आपकी पसंदीदा {shift} शिफ्ट के लिए मासिक शुल्क {fees} से शुरू होता है। क्या हम आज आपके लिए सीट होल्ड करें?",
      mr: "नमस्कार {name}, {library} ला भेट दिल्याबद्दल धन्यवाद. तुमच्या आवडत्या {shift} शिफ्टसाठी मासिक शुल्क {fees} पासून सुरू होते. आज तुमच्यासाठी सीट होल्ड करू का?",
    },
  },
  {
    id: "tpl-gentle-nudge",
    key: "gentle_nudge",
    name: "Gentle Seat-Filling Nudge",
    purpose: "follow_up",
    bodies: {
      en: "Hello {name}, sharing a quick update from {library} ({branch}): a few {shift} seats are currently open this week. Reply YES if you would like to confirm your seat before slots fill up.",
      hi: "नमस्ते {name}, {library} ({branch}) से अपडेट: इस सप्ताह {shift} शिफ्ट में कुछ सीटें उपलब्ध हैं। सीट पक्की करने के लिए YES लिखकर भेजें।",
      mr: "नमस्कार {name}, {library} ({branch}) कडून अपडेट: या आठवड्यात {shift} शिफ्टमध्ये काही जागा उपलब्ध आहेत. सीट पक्की करण्यासाठी YES उत्तर पाठवा.",
    },
  },
];

export const DEFAULT_LEAD_PLAYBOOKS: LeadPlaybookToggles = {
  autoAssignMode: "CREATOR",
  autoAssignStaffId: undefined,
  roundRobinCursor: 0,
  autoCreateFirstTask: true,
  firstTaskDelayPreset: "2H",
  staleAlertEnabled: true,
  staleAfterDays: 3,
  visitReminderEnabled: true,
  seatHoldExpiryAlertEnabled: true,
  referralAutoRewardEnabled: true,
  referralRewardPaise: 10000,
};

export function buildPresetLeadsConfig(
  preset: "SIMPLE_DESK" | "EXAM_SEASON" | "MULTI_BRANCH"
): LeadsConfig {
  if (preset === "SIMPLE_DESK") {
    return {
      preset: "SIMPLE_DESK",
      stages: DEFAULT_LEAD_STAGES.map((s) => ({
        ...s,
        enabled: ["new", "contacted", "visit_booked", "converted", "lost"].includes(s.id),
      })),
      sources: [...DEFAULT_LEAD_SOURCES],
      categories: [...DEFAULT_LEAD_CATEGORIES],
      lostReasons: [...DEFAULT_LOST_REASONS],
      customFields: [],
      templates: DEFAULT_LEAD_TEMPLATES.map((t) => ({ ...t, bodies: { ...t.bodies } })),
      playbooks: { ...DEFAULT_LEAD_PLAYBOOKS, firstTaskDelayPreset: "2H", staleAfterDays: 3 },
      retentionMonths: 12,
    };
  }
  if (preset === "EXAM_SEASON") {
    return {
      preset: "EXAM_SEASON",
      stages: DEFAULT_LEAD_STAGES.map((s) => ({ ...s, enabled: true })),
      sources: [...DEFAULT_LEAD_SOURCES],
      categories: [...DEFAULT_LEAD_CATEGORIES],
      lostReasons: [...DEFAULT_LOST_REASONS],
      customFields: [
        {
          id: "target_attempt",
          label: "Target Exam Attempt",
          type: "text",
          required: false,
          showInQuickAdd: false,
          enabled: true,
        },
        {
          id: "current_prep_stage",
          label: "Prep Mode",
          type: "select",
          options: ["Self-study", "Online classes", "Offline coaching"],
          required: false,
          showInQuickAdd: false,
          enabled: true,
        },
      ],
      templates: DEFAULT_LEAD_TEMPLATES.map((t) => ({ ...t, bodies: { ...t.bodies } })),
      playbooks: {
        ...DEFAULT_LEAD_PLAYBOOKS,
        autoAssignMode: "ROUND_ROBIN",
        firstTaskDelayPreset: "1H",
        staleAfterDays: 2,
      },
      retentionMonths: 12,
    };
  }
  return {
    preset: "MULTI_BRANCH",
    stages: DEFAULT_LEAD_STAGES.map((s) => ({ ...s, enabled: true })),
    sources: [...DEFAULT_LEAD_SOURCES],
    categories: [...DEFAULT_LEAD_CATEGORIES],
    lostReasons: [...DEFAULT_LOST_REASONS],
    customFields: [],
    templates: DEFAULT_LEAD_TEMPLATES.map((t) => ({ ...t, bodies: { ...t.bodies } })),
    playbooks: {
      ...DEFAULT_LEAD_PLAYBOOKS,
      autoAssignMode: "ROUND_ROBIN",
      firstTaskDelayPreset: "2H",
      staleAfterDays: 3,
    },
    retentionMonths: 18,
  };
}

export const DEFAULT_LEADS_CONFIG: LeadsConfig = {
  ...buildPresetLeadsConfig("EXAM_SEASON"),
  playbooks: {
    ...DEFAULT_LEAD_PLAYBOOKS,
    autoAssignMode: "CREATOR",
    firstTaskDelayPreset: "2H",
    staleAfterDays: 3,
  },
};

export function resolveTenantLeadsConfig(tenant?: Tenant | null): LeadsConfig {
  const cfg = tenant?.leadsConfig;
  if (!cfg) {
    return {
      ...DEFAULT_LEADS_CONFIG,
      stages: DEFAULT_LEADS_CONFIG.stages.map((s) => ({ ...s })),
      sources: [...DEFAULT_LEADS_CONFIG.sources],
      categories: [...DEFAULT_LEADS_CONFIG.categories],
      lostReasons: [...DEFAULT_LEADS_CONFIG.lostReasons],
      customFields: DEFAULT_LEADS_CONFIG.customFields.map((f) => ({ ...f })),
      templates: DEFAULT_LEADS_CONFIG.templates.map((t) => ({ ...t, bodies: { ...t.bodies } })),
      playbooks: { ...DEFAULT_LEADS_CONFIG.playbooks },
    };
  }
  return {
    preset: cfg.preset || "CUSTOM",
    stages:
      Array.isArray(cfg.stages) && cfg.stages.length > 0
        ? cfg.stages
        : DEFAULT_LEAD_STAGES.map((s) => ({ ...s })),
    sources:
      Array.isArray(cfg.sources) && cfg.sources.length > 0
        ? cfg.sources
        : [...DEFAULT_LEAD_SOURCES],
    categories:
      Array.isArray(cfg.categories) && cfg.categories.length > 0
        ? cfg.categories
        : [...DEFAULT_LEAD_CATEGORIES],
    lostReasons:
      Array.isArray(cfg.lostReasons) && cfg.lostReasons.length > 0
        ? cfg.lostReasons
        : [...DEFAULT_LOST_REASONS],
    customFields: Array.isArray(cfg.customFields) ? cfg.customFields : [],
    templates:
      Array.isArray(cfg.templates) && cfg.templates.length > 0
        ? cfg.templates
        : DEFAULT_LEAD_TEMPLATES.map((t) => ({ ...t, bodies: { ...t.bodies } })),
    playbooks: {
      ...DEFAULT_LEAD_PLAYBOOKS,
      ...(cfg.playbooks || {}),
    },
    retentionMonths:
      typeof cfg.retentionMonths === "number" && cfg.retentionMonths >= 1
        ? cfg.retentionMonths
        : 12,
  };
}

export function normalizeLeadPhone(raw: string): string {
  const norm = normalizeIndianPhone(raw || "");
  if (norm.length > 10) return norm.slice(-10);
  return norm;
}

export function isValidIndianMobile(raw: string): boolean {
  const digits = normalizeLeadPhone(raw);
  return /^[6-9]\d{9}$/.test(digits);
}

export function maskLeadPhone(phone?: string): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "******";
  return `******${digits.slice(-4)}`;
}

export function canAccessLeadRecord(params: {
  lead: StudentLead;
  userId: string;
  canViewAll: boolean;
  branchId?: string | null;
  branchAccessMode?: "LOCKED" | "MULTI_BRANCH";
  defaultBranchId?: string | null;
}): boolean {
  const { lead, userId, canViewAll, branchAccessMode, defaultBranchId } = params;
  if (
    branchAccessMode === "LOCKED" &&
    defaultBranchId &&
    lead.branchId &&
    lead.branchId !== defaultBranchId
  ) {
    return false;
  }
  if (params.branchId && params.branchId !== "ALL" && lead.branchId && lead.branchId !== params.branchId) {
    return false;
  }
  if (canViewAll) return true;
  if (!lead.assignedStaffId) return true;
  return lead.assignedStaffId === userId || lead.createdByUserId === userId;
}

export function canSeeUnmaskedLeadPhone(params: {
  lead: StudentLead;
  userId: string;
  canViewAll: boolean;
  canUnmaskStudentPii: boolean;
  revealedLeadIds?: Set<string>;
}): boolean {
  if (params.canViewAll || params.canUnmaskStudentPii) return true;
  if (params.revealedLeadIds?.has(params.lead.id)) return true;
  return (
    params.lead.assignedStaffId === params.userId ||
    params.lead.createdByUserId === params.userId
  );
}

export function applyLeadPiiMask(
  lead: StudentLead,
  canViewUnmasked: boolean
): StudentLead & { phoneMasked: boolean } {
  if (canViewUnmasked) {
    return { ...lead, phoneMasked: false };
  }
  return {
    ...lead,
    phone: maskLeadPhone(lead.phone),
    rawPhone: undefined,
    altPhone: lead.altPhone ? maskLeadPhone(lead.altPhone) : undefined,
    guardianPhone: lead.guardianPhone ? maskLeadPhone(lead.guardianPhone) : undefined,
    email: undefined,
    phoneMasked: true,
  };
}

export interface DuplicatePhoneLookupResult {
  normalizedPhone: string;
  existingStudents: Array<{
    id: string;
    studentCode: string;
    fullName: string;
    status: string;
    seatCode?: string;
  }>;
  existingLeads: Array<{
    id: string;
    leadCode: string;
    fullName: string;
    stage: string;
    outcome: StudentLead["outcome"];
    assignedStaffId?: string;
    assignedStaffName?: string;
    branchId?: string;
    updatedAt: string;
  }>;
}

export function findLeadAndStudentMatches(
  db: StudySpaceDatabase,
  tenantId: string,
  rawPhone: string
): DuplicatePhoneLookupResult {
  const normalizedPhone = normalizeLeadPhone(rawPhone);
  if (normalizedPhone.length < 10) {
    return { normalizedPhone, existingStudents: [], existingLeads: [] };
  }

  const existingStudents = (db.students || [])
    .filter((s) => (s.tenantId || "tenant-apex") === tenantId)
    .filter((s) => normalizeLeadPhone(s.phone) === normalizedPhone)
    .map((s) => ({
      id: s.id,
      studentCode: s.studentCode,
      fullName: s.fullName,
      status: s.status,
      ...(s.activeMembership?.seatCode ? { seatCode: s.activeMembership.seatCode } : {}),
    }));

  const existingLeads = (db.studentLeads || [])
    .filter((l) => l.tenantId === tenantId && !l.isArchived)
    .filter((l) => normalizeLeadPhone(l.phone) === normalizedPhone)
    .map((l) => ({
      id: l.id,
      leadCode: l.leadCode,
      fullName: l.fullName,
      stage: l.stage,
      outcome: l.outcome,
      assignedStaffId: l.assignedStaffId,
      assignedStaffName: l.assignedStaffName,
      branchId: l.branchId,
      updatedAt: l.updatedAt,
    }));

  return { normalizedPhone, existingStudents, existingLeads };
}

export function allocateLeadCode(db: StudySpaceDatabase, tenantId: string): string {
  const existing = (db.studentLeads || []).filter((l) => l.tenantId === tenantId);
  let maxNum = 0;
  for (const lead of existing) {
    const m = lead.leadCode.match(/(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  const next = maxNum + 1;
  return `LD-${String(next).padStart(4, "0")}`;
}

export function computeFirstTaskDueAt(
  preset: LeadPlaybookToggles["firstTaskDelayPreset"],
  nowMs: number = Date.now()
): string {
  if (preset === "1H") {
    return new Date(nowMs + 60 * 60_000).toISOString();
  }
  if (preset === "2H") {
    return new Date(nowMs + 2 * 60 * 60_000).toISOString();
  }
  const ist = new Date(nowMs + IST_OFFSET_MS);
  if (preset === "EVENING") {
    const h = ist.getUTCHours();
    const targetIst = new Date(
      Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + (h >= 18 ? 1 : 0), 18, 0, 0)
    );
    return new Date(targetIst.getTime() - IST_OFFSET_MS).toISOString();
  }
  // NEXT_MORNING -> 10:00 AM IST next day
  const targetIst = new Date(
    Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + 1, 10, 0, 0)
  );
  return new Date(targetIst.getTime() - IST_OFFSET_MS).toISOString();
}

export function resolveAutoAssignmentStaff(params: {
  db: StudySpaceDatabase;
  tenantId: string;
  branchId?: string;
  creatorUser?: { id: string; fullName: string } | null;
  config: LeadsConfig;
}): { staffId?: string; staffName?: string; nextCursor?: number } {
  const { db, tenantId, branchId, creatorUser, config } = params;
  const activeUsers = (db.users || []).filter(
    (u) =>
      u.tenantId === tenantId &&
      u.status === "ACTIVE" &&
      String(u.role) !== "PLATFORM_ADMIN" &&
      (!branchId || !u.defaultBranchId || u.defaultBranchId === branchId || u.branchAccessMode === "MULTI_BRANCH")
  );

  const mode = config.playbooks.autoAssignMode;
  if (mode === "SPECIFIC_STAFF" && config.playbooks.autoAssignStaffId) {
    const picked = activeUsers.find((u) => u.id === config.playbooks.autoAssignStaffId);
    if (picked) {
      return { staffId: picked.id, staffName: picked.fullName };
    }
  }
  if (mode === "ROUND_ROBIN" && activeUsers.length > 0) {
    const cursor = config.playbooks.roundRobinCursor ?? 0;
    const picked = activeUsers[cursor % activeUsers.length];
    return {
      staffId: picked.id,
      staffName: picked.fullName,
      nextCursor: (cursor + 1) % activeUsers.length,
    };
  }
  if (creatorUser) {
    return { staffId: creatorUser.id, staffName: creatorUser.fullName };
  }
  if (activeUsers.length > 0) {
    return { staffId: activeUsers[0].id, staffName: activeUsers[0].fullName };
  }
  return {};
}

export function computeLeadScore(
  lead: Pick<
    StudentLead,
    "stage" | "outcome" | "expectedJoinDate" | "seatHoldId" | "visitedAt" | "lastContactedAt" | "createdAt" | "source"
  >,
  nowMs: number = Date.now()
): { score: number; suggestedPriority: LeadPriority } {
  if (lead.outcome === "WON") return { score: 100, suggestedPriority: "HOT" };
  if (lead.outcome === "LOST") return { score: 0, suggestedPriority: "COLD" };

  let score = 40;
  if (lead.stage === "contacted") score += 10;
  if (lead.stage === "visit_booked") score += 20;
  if (lead.stage === "visited" || lead.visitedAt) score += 30;
  if (lead.stage === "ready_to_join") score += 40;
  if (lead.seatHoldId) score += 15;
  if (lead.source === "Walk-in" || lead.source === "Referral") score += 10;

  if (lead.expectedJoinDate) {
    const joinMs = Date.parse(`${lead.expectedJoinDate}T00:00:00Z`);
    if (Number.isFinite(joinMs)) {
      const diffDays = (joinMs - nowMs) / DAY_MS;
      if (diffDays <= 7 && diffDays >= -2) score += 15;
    }
  }

  const touchMs = Date.parse(lead.lastContactedAt || lead.createdAt);
  if (Number.isFinite(touchMs)) {
    const staleDays = (nowMs - touchMs) / DAY_MS;
    if (staleDays > 7) score -= 25;
    else if (staleDays > 3) score -= 10;
  }

  const clamped = Math.max(5, Math.min(98, Math.round(score)));
  const suggestedPriority: LeadPriority =
    clamped >= 70 ? "HOT" : clamped >= 40 ? "WARM" : "COLD";
  return { score: clamped, suggestedPriority };
}

export function createLeadEntityId(prefix: string): string {
  const suffix =
    typeof globalThis.crypto?.randomUUID === "function"
      ? globalThis.crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${suffix}`;
}

export function applyLeadCreationPlaybooks(params: {
  db: StudySpaceDatabase;
  lead: StudentLead;
  tenant: Tenant | null;
  creatorUser?: { id: string; fullName: string } | null;
  nowMs?: number;
}): { lead: StudentLead; initialTask?: LeadTask; createdActivity: LeadActivity } {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cfg = resolveTenantLeadsConfig(params.tenant);
  const lead = { ...params.lead };

  if (!lead.assignedStaffId) {
    const assigned = resolveAutoAssignmentStaff({
      db: params.db,
      tenantId: lead.tenantId,
      branchId: lead.branchId,
      creatorUser: params.creatorUser,
      config: cfg,
    });
    if (assigned.staffId) {
      lead.assignedStaffId = assigned.staffId;
      lead.assignedStaffName = assigned.staffName;
    }
    if (typeof assigned.nextCursor === "number" && params.tenant) {
      params.tenant.leadsConfig = {
        ...cfg,
        playbooks: { ...cfg.playbooks, roundRobinCursor: assigned.nextCursor },
      };
    }
  }

  let initialTask: LeadTask | undefined;
  if (cfg.playbooks.autoCreateFirstTask && !lead.nextActionAt && lead.outcome === "OPEN") {
    const dueAt = computeFirstTaskDueAt(cfg.playbooks.firstTaskDelayPreset, nowMs);
    const kind: LeadTaskKind = "CALL";
    lead.nextActionAt = dueAt;
    lead.nextActionType = kind;
    initialTask = {
      id: createLeadEntityId("ltask"),
      tenantId: lead.tenantId,
      ...(lead.branchId ? { branchId: lead.branchId } : {}),
      leadId: lead.id,
      title: `First callback for ${lead.fullName}`,
      kind,
      dueAt,
      ...(lead.assignedStaffId ? { assignedStaffId: lead.assignedStaffId } : {}),
      ...(lead.assignedStaffName ? { assignedStaffName: lead.assignedStaffName } : {}),
      status: "OPEN",
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  const scored = computeLeadScore(lead, nowMs);
  lead.score = scored.score;
  if (!lead.priority) lead.priority = scored.suggestedPriority;

  const createdActivity: LeadActivity = {
    id: createLeadEntityId("lact"),
    tenantId: lead.tenantId,
    ...(lead.branchId ? { branchId: lead.branchId } : {}),
    leadId: lead.id,
    type: "CREATED",
    summary: `Enquiry captured via ${lead.source}${lead.sourceCampaign ? ` (${lead.sourceCampaign})` : ""}`,
    actorUserId: params.creatorUser?.id,
    actorName: params.creatorUser?.fullName || lead.createdByName || "Public Enquiry",
    createdAt: nowIso,
  };

  return { lead, initialTask, createdActivity };
}

export function getTodayEndIstIso(nowMs: number = Date.now()): string {
  const ist = new Date(nowMs + IST_OFFSET_MS);
  const endIst = new Date(
    Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), 23, 59, 59, 999)
  );
  return new Date(endIst.getTime() - IST_OFFSET_MS).toISOString();
}

export type LeadListGroup = "due_now" | "upcoming" | "no_next_step" | "closed";

export function isLeadOverdue(lead: StudentLead, nowMs: number = Date.now()): boolean {
  if (lead.outcome !== "OPEN" || !lead.nextActionAt) return false;
  const dueMs = Date.parse(lead.nextActionAt);
  return Number.isFinite(dueMs) && dueMs < nowMs;
}

export function isLeadDueTodayOrOverdue(lead: StudentLead, nowMs: number = Date.now()): boolean {
  if (lead.outcome !== "OPEN" || !lead.nextActionAt) return false;
  const dueMs = Date.parse(lead.nextActionAt);
  const endTodayMs = Date.parse(getTodayEndIstIso(nowMs));
  return Number.isFinite(dueMs) && dueMs <= endTodayMs;
}

export function isLeadCold(
  lead: StudentLead,
  config: LeadsConfig,
  nowMs: number = Date.now()
): boolean {
  if (lead.outcome !== "OPEN" || !config.playbooks.staleAlertEnabled) return false;
  const refMs = Date.parse(lead.lastContactedAt || lead.createdAt);
  if (!Number.isFinite(refMs)) return false;
  return nowMs - refMs >= config.playbooks.staleAfterDays * DAY_MS;
}

export function getLeadGroup(lead: StudentLead, nowMs: number = Date.now()): LeadListGroup {
  if (lead.outcome === "WON" || lead.outcome === "LOST") return "closed";
  if (!lead.nextActionAt) return "no_next_step";
  return isLeadDueTodayOrOverdue(lead, nowMs) ? "due_now" : "upcoming";
}

export interface LeadSummaryMetrics {
  total: number;
  open: number;
  dueNow: number;
  overdue: number;
  newCount: number;
  goingCold: number;
  visitsToday: number;
  wonThisMonth: number;
  lostThisMonth: number;
  conversionRatePercent: number;
}

export function computeLeadsSummary(
  leads: readonly StudentLead[],
  config: LeadsConfig,
  nowMs: number = Date.now()
): LeadSummaryMetrics {
  const active = leads.filter((l) => !l.isArchived);
  const istToday = new Date(nowMs + IST_OFFSET_MS).toISOString().slice(0, 10);
  const istMonthPrefix = istToday.slice(0, 7);

  let open = 0;
  let dueNow = 0;
  let overdue = 0;
  let newCount = 0;
  let goingCold = 0;
  let visitsToday = 0;
  let wonThisMonth = 0;
  let lostThisMonth = 0;

  for (const lead of active) {
    if (lead.outcome === "OPEN") {
      open += 1;
      if (lead.stage === "new") newCount += 1;
      if (isLeadDueTodayOrOverdue(lead, nowMs)) dueNow += 1;
      if (isLeadOverdue(lead, nowMs)) overdue += 1;
      if (isLeadCold(lead, config, nowMs)) goingCold += 1;
      if (lead.visitScheduledAt) {
        const visitIst = new Date(Date.parse(lead.visitScheduledAt) + IST_OFFSET_MS)
          .toISOString()
          .slice(0, 10);
        if (visitIst === istToday) visitsToday += 1;
      }
    } else if (lead.outcome === "WON") {
      const dt = (lead.convertedAt || lead.updatedAt || "").slice(0, 7);
      if (dt === istMonthPrefix) wonThisMonth += 1;
    } else if (lead.outcome === "LOST") {
      const dt = (lead.updatedAt || "").slice(0, 7);
      if (dt === istMonthPrefix) lostThisMonth += 1;
    }
  }

  const totalWon = active.filter((l) => l.outcome === "WON").length;
  const totalDecided = active.filter((l) => l.outcome === "WON" || l.outcome === "LOST").length;
  const conversionRatePercent =
    totalDecided > 0 ? Math.round((totalWon / totalDecided) * 100) : 0;

  return {
    total: active.length,
    open,
    dueNow,
    overdue,
    newCount,
    goingCold,
    visitsToday,
    wonThisMonth,
    lostThisMonth,
    conversionRatePercent,
  };
}

export function renderLeadTemplate(params: {
  template: LeadMessageTemplate;
  locale: "en" | "hi" | "mr";
  lead: Pick<StudentLead, "fullName" | "preferredShiftName" | "visitScheduledAt">;
  libraryName?: string;
  branch?: Pick<Branch, "name" | "mapUrl"> | null;
  minMonthlyFeeFormatted?: string;
}): string {
  const raw =
    params.template.bodies[params.locale] ||
    params.template.bodies.en;
  const visitDisplay = params.lead.visitScheduledAt
    ? new Date(Date.parse(params.lead.visitScheduledAt) + IST_OFFSET_MS).toLocaleString(
        "en-IN",
        { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "UTC" }
      )
    : "today";

  const vars: Record<string, string> = {
    "{name}": params.lead.fullName || "Student",
    "{library}": params.libraryName || "StudySpace Library",
    "{branch}": params.branch?.name || "Main Branch",
    "{shift}": params.lead.preferredShiftName || "preferred",
    "{visitTime}": visitDisplay,
    "{mapUrl}": params.branch?.mapUrl || "Front Desk",
    "{fees}": params.minMonthlyFeeFormatted || "Rs 1,200/month",
  };

  let out = raw;
  for (const [token, val] of Object.entries(vars)) {
    out = out.split(token).join(val);
  }
  return out;
}

export function buildLeadWhatsAppHref(params: {
  phone: string;
  template: LeadMessageTemplate;
  locale: "en" | "hi" | "mr";
  lead: Pick<StudentLead, "fullName" | "preferredShiftName" | "visitScheduledAt">;
  libraryName?: string;
  branch?: Pick<Branch, "name" | "mapUrl"> | null;
  minMonthlyFeeFormatted?: string;
  customMessage?: string;
}): { text: string; url: string | null } {
  const text = params.customMessage?.trim()
    ? params.customMessage.trim()
    : renderLeadTemplate(params);
  const url = buildWhatsAppUrl(params.phone, text);
  return { text, url };
}

export function completeLeadConversion(params: {
  db: StudySpaceDatabase;
  tenantId: string;
  student: Student;
  leadId?: string;
  actorUserId?: string;
  actorName?: string;
  nowMs?: number;
}): { convertedLead: StudentLead | null; referralCredited: boolean } {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const leads = params.db.studentLeads || [];
  const normPhone = normalizeLeadPhone(params.student.phone);

  let targetIdx = params.leadId
    ? leads.findIndex((l) => l.id === params.leadId && l.tenantId === params.tenantId && !l.isArchived)
    : -1;
  if (targetIdx === -1 && normPhone.length >= 10) {
    targetIdx = leads.findIndex(
      (l) =>
        l.tenantId === params.tenantId &&
        !l.isArchived &&
        l.outcome === "OPEN" &&
        normalizeLeadPhone(l.phone) === normPhone
    );
  }
  if (targetIdx === -1) {
    return { convertedLead: null, referralCredited: false };
  }

  const tenant = (params.db.tenants || []).find((t) => t.id === params.tenantId) || null;
  const cfg = resolveTenantLeadsConfig(tenant);
  const wonStageId =
    cfg.stages.find((s) => s.isTerminal === "WON")?.id || "converted";

  const prev = leads[targetIdx];
  const updated: StudentLead = {
    ...prev,
    stage: wonStageId,
    outcome: "WON",
    score: 100,
    priority: "HOT",
    convertedStudentId: params.student.id,
    convertedAt: nowIso,
    nextActionAt: undefined,
    nextActionType: undefined,
    updatedAt: nowIso,
  };

  leads[targetIdx] = updated;
  params.db.studentLeads = [...leads];
  params.student.leadId = updated.id;
  params.student.acquisitionSource = updated.source;

  // Complete open tasks for this lead
  params.db.leadTasks = (params.db.leadTasks || []).map((lt) =>
    lt.leadId === updated.id && lt.tenantId === params.tenantId && lt.status === "OPEN"
      ? {
          ...lt,
          status: "DONE",
          completedAt: nowIso,
          completedBy: params.actorName || "System",
          updatedAt: nowIso,
        }
      : lt
  );

  // Release any seat holds held for this lead
  const meta = getTenantExtensionMeta(params.db, params.tenantId);
  const activeHolds = pruneExpiredHolds(meta.seatHolds || [], nowMs);
  const remainingHolds = activeHolds.filter(
    (h) => h.id !== updated.seatHoldId && normalizeLeadPhone(h.holderRef) !== normPhone
  );
  if (remainingHolds.length !== (meta.seatHolds || []).length) {
    setTenantExtensionMeta(params.db, params.tenantId, (m) => ({
      ...m,
      seatHolds: remainingHolds,
    }));
  }

  // Convert linked waitlist entry
  if (updated.waitlistEntryId || normPhone.length >= 10) {
    params.db.waitlist = (params.db.waitlist || []).map((w) =>
      w.tenantId === params.tenantId &&
      w.status !== "CONVERTED" &&
      (w.id === updated.waitlistEntryId || normalizeLeadPhone(w.phone) === normPhone)
        ? { ...w, status: "CONVERTED" }
        : w
    );
  }

  // Referral auto-reward playbook
  let referralCredited = false;
  if (cfg.playbooks.referralAutoRewardEnabled && updated.referrerStudentId) {
    setTenantExtensionMeta(params.db, params.tenantId, (m) => {
      const existingRefs = m.referrals || [];
      const refIdx = existingRefs.findIndex(
        (r) =>
          r.referrerStudentId === updated.referrerStudentId &&
          normalizeLeadPhone(r.referredPhone) === normPhone
      );
      if (refIdx !== -1) {
        existingRefs[refIdx] = { ...existingRefs[refIdx], status: "CREDITED" };
        referralCredited = true;
        return { ...m, referrals: [...existingRefs] };
      }
      referralCredited = true;
      return {
        ...m,
        referrals: [
          {
            id: createLeadEntityId("ref"),
            referrerStudentId: updated.referrerStudentId!,
            referredPhone: normPhone,
            rewardPaise: cfg.playbooks.referralRewardPaise,
            status: "CREDITED",
            createdAt: nowIso,
          },
          ...existingRefs,
        ],
      };
    });
  }

  const activity: LeadActivity = {
    id: createLeadEntityId("lact"),
    tenantId: params.tenantId,
    ...(updated.branchId ? { branchId: updated.branchId } : {}),
    leadId: updated.id,
    type: "CONVERTED",
    summary: `Converted to active student ${params.student.fullName} (${params.student.studentCode})`,
    metadata: {
      studentId: params.student.id,
      studentCode: params.student.studentCode,
      referralCredited,
    },
    actorUserId: params.actorUserId,
    actorName: params.actorName || "Desk",
    createdAt: nowIso,
  };
  params.db.leadActivities = [activity, ...(params.db.leadActivities || [])];

  return { convertedLead: updated, referralCredited };
}

export function simulatePlaybookDryRun(
  db: StudySpaceDatabase,
  tenantId: string,
  config: LeadsConfig,
  nowMs: number = Date.now()
): {
  staleLeadsMatched: Array<{ id: string; fullName: string; stage: string; daysIdle: number }>;
  uncontactedNewLeads: number;
  upcomingVisits24h: number;
  expiringSeatHolds: number;
  activeStaffCount: number;
} {
  const leads = (db.studentLeads || []).filter((l) => l.tenantId === tenantId && !l.isArchived);
  const staleLeadsMatched = leads
    .filter((l) => isLeadCold(l, config, nowMs))
    .map((l) => {
      const refMs = Date.parse(l.lastContactedAt || l.createdAt);
      const daysIdle = Math.max(1, Math.floor((nowMs - refMs) / DAY_MS));
      return { id: l.id, fullName: l.fullName, stage: l.stage, daysIdle };
    });

  const uncontactedNewLeads = leads.filter(
    (l) => l.outcome === "OPEN" && l.stage === "new" && !l.lastContactedAt
  ).length;

  const upcomingVisits24h = leads.filter((l) => {
    if (l.outcome !== "OPEN" || !l.visitScheduledAt) return false;
    const ms = Date.parse(l.visitScheduledAt);
    return Number.isFinite(ms) && ms >= nowMs && ms <= nowMs + DAY_MS;
  }).length;

  const meta = getTenantExtensionMeta(db, tenantId);
  const activeHolds = pruneExpiredHolds(meta.seatHolds || [], nowMs);
  const expiringSeatHolds = activeHolds.filter(
    (h) => Date.parse(h.expiresAt) - nowMs <= 60 * 60_000
  ).length;

  const activeStaffCount = (db.users || []).filter(
    (u) => u.tenantId === tenantId && u.status === "ACTIVE" && String(u.role) !== "PLATFORM_ADMIN"
  ).length;

  return {
    staleLeadsMatched,
    uncontactedNewLeads,
    upcomingVisits24h,
    expiringSeatHolds,
    activeStaffCount,
  };
}

export interface LeadFunnelReport {
  totalLeads: number;
  openLeads: number;
  wonLeads: number;
  lostLeads: number;
  conversionRatePercent: number;
  medianResponseMinutes: number | null;
  stages: Array<{ stageId: string; label: string; count: number; percent: number }>;
  sources: Array<{ source: string; total: number; won: number; conversionPercent: number }>;
  lostReasons: Array<{ reason: string; count: number }>;
  staffPerformance: Array<{
    staffId: string;
    staffName: string;
    assignedCount: number;
    wonCount: number;
    dueNowCount: number;
  }>;
  campaigns: Array<{ campaign: string; total: number; won: number }>;
}

export function computeLeadFunnelReport(params: {
  leads: readonly StudentLead[];
  activities: readonly LeadActivity[];
  config: LeadsConfig;
  nowMs?: number;
}): LeadFunnelReport {
  const nowMs = params.nowMs ?? Date.now();
  const active = params.leads.filter((l) => !l.isArchived);
  const totalLeads = active.length;
  const openLeads = active.filter((l) => l.outcome === "OPEN").length;
  const wonLeads = active.filter((l) => l.outcome === "WON").length;
  const lostLeads = active.filter((l) => l.outcome === "LOST").length;
  const decided = wonLeads + lostLeads;
  const conversionRatePercent = decided > 0 ? Math.round((wonLeads / decided) * 100) : 0;

  // Median first-response time (minutes between lead.createdAt and first touch activity)
  const firstTouchByLead = new Map<string, number>();
  for (const act of params.activities) {
    if (act.type !== "CALL" && act.type !== "WHATSAPP" && act.type !== "VISIT") continue;
    const actMs = Date.parse(act.createdAt);
    if (!Number.isFinite(actMs)) continue;
    const prev = firstTouchByLead.get(act.leadId);
    if (prev === undefined || actMs < prev) {
      firstTouchByLead.set(act.leadId, actMs);
    }
  }
  const responseDeltasMin: number[] = [];
  for (const l of active) {
    const touchMs = firstTouchByLead.get(l.id);
    const createdMs = Date.parse(l.createdAt);
    if (touchMs !== undefined && Number.isFinite(createdMs) && touchMs >= createdMs) {
      responseDeltasMin.push(Math.round((touchMs - createdMs) / 60_000));
    }
  }
  responseDeltasMin.sort((a, b) => a - b);
  const medianResponseMinutes =
    responseDeltasMin.length > 0
      ? responseDeltasMin[Math.floor(responseDeltasMin.length / 2)]
      : null;

  const stages = params.config.stages
    .filter((s) => s.enabled)
    .map((s) => {
      const count = active.filter((l) => l.stage === s.id).length;
      return {
        stageId: s.id,
        label: s.label,
        count,
        percent: totalLeads > 0 ? Math.round((count / totalLeads) * 100) : 0,
      };
    });

  const sourceMap = new Map<string, { total: number; won: number }>();
  const lostMap = new Map<string, number>();
  const staffMap = new Map<
    string,
    { staffId: string; staffName: string; assignedCount: number; wonCount: number; dueNowCount: number }
  >();
  const campaignMap = new Map<string, { total: number; won: number }>();

  for (const l of active) {
    const src = l.source || "Walk-in";
    const sEntry = sourceMap.get(src) || { total: 0, won: 0 };
    sEntry.total += 1;
    if (l.outcome === "WON") sEntry.won += 1;
    sourceMap.set(src, sEntry);

    if (l.outcome === "LOST") {
      const rsn = l.lostReason || "Not specified";
      lostMap.set(rsn, (lostMap.get(rsn) || 0) + 1);
    }

    const stId = l.assignedStaffId || "unassigned";
    const stName = l.assignedStaffName || "Unassigned";
    const stEntry = staffMap.get(stId) || {
      staffId: stId,
      staffName: stName,
      assignedCount: 0,
      wonCount: 0,
      dueNowCount: 0,
    };
    stEntry.assignedCount += 1;
    if (l.outcome === "WON") stEntry.wonCount += 1;
    if (isLeadDueTodayOrOverdue(l, nowMs)) stEntry.dueNowCount += 1;
    staffMap.set(stId, stEntry);

    if (l.sourceCampaign) {
      const cEntry = campaignMap.get(l.sourceCampaign) || { total: 0, won: 0 };
      cEntry.total += 1;
      if (l.outcome === "WON") cEntry.won += 1;
      campaignMap.set(l.sourceCampaign, cEntry);
    }
  }

  return {
    totalLeads,
    openLeads,
    wonLeads,
    lostLeads,
    conversionRatePercent,
    medianResponseMinutes,
    stages,
    sources: Array.from(sourceMap.entries())
      .map(([source, v]) => ({
        source,
        total: v.total,
        won: v.won,
        conversionPercent: v.total > 0 ? Math.round((v.won / v.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total),
    lostReasons: Array.from(lostMap.entries())
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count),
    staffPerformance: Array.from(staffMap.values()).sort((a, b) => b.wonCount - a.wonCount),
    campaigns: Array.from(campaignMap.entries())
      .map(([campaign, v]) => ({ campaign, total: v.total, won: v.won }))
      .sort((a, b) => b.total - a.total),
  };
}
