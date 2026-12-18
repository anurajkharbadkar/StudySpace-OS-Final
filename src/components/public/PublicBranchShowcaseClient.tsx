"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Calendar,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flag,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { Dropdown } from "@/components/ui/Dropdown";
import { Section } from "@/components/ui/Section";
import {
  PublicBranchHeader,
  type PublicPageLocale,
} from "@/components/public/PublicBranchHeader";
import {
  ACOUSTIC_MODE_LABELS,
  BRANCH_AMENITIES,
  BRANCH_SAFETY_BADGES,
  SAFETY_PROOF_LABELS,
} from "@/lib/domain/public-branch-catalog";
import type { PublicBranchShowcase, PublicShiftAvailability } from "@/lib/domain/public-branch";
import { formatPaise } from "@/lib/money";

interface ShowcaseClientProps {
  slug: string;
  initialShowcase: PublicBranchShowcase | null;
}

const BAND_COPY: Record<
  PublicPageLocale,
  Record<"OPEN" | "LOW" | "WAITLIST" | "HIDDEN", string>
> = {
  en: { OPEN: "Available", LOW: "Few left", WAITLIST: "Waitlist", HIDDEN: "Enquire" },
  hi: { OPEN: "उपलब्ध", LOW: "कम सीटें", WAITLIST: "वेटलिस्ट", HIDDEN: "पूछताछ करें" },
  mr: { OPEN: "उपलब्ध", LOW: "थोड्या जागा", WAITLIST: "प्रतीक्षा यादी", HIDDEN: "चौकशी करा" },
};

const LABELS: Record<
  PublicPageLocale,
  {
    liveShiftsTitle: string;
    checkDateLabel: string;
    seatsLeft: (n: number, tot: number) => string;
    waitlistLabel: string;
    viewSeatLayout: string;
    hideSeatLayout: string;
    plansTitle: string;
    allShifts: string;
    allSeatTypes: string;
    dedicated: string;
    floating: string;
    bookVisitBtn: string;
    joinBtn: string;
    joinWaitlistBtn: string;
    amenitiesTitle: string;
    safetyTitle: string;
    acousticTitle: string;
    rulesTitle: string;
    refundLabel: string;
    graceLabel: string;
    gstNote: string;
    enquiryTitle: string;
    waitlistTitle: string;
    submittedDone: string;
  }
