"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Phone,
} from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { buildWhatsAppUrl } from "@/lib/whatsapp";

type PublicLocale = "en" | "hi" | "mr";

const LOCALE_PILLS: Array<{ code: PublicLocale; label: string; ariaLabel: string }> = [
  { code: "en", label: "English", ariaLabel: "Switch language to English" },
  { code: "hi", label: "हिन्दी", ariaLabel: "भाषा हिन्दी में बदलें" },
  { code: "mr", label: "मराठी", ariaLabel: "भाषा मराठीत बदला" },
];

const SHIFT_AND_GOAL_LABELS: Record<PublicLocale, Record<string, string>> = {
  en: {},
  hi: {
    Morning: "सुबह",
    "Morning Shift": "सुबह की शिफ्ट",
    "Morning Pass": "सुबह पास",
    Afternoon: "दोपहर",
    "Afternoon Shift": "दोपहर की शिफ्ट",
    "Afternoon Pass": "दोपहर पास",
    Evening: "शाम",
    "Evening Shift": "शाम की शिफ्ट",
    "Evening Pass": "शाम पास",
    Night: "रात",
    "Night Shift": "रात की शिफ्ट",
    "Night Pass": "रात पास",
    "Full Day": "पूरा दिन",
    "Full Day Shift": "पूरा दिन शिफ्ट",
    "Full Day Pass": "पूरा दिन पास",
    Other: "अन्य",
    Coding: "कोडिंग",
    Banking: "बैंकिंग",
  },
  mr: {
    Morning: "सकाळ",
    "Morning Shift": "सकाळची शिफ्ट",
    "Morning Pass": "सकाळ पास",
    Afternoon: "दुपार",
    "Afternoon Shift": "दुपारची शिफ्ट",
    "Afternoon Pass": "दुपार पास",
    Evening: "संध्याकाळ",
    "Evening Shift": "संध्याकाळची शिफ्ट",
    "Evening Pass": "संध्याकाळ पास",
    Night: "रात्र",
    "Night Shift": "रात्रीची शिफ्ट",
    "Night Pass": "रात्र पास",
    "Full Day": "पूर्ण दिवस",
    "Full Day Shift": "पूर्ण दिवस शिफ्ट",
    "Full Day Pass": "पूर्ण दिवस पास",
    Other: "इतर",
    Coding: "कोडिंग",
    Banking: "बँकिंग",
  },
};

function localizeTagLabel(raw: string, locale: PublicLocale): string {
  const key = raw.trim();
  return SHIFT_AND_GOAL_LABELS[locale][key] || raw;
}

const COPY: Record<
  PublicLocale,
  {
    subtitle: string;
    nameLabel: string;
    namePlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    shiftLabel: string;
    goalLabel: string;
    notesLabel: string;
    notesPlaceholder: string;
    consentLabel: string;
    submitLabel: string;
    submittingLabel: string;
    successTitle: string;
    successBody: string;
    refLabel: string;
    callDeskLabel: string;
    whatsappLabel: string;
    openMapsLabel: string;
    errorFallback: string;
  }
