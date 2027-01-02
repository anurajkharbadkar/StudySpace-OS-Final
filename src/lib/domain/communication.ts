import { getIstDateIso } from "@/lib/domain/notifications";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import { getStudentBalancePaise, getStudentFilterBucket } from "@/lib/domain/sorting";
import { formatPaise } from "@/lib/money";
import type { Student, StudySpaceDatabase } from "@/types";
import { getTenantExtensionMeta, setTenantExtensionMeta } from "./tenant-meta";

export const WHATSAPP_PACK_MONTHLY_UTILITY_QUOTA = 1000;

/**
 * Counts WhatsApp Cloud API messages sent this IST calendar month (excludes manual wa.me logs).
 */
export function getMonthlyWhatsAppApiUsageCount(
  db: StudySpaceDatabase,
  tenantId: string,
  monthPrefixIst = getIstDateIso().slice(0, 7)
): number {
  return (db.notificationLogs ?? []).filter(
    (l) =>
      l.tenantId === tenantId &&
      l.channel === "WHATSAPP" &&
      l.providerId !== "wa-me-manual" &&
      (l.status === "SENT" || l.status === "DELIVERED") &&
      l.sentAt.slice(0, 7) === monthPrefixIst
  ).length;
}

export type CommunicationTemplateCategory =
  | "REMINDERS"
  | "WELCOME"
  | "ATTENDANCE"
  | "ENQUIRIES"
  | "NOTICES";

export type CommunicationTemplatePurpose =
  | "WHATSAPP_SERVICE"
  | "WHATSAPP_MARKETING";

export interface CommunicationTemplate {
  id: string;
  key: string;
  name: string;
  category: CommunicationTemplateCategory;
  purpose: CommunicationTemplatePurpose;
  description: string;
  isSystem: boolean;
  metaTemplateName?: string;
  bodies: {
    en: string;
    hi: string;
    mr: string;
  };
  updatedAt?: string;
}

export interface CommunicationAutomationConfig {
  autoExpiryReminders: boolean;
  expiryLeadDays: number[];
  autoDuesReminders: boolean;
  autoReceiptOnPayment: boolean;
  autoOverstayAlerts: boolean;
  autoWelcomeOnApproval: boolean;
  guardianCcForMinors: boolean;
  smsFallbackOnOtpFailure: boolean;
  updatedAt?: string;
}

export const DEFAULT_COMMUNICATION_AUTOMATION: CommunicationAutomationConfig = {
  autoExpiryReminders: true,
  expiryLeadDays: [3, 1],
  autoDuesReminders: false,
  autoReceiptOnPayment: true,
  autoOverstayAlerts: false,
  autoWelcomeOnApproval: true,
  guardianCcForMinors: true,
  smsFallbackOnOtpFailure: true,
};

export const TEMPLATE_MERGE_VARIABLES: Array<{
  token: string;
  label: string;
  sample: string;
}> = [
  { token: "{{memberName}}", label: "Member name", sample: "Aarav Sharma" },
  { token: "{{libraryName}}", label: "Library name", sample: "Apex Study Library" },
  { token: "{{seatCode}}", label: "Seat code", sample: "S-012" },
  { token: "{{shiftName}}", label: "Shift name", sample: "Morning Shift" },
  { token: "{{dueAmount}}", label: "Balance due", sample: "₹1,200.00" },
  { token: "{{expiryDate}}", label: "Expiry date", sample: "2027-01-10" },
  { token: "{{daysRemaining}}", label: "Days remaining", sample: "3" },
  { token: "{{upiId}}", label: "UPI ID", sample: "apex@upi" },
  { token: "{{wifiDetails}}", label: "Wi-Fi", sample: "ApexStudy5G / Study2027" },
  { token: "{{portalLink}}", label: "Member App link", sample: "https://app.studyspace.in/student/login" },
];

