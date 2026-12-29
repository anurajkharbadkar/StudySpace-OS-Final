"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Calendar,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Droplets,
  ExternalLink,
  Eye,
  Flag,
  LampDesk,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  Plug,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Wifi,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { Dropdown } from "@/components/ui/Dropdown";
import {
  PublicBranchHeader,
  type PublicPageLocale,
} from "@/components/public/PublicBranchHeader";
import {
  ACOUSTIC_MODE_LABELS,
  BRANCH_AMENITIES,
  BRANCH_SAFETY_BADGES,
  normalizePublicImageUrl,
  SAFETY_PROOF_LABELS,
} from "@/lib/domain/public-branch-catalog";
import type {
  PublicBranchShowcase,
  PublicShiftAvailability,
} from "@/lib/domain/public-branch";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { formatPaise, formatWholeRupees } from "@/lib/money";

interface ShowcaseClientProps {
  slug: string;
  initialShowcase: PublicBranchShowcase | null;
}

const BAND_COPY: Record<
  PublicPageLocale,
  Record<"OPEN" | "LOW" | "WAITLIST" | "HIDDEN", string>
> = {
  en: { OPEN: "Available", LOW: "Few left", WAITLIST: "Waitlist", HIDDEN: "Ask the desk" },
  hi: { OPEN: "उपलब्ध", LOW: "कम सीटें", WAITLIST: "वेटलिस्ट", HIDDEN: "डेस्क से पूछें" },
  mr: { OPEN: "उपलब्ध", LOW: "थोड्या जागा", WAITLIST: "प्रतीक्षा यादी", HIDDEN: "डेस्कला विचारा" },
};

const LABELS: Record<
  PublicPageLocale,
  {
    liveShiftsTitle: string;
    liveShiftsSub: string;
    checkDateLabel: string;
    seatsLeft: (n: number, tot: number) => string;
    waitlistLabel: string;
    plansTitle: string;
    plansSub: string;
    allShifts: string;
    allSeatTypes: string;
    dedicated: string;
    floating: string;
    bookVisitBtn: string;
    joinBtn: string;
    joinWaitlistBtn: string;
    photosTitle: string;
    photosSub: string;
    amenitiesTitle: string;
    safetyTitle: string;
    safetySub: string;
    acousticTitle: string;
    rulesTitle: string;
    rulesSub: string;
    houseRulesLabel: string;
    pausePolicyLabel: string;
    graceLabel: string;
    refundLabel: string;
    gettingHereTitle: string;
    gettingHereSub: string;
    reviewsTitle: string;
    reviewsSub: string;
    faqTitle: string;
    otherBranchesTitle: string;
    gstNote: string;
    enquiryTitle: string;
    waitlistTitle: string;
    submittedDone: string;
    totalAtAdmission: string;
  }
> = {
  en: {
    liveShiftsTitle: "Seats by shift",
    liveShiftsSub: "Pick a start date to check open desks.",
    checkDateLabel: "Starting date",
    seatsLeft: (n, tot) => (n === 0 ? "Waitlist" : `${n} of ${tot} free`),
    waitlistLabel: "Join waitlist",
    plansTitle: "Study plans",
    plansSub: "Select a plan to view the full admission total.",
    allShifts: "All Shifts",
    allSeatTypes: "All Seat Types",
    dedicated: "Reserved Desk",
    floating: "Rotational Seat",
    bookVisitBtn: "Book Visit / Enquire",
    joinBtn: "Join & Pick Seat",
    joinWaitlistBtn: "Join Shift Waitlist",
    photosTitle: "Inside the library",
    photosSub: "Study halls, desks, and lockers.",
    amenitiesTitle: "Amenities",
    safetyTitle: "Safety & verification",
    safetySub: "Verification status for each facility item.",
    acousticTitle: "Study Zones & Acoustics",
    rulesTitle: "Rules & deposit policy",
    rulesSub: "Terms to read before enrolling.",
    houseRulesLabel: "House rules",
    pausePolicyLabel: "Pause & holidays",
    graceLabel: "Grace & hold policy",
    refundLabel: "Deposit refund policy",
    gettingHereTitle: "Getting here",
    gettingHereSub: "Address, hours, and directions.",
    reviewsTitle: "Student reviews",
    reviewsSub: "Verified pass holders can leave a review. Ratings appear after 10 reviews.",
    faqTitle: "Common questions",
    otherBranchesTitle: "Other branches",
    gstNote: "GST-registered library (tax invoices issued on receipt).",
    enquiryTitle: "Book a Visit or Enquire",
    waitlistTitle: "Join Shift Waitlist",
    submittedDone: "Request Submitted",
    totalAtAdmission: "Total at admission",
  },
  hi: {
    liveShiftsTitle: "शिफ्ट-वार लाइव सीट उपलब्धता",
    liveShiftsSub: "शुरू करने की तारीख के अनुसार खाली सीटें। यहाँ किसी छात्र का नाम नहीं दिखता।",
    checkDateLabel: "शुरुआती तारीख",
    seatsLeft: (n, tot) => (n === 0 ? "वेटलिस्ट" : `${tot} में से ${n} खाली`),
    waitlistLabel: "वेटलिस्ट में जुड़ें",
    plansTitle: "स्टडी प्लान और पारदर्शी शुल्क",
    plansSub: "कुल शुल्क देखने के लिए नीचे किसी प्लान पर टैप करें।",
    allShifts: "सभी शिफ्ट",
    allSeatTypes: "सभी सीट प्रकार",
    dedicated: "रिज़र्व्ड सीट",
    floating: "रोटेशनल सीट",
    bookVisitBtn: "विज़िट बुक / पूछताछ",
    joinBtn: "एडमिशन और सीट चुनें",
    joinWaitlistBtn: "वेटलिस्ट में जुड़ें",
    photosTitle: "लाइब्रेरी के अंदर",
    photosSub: "स्टडी हॉल, लॉकर और अन्य सुविधाएँ।",
    amenitiesTitle: "सुविधाएँ",
    safetyTitle: "सुरक्षा और अभिभावक भरोसा",
    safetySub: "हर सुरक्षा बिंदु का सत्यापन स्तर साथ में दिया गया है।",
    acousticTitle: "अध्ययन ज़ोन",
    rulesTitle: "लाइब्रेरी नियम व रिफंड नीति",
    rulesSub: "भुगतान से पहले नियम और नीतियाँ पढ़ें।",
    houseRulesLabel: "सामान्य नियम",
    pausePolicyLabel: "पॉज़ और छुट्टियाँ",
    graceLabel: "ग्रेस और होल्ड नियम",
    refundLabel: "डिपॉज़िट रिफंड नीति",
    gettingHereTitle: "यहाँ कैसे पहुँचें",
    gettingHereSub: "पता, पार्किंग और मैप दिशा-निर्देश।",
    reviewsTitle: "छात्र समीक्षाएँ",
    reviewsSub: "केवल इस शाखा के पास धारक छात्र ही समीक्षा लिख सकते हैं। 10 समीक्षाओं के बाद औसत रेटिंग दिखती है।",
    faqTitle: "सामान्य प्रश्न",
    otherBranchesTitle: "अन्य शाखाएँ",
    gstNote: "GST पंजीकृत लाइब्रेरी।",
    enquiryTitle: "फ्री विज़िट बुक करें या पूछताछ भेजें",
    waitlistTitle: "शिफ्ट वेटलिस्ट में नाम दर्ज करें",
    submittedDone: "अनुरोध दर्ज हो गया",
    totalAtAdmission: "एडमिशन पर कुल देय",
  },
  mr: {
    liveShiftsTitle: "शिफ्टनुसार थेट सीट उपलब्धता",
    liveShiftsSub: "तुम्ही सुरू करणार त्या तारखेच्या मोकळ्या जागा. येथे कोणतीही वैयक्तिक माहिती दिसत नाही.",
    checkDateLabel: "सुरुवातीची तारीख",
    seatsLeft: (n, tot) => (n === 0 ? "प्रतीक्षा यादी" : `${tot} पैकी ${n} मोकळ्या`),
    waitlistLabel: "प्रतीक्षा यादीत नाव नोंदवा",
    plansTitle: "अभ्यास योजना व पारदर्शक शुल्क",
    plansSub: "एकूण शुल्क पाहण्यासाठी खालील योजना निवडा.",
    allShifts: "सर्व शिफ्ट",
    allSeatTypes: "सर्व सीट प्रकार",
    dedicated: "रिझर्व्हड डेस्क",
    floating: "रोटेशनल सीट",
    bookVisitBtn: "भेट / चौकशी नोंदवा",
    joinBtn: "प्रवेश घ्या व सीट निवडा",
    joinWaitlistBtn: "प्रतीक्षा यादीत नाव नोंदवा",
    photosTitle: "अभ्यासिकेच्या आत",
    photosSub: "अभ्यास कक्ष, लॉकर आणि इतर सुविधा.",
    amenitiesTitle: "सुविधा",
    safetyTitle: "सुरक्षा व पालक विश्वास",
    safetySub: "प्रत्येक सुरक्षा मुद्द्याची पडताळणी पातळी दिली आहे.",
    acousticTitle: "अभ्यास विभाग",
    rulesTitle: "नियम व डिपॉझिट परतावा धोरण",
    rulesSub: "शुल्क भरण्यापूर्वी नियम वाचा.",
    houseRulesLabel: "अभ्यासिकेचे नियम",
    pausePolicyLabel: "पॉझ आणि सुट्ट्या",
    graceLabel: "ग्रेस आणि होल्ड नियम",
    refundLabel: "डिपॉझिट परतावा धोरण",
    gettingHereTitle: "येथे कसे यावे",
    gettingHereSub: "पत्ता, पार्किंग आणि मॅप माहिती.",
    reviewsTitle: "विद्यार्थी अभिप्राय",
    reviewsSub: "फक्त या शाखेतील पासधारक विद्यार्थीच अभिप्राय नोंदवू शकतात. १० अभिप्रायांनंतर सरासरी रेटिंग दिसते.",
    faqTitle: "नेहमीचे प्रश्न",
    otherBranchesTitle: "इतर शाखा",
    gstNote: "GST नोंदणीकृत अभ्यासिका.",
    enquiryTitle: "मोफत भेट किंवा चौकशी नोंदवा",
    waitlistTitle: "शिफ्ट प्रतीक्षा यादीत सहभागी व्हा",
    submittedDone: "विनंती नोंदवली आहे",
    totalAtAdmission: "प्रवेशावेळी एकूण रक्कम",
  },
};

