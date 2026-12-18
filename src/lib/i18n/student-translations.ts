export type StudentLocale = "en" | "hi" | "mr";

export interface StudentPortalCopy {
  tabs: {
    home: string;
    attendance: string;
    pay: string;
    requests: string;
    me: string;
  };
  greeting: (name: string) => string;
  passValidUntil: (dateStr: string, daysLeft: number) => string;
  passExpired: string;
  passPaused: string;
  noActivePass: string;
  checkIn: string;
  checkOut: string;
  checkedInNotice: (time: string) => string;
  undo: string;
  seatLabel: (seat: string, shift: string) => string;
  nextDue: string;
  payNow: string;
  renew: string;
  notices: string;
  allNotices: string;
  noNotices: string;
  shortcuts: {
    pause: string;
    changeSeat: string;
    receipts: string;
    help: string;
  };
  offlineBanner: string;
  scanPosterHint: string;
  enterSixCharCode: string;
  signOut: string;
  signOutAll: string;
  devices: string;
  privacyConsent: string;
  language: string;
  newRequest: string;
  withdraw: string;
  loading: string;
  retry: string;
  callDesk: string;
}

export const STUDENT_PORTAL_COPY: Record<StudentLocale, StudentPortalCopy> = {
  en: {
    tabs: {
      home: "Home",
      attendance: "Attendance",
      pay: "Pay",
      requests: "Requests",
      me: "Me",
    },
    greeting: (name) => `Hello, ${name}.`,
    passValidUntil: (d, days) => `Your pass ends on ${d} (${days} days left)`,
    passExpired: "Your pass has ended. Renew now to keep your desk.",
    passPaused: "Your pass is paused.",
    noActivePass: "No active pass right now. Contact the desk to start.",
    checkIn: "Check in",
    checkOut: "Check out",
    checkedInNotice: (time) => `Checked in at ${time}`,
    undo: "Undo",
    seatLabel: (seat, shift) => `Seat ${seat}, ${shift}`,
    nextDue: "Next due",
    payNow: "Pay now",
    renew: "Renew",
    notices: "Notices",
    allNotices: "All notices",
    noNotices: "No new notices right now.",
    shortcuts: {
      pause: "Pause pass",
      changeSeat: "Change seat",
      receipts: "Receipts",
      help: "Desk help",
    },
    offlineBanner: "You are offline. Showing saved pass details.",
    scanPosterHint: "Scan the QR on the reception screen or branch poster",
    enterSixCharCode: "Enter 6-character screen code",
    signOut: "Sign out",
    signOutAll: "Sign out everywhere",
    devices: "Signed-in devices",
    privacyConsent: "Privacy and consent",
    language: "Language",
    newRequest: "New request",
    withdraw: "Withdraw",
    loading: "Loading your student pass...",
    retry: "Try again",
    callDesk: "Call desk",
  },
  hi: {
    tabs: {
      home: "होम",
      attendance: "हाज़िरी",
      pay: "भुगतान",
      requests: "अनुरोध",
      me: "प्रोफ़ाइल",
    },
    greeting: (name) => `नमस्ते, ${name}।`,
    passValidUntil: (d, days) => `आपका पास ${d} तक मान्य है (${days} दिन शेष)`,
    passExpired: "आपका पास समाप्त हो गया है। सीट रखने के लिए नवीनीकरण करें।",
    passPaused: "आपका पास अभी रुका (पॉज़) है।",
    noActivePass: "कोई सक्रिय पास नहीं है। शुरू करने के लिए डेस्क पर बात करें।",
    checkIn: "चेक-इन करें",
    checkOut: "चेक-आउट करें",
    checkedInNotice: (time) => `${time} पर चेक-इन हुआ`,
    undo: "पूर्ववत करें",
    seatLabel: (seat, shift) => `सीट ${seat}, ${shift}`,
    nextDue: "अगली बकाया राशि",
    payNow: "अभी भुगतान करें",
    renew: "नवीनीकरण",
    notices: "सूचनाएँ",
    allNotices: "सभी सूचनाएँ",
    noNotices: "अभी कोई नई सूचना नहीं है।",
    shortcuts: {
      pause: "पास रोकें",
      changeSeat: "सीट बदलें",
      receipts: "रसीदें",
      help: "डेस्क मदद",
    },
    offlineBanner: "आप ऑफ़लाइन हैं। सहेजा गया पास दिखाया जा रहा है।",
    scanPosterHint: "रिसेप्शन स्क्रीन या ब्रांच पोस्टर का QR स्कैन करें",
    enterSixCharCode: "स्क्रीन पर दिखने वाला 6-अक्षर कोड दर्ज करें",
    signOut: "साइन आउट",
    signOutAll: "सभी डिवाइस से साइन आउट",
    devices: "लॉगिन डिवाइस",
    privacyConsent: "गोपनीयता और सहमति",
    language: "भाषा",
    newRequest: "नया अनुरोध",
    withdraw: "वापस लें",
    loading: "आपका पास लोड हो रहा है...",
    retry: "पुनः प्रयास करें",
    callDesk: "डेस्क को कॉल करें",
  },
  mr: {
    tabs: {
      home: "होम",
      attendance: "हजेरी",
      pay: "पैसे भरा",
      requests: "विनंती",
      me: "प्रोफाइल",
    },
    greeting: (name) => `नमस्कार, ${name}.`,
    passValidUntil: (d, days) => `तुमचा पास ${d} पर्यंत वैध आहे (${days} दिवस बाकी)`,
    passExpired: "तुमचा पास संपला आहे. जागा टिकवण्यासाठी नूतनीकरण करा.",
    passPaused: "तुमचा पास सध्या थांबवला (पॉझ) आहे.",
    noActivePass: "सध्या कोणताही सक्रिय पास नाही. सुरू करण्यासाठी डेस्कशी संपर्क साधा.",
    checkIn: "चेक-इन करा",
    checkOut: "चेक-आउट करा",
    checkedInNotice: (time) => `${time} वाजता चेक-इन झाले`,
    undo: "मागे घ्या",
    seatLabel: (seat, shift) => `सीट ${seat}, ${shift}`,
    nextDue: "पुढील देय रक्कम",
    payNow: "आत्ता भरा",
    renew: "नूतनीकरण करा",
    notices: "सूचना",
    allNotices: "सर्व सूचना",
    noNotices: "सध्या कोणतीही नवीन सूचना नाही.",
    shortcuts: {
      pause: "पास थांबवा",
      changeSeat: "सीट बदला",
      receipts: "पावत्या",
      help: "मदत डेस्क",
    },
    offlineBanner: "तुम्ही ऑफलाइन आहात. जतन केलेला पास दाखवत आहोत.",
    scanPosterHint: "रिसेप्शन स्क्रीनवरील किंवा पोस्टरवरील QR स्कॅन करा",
    enterSixCharCode: "स्क्रीनवरील 6-अक्षरी कोड टाका",
    signOut: "साइन आउट",
    signOutAll: "सर्व डिव्हाइसवरून साइन आउट",
    devices: "साइन-इन केलेली डिव्हाइसेस",
    privacyConsent: "गोपनीयता आणि संमती",
    language: "भाषा",
    newRequest: "नवीन विनंती",
    withdraw: "मागे घ्या",
    loading: "तुमचा विद्यार्थी पास लोड होत आहे...",
    retry: "पुन्हा प्रयत्न करा",
    callDesk: "डेस्कला कॉल करा",
  },
};
