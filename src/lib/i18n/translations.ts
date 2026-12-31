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
    overstayAlert: string;
    pauseConfirmed: string;
    receiptShare: string;
  };
  common: {
    loading: string;
    empty: string;
    retry: string;
    filter: string;
    exportExcel: string;
  };
}

export const TRANSLATIONS: Record<SupportedLocale, TranslationDictionary> = {
  en: {
    nav: {
      home: "Home",
      members: "Students",
      seats: "Seats",
      money: "Money",
      more: "More",
      admissions: "Enrollment Approvals",
      attendance: "Gate Check-In",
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
      newAdmission: "New Enrollment",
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
      overstayAlert:
        "Namaste {name}, your shift ({shift}) at Seat {seat} ended {minutes} mins ago. Please check out at the desk.",
      pauseConfirmed:
        "Namaste {name}, your pass for Seat {seat} is paused from {startDate}. Revised expiry: {endDate}.",
      receiptShare:
        "Receipt {receiptNo}: Paid {amount} via {method} for Seat {seat}. Balance due: {balance}.",
    },
    common: {
      loading: "Loading...",
      empty: "No records found",
      retry: "Retry",
      filter: "Filter",
      exportExcel: "Download .xlsx",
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
      overstayAlert:
        "नमस्कार {name}, आपली {shift} शिफ्ट (सीट {seat}) {minutes} मिनिटांपूर्वी संपली आहे. कृपया डेस्कवर चेक-आउट करा.",
      pauseConfirmed:
        "नमस्कार {name}, आपली सीट {seat} ची सदस्यता {startDate} पासून तात्पुरती थांबवली आहे. नवीन मुदत: {endDate}.",
      receiptShare:
        "पावती {receiptNo}: सीट {seat} साठी {method} द्वारे {amount} प्राप्त. शिल्लक: {balance}.",
    },
    common: {
      loading: "लोड होत आहे...",
      empty: "नोंदी आढळल्या नाहीत",
      retry: "पुन्हा प्रयत्न करा",
      filter: "फिल्टर",
      exportExcel: "Excel (.xlsx) डाउनलोड",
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
      overstayAlert:
        "नमस्ते {name}, आपकी {shift} शिफ्ट (सीट {seat}) {minutes} मिनट पहले समाप्त हुई। कृपया डेस्क पर चेक-आउट करें।",
      pauseConfirmed:
        "नमस्ते {name}, आपकी सीट {seat} का पास {startDate} से रोका गया है। नई समाप्ति तिथि: {endDate}।",
      receiptShare:
        "रसीद {receiptNo}: सीट {seat} के लिए {method} से {amount} प्राप्त हुए। शेष राशि: {balance}।",
    },
    common: {
      loading: "लोड हो रहा है...",
      empty: "कोई रिकॉर्ड नहीं मिला",
      retry: "पुनः प्रयास करें",
      filter: "फ़िल्टर",
      exportExcel: "Excel (.xlsx) डाउनलोड",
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
