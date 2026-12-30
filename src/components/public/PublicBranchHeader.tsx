"use client";

import React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Phone,
} from "lucide-react";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { Button } from "@/components/ui/Button";
import type { PublicBranchShowcase } from "@/lib/domain/public-branch";

export type PublicPageLocale = "en" | "hi" | "mr";

export const PUBLIC_LOCALE_OPTIONS: Array<{
  code: PublicPageLocale;
  label: string;
}> = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
  { code: "mr", label: "मराठी" },
];

const HEADER_COPY: Record<
  PublicPageLocale,
  {
    openNow: string;
    closedNow: string;
    paused: string;
    verified: string;
    callDesk: string;
    whatsapp: string;
    openMaps: string;
    branchesLabel: string;
    compareBranches: string;
    whatsappPrefill: (libraryName: string, branchName: string) => string;
  }
> = {
  en: {
    openNow: "Open now",
    closedNow: "Closed now",
    paused: "Admissions paused",
    verified: "Verified Library",
    callDesk: "Call",
    whatsapp: "WhatsApp",
    openMaps: "Directions",
    branchesLabel: "Branches",
    compareBranches: "Compare all branches",
    whatsappPrefill: (lib, br) =>
      `Hello, I am interested in a study seat at ${lib} (${br}). Could you share seat availability?`,
  },
  hi: {
    openNow: "अभी खुला है",
    closedNow: "अभी बंद है",
    paused: "प्रवेश अभी रुके हैं",
    verified: "सत्यापित लाइब्रेरी",
    callDesk: "कॉल",
    whatsapp: "व्हाट्सएप",
    openMaps: "रास्ता",
    branchesLabel: "शाखाएँ",
    compareBranches: "सभी शाखाएँ देखें",
    whatsappPrefill: (lib, br) =>
      `नमस्ते, मुझे ${lib} (${br}) में स्टडी सीट की जानकारी चाहिए।`,
  },
  mr: {
    openNow: "आता सुरू आहे",
    closedNow: "आता बंद आहे",
    paused: "प्रवेश सध्या थांबले आहेत",
    verified: "पडताळलेली अभ्यासिका",
    callDesk: "कॉल",
    whatsapp: "व्हॉट्सॲप",
    openMaps: "मार्ग",
    branchesLabel: "शाखा",
    compareBranches: "सर्व शाखा पहा",
    whatsappPrefill: (lib, br) =>
      `नमस्कार, मला ${lib} (${br}) येथे अभ्यासिका सीटबद्दल माहिती हवी आहे.`,
  },
};

export interface PublicBranchHeaderProps {
  showcase: PublicBranchShowcase;
  locale: PublicPageLocale;
  onLocaleChange: (loc: PublicPageLocale) => void;
  showDirectory?: boolean;
  startingFeeLabel?: string | null;
  primaryCta?: {
    label: string;
    href?: string;
    onClick?: () => void;
  } | null;
  secondaryCta?: {
    label: string;
    onClick: () => void;
  } | null;
}