export const DEFAULT_COMMUNICATION_TEMPLATES: CommunicationTemplate[] = [
  {
    id: "tpl-dues-reminder",
    key: "DUES_REMINDER",
    name: "Dues Recovery Reminder",
    category: "REMINDERS",
    purpose: "WHATSAPP_SERVICE",
    description: "Polite pending balance nudge with seat, shift, and UPI details.",
    isSystem: true,
    metaTemplateName: "dues_reminder",
    bodies: {
      en: [
        "Hello {{memberName}},",
        "This is a reminder from {{libraryName}} regarding your pending balance.",
        "Seat: {{seatCode}} | Shift: {{shiftName}}",
        "Pending Balance Due: {{dueAmount}}",
        "Pay via UPI: {{upiId}}",
        "Please contact the front desk or clear your dues at your convenience.",
      ].join("\n"),
      hi: [
        "नमस्ते {{memberName}},",
        "{{libraryName}} से आपके बकाया शुल्क के संबंध में अनुस्मारक।",
        "सीट: {{seatCode}} | शिफ्ट: {{shiftName}}",
        "बकाया राशि: {{dueAmount}}",
        "UPI आईडी: {{upiId}}",
        "कृपया समय पर भुगतान पूरा करें या डेस्क पर संपर्क करें।",
      ].join("\n"),
      mr: [
        "नमस्कार {{memberName}},",
        "{{libraryName}} कडून तुमच्या थकीत शुल्काबाबत स्मरणपत्र.",
        "सीट: {{seatCode}} | शिफ्ट: {{shiftName}}",
        "बाकी रक्कम: {{dueAmount}}",
        "UPI आयडी: {{upiId}}",
        "कृपया शुल्क वेळेवर भरावे किंवा डेस्कशी संपर्क साधावा.",
      ].join("\n"),
    },
  },
  {
    id: "tpl-pass-expiring",
    key: "PASS_EXPIRING",
    name: "Renewal & Pass Expiring",
    category: "REMINDERS",
    purpose: "WHATSAPP_SERVICE",
    description: "Upcoming expiry or overdue renewal reminder to retain seat reservation.",
    isSystem: true,
    metaTemplateName: "pass_expiring",
    bodies: {
      en: [
        "Hello {{memberName}},",
        "Your study pass at {{libraryName}} for Seat {{seatCode}} ({{shiftName}}) ends on {{expiryDate}} ({{daysRemaining}} day(s) left).",
        "Renew on time to keep your desk reserved: {{portalLink}}",
      ].join("\n"),
      hi: [
        "नमस्ते {{memberName}},",
        "{{libraryName}} में आपकी सीट {{seatCode}} ({{shiftName}}) का पास {{expiryDate}} को समाप्त हो रहा है ({{daysRemaining}} दिन शेष)।",
        "अपनी सीट सुरक्षित रखने के लिए समय पर नवीनीकरण करें: {{portalLink}}",
      ].join("\n"),
      mr: [
        "नमस्कार {{memberName}},",
        "{{libraryName}} मधील तुमचा सीट {{seatCode}} ({{shiftName}}) चा पास {{expiryDate}} रोजी संपत आहे ({{daysRemaining}} दिवस बाकी).",
        "तुमची जागा कायम ठेवण्यासाठी वेळेवर नूतनीकरण करा: {{portalLink}}",
      ].join("\n"),
    },
  },
  {
    id: "tpl-overstay-alert",
    key: "OVERSTAY_ALERT",
    name: "Shift Overstay Alert",
    category: "ATTENDANCE",
    purpose: "WHATSAPP_SERVICE",
    description: "Prompt member to check out after their scheduled shift ends.",
    isSystem: true,
    metaTemplateName: "overstay_alert",
    bodies: {
      en: [
        "Hello {{memberName}},",
        "This is a shift notice from {{libraryName}}.",
        "Your {{shiftName}} at Seat {{seatCode}} has exceeded its scheduled hours.",
        "Please check out at the gate so incoming shift members can use the desk.",
      ].join("\n"),
      hi: [
        "नमस्ते {{memberName}},",
        "{{libraryName}} से शिफ्ट सूचना।",
        "सीट {{seatCode}} पर आपकी {{shiftName}} का समय पूरा हो चुका है।",
        "कृपया गेट पर चेक-आउट करें ताकि अगली शिफ्ट के छात्र बैठ सकें।",
      ].join("\n"),
      mr: [
        "नमस्कार {{memberName}},",
        "{{libraryName}} कडून शिफ्ट सूचना.",
        "सीट {{seatCode}} वरील तुमची {{shiftName}} ची वेळ संपली आहे.",
        "कृपया गेटवर चेक-आउट करा जेणेकरून पुढच्या शिफ्टमधील विद्यार्थ्यांना जागा वापरता येईल.",
      ].join("\n"),
    },
  },
  {
    id: "tpl-welcome-seat",
    key: "GENERAL_REMINDER",
    name: "Welcome & Desk Details",
    category: "WELCOME",
    purpose: "WHATSAPP_SERVICE",
    description: "Share seat confirmation, Wi-Fi password, and Member App login link.",
    isSystem: true,
    metaTemplateName: "general_reminder",
    bodies: {
      en: [
        "Welcome to {{libraryName}}, {{memberName}}.",
        "Your desk {{seatCode}} ({{shiftName}}) is active until {{expiryDate}}.",
        "Wi-Fi: {{wifiDetails}}",
        "Member App Login: {{portalLink}}",
      ].join("\n"),
      hi: [
        "{{libraryName}} में आपका स्वागत है, {{memberName}}।",
        "आपकी सीट {{seatCode}} ({{shiftName}}) {{expiryDate}} तक सक्रिय है।",
        "Wi-Fi: {{wifiDetails}}",
        "मेंबर ऐप लॉगिन: {{portalLink}}",
      ].join("\n"),
      mr: [
        "{{libraryName}} मध्ये स्वागत आहे, {{memberName}}.",
        "तुमची सीट {{seatCode}} ({{shiftName}}) {{expiryDate}} पर्यंत सक्रिय आहे.",
        "Wi-Fi: {{wifiDetails}}",
        "मेंबर अ‍ॅप लॉगिन: {{portalLink}}",
      ].join("\n"),
    },
  },
  {
    id: "tpl-general-checkin",
    key: "GENERAL_REMINDER",
    name: "Quick Desk Check-In / General",
    category: "NOTICES",
    purpose: "WHATSAPP_SERVICE",
    description: "Clean message for quick desk coordination or general follow-up.",
    isSystem: true,
    metaTemplateName: "general_reminder",
    bodies: {
      en: [
        "Hello {{memberName}},",
        "Message from {{libraryName}} regarding Seat {{seatCode}} ({{shiftName}}).",
        "Please stop by the front desk when convenient.",
      ].join("\n"),
      hi: [
        "नमस्ते {{memberName}},",
        "{{libraryName}} से सीट {{seatCode}} ({{shiftName}}) के संबंध में संदेश।",
        "कृपया सुविधा अनुसार फ्रंट डेस्क पर मिलें।",
      ].join("\n"),
      mr: [
        "नमस्कार {{memberName}},",
        "{{libraryName}} कडून सीट {{seatCode}} ({{shiftName}}) बाबत संदेश.",
        "कृपया सोयीनुसार फ्रंट डेस्कवर भेटा.",
      ].join("\n"),
    },
  },
  {
    id: "tpl-holiday-notice",
    key: "GENERAL_REMINDER",
    name: "Holiday / Maintenance Notice",
    category: "NOTICES",
    purpose: "WHATSAPP_SERVICE",
    description: "Reusable notice template for holidays, cleaning hours, or power maintenance.",
    isSystem: true,
    metaTemplateName: "general_reminder",
    bodies: {
      en: [
        "Notice from {{libraryName}}:",
        "Please note scheduled maintenance/holiday hours on {{expiryDate}}. Normal reading room access resumes afterward.",
        "Check updates on the Member App: {{portalLink}}",
      ].join("\n"),
      hi: [
        "{{libraryName}} से सूचना:",
        "{{expiryDate}} को निर्धारित अवकाश/मेंटेनेंस के कारण समय में बदलाव रहेगा।",
        "अपडेट के लिए मेंबर ऐप देखें: {{portalLink}}",
      ].join("\n"),
      mr: [
        "{{libraryName}} कडून सूचना:",
        "{{expiryDate}} रोजी सुट्टी/दुरुस्तीच्या कामामुळे वेळेत बदल राहील.",
        "अधिक माहितीसाठी मेंबर अ‍ॅप पहा: {{portalLink}}",
      ].join("\n"),
    },
  },
];

