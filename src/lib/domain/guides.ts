import type { CanonicalUserRole } from "@/types";
import type { SupportedLocale } from "@/lib/i18n/translations";

export type GuideAccessScope = "ALL" | "NON_FRONT_DESK" | "OWNER_ONLY";

export interface LocalizedCopy {
  en: string;
  hi: string;
  mr: string;
}

export interface GuideTipItem {
  id: string;
  targetKey: string;
  title: LocalizedCopy;
  body: LocalizedCopy;
}

export interface GuideModuleDefinition {
  id: string;
  version: number;
  title: LocalizedCopy;
  intro: LocalizedCopy;
  access: GuideAccessScope;
  tips: GuideTipItem[]; // Max 4 tips per page (ON-G03)
  quickVideoLabel?: string;
}

export const GUIDE_MODULES: GuideModuleDefinition[] = [
  {
    id: "dashboard",
    version: 1,
    access: "ALL",
    title: {
      en: "Home overview",
      hi: "होम डैशबोर्ड",
      mr: "होम डॅशबोर्ड",
    },
    intro: {
      en: "Your day at a glance: who is inside, which fees are due, and what needs attention first.",
      hi: "आज का पूरा सार: कौन अंदर है, किसकी फीस बाकी है, और पहले क्या करना है।",
      mr: "आजचा संपूर्ण आढावा: कोण आत आहे, कोणाची फी बाकी आहे आणि आधी काय करायचे.",
    },
    tips: [
      {
        id: "focus",
        targetKey: "dashboard-focus",
        title: { en: "Needs your attention", hi: "तुरंत ध्यान दें", mr: "तात्काळ लक्ष द्या" },
        body: {
          en: "Pending fees, expiring passes, and waiting enquiries are ordered by urgency so you act fast.",
          hi: "बाकी फीस, खत्म होते पास और नई पूछताछ यहाँ प्राथमिकता से दिखती हैं।",
          mr: "थकीत फी, संपणारे पास आणि नवीन चौकश्या येथे प्राधान्याने दिसतात.",
        },
      },
      {
        id: "live",
        targetKey: "dashboard-live",
        title: { en: "Live seats right now", hi: "अभी की खाली सीटें", mr: "सध्याच्या मोकळ्या जागा" },
        body: {
          en: "See how many students are checked in and how many seats are free in each shift.",
          hi: "देखें कि अभी कितने छात्र अंदर हैं और हर शिफ्ट में कितनी सीटें खाली हैं।",
          mr: "सध्या किती विद्यार्थी आत आहेत आणि प्रत्येक शिफ्टमध्ये किती जागा मोकळ्या आहेत ते पहा.",
        },
      },
    ],
  },
  {
    id: "students",
    version: 1,
    access: "ALL",
    title: {
      en: "Student directory",
      hi: "छात्र सूची",
      mr: "विद्यार्थी यादी",
    },
    intro: {
      en: "Everyone who has ever joined, with their active pass, seat, and dues status.",
      hi: "अब तक जुड़े सभी छात्र, उनके पास, सीट और बकाया शुल्क की स्थिति के साथ।",
      mr: "आतापर्यंत जोडलेले सर्व विद्यार्थी, त्यांचा पास, सीट आणि बाकी शुल्कासह.",
    },
    tips: [
      {
        id: "search",
        targetKey: "students-controls",
        title: { en: "Find & filter quickly", hi: "नाम या फोन से खोजें", mr: "नाव किंवा फोनने शोधा" },
        body: {
          en: "Search by student name or phone, or tap Needs action to follow up on dues and expiring passes.",
          hi: "नाम या फोन से खोजें, या बकाया और खत्म होते पास देखने के लिए फिल्टर चुनें।",
          mr: "नाव किंवा फोनने शोधा, किंवा थकीत फी व संपणारे पास पाहण्यासाठी फिल्टर वापरा.",
        },
      },
      {
        id: "add",
        targetKey: "students-add",
        title: { en: "Admit or import", hi: "नया प्रवेश या इम्पोर्ट", mr: "नवीन प्रवेश किंवा इम्पोर्ट" },
        body: {
          en: "Add one student in 4 quick steps or import an existing CSV list cleanly.",
          hi: "नया छात्र जोड़ें या अपनी पुरानी CSV सूची से छात्रों को सीधे अपलोड करें।",
          mr: "नवीन विद्यार्थी जोडा किंवा जुन्या CSV यादीतून थेट इम्पोर्ट करा.",
        },
      },
    ],
  },
  {
    id: "memberships",
    version: 1,
    access: "ALL",
    title: {
      en: "Study passes",
      hi: "स्टडी पास",
      mr: "अभ्यास पास",
    },
    intro: {
      en: "Every active, expiring, and ended study pass, sorted so urgent renewals appear first.",
      hi: "सभी सक्रिय, खत्म हो रहे और समाप्त पास, ताकि रिन्यूअल वाले नाम सबसे ऊपर रहें।",
      mr: "सर्व सक्रिय, संपणारे आणि संपलेले पास, जेणेकरून नूतनीकरण आधी दिसेल.",
    },
    tips: [
      {
        id: "tabs",
        targetKey: "passes-controls",
        title: { en: "Filter by urgency", hi: "पास स्थिति के अनुसार देखें", mr: "पास स्थितीनुसार पहा" },
        body: {
          en: "Switch between Expiring, Dues, and Active passes, or tap a row to renew in two taps.",
          hi: "रिन्यूअल या बकाया पास देखने के लिए फिल्टर टैब बदलें और एक टैप में रिन्यू करें।",
          mr: "संपणारे किंवा बाकी पास पाहण्यासाठी फिल्टर बदला आणि दोन टॅपमध्ये नूतनीकरण करा.",
        },
      },
    ],
  },
  {
    id: "seats",
    version: 1,
    access: "ALL",
    title: {
      en: "Seat map",
      hi: "सीट मैप",
      mr: "सीट नकाशा",
    },
    intro: {
      en: "See every seat by shift — free, occupied, held, or blocked for maintenance.",
      hi: "शिफ्ट के अनुसार हर सीट देखें — खाली, भरी हुई, होल्ड या रखरखाव में।",
      mr: "शिफ्टनुसार प्रत्येक सीट पहा — मोकळी, भरलेली, होल्ड किंवा दुरुस्तीखाली.",
    },
    tips: [
      {
        id: "shift",
        targetKey: "seats-controls",
        title: { en: "Pick shift & floor", hi: "शिफ्ट और मंज़िल चुनें", mr: "शिफ्ट आणि मजला निवडा" },
        body: {
          en: "Check free desks for Morning, Afternoon, or Evening without double-booking any seat.",
          hi: "बिना किसी टकराव के हर शिफ्ट की खाली सीटें देखने के लिए ऊपर से शिफ्ट बदलें।",
          mr: "कोणत्याही गोंधळाशिवाय प्रत्येक शिफ्टमधील मोकळ्या जागा पाहण्यासाठी वरून शिफ्ट निवडा.",
        },
      },
      {
        id: "builder",
        targetKey: "seats-builder-link",
        title: { en: "Design rooms & rows", hi: "कमरे और सीट लेआउट बनाएं", mr: "खोल्या व सीट मांडणी करा" },
        body: {
          en: "Add floors, silent cabins, or open halls anytime without disturbing occupied seats.",
          hi: "किसी भी समय नई मंज़िल, साइलेंट केबिन या कमरों की सीट संख्या बदलें।",
          mr: "कधीही नवीन मजले, सायलेंट केबिन किंवा खोल्यांची मांडणी बदला.",
        },
      },
    ],
  },
  {
    id: "attendance",
    version: 1,
    access: "ALL",
    title: {
      en: "Attendance",
      hi: "उपस्थिति",
      mr: "उपस्थिती",
    },
    intro: {
      en: "Who is inside the reading room right now, who checked out, and who is past shift time.",
      hi: "अभी लाइब्रेरी में कौन उपस्थित है, किसने चेक-आउट किया और कौन ओवरस्टे कर रहा है।",
      mr: "सध्या अभ्यासिकेत कोण उपस्थित आहे, कोणी चेक-आउट केले आणि कोणाची वेळ संपली.",
    },
    tips: [
      {
        id: "punch",
        targetKey: "attendance-checkin",
        title: { en: "Fast check-in & check-out", hi: "त्वरित चेक-इन", mr: "जलद चेक-इन व चेक-आउट" },
        body: {
          en: "Students can scan the gate QR from their phone, or desk staff can mark check-in in one tap.",
          hi: "छात्र गेट QR स्कैन कर सकते हैं या डेस्क से एक टैप में चेक-इन दर्ज कर सकते हैं।",
          mr: "विद्यार्थी गेटवरील QR स्कॅन करू शकतात किंवा डेस्कवरून एका टॅपमध्ये नोंद करू शकतात.",
        },
      },
    ],
  },
  {
    id: "lockers",
    version: 1,
    access: "ALL",
    title: {
      en: "Lockers",
      hi: "लॉकर",
      mr: "लॉकर्स",
    },
    intro: {
      en: "Assign numbered lockers, track monthly rent and refundable key deposits, and record returns.",
      hi: "नंबर वाले लॉकर आवंटित करें, किराया व चाबी डिपॉज़िट संभालें और वापसी दर्ज करें।",
      mr: "क्रमांकित लॉकर्स द्या, मासिक भाडे व चावी डिपॉझिट पहा आणि परतफेड नोंदवा.",
    },
    tips: [
      {
        id: "grid",
        targetKey: "lockers-header",
        title: { en: "Quick locker numbering", hi: "लॉकर नंबर जोड़ें", mr: "लॉकर क्रमांक जोडा" },
        body: {
          en: "Create lockers by range (for example L-01 to L-30) and track key handback before closing a pass.",
          hi: "रेंज से लॉकर बनाएं और छात्र के जाने से पहले चाबी वापसी की पुष्टि करें।",
          mr: "रेंजद्वारे लॉकर्स तयार करा आणि विद्यार्थी जाताना चावी परत घेतल्याची नोंद ठेवा.",
        },
      },
    ],
  },
  {
    id: "payments",
    version: 1,
    access: "ALL",
    title: {
      en: "Payments & Receipts",
      hi: "फीस और रसीदें",
      mr: "शुल्क आणि पावत्या",
    },
    intro: {
      en: "All fees collected by cash, UPI, or card, with itemized receipts and cash drawer closings.",
      hi: "नकद, UPI या कार्ड से मिली हर फीस, डिजिटल रसीद और दैनिक कैश क्लोजिंग के साथ।",
      mr: "रोख, UPI किंवा कार्डद्वारे मिळालेली सर्व फी, डिजिटल पावती आणि दैनिक कॅश क्लोजिंगसह.",
    },
    tips: [
      {
        id: "closing",
        targetKey: "payments-header",
        title: { en: "Match cash drawer daily", hi: "रोकड़ मिलान करें", mr: "दैनिक रोकड ताळमेळ पहा" },
        body: {
          en: "At closing time, count notes cleanly against expected cash so discrepancies are flagged early.",
          hi: "दिन के अंत में गल्ले के नोट गिनकर कैश क्लोजिंग पूरी करें।",
          mr: "दिवसाच्या शेवटी नोटा मोजून कॅश क्लोजिंग पूर्ण करा.",
        },
      },
    ],
  },
  {
    id: "leads",
    version: 1,
    access: "ALL",
    title: {
      en: "Enquiries & Leads",
      hi: "पूछताछ व लीड्स",
      mr: "चौकश्या व लीड्स",
    },
    intro: {
      en: "Every walk-in, phone enquiry, and public page submission with follow-up reminders.",
      hi: "वॉक-इन, फोन कॉल और पब्लिक पेज से आने वाली हर पूछताछ, फॉलो-अप रिमाइंडर के साथ।",
      mr: "प्रत्यक्ष भेट, फोन व पब्लिक पेजवरून आलेल्या सर्व चौकश्या, फॉलो-अपसह.",
    },
    tips: [
      {
        id: "stage",
        targetKey: "leads-header",
        title: { en: "Turn visits into admissions", hi: "विज़िट को एडमिशन में बदलें", mr: "भेटीचे प्रवेशात रूपांतर करा" },
        body: {
          en: "Print your enquiry QR poster for the gate so visitors land straight in this pipeline.",
          hi: "गेट पर पूछताछ QR पोस्टर लगाएं ताकि हर विज़िटर की जानकारी सीधे यहाँ आए।",
          mr: "गेटवर चौकशी QR पोस्टर लावा जेणेकरून सर्व नोंदी थेट येथे येतील.",
        },
      },
    ],
  },
  {
    id: "notices",
    version: 1,
    access: "ALL",
    title: {
      en: "Notices & Reminders",
      hi: "सूचनाएँ और रिमाइंडर",
      mr: "सूचना आणि रिमाइंडर्स",
    },
    intro: {
      en: "Fee reminders, holiday announcements, and targeted alerts sent safely with student consent.",
      hi: "फीस रिमाइंडर, छुट्टी की सूचनाएँ और सहमति के साथ सुरक्षित संदेश।",
      mr: "फी रिमाइंडर्स, सुट्ट्यांच्या सूचना आणि संमतीनुसार संदेश.",
    },
    tips: [
      {
        id: "broadcast",
        targetKey: "notices-header",
        title: { en: "Respect quiet hours", hi: "शांत समय का ध्यान रखें", mr: "शांत तासांचे पालन करा" },
        body: {
          en: "Important holiday or maintenance notices post straight to every student's Student App feed.",
          hi: "ज़रूरी सूचनाएँ सीधे छात्रों के ऐप में दिखाई देती हैं।",
          mr: "महत्त्वाच्या सूचना थेट विद्यार्थ्यांच्या ॲपवर दिसतात.",
        },
      },
    ],
  },
  {
    id: "reports",
    version: 1,
    access: "NON_FRONT_DESK",
    title: {
      en: "Reports & Exports",
      hi: "रिपोर्ट और एक्सपोर्ट",
      mr: "अहवाल आणि एक्सपोर्ट",
    },
    intro: {
      en: "Monthly collections, shift occupancy, pending dues ageing, and CSV downloads for accounting.",
      hi: "मासिक आय, शिफ्ट ऑक्युपेंसी, बकाया एजिंग और अकाउंटिंग के लिए CSV डाउनलोड।",
      mr: "मासिक संकलन, शिफ्ट वापर, थकबाकी आणि हिशेबासाठी CSV डाउनलोड.",
    },
    tips: [
      {
        id: "exports",
        targetKey: "reports-header",
        title: { en: "Branch-wise CSVs", hi: "शाखा-वार डेटा एक्सपोर्ट", mr: "शाखानिहाय CSV एक्सपोर्ट" },
        body: {
          en: "Filter by date or branch and export clean GST-ready fee, student, and attendance sheets.",
          hi: "तारीख या शाखा चुनकर फीस, छात्र और उपस्थिति की शीट डाउनलोड करें।",
          mr: "तारीख किंवा शाखा निवडून फी, विद्यार्थी व उपस्थिती पत्रक डाउनलोड करा.",
        },
      },
    ],
  },
  {
    id: "settings",
    version: 1,
    access: "OWNER_ONLY",
    title: {
      en: "Library settings",
      hi: "लाइब्रेरी सेटिंग्स",
      mr: "अभ्यासिका सेटिंग्ज",
    },
    intro: {
      en: "Configure branches, public page links & photos, shifts, fee plans, staff access, and privacy.",
      hi: "शाखाएँ, पब्लिक पेज व फोटो लिंक, शिफ्ट, प्लान, स्टाफ अनुमतियाँ और गोपनीयता सेट करें।",
      mr: "शाखा, पब्लिक पेज व फोटो लिंक, शिफ्ट, शुल्क योजना, कर्मचारी हक्क आणि गोपनीयता सेट करा.",
    },
    tips: [
      {
        id: "branches",
        targetKey: "settings-tabs",
        title: { en: "Everything in one console", hi: "सभी मुख्य सेटिंग्स", mr: "सर्व सेटिंग्ज एकाच ठिकाणी" },
        body: {
          en: "Update your branch Google Drive photo links, shift rates, UPI ID, and staff permissions here.",
          hi: "यहाँ से पब्लिक पेज के फोटो लिंक, शिफ्ट शुल्क, UPI ID और स्टाफ रोल बदलें।",
          mr: "येथून पब्लिक पेज फोटो लिंक, शिफ्ट दर, UPI ID आणि कर्मचारी हक्क बदला.",
        },
      },
    ],
  },
];