> = {
  en: {
    subtitle: "Enquire for a quiet study desk, shift timings, and monthly seat plans.",
    nameLabel: "Full Name",
    namePlaceholder: "e.g. Ananya Patil",
    phoneLabel: "WhatsApp / Mobile Number",
    phonePlaceholder: "98765 43210",
    shiftLabel: "Preferred Shift",
    goalLabel: "Exam or Study Goal",
    notesLabel: "Questions or Seat Preference (optional)",
    notesPlaceholder: "e.g. Need a window desk from Monday",
    consentLabel: "I agree to receive study seat availability and visit updates from this library.",
    submitLabel: "Submit Enquiry",
    submittingLabel: "Submitting...",
    successTitle: "Enquiry Submitted",
    successBody: "Our front desk team has received your details and will call or WhatsApp you shortly.",
    refLabel: "Ref",
    callDeskLabel: "Call Desk",
    whatsappLabel: "WhatsApp Us",
    openMapsLabel: "Open Maps",
    errorFallback: "Please check your details and try again.",
  },
  hi: {
    subtitle: "शांत स्टडी सीट, शिफ्ट समय और मासिक प्लान की जानकारी के लिए पूछताछ भेजें।",
    nameLabel: "पूरा नाम",
    namePlaceholder: "उदा. अनन्या पाटिल",
    phoneLabel: "व्हाट्सएप / मोबाइल नंबर",
    phonePlaceholder: "98765 43210",
    shiftLabel: "पसंदीदा शिफ्ट",
    goalLabel: "परीक्षा या अध्ययन लक्ष्य",
    notesLabel: "कोई सवाल या सीट पसंद (वैकल्पिक)",
    notesPlaceholder: "उदा. सोमवार से शांत विंडो सीट चाहिए",
    consentLabel: "मैं इस लाइब्रेरी से सीट उपलब्धता और विज़िट अपडेट प्राप्त करने की सहमति देता/देती हूँ।",
    submitLabel: "पूछताछ भेजें",
    submittingLabel: "भेजा जा रहा है...",
    successTitle: "पूछताछ दर्ज हो गई",
    successBody: "हमारी फ्रंट डेस्क टीम को आपका विवरण मिल गया है और जल्द ही संपर्क करेगी।",
    refLabel: "संदर्भ क्रमांक",
    callDeskLabel: "डेस्क पर कॉल करें",
    whatsappLabel: "व्हाट्सएप करें",
    openMapsLabel: "मैप खोलें",
    errorFallback: "कृपया विवरण जांचें और पुनः प्रयास करें।",
  },
  mr: {
    subtitle: "शांत अभ्यासिका सीट, शिफ्ट वेळा आणि मासिक प्लॅनच्या माहितीसाठी चौकशी पाठवा.",
    nameLabel: "पूर्ण नाव",
    namePlaceholder: "उदा. अनन्या पाटील",
    phoneLabel: "व्हॉट्सॲप / मोबाईल क्रमांक",
    phonePlaceholder: "98765 43210",
    shiftLabel: "आवडती शिफ्ट",
    goalLabel: "परीक्षा किंवा अभ्यास ध्येय",
    notesLabel: "काही प्रश्न किंवा सीट पसंती (ऐच्छिक)",
    notesPlaceholder: "उदा. सोमवारपासून खिडकीजवळची शांत सीट हवी",
    consentLabel: "या अभ्यासिकेकडून सीट उपलब्धता व भेटीची माहिती मिळवण्यास माझी संमती आहे.",
    submitLabel: "चौकशी पाठवा",
    submittingLabel: "पाठवत आहे...",
    successTitle: "चौकशी नोंदवली आहे",
    successBody: "आमच्या फ्रंट डेस्क टीमकडे तुमची माहिती पोहोचली आहे, लवकरच संपर्क केला जाईल.",
    refLabel: "संदर्भ क्रमांक",
    callDeskLabel: "डेस्कवर कॉल करा",
    whatsappLabel: "व्हॉट्सॲप करा",
    openMapsLabel: "मॅप उघडा",
    errorFallback: "कृपया माहिती तपासा आणि पुन्हा प्रयत्न करा.",
  },
};

interface PublicBranchMeta {
  libraryName: string;
  branch: {
    id: string;
    name: string;
    code: string;
    address: string;
    phone: string;
    mapUrl: string;
    openingHours: string;
  };
  shifts: Array<{ id: string; name: string; startTime: string; endTime: string }>;
  categories: string[];
}

