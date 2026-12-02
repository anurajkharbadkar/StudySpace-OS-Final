export type SupportedLocale = "en" | "mr" | "hi";

export const LOCALE_LABELS: Record<SupportedLocale, string> = {
  en: "English",
  mr: "मराठी",
  hi: "हिन्दी",
};

export interface TranslationDictionary {
  nav: {
    home: string;
    members: string;
    seats: string;
    money: string;
    more: string;
    admissions: string;
    attendance: string;
    reports: string;
    settings: string;
  };
  kpi: {
    presentNow: string;
    vacantSeats: string;
    collectedToday: string;
    dues: string;
    expiring7d: string;
  };
  status: {
    active: string;
    expiring: string;
    grace: string;
    expired: string;
    pending: string;
    frozen: string;
    exited: string;
    blocked: string;
    available: string;
    occupied: string;
  };
  actions: {
    newAdmission: string;
    collectFee: string;
    scanQr: string;
    sendReminder: string;
    shareReceipt: string;
    save: string;
    cancel: string;
  };
  whatsapp: {
    dueReminder: string;
    expiryReminder: string;
    welcome: string;
  };
}

export const TRANSLATIONS: Record<SupportedLocale, TranslationDictionary> = {
  en: {
    nav: {
      home: "Home",
      members: "Members",
      seats: "Seats",
      money: "Money",
      more: "More",
      admissions: "Admissions",
      attendance: "Attendance",
      reports: "Reports",
      settings: "Settings",
    },
    kpi: {
      presentNow: "Present now",
      vacantSeats: "Vacant seats",
      collectedToday: "Collected today",
      dues: "Dues",
      expiring7d: "Expiring in 7 days",
    },
    status: {
      active: "Active",
      expiring: "Expiring",
      grace: "Grace",
      expired: "Expired",
      pending: "Pending",
      frozen: "Frozen",
      exited: "Exited",
      blocked: "Blocked",
      available: "Available",
      occupied: "Occupied",
    },
    actions: {
      newAdmission: "New Admission",
      collectFee: "Collect Fee",
      scanQr: "Scan QR",
      sendReminder: "Send Reminder",
      shareReceipt: "Share Receipt",
      save: "Save",
      cancel: "Cancel",
    },
    whatsapp: {
      dueReminder:
        "Namaste {name}, your study library fee of {amount} is due (Seat {seat}). Please pay to continue uninterrupted access.",
      expiryReminder:
        "Namaste {name}, your membership for Seat {seat} expires on {endDate}. Renew early to keep your seat.",
      welcome:
        "Welcome to {library}, {name}! Your Seat {seat} ({shift}) is active until {endDate}. Receipt: {receiptNo}.",
    },
  },
  mr: {
    nav: {
      home: "मुख्यपृष्ठ",
      members: "विद्यार्थी",
      seats: "जागा",
      money: "जमाखर्च",
      more: "इतर",
      admissions: "प्रवेश",
      attendance: "हजेरी",
      reports: "अहवाल",
      settings: "सेटिंग्ज",
    },
    kpi: {
      presentNow: "सध्या उपस्थित",
      vacantSeats: "रिकाम्या जागा",
      collectedToday: "आजची वसुली",
      dues: "थकबाकी",
      expiring7d: "७ दिवसांत संपणारे",
    },
    status: {
      active: "सक्रिय",
      expiring: "संपत आले",
      grace: "वाढीव मुदत",
      expired: "मुदत संपली",
      pending: "प्रलंबित",
      frozen: "तात्पुरते बंद",
      exited: "निघालेले",
      blocked: "अवरोधित",
      available: "रिकामी",
      occupied: "भरलेली",
    },
    actions: {
      newAdmission: "नवीन प्रवेश",
      collectFee: "फी भरा",
      scanQr: "QR स्कॅन",
      sendReminder: "स्मरणपत्र पाठवा",
      shareReceipt: "पावती पाठवा",
      save: "जतन करा",
      cancel: "रद्द करा",
    },
    whatsapp: {
      dueReminder:
        "नमस्कार {name}, आपली अभ्यासिका फी {amount} बाकी आहे (सीट {seat}). कृपया त्वरित भरा.",
      expiryReminder:
        "नमस्कार {name}, आपली सीट {seat} ची सदस्यता {endDate} रोजी संपत आहे. सीट कायम ठेवण्यासाठी नूतनीकरण करा.",
      welcome:
        "{library} मध्ये आपले स्वागत आहे, {name}! आपली सीट {seat} ({shift}) {endDate} पर्यंत सक्रिय आहे. पावती: {receiptNo}.",
    },
  },
  hi: {
    nav: {
      home: "होम",
      members: "सदस्य",
      seats: "सीटें",
      money: "भुगतान",
      more: "अधिक",
      admissions: "प्रवेश",
      attendance: "उपस्थिति",
      reports: "रिपोर्ट",
      settings: "सेटिंग्स",
    },
    kpi: {
      presentNow: "अभी उपस्थित",
      vacantSeats: "खाली सीटें",
      collectedToday: "आज की वसूली",
      dues: "बकाया",
      expiring7d: "7 दिनों में समाप्त",
    },
    status: {
      active: "सक्रिय",
      expiring: "समाप्त होने वाला",
      grace: "ग्रेस अवधि",
      expired: "समाप्त",
      pending: "लंबित",
      frozen: "रोका गया",
      exited: "बाहर गए",
      blocked: "ब्लॉक",
      available: "उपलब्ध",
      occupied: "भरी हुई",
    },
    actions: {
      newAdmission: "नया प्रवेश",
      collectFee: "फीस जमा करें",
      scanQr: "QR स्कैन",
      sendReminder: "रिमाइंडर भेजें",
      shareReceipt: "रसीद भेजें",
      save: "सहेजें",
      cancel: "रद्द करें",
    },
    whatsapp: {
      dueReminder:
        "नमस्ते {name}, आपकी स्टडी लाइब्रेरी की फीस {amount} बकाया है (सीट {seat})। कृपया भुगतान करें।",
      expiryReminder:
        "नमस्ते {name}, आपकी सीट {seat} की सदस्यता {endDate} को समाप्त हो रही है। सीट बनाए रखने के लिए नवीनीकरण करें।",
      welcome:
        "{library} में आपका स्वागत है, {name}! आपकी सीट {seat} ({shift}) {endDate} तक सक्रिय है। रसीद: {receiptNo}।",
    },
  },
};

export function formatInr(amountRupees: number): string {
  return `₹${Math.round(amountRupees).toLocaleString("en-IN")}`;
}

export function formatDateIndian(isoDate: string): string {
  const date = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00Z` : isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export function renderTemplate(
  template: string,
  vars: Record<string, string | number>
): string {
  return Object.entries(vars).reduce(
    (acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)),
    template
  );
}
