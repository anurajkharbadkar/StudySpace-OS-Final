import { IST_OFFSET_MINUTES } from "./overstay";

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export type ReferencePoint = Date | string | null | undefined;

/**
 * Masks sensitive phone digits for list views and seat drawers (`******4321`).
 */
export function maskPhone(phone?: string | null): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 4) return "******";
  return `******${digits.slice(-4)}`;
}

/**
 * Returns today's YYYY-MM-DD calendar date in IST (+05:30).
 * Call inside event handlers or useEffect hooks (not during SSR component render).
 */
export function getTodayIstDateString(now: Date = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MINUTES * 60_000)
    .toISOString()
    .slice(0, 10);
}

/**
 * Adds a signed calendar-day offset to a YYYY-MM-DD date string in UTC-safe date arithmetic.
 */
export function addDaysIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function resolveReferenceIso(ref?: ReferencePoint): string | null {
  if (!ref) return null;
  if (typeof ref === "string") return extractIsoDatePart(ref);
  if (!Number.isNaN(ref.getTime())) return getTodayIstDateString(ref);
  return null;
}

/**
 * Parses YYYY-MM-DD calendar date in IST (+05:30) from date or full ISO timestamp strings.
 */
export function extractIsoDatePart(input?: string | null): string | null {
  if (!input || typeof input !== "string") return null;
  const trimmed = input.trim();
  if (/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return getTodayIstDateString(parsed);
    }
  }
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

/**
 * Extracts readable time portion ("11:20 AM" or "09:30") in IST from timestamps or date strings.
 */
export function extractTimePart(input?: string | null): string | null {
  if (!input || typeof input !== "string") return null;
  const trimmed = input.trim();
  const twelve = trimmed.match(/(\d{1,2}:\d{2}\s*(?:AM|PM))/i);
  if (twelve) return twelve[1].toUpperCase();
  if (/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      const ist = new Date(parsed.getTime() + IST_OFFSET_MINUTES * 60_000);
      const h24 = ist.getUTCHours();
      const mins = String(ist.getUTCMinutes()).padStart(2, "0");
      const suffix = h24 >= 12 ? "PM" : "AM";
      const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
      return `${String(h12).padStart(2, "0")}:${mins} ${suffix}`;
    }
  }
  const isoTime = trimmed.match(/T(\d{2}:\d{2})/);
  if (isoTime) return isoTime[1];
  return null;
}

/**
 * Computes signed integer day difference between target YYYY-MM-DD and reference YYYY-MM-DD.
 */
export function diffCalendarDays(targetIso: string, referenceIso: string): number {
  const [ty, tm, td] = targetIso.split("-").map(Number);
  const [ry, rm, rd] = referenceIso.split("-").map(Number);
  const targetMs = Date.UTC(ty, tm - 1, td);
  const refMs = Date.UTC(ry, rm - 1, rd);
  return Math.round((targetMs - refMs) / 86_400_000);
}

/**
 * Formats YYYY-MM-DD (or timestamp starting with YYYY-MM-DD) as "20 Oct".
 * Appends the 4-digit year only when the date is more than ~6 months (180 days)
 * away from `ref`, avoiding repeated year clutter across rolling renewals.
 */
export function formatShortDate(input?: string | null, ref?: ReferencePoint): string {
  const iso = extractIsoDatePart(input);
  if (!iso) return input?.trim() || "N/A";
  const [y, m, d] = iso.split("-").map(Number);
  const monthLabel = MONTHS_SHORT[(m - 1) % 12] ?? String(m);
  const refIso = resolveReferenceIso(ref);
  if (!refIso) return `${d} ${monthLabel}`;
  const daysAway = Math.abs(diffCalendarDays(iso, refIso));
  return daysAway > 180 ? `${d} ${monthLabel} ${y}` : `${d} ${monthLabel}`;
}

/**
 * Formats "2026-09-21 11:20 AM" as "21 Sep, 11:20 AM" without cutting off time.
 */
export function formatShortDateTime(input?: string | null, ref?: ReferencePoint): string {
  const dateLabel = formatShortDate(input, ref);
  const timeLabel = extractTimePart(input);
  return timeLabel ? `${dateLabel}, ${timeLabel}` : dateLabel;
}

/**
 * Formats day section headers ("Today", "Yesterday", or "21 Sep").
 * Requires explicit reference date/ISO string so SSR prerendering stays deterministic.
 */
export function formatDayGroupLabel(input?: string | null, ref?: ReferencePoint): string {
  const iso = extractIsoDatePart(input);
  if (!iso) return "Earlier";
  const refIso = resolveReferenceIso(ref);
  if (!refIso) return formatShortDate(iso);
  const delta = diffCalendarDays(iso, refIso);
  if (delta === 0) return "Today";
  if (delta === -1) return "Yesterday";
  return formatShortDate(iso, refIso);
}

/**
 * Converts raw minute counts into concise human durations ("45m", "3h 20m", "2d 4h").
 */