function EnquireContent({ branchCodeOrSlug }: { branchCodeOrSlug: string }) {
  const searchParams = useSearchParams();
  const branchCode = branchCodeOrSlug;
  const sourceParam = searchParams.get("source") || "Website / QR";
  const campaignParam = searchParams.get("campaign") || searchParams.get("utm_campaign") || "";
  const refParam = searchParams.get("ref") || "";
  const prefillShift = searchParams.get("shift") || searchParams.get("shiftId") || "";

  const [locale, setLocale] = useState<PublicLocale>("en");

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const [meta, setMeta] = useState<PublicBranchMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFoundErr, setNotFoundErr] = useState<string | null>(null);
  const renderedAtRef = useRef<number>(0);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [preferredShiftId, setPreferredShiftId] = useState(prefillShift);
  const [examGoal, setExamGoal] = useState("");
  const [notes, setNotes] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitErr, setSubmitErr] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<{
    leadCode?: string;
    branch: { name: string; phone: string; mapUrl: string; address: string };
  } | null>(null);

  useEffect(() => {
    renderedAtRef.current = Date.now();
  }, []);

  useEffect(() => {
    if (!branchCode) return;
    fetch(`/api/enquire/${encodeURIComponent(branchCode)}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.success) {
          setNotFoundErr(d.error || "Branch not found.");
          return;
        }
        setMeta(d);
      })
      .catch(() => setNotFoundErr("Could not load branch details."))
      .finally(() => setLoading(false));
  }, [branchCode]);

  const copy = COPY[locale];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitErr(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/enquire/${encodeURIComponent(branchCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          phone,
          preferredShiftId: preferredShiftId || undefined,
          examGoal: examGoal || undefined,
          notes: notes || undefined,
          source: sourceParam,
          campaign: campaignParam || undefined,
          referrerStudentId: refParam || undefined,
          privacyAccepted,
          website,
          formRenderedAt: renderedAtRef.current,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.success) {
        setSubmitErr(d.error || copy.errorFallback);
        return;
      }
      setSubmittedRef({
        leadCode: d.leadCode,
        branch: d.branch || {
          name: meta?.branch.name || "Study Library",
          phone: meta?.branch.phone || "",
          mapUrl: meta?.branch.mapUrl || "",
          address: meta?.branch.address || "",
        },
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-page flex items-center justify-center p-4 text-secondary text-fg-3">
        Loading branch enquiry form...
      </div>
    );
  }

  if (notFoundErr || !meta) {
    return (
      <div className="min-h-screen bg-page flex items-center justify-center p-4">
        <Section variant="card" className="max-w-md w-full text-center space-y-2">
          <h1 className="text-base font-semibold text-fg">Enquiry Link Unavailable</h1>
          <p className="text-caption text-fg-3">{notFoundErr || "Branch could not be found."}</p>
        </Section>
      </div>
    );
  }

  const branchWaUrl = submittedRef?.branch.phone
    ? buildWhatsAppUrl(
        submittedRef.branch.phone,
        `Hello, I just submitted seat enquiry ${submittedRef.leadCode || ""} at ${submittedRef.branch.name}.`
      )
    : null;

  return (
    <div className="min-h-screen bg-page py-4 sm:py-6 px-3.5 sm:px-4 pb-20 sm:pb-10">
      <div className="max-w-lg mx-auto space-y-4">
        <div>
          <Link
            href={`/b/${encodeURIComponent(branchCodeOrSlug)}`}
            className={buttonClasses({ variant: "ghost", size: "sm" })}
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Back to {meta.branch.name}</span>
          </Link>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-control bg-brand text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-semibold text-fg leading-snug">
                {meta.libraryName}
              </h1>
              <p className="text-caption text-fg-3">
                {meta.branch.name}
                {meta.branch.openingHours ? ` | ${meta.branch.openingHours}` : ""}
              </p>
            </div>
          </div>

          <div
            role="group"
            aria-label="Form language"
            className="inline-flex self-start sm:self-auto items-center gap-1 rounded-control border border-line bg-surface p-1 shrink-0"
          >
            {LOCALE_PILLS.map((opt) => (
              <Button
                key={opt.code}
                type="button"
                variant={locale === opt.code ? "primary" : "ghost"}
                size="sm"
                aria-label={opt.ariaLabel}
                aria-pressed={locale === opt.code}
                onClick={() => setLocale(opt.code)}
                className={`!min-h-11 !min-w-11 sm:!min-h-9 sm:!min-w-9 !px-3 sm:!px-2.5 !py-1.5 !rounded-tag !text-caption !font-semibold ${
                  locale === opt.code
                    ? "!bg-accent !text-on-accent !border-accent"
                    : "!border-transparent !text-fg-2 hover:!text-fg"
                }`}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>

        {submittedRef ? (
          <Section variant="card" className="space-y-4 text-center py-6">
            <CheckCircle2 className="w-10 h-10 text-ok mx-auto" />
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-fg">{copy.successTitle}</h2>
              <p className="text-secondary text-fg-2">{copy.successBody}</p>
              {submittedRef.leadCode && (
                <p className="text-caption font-mono text-fg-3 pt-1">
                  {copy.refLabel}: {submittedRef.leadCode}
                </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2 pt-2">
              {submittedRef.branch.phone && (
                <a
                  href={`tel:${submittedRef.branch.phone}`}
                  className="min-h-11 px-4 rounded-control border border-line-strong bg-surface text-fg font-medium text-sm inline-flex items-center justify-center gap-2"
                >
                  <Phone className="w-4 h-4" />
                  <span>{copy.callDeskLabel}</span>
                </a>
              )}
              {branchWaUrl && (
                <a
                  href={branchWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-11 px-4 rounded-control bg-accent text-on-accent font-medium text-sm inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{copy.whatsappLabel}</span>
                </a>
              )}
              {submittedRef.branch.mapUrl && (
                <a
                  href={submittedRef.branch.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-11 px-4 rounded-control border border-line-strong bg-surface text-fg font-medium text-sm inline-flex items-center justify-center gap-2"
                >
                  <MapPin className="w-4 h-4" />
                  <span>{copy.openMapsLabel}</span>
                </a>
              )}
            </div>
          </Section>
        ) : (
          <Section variant="card">
            <form onSubmit={handleSubmit} className="space-y-4 text-sm">
              <p className="text-caption text-fg-2">{copy.subtitle}</p>
              {meta.branch.address && (
                <p className="text-caption text-fg-3 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>{meta.branch.address}</span>
                </p>
              )}

              {submitErr && (
                <div className="p-3 rounded-control bg-bad-bg text-bad text-caption font-medium">
                  {submitErr}
                </div>
              )}

              <div className="hidden" aria-hidden="true">
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="enq-name" className="block text-caption font-medium text-fg mb-1.5">
                  {copy.nameLabel} <span className="text-bad">*</span>
                </label>
                <input
                  id="enq-name"
                  type="text"
                  required
                  placeholder={copy.namePlaceholder}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="enq-phone" className="block text-caption font-medium text-fg mb-1.5">
                  {copy.phoneLabel} <span className="text-bad">*</span>
                </label>
                <input
                  id="enq-phone"
                  type="tel"
                  inputMode="tel"
                  required
                  placeholder={copy.phonePlaceholder}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base tabular-nums focus:outline-none focus:border-accent"
                />
              </div>

              {meta.shifts.length > 0 && (
                <div>
                  <label className="block text-caption font-medium text-fg mb-1.5">
                    {copy.shiftLabel}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {meta.shifts.map((sh) => (
                      <Button
                        key={sh.id}
                        type="button"
                        variant={preferredShiftId === sh.id ? "primary" : "secondary"}
                        size="sm"
                        onClick={() =>
                          setPreferredShiftId((prev) => (prev === sh.id ? "" : sh.id))
                        }
                        className={`!min-h-11 !px-3 !rounded-pill !text-caption !font-medium ${
                          preferredShiftId === sh.id
                            ? "!bg-accent !text-on-accent !border-accent"
                            : "!bg-surface !text-fg-2 !border-line"
                        }`}
                      >
                        {localizeTagLabel(sh.name, locale)}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-caption font-medium text-fg mb-1.5">
                  {copy.goalLabel}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {meta.categories.map((cat) => (
                    <Button
                      key={cat}
                      type="button"
                      variant={examGoal === cat ? "primary" : "secondary"}
                      size="sm"
                      onClick={() => setExamGoal((prev) => (prev === cat ? "" : cat))}
                      className={`!min-h-11 sm:!min-h-9 !px-3 !rounded-pill !text-caption !font-medium ${
                        examGoal === cat
                          ? "!bg-accent !text-on-accent !border-accent"
                          : "!bg-surface !text-fg-2 !border-line"
                      }`}
                    >
                      {localizeTagLabel(cat, locale)}
                    </Button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="enq-notes" className="block text-caption font-medium text-fg mb-1.5">
                  {copy.notesLabel}
                </label>
                <textarea
                  id="enq-notes"
                  rows={2}
                  placeholder={copy.notesPlaceholder}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base focus:outline-none focus:border-accent"
                />
              </div>

              <label className="flex items-start gap-2.5 text-caption text-fg-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacyAccepted}
                  onChange={(e) => setPrivacyAccepted(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-accent"
                />
                <span>{copy.consentLabel}</span>
              </label>

              <div className="sticky bottom-0 z-30 -mx-4 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-surface/95 backdrop-blur-sm border-t border-line rounded-b-card shadow-lift sm:static sm:mx-0 sm:px-0 sm:py-0 sm:rounded-none sm:bg-transparent sm:backdrop-blur-none sm:border-t-0 sm:shadow-none">
                <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                  {submitting ? copy.submittingLabel : copy.submitLabel}
                </Button>
              </div>
            </form>
          </Section>
        )}
      </div>
    </div>
  );
}

export function EnquireBranchClient({ branchCodeOrSlug }: { branchCodeOrSlug: string }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-page flex items-center justify-center p-4 text-secondary text-fg-3">
          Loading enquiry form...
        </div>
      }
    >
      <EnquireContent branchCodeOrSlug={branchCodeOrSlug} />
    </Suspense>
  );
}
