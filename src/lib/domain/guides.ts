import type { CanonicalUserRole } from "@/types";
import type { SupportedLocale } from "@/lib/i18n/translations";
import type { ToggleableModuleKey } from "@/lib/domain/workspace-modules";

export type GuideAccessScope = "ALL" | "NON_FRONT_DESK" | "OWNER_ONLY";

export interface LocalizedCopy {
  en: string;
  hi: string;
  mr: string;
}

export interface GuideTipItem {
  id: string;
  targetKey?: string;
  title: LocalizedCopy;
  body: LocalizedCopy;
}

export interface GuideModuleDefinition {
  id: string;
  version: number;
  title: LocalizedCopy;
  intro: LocalizedCopy;
  access: GuideAccessScope;
  moduleKey?: ToggleableModuleKey;
  tips: GuideTipItem[]; // Max 4 tips per page (ON-G03)
  quickVideoLabel?: string;
}

export const GUIDE_MODULES: GuideModuleDefinition[] = [
  {
    id: "dashboard",
    version: 2,
    access: "ALL",
    title: {
      en: "Home & workspace tour",
      hi: "होम और मुख्य मॉड्यूल",
      mr: "होम आणि मुख्य विभाग",
    },
    intro: {
      en: "Your daily priorities on Home plus a quick briefing of your core workspace modules.",
      hi: "आज के ज़रूरी काम और लाइब्रेरी के मुख्य मॉड्यूल की संक्षिप्त जानकारी।",
      mr: "आजची महत्त्वाची कामे आणि अभ्यासिकेच्या मुख्य विभागांची थोडक्यात ओळख.",
    },
    tips: [
      {
        id: "focus",
        targetKey: "dashboard-focus",
        title: {
          en: "Action inbox & daily priorities",
          hi: "एक्शन इनबॉक्स और प्राथमिकताएं",
          mr: "ॲक्शन इनबॉक्स व प्राधान्य कामे",
        },
        body: {
          en: "Urgent dues, expiring passes, self-enrollments, and open setup tasks appear here automatically so you act first.",
          hi: "बाकी फीस, खत्म होते पास, नए आवेदन और अधूरे सेटअप कार्य यहाँ सबसे ऊपर दिखते हैं।",
          mr: "थकीत फी, संपणारे पास, नवीन अर्ज आणि अपूर्ण सेटअप कामे येथे प्राधान्याने दिसतात.",
        },
      },
      {
        id: "seats-module",
        targetKey: "nav-seats",
        title: {
          en: "Seat Map & rooms",
          hi: "सीट मैप और कमरे",
          mr: "सीट नकाशा आणि खोल्या",
        },
        body: {
          en: "View live free and occupied desks by floor or room, customize rows, hold seats, and mark maintenance cleanly.",
          hi: "मंज़िल और कमरे के अनुसार खाली व भरी सीटें देखें, लेआउट बदलें, होल्ड लगाएं या मेंटेनेंस चिह्नित करें।",
          mr: "मजला व खोलीनुसार मोकळ्या आणि भरलेल्या जागा पहा, मांडणी बदला किंवा सीट होल्ड करा.",
        },
      },
      {
        id: "students-module",
        targetKey: "nav-students",
        title: {
          en: "Members, enrollments & passes",
          hi: "छात्र, नामांकन और पास",
          mr: "विद्यार्थी, नोंदणी आणि पास",
        },
        body: {
          en: "Enroll new members in 4 quick steps, review self-join applications, pause or renew passes, and track dues.",
          hi: "4 आसान चरणों में नया नामांकन करें, ऑनलाइन आवेदन जांचें, पास रिन्यू करें और छात्र विवरण देखें।",
          mr: "४ सोप्या टप्प्यांत नोंदणी करा, ऑनलाइन अर्ज तपासा आणि पास नूतनीकरण करा.",
        },
      },
      {
        id: "payments-module",
        targetKey: "nav-payments",
        title: {
          en: "Payments, receipts & closings",
          hi: "फीस, रसीदें और कैश क्लोजिंग",
          mr: "फी, पावत्या आणि कॅश क्लोजिंग",
        },
        body: {
          en: "Collect cash, UPI, or card fees with itemized receipts and reconcile your cash drawer at closing time.",
          hi: "नकद, UPI या कार्ड से फीस दर्ज करें, डिजिटल रसीद दें और दिन के अंत में कैश मिलान करें।",
          mr: "रोख, UPI किंवा कार्डद्वारे शुल्क घ्या, पावती द्या आणि दिवसाच्या शेवटी कॅश ताळमेळ पहा.",
        },
      },
    ],
  },
  {
    id: "students",
    version: 1,
    access: "ALL",
    title: {
      en: "Member directory",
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
          en: "Search by member name, code, or phone, or tap Needs action to follow up on dues and expiring passes.",
          hi: "नाम, कोड या फोन से खोजें, या बकाया और खत्म होते पास देखने के लिए फिल्टर चुनें।",
          mr: "नाव, कोड किंवा फोनने शोधा, किंवा थकीत फी व संपणारे पास पाहण्यासाठी फिल्टर वापरा.",
        },
      },
      {
        id: "add",
        targetKey: "students-add",
        title: { en: "Admit or import", hi: "नया प्रवेश या इम्पोर्ट", mr: "नवीन प्रवेश किंवा इम्पोर्ट" },
        body: {
          en: "Add one member in 4 quick steps or import an existing Excel/CSV register cleanly.",
          hi: "नया छात्र जोड़ें या अपनी पुरानी Excel/CSV सूची से छात्रों को सीधे अपलोड करें।",
          mr: "नवीन विद्यार्थी जोडा किंवा जुन्या Excel/CSV यादीतून थेट इम्पोर्ट करा.",
        },
      },
      {
        id: "profile",
        targetKey: "students-list",
        title: { en: "Open profile, pass & dues", hi: "प्रोफ़ाइल और बकाया खोलें", mr: "प्रोफाइल, पास व थकबाकी पहा" },
        body: {
          en: "Tap any member row to collect balance dues, print a receipt, pause a pass, or send a WhatsApp reminder.",
          hi: "किसी भी छात्र पर टैप करके बाकी फीस लें, रसीद डाउनलोड करें या WhatsApp रिमाइंडर भेजें।",
          mr: "कोणत्याही विद्यार्थ्यावर टॅप करून बाकी फी भरा, पावती काढा किंवा WhatsApp रिमाइंडर पाठवा.",
        },
      },
    ],
  },
  {
    id: "admissions",
    version: 1,
    access: "ALL",
    title: {
      en: "Enrollments & online requests",
      hi: "नामांकन और ऑनलाइन आवेदन",
      mr: "नोंदणी आणि ऑनलाइन अर्ज",
    },
    intro: {
      en: "Approve member self-enrollments from your QR/join link and onboard walk-ins cleanly.",
      hi: "QR/जॉइन लिंक से आए छात्र आवेदनों को मंज़ूरी दें और वॉक-इन नामांकन पूरा करें।",
      mr: "QR/जॉईन लिंकद्वारे आलेले नोंदणी अर्ज मंजूर करा आणि नवीन नोंदणी पूर्ण करा.",
    },
    tips: [
      {
        id: "queue",
        title: { en: "Desk intake & self-join queue", hi: "ऑनलाइन और डेस्क नामांकन", mr: "ऑनलाइन आणि डेस्क नोंदणी" },
        body: {
          en: "Verify UTR/screenshots and assign seats for self-registered members before activating their pass.",
          hi: "ऑनलाइन आए छात्रों का भुगतान जांचें और पास शुरू करने से पहले सीट आवंटित करें।",
          mr: "ऑनलाइन नोंदणी केलेल्या विद्यार्थ्यांची फी तपासा आणि पास सुरू करण्यापूर्वी सीट द्या.",
        },
      },
      {
        id: "summary",
        targetKey: "admissions-queue",
        title: { en: "Track pending approvals", hi: "लंबित आवेदन देखें", mr: "प्रलंबित अर्ज पहा" },
        body: {
          en: "Filter pending payment verifications from completed enrollments so no walk-in is kept waiting.",
          hi: "लंबित भुगतान और पूरे हो चुके नामांकन अलग देखें ताकि कोई आवेदन छूट न जाए।",
          mr: "प्रलंबित पेमेंट आणि पूर्ण नोंदण्या वेगळ्या पहा जेणेकरून कोणताही अर्ज राहणार नाही.",
        },
      },
    ],
  },
  {
    id: "memberships",
    version: 1,
    access: "ALL",
    title: {
      en: "Active members",
      hi: "सक्रिय सदस्य",
      mr: "सक्रिय सदस्य",
    },
    intro: {
      en: "Every active, expiring, and ended member plan, sorted so urgent renewals appear first.",
      hi: "सभी सक्रिय, खत्म हो रहे और समाप्त सदस्य प्लान, ताकि रिन्यूअल वाले नाम सबसे ऊपर रहें।",
      mr: "सर्व सक्रिय, संपणारे आणि संपलेले सदस्य प्लॅन, जेणेकरून नूतनीकरण आधी दिसेल.",
    },
    tips: [
      {
        id: "tabs",
        targetKey: "passes-controls",
        title: { en: "Filter by urgency", hi: "सदस्य स्थिति के अनुसार देखें", mr: "सदस्य स्थितीनुसार पहा" },
        body: {
          en: "Switch between Needs action, Active, and Ended members, or search by member name or seat code.",
          hi: "रिन्यूअल या बकाया सदस्य देखने के लिए फिल्टर बदलें या नाम और सीट से खोजें।",
          mr: "संपणारे किंवा बाकी सदस्य पाहण्यासाठी फिल्टर बदला किंवा नाव व सीट कोडने शोधा.",
        },
      },
      {
        id: "actions",
        targetKey: "passes-list",
        title: { en: "Renew, pause, or switch seat", hi: "रिन्यू, पॉज़ या सीट बदलें", mr: "नूतनीकरण, पॉझ किंवा सीट बदला" },
        body: {
          en: "Tap any member row to renew for the next cycle, collect pending balance, or change seat cleanly.",
          hi: "किसी भी सदस्य पर टैप करके अगला चक्र रिन्यू करें, बाकी फीस लें या सीट बदलें।",
          mr: "कोणत्याही सदस्यावर टॅप करून नूतनीकरण करा, बाकी फी घ्या किंवा सीट बदला.",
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
        title: { en: "Switch floor, room & shift", hi: "मंज़िल, कमरा और शिफ्ट चुनें", mr: "मजला, खोली व शिफ्ट निवडा" },
        body: {
          en: "View live free desks per room or shift without double-booking any seat.",
          hi: "बिना किसी टकराव के हर कमरा और शिफ्ट की खाली सीटें देखें।",
          mr: "कोणत्याही गोंधळाशिवाय प्रत्येक खोली आणि शिफ्टमधील मोकळ्या जागा पहा.",
        },
      },
      {
        id: "builder",
        targetKey: "seats-builder-link",
        title: { en: "Customize rooms & layout", hi: "कमरे और सीट लेआउट बनाएं", mr: "खोल्या व सीट मांडणी करा" },
        body: {
          en: "Add floors, silent cabins, aisles, or rows anytime without disturbing occupied seats.",
          hi: "किसी भी समय नई मंज़िल, साइलेंट केबिन, गलियारे या सीटें जोड़ें।",
          mr: "कधीही नवीन मजले, सायलेंट केबिन, रस्ते किंवा सीट मांडणी बदला.",
        },
      },
      {
        id: "grid",
        targetKey: "seats-grid",
        title: { en: "Tap any seat to act", hi: "सीट पर टैप करके कार्रवाई करें", mr: "सीटवर टॅप करून कृती करा" },
        body: {
          en: "Assign an available seat, place a temporary hold, reassign a member, or mark maintenance.",
          hi: "खाली सीट आवंटित करें, होल्ड लगाएं, सीट बदलें या मेंटेनेंस चिह्नित करें।",
          mr: "मोकळी सीट द्या, होल्ड ठेवा, विद्यार्थी बदला किंवा दुरुस्तीसाठी चिन्हांकित करा.",
        },
      },
    ],
  },
  {
    id: "attendance",
    version: 1,
    access: "ALL",
    moduleKey: "attendance",
    title: {
      en: "Gate Check-In",
      hi: "गेट चेक-इन",
      mr: "गेट चेक-इन",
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
        title: { en: "Fast check-in & check-out", hi: "त्वरित चेक-इन और आउट", mr: "जलद चेक-इन व चेक-आउट" },
        body: {
          en: "Members can scan the gate QR from their phone, or desk staff can mark check-in in one tap.",
          hi: "छात्र गेट QR स्कैन कर सकते हैं या डेस्क से एक टैप में चेक-इन दर्ज कर सकते हैं।",
          mr: "विद्यार्थी गेटवरील QR स्कॅन करू शकतात किंवा डेस्कवरून एका टॅपमध्ये नोंद करू शकतात.",
        },
      },
      {
        id: "controls",
        targetKey: "attendance-controls",
        title: { en: "Filter inside & overstay alerts", hi: "अंदर और ओवरस्टे सूची देखें", mr: "आतील विद्यार्थी व ओव्हरस्टे पहा" },
        body: {
          en: "Check who is currently inside or has exceeded shift hours so desk handovers stay accurate.",
          hi: "अभी अंदर मौजूद छात्रों या शिफ्ट से ज़्यादा समय से बैठे छात्रों को तुरंत फ़िल्टर करें।",
          mr: "सध्या आत असलेले किंवा शिफ्टपेक्षा जास्त वेळ थांबलेले विद्यार्थी लगेच तपासा.",
        },
      },
    ],
  },
  {
    id: "lockers",
    version: 1,
    access: "ALL",
    moduleKey: "lockers",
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
        title: { en: "Bulk-create numbered lockers", hi: "एक साथ लॉकर जोड़ें", mr: "एकत्र लॉकर्स तयार करा" },
        body: {
          en: "Create lockers by range (for example L-01 to L-30) with default monthly rent and key deposit.",
          hi: "रेंज से लॉकर बनाएं (जैसे L-01 से L-30) और मासिक किराया व चाबी डिपॉज़िट तय करें।",
          mr: "रेंजद्वारे लॉकर्स तयार करा (उदा. L-01 ते L-30) आणि भाडे व चावी डिपॉझिट ठरवा.",
        },
      },
      {
        id: "controls",
        targetKey: "lockers-controls",
        title: { en: "Assign & record key returns", hi: "आवंटन और चाबी वापसी", mr: "वाटप आणि चावी परतफेड" },
        body: {
          en: "Filter free vs occupied lockers and confirm key handback before refunding deposits.",
          hi: "खाली और भरे लॉकर अलग देखें और डिपॉज़िट वापस करने से पहले चाबी वापसी दर्ज करें।",
          mr: "रिकामे व भरलेले लॉकर्स पहा आणि डिपॉझिट परत करण्यापूर्वी चावी परत घ्या.",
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
        title: { en: "Record fees & itemized receipts", hi: "फीस दर्ज करें व रसीद दें", mr: "फी नोंदवा व पावती द्या" },
        body: {
          en: "Collect cash, UPI, or card payments, print GST-ready receipts, or open Daily Closing.",
          hi: "नकद, UPI या कार्ड से फीस लें, रसीद निकालें या दैनिक कैश क्लोजिंग खोलें।",
          mr: "रोख, UPI किंवा कार्डद्वारे शुल्क घ्या, पावती काढा किंवा दैनिक कॅश क्लोजिंग पहा.",
        },
      },
      {
        id: "search",
        targetKey: "payments-controls",
        title: { en: "Match cash drawer & search UTR", hi: "रसीद व UTR खोजें", mr: "पावती व UTR शोधा" },
        body: {
          en: "Filter by Cash, UPI, or Card, search by receipt code or UTR, and reconcile notes at closing.",
          hi: "भुगतान के माध्यम से फ़िल्टर करें, रसीद या UTR खोजें और दिन के अंत में मिलान करें।",
          mr: "पेमेंट प्रकारानुसार फिल्टर करा, पावती किंवा UTR शोधा आणि दिवसाच्या शेवटी ताळमेळ पहा.",
        },
      },
    ],
  },
  {
    id: "leads",
    version: 1,
    access: "ALL",
    moduleKey: "leads",
    title: {
      en: "Enquiries",
      hi: "पूछताछ",
      mr: "चौकश्या",
    },
    intro: {
      en: "Every walk-in, phone enquiry, and public page submission with follow-up reminders.",
      hi: "वॉक-इन, फोन कॉल और पब्लिक पेज से आने वाली हर पूछताछ, फॉलो-अप रिमाइंडर के साथ।",
      mr: "प्रत्यक्ष भेट, फोन व पब्लिक पेजवरून आलेल्या सर्व चौकश्या, फॉलो-अपसह.",
    },
    tips: [
      {
        id: "stage",
        title: { en: "Turn visits into enrollments", hi: "विज़िट को नामांकन में बदलें", mr: "भेटीचे नोंदणीत रूपांतर करा" },
        body: {
          en: "Add walk-in enquiries or print your gate QR poster so visitors land straight in this pipeline.",
          hi: "वॉक-इन जोड़ें या गेट पर QR पोस्टर लगाएं ताकि हर विज़िटर की जानकारी सीधे यहाँ आए।",
          mr: "प्रत्यक्ष चौकशी नोंदवा किंवा गेटवर QR पोस्टर लावा जेणेकरून सर्व नोंदी थेट येथे येतील.",
        },
      },
      {
        id: "controls",
        targetKey: "leads-controls",
        title: { en: "Filter hot enquiries & convert fast", hi: "मुख्य पूछताछ फ़िल्टर करें", mr: "महत्त्वाच्या चौकश्या फिल्टर करा" },
        body: {
          en: "Focus on overdue follow-ups and convert ready prospects into a member enrollment in one click.",
          hi: "फॉलो-अप वाली पूछताछ को प्राथमिकता दें और तैयार छात्रों को एक क्लिक में नामांकन करें।",
          mr: "प्रलंबित फॉलो-अप तपासा आणि तयार विद्यार्थ्यांची एका क्लिकमध्ये नोंदणी करा.",
        },
      },
    ],
  },
  {
    id: "waitlist",
    version: 1,
    access: "ALL",
    moduleKey: "waitlist",
    title: {
      en: "Seat Waitlist",
      hi: "सीट प्रतीक्षा सूची",
      mr: "सीट प्रतीक्षा यादी",
    },
    intro: {
      en: "Queue members waiting for a full shift or cabin and admit them the moment a seat opens.",
      hi: "भरी हुई शिफ्ट या केबिन के लिए प्रतीक्षारत छात्रों को जोड़ें और सीट खाली होते ही प्रवेश दें।",
      mr: "भरलेल्या शिफ्ट किंवा केबिनसाठी प्रतीक्षेत असलेले विद्यार्थी नोंदवा आणि जागा होताच प्रवेश द्या.",
    },
    tips: [
      {
        id: "queue",
        title: { en: "Never lose a full-shift enquiry", hi: "प्रतीक्षा सूची में नाम जोड़ें", mr: "प्रतीक्षा यादीत नोंद करा" },
        body: {
          en: "Capture preferred shift and room details whenever your reading hall hits full capacity.",
          hi: "सीटें भर जाने पर भी छात्र की पसंदीदा शिफ्ट और संपर्क यहाँ सुरक्षित रखें।",
          mr: "जागा पूर्ण भरल्यावरही विद्यार्थ्याची पसंतीची शिफ्ट व संपर्क येथे जतन करा.",
        },
      },
      {
        id: "convert",
        targetKey: "waitlist-controls",
        title: { en: "Filter & promote to enrollment", hi: "सीट खाली होने पर नामांकन करें", mr: "जागा होताच नोंदणी करा" },
        body: {
          en: "Search by shift or member and convert waitlisted entries directly when a seat vacates.",
          hi: "शिफ्ट के अनुसार सूची देखें और सीट खाली होते ही छात्र को सीधे प्रवेश में बदलें।",
          mr: "शिफ्टनुसार यादी पहा आणि जागा मोकळी होताच थेट प्रवेश पूर्ण करा.",
        },
      },
    ],
  },
  {
    id: "expenses",
    version: 1,
    access: "NON_FRONT_DESK",
    moduleKey: "expenses",
    title: {
      en: "Expenses",
      hi: "खर्च प्रबंधन",
      mr: "खर्च व्यवस्थापन",
    },
    intro: {
      en: "Log rent, electricity, Wi-Fi, cleaning, and staff salaries to see real branch profit.",
      hi: "किराया, बिजली, वाई-फाई, सफाई और स्टाफ वेतन दर्ज करें ताकि सही मुनाफ़ा दिखे।",
      mr: "भाडे, वीज, वाय-फाय, स्वच्छता आणि पगार नोंदवा जेणेकरून अचूक नफा दिसेल.",
    },
    tips: [
      {
        id: "log",
        title: { en: "Log operating expenses", hi: "दैनिक व मासिक खर्च जोड़ें", mr: "दैनिक व मासिक खर्च नोंदवा" },
        body: {
          en: "Record vendor bills and recurring branch costs with category tags for monthly P&L reports.",
          hi: "मासिक रिपोर्ट के लिए बिजली, किराया और अन्य खर्च श्रेणी के साथ दर्ज करें।",
          mr: "मासिक अहवालासाठी वीज, भाडे आणि इतर खर्च योग्य श्रेणीसह नोंदवा.",
        },
      },
      {
        id: "filter",
        targetKey: "expenses-controls",
        title: { en: "Filter by month & category", hi: "महीने व श्रेणी से फ़िल्टर करें", mr: "महिना व श्रेणीनुसार फिल्टर करा" },
        body: {
          en: "Audit specific cost heads quickly; every entry feeds straight into Reports & Exports.",
          hi: "किसी भी श्रेणी या महीने का खर्च तुरंत जांचें; यह डेटा सीधे रिपोर्ट्स में जुड़ता है।",
          mr: "कोणत्याही श्रेणीचा किंवा महिन्याचा खर्च लगेच तपासा; हा डेटा थेट अहवालात दिसतो.",
        },
      },
    ],
  },
  {
    id: "notices",
    version: 1,
    access: "ALL",
    moduleKey: "notices",
    title: {
      en: "Notices & Reminders",
      hi: "सूचनाएँ और रिमाइंडर",
      mr: "सूचना आणि रिमाइंडर्स",
    },
    intro: {
      en: "Fee reminders, holiday announcements, and targeted alerts sent safely with member consent.",
      hi: "फीस रिमाइंडर, छुट्टी की सूचनाएँ और सहमति के साथ सुरक्षित संदेश।",
      mr: "फी रिमाइंडर्स, सुट्ट्यांच्या सूचना आणि संमतीनुसार संदेश.",
    },
    tips: [
      {
        id: "broadcast",
        title: { en: "Post to Member App feed", hi: "छात्र ऐप पर सूचना भेजें", mr: "विद्यार्थी ॲपवर सूचना पाठवा" },
        body: {
          en: "Publish holiday, rule, or maintenance announcements straight to members' phones.",
          hi: "छुट्टी, नियम या रखरखाव की ज़रूरी सूचनाएँ सीधे छात्रों के ऐप में भेजें।",
          mr: "सुट्टी, नियम किंवा देखभालीच्या सूचना थेट विद्यार्थ्यांच्या ॲपवर प्रकाशित करा.",
        },
      },
      {
        id: "reminders",
        targetKey: "notices-audience",
        title: { en: "Respect quiet hours & consent", hi: "शांत समय और सहमति का ध्यान", mr: "शांत तास व संमतीचे पालन" },
        body: {
          en: "Track sent reminders and pending consents so alerts stay respectful and compliant.",
          hi: "भेजे गए रिमाइंडर और छात्र सहमति की स्थिति यहीं से जांचें।",
          mr: "पाठवलेले रिमाइंडर्स आणि विद्यार्थ्यांची संमती स्थिती येथूनच तपासा.",
        },
      },
    ],
  },
  {
    id: "helpdesk",
    version: 1,
    access: "ALL",
    moduleKey: "helpdesk",
    title: {
      en: "Helpdesk & Tickets",
      hi: "हेल्पडेस्क और शिकायतें",
      mr: "हेल्पडेस्क आणि तक्रारी",
    },
    intro: {
      en: "Track member complaints, Wi-Fi/AC maintenance, and desk follow-ups in one place.",
      hi: "छात्रों की शिकायतें, वाई-फाई/AC मरम्मत और डेस्क कार्य एक ही जगह संभालें।",
      mr: "विद्यार्थ्यांच्या तक्रारी, वाय-फाय/AC दुरुस्ती आणि डेस्क कामे एकाच ठिकाणी सांभाळा.",
    },
    tips: [
      {
        id: "header",
        title: { en: "Log & resolve member issues", hi: "शिकायत दर्ज करें व हल करें", mr: "तक्रार नोंदवा व सोडवा" },
        body: {
          en: "Capture maintenance or facility tickets raised at the desk or from the Member App.",
          hi: "डेस्क या छात्र ऐप से आई किसी भी समस्या का टिकट यहाँ बनाएं और ट्रैक करें।",
          mr: "डेस्क किंवा विद्यार्थी ॲपवरून आलेली कोणतीही तक्रार येथे नोंदवा आणि ट्रॅक करा.",
        },
      },
      {
        id: "summary",
        targetKey: "helpdesk-filters",
        title: { en: "Keep open tickets near zero", hi: "खुले टिकट प्राथमिकता से निपटाएं", mr: "प्रलंबित तक्रारी प्राधान्याने सोडवा" },
        body: {
          en: "Track Open vs Resolved counts so Wi-Fi, lighting, or noise issues are fixed quickly.",
          hi: "खुले और हल हुए टिकट देखें ताकि पढ़ाई का माहौल हमेशा शांत व बेहतर रहे।",
          mr: "प्रलंबित आणि सुटलेल्या तक्रारी पहा जेणेकरून अभ्यासाचे वातावरण उत्तम राहील.",
        },
      },
    ],
  },
  {
    id: "requests",
    version: 1,
    access: "ALL",
    title: {
      en: "Member Requests",
      hi: "छात्र अनुरोध",
      mr: "विद्यार्थी विनंत्या",
    },
    intro: {
      en: "Review pass pause, seat change, and renewal requests submitted by members.",
      hi: "छात्रों द्वारा भेजे गए पास पॉज़, सीट बदलने और रिन्यूअल अनुरोधों की समीक्षा करें।",
      mr: "विद्यार्थ्यांनी पाठवलेल्या पास पॉझ, सीट बदल आणि नूतनीकरण विनंत्या तपासा.",
    },
    tips: [
      {
        id: "header",
        title: { en: "Approve pause & seat changes", hi: "पॉज़ और सीट बदलाव मंज़ूर करें", mr: "पॉझ व सीट बदल मंजूर करा" },
        body: {
          en: "Approving a request updates pass validity or seat assignment automatically with audit history.",
          hi: "अनुरोध स्वीकार करते ही पास की तारीख या सीट अपने-आप अपडेट हो जाती है।",
          mr: "विनंती मंजूर करताच पासची तारीख किंवा सीट आपोआप अपडेट होते.",
        },
      },
      {
        id: "summary",
        targetKey: "requests-queue",
        title: { en: "Clear pending member queue", hi: "लंबित अनुरोध देखें", mr: "प्रलंबित विनंत्या पहा" },
        body: {
          en: "Check Pending vs Approved requests so members get fast responses on their app.",
          hi: "लंबित अनुरोधों को तुरंत निपटाएं ताकि छात्रों को ऐप पर समय पर अपडेट मिले।",
          mr: "प्रलंबित विनंत्या वेळेत निकाली काढा जेणेकरून विद्यार्थ्यांना त्वरित उत्तर मिळेल.",
        },
      },
    ],
  },
  {
    id: "whatsapp",
    version: 1,
    access: "ALL",
    title: {
      en: "WhatsApp & Communication",
      hi: "व्हाट्सऐप और संचार",
      mr: "व्हॉट्सॲप आणि संवाद",
    },
    intro: {
      en: "Send payment, expiry, and overstay reminders using customizable templates, configure automations, and monitor delivery.",
      hi: "कस्टम टेम्पलेट्स से फीस, रिन्यूअल और ओवरस्टे रिमाइंडर भेजें, ऑटोमेशन सेट करें और डिलीवरी लॉग देखें।",
      mr: "कस्टम टेम्प्लेट्स वापरून फी आणि नूतनीकरण स्मरणपत्रे पाठवा, ऑटोमेशन सेट करा आणि डिलिव्हरी पहा.",
    },
    tips: [
      {
        id: "queue",
        title: { en: "Daily Outreach Queue", hi: "दैनिक आउटरीच सूची", mr: "दैनिक संपर्क यादी" },
        body: {
          en: "Filter members with dues, expiring passes, or overstays and send WhatsApp reminders in one tap.",
          hi: "बकाया, समाप्ति या ओवरस्टे वाले छात्रों को फ़िल्टर करके एक टैप में व्हाट्सऐप रिमाइंडर भेजें।",
          mr: "थकीत फी किंवा पास संपणाऱ्या विद्यार्थ्यांना एका क्लिकवर व्हॉट्सॲप संदेश पाठवा.",
        },
      },
      {
        id: "templates",
        title: { en: "Custom EN/HI/MR Templates", hi: "कस्टम हिंदी/अंग्रेज़ी/मराठी टेम्पलेट", mr: "कस्टम टेम्प्लेट्स" },
        body: {
          en: "Edit quick-reply templates with dynamic seat, shift, dues, and UPI placeholders for WhatsApp and Notices.",
          hi: "सीट, शिफ्ट और बकाया राशि के साथ अपने संदेश टेम्पलेट तैयार करें।",
          mr: "सीट, शिफ्ट आणि शुल्काच्या चलांसह स्वतःचे टेम्प्लेट तयार करा.",
        },
      },
    ],
  },
  {
    id: "analytics",
    version: 1,
    access: "NON_FRONT_DESK",
    title: {
      en: "Analytics & Insights",
      hi: "एनालिटिक्स और इनसाइट्स",
      mr: "विश्लेषण आणि आकडेवारी",
    },
    intro: {
      en: "Space utilization, peak study hours, retention cohorts, churn risk, and enquiry funnel conversion.",
      hi: "सीट उपयोग, पीक आवर्स, रिटेंशन कोहॉर्ट्स, चर्न रिस्क और इन्क्वायरी फ़नल विश्लेषण।",
      mr: "जागेचा वापर, सर्वाधिक गर्दीच्या वेळा, रिटेंशन कोहॉर्ट्स आणि चौकशी फनेल विश्लेषण.",
    },
    tips: [
      {
        id: "filters",
        title: { en: "Branch, shift & date filters", hi: "शाखा, शिफ्ट और तारीख फ़िल्टर", mr: "शाखा, शिफ्ट व तारीख फिल्टर" },
        body: {
          en: "Filter across all branches or drill into one shift and date window to inspect occupancy yield and revenue efficiency.",
          hi: "सभी शाखाओं या किसी एक शिफ्ट और तारीख़ अवधि के लिए सीट उपयोग और आय दक्षता देखें।",
          mr: "सर्व शाखा किंवा एका शिफ्टसाठी जागेचा वापर आणि उत्पन्न कार्यक्षमता पहा.",
        },
      },
      {
        id: "tabs",
        title: { en: "Explore Space, Retention & Funnel tabs", hi: "स्पेस, रिटेंशन और फ़नल टैब देखें", mr: "स्पेस, रिटेंशन आणि फनेल टॅब पहा" },
        body: {
          en: "Switch tabs to inspect hourly footfall distribution, renewal cohorts, at-risk members, and admission funnel drop-offs.",
          hi: "प्रति घंटा उपस्थिति, रिन्यूअल कोहॉर्ट और इन्क्वायरी से एडमिशन कन्वर्ज़न देखने के लिए टैब बदलें।",
          mr: "तासानुसार उपस्थिती, नूतनीकरण गट आणि प्रवेश फनेल पाहण्यासाठी टॅब बदला.",
        },
      },
    ],
  },
  {
    id: "public-page",
    version: 1,
    access: "OWNER_ONLY",
    moduleKey: "publicPage",
    title: {
      en: "Library Website & QR",
      hi: "लाइब्रेरी वेबसाइट और QR पोस्टर",
      mr: "अभ्यासिका वेबसाइट आणि QR पोस्टर",
    },
    intro: {
      en: "Publish your library's live seat availability, timings, facilities, and Google Drive photos.",
      hi: "अपनी लाइब्रेरी की खाली सीटें, समय, सुविधाएँ और फोटो पब्लिक लिंक पर दिखाएं।",
      mr: "तुमच्या अभ्यासिकेच्या मोकळ्या जागा, वेळा, सुविधा आणि फोटो पब्लिक लिंकवर दाखवा.",
    },
    tips: [
      {
        id: "header",
        title: { en: "Publish your branch page", hi: "पब्लिक पेज लाइव करें", mr: "पब्लिक पेज लाइव्ह करा" },
        body: {
          en: "Edit your headline, amenities, timings, and photo gallery links so local members trust and join.",
          hi: "सुविधाएँ, समय और फोटो लिंक जोड़कर पब्लिक लिंक को Google Maps व WhatsApp पर साझा करें।",
          mr: "सुविधा, वेळा आणि फोटो लिंक जोडून तुमचा पब्लिक लिंक WhatsApp व Google Maps वर शेअर करा.",
        },
      },
    ],
  },
  {
    id: "student-app",
    version: 1,
    access: "OWNER_ONLY",
    moduleKey: "studentApp",
    title: {
      en: "Member App Portal",
      hi: "स्टूडेंट ऐप पोर्टल",
      mr: "विद्यार्थी ॲप पोर्टल",
    },
    intro: {
      en: "Control what members see in their app: digital ID, QR check-in, online fees, and notices.",
      hi: "तय करें कि छात्र ऐप में क्या दिखेगा: डिजिटल आईडी, QR चेक-इन, ऑनलाइन फीस और सूचनाएँ।",
      mr: "विद्यार्थी ॲपमध्ये काय दिसेल ते ठरवा: डिजिटल आयडी, QR चेक-इन, ऑनलाइन फी आणि सूचना.",
    },
    tips: [
      {
        id: "header",
        title: { en: "Enable self-service for members", hi: "छात्र सेल्फ-सर्विस चालू करें", mr: "विद्यार्थी सेल्फ-सर्व्हिस सुरू करा" },
        body: {
          en: "Share your Member Portal link so members view passes, pay dues, and scan gate QR from mobile.",
          hi: "पोर्टल लिंक साझा करें ताकि छात्र मोबाइल से अपना पास, रसीद और QR उपस्थिति देख सकें।",
          mr: "पोर्टल लिंक शेअर करा जेणेकरून विद्यार्थी मोबाईलवर पास, पावती व QR हजेरी पाहतील.",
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
      en: "Configure branches, shifts, fee plans, optional modules, staff access, and security PIN.",
      hi: "शाखाएँ, शिफ्ट, शुल्क प्लान, वैकल्पिक मॉड्यूल, स्टाफ अनुमतियाँ और सुरक्षा PIN सेट करें।",
      mr: "शाखा, शिफ्ट, शुल्क योजना, वैकल्पिक मॉड्यूल्स, कर्मचारी हक्क आणि सुरक्षा PIN सेट करा.",
    },
    tips: [
      {
        id: "branches",
        targetKey: "settings-tabs",
        title: { en: "Everything in one console", hi: "सभी मुख्य सेटिंग्स", mr: "सर्व सेटिंग्ज एकाच ठिकाणी" },
        body: {
          en: "Switch tabs to update branch details, shift rates, UPI ID, optional modules, and staff roles.",
          hi: "शाखा विवरण, शिफ्ट शुल्क, UPI ID, वैकल्पिक मॉड्यूल और स्टाफ रोल बदलने के लिए टैब चुनें।",
          mr: "शाखा तपशील, शिफ्ट दर, UPI ID, वैकल्पिक मॉड्यूल्स व कर्मचारी हक्क बदलण्यासाठी टॅब निवडा.",
        },
      },
      {
        id: "content",
        targetKey: "settings-content",
        title: { en: "Toggle modules & Owner PIN", hi: "मॉड्यूल और सुरक्षा PIN सेट करें", mr: "मॉड्यूल्स व सुरक्षा PIN सेट करा" },
        body: {
          en: "Turn optional tools like Shifts, Attendance, or Lockers on/off anytime and set your Owner Security PIN.",
          hi: "शिफ्ट, उपस्थिति या लॉकर जैसे मॉड्यूल कभी भी चालू/बंद करें और Owner PIN सुरक्षित रखें।",
          mr: "शिफ्ट, उपस्थिती किंवा लॉकर्स कधीही चालू/बंद करा आणि Owner PIN सुरक्षित ठेवा.",
        },
      },
    ],
  },
  {
    id: "subscription",
    version: 1,
    access: "OWNER_ONLY",
    title: {
      en: "Billing & Subscription",
      hi: "बिलिंग और सब्सक्रिप्शन",
      mr: "बिलिंग आणि सबस्क्रिप्शन",
    },
    intro: {
      en: "View your plan limits, active add-ons, GST profile, and downloadable payment invoices.",
      hi: "अपने प्लान की सीमाएँ, ऐड-ऑन, GST प्रोफ़ाइल और भुगतान चालान यहाँ देखें।",
      mr: "तुमच्या प्लॅनची मर्यादा, ॲड-ऑन्स, GST प्रोफाइल आणि पेमेंट पावत्या येथे पहा.",
    },
    tips: [
      {
        id: "header",
        title: { en: "Plans, usage & GST invoices", hi: "प्लान उपयोग और चालान", mr: "प्लॅन वापर व पावत्या" },
        body: {
          en: "Monitor seat/branch capacity, toggle optional add-ons, or upgrade anytime without losing data.",
          hi: "सीट व शाखा सीमा देखें, ऐड-ऑन जोड़ें या बिना डेटा खोए कभी भी प्लान अपग्रेड करें।",
          mr: "सीट व शाखा मर्यादा पहा, ॲड-ऑन्स बदला किंवा डेटा न गमावता प्लॅन अपग्रेड करा.",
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
    label: { en: "Admit a new member", hi: "नए छात्र का प्रवेश", mr: "नवीन विद्यार्थी प्रवेश" },
    href: "/admissions/new",
  },
  {
    id: "collect",
    label: { en: "Collect pending fee", hi: "बाकी फीस जमा करें", mr: "बाकी शुल्क घ्या" },
    href: "/students?tab=dues",
  },
  {
    id: "checkin",
    label: { en: "Check a member in / out", hi: "छात्र चेक-इन / आउट", mr: "चेक-इन / चेक-आउट करा" },
    href: "/attendance",
  },
  {
    id: "renew",
    label: { en: "Renew an expiring pass", hi: "खत्म होता पास रिन्यू करें", mr: "संपणारा पास रिन्यू करा" },
    href: "/students?filter=expiring",
  },
  {
    id: "find",
    label: { en: "Find a member or seat", hi: "छात्र या सीट खोजें", mr: "विद्यार्थी किंवा सीट शोधा" },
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
  if (pathname.startsWith("/admissions")) return getGuideById("admissions") || null;
  if (pathname.startsWith("/memberships")) return getGuideById("students") || null;
  if (pathname.startsWith("/seats")) return getGuideById("seats") || null;
  if (pathname.startsWith("/attendance")) return getGuideById("attendance") || null;
  if (pathname.startsWith("/lockers")) return getGuideById("lockers") || null;
  if (pathname.startsWith("/payments")) return getGuideById("payments") || null;
  if (pathname.startsWith("/leads")) return getGuideById("leads") || null;
  if (pathname.startsWith("/waitlist")) return getGuideById("waitlist") || null;
  if (pathname.startsWith("/expenses")) return getGuideById("expenses") || null;
  if (pathname.startsWith("/notices")) return getGuideById("notices") || null;
  if (pathname.startsWith("/helpdesk")) return getGuideById("helpdesk") || null;
  if (pathname.startsWith("/requests")) return getGuideById("requests") || null;
  if (pathname.startsWith("/whatsapp")) return getGuideById("whatsapp") || null;
  if (pathname.startsWith("/analytics")) return getGuideById("analytics") || null;
  if (pathname.startsWith("/public-page")) return getGuideById("public-page") || null;
  if (pathname.startsWith("/student-app")) return getGuideById("student-app") || null;
  if (pathname.startsWith("/settings")) return getGuideById("settings") || null;
  if (pathname.startsWith("/subscription")) return getGuideById("subscription") || null;
  return null;
}

export function pickLocalized(copy: LocalizedCopy, locale: SupportedLocale): string {
  return copy[locale] || copy.en;
}