export function formatCompactDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return "0m";
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded}m`;
  if (rounded < 1440) {
    const hrs = Math.floor(rounded / 60);
    const mins = rounded % 60;
    return mins > 0 ? `${hrs}h ${String(mins).padStart(2, "0")}m` : `${hrs}h`;
  }
  const days = Math.floor(rounded / 1440);
  const remHours = Math.floor((rounded % 1440) / 60);
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

/**
 * Computes human-readable membership expiry summary ("3 days left", "Ends 20 Oct", "Ended 2d ago").
 */
export function formatRelativeMembershipEnd(
  endDate?: string | null,
  ref?: ReferencePoint
): {
  keyValue: string;
  keyUnit: string;
  compactLabel: string;
  summaryText: string;
  daysRemaining: number | null;
  isExpired: boolean;
  isExpiringSoon: boolean;
} {
  const iso = extractIsoDatePart(endDate);
  if (!iso) {
    return {
      keyValue: "Active",
      keyUnit: "",
      compactLabel: "No expiry",
      summaryText: "No end date",
      daysRemaining: null,
      isExpired: false,
      isExpiringSoon: false,
    };
  }

  const refIso = resolveReferenceIso(ref);
  const shortDate = formatShortDate(iso, refIso);
  if (!refIso) {
    return {
      keyValue: shortDate,
      keyUnit: "ends",
      compactLabel: `Ends ${shortDate}`,
      summaryText: `Ends ${shortDate}`,
      daysRemaining: null,
      isExpired: false,
      isExpiringSoon: false,
    };
  }

  const days = diffCalendarDays(iso, refIso);

  if (days < 0) {
    const ago = Math.abs(days);
    if (ago > 30) {
      return {
        keyValue: shortDate,
        keyUnit: "ended",
        compactLabel: `Ended ${shortDate}`,
        summaryText: `Ended ${shortDate}`,
        daysRemaining: days,
        isExpired: true,
        isExpiringSoon: false,
      };
    }
    return {
      keyValue: String(ago),
      keyUnit: ago === 1 ? "day over" : "days over",
      compactLabel: `${ago}d over`,
      summaryText: `Ended ${ago} ${ago === 1 ? "day" : "days"} ago`,
      daysRemaining: days,
      isExpired: true,
      isExpiringSoon: false,
    };
  }

  if (days === 0) {
    return {
      keyValue: "Today",
      keyUnit: "ends",
      compactLabel: "Ends today",
      summaryText: "Ends today",
      daysRemaining: 0,
      isExpired: false,
      isExpiringSoon: true,
    };
  }

  if (days <= 7) {
    return {
      keyValue: String(days),
      keyUnit: days === 1 ? "day left" : "days left",
      compactLabel: `${days}d left`,
      summaryText: `Expires in ${days} ${days === 1 ? "day" : "days"}`,
      daysRemaining: days,
      isExpired: false,
      isExpiringSoon: true,
    };
  }

  return {
    keyValue: shortDate,
    keyUnit: "ends",
    compactLabel: `Ends ${shortDate}`,
    summaryText: `Ends ${shortDate}`,
    daysRemaining: days,
    isExpired: false,
    isExpiringSoon: false,
  };
}

/**
 * Converts payment method enum values to readable labels ("UPI", "Cash", "Bank transfer").
 */
export function formatPaymentMethodLabel(method?: string | null): string {
  switch ((method || "").toUpperCase()) {
    case "UPI":
      return "UPI";
    case "CASH":
      return "Cash";
    case "CARD":
      return "Card";
    case "BANK_TRANSFER":
      return "Bank transfer";
    default:
      return method || "Other";
  }
}

/**
 * Formats expense categories into readable sentence case.
 */
export function formatExpenseCategoryLabel(category?: string | null): string {
  switch ((category || "").toUpperCase()) {
    case "RENT":
      return "Rent";
    case "ELECTRICITY":
      return "Electricity";
    case "INTERNET":
      return "Internet";
    case "SALARY":
      return "Salaries";
    case "MAINTENANCE":
      return "Maintenance";
    case "REFRESHMENTS":
      return "Refreshments";
    case "OTHER":
      return "Other";
    default:
      return category || "Other";
  }
}

/**
 * Strips non-digit characters for tolerant phone substring matching.
 */
export function normalizePhoneDigits(value?: string | null): string {
  return String(value ?? "").replace(/\D/g, "");
}

/**
 * Matches a search query against text fields (trimmed, case-insensitive) and optional
 * phone fields (digits-normalized for phone-like queries such as "+91 98765").
 */
export function matchesSearchQuery(
  query: string,
  textFields: ReadonlyArray<string | number | null | undefined>,
  phoneFields: ReadonlyArray<string | null | undefined> = []
): boolean {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return true;

  for (const field of textFields) {
    if (field != null && String(field).toLowerCase().includes(trimmed)) {
      return true;
    }
  }

  const queryDigits = normalizePhoneDigits(trimmed);
  const isPhoneLikeQuery = queryDigits.length > 0 && !/[a-z]/i.test(trimmed);

  for (const phone of phoneFields) {
    if (!phone) continue;
    if (phone.toLowerCase().includes(trimmed)) return true;
    if (isPhoneLikeQuery && normalizePhoneDigits(phone).includes(queryDigits)) {
      return true;
    }
  }

  return false;
}
