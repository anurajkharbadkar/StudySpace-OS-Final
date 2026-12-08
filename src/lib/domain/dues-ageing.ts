import type { Student } from "@/types";
import { rupeesToPaise } from "@/lib/money";
import {
  TRANSLATIONS,
  formatInr,
  renderTemplate,
  type SupportedLocale,
} from "@/lib/i18n/translations";

export type AgeingBucket = "0-7d" | "8-15d" | "16-30d" | "30+d";
export type StandardAgeingBucket = "0-30d" | "31-60d" | "61-90d" | "90+d";

export interface DuesAgeingItem {
  studentId: string;
  studentName: string;
  studentCode: string;
  phone: string;
  seatCode: string;
  endDate: string;
  daysOverdue: number;
  bucket: AgeingBucket;
  standardBucket: StandardAgeingBucket;
  balanceDuePaise: number;
}

export interface DuesAgeingSummary {
  totalDuesPaise: number;
  buckets: Record<AgeingBucket, { count: number; totalPaise: number }>;
  standardBuckets: Record<StandardAgeingBucket, { count: number; totalPaise: number }>;
  items: DuesAgeingItem[];
}

function parseIsoDayUtc(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

export function computeDuesAgeing(
  students: ReadonlyArray<Student>,
  referenceDateIso?: string
): DuesAgeingSummary {
  const ref =
    referenceDateIso || new Date().toISOString().slice(0, 10);
  const refMs = parseIsoDayUtc(ref);

  const buckets: DuesAgeingSummary["buckets"] = {
    "0-7d": { count: 0, totalPaise: 0 },
    "8-15d": { count: 0, totalPaise: 0 },
    "16-30d": { count: 0, totalPaise: 0 },
    "30+d": { count: 0, totalPaise: 0 },
  };
  const standardBuckets: DuesAgeingSummary["standardBuckets"] = {
    "0-30d": { count: 0, totalPaise: 0 },
    "31-60d": { count: 0, totalPaise: 0 },
    "61-90d": { count: 0, totalPaise: 0 },
    "90+d": { count: 0, totalPaise: 0 },
  };

  const items: DuesAgeingItem[] = [];
  let totalDuesPaise = 0;

  for (const s of students) {
    const m = s.activeMembership;
    if (!m) continue;
    const duePaise = m.balanceDuePaise ?? rupeesToPaise(m.balanceDue || 0);
    if (duePaise <= 0) continue;

    const daysOverdue = Math.max(
      0,
      Math.round((refMs - parseIsoDayUtc(m.endDate)) / 86_400_000)
    );
    let bucket: AgeingBucket = "0-7d";
    if (daysOverdue > 30) bucket = "30+d";
    else if (daysOverdue > 15) bucket = "16-30d";
    else if (daysOverdue > 7) bucket = "8-15d";

    let standardBucket: StandardAgeingBucket = "0-30d";
    if (daysOverdue > 90) standardBucket = "90+d";
    else if (daysOverdue > 60) standardBucket = "61-90d";
    else if (daysOverdue > 30) standardBucket = "31-60d";

    buckets[bucket].count += 1;
    buckets[bucket].totalPaise += duePaise;
    standardBuckets[standardBucket].count += 1;
    standardBuckets[standardBucket].totalPaise += duePaise;
    totalDuesPaise += duePaise;

    items.push({
      studentId: s.id,
      studentName: s.fullName,
      studentCode: s.studentCode,
      phone: s.phone,
      seatCode: m.seatCode,
      endDate: m.endDate,
      daysOverdue,
      bucket,
      standardBucket,
      balanceDuePaise: duePaise,
    });
  }

  // Oldest due first (Section 10 Dues list guideline)
  items.sort((a, b) => b.daysOverdue - a.daysOverdue);

  return { totalDuesPaise, buckets, standardBuckets, items };
}

export function buildDuesReminderWhatsAppUrl(
  item: Pick<DuesAgeingItem, "studentName" | "phone" | "seatCode" | "balanceDuePaise">,
  locale: SupportedLocale = "en"
): string {
  const dict = TRANSLATIONS[locale] ?? TRANSLATIONS.en;
  const text = renderTemplate(dict.whatsapp.dueReminder, {
    name: item.studentName,
    amount: formatInr(item.balanceDuePaise / 100),
    seat: item.seatCode,
  });
  const digits = item.phone.replace(/\D/g, "");
  const e164 = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${e164}?text=${encodeURIComponent(text)}`;
}