export interface InterpolateTemplateContext {
  memberName?: string;
  libraryName?: string;
  seatCode?: string;
  shiftName?: string;
  dueAmount?: string;
  expiryDate?: string;
  daysRemaining?: string;
  upiId?: string;
  wifiDetails?: string;
  portalLink?: string;
}

/**
 * Replaces supported `{{token}}` placeholders cleanly using supplied context values.
 */
export function interpolateCommunicationTemplate(
  rawBody: string,
  ctx: InterpolateTemplateContext
): string {
  const map: Record<string, string> = {
    "{{memberName}}": ctx.memberName?.trim() || "Member",
    "{{libraryName}}": ctx.libraryName?.trim() || "StudySpace Library",
    "{{seatCode}}": ctx.seatCode?.trim() || "FLEX",
    "{{shiftName}}": ctx.shiftName?.trim() || "Study Shift",
    "{{dueAmount}}": ctx.dueAmount?.trim() || "₹0.00",
    "{{expiryDate}}": ctx.expiryDate?.trim() || "soon",
    "{{daysRemaining}}": ctx.daysRemaining?.trim() || "0",
    "{{upiId}}": ctx.upiId?.trim() || "Ask front desk",
    "{{wifiDetails}}": ctx.wifiDetails?.trim() || "Ask front desk",
    "{{portalLink}}": ctx.portalLink?.trim() || "/student/login",
  };

  let out = String(rawBody || "");
  for (const [token, value] of Object.entries(map)) {
    out = out.split(token).join(value);
  }
  return out;
}

