"use client";

import React, { useEffect, useState } from "react";
import { Moon, Plus, QrCode, Sun, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { SelectField, TextField } from "@/components/ui/Field";
import { Kpi } from "@/components/ui/Kpi";
import { PageIntro } from "@/components/ui/PageIntro";
import { ProofBadge } from "@/components/ui/ProofBadge";
import { QrBlock } from "@/components/ui/QrBlock";
import { Row } from "@/components/ui/Row";
import { Section } from "@/components/ui/Section";
import { Sheet } from "@/components/ui/Sheet";
import { ShiftMeter } from "@/components/ui/ShiftMeter";
import { Switch } from "@/components/ui/Switch";
import { WhatsAppPreview } from "@/components/ui/WhatsAppPreview";
import { SeatCard } from "@/components/seats/SeatCard";
import { useOptionalTheme } from "@/context/ThemeContext";
import { renderQrSvg } from "@/lib/domain/qr-svg";
import type { Seat } from "@/types";

type KitLocale = "en" | "hi" | "mr";

const KIT_LOCALE_TEXT: Record<
  KitLocale,
  {
    heading: string;
    subtitle: string;
    introTitle: string;
    introBody: string;
    sampleLine: string;
  }
> = {
  en: {
    heading: "Design Directive Component Kit",
    subtitle: "Daylight Reception and Late Study Night tokens verified across all primitives.",
    introTitle: "Welcome to the Reading Hall Kit",
    introBody: "Inspect typography, buttons, chips, forms, meters, seat states, and bottom sheets in one place.",
    sampleLine: "Morning shift ends in 25 min — keep your desk receipt ready.",
  },
  hi: {
    heading: "डिज़ाइन डायरेक्टिव कॉम्पोनेंट किट",
    subtitle: "डेलाइट रिसेप्शन और लेट स्टडी नाइट थीम टोकन सभी घटक के लिए।",
    introTitle: "स्टडी हॉल किट में आपका स्वागत है",
    introBody: "यहाँ टाइपोग्राफी, बटन, चिप्स, फ़ॉर्म, मीटर, सीट अवस्था और शीट एक साथ जाँचें।",
    sampleLine: "सुबह की शिफ्ट 25 मिनट में समाप्त होती है — अपनी रसीद तैयार रखें।",
  },
  mr: {
    heading: "डिझाइन डायरेक्टिव्ह कॉम्पोनेंट किट",
    subtitle: "डेलाइट रिसेप्शन आणि लेट स्टडी नाइट थीम टोकन्स सर्व घटकांसाठी.",
    introTitle: "अभ्यासिका किटमध्ये स्वागत आहे",
    introBody: "येथे टायपोग्राफी, बटणे, चिप्स, फॉर्म, मीटर, सीट स्थिती आणि शीट्स एकत्र तपासा.",
    sampleLine: "सकाळची शिफ्ट 25 मिनिटांत संपेल — तुमची पावती तयार ठेवा.",
  },
};

const KIT_SEATS: Seat[] = [
  { id: "kit-s1", tenantId: "kit", seatCode: "S-001", floor: 1, type: "DEDICATED", status: "AVAILABLE" },
  { id: "kit-s2", tenantId: "kit", seatCode: "S-002", floor: 1, type: "DEDICATED", status: "OCCUPIED", currentStudentName: "Aarav Joshi" },
  { id: "kit-s3", tenantId: "kit", seatCode: "S-003", floor: 1, type: "DEDICATED", status: "EXPIRING", currentStudentName: "Meera Kale" },
  { id: "kit-s4", tenantId: "kit", seatCode: "S-004", floor: 1, type: "FLEXIBLE", status: "AVAILABLE" },
  { id: "kit-s5", tenantId: "kit", seatCode: "S-005", floor: 1, type: "DEDICATED", status: "BLOCKED", blockedReason: "Socket repair" },
];

export default function DesignKitPage() {
  const themeCtx = useOptionalTheme();
  const [locale, setLocale] = useState<KitLocale>("en");
  const [showIntro, setShowIntro] = useState(true);
  const [filterChip, setFilterChip] = useState<"all" | "dues">("all");
  const [studentPortalOn, setStudentPortalOn] = useState(true);
  const [selectedSeatId, setSelectedSeatId] = useState("kit-s1");
  const [phoneVal, setPhoneVal] = useState("9876543210");
  const [shiftVal, setShiftVal] = useState("MORNING");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sampleQr, setSampleQr] = useState("");

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    let active = true;
    renderQrSvg("upi://pay?pa=apexstudy@okicici&pn=ApexStudy&am=1500&cu=INR")
      .then((svg) => {
        if (active) setSampleQr(svg);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (process.env.NODE_ENV === "production") {
    return (
      <div className="min-h-screen bg-page flex items-center justify-center p-6">
        <p className="text-caption text-ink-3">Component kit unavailable in production.</p>
      </div>
    );
  }

  const isDark = themeCtx?.resolvedTheme === "dark";
  const copy = KIT_LOCALE_TEXT[locale];

  return (
    <div className="min-h-screen bg-page text-ink py-6 px-4.5 sm:px-6 pb-20 overflow-x-clip">
      <div className="max-w-[1280px] mx-auto space-y-6">
        {/* Top Control Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <div className="space-y-1">
            <h1 className="font-display text-page-title font-bold text-ink">
              {copy.heading}
            </h1>
            <p className="text-secondary text-ink-2">{copy.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Kit language" className="inline-flex items-center gap-1 p-1 rounded-control bg-sunken border border-line">
              {(
                [
                  { code: "en", label: "English" },
                  { code: "hi", label: "हिन्दी" },
                  { code: "mr", label: "मराठी" },
                ] as const
              ).map((lang) => (
                <Button
                  key={lang.code}
                  type="button"
                  variant={locale === lang.code ? "primary" : "ghost"}
                  size="sm"
                  onClick={() => setLocale(lang.code)}
                  className={`!min-h-9 !px-3 !py-1 !rounded-tag ${
                    locale === lang.code
                      ? "!bg-chip-active !text-chip-active-fg !border-transparent"
                      : "!border-transparent !text-ink-2"
                  }`}
                >
                  {lang.label}
                </Button>
              ))}
            </div>

            {themeCtx && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={isDark ? Sun : Moon}
                onClick={() => themeCtx.setTheme(isDark ? "light" : "dark")}
              >
                {isDark ? "Light Mode" : "Dark Mode"}
              </Button>
            )}
          </div>
        </header>

        {showIntro && (
          <PageIntro
            title={copy.introTitle}
            body={copy.introBody}
            onStartTour={() => setSheetOpen(true)}
            onDismiss={() => setShowIntro(false)}
          />
        )}

        {/* 1. Typography & Surfaces */}
        <Section variant="card" className="p-5 space-y-4">
          <p className="text-overline uppercase font-bold tracking-[0.07em] text-ink-3">
            Typography &amp; Cards
          </p>
          <p className="text-row font-medium text-ink leading-relaxed">{copy.sampleLine}</p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Card tone="default" className="space-y-1">
              <p className="text-overline uppercase font-bold text-ink-3">Default card</p>
              <p className="font-display text-price font-extrabold tabular-nums">₹1,24,500</p>
              <p className="text-secondary text-ink-2">Collected this month</p>
            </Card>
            <Card tone="night" className="space-y-1">
              <Chip tone="lamp">Setup 85%</Chip>
              <p className="font-display text-price font-extrabold tabular-nums text-lamp">
                2 steps left
              </p>
              <p className="text-secondary text-white/80">Dark night surface card</p>
            </Card>
            <Card tone="soft" className="space-y-1">
              <p className="text-overline uppercase font-bold text-accent">Soft accent</p>
              <p className="font-mono text-row font-semibold text-ink">APX-2041</p>
              <p className="text-secondary text-ink-2">Receipt R-0412</p>
            </Card>
          </div>
        </Section>

        {/* 2. KPIs & Meters */}
        <Section variant="card" className="p-5 space-y-4">
          <p className="text-overline uppercase font-bold tracking-[0.07em] text-ink-3">
            KPIs &amp; Shift Meters
          </p>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Kpi label="Collected" value="₹1,20,000" meta="48 payments" tone="ok" />
            <Kpi label="Dues Pending" value="₹18,500" meta="7 members" tone="warn" />
            <Kpi label="Expired" value="3" meta="Action needed" tone="bad" />
            <Kpi label="Free Desks" value="18 / 80" meta="Morning 77% full" />
          </div>
          <div className="space-y-3 pt-2">
            <ShiftMeter taken={14} total={20} endingSoon={3} mode="counts" />
            <ShiftMeter taken={18} total={20} mode="bands" />
          </div>
        </Section>

        {/* 3. Buttons, Chips & Proof Badges */}
        <Section variant="card" className="p-5 space-y-4">
          <p className="text-overline uppercase font-bold tracking-[0.07em] text-ink-3">
            Buttons, Chips &amp; Proof Badges
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="md" icon={Plus}>Primary</Button>
            <Button variant="secondary" size="md">Secondary</Button>
            <Button variant="ghost" size="md" icon={QrCode}>Ghost</Button>
            <Button variant="danger" size="md" icon={Trash2}>Remove</Button>
            <Button variant="link" size="md">Link Action</Button>
            <Button variant="primary" size="md" disabledReason="Select a seat first">
              Disabled Reason
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Chip
              interactive
              tone={filterChip === "all" ? "selected" : "neutral"}
              ariaPressed={filterChip === "all"}
              onClick={() => setFilterChip("all")}
            >
              All 42
            </Chip>
            <Chip
              interactive
              tone={filterChip === "dues" ? "selected" : "neutral"}
              ariaPressed={filterChip === "dues"}
              onClick={() => setFilterChip("dues")}
            >
              Dues 6
            </Chip>
            <Chip tone="ok">Paid</Chip>
            <Chip tone="warn">Ending soon</Chip>
            <Chip tone="bad">Overdue</Chip>
            <Chip tone="lamp">Desk lamp</Chip>
            <ProofBadge level="checked" />
            <ProofBadge level="photo" />
            <ProofBadge level="owner" />
          </div>
        </Section>

        {/* 4. Fields, Switch & Seat Tiles */}
        <Section variant="card" className="p-5 space-y-4">
          <p className="text-overline uppercase font-bold tracking-[0.07em] text-ink-3">
            Form Controls &amp; Seat States
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TextField
              label="Student Mobile"
              phonePrefix
              value={phoneVal}
              onChange={(e) => setPhoneVal(e.target.value)}
              hint="Used for OTP recovery and gate notifications"
            />
            <SelectField
              label="Preferred Shift"
              value={shiftVal}
              onChange={(e) => setShiftVal(e.target.value)}
            >
              <option value="MORNING">Morning (06:00 AM - 02:00 PM)</option>
              <option value="AFTERNOON">Afternoon (02:00 PM - 10:00 PM)</option>
            </SelectField>
          </div>

          <Switch
            checked={studentPortalOn}
            onChange={setStudentPortalOn}
            label="Enable Student Portal Access"
            description="Students can view attendance logs and pay dues at /student."
          />

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {KIT_SEATS.map((seat) => (
              <SeatCard
                key={seat.id}
                seat={seat}
                isSelected={selectedSeatId === seat.id}
                onClick={(s) => setSelectedSeatId(s.id)}
              />
            ))}
          </div>
        </Section>

        {/* 5. Rows, QR & WhatsApp Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Section variant="list" className="divide-y divide-line overflow-hidden">
            <Row
              lead="AJ"
              title="Aarav Joshi"
              meta={["S-012", "Morning Shift"]}
              status={{ tone: "ok", label: "Active" }}
              trail="₹1,500"
              trailUnit="Paid till 19 Jan"
              onOpen={() => setSheetOpen(true)}
            />
            <Row
              lead="MK"
              title="Meera Kale"
              meta={["S-003", "Evening Shift"]}
              status={{ tone: "warn", label: "Due in 2d" }}
              trail="₹500"
              trailTone="warn"
              action={{ label: "Collect", onClick: () => setSheetOpen(true) }}
              showDivider={false}
            />
          </Section>

          <div className="space-y-4">
            <QrBlock
              qrSvg={sampleQr}
              payeeName="Apex Study Library"
              amountText="₹1,500"
              upiId="apexstudy@okicici"
            />
            <WhatsAppPreview
              libraryName="Apex Study Library"
              studentName="Aarav Joshi"
              amountText="₹1,500"
              paidTillText="19 Jan 2027"
              receiptNo="R-0412"
            />
          </div>
        </div>
      </div>

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Sample Directive Sheet"
        subtitle="Bottom sheet on phone, centered modal on tablet/desktop."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSheetOpen(false)}>Close</Button>
            <Button variant="primary" onClick={() => setSheetOpen(false)}>Confirm</Button>
          </div>
        }
      >
        <p className="text-row text-ink-2">
          All interactive controls enforce 44px minimum touch targets, semantic color tokens, and keyboard Escape dismissal.
        </p>
      </Sheet>
    </div>
  );
}