const PLACEHOLDER_SCENES = [
  { id: "cabins", label: "Silent Cabins", bgStart: "#0E3A35", bgEnd: "#1F7A6C" },
  { id: "hall", label: "Open Reading Hall", bgStart: "#0B2B28", bgEnd: "#1A5C53" },
  { id: "reception", label: "Desk & Reception", bgStart: "#183A4A", bgEnd: "#2C6E86" },
  { id: "lockers", label: "Personal Lockers", bgStart: "#2B2F45", bgEnd: "#4F5D8A" },
] as const;

function addDaysIso(baseIso: string, delta: number): string {
  const parts = baseIso.split("-").map(Number);
  const dt =
    parts.length === 3 && !parts.some(Number.isNaN)
      ? new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + delta))
      : new Date(Date.now() + delta * 86_400_000);
  return dt.toISOString().slice(0, 10);
}

function formatDayChip(
  isoDate: string,
  idx: number,
  locale: PublicPageLocale
): { top: string; mobileTop?: string; bottom: string } {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  const bottom = Number.isNaN(dt.getTime())
    ? isoDate
    : dt.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  if (idx === 0) {
    return {
      top: locale === "hi" ? "आज" : locale === "mr" ? "आज" : "Today",
      bottom,
    };
  }
  if (idx === 1) {
    return {
      top: locale === "hi" ? "कल" : locale === "mr" ? "उद्या" : "Tomorrow",
      mobileTop: locale === "hi" ? "कल" : locale === "mr" ? "उद्या" : "Tmrw",
      bottom,
    };
  }
  const top = Number.isNaN(dt.getTime())
    ? ""
    : dt.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" });
  return { top, bottom };
}

function getAmenityIcon(label: string) {
  const q = label.toLowerCase();
  if (q.includes("wi-fi") || q.includes("wifi") || q.includes("isp")) return Wifi;
  if (q.includes("ac") || q.includes("air") || q.includes("cool")) return Snowflake;
  if (q.includes("socket") || q.includes("power point") || q.includes("charging")) return Plug;
  if (q.includes("lamp") || q.includes("light")) return LampDesk;
  if (q.includes("water") || q.includes("ro")) return Droplets;
  if (q.includes("locker")) return Lock;
  if (q.includes("backup") || q.includes("dg") || q.includes("inverter")) return Zap;
  if (q.includes("lunch") || q.includes("pantry") || q.includes("tea") || q.includes("coffee")) {
    return Coffee;
  }
  return CheckCircle2;
}

const ZONE_LABELS: Record<string, string> = {
  AC_SILENT: "AC Silent Zone",
  SILENT_CABIN: "Silent Cabin",
  NON_AC_OPEN: "Open Reading Hall",
  OPEN_HALL: "Open Hall",
  WOMEN_ONLY: "Women-Only Zone",
  VIDEO_EARPHONES: "Earphone Study Zone",
};

function formatZoneLabel(raw: string): string {
  const key = raw.trim().toUpperCase();
  if (ZONE_LABELS[key]) return ZONE_LABELS[key];
  if (raw.includes("_")) {
    return raw
      .split("_")
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join(" ");
  }
  return raw;
}