/**
 * Builds template interpolation context directly from a member record.
 */
export function buildStudentTemplateContext(params: {
  student: Student;
  libraryName: string;
  upiId?: string;
  wifiDetails?: string;
  portalLink?: string;
  todayIso?: string;
}): InterpolateTemplateContext {
  const { student, libraryName, upiId, wifiDetails, portalLink } = params;
  const todayIso =
    params.todayIso ||
    new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
  const duePaise = getStudentBalancePaise(student);
  const endDate = student.activeMembership?.endDate?.slice(0, 10) || "";
  let daysRemaining = "0";
  if (endDate) {
    const diff = Math.ceil(
      (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) /
        86_400_000
    );
    daysRemaining = String(Math.max(0, diff));
  }

  return {
    memberName: student.fullName,
    libraryName,
    seatCode: student.activeMembership?.seatCode || "FLEX",
    shiftName: student.activeMembership?.shiftName || "Study Shift",
    dueAmount: formatPaise(duePaise),
    expiryDate: endDate || todayIso,
    daysRemaining,
    upiId: upiId?.trim() || "Available at desk",
    wifiDetails: wifiDetails?.trim() || "Available at desk",
    portalLink: portalLink?.trim() || "/student/login",
  };
}

/**
 * Picks the most relevant starter template for a member when opening the inline WhatsApp popover.
 */
