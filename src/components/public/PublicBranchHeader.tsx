"use client";

import React from "react";
import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Phone,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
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
    whatsappPrefill: (libraryName: string, branchName: string) => string;
  }
> = {
  en: {
    openNow: "Open now",
    closedNow: "Closed now",
    paused: "Admissions Paused",
    verified: "Verified Library",
    callDesk: "Call Desk",
    whatsapp: "WhatsApp Us",
    openMaps: "Open Maps",
    branchesLabel: "Branches",
    whatsappPrefill: (lib, br) =>
      `Hello, I am interested in a study seat at ${lib} (${br}). Could you share seat availability?`,
  },
  hi: {
    openNow: "अभी खुला है",
    closedNow: "अभी बंद है",
    paused: "एडमिशन रुके हैं",
    verified: "सत्यापित लाइब्रेरी",
    callDesk: "डेस्क पर कॉल",
    whatsapp: "व्हाट्सएप",
    openMaps: "मैप देखें",
    branchesLabel: "शाखाएँ",
    whatsappPrefill: (lib, br) =>
      `नमस्ते, मुझे ${lib} (${br}) में स्टडी सीट की जानकारी चाहिए।`,
  },
  mr: {
    openNow: "आता सुरू आहे",
    closedNow: "आता बंद आहे",
    paused: "प्रवेश तात्पुरते बंद",
    verified: "पडताळलेली अभ्यासिका",
    callDesk: "डेस्कवर कॉल",
    whatsapp: "व्हॉट्सॲप",
    openMaps: "मॅप पहा",
    branchesLabel: "शाखा",
    whatsappPrefill: (lib, br) =>
      `नमस्कार, मला ${lib} (${br}) येथे अभ्यासिका सीटबद्दल माहिती हवी आहे.`,
  },
};

export interface PublicBranchHeaderProps {
  showcase: PublicBranchShowcase;
  locale: PublicPageLocale;
  onLocaleChange: (loc: PublicPageLocale) => void;
  showDirectory?: boolean;
}

export function PublicBranchHeader({
  showcase,
  locale,
  onLocaleChange,
  showDirectory = true,
}: PublicBranchHeaderProps) {
  const t = HEADER_COPY[locale];
  const { branch, libraryName, tenantVerified, isOpenNow, branchDirectory } = showcase;
  const waHref = branch.whatsappNumber
    ? buildWhatsAppUrl(
        branch.whatsappNumber,
        t.whatsappPrefill(libraryName, branch.name)
      )
    : "";

  return (
    <header className="bg-surface rounded-container border border-line p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-11 h-11 rounded-control bg-brand text-white flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-pill text-overline font-mono font-semibold text-accent bg-accent-soft">
                {branch.code}
              </span>
              {tenantVerified && (
                <Badge variant="active">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{t.verified}</span>
                </Badge>
              )}
              {branch.publicStatus === "PAUSED" ? (
                <Badge variant="expiring">
                  {t.paused}
                  {branch.reopeningDate ? ` (Reopens ${branch.reopeningDate})` : ""}
                </Badge>
              ) : (
                <Badge variant={isOpenNow ? "active" : "neutral"}>
                  {isOpenNow ? t.openNow : t.closedNow}
                </Badge>
              )}
            </div>

            <h1 className="text-page-title font-semibold text-fg leading-snug">
              {libraryName}
            </h1>
            <p className="text-secondary font-medium text-accent">{branch.name}</p>
          </div>
        </div>

        {/* Language Toggle (EN / HI / MR) */}
        <div
          role="group"
          aria-label="Language"
          className="inline-flex items-center p-1 rounded-control bg-sunken border border-line self-start shrink-0"
        >
          {PUBLIC_LOCALE_OPTIONS.map((opt) => {
            const active = locale === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => onLocaleChange(opt.code)}
                className={`min-h-9 px-2.5 rounded-tag text-caption font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-surface text-fg border border-line"
                    : "text-fg-2 hover:text-fg"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {branch.publicBio && (
        <p className="text-secondary text-fg-2">{branch.publicBio}</p>
      )}

      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-caption text-fg-2">
        {branch.address && (
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-fg-3 shrink-0" />
            <span>{branch.address}</span>
          </span>
        )}
        {branch.openingHours && (
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Clock className="w-3.5 h-3.5 text-fg-3 shrink-0" />
            <span>{branch.openingHours}</span>
          </span>
        )}
      </div>

      {/* 1-Tap Contact Strip */}
      {(branch.phone || waHref || branch.mapUrl) && (
        <div className="flex flex-wrap gap-2 pt-1">
          {branch.phone && (
            <a
              href={`tel:${branch.phone.replace(/\s+/g, "")}`}
              className="min-h-11 px-3.5 rounded-control border border-line-strong bg-surface hover:bg-sunken text-fg text-caption font-semibold inline-flex items-center gap-2"
            >
              <Phone className="w-3.5 h-3.5 text-accent" />
              <span>
                {t.callDesk} ({branch.phone})
              </span>
            </a>
          )}
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-11 px-3.5 rounded-control border border-ok/30 bg-ok-tint text-ok text-caption font-semibold inline-flex items-center gap-2"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>{t.whatsapp}</span>
            </a>
          )}
          {branch.mapUrl && (
            <a
              href={branch.mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-11 px-3.5 rounded-control border border-line-strong bg-surface hover:bg-sunken text-fg text-caption font-semibold inline-flex items-center gap-2"
            >
              <MapPin className="w-3.5 h-3.5 text-accent" />
              <span>{t.openMaps}</span>
            </a>
          )}
        </div>
      )}

      {/* Multi-Branch Switcher (shown only when >= 2 published branches exist) */}
      {showDirectory && branchDirectory.length >= 2 && (
        <div className="pt-3 border-t border-line space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
              {t.branchesLabel} ({branchDirectory.length})
            </p>
            <Link
              href={`/c/${encodeURIComponent(showcase.tenantCode.toLowerCase())}`}
              className="text-overline font-semibold text-accent hover:underline"
            >
              Compare all branches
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
                  className={`min-h-9 px-3 py-1 rounded-control border text-caption font-medium inline-flex items-center gap-2 transition-colors ${
                    isCurrent
                      ? "bg-accent-soft border-accent/30 text-accent font-semibold"
                      : "bg-sunken border-line text-fg-2 hover:text-fg"
                  }`}
                >
                  <span>{sib.name}</span>
                  <span className="tabular-nums text-overline">({bandLabel})</span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}
