import type {
  AcousticZoneMode,
  AvailabilityDisplayMode,
  PublicBranchStatus,
  SafetyProofLevel,
  SelfAdmissionMode,
} from "@/types";

export interface PublicAmenityOption {
  id: string;
  label: string;
  hi: string;
  mr: string;
}

export const BRANCH_AMENITIES: PublicAmenityOption[] = [
  { id: "High-Speed Wi-Fi", label: "High-Speed Wi-Fi", hi: "हाई-स्पीड वाई-फाई", mr: "हाय-स्पीड वाय-फाय" },
  { id: "Dual-ISP Backup", label: "Dual-ISP Wi-Fi", hi: "डुअल-ISP वाई-फाई", mr: "ड्युअल-ISP वाय-फाय" },
  { id: "Central AC", label: "AC Study Hall", hi: "एसी स्टडी हॉल", mr: "एसी अभ्यास हॉल" },
  { id: "Power Socket", label: "Desk Power Socket", hi: "हर सीट पर चार्जिंग", mr: "प्रत्येक डेस्कवर पॉवर सॉकेट" },
  { id: "Reading Lamp", label: "Desk Lamp", hi: "डेस्क लैंप", mr: "डेस्क लॅम्प" },
  { id: "RO Drinking Water", label: "RO Drinking Water", hi: "आरओ पीने का पानी", mr: "आरओ पिण्याचे पाणी" },
  { id: "Personal Lockers", label: "Personal Lockers", hi: "व्यक्तिगत लॉकर", mr: "वैयक्तिक लॉकर" },
  { id: "Power Backup", label: "Inverter / DG Backup", hi: "पावर बैकअप", mr: "पॉवर बॅकअप" },
  { id: "Lunch Area", label: "Separate Lunch Area", hi: "अलग लंच एरिया", mr: "स्वतंत्र लंच एरिया" },
  { id: "Two-Wheeler Parking", label: "Parking Available", hi: "पार्किंग सुविधा", mr: "पार्किंग सुविधा" },
];

// C8 + C9: Safe-Walk check-out alerts belong to Phase 3 and must not appear until built.
export const BRANCH_SAFETY_BADGES: PublicAmenityOption[] = [
  { id: "CCTV", label: "CCTV in common areas", hi: "कॉमन एरिया में CCTV", mr: "सामायिक भागात CCTV" },
  { id: "NIGHT_LIGHTING", label: "Well-lit entry and exit", hi: "प्रवेश और निकास पर पर्याप्त रोशनी", mr: "प्रवेश व बाहेर पडताना पुरेसा प्रकाश" },
  { id: "WOMEN_ZONE", label: "Women-only zone or timings", hi: "महिला-विशेष ज़ोन या समय", mr: "महिला-विशेष विभाग किंवा वेळ" },
  { id: "NIGHT_STAFF", label: "Open late with staff present at night", hi: "रात में स्टाफ उपस्थिति", mr: "रात्री कर्मचाऱ्यांची उपस्थिती" },
  { id: "FIRE_SAFETY", label: "Fire safety certificate", hi: "फायर सेफ्टी प्रमाणपत्र", mr: "अग्निशमन सुरक्षा प्रमाणपत्र" },
  { id: "GUARDIAN_UPDATES", label: "Guardian updates for students under 18", hi: "18 से कम छात्रों के लिए अभिभावक अपडेट", mr: "18 वर्षांखालील विद्यार्थ्यांसाठी पालक अपडेट" },
  { id: "STAFF_POLICE_VERIFIED", label: "Staff police verification", hi: "स्टाफ पुलिस सत्यापन", mr: "कर्मचारी पोलीस पडताळणी" },
];

export const SAFETY_PROOF_LABELS: Record<SafetyProofLevel, string> = {
  OWNER_SAYS: "Owner says",
  PHOTO_SHOWN: "Photo shown",
  CHECKED: "StudySpace checked",
};

export const PUBLIC_BRANCH_STATUS_OPTIONS: Array<{
  value: PublicBranchStatus;
  label: string;
}> = [
  { value: "PUBLISHED", label: "Published (Live Library Website)" },
  { value: "PAUSED", label: "Enrollments Paused (Waitlist Only)" },
  { value: "DRAFT", label: "Draft (Hidden from Public)" },
];

export const AVAILABILITY_DISPLAY_OPTIONS: Array<{
  value: AvailabilityDisplayMode;
  label: string;
}> = [
  { value: "BANDS", label: "Bands only (Recommended)" },
  { value: "EXACT", label: "Exact counts (masks < 3)" },
  { value: "HIDDEN", label: "Hidden (Enquire for seats)" },
];

export const SELF_ADMISSION_MODE_OPTIONS: Array<{
  value: SelfAdmissionMode;
  label: string;
}> = [
  { value: "ONLINE_PAYMENT", label: "Online Registration + Instant Pay / Desk" },
  { value: "PAY_AT_DESK", label: "Online Registration (Pay at Desk Only)" },
  { value: "ENQUIRY_ONLY", label: "Enquiries & Visit Bookings Only" },
];