export function PublicBranchShowcaseClient({
  slug,
  initialShowcase,
}: ShowcaseClientProps) {
  const searchParams = useSearchParams();
  const sourceParam = searchParams.get("source") || "web_public_page";
  const campaignParam = searchParams.get("campaign") || "";

  const [showcase, setShowcase] = useState<PublicBranchShowcase | null>(initialShowcase);
  const [loading, setLoading] = useState(!initialShowcase);
  const [locale, setLocale] = useState<PublicPageLocale>("en");

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const baseTodayIso = useMemo(
    () => initialShowcase?.checkDate || new Date().toISOString().slice(0, 10),
    [initialShowcase?.checkDate]
  );
  const [checkDate, setCheckDate] = useState(initialShowcase?.checkDate || baseTodayIso);
  const [expandedShiftId, setExpandedShiftId] = useState<string | null>(
    initialShowcase?.shiftAvailability[0]?.shiftId || null
  );
  const [selectedShiftId, setSelectedShiftId] = useState<string>(
    initialShowcase?.shiftAvailability[0]?.shiftId || "ALL"
  );
  const [seatTypeFilter, setSeatTypeFilter] = useState<"ALL" | "RESERVED" | "ROTATIONAL">("ALL");
  const [selectedPlanId, setSelectedPlanId] = useState<string>(
    initialShowcase?.plans[0]?.id || ""
  );
  const [openRuleId, setOpenRuleId] = useState<string | null>(null);
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);
  const [failedPhotoKeys, setFailedPhotoKeys] = useState<Record<string, boolean>>({});
  const galleryRef = useRef<HTMLDivElement>(null);
  const [galleryIndex, setGalleryIndex] = useState(0);

  const [availabilityLoading, setAvailabilityLoading] = useState(
    Boolean(initialShowcase?.availabilityDeferred)
  );
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportSignalId, setReportSignalId] = useState<string>("");
  const [reportReason, setReportReason] = useState("Incorrect facility or safety detail");
  const [reportDetails, setReportDetails] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [reportResult, setReportResult] = useState<string | null>(null);

  // Conversion sheet modal state
  const [sheetMode, setSheetMode] = useState<"ENQUIRY" | "WAITLIST" | null>(null);
  const [enquiryIntent, setEnquiryIntent] = useState<"ENQUIRY" | "VISIT" | "TRIAL">("ENQUIRY");
  const [visitSlot, setVisitSlot] = useState("Tomorrow 10 AM");
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formShiftId, setFormShiftId] = useState(
    initialShowcase?.shiftAvailability[0]?.shiftId || ""
  );
  const [formGoal, setFormGoal] = useState("");
  const [formZone, setFormZone] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formWebsite, setFormWebsite] = useState("");
  const [formConsent, setFormConsent] = useState(false);
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [sheetSuccessMsg, setSheetSuccessMsg] = useState<string | null>(null);

  const loadShowcase = async (dateVal?: string) => {
    try {
      const qs = dateVal ? `?date=${encodeURIComponent(dateVal)}` : "";
      const res = await fetch(`/api/public/branches/${encodeURIComponent(slug)}${qs}`, {
        cache: "no-store",
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        showcase?: PublicBranchShowcase;
      } | null;
      if (res.ok && json?.success && json.showcase) {
        setShowcase(json.showcase);
        if (!checkDate) setCheckDate(json.showcase.checkDate);
        if (!formShiftId && json.showcase.shifts[0]) {
          setFormShiftId(json.showcase.shifts[0].id);
        }
        if (!expandedShiftId && json.showcase.shiftAvailability[0]) {
          setExpandedShiftId(json.showcase.shiftAvailability[0].shiftId);
        }
        if (!selectedPlanId && json.showcase.plans[0]) {
          setSelectedPlanId(json.showcase.plans[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const loadAvailability = async (dateVal?: string) => {
    setAvailabilityLoading(true);
    try {
      const qs = dateVal ? `?date=${encodeURIComponent(dateVal)}` : "";
      const res = await fetch(
        `/api/public/branches/${encodeURIComponent(slug)}/availability${qs}`
      );
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        checkDate?: string;
        availableSeats?: number | null;
        totalSeats?: number | null;
        shiftAvailability?: PublicShiftAvailability[];
      } | null;
      if (res.ok && json?.success && Array.isArray(json.shiftAvailability)) {
        setShowcase((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            availabilityDeferred: false,
            checkDate: json.checkDate || prev.checkDate,
            shiftAvailability: json.shiftAvailability!,
            branch: {
              ...prev.branch,
              availableSeats: json.availableSeats ?? null,
              totalSeats: json.totalSeats ?? prev.branch.totalSeats,
            },
          };
        });
        if (json.shiftAvailability[0] && selectedShiftId === "ALL") {
          setFormShiftId((prev) => prev || json.shiftAvailability![0].shiftId);
        }
      }
    } finally {
      setAvailabilityLoading(false);
    }
  };

  useEffect(() => {
    if (!initialShowcase) {
      void loadShowcase();
    } else if (initialShowcase.availabilityDeferred) {
      void loadAvailability(initialShowcase.checkDate);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    if (!lightboxPhoto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxPhoto(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxPhoto]);

  if (loading) {
    return (
      <div className="min-h-screen bg-page">
        <div className="max-w-5xl mx-auto lg:my-6 bg-surface min-h-screen lg:min-h-0 lg:rounded-container border-x lg:border border-line p-4 sm:p-6 lg:p-8 space-y-4">
          <div className="h-56 rounded-card bg-sunken animate-pulse" />
          <div className="h-36 rounded-card bg-sunken animate-pulse" />
          <div className="h-44 rounded-card bg-sunken animate-pulse" />
        </div>
      </div>
    );
  }

  if (!showcase) {
    return (
      <div className="min-h-screen bg-page flex items-center justify-center p-4">
        <div className="bg-surface rounded-card border border-line p-6 max-w-md w-full text-center space-y-3">
          <h1 className="font-display text-page-title sm:text-figure-lg font-bold tracking-tight text-fg">
            Library Showcase Unavailable
          </h1>
          <p className="text-secondary text-fg-2">
            This reading room page is unpublished or temporarily unavailable.
          </p>
          <Link href="/" className={buttonClasses({ variant: "primary", size: "md" })}>
            StudySpace Home
          </Link>
        </div>
      </div>
    );
  }

  const t = LABELS[locale];
  const bandLabels = BAND_COPY[locale];
  const { branch, shiftAvailability, plans } = showcase;

  const activeShiftObj =
    selectedShiftId !== "ALL"
      ? shiftAvailability.find((s) => s.shiftId === selectedShiftId) || shiftAvailability[0]
      : shiftAvailability[0];

  const isSelectedShiftFull = Boolean(
    (activeShiftObj && activeShiftObj.status === "WAITLIST") ||
      (branch.totalSeats === 0 && shiftAvailability.length === 0)
  );
  const canSelfJoin =
    branch.publicStatus === "PUBLISHED" &&
    branch.selfAdmissionMode !== "ENQUIRY_ONLY" &&
    showcase.otpLiveReady !== false &&
    !isSelectedShiftFull;

  const formatShiftBadgeText = (sa: PublicShiftAvailability) => {
    if (sa.availableSeats !== null && sa.totalSeats !== null) {
      return t.seatsLeft(sa.availableSeats, sa.totalSeats);
    }
    return bandLabels[sa.status] || bandLabels.OPEN;
  };

  const filteredPlans = plans.filter((p) => {
    if (seatTypeFilter !== "ALL" && p.seatType !== seatTypeFilter) return false;
    if (selectedShiftId !== "ALL" && p.shiftId && p.shiftId !== selectedShiftId) {
      return false;
    }
    return true;
  });

  const activePlan: PublicBranchShowcase["plans"][number] | undefined =
    filteredPlans.find((p) => p.id === selectedPlanId) || filteredPlans[0] || plans[0];

  const activePlanMatchingShift = activePlan?.shiftId
    ? shiftAvailability.find((s) => s.shiftId === activePlan.shiftId)
    : activeShiftObj;
  const activePlanShiftFull = Boolean(
    activePlanMatchingShift && activePlanMatchingShift.status === "WAITLIST"
  );

  const dayChips = Array.from({ length: 5 }, (_, idx) => {
    const iso = addDaysIso(baseTodayIso, idx);
    return { iso, ...formatDayChip(iso, idx, locale) };
  });

  const galleryCount =
    branch.photos.length > 0 ? branch.photos.length : PLACEHOLDER_SCENES.length;

  const scrollGallery = (dir: -1 | 1) => {
    const el = galleryRef.current;
    if (!el) return;
    const step = 280;
    el.scrollBy({ left: dir * step, behavior: "smooth" });
    setGalleryIndex((prev) =>
      Math.max(0, Math.min(galleryCount - 1, prev + dir))
    );
  };

  const openSheet = (
    mode: "ENQUIRY" | "WAITLIST",
    shiftOverride?: string,
    intentOverride?: "ENQUIRY" | "VISIT" | "TRIAL"
  ) => {
    setSheetError(null);
    setSheetSuccessMsg(null);
    if (intentOverride) setEnquiryIntent(intentOverride);
    if (shiftOverride) setFormShiftId(shiftOverride);
    else if (selectedShiftId !== "ALL") setFormShiftId(selectedShiftId);
    setSheetMode(mode);
  };

  const handleSubmitSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    setSheetError(null);
    setSheetBusy(true);
    try {
      const endpoint =
        sheetMode === "WAITLIST"
          ? `/api/join/${encodeURIComponent(branch.code)}/waitlist`
          : `/api/enquire/${encodeURIComponent(branch.code)}`;

      const compiledNotes =
        sheetMode === "ENQUIRY"
          ? [
              enquiryIntent === "VISIT"
                ? `Visit requested: ${visitSlot}`
                : enquiryIntent === "TRIAL"
                ? "Free trial day requested"
                : null,
              formNotes.trim() || null,
            ]
              .filter(Boolean)
              .join(" | ") || undefined
          : formNotes.trim() || undefined;

      const payload =
        sheetMode === "WAITLIST"
          ? {
              studentName: formName.trim(),
              phone: formPhone.trim(),
              preferredShiftId: formShiftId || showcase.shifts[0]?.id,
              preferredZone: formZone.trim() || undefined,
              notes: compiledNotes,
              website: formWebsite,
            }
          : {
              fullName: formName.trim(),
              phone: formPhone.trim(),
              preferredShiftId: formShiftId || undefined,
              examGoal: formGoal.trim() || undefined,
              notes: compiledNotes,
              source: sourceParam,
              campaign: campaignParam || undefined,
              privacyAccepted: formConsent,
              whatsappOptIn: formConsent,
              website: formWebsite,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        message?: string;
        error?: string;
      } | null;

      if (!res.ok || !json?.success) {
        setSheetError(json?.error || "Could not submit your request. Check your details.");
        return;
      }
      setSheetSuccessMsg(
        json.message || "Submitted successfully! Our desk team will reach out."
      );
    } catch {
      setSheetError("Network error while submitting.");
    } finally {
      setSheetBusy(false);
    }
  };

  const translateLabel = (itemId: string, catalog: typeof BRANCH_AMENITIES) => {
    const match = catalog.find((c) => c.id === itemId);
    if (!match) return itemId;
    if (locale === "hi") return match.hi;
    if (locale === "mr") return match.mr;
    return match.label;
  };

  const waStickyHref = branch.whatsappNumber
    ? buildWhatsAppUrl(
        branch.whatsappNumber,
        `Hello, I saw ${showcase.libraryName} (${branch.name}) on StudySpace. Is a seat available?`
      )
    : "";

  const directionsHref = branch.mapUrl
    ? branch.mapUrl
    : branch.address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${showcase.libraryName} ${branch.address}`
      )}`
    : "";

  const hasParkingAmenity = branch.amenities.some((am) =>
    am.toLowerCase().includes("parking")
  );
  const maxPlanPauseDays = showcase.plans.reduce(
    (max, p) => (p.maxPauseDays > max ? p.maxPauseDays : max),
    0
  );
  const hasDedicatedPlans = showcase.plans.some((p) => p.seatType === "RESERVED");
  const hasFloatingPlans = showcase.plans.some((p) => p.seatType === "ROTATIONAL");
  const otherBranches = showcase.branchDirectory.filter(
    (b) => b.slug !== branch.slug
  );

  const ruleItems = [
    {
      id: "house",
      label: t.houseRulesLabel,
      content:
        branch.publicRules.length > 0 ? (
          <ul className="list-disc pl-5 space-y-1.5 text-caption text-fg-2">
            {branch.publicRules.map((rule, i) => (
              <li key={i}>{rule}</li>
            ))}
          </ul>
        ) : (
          <p className="text-caption text-fg-2">
            Phones must stay on silent inside reading zones. Ask the desk for holiday schedules.
          </p>
        ),
    },
    {
      id: "pause",
      label: t.pausePolicyLabel,
      content: (
        <p className="text-caption text-fg-2 tabular-nums">
          {maxPlanPauseDays > 0
            ? `Eligible monthly and longer plans allow pass pause up to ${maxPlanPauseDays} days.`
            : "Short passes run continuously from the start date. Ask the desk for custom hold options."}
        </p>
      ),
    },
    {
      id: "grace",
      label: t.graceLabel,
      content: (
        <p className="text-caption text-fg-2 tabular-nums">
          {branch.gracePeriodDays} days grace after pass expiry before seat release, plus{" "}
          {branch.seatHoldMinutes} minutes temporary seat hold during online registration.
        </p>
      ),
    },
    {
      id: "refund",
      label: t.refundLabel,
      content: <p className="text-caption text-fg-2">{branch.refundPolicy}</p>,
    },
  ];

  const faqItems = [
    {
      id: "visit",
      q: "Can I visit before I pay?",
      a: "Yes. Tap Book Visit / Enquire or message the desk on WhatsApp to visit the study hall before enrolling.",
    },
    {
      id: "seat",
      q: "Do I get a fixed seat?",
      a:
        hasDedicatedPlans && hasFloatingPlans
          ? "Reserved plans include your chosen numbered desk across your shift. Rotational plans allow any free seat in your shift."
          : hasDedicatedPlans
          ? "Active plans at this branch assign you a reserved numbered desk for your shift."
          : "Rotational passes let you use any vacant desk available during your shift hours.",
    },
    {
      id: "parent-pay",
      q: "Can my parents pay or get a receipt?",
      a: `Yes. ${
        branch.selfAdmissionMode === "ONLINE_PAYMENT"
          ? "Parents or guardians can pay online or via UPI/desk, and every payment issues a digital receipt with the student's details."
          : "Parents or guardians can visit or pay at the desk, and every payment issues a digital receipt with the student's details."
      }`,
    },
  ];

  const lowestPlanFeePaise =
    plans.length > 0
      ? plans.reduce((min, p) => (p.feePaise < min ? p.feePaise : min), plans[0].feePaise)
      : null;
  const startingFeeLabel =
    lowestPlanFeePaise !== null
      ? `Plans from ${formatWholeRupees(lowestPlanFeePaise)}`
      : null;

  const planJoinHref = activePlan
    ? `/b/${encodeURIComponent(branch.slug)}/join?planId=${encodeURIComponent(
        activePlan.id
      )}${
        activePlan.shiftId || activeShiftObj?.shiftId
          ? `&shiftId=${encodeURIComponent(
              activePlan.shiftId || activeShiftObj!.shiftId
            )}`
          : ""
      }&source=${encodeURIComponent(sourceParam)}`
    : `/b/${encodeURIComponent(branch.slug)}/join?source=${encodeURIComponent(
        sourceParam
      )}`;

  const heroPrimaryCta =
    branch.publicStatus === "PAUSED" || activePlanShiftFull
      ? {
          label: t.joinWaitlistBtn,
          onClick: () =>
            openSheet(
              "WAITLIST",
              activePlan?.shiftId || activePlanMatchingShift?.shiftId
            ),
        }
      : canSelfJoin && activePlan
      ? {
          label: t.joinBtn,
          href: planJoinHref,
        }
      : {
          label: t.bookVisitBtn,
          onClick: () => openSheet("ENQUIRY", activePlan?.shiftId || undefined),
        };

  const heroSecondaryCta =
    branch.publicStatus !== "PAUSED" && !activePlanShiftFull && canSelfJoin
      ? {
          label: t.bookVisitBtn,
          onClick: () =>
            openSheet("ENQUIRY", activePlan?.shiftId || undefined, "VISIT"),
        }
      : null;

  return (
    <div className="min-h-screen bg-page pb-32 lg:pb-12">
      <div className="max-w-6xl mx-auto lg:my-6 bg-surface min-h-screen lg:min-h-0 lg:rounded-container border-x lg:border border-line overflow-x-clip">
        <PublicBranchHeader
          showcase={showcase}
          locale={locale}
          onLocaleChange={setLocale}
          showDirectory={false}
          startingFeeLabel={startingFeeLabel}
          primaryCta={heroPrimaryCta}
          secondaryCta={heroSecondaryCta}
        />

        <div className="lg:grid lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-7 lg:border-r lg:border-line min-w-0">

        {/* Section 1: Seats by Shift (5-Day Pills + 20-Segment Meter + Expandable Zones) */}
        <section id="avail" className="px-4 sm:px-6 lg:px-8 pt-6 pb-4 border-b border-line space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-page-title sm:text-figure-lg font-bold tracking-tight text-fg">{t.liveShiftsTitle}</h2>
              <p className="text-caption text-fg-3 mt-0.5">{t.liveShiftsSub}</p>
            </div>
            <label className="inline-flex items-center gap-1.5 text-caption text-fg-3 shrink-0">
              <Calendar className="w-3.5 h-3.5" strokeWidth={1.75} />
              <input
                type="date"
                aria-label={t.checkDateLabel}
                value={checkDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setCheckDate(val);
                  if (val) void loadAvailability(val);
                }}
                className="min-h-9 px-2 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-caption"
              />
            </label>
          </div>

          {/* 5-day quick date strip */}
          <div
            role="group"
            aria-label={t.checkDateLabel}
            className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {dayChips.map((chip) => {
              const active = checkDate === chip.iso;
              return (
                <Button
                  key={chip.iso}
                  type="button"
                  variant={active ? "primary" : "secondary"}
                  size="sm"
                  aria-pressed={active}
                  onClick={() => {
                    setCheckDate(chip.iso);
                    void loadAvailability(chip.iso);
                  }}
                  className={`!h-auto flex-1 min-w-14 shrink-0 !min-h-11 !px-1.5 sm:!px-2 !py-1.5 !rounded-control !flex !flex-col !items-center !justify-center !gap-0 text-center ${
                    active
                      ? "!bg-night !text-white !border-night hover:!bg-night"
                      : "!bg-surface !text-fg-2 !border-line hover:!border-line-strong hover:!text-fg"
                  }`}
                >
                  <span className="block text-caption font-semibold leading-tight whitespace-nowrap">
                    {chip.mobileTop ? (
                      <>
                        <span className="sm:hidden">{chip.mobileTop}</span>
                        <span className="hidden sm:inline">{chip.top}</span>
                      </>
                    ) : (
                      chip.top
                    )}
                  </span>
                  <span
                    className={`block text-overline tabular-nums leading-tight mt-0.5 font-normal ${
                      active ? "text-white/75" : "text-fg-3"
                    }`}
                  >
                    {chip.bottom}
                  </span>
                </Button>
              );
            })}
          </div>

          {showcase.shiftsEnabled === false ? (
            <div className="p-4 rounded-control bg-sunken border border-line flex items-center justify-between gap-3 mb-3">
              <div>
                <p className="text-sm font-semibold text-fg">
                  All-day open seating
                </p>
                <p className="text-caption text-fg-3">
                  {branch.availableSeats !== null && branch.totalSeats !== null
                    ? `${branch.availableSeats} of ${branch.totalSeats} desks available today`
                    : "Flexible all-day study desk access"}
                </p>
              </div>
              <Badge variant={branch.availableSeats === 0 ? "overdue" : "active"}>
                {branch.availableSeats === 0 ? "Waitlist" : "Open"}
              </Badge>
            </div>
          ) : availabilityLoading && shiftAvailability.length === 0 ? (
            <div className="space-y-2 pb-4">
              <div className="h-16 rounded-control bg-sunken animate-pulse" />
              <div className="h-16 rounded-control bg-sunken animate-pulse" />
            </div>
          ) : shiftAvailability.length === 0 ? (
            <div className="p-4 rounded-control bg-sunken border border-line text-caption text-fg-2 space-y-2 mb-3">
              <p className="font-semibold text-fg">
                Hall seating layout is being finalized for this branch.
              </p>
              <p>
                Submit an enquiry or ask for upcoming shift opening alerts — our desk replies with live seat details.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-line border-t border-line md:divide-y-0 md:border-t-0 md:grid md:grid-cols-2 md:gap-3">
              {shiftAvailability.map((sa) => {
                const isExpanded = expandedShiftId === sa.shiftId;
                const statusColor =
                  sa.status === "WAITLIST"
                    ? "text-bad"
                    : sa.status === "LOW"
                    ? "text-warn"
                    : sa.status === "HIDDEN"
                    ? "text-fg-2"
                    : "text-ok";
                const fillSegments =
                  sa.status === "HIDDEN"
                    ? 0
                    : sa.availableSeats !== null && sa.totalSeats
                    ? Math.max(
                        sa.availableSeats > 0 ? 1 : 0,
                        Math.round((sa.availableSeats / sa.totalSeats) * 20)
                      )
                    : sa.status === "WAITLIST"
                    ? 0
                    : sa.status === "LOW"
                    ? 4
                    : 14;

                return (
                  <div
                    key={sa.shiftId}
                    className="md:border md:border-line md:rounded-control md:px-4 md:py-1 bg-surface"
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      aria-expanded={isExpanded}
                      onClick={() => {
                        setExpandedShiftId((prev) =>
                          prev === sa.shiftId ? null : sa.shiftId
                        );
                        setSelectedShiftId(sa.shiftId);
                      }}
                      className="w-full !h-auto !px-0 !py-3.5 !rounded-none !border-0 !text-left !grid !grid-cols-[1fr_auto] gap-x-3 gap-y-2 items-center !font-normal hover:!bg-sunken/40"
                    >
                      <div className="min-w-0">
                        <p className="text-row font-semibold text-fg truncate">
                          {sa.name}
                        </p>
                        <p className="text-caption text-fg-3 tabular-nums">
                          {sa.startTime} - {sa.endTime}
                        </p>
                      </div>

                      <div
                        className={`flex items-center gap-1.5 text-secondary font-semibold tabular-nums ${statusColor}`}
                      >
                        <span>{formatShiftBadgeText(sa)}</span>
                        <ChevronRight
                          className={`w-4 h-4 text-fg-3 transition-transform duration-150 ${
                            isExpanded ? "rotate-90" : ""
                          }`}
                          strokeWidth={1.75}
                        />
                      </div>

                      {sa.status !== "HIDDEN" && (
                        <div
                          aria-hidden="true"
                          className="col-span-2 flex items-center gap-1"
                        >
                          {Array.from({ length: 20 }, (_, segIdx) => {
                            const filled = segIdx < fillSegments;
                            return (
                              <span
                                key={segIdx}
                                className={`flex-1 h-2 rounded-seat-sm ${
                                  filled
                                    ? sa.status === "LOW"
                                      ? "bg-lamp"
                                      : "bg-accent"
                                    : "bg-sunken"
                                }`}
                              />
                            );
                          })}
                        </div>
                      )}
                    </Button>

                    {isExpanded && (
                      <div className="pb-4 space-y-3">
                        {sa.zoneBreakdown.length > 0 && sa.status !== "HIDDEN" && (
                          <div className="divide-y divide-line border-t border-dashed border-line">
                            {sa.zoneBreakdown.map((zb) => (
                              <div
                                key={zb.zone}
                                className="py-2 flex items-center justify-between gap-2 text-secondary"
                              >
                                <span className="text-fg-2">{formatZoneLabel(zb.zone)}</span>
                                <span className="font-semibold text-fg tabular-nums">
                                  {zb.available !== null && zb.total !== null
                                    ? `${zb.available}/${zb.total}`
                                    : bandLabels[zb.status]}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <p className="text-caption text-fg-3">
                          Zones with fewer than 3 seats display a band so individual bookings stay private.
                        </p>

                        <div className="flex flex-wrap gap-2">
                          {branch.publicStatus === "PAUSED" ||
                          sa.status === "WAITLIST" ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openSheet("WAITLIST", sa.shiftId)}
                            >
                              {t.joinWaitlistBtn}
                            </Button>
                          ) : branch.selfAdmissionMode === "ENQUIRY_ONLY" ||
                            showcase.otpLiveReady === false ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openSheet("ENQUIRY", sa.shiftId)}
                            >
                              {t.bookVisitBtn}
                            </Button>
                          ) : (
                            <Link
                              href={`/b/${encodeURIComponent(
                                branch.slug
                              )}/join?shiftId=${encodeURIComponent(
                                sa.shiftId
                              )}&source=${encodeURIComponent(sourceParam)}`}
                              className={buttonClasses({ variant: "primary", size: "sm" })}
                            >
                              {t.joinBtn}
                            </Link>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 2: Plans & Transparent Admission Total */}
        <section id="plans" className="px-4 sm:px-6 lg:px-8 py-6 border-b border-line space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-page-title sm:text-figure-lg font-bold tracking-tight text-fg flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-accent shrink-0" strokeWidth={1.75} />
                <span>{t.plansTitle}</span>
              </h2>
              <p className="text-caption text-fg-3 mt-0.5">{t.plansSub}</p>
            </div>
            <div className="min-w-36">
              <Dropdown
                triggerVariant="field"
                value={seatTypeFilter}
                onChange={(v) =>
                  setSeatTypeFilter(v as "ALL" | "RESERVED" | "ROTATIONAL")
                }
                options={[
                  { value: "ALL", label: t.allSeatTypes },
                  { value: "RESERVED", label: t.dedicated },
                  { value: "ROTATIONAL", label: t.floating },
                ]}
              />
            </div>
          </div>

          {/* Shift Filter Tabs */}
          {showcase.shiftsEnabled !== false && showcase.shifts.length > 0 && (
          <div
            role="group"
            aria-label="Filter plans by shift"
            className="flex items-center gap-2 overflow-x-auto pb-0.5 pr-5 [mask-image:linear-gradient(to_right,black_calc(100%-20px),transparent)] sm:pr-0 sm:[mask-image:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <Button
              type="button"
              variant={selectedShiftId === "ALL" ? "primary" : "secondary"}
              size="sm"
              aria-pressed={selectedShiftId === "ALL"}
              onClick={() => setSelectedShiftId("ALL")}
              className={`shrink-0 !min-h-10 sm:!min-h-9 !px-3.5 !rounded-full !text-caption !font-semibold ${
                selectedShiftId === "ALL"
                  ? "!bg-accent !text-on-accent !border-accent"
                  : "!bg-sunken !text-fg-2 !border-line hover:!text-fg"
              }`}
            >
              {t.allShifts}
            </Button>
            {showcase.shifts.map((sh) => {
              const active = selectedShiftId === sh.id;
              return (
                <Button
                  key={sh.id}
                  type="button"
                  variant={active ? "primary" : "secondary"}
                  size="sm"
                  aria-pressed={active}
                  onClick={() => setSelectedShiftId(sh.id)}
                  className={`shrink-0 !min-h-10 sm:!min-h-9 !px-3.5 !rounded-full !text-caption !font-semibold ${
                    active
                      ? "!bg-accent !text-on-accent !border-accent"
                      : "!bg-sunken !text-fg-2 !border-line hover:!text-fg"
                  }`}
                >
                  {sh.name}
                </Button>
              );
            })}
          </div>
          )}

          {/* Selectable Hairline Plan Rows */}
          {filteredPlans.length === 0 ? (
            <p className="py-6 text-center text-caption text-fg-3 border-y border-line">
              No plans match the selected shift and seat type filter.
            </p>
          ) : (
            <div className="divide-y divide-line border-y border-line md:divide-y-0 md:border-y-0 md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-3">
              {filteredPlans.map((plan) => {
                const selected = activePlan?.id === plan.id;
                return (
                  <Button
                    key={plan.id}
                    type="button"
                    variant="ghost"
                    aria-pressed={selected}
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`w-full !h-auto !px-3 !py-3.5 md:!p-4 !rounded-control !border-transparent md:!border !text-left !grid !grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 !items-center !font-normal ${
                      selected
                        ? "!bg-accent-soft md:!border-accent hover:!bg-accent-soft"
                        : "md:!border-line hover:!bg-sunken/40"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-row font-semibold text-fg">{plan.name}</p>
                      <p className="text-caption text-fg-3 tabular-nums">
                        {plan.durationDays} days |{" "}
                        {plan.seatType === "ROTATIONAL" ? t.floating : t.dedicated}
                        {plan.shiftName ? ` | ${plan.shiftName}` : ""} | Up to{" "}
                        {plan.maxPauseDays}d pause
                      </p>
                    </div>
                    <span className="font-semibold text-section text-fg tabular-nums text-right">
                      {formatWholeRupees(plan.feePaise)}
                    </span>
                  </Button>
                );
              })}
            </div>
          )}

          {/* Transparent Fee Breakdown Summary Card for Selected Plan (Mobile/Tablet inline; Desktop uses sticky rail) */}
          {activePlan && (
            <div className="lg:hidden p-4 rounded-card bg-sunken border border-line space-y-2 text-secondary">
              <div className="flex items-center justify-between gap-2">
                <span className="text-fg-2">
                  {activePlan.seatType === "ROTATIONAL" ? "Rotational" : "Reserved"} plan ({activePlan.durationDays} days)
                </span>
                <span className="font-medium text-fg tabular-nums">
                  {formatPaise(activePlan.feePaise)}
                </span>
              </div>
              {activePlan.registrationFeePaise > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-fg-2">Registration, one time</span>
                  <span className="font-medium text-fg tabular-nums">
                    {formatPaise(activePlan.registrationFeePaise)}
                  </span>
                </div>
              )}
              {activePlan.depositPaise > 0 && (
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-fg-2">Refundable deposit</span>
                    <span className="font-medium text-fg tabular-nums">
                      {formatPaise(activePlan.depositPaise)}
                    </span>
                  </div>
                  <p className="text-caption text-fg-3">
                    Returned upon exit when seat card and locker keys are returned. See full deposit policy below.
                  </p>
                </div>
              )}
              <div className="pt-2.5 border-t border-line flex items-baseline justify-between gap-2 font-semibold text-fg">
                <span>{t.totalAtAdmission}</span>
                <span className="text-section text-accent tabular-nums">
                  {formatPaise(activePlan.totalIntakePaise)}
                </span>
              </div>
              {branch.gstin && (
                <p className="text-overline text-fg-3">
                  {t.gstNote} GSTIN:{" "}
                  <span className="font-mono text-fg-2">{branch.gstin}</span>
                </p>
              )}
            </div>
          )}

          {/* Action Row for Selected Plan (Mobile/Tablet inline; Desktop uses sticky rail) */}
          <div className="lg:hidden flex flex-wrap gap-2.5">
            {branch.publicStatus === "PAUSED" || activePlanShiftFull ? (
              <Button
                variant="primary"
                size="lg"
                className="flex-1 justify-center"
                onClick={() =>
                  openSheet(
                    "WAITLIST",
                    activePlan?.shiftId || activePlanMatchingShift?.shiftId
                  )
                }
              >
                {t.joinWaitlistBtn}
              </Button>
            ) : canSelfJoin && activePlan ? (
              <>
                <Link
                  href={`/b/${encodeURIComponent(
                    branch.slug
                  )}/join?planId=${encodeURIComponent(activePlan.id)}${
                    activePlan.shiftId || activeShiftObj?.shiftId
                      ? `&shiftId=${encodeURIComponent(
                          activePlan.shiftId || activeShiftObj!.shiftId
                        )}`
                      : ""
                  }&source=${encodeURIComponent(sourceParam)}`}
                  className={buttonClasses({
                    variant: "primary",
                    size: "lg",
                    className: "flex-1 justify-center",
                  })}
                >
                  {t.joinBtn}
                </Link>
                <Button
                  variant="secondary"
                  size="lg"
                  className="flex-1 justify-center"
                  onClick={() => openSheet("ENQUIRY", activePlan.shiftId || undefined)}
                >
                  {t.bookVisitBtn}
                </Button>
              </>
            ) : (
              <Button
                variant="primary"
                size="lg"
                className="flex-1 justify-center"
                onClick={() => openSheet("ENQUIRY", activePlan?.shiftId || undefined)}
              >
                {t.bookVisitBtn}
              </Button>
            )}
          </div>
        </section>

        {/* Section 3: Inside the Library (Photo Carousel + Architectural SVG Fallbacks) */}
        <section id="photos" className="px-4 sm:px-6 lg:px-8 py-6 border-b border-line space-y-3">
          <div>
            <h2 className="text-page-title sm:text-figure-lg font-bold tracking-tight text-fg">{t.photosTitle}</h2>
            <p className="text-caption text-fg-3 mt-0.5">{t.photosSub}</p>
          </div>

          <div
            ref={galleryRef}
            tabIndex={0}
            aria-label="Study hall gallery"
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") scrollGallery(1);
              if (e.key === "ArrowLeft") scrollGallery(-1);
            }}
            className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {branch.photos.length > 0
              ? branch.photos.map((ph, idx) => {
                  const key = `${ph.url}-${idx}`;
                  const resolvedUrl = normalizePublicImageUrl(ph.url) || ph.url;
                  const broken = Boolean(failedPhotoKeys[key]);
                  return (
                    <Button
                      key={key}
                      type="button"
                      variant="ghost"
                      disabled={broken}
                      onClick={() => !broken && setLightboxPhoto(resolvedUrl)}
                      className="flex-none !h-auto !w-[78%] !max-w-[300px] aspect-[16/10] !p-0 snap-start !rounded-card overflow-hidden !border !border-line !bg-sunken relative disabled:cursor-default group"
                    >
                      {broken ? (
                        <div className="w-full h-full flex flex-col items-center justify-center px-4 text-center text-caption text-fg-3">
                          <Camera className="w-5 h-5 mb-1.5 text-fg-3" strokeWidth={1.75} />
                          <span>Photo unavailable</span>
                        </div>
                      ) : (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={resolvedUrl}
                          alt={ph.caption || `${branch.name} study area ${idx + 1}`}
                          loading="lazy"
                          onError={() =>
                            setFailedPhotoKeys((prev) => ({ ...prev, [key]: true }))
                          }
                          className="w-full h-full object-cover"
                        />
                      )}
                      {ph.caption && (
                        <span className="absolute inset-x-0 bottom-0 px-3 py-2 bg-night/80 text-white text-caption font-medium text-left">
                          {ph.caption}
                        </span>
                      )}
                    </Button>
                  );
                })
              : PLACEHOLDER_SCENES.map((sc, idx) => (
                  <figure
                    key={sc.id}
                    className="flex-none w-[78%] max-w-[280px] snap-start rounded-card overflow-hidden border border-line relative m-0"
                  >
                    <svg viewBox="0 0 200 130" className="block w-full h-auto">
                      <defs>
                        <linearGradient id={`gal-${idx}`} x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0" stopColor={sc.bgStart} />
                          <stop offset="1" stopColor={sc.bgEnd} />
                        </linearGradient>
                      </defs>
                      <rect width="200" height="130" fill={`url(#gal-${idx})`} />
                      {sc.id === "cabins" && (
                        <>
                          {[0, 1, 2, 3].map((i) => (
                            <g key={i}>
                              <rect x={14 + i * 46} y="34" width="38" height="72" rx="4" fill="#06201D" opacity=".55" />
                              <rect x={20 + i * 46} y="78" width="26" height="6" rx="2" fill="#2E8C7D" />
                              <circle cx={33 + i * 46} cy="66" r="5" fill="#F6C469" />
                            </g>
                          ))}
                        </>
                      )}
                      {sc.id === "hall" && (
                        <>
                          {[0, 1, 2].map((r) =>
                            [0, 1, 2, 3, 4].map((c) => (
                              <rect
                                key={`${r}-${c}`}
                                x={16 + c * 36}
                                y={40 + r * 24}
                                width="28"
                                height="9"
                                rx="2"
                                fill="#2E8C7D"
                                opacity={0.5 + r * 0.15}
                              />
                            ))
                          )}
                          <circle cx="100" cy="30" r="6" fill="#F6C469" />
                        </>
                      )}
                      {sc.id === "reception" && (
                        <>
                          <rect x="30" y="68" width="140" height="32" rx="6" fill="#0A2430" opacity=".65" />
                          <rect x="30" y="62" width="140" height="10" rx="4" fill="#5FB0CC" />
                          <circle cx="156" cy="42" r="14" fill="#2E8C5B" />
                          <circle cx="72" cy="44" r="5" fill="#F6C469" />
                        </>
                      )}
                      {sc.id === "lockers" && (
                        <>
                          {Array.from({ length: 18 }, (_, i) => (
                            <rect
                              key={i}
                              x={20 + (i % 6) * 28}
                              y={24 + Math.floor(i / 6) * 28}
                              width="22"
                              height="22"
                              rx="3"
                              fill="#8A9AD6"
                              opacity=".7"
                            />
                          ))}
                        </>
                      )}
                    </svg>
                    <figcaption className="px-3 py-2 bg-sunken text-fg text-caption font-semibold border-t border-line">
                      {sc.label}
                    </figcaption>
                  </figure>
                ))}
          </div>

          <div className="flex items-center justify-between gap-2 text-caption text-fg-3">
            <span className="tabular-nums">
              {galleryIndex + 1} of {galleryCount}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="icon"
                aria-label="Previous photo"
                onClick={() => scrollGallery(-1)}
                className="!w-10 !h-10 !min-h-10 !rounded-full !bg-sunken"
              >
                <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                aria-label="Next photo"
                onClick={() => scrollGallery(1)}
                className="!w-10 !h-10 !min-h-10 !rounded-full !bg-sunken"
              >
                <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
              </Button>
            </div>
          </div>
        </section>

        {/* Section 4: Amenities & Acoustic Noise Zones */}
        {(branch.amenities.length > 0 || branch.acousticZones.length > 0) && (
          <section id="fac" className="px-4 sm:px-6 lg:px-8 py-6 border-b border-line space-y-4">
            <h2 className="text-page-title sm:text-figure-lg font-bold tracking-tight text-fg">{t.amenitiesTitle}</h2>

            {branch.amenities.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 border-b border-line">
                {branch.amenities.map((am) => {
                  const text = translateLabel(am, BRANCH_AMENITIES);
                  const Icon = getAmenityIcon(text);
                  return (
                    <div
                      key={am}
                      className="min-h-12 py-2.5 border-t border-line flex items-center gap-3 text-secondary text-fg"
                    >
                      <Icon className="w-5 h-5 text-accent shrink-0" strokeWidth={1.75} />
                      <span>{text}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {branch.acousticZones.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
                  {t.acousticTitle}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {branch.acousticZones.map((az) => {
                    const barHeights =
                      az.mode === "SILENT"
                        ? [15, 15, 15, 15, 15]
                        : az.mode === "AUDIO_EARPHONES"
                        ? [30, 55, 40, 65, 35]
                        : [60, 95, 75, 90, 55];
                    return (
                      <div
                        key={az.name}
                        className="p-3 rounded-card bg-sunken border border-line space-y-2"
                      >
                        <div className="flex items-end gap-1 h-7" aria-hidden="true">
                          {barHeights.map((h, i) => (
                            <span
                              key={i}
                              className="flex-1 rounded-tag bg-accent opacity-80"
                              style={{ height: `${h}%` }}
                            />
                          ))}
                        </div>
                        <div>
                          <p className="text-caption font-semibold text-fg">
                            {formatZoneLabel(az.name)}
                          </p>
                          <p className="text-overline text-fg-3 mt-0.5">
                            {ACOUSTIC_MODE_LABELS[az.mode]}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Section 5: Safety & Trust with 3-Tier Proof Levels */}
        <section id="safe" className="px-4 sm:px-6 lg:px-8 py-6 border-b border-line space-y-3.5">
          <div>
            <h2 className="text-page-title sm:text-figure-lg font-bold tracking-tight text-fg flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-ok shrink-0" strokeWidth={1.75} />
              <span>{t.safetyTitle}</span>
            </h2>
            <p className="text-caption text-fg-3 mt-0.5">{t.safetySub}</p>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-2 text-caption text-fg-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-5 h-5 rounded-full bg-accent text-on-accent inline-flex items-center justify-center">
                <CheckCircle2 className="w-3 h-3" strokeWidth={2.2} />
              </span>
              <span>Checked</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-5 h-5 rounded-full bg-accent-soft text-accent inline-flex items-center justify-center">
                <Camera className="w-3 h-3" strokeWidth={2} />
              </span>
              <span>Photo shown</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-5 h-5 rounded-full border border-line-strong text-fg-3 inline-flex items-center justify-center">
                <Eye className="w-3 h-3" strokeWidth={2} />
              </span>
              <span>Owner says</span>
            </span>
          </div>

          {(branch.safetySignals || []).length > 0 ? (
            <ul className="divide-y divide-line border-y border-line">
              {branch.safetySignals.map((sig) => {
                const label = translateLabel(sig.id, BRANCH_SAFETY_BADGES);
                const proofLabel = SAFETY_PROOF_LABELS[sig.level] || "Owner says";
                return (
                  <li
                    key={sig.id}
                    className="py-3 flex items-start justify-between gap-3 text-secondary"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {sig.level === "CHECKED" ? (
                        <span className="w-6 h-6 rounded-full bg-accent text-on-accent inline-flex items-center justify-center shrink-0 mt-0.5">
                          <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2.2} />
                        </span>
                      ) : sig.level === "PHOTO_SHOWN" ? (
                        <span className="w-6 h-6 rounded-full bg-accent-soft text-accent inline-flex items-center justify-center shrink-0 mt-0.5">
                          <Camera className="w-3.5 h-3.5" strokeWidth={2} />
                        </span>
                      ) : (
                        <span className="w-6 h-6 rounded-full border border-line-strong text-fg-3 inline-flex items-center justify-center shrink-0 mt-0.5">
                          <Eye className="w-3.5 h-3.5" strokeWidth={2} />
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-fg text-secondary">
                          {label}
                          {sig.certNumber ? ` (#${sig.certNumber})` : ""}
                        </p>
                        <p className="text-caption text-fg-3">
                          {sig.note ? `${proofLabel} — ${sig.note}` : proofLabel}
                        </p>
                        {sig.photoUrl && (
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            onClick={() =>
                              setLightboxPhoto(normalizePublicImageUrl(sig.photoUrl) || sig.photoUrl!)
                            }
                            className="!min-h-0 !h-auto !p-0 !mt-1 underline"
                          >
                            View proof photo
                          </Button>
                        )}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setReportSignalId(sig.id);
                        setReportResult(null);
                        setReportModalOpen(true);
                      }}
                      className="!min-h-0 !h-auto !px-1 !py-0.5 !border-transparent !text-caption !text-fg-3 hover:!text-bad shrink-0"
                      aria-label={`Report issue with ${label}`}
                    >
                      Report
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="divide-y divide-line border-y border-line md:divide-y-0 md:border-y-0 md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-3">
              {showcase.tenantVerified && (
                <div className="py-3 flex items-start gap-3 text-secondary">
                  <span className="w-6 h-6 rounded-full bg-accent text-on-accent inline-flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2.2} />
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-fg text-secondary">
                      Phone and address confirmed
                    </p>
                    <p className="text-caption text-fg-3">
                      Owner desk phone and map location verified.
                    </p>
                  </div>
                </div>
              )}
              <div className="py-3 text-caption text-fg-3">
                The branch owner has not published additional facility safety badges or certificates yet.
              </div>
            </div>
          )}

          <p className="text-caption text-fg-3 flex items-center gap-1.5">
            <span>Something wrong?</span>
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={() => {
                setReportSignalId("");
                setReportResult(null);
                setReportModalOpen(true);
              }}
              className="!min-h-0 !h-auto !p-0 underline"
            >
              <Flag className="w-3 h-3" />
              <span>Report a problem</span>
            </Button>
          </p>
        </section>

        {/* Section 6: Getting Here */}
        {(branch.address || directionsHref) && (
          <section id="get" className="px-4 sm:px-6 lg:px-8 py-6 border-b border-line space-y-3.5">
            <div>
              <h2 className="text-page-title sm:text-figure-lg font-bold tracking-tight text-fg">{t.gettingHereTitle}</h2>
              <p className="text-caption text-fg-3 mt-0.5">{t.gettingHereSub}</p>
            </div>

            <div className="divide-y divide-line border-y border-line">
              {branch.address && (
                <div className="py-3 flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-accent shrink-0 mt-0.5" strokeWidth={1.75} />
                  <div className="min-w-0">
                    <p className="text-secondary font-semibold text-fg">{branch.address}</p>
                    <p className="text-caption text-fg-3 mt-0.5">
                      Hours: {branch.openingHours}
                    </p>
                  </div>
                </div>
              )}
              {hasParkingAmenity && (
                <div className="py-3 flex items-start gap-3">
                  <Zap className="w-5 h-5 text-accent shrink-0 mt-0.5" strokeWidth={1.75} />
                  <div className="min-w-0">
                    <p className="text-secondary font-semibold text-fg">Parking available</p>
                    <p className="text-caption text-fg-3 mt-0.5">
                      Two-wheeler / visitor parking noted in branch facilities.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {directionsHref && (
              <div className="pt-0.5">
                <a
                  href={directionsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClasses({ variant: "secondary", size: "md" })}
                >
                  <MapPin className="w-4 h-4" strokeWidth={1.75} />
                  <span>Directions</span>
                  <ExternalLink className="w-3.5 h-3.5 text-fg-3" strokeWidth={1.75} />
                </a>
              </div>
            )}
          </section>
        )}

        {/* Section 7: Rules, Pause & Deposit Policy */}
        <section id="rules" className="px-4 sm:px-6 lg:px-8 py-6 border-b border-line space-y-3">
          <div>
            <h2 className="text-page-title sm:text-figure-lg font-bold tracking-tight text-fg">{t.rulesTitle}</h2>
            <p className="text-caption text-fg-3 mt-0.5">{t.rulesSub}</p>
          </div>

          <div className="divide-y divide-line border-y border-line">
            {ruleItems.map((item) => {
              const isOpen = openRuleId === item.id;
              return (
                <div key={item.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    aria-expanded={isOpen}
                    onClick={() => setOpenRuleId(isOpen ? null : item.id)}
                    className="w-full !min-h-12 !h-auto !px-0 !py-3 !rounded-none !border-0 !justify-between !text-left !text-secondary !font-semibold !text-fg"
                  >
                    <span>{item.label}</span>
                    <ChevronRight
                      className={`w-4 h-4 text-fg-3 shrink-0 transition-transform duration-150 ${
                        isOpen ? "rotate-90" : ""
                      }`}
                      strokeWidth={1.75}
                    />
                  </Button>
                  {isOpen && <div className="pb-3.5">{item.content}</div>}
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 8: Student Reviews */}
        <section id="rev" className="px-4 sm:px-6 lg:px-8 py-6 border-b border-line space-y-3">
          <div>
            <h2 className="font-display text-page-title sm:text-figure-lg font-bold tracking-tight text-fg">{t.reviewsTitle}</h2>
            <p className="text-caption text-fg-3 mt-0.5">{t.reviewsSub}</p>
          </div>
          <div className="p-4 rounded-card bg-sunken border border-line text-caption text-fg-2 space-y-1">
            <p className="font-semibold text-fg">No verified student reviews published yet</p>
            <p className="text-fg-3">
              Book a free visit or ask for a trial day via the enquiry button below to see the quiet cabins and seating before you join.
            </p>
          </div>
        </section>

        {/* Section 9: Common Questions */}
        <section id="faq" className="px-4 sm:px-6 lg:px-8 py-6 border-b border-line space-y-3">
          <h2 className="font-display text-page-title sm:text-figure-lg font-bold tracking-tight text-fg">{t.faqTitle}</h2>
          <div className="divide-y divide-line border-y border-line">
            {faqItems.map((item) => {
              const isOpen = openFaqId === item.id;
              return (
                <div key={item.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                    className="w-full !min-h-12 !h-auto !px-0 !py-3 !rounded-none !border-0 !justify-between !text-left !text-secondary !font-semibold !text-fg"
                  >
                    <span>{item.q}</span>
                    <ChevronRight
                      className={`w-4 h-4 text-fg-3 shrink-0 transition-transform duration-150 ${
                        isOpen ? "rotate-90" : ""
                      }`}
                      strokeWidth={1.75}
                    />
                  </Button>
                  {isOpen && (
                    <p className="pb-3.5 text-caption text-fg-2 leading-relaxed">{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 10: Other Branches */}
        {otherBranches.length > 0 && (
          <section id="oth" className="px-4 sm:px-6 lg:px-8 py-6 border-b border-line space-y-3">
            <h2 className="text-page-title sm:text-figure-lg font-bold tracking-tight text-fg">{t.otherBranchesTitle}</h2>
            <div className="divide-y divide-line border-y border-line">
              {otherBranches.map((sib) => {
                const sibBandLabel = BAND_COPY[locale][sib.availabilityBand];
                return (
                  <Link
                    key={sib.id}
                    href={`/b/${encodeURIComponent(sib.slug)}`}
                    className="min-h-16 py-3 flex items-center justify-between gap-3 hover:bg-sunken/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-secondary font-semibold text-fg truncate">
                        {sib.name}
                      </p>
                      <p className="text-caption text-fg-3 truncate mt-0.5">
                        {sib.address || `Branch code ${sib.code}`}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      {sib.startingFeePaise !== null ? (
                        <p className="text-caption font-semibold text-fg tabular-nums">
                          from {formatWholeRupees(sib.startingFeePaise)}
                        </p>
                      ) : (
                        <p className="text-caption font-semibold text-fg-2">
                          {sibBandLabel}
                        </p>
                      )}
                      {sib.startingFeePaise !== null && (
                        <p className="text-overline text-fg-3 mt-0.5">{sibBandLabel}</p>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

          </div>

          {/* Desktop Sticky Booking & Fee Summary Rail */}
          <aside
            aria-label="Plan summary and admission"
            className="hidden lg:block lg:col-span-5 lg:sticky lg:top-6 lg:p-6 space-y-4"
          >
            <div className="p-5 rounded-card bg-surface border border-line space-y-4">
              {activePlan ? (
                <>
                  <div>
                    <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
                      Selected plan
                    </p>
                    <div className="mt-1 flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-section font-bold text-fg">
                        {activePlan.name}
                      </h3>
                      <span className="font-display text-price font-bold text-fg tabular-nums">
                        {formatWholeRupees(activePlan.feePaise)}
                      </span>
                    </div>
                    <p className="text-caption text-fg-3 mt-0.5 tabular-nums">
                      {activePlan.durationDays} days |{" "}
                      {activePlan.seatType === "ROTATIONAL"
                        ? t.floating
                        : t.dedicated}
                      {activePlan.shiftName ? ` | ${activePlan.shiftName}` : ""}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-control bg-sunken border border-line space-y-2 text-secondary">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-fg-2">
                        {activePlan.seatType === "ROTATIONAL"
                          ? "Rotational"
                          : "Reserved"}{" "}
                        plan ({activePlan.durationDays} days)
                      </span>
                      <span className="font-medium text-fg tabular-nums">
                        {formatPaise(activePlan.feePaise)}
                      </span>
                    </div>
                    {activePlan.registrationFeePaise > 0 && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-fg-2">Registration, one time</span>
                        <span className="font-medium text-fg tabular-nums">
                          {formatPaise(activePlan.registrationFeePaise)}
                        </span>
                      </div>
                    )}
                    {activePlan.depositPaise > 0 && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-fg-2">Refundable deposit</span>
                        <span className="font-medium text-fg tabular-nums">
                          {formatPaise(activePlan.depositPaise)}
                        </span>
                      </div>
                    )}
                    <div className="pt-2 border-t border-line flex items-baseline justify-between gap-2 font-semibold text-fg">
                      <span>{t.totalAtAdmission}</span>
                      <span className="text-section text-accent tabular-nums">
                        {formatPaise(activePlan.totalIntakePaise)}
                      </span>
                    </div>
                    {branch.gstin && (
                      <p className="text-overline text-fg-3">
                        {t.gstNote} GSTIN:{" "}
                        <span className="font-mono text-fg-2">{branch.gstin}</span>
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <div className="space-y-1">
                  <h3 className="font-display text-section font-bold text-fg">
                    Visit or enquire
                  </h3>
                  <p className="text-caption text-fg-3">
                    Ask the desk for current shift availability and seat options.
                  </p>
                </div>
              )}

              <div className="space-y-2">
                {branch.publicStatus === "PAUSED" || activePlanShiftFull ? (
                  <Button
                    variant="primary"
                    size="lg"
                    className="w-full justify-center"
                    onClick={() =>
                      openSheet(
                        "WAITLIST",
                        activePlan?.shiftId || activePlanMatchingShift?.shiftId
                      )
                    }
                  >
                    {t.joinWaitlistBtn}
                  </Button>
                ) : canSelfJoin && activePlan ? (
                  <>
                    <Link
                      href={planJoinHref}
                      className={buttonClasses({
                        variant: "primary",
                        size: "lg",
                        className: "w-full justify-center",
                      })}
                    >
                      {t.joinBtn}
                    </Link>
                    <Button
                      variant="secondary"
                      size="lg"
                      className="w-full justify-center"
                      onClick={() =>
                        openSheet(
                          "ENQUIRY",
                          activePlan.shiftId || undefined,
                          "VISIT"
                        )
                      }
                    >
                      {t.bookVisitBtn}
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="primary"
                    size="lg"
                    className="w-full justify-center"
                    onClick={() =>
                      openSheet("ENQUIRY", activePlan?.shiftId || undefined)
                    }
                  >
                    {t.bookVisitBtn}
                  </Button>
                )}
              </div>

              {(branch.phone || waStickyHref) && (
                <div className="pt-2 border-t border-line flex items-center justify-between gap-3 text-caption text-fg-3">
                  <span>Questions before joining?</span>
                  <div className="flex items-center gap-3 font-semibold text-accent">
                    {branch.phone && (
                      <a
                        href={`tel:${branch.phone.replace(/\s+/g, "")}`}
                        className="hover:underline"
                      >
                        Call
                      </a>
                    )}
                    {waStickyHref && (
                      <a
                        href={waStickyHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:underline"
                      >
                        WhatsApp
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* Public Page Footer */}
        <footer className="px-4 sm:px-6 lg:px-8 py-6 border-t border-line text-caption text-fg-3 space-y-2">
          <p className="font-semibold text-fg-2">
            {showcase.libraryName} ({branch.name})
          </p>
          {branch.gstin && (
            <p className="font-mono text-overline">GSTIN {branch.gstin}</p>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link href="/privacy" className="text-accent underline">
              Privacy Notice
            </Link>
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={() => {
                setReportSignalId("");
                setReportResult(null);
                setReportModalOpen(true);
              }}
              className="!min-h-0 !h-auto !p-0 underline"
            >
              Report a problem
            </Button>
            <span>Page by StudySpace OS</span>
          </div>
        </footer>
      </div>

      {/* Sticky Bottom Conversion Bar (Mobile & Tablet only; Desktop uses inline CTAs) */}
      <div className="lg:hidden fixed inset-x-0 bottom-0 z-20 pointer-events-none">
        <div className="max-w-2xl mx-auto bg-surface border-t border-line px-4 py-2.5 grid grid-cols-[48px_48px_1fr] gap-2.5 pointer-events-auto">
          {branch.phone ? (
            <a
              href={`tel:${branch.phone.replace(/\s+/g, "")}`}
              aria-label="Call the desk"
              className="h-12 rounded-control bg-sunken border border-line text-accent inline-flex items-center justify-center hover:border-line-strong"
            >
              <Phone className="w-5 h-5" strokeWidth={1.75} />
            </a>
          ) : (
            <span
              aria-hidden="true"
              className="h-12 rounded-control bg-sunken/50 border border-line text-fg-3 inline-flex items-center justify-center opacity-50"
            >
              <Phone className="w-5 h-5" strokeWidth={1.75} />
            </span>
          )}

          {waStickyHref ? (
            <a
              href={waStickyHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp the desk"
              className="h-12 rounded-control bg-sunken border border-line text-accent inline-flex items-center justify-center hover:border-line-strong"
            >
              <MessageCircle className="w-5 h-5" strokeWidth={1.75} />
            </a>
          ) : (
            <span
              aria-hidden="true"
              className="h-12 rounded-control bg-sunken/50 border border-line text-fg-3 inline-flex items-center justify-center opacity-50"
            >
              <MessageCircle className="w-5 h-5" strokeWidth={1.75} />
            </span>
          )}

          {(branch.publicStatus === "PAUSED" || isSelectedShiftFull) &&
          showcase.waitlistEnabled !== false ? (
            <Button
              variant="primary"
              size="lg"
              className="w-full h-12 justify-center"
              onClick={() => openSheet("WAITLIST", activeShiftObj?.shiftId)}
            >
              {t.joinWaitlistBtn}
            </Button>
          ) : canSelfJoin && (shiftAvailability.length > 0 || showcase.shiftsEnabled === false) ? (
            <Link
              href={planJoinHref}
              className={buttonClasses({
                variant: "primary",
                size: "lg",
                className: "w-full h-12 justify-center",
              })}
            >
              {t.joinBtn}
            </Link>
          ) : (
            <Button
              variant="primary"
              size="lg"
              className="w-full h-12 justify-center"
              onClick={() => openSheet("ENQUIRY")}
            >
              {t.bookVisitBtn}
            </Button>
          )}
        </div>
      </div>

      {/* Enquiry / Visit / Trial / Waitlist Drawer */}
      <Drawer
        isOpen={Boolean(sheetMode)}
        onClose={() => setSheetMode(null)}
        title={sheetMode === "WAITLIST" ? t.waitlistTitle : t.enquiryTitle}
        subtitle={branch.name}
        width="max-w-[480px]"
      >
        <div className="text-secondary">
          {sheetSuccessMsg ? (
            <div className="space-y-3 text-center py-2">
              <p className="text-section font-semibold text-ok">{t.submittedDone}</p>
              <p className="text-fg-2">{sheetSuccessMsg}</p>
              <Button
                variant="primary"
                size="md"
                className="w-full justify-center"
                onClick={() => setSheetMode(null)}
              >
                Done
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmitSheet} className="space-y-3.5">
              {sheetMode === "ENQUIRY" && (
                <div
                  role="group"
                  aria-label="Enquiry type"
                  className="flex flex-wrap gap-2"
                >
                  {(
                    [
                      ["ENQUIRY", "Enquiry"],
                      ["VISIT", "Book a visit"],
                      ["TRIAL", "Ask for a trial"],
                    ] as const
                  ).map(([val, label]) => (
                    <Button
                      key={val}
                      type="button"
                      variant={enquiryIntent === val ? "secondary" : "ghost"}
                      size="sm"
                      aria-pressed={enquiryIntent === val}
                      onClick={() => setEnquiryIntent(val)}
                      className={`!min-h-10 !px-3.5 !rounded-control !text-caption !font-semibold ${
                        enquiryIntent === val
                          ? "!bg-accent-soft !border-accent !text-fg"
                          : "!bg-surface !border-line-strong !text-fg-2"
                      }`}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              )}

              {sheetError && (
                <div className="p-3 rounded-control bg-bad-bg border border-bad/30 text-caption text-bad">
                  {sheetError}
                </div>
              )}

              {/* Silent honeypot */}
              <input
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={formWebsite}
                onChange={(e) => setFormWebsite(e.target.value)}
                className="hidden"
                aria-hidden="true"
              />

              <div>
                <label className="block text-caption font-semibold text-fg-2 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm"
                />
              </div>

              <div>
                <label className="block text-caption font-semibold text-fg-2 mb-1">
                  Mobile / WhatsApp Number *
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm"
                />
              </div>

              {sheetMode === "ENQUIRY" && enquiryIntent === "VISIT" && (
                <div>
                  <span className="block text-caption font-semibold text-fg-2 mb-1.5">
                    Preferred Visit Time
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {[
                      "Today 5 PM",
                      "Tomorrow 10 AM",
                      "Tomorrow 5 PM",
                      "Sat 11 AM",
                    ].map((slot) => (
                      <Button
                        key={slot}
                        type="button"
                        variant={visitSlot === slot ? "secondary" : "ghost"}
                        size="sm"
                        aria-pressed={visitSlot === slot}
                        onClick={() => setVisitSlot(slot)}
                        className={`!min-h-9 !px-3 !rounded-control !text-caption !font-semibold ${
                          visitSlot === slot
                            ? "!bg-accent-soft !border-accent !text-fg"
                            : "!bg-surface !border-line-strong !text-fg-2"
                        }`}
                      >
                        {slot}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              {showcase.shifts.length > 0 && (
                <div>
                  <label className="block text-caption font-semibold text-fg-2 mb-1">
                    Preferred Shift
                  </label>
                  <Dropdown
                    triggerVariant="field"
                    value={formShiftId || showcase.shifts[0].id}
                    onChange={(v) => setFormShiftId(v)}
                    options={showcase.shifts.map((s) => ({
                      value: s.id,
                      label: `${s.name} (${s.startTime} - ${s.endTime})`,
                    }))}
                  />
                </div>
              )}

              {sheetMode === "WAITLIST" ? (
                <div>
                  <label className="block text-caption font-semibold text-fg-2 mb-1">
                    Preferred Zone (optional)
                  </label>
                  <input
                    type="text"
                    value={formZone}
                    onChange={(e) => setFormZone(e.target.value)}
                    placeholder="e.g. Silent Cabin or Women-Only Zone"
                    className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-caption font-semibold text-fg-2 mb-1">
                    Exam / Study Goal (optional)
                  </label>
                  <input
                    type="text"
                    value={formGoal}
                    onChange={(e) => setFormGoal(e.target.value)}
                    placeholder="e.g. UPSC, CA, NEET, JEE, Banking"
                    className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-caption font-semibold text-fg-2 mb-1">
                  Note (optional)
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Preferred visit time or seat request"
                  className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm"
                />
              </div>

              {sheetMode === "ENQUIRY" && (
                <label className="flex items-start gap-2 text-caption text-fg-2 cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={formConsent}
                    onChange={(e) => setFormConsent(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-accent"
                  />
                  <span>
                    I agree to receive seat availability and visit updates from this library.
                  </span>
                </label>
              )}

              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={sheetBusy}
                className="w-full justify-center"
              >
                {sheetBusy
                  ? "Submitting..."
                  : sheetMode === "WAITLIST"
                  ? t.joinWaitlistBtn
                  : enquiryIntent === "VISIT"
                  ? "Book Visit"
                  : enquiryIntent === "TRIAL"
                  ? "Ask for Trial"
                  : t.bookVisitBtn}
              </Button>
            </form>
          )}
        </div>
      </Drawer>

      {/* Report a Problem Drawer */}
      <Drawer
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        title="Report a problem"
        subtitle={branch.name}
        width="max-w-[480px]"
      >
        <div className="space-y-3.5 text-secondary">
          {reportResult ? (
            <div className="space-y-3 text-center">
              <p className="text-fg font-medium">{reportResult}</p>
              <Button
                variant="primary"
                size="md"
                className="w-full justify-center"
                onClick={() => setReportModalOpen(false)}
              >
                Done
              </Button>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setReportBusy(true);
                try {
                  const res = await fetch(
                    `/api/public/branches/${encodeURIComponent(branch.slug)}/report`,
                    {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        signalId: reportSignalId || undefined,
                        reason: reportReason,
                        details: reportDetails.trim() || undefined,
                      }),
                    }
                  );
                  const j = (await res.json().catch(() => null)) as {
                    message?: string;
                    error?: string;
                  } | null;
                  setReportResult(j?.message || j?.error || "Report submitted.");
                } finally {
                  setReportBusy(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-caption font-semibold text-fg-2 mb-1">
                  What seems wrong?
                </label>
                <Dropdown
                  triggerVariant="field"
                  value={reportReason}
                  onChange={(v) => setReportReason(v)}
                  options={[
                    { value: "Incorrect facility or safety detail", label: "Incorrect facility or safety detail" },
                    { value: "Wrong address or phone number", label: "Wrong address or phone number" },
                    { value: "Misleading price or timings", label: "Misleading price or timings" },
                    { value: "Impersonation or unauthorized listing", label: "Impersonation or unauthorized listing" },
                  ]}
                />
              </div>
              <div>
                <label className="block text-caption font-semibold text-fg-2 mb-1">
                  Details (optional)
                </label>
                <textarea
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Describe what does not match on site"
                  className="w-full p-2.5 rounded-control border border-line-strong bg-surface text-base lg:text-sm text-fg"
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={reportBusy}
                className="w-full justify-center"
              >
                {reportBusy ? "Submitting..." : "Submit Report"}
              </Button>
            </form>
          )}
        </div>
      </Drawer>

      {/* Photo Lightbox */}
      {lightboxPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Branch Photo"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-overlay"
          onClick={() => setLightboxPhoto(null)}
        >
          <div className="max-w-3xl w-full bg-surface rounded-card border border-line p-2 relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxPhoto}
              alt={branch.name}
              className="w-full max-h-[80dvh] object-contain rounded-control"
            />
          </div>
        </div>
      )}
    </div>
  );
}