export function PublicBranchHeader({
  showcase,
  locale,
  onLocaleChange,
  showDirectory = true,
  startingFeeLabel,
  primaryCta,
  secondaryCta,
}: PublicBranchHeaderProps) {
  const t = HEADER_COPY[locale];
  const { branch, libraryName, tenantVerified, isOpenNow, branchDirectory } =
    showcase;
  const waHref = branch.whatsappNumber
    ? buildWhatsAppUrl(
        branch.whatsappNumber,
        t.whatsappPrefill(libraryName, branch.name)
      )
    : "";

  const monogram = (libraryName || "S").trim().charAt(0).toUpperCase();
  const hasContactTiles = Boolean(branch.phone || waHref || branch.mapUrl);
  const [failedBannerUrl, setFailedBannerUrl] = React.useState<string | null>(null);
  const [failedLogoUrl, setFailedLogoUrl] = React.useState<string | null>(null);
  const showBanner = Boolean(showcase.bannerUrl && failedBannerUrl !== showcase.bannerUrl);
  const showLogo = Boolean(showcase.logoUrl && failedLogoUrl !== showcase.logoUrl);

  return (
    <div className="bg-surface">
      {branch.publicStatus === "PAUSED" && (
        <div
          role="status"
          className="px-4 sm:px-6 py-3 bg-warn-bg border-b border-line text-caption font-semibold text-warn"
        >
          {t.paused}
          {branch.reopeningDate ? ` — Reopens ${branch.reopeningDate}` : ""}.{" "}
          You can still join the waitlist below.
        </div>
      )}

      {/* Night-lit Reading Hall Hero */}
      <header className="relative bg-night text-white overflow-hidden">
        {/* Language Toggle floating over the top-right edge of the hero */}
        <div className="absolute top-0 inset-x-0 z-10 flex items-center justify-end px-4 sm:px-6 lg:px-8 pt-3">
          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center p-0.5 rounded-control bg-night/60 backdrop-blur-sm border border-white/20"
          >
            {PUBLIC_LOCALE_OPTIONS.map((opt) => {
              const active = locale === opt.code;
              return (
                <Button
                  key={opt.code}
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-pressed={active}
                  onClick={() => onLocaleChange(opt.code)}
                  className={`!min-h-10 sm:!min-h-8 !px-2.5 !py-1 !rounded-tag !border-transparent !text-caption !font-semibold ${
                    active
                      ? "!bg-surface !text-ink hover:!bg-surface"
                      : "!bg-transparent !text-white/80 hover:!text-white hover:!bg-white/10"
                  }`}
                >
                  {opt.label}
                </Button>
              );
            })}
          </div>
        </div>

        {/* Hero Artwork or Uploaded Library Banner */}
        {showBanner ? (
          <div className="relative w-full h-44 sm:h-52 overflow-hidden select-none bg-night-2">
            <img
              src={showcase.bannerUrl}
              alt={`${libraryName} banner`}
              referrerPolicy="no-referrer"
              onError={() => setFailedBannerUrl(showcase.bannerUrl || null)}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-night/60 via-night/25 to-night/95 pointer-events-none" />
          </div>
        ) : (
          <svg
            viewBox="0 0 640 200"
            preserveAspectRatio="xMidYMid slice"
            role="img"
            aria-label="Illustration of a reading hall lit by desk lamps"
            className="block w-full h-44 sm:h-52 pointer-events-none select-none"
          >
            <defs>
              <linearGradient id="ss-hero-sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#0A2623" />
                <stop offset="1" stopColor="#0F3A35" />
              </linearGradient>
              <radialGradient id="ss-lamp-glow" cx=".5" cy=".5" r=".5">
                <stop offset="0" stopColor="#F6C469" stopOpacity=".85" />
                <stop offset=".45" stopColor="#F2B04C" stopOpacity=".22" />
                <stop offset="1" stopColor="#F2B04C" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect width="640" height="200" fill="url(#ss-hero-sky)" />
            {/* Left & right bookshelves */}
            <g fill="#0D3631">
              <rect x="20" y="18" width="14" height="92" />
              <rect x="36" y="34" width="10" height="76" />
              <rect x="48" y="14" width="16" height="96" />
              <rect x="66" y="42" width="12" height="68" />
              <rect x="80" y="24" width="14" height="86" />
            </g>
            <g fill="#0D3631">
              <rect x="536" y="16" width="14" height="94" />
              <rect x="552" y="36" width="10" height="74" />
              <rect x="564" y="20" width="16" height="90" />
              <rect x="582" y="44" width="12" height="66" />
              <rect x="596" y="26" width="14" height="84" />
            </g>
            {/* Central arched reading hall window */}
            <path
              d="M270 118V56a50 50 0 0 1 100 0v62z"
              fill="#0C2F2B"
              stroke="#1A5A52"
              strokeWidth="2"
            />
            <path
              d="M285 118V60a35 35 0 0 1 70 0v58z"
              fill="#0A2623"
            />
            {/* Warm lamp pools */}
            <g fill="url(#ss-lamp-glow)">
              <circle cx="110" cy="134" r="52" />
              <circle cx="250" cy="140" r="58" />
              <circle cx="400" cy="136" r="56" />
              <circle cx="536" cy="134" r="50" />
            </g>
            {/* Reading desks */}
            <g fill="#143F39">
              <rect x="60" y="146" width="104" height="8" rx="3" />
              <rect x="196" y="152" width="116" height="8" rx="3" />
              <rect x="350" y="148" width="104" height="8" rx="3" />
              <rect x="490" y="146" width="104" height="8" rx="3" />
            </g>
            {/* Brass desk lamps */}
            <g
              stroke="#F6C469"
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
            >
              <path d="M96 146v-20l14-8" />
              <path d="M236 152v-24l16-8" />
              <path d="M386 148v-22l14-8" />
              <path d="M526 146v-20l14-8" />
            </g>
            <g fill="#F6C469">
              <path d="M104 114l16 4-6 10z" />
              <path d="M246 116l18 4-6 10z" />
              <path d="M396 114l16 4-6 10z" />
              <path d="M536 114l16 4-6 10z" />
            </g>
            <rect y="142" width="640" height="58" fill="#0D2137" opacity=".55" />
          </svg>
        )}

        {/* Identity & Status Overlay Content */}
        <div className="relative -mt-12 px-4 sm:px-6 lg:px-8 pb-5 space-y-3">
          {showLogo ? (
            <div className="w-14 h-14 rounded-card bg-surface border border-white/20 overflow-hidden flex items-center justify-center">
              <img
                src={showcase.logoUrl}
                alt={`${libraryName} logo`}
                referrerPolicy="no-referrer"
                onError={() => setFailedLogoUrl(showcase.logoUrl || null)}
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <div className="w-14 h-14 rounded-card bg-accent text-on-accent flex items-center justify-center font-display font-bold text-page-title border border-white/20">
              {monogram}
            </div>
          )}

          <div>
            <h1 className="font-display text-figure-xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight">
              {libraryName}
            </h1>
            {(() => {
              const cleanedBranchName = branch.name
                .replace(new RegExp(`^${libraryName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*[—–-]\\s*`, "i"), "")
                .trim();
              if (!cleanedBranchName || cleanedBranchName.toLowerCase() === libraryName.trim().toLowerCase()) {
                return null;
              }
              return (
                <p className="text-row sm:text-sheet-title font-semibold text-lamp mt-1">
                  {cleanedBranchName}
                </p>
              );
            })()}
          </div>

          {/* Translucent status chips */}
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 min-h-7 px-2.5 rounded-pill text-caption font-semibold bg-white/10 text-white border border-white/15">
              {isOpenNow ? t.openNow : t.closedNow}
            </span>
            {branch.openingHours && (
              <span className="inline-flex items-center gap-1.5 min-h-7 px-2.5 rounded-pill text-caption font-semibold bg-white/10 text-white/90 border border-white/15 tabular-nums">
                <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span>{branch.openingHours}</span>
              </span>
            )}
            {tenantVerified && (
              <span className="inline-flex items-center gap-1.5 min-h-7 px-2.5 rounded-pill text-caption font-semibold bg-white/10 text-white/90 border border-white/15">
                <CheckCircle2
                  className="w-3.5 h-3.5 shrink-0"
                  strokeWidth={1.75}
                />
                <span>{t.verified}</span>
              </span>
            )}
          </div>

          {branch.address && (
            <p className="text-secondary text-white/75 flex items-start gap-1.5">
              <MapPin
                className="w-4 h-4 shrink-0 mt-0.5 text-white/60"
                strokeWidth={1.75}
              />
              <span>{branch.address}</span>
            </p>
          )}

          {branch.publicBio && (
            <p className="text-secondary text-white/85 leading-relaxed max-w-2xl">
              {branch.publicBio}
            </p>
          )}

          {(startingFeeLabel || primaryCta || secondaryCta) && (
            <div className="pt-1 flex flex-wrap items-center gap-2.5">
              {primaryCta &&
                (primaryCta.href ? (
                  <Link
                    href={primaryCta.href}
                    className="ss-pressable inline-flex items-center justify-center min-h-11 px-4 rounded-control bg-accent hover:bg-accent-hover text-on-accent text-secondary font-semibold"
                  >
                    {primaryCta.label}
                  </Link>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    onClick={primaryCta.onClick}
                  >
                    {primaryCta.label}
                  </Button>
                ))}
              {secondaryCta && (
                <Button
                  type="button"
                  variant="ghost"
                  size="md"
                  onClick={secondaryCta.onClick}
                  className="!bg-white/10 hover:!bg-white/18 !text-white !border !border-white/20"
                >
                  {secondaryCta.label}
                </Button>
              )}
              {startingFeeLabel && (
                <a
                  href="#plans"
                  className="text-caption font-semibold text-lamp hover:underline tabular-nums px-1"
                >
                  {startingFeeLabel}
                </a>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Compact 1-Row Contact Strip (Call / WhatsApp / Directions) */}
      {hasContactTiles && (
        <nav
          aria-label="Contact library"
          className="grid grid-cols-3 divide-x divide-line border-b border-line bg-surface"
        >
          {branch.phone ? (
            <a
              href={`tel:${branch.phone.replace(/\s+/g, "")}`}
              className="ss-pressable min-h-12 px-3 py-2.5 hover:bg-sunken/70 text-fg text-caption font-semibold flex items-center justify-center gap-2"
            >
              <Phone className="w-4 h-4 text-accent shrink-0" strokeWidth={1.75} />
              <span>{t.callDesk}</span>
            </a>
          ) : (
            <span className="min-h-12 px-3 py-2.5 text-fg-3 text-caption font-medium flex items-center justify-center gap-2 opacity-60">
              <Phone className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{t.callDesk}</span>
            </span>
          )}

          {waHref ? (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="ss-pressable min-h-12 px-3 py-2.5 hover:bg-sunken/70 text-fg text-caption font-semibold flex items-center justify-center gap-2"
            >
              <MessageCircle
                className="w-4 h-4 text-accent shrink-0"
                strokeWidth={1.75}
              />
              <span>{t.whatsapp}</span>
            </a>
          ) : (
            <span className="min-h-12 px-3 py-2.5 text-fg-3 text-caption font-medium flex items-center justify-center gap-2 opacity-60">
              <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{t.whatsapp}</span>
            </span>
          )}

          {branch.mapUrl ? (
            <a
              href={branch.mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ss-pressable min-h-12 px-3 py-2.5 hover:bg-sunken/70 text-fg text-caption font-semibold flex items-center justify-center gap-2"
            >
              <MapPin className="w-4 h-4 text-accent shrink-0" strokeWidth={1.75} />
              <span>{t.openMaps}</span>
            </a>
          ) : (
            <span className="min-h-12 px-3 py-2.5 text-fg-3 text-caption font-medium flex items-center justify-center gap-2 opacity-60">
              <MapPin className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{t.openMaps}</span>
            </span>
          )}
        </nav>
      )}

      {/* Multi-Branch Switcher Strip (shown cleanly when >= 2 published branches exist) */}
      {showDirectory && branchDirectory.length >= 2 && (
        <div className="px-4 sm:px-6 lg:px-8 py-3 border-b border-line bg-surface space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
              {t.branchesLabel} ({branchDirectory.length})
            </p>
            <Link
              href={`/c/${encodeURIComponent(showcase.tenantCode.toLowerCase())}`}
              prefetch={false}
              className="text-caption font-semibold text-accent hover:underline"
            >
              {t.compareBranches}
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {branchDirectory.map((sib) => {
              const isCurrent = sib.id === branch.id;
              const bandLabel =
                sib.availableSeats !== null
                  ? `${sib.availableSeats} free`
                  : sib.availabilityBand === "LOW"
                  ? "Few left"
                  : sib.availabilityBand === "WAITLIST"
                  ? "Waitlist"
                  : sib.availabilityBand === "HIDDEN"
                  ? "Enquire"
                  : "Available";
              return (
                <Link
                  key={sib.id}
                  href={`/b/${encodeURIComponent(sib.slug)}`}
                  className={`ss-pressable min-h-10 sm:min-h-9 px-3 py-1.5 rounded-control border text-caption font-medium inline-flex items-center gap-2 ${
                    isCurrent
                      ? "bg-accent-soft border-accent/30 text-accent font-semibold"
                      : "bg-sunken border-line text-fg-2 hover:text-fg"
                  }`}
                >
                  <span>{sib.name}</span>
                  <span className="tabular-nums text-overline">
                    ({bandLabel})
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