export const ACOUSTIC_MODE_LABELS: Record<AcousticZoneMode, string> = {
  SILENT: "Pin-Drop Silent",
  AUDIO_EARPHONES: "Video Lectures (Earphones)",
  DISCUSSION: "Discussion / Revision",
};

export const ACOUSTIC_MODE_OPTIONS: Array<{
  value: AcousticZoneMode;
  label: string;
}> = [
  { value: "SILENT", label: ACOUSTIC_MODE_LABELS.SILENT },
  { value: "AUDIO_EARPHONES", label: ACOUSTIC_MODE_LABELS.AUDIO_EARPHONES },
  { value: "DISCUSSION", label: ACOUSTIC_MODE_LABELS.DISCUSSION },
];

/**
 * Normalizes a pasted image link (including Google Drive share/view/open links
 * and Dropbox links) into a direct renderable HTTPS or relative URL. Rejects
 * unsafe schemes (`javascript:`, `data:`).
 */
export function normalizePublicImageUrl(raw?: string): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed.slice(0, 240);
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return "";
    }
    const host = parsed.hostname.toLowerCase();
    if (host === "drive.google.com" || host === "docs.google.com") {
      const pathMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,80})/);
      const queryId = parsed.searchParams.get("id");
      const fileId =
        pathMatch?.[1] ||
        (queryId && /^[a-zA-Z0-9_-]{10,80}$/.test(queryId) ? queryId : "");
      if (fileId) {
        return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1600`;
      }
      if (/\/folders\//i.test(parsed.pathname)) {
        return "";
      }
    }
    if (host === "www.dropbox.com" || host === "dropbox.com") {
      parsed.searchParams.set("raw", "1");
      parsed.searchParams.delete("dl");
      return parsed.toString().slice(0, 500);
    }
    return trimmed.slice(0, 500);
  } catch {
    return "";
  }
}

const ALLOWED_DATA_IMAGE_PREFIXES = [
  "data:image/png;base64,",
  "data:image/jpeg;base64,",
  "data:image/webp;base64,",
];

const ALLOWED_DATA_DOC_PREFIXES = [
  ...ALLOWED_DATA_IMAGE_PREFIXES,
  "data:application/pdf;base64,",
];

/**
 * Extracts a Google Drive file ID from either a share URL (`/file/d/<id>/view`, `?id=<id>`)
 * or a normalized `https://drive.google.com/thumbnail?id=<id>` URL.
 */
export function extractGoogleDriveFileId(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host !== "drive.google.com" && host !== "docs.google.com") return null;
    const pathMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,80})/);
    const queryId = parsed.searchParams.get("id");
    const fileId =
      pathMatch?.[1] ||
      (queryId && /^[a-zA-Z0-9_-]{10,80}$/.test(queryId) ? queryId : "");
    return fileId || null;
  } catch {
    return null;
  }
}

/**
 * Validates and normalizes either an uploaded base64 data URL (images or optional PDF)
 * OR a public HTTPS / Google Drive / Dropbox link. Returns `""` if invalid/unsafe.
 */
export function normalizeImageInputUrl(
  raw?: string,
  options?: { allowPdfDataUrl?: boolean; maxBytes?: number }
): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const maxBytes = options?.maxBytes ?? 2 * 1024 * 1024;
  const allowedPrefixes = options?.allowPdfDataUrl
    ? ALLOWED_DATA_DOC_PREFIXES
    : ALLOWED_DATA_IMAGE_PREFIXES;
  if (allowedPrefixes.some((p) => trimmed.startsWith(p))) {
    return Buffer.byteLength(trimmed, "utf8") <= maxBytes ? trimmed : "";
  }
  return normalizePublicImageUrl(trimmed);
}

export const RESERVED_PUBLIC_SLUGS = new Set([
  "admin",
  "api",
  "auth",
  "b",
  "c",
  "dashboard",
  "dev",
  "enquire",
  "expenses",
  "help",
  "helpdesk",
  "join",
  "leads",
  "login",
  "memberships",
  "payments",
  "privacy",
  "reports",
  "request-demo",
  "robots",
  "seats",
  "settings",
  "sitemap",
  "start-trial",
  "student",
  "students",
]);

export function validatePublicBranchSlug(raw?: string): {
  ok: boolean;
  slug?: string;
  error?: string;
} {
  if (!raw || !raw.trim()) {
    return { ok: true, slug: undefined };
  }
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (clean.length < 3 || clean.length > 40) {
    return {
      ok: false,
      error: "Public slug must be 3 to 40 lowercase letters, numbers, or hyphens.",
    };
  }
  if (RESERVED_PUBLIC_SLUGS.has(clean)) {
    return {
      ok: false,
      error: `'${clean}' is a reserved platform path and cannot be used as a branch slug.`,
    };
  }
  return { ok: true, slug: clean };
}

export function isPreviousSlugActive(changedAtIso?: string, nowMs = Date.now()): boolean {
  if (!changedAtIso) return false;
  const changedMs = Date.parse(changedAtIso);
  if (Number.isNaN(changedMs)) return false;
  return nowMs - changedMs <= 365 * 86_400_000;
}