> = {
  en: {
    liveShiftsTitle: "Live Shift-Wise Seat Availability",
    checkDateLabel: "Starting date",
    seatsLeft: (n, tot) => (n === 0 ? "Waitlist" : `${n} of ${tot} free`),
    waitlistLabel: "Waitlist Open",
    viewSeatLayout: "Preview Seat Floor Map (Zero PII)",
    hideSeatLayout: "Hide Seat Floor Map",
    plansTitle: "Study Plans & Transparent Pricing",
    allShifts: "All Shifts",
    allSeatTypes: "All Seat Types",
    dedicated: "Dedicated Desk",
    floating: "Floating Seat",
    bookVisitBtn: "Book Visit / Enquire",
    joinBtn: "Join & Pick Seat",
    joinWaitlistBtn: "Join Shift Waitlist",
    amenitiesTitle: "Amenities & Facilities",
    safetyTitle: "Safety & Parental Trust",
    acousticTitle: "Study Zones & Acoustics",
    rulesTitle: "Library Rules, Grace & Deposit Policy",
    refundLabel: "Deposit Refund Policy",
    graceLabel: "Grace & Hold Policy",
    gstNote: "GST-registered library (tax invoices issued on receipt).",
    enquiryTitle: "Book a Free Visit or Enquire",
    waitlistTitle: "Join Shift Waitlist",
    submittedDone: "Request Submitted",
  },
  hi: {
    liveShiftsTitle: "शिफ्ट-वार लाइव सीट उपलब्धता",
    checkDateLabel: "शुरुआती तारीख",
    seatsLeft: (n, tot) => (n === 0 ? "वेटलिस्ट" : `${tot} में से ${n} खाली`),
    waitlistLabel: "वेटलिस्ट चालू",
    viewSeatLayout: "सीट मैप देखें (गोपनीयता सुरक्षित)",
    hideSeatLayout: "सीट मैप छुपाएँ",
    plansTitle: "स्टडी प्लान और पारदर्शी शुल्क",
    allShifts: "सभी शिफ्ट",
    allSeatTypes: "सभी सीट प्रकार",
    dedicated: "फिक्स्ड सीट",
    floating: "फ्लोटिंग सीट",
    bookVisitBtn: "विज़िट बुक / पूछताछ",
    joinBtn: "एडमिशन और सीट चुनें",
    joinWaitlistBtn: "वेटलिस्ट में जुड़ें",
    amenitiesTitle: "सुविधाएँ",
    safetyTitle: "सुरक्षा और अभिभावक भरोसा",
    acousticTitle: "अध्ययन ज़ोन",
    rulesTitle: "लाइब्रेरी नियम व रिफंड नीति",
    refundLabel: "डिपॉज़िट रिफंड नीति",
    graceLabel: "ग्रेस और होल्ड नियम",
    gstNote: "GST पंजीकृत लाइब्रेरी।",
    enquiryTitle: "फ्री विज़िट बुक करें या पूछताछ भेजें",
    waitlistTitle: "शिफ्ट वेटलिस्ट में नाम दर्ज करें",
    submittedDone: "अनुरोध दर्ज हो गया",
  },
  mr: {
    liveShiftsTitle: "शिफ्टनुसार थेट सीट उपलब्धता",
    checkDateLabel: "सुरुवातीची तारीख",
    seatsLeft: (n, tot) => (n === 0 ? "प्रतीक्षा यादी" : `${tot} पैकी ${n} मोकळ्या`),
    waitlistLabel: "प्रतीक्षा यादी सुरू",
    viewSeatLayout: "सीट आराखडा पहा (गोपनीयता सुरक्षित)",
    hideSeatLayout: "सीट आराखडा लपवा",
    plansTitle: "अभ्यास योजना व पारदर्शक शुल्क",
    allShifts: "सर्व शिफ्ट",
    allSeatTypes: "सर्व सीट प्रकार",
    dedicated: "निश्चित डेस्क",
    floating: "फ्लोटिंग सीट",
    bookVisitBtn: "भेट / चौकशी नोंदवा",
    joinBtn: "प्रवेश घ्या व सीट निवडा",
    joinWaitlistBtn: "प्रतीक्षा यादीत नाव नोंदवा",
    amenitiesTitle: "सुविधा",
    safetyTitle: "सुरक्षा व पालक विश्वास",
    acousticTitle: "अभ्यास विभाग",
    rulesTitle: "नियम व डिपॉझिट परतावा धोरण",
    refundLabel: "डिपॉझिट परतावा धोरण",
    graceLabel: "ग्रेस आणि होल्ड नियम",
    gstNote: "GST नोंदणीकृत अभ्यासिका.",
    enquiryTitle: "मोफत भेट किंवा चौकशी नोंदवा",
    waitlistTitle: "शिफ्ट प्रतीक्षा यादीत सहभागी व्हा",
    submittedDone: "विनंती नोंदवली आहे",
  },
};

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

  const [checkDate, setCheckDate] = useState(initialShowcase?.checkDate || "");
  const [selectedShiftId, setSelectedShiftId] = useState<string>(
    initialShowcase?.shiftAvailability[0]?.shiftId || "ALL"
  );
  const [seatTypeFilter, setSeatTypeFilter] = useState<"ALL" | "DEDICATED" | "FLEXIBLE">("ALL");
  const [showRules, setShowRules] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);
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
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formShiftId, setFormShiftId] = useState(
    initialShowcase?.shiftAvailability[0]?.shiftId || ""
  );
  const [formGoal, setFormGoal] = useState("");
  const [formZone, setFormZone] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formWebsite, setFormWebsite] = useState("");
  const [formConsent, setFormConsent] = useState(true);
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
    if (!sheetMode && !lightboxPhoto && !reportModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSheetMode(null);
        setLightboxPhoto(null);
        setReportModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetMode, lightboxPhoto, reportModalOpen]);

  if (loading) {
    return (
      <div className="min-h-screen bg-page p-4 max-w-3xl mx-auto space-y-4">
        <div className="h-44 rounded-container bg-sunken animate-pulse" />
        <div className="h-32 rounded-container bg-sunken animate-pulse" />
      </div>
    );
  }

  if (!showcase) {
    return (
      <div className="min-h-screen bg-page flex items-center justify-center p-4">
        <div className="bg-surface rounded-container border border-line p-6 max-w-md w-full text-center space-y-3">
          <h1 className="text-section font-semibold text-fg">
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
      : undefined;

  const isSelectedShiftFull = Boolean(activeShiftObj && activeShiftObj.status === "WAITLIST");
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

  const openSheet = (mode: "ENQUIRY" | "WAITLIST", shiftOverride?: string) => {
    setSheetError(null);
    setSheetSuccessMsg(null);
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
      const payload =
        sheetMode === "WAITLIST"
          ? {
              studentName: formName.trim(),
              phone: formPhone.trim(),
              preferredShiftId: formShiftId || showcase.shifts[0]?.id,
              preferredZone: formZone.trim() || undefined,
              notes: formNotes.trim() || undefined,
              website: formWebsite,
            }
          : {
              fullName: formName.trim(),
              phone: formPhone.trim(),
              preferredShiftId: formShiftId || undefined,
              examGoal: formGoal.trim() || undefined,
              notes: formNotes.trim() || undefined,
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
      setSheetSuccessMsg(json.message || "Submitted successfully! Our desk team will reach out.");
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

  return (
    <div className="min-h-screen bg-page py-5 px-3.5 sm:px-6 pb-28 sm:pb-12">
      <div className="max-w-3xl mx-auto space-y-5">
        <PublicBranchHeader
          showcase={showcase}
          locale={locale}
          onLocaleChange={setLocale}
        />

        {/* Desktop & Above-the-Fold Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 bg-surface rounded-container border border-line px-4 py-3">
          <p className="text-secondary text-fg font-medium tabular-nums">
            {branch.availableSeats !== null && branch.totalSeats !== null && branch.availableSeats > 0
              ? `${branch.availableSeats} of ${branch.totalSeats} desks available`
              : branch.publicStatus === "PAUSED"
              ? "Admissions paused — join the shift waitlist"
              : "Check live shift availability or enquire below"}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="md" onClick={() => openSheet("ENQUIRY")}>
              {t.bookVisitBtn}
            </Button>
            {canSelfJoin ? (
              <Link
                href={`/b/${encodeURIComponent(branch.slug)}/join?shiftId=${encodeURIComponent(
                  activeShiftObj?.shiftId || ""
                )}&source=${encodeURIComponent(sourceParam)}`}
                className={buttonClasses({ variant: "primary", size: "md" })}
              >
                {t.joinBtn}
              </Link>
            ) : (
              <Button
                variant="primary"
                size="md"
                onClick={() => openSheet("WAITLIST", activeShiftObj?.shiftId)}
              >
                {t.joinWaitlistBtn}
              </Button>
            )}
          </div>
        </div>

        {/* Section 1: Live Shift-Wise Availability (Band / Threshold Compliant) */}
        <Section variant="card" className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-accent shrink-0" />
              <h2 className="text-section font-semibold text-fg">{t.liveShiftsTitle}</h2>
            </div>
            <label className="inline-flex items-center gap-2 text-caption text-fg-2">
              <Calendar className="w-3.5 h-3.5 text-fg-3" />
              <span>{t.checkDateLabel}</span>
              <input
                type="date"
                value={checkDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setCheckDate(val);
                  if (val) void loadAvailability(val);
                }}
                className="min-h-9 px-2.5 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-caption"
              />
            </label>
          </div>

          {availabilityLoading && shiftAvailability.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="h-20 rounded-control bg-sunken animate-pulse" />
              <div className="h-20 rounded-control bg-sunken animate-pulse" />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {shiftAvailability.map((sa) => {
                const selected = selectedShiftId === sa.shiftId;
                return (
                  <button
                    key={sa.shiftId}
                    type="button"
                    onClick={() =>
                      setSelectedShiftId((prev) => (prev === sa.shiftId ? "ALL" : sa.shiftId))
                    }
                    className={`text-left p-3.5 rounded-control border transition-colors cursor-pointer space-y-2 ${
                      selected
                        ? "bg-accent-soft border-accent/40"
                        : "bg-sunken border-line hover:border-line-strong"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-fg text-secondary">{sa.name}</span>
                      <Badge
                        variant={
                          sa.status === "WAITLIST" || sa.status === "HIDDEN"
                            ? "neutral"
                            : sa.status === "LOW"
                            ? "expiring"
                            : "active"
                        }
                      >
                        {formatShiftBadgeText(sa)}
                      </Badge>
                    </div>
                    <p className="text-caption text-fg-3 tabular-nums">
                      {sa.startTime} - {sa.endTime}
                    </p>
                    {sa.zoneBreakdown.length > 0 && sa.status !== "HIDDEN" && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {sa.zoneBreakdown.map((zb) => (
                          <span
                            key={zb.zone}
                            className="px-2 py-0.5 rounded-tag bg-surface border border-line text-overline text-fg-2 tabular-nums"
                          >
                            {zb.zone}:{" "}
                            {zb.available !== null && zb.total !== null
                              ? `${zb.available}/${zb.total}`
                              : bandLabels[zb.status]}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </Section>

        {/* Section 2: Plans & Fee Breakdown */}
        <Section variant="card" className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-accent shrink-0" />
              <h2 className="text-section font-semibold text-fg">{t.plansTitle}</h2>
            </div>

            <div className="flex flex-wrap gap-2">
              <div className="min-w-36">
                <Dropdown
                  triggerVariant="field"
                  value={selectedShiftId}
                  onChange={(v) => setSelectedShiftId(v)}
                  options={[
                    { value: "ALL", label: t.allShifts },
                    ...showcase.shifts.map((s) => ({ value: s.id, label: s.name })),
                  ]}
                />
              </div>
              <div className="min-w-36">
                <Dropdown
                  triggerVariant="field"
                  value={seatTypeFilter}
                  onChange={(v) => setSeatTypeFilter(v as "ALL" | "DEDICATED" | "FLEXIBLE")}
                  options={[
                    { value: "ALL", label: t.allSeatTypes },
                    { value: "DEDICATED", label: t.dedicated },
                    { value: "FLEXIBLE", label: t.floating },
                  ]}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredPlans.map((plan) => {
              const matchingShift = plan.shiftId
                ? shiftAvailability.find((s) => s.shiftId === plan.shiftId)
                : activeShiftObj;
              const shiftFull = Boolean(matchingShift && matchingShift.status === "WAITLIST");
              const extras: string[] = [];
              if (plan.depositPaise > 0) {
                extras.push(`+${formatPaise(plan.depositPaise)} refundable deposit`);
              }
              if (plan.registrationFeePaise > 0) {
                extras.push(`+${formatPaise(plan.registrationFeePaise)} reg.`);
              }

              return (
                <div
                  key={plan.id}
                  className="p-4 rounded-control bg-sunken border border-line flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-fg text-secondary">{plan.name}</h3>
                      <span className="font-semibold text-accent text-secondary tabular-nums shrink-0">
                        {formatPaise(plan.feePaise)}
                      </span>
                    </div>
                    <p className="text-caption text-fg-2 tabular-nums">
                      {plan.seatType === "FLEXIBLE" ? t.floating : t.dedicated} |{" "}
                      {plan.durationDays} days
                      {plan.shiftName ? ` | ${plan.shiftName}` : ""}
                    </p>
                    {extras.length > 0 && (
                      <p className="text-caption text-fg-3 tabular-nums">
                        {extras.join(" | ")} (Total at admission:{" "}
                        <strong className="text-fg">{formatPaise(plan.totalIntakePaise)}</strong>)
                      </p>
                    )}
                  </div>

                  <div className="pt-1 flex items-center justify-between gap-2">
                    <span className="text-overline text-fg-3 tabular-nums">
                      Up to {plan.maxPauseDays}d pause
                    </span>
                    {branch.publicStatus === "PAUSED" || shiftFull ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openSheet("WAITLIST", plan.shiftId || matchingShift?.shiftId)}
                      >
                        {t.waitlistLabel}
                      </Button>
                    ) : branch.selfAdmissionMode === "ENQUIRY_ONLY" || showcase.otpLiveReady === false ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openSheet("ENQUIRY", plan.shiftId || undefined)}
                      >
                        {t.bookVisitBtn}
                      </Button>
                    ) : (
                      <Link
                        href={`/b/${encodeURIComponent(branch.slug)}/join?planId=${encodeURIComponent(
                          plan.id
                        )}${
                          plan.shiftId || activeShiftObj?.shiftId
                            ? `&shiftId=${encodeURIComponent(plan.shiftId || activeShiftObj!.shiftId)}`
                            : ""
                        }&source=${encodeURIComponent(sourceParam)}`}
                        className={buttonClasses({ variant: "primary", size: "sm" })}
                      >
                        {t.joinBtn}
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {branch.gstin && (
            <p className="text-caption text-fg-3">
              {t.gstNote} GSTIN: <span className="font-mono text-fg-2">{branch.gstin}</span>
            </p>
          )}
        </Section>

        {/* Section 3: Photos, Amenities & Women's Safety Trust Strip */}
        <Section variant="card" className="p-4 sm:p-5 space-y-4">
          {branch.photos.length > 0 && (
            <div className="space-y-2">
              <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
                Study Hall Photos
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {branch.photos.map((ph, idx) => (
                  <button
                    key={`${ph.url}-${idx}`}
                    type="button"
                    onClick={() => setLightboxPhoto(ph.url)}
                    className="aspect-video rounded-control overflow-hidden border border-line bg-sunken cursor-pointer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={ph.url}
                      alt={ph.caption || `${branch.name} study area ${idx + 1}`}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h2 className="text-secondary font-semibold text-fg flex items-center gap-1.5">
                <Users className="w-4 h-4 text-accent" />
                <span>{t.amenitiesTitle}</span>
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {branch.amenities.map((am) => (
                  <span
                    key={am}
                    className="px-2.5 py-1 rounded-tag bg-sunken border border-line text-caption text-fg-2 font-medium"
                  >
                    {translateLabel(am, BRANCH_AMENITIES)}
                  </span>
                ))}
              </div>
            </div>

            {(branch.safetySignals || []).length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-secondary font-semibold text-fg flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-ok" />
                    <span>{t.safetyTitle}</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setReportSignalId("");
                      setReportResult(null);
                      setReportModalOpen(true);
                    }}
                    className="text-overline text-fg-3 hover:text-fg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Flag className="w-3 h-3" />
                    <span>Report a problem</span>
                  </button>
                </div>
                <ul className="space-y-1.5">
                  {branch.safetySignals.map((sig) => {
                    const label = translateLabel(sig.id, BRANCH_SAFETY_BADGES);
                    const proofLabel = SAFETY_PROOF_LABELS[sig.level] || "Owner says";
                    return (
                      <li
                        key={sig.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-control bg-sunken border border-line text-caption"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {sig.level === "CHECKED" ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-ok shrink-0" />
                          ) : sig.level === "PHOTO_SHOWN" ? (
                            <Camera className="w-3.5 h-3.5 text-accent shrink-0" />
                          ) : (
                            <span className="w-1.5 h-1.5 rounded-full bg-fg-3 shrink-0" />
                          )}
                          <span className={sig.level === "CHECKED" ? "font-medium text-fg" : "text-fg-2"}>
                            {label}
                            {sig.certNumber ? ` (#${sig.certNumber})` : ""}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-overline text-fg-3">{proofLabel}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setReportSignalId(sig.id);
                              setReportResult(null);
                              setReportModalOpen(true);
                            }}
                            className="text-overline text-fg-3 hover:text-bad cursor-pointer"
                            aria-label={`Report issue with ${label}`}
                          >
                            Report
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>

          {branch.acousticZones.length > 0 && (
            <div className="pt-3 border-t border-line space-y-2">
              <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
                {t.acousticTitle}
              </p>
              <div className="flex flex-wrap gap-2">
                {branch.acousticZones.map((az) => (
                  <span
                    key={az.name}
                    className="px-2.5 py-1 rounded-control bg-sunken border border-line text-caption text-fg-2"
                  >
                    <strong className="text-fg">{az.name}:</strong>{" "}
                    {ACOUSTIC_MODE_LABELS[az.mode]}
                  </span>
                ))}
              </div>
            </div>
          )}
        </Section>

        {/* Section 4: Rules & Policies Accordion */}
        <Section variant="card" className="overflow-hidden">
          <button
            type="button"
            onClick={() => setShowRules((v) => !v)}
            className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-sunken transition-colors"
          >
            <span className="text-secondary font-semibold text-fg">{t.rulesTitle}</span>
            {showRules ? (
              <ChevronUp className="w-4 h-4 text-fg-3 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-fg-3 shrink-0" />
            )}
          </button>

          {showRules && (
            <div className="px-4 sm:px-5 pb-4 pt-1 border-t border-line space-y-3 text-caption text-fg-2">
              <ul className="list-disc pl-5 space-y-1">
                {branch.publicRules.map((rule, i) => (
                  <li key={i}>{rule}</li>
                ))}
              </ul>
              <div className="p-3 rounded-control bg-sunken border border-line space-y-1">
                <p className="font-semibold text-fg">{t.refundLabel}</p>
                <p>{branch.refundPolicy}</p>
              </div>
              <p className="tabular-nums text-fg-3">
                {t.graceLabel}: {branch.gracePeriodDays} days grace after pass expiry |{" "}
                {branch.seatHoldMinutes} minutes temporary hold during online registration.
              </p>
            </div>
          )}
        </Section>

        {/* Public Page Footer */}
        <footer className="pt-2 pb-4 flex flex-wrap items-center justify-between gap-2 text-overline text-fg-3">
          <span>
            {showcase.libraryName} ({branch.name})
            {branch.gstin ? ` | GSTIN ${branch.gstin}` : ""}
          </span>
          <div className="flex items-center gap-3">
            <Link href="/privacy" className="hover:text-fg">
              Privacy Notice
            </Link>
            <button
              type="button"
              onClick={() => {
                setReportSignalId("");
                setReportResult(null);
                setReportModalOpen(true);
              }}
              className="hover:text-fg cursor-pointer"
            >
              Report a problem
            </button>
            <span>Page by StudySpace OS</span>
          </div>
        </footer>
      </div>

      {/* Sticky Mobile Conversion Bar */}
      <div className="sm:hidden fixed inset-x-0 bottom-0 z-30 bg-surface border-t border-line px-3.5 py-2.5 flex items-center gap-2">
        <Button
          variant="secondary"
          size="md"
          className="flex-1 justify-center"
          onClick={() => openSheet("ENQUIRY")}
        >
          {t.bookVisitBtn}
        </Button>
        {canSelfJoin ? (
          <Link
            href={`/b/${encodeURIComponent(branch.slug)}/join?shiftId=${encodeURIComponent(
              activeShiftObj?.shiftId || ""
            )}&source=${encodeURIComponent(sourceParam)}`}
            className={buttonClasses({
              variant: "primary",
              size: "md",
              className: "flex-1 justify-center",
            })}
          >
            {t.joinBtn}
          </Link>
        ) : (
          <Button
            variant="primary"
            size="md"
            className="flex-1 justify-center"
            onClick={() => openSheet("WAITLIST", activeShiftObj?.shiftId)}
          >
            {t.joinWaitlistBtn}
          </Button>
        )}
      </div>

      {/* Enquiry / Waitlist Drawer */}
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
                  {sheetError && (
                    <div className="p-3 rounded-control bg-bad-tint border border-bad/30 text-caption text-bad">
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
          <div className="max-w-2xl w-full bg-surface rounded-container border border-line p-2 relative">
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