export const DESK_FIRST_DAY_JOBS: Array<{
  id: string;
  label: LocalizedCopy;
  href: string;
}> = [
  {
    id: "admit",
    label: { en: "Admit a new student", hi: "नए छात्र का प्रवेश", mr: "नवीन विद्यार्थी प्रवेश" },
    href: "/admissions/new",
  },
  {
    id: "collect",
    label: { en: "Collect pending fee", hi: "बाकी फीस जमा करें", mr: "बाकी शुल्क घ्या" },
    href: "/payments?tab=dues",
  },
  {
    id: "checkin",
    label: { en: "Check a student in / out", hi: "छात्र चेक-इन / आउट", mr: "चेक-इन / चेक-आउट करा" },
    href: "/attendance",
  },
  {
    id: "renew",
    label: { en: "Renew an expiring pass", hi: "खत्म होता पास रिन्यू करें", mr: "संपणारा पास रिन्यू करा" },
    href: "/memberships?filter=expiring",
  },
  {
    id: "find",
    label: { en: "Find a student or seat", hi: "छात्र या सीट खोजें", mr: "विद्यार्थी किंवा सीट शोधा" },
    href: "/students",
  },
];

export function canRoleViewGuide(
  role: CanonicalUserRole,
  access: GuideAccessScope
): boolean {
  if (access === "ALL") return true;
  if (access === "OWNER_ONLY") {
    return role === "LIBRARY_OWNER" || role === "PLATFORM_ADMIN";
  }
  return role !== "FRONT_DESK_OPERATOR";
}