export function pickDefaultTemplateIdForStudent(
  student: Student,
  templates: ReadonlyArray<CommunicationTemplate>,
  todayIso?: string
): string {
  const refIso =
    todayIso ||
    new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
  const duePaise = getStudentBalancePaise(student);
  if (duePaise > 0) {
    const dues = templates.find(
      (t) => t.id === "tpl-dues-reminder" || t.key === "DUES_REMINDER"
    );
    if (dues) return dues.id;
  }

  const bucket = getStudentFilterBucket(student, refIso);
  if (bucket === "NEEDS_ACTION") {
    const expiry = templates.find(
      (t) => t.id === "tpl-pass-expiring" || t.key === "PASS_EXPIRING"
    );
    if (expiry) return expiry.id;
  }

  return (
    templates.find((t) => t.id === "tpl-general-checkin")?.id ||
    templates[0]?.id ||
    "tpl-general-checkin"
  );
}

/**
 * Returns merged tenant templates (system defaults overridden/extended cleanly by tenant customizations).
 */
export function getCommunicationTemplates(
  db: StudySpaceDatabase,
  tenantId: string
): CommunicationTemplate[] {
  const stored = getTenantExtensionMeta(db, tenantId).communicationTemplates;
  if (!Array.isArray(stored) || stored.length === 0) {
    return DEFAULT_COMMUNICATION_TEMPLATES.map((t) => ({
      ...t,
      bodies: { ...t.bodies },
    }));
  }

  const customById = new Map(stored.map((t) => [t.id, t]));
  const merged: CommunicationTemplate[] = DEFAULT_COMMUNICATION_TEMPLATES.map(
    (def) => {
      const override = customById.get(def.id);
      if (!override) return { ...def, bodies: { ...def.bodies } };
      return {
        ...def,
        ...override,
        isSystem: true,
        metaTemplateName: def.metaTemplateName,
        bodies: {
          en: override.bodies?.en ?? def.bodies.en,
          hi: override.bodies?.hi ?? def.bodies.hi,
          mr: override.bodies?.mr ?? def.bodies.mr,
        },
      };
    }
  );

  for (const item of stored) {
    if (!DEFAULT_COMMUNICATION_TEMPLATES.some((d) => d.id === item.id)) {
      merged.push(item);
    }
  }

  return merged;
}

export function saveCommunicationTemplates(
  db: StudySpaceDatabase,
  tenantId: string,
  templates: CommunicationTemplate[]
): CommunicationTemplate[] {
  setTenantExtensionMeta(db, tenantId, (prev) => ({
    ...prev,
    communicationTemplates: templates,
  }));
  return getCommunicationTemplates(db, tenantId);
}

export function getCommunicationAutomationConfig(
  db: StudySpaceDatabase,
  tenantId: string
): CommunicationAutomationConfig {
  const stored = getTenantExtensionMeta(db, tenantId).communicationAutomation;
  if (!stored) return { ...DEFAULT_COMMUNICATION_AUTOMATION };
  return {
    ...DEFAULT_COMMUNICATION_AUTOMATION,
    ...stored,
    expiryLeadDays:
      Array.isArray(stored.expiryLeadDays) && stored.expiryLeadDays.length > 0
        ? stored.expiryLeadDays
        : DEFAULT_COMMUNICATION_AUTOMATION.expiryLeadDays,
  };
}

export function saveCommunicationAutomationConfig(
  db: StudySpaceDatabase,
  tenantId: string,
  config: Partial<CommunicationAutomationConfig>
): CommunicationAutomationConfig {
  let saved: CommunicationAutomationConfig = { ...DEFAULT_COMMUNICATION_AUTOMATION };
  setTenantExtensionMeta(db, tenantId, (prev) => {
    const current = prev.communicationAutomation ?? DEFAULT_COMMUNICATION_AUTOMATION;
    saved = {
      ...DEFAULT_COMMUNICATION_AUTOMATION,
      ...current,
      ...config,
      expiryLeadDays:
        Array.isArray(config.expiryLeadDays) && config.expiryLeadDays.length > 0
          ? config.expiryLeadDays
          : current.expiryLeadDays ?? DEFAULT_COMMUNICATION_AUTOMATION.expiryLeadDays,
      updatedAt: new Date().toISOString(),
    };
    return {
      ...prev,
      communicationAutomation: saved,
    };
  });
  return saved;
}