export function getGuideById(id: string): GuideModuleDefinition | undefined {
  return GUIDE_MODULES.find((g) => g.id === id);
}

export function resolveGuideForPathname(pathname?: string | null): GuideModuleDefinition | null {
  if (!pathname) return null;
  if (pathname === "/" || pathname.startsWith("/dashboard")) return getGuideById("dashboard") || null;
  if (/^\/students\/[^/]+$/.test(pathname)) return getGuideById("students") || null;
  if (pathname.startsWith("/students")) return getGuideById("students") || null;
  if (pathname.startsWith("/memberships")) return getGuideById("memberships") || null;
  if (pathname.startsWith("/seats")) return getGuideById("seats") || null;
  if (pathname.startsWith("/attendance")) return getGuideById("attendance") || null;
  if (pathname.startsWith("/lockers")) return getGuideById("lockers") || null;
  if (pathname.startsWith("/payments")) return getGuideById("payments") || null;
  if (pathname.startsWith("/leads")) return getGuideById("leads") || null;
  if (pathname.startsWith("/notices")) return getGuideById("notices") || null;
  if (pathname.startsWith("/reports")) return getGuideById("reports") || null;
  if (pathname.startsWith("/settings")) return getGuideById("settings") || null;
  return null;
}

export function pickLocalized(copy: LocalizedCopy, locale: SupportedLocale): string {
  return copy[locale] || copy.en;
}
