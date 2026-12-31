"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Download,
  IdCard,
  MessageCircle,
  Printer,
  ShieldCheck,
  X,
} from "lucide-react";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { renderQrSvg } from "@/lib/domain/qr-svg";
import {
  buildDigitalIdWhatsAppLink,
  type DigitalIdCardViewModel,
} from "@/lib/domain/digital-id-card";

const STATUS_BADGE_MAP: Record<string, { label: string; variant: BadgeVariant }> = {
  ACTIVE: { label: "Active", variant: "active" },
  EXPIRING: { label: "Expiring", variant: "expiring" },
  GRACE: { label: "Grace", variant: "expiring" },
  OVERDUE: { label: "Overdue", variant: "overdue" },
  EXPIRED: { label: "Expired", variant: "overdue" },
  FROZEN: { label: "Paused", variant: "neutral" },
  PENDING: { label: "Pending", variant: "expiring" },
  INACTIVE: { label: "Archived", variant: "neutral" },
  EXITED: { label: "Exited", variant: "neutral" },
};

function formatDisplayDate(iso?: string): string {
  if (!iso) return "—";
  const clean = iso.includes("T") ? iso.slice(0, 10) : iso;
  const parsed = new Date(`${clean}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildStandaloneSvg(card: DigitalIdCardViewModel, qrSvg: string): string {
  const innerQr = qrSvg
    .replace(/<\?xml[\s\S]*?\?>/g, "")
    .replace(/<svg[^>]*>/i, "")
    .replace(/<\/svg>/i, "");
  const viewBoxMatch = /viewBox="([^"]+)"/i.exec(qrSvg);
  const qrViewBox = viewBoxMatch ? viewBoxMatch[1] : "0 0 33 33";
  const statusInfo = STATUS_BADGE_MAP[card.status] || { label: card.status || "Active" };
  const seatLabel = card.seatCode ? `Seat ${card.seatCode}` : "Flexible Pass";
  const validityLabel = card.validUntil
    ? `${formatDisplayDate(card.validFrom)} - ${formatDisplayDate(card.validUntil)}`
    : `Joined ${formatDisplayDate(card.joinDate)}`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="680" height="430" viewBox="0 0 680 430">
  <rect width="680" height="430" rx="22" fill="#FFFFFF" stroke="#D1D5DB" stroke-width="2"/>
  <rect x="0" y="0" width="680" height="92" rx="22" fill="#00796B"/>
  <rect x="0" y="64" width="680" height="28" fill="#00796B"/>
  <text x="32" y="42" font-family="Inter, Arial, sans-serif" font-size="22" font-weight="700" fill="#FFFFFF">${escapeXml(card.libraryName)}</text>
  <text x="32" y="68" font-family="Inter, Arial, sans-serif" font-size="13" font-weight="500" fill="#CCFBF1">${escapeXml(card.branchName || "Official Student Membership Pass")}</text>
  <rect x="522" y="26" width="126" height="34" rx="8" fill="#0F5E54" stroke="#99F6E4" stroke-opacity="0.4"/>
  <text x="585" y="48" text-anchor="middle" font-family="monospace" font-size="13" font-weight="700" fill="#FFFFFF">DIGITAL ID</text>
  <text x="32" y="138" font-family="Inter, Arial, sans-serif" font-size="24" font-weight="700" fill="#111827">${escapeXml(card.fullName)}</text>
  <text x="32" y="166" font-family="monospace" font-size="15" font-weight="600" fill="#00796B">${escapeXml(card.studentCode)}  |  ${escapeXml(card.cardNumber)}</text>
  <text x="32" y="192" font-family="Inter, Arial, sans-serif" font-size="13" font-weight="600" fill="#4B5563">Status: ${escapeXml(statusInfo.label)}${card.examTarget ? `  |  ${escapeXml(card.examTarget)}` : ""}</text>
  <line x1="32" y1="214" x2="454" y2="214" stroke="#E5E7EB" stroke-width="1"/>
  <text x="32" y="246" font-family="Inter, Arial, sans-serif" font-size="12" fill="#6B7280">SEAT &amp; SHIFT</text>
  <text x="32" y="268" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="700" fill="#111827">${escapeXml(seatLabel)}${card.shiftName ? ` (${escapeXml(card.shiftName)})` : ""}</text>
  <text x="32" y="304" font-family="Inter, Arial, sans-serif" font-size="12" fill="#6B7280">PLAN &amp; VALIDITY</text>
  <text x="32" y="326" font-family="Inter, Arial, sans-serif" font-size="15" font-weight="600" fill="#111827">${escapeXml(card.planName || "Membership")}</text>
  <text x="32" y="348" font-family="Inter, Arial, sans-serif" font-size="14" fill="#374151">${escapeXml(validityLabel)}</text>
  <rect x="488" y="122" width="160" height="160" rx="12" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1.5"/>
  <svg x="500" y="134" width="136" height="136" viewBox="${escapeXml(qrViewBox)}">${innerQr}</svg>
  <text x="568" y="304" text-anchor="middle" font-family="monospace" font-size="12" font-weight="700" fill="#111827">${escapeXml(card.verificationCode)}</text>
  <text x="568" y="322" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="11" fill="#6B7280">Scan to verify pass</text>
  <rect x="0" y="378" width="680" height="52" rx="12" fill="#F9FAFB"/>
  <text x="32" y="409" font-family="Inter, Arial, sans-serif" font-size="12" fill="#4B5563">Issued ${escapeXml(formatDisplayDate(card.issuedAt))} | Verified Member Pass${card.deskPhone ? ` | Desk: ${escapeXml(card.deskPhone)}` : ""}</text>
</svg>`;
}

export interface DigitalIdCardProps {
  card: DigitalIdCardViewModel;
  qrSvgOverride?: string;
  shiftWindow?: string;
}

/**
 * Renders a crisp, high-contrast Digital Student ID Card using semantic design tokens.
 */
export function DigitalIdCard({
  card,
  qrSvgOverride,
  shiftWindow,
}: DigitalIdCardProps) {
  const [qrSvg, setQrSvg] = useState<string>(qrSvgOverride || "");
  const [avatarError, setAvatarError] = useState(false);
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    setAvatarError(false);
  }, [card.avatarUrl]);

  useEffect(() => {
    setLogoError(false);
  }, [card.libraryLogoUrl]);

  useEffect(() => {
    if (qrSvgOverride) {
      setQrSvg(qrSvgOverride);
      return;
    }
    let active = true;
    renderQrSvg(card.qrPayload, { width: 120, margin: 1 })
      .then((svg) => {
        if (active) setQrSvg(svg);
      })
      .catch(() => {
        if (active) setQrSvg("");
      });
    return () => {
      active = false;
    };
  }, [card.qrPayload, qrSvgOverride]);

  const statusMeta = STATUS_BADGE_MAP[card.status] || {
    label: card.status || "Active",
    variant: "neutral" as BadgeVariant,
  };

  const formattedGoal = card.examTarget
    ? card.examTarget.includes("_")
      ? card.examTarget
          .split("_")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          .join(" ")
          .replace(/\bUpsc\b/g, "UPSC")
      : card.examTarget
    : null;

  return (
    <article
      aria-label={`Digital ID Card for ${card.fullName}`}
      data-testid="digital-id-card"
      className="w-full max-w-[380px] mx-auto bg-surface border border-line-strong rounded-card overflow-hidden shadow-lift print:shadow-none print:border print:bg-white print:text-black"
    >
      {/* Card Header Brand Strip */}
      <div className="bg-accent px-4 py-3.5 text-on-accent flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {card.libraryLogoUrl && !logoError ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={card.libraryLogoUrl}
              alt={card.libraryName}
              referrerPolicy="no-referrer"
              onError={() => setLogoError(true)}
              className="w-9 h-9 rounded-tag object-cover bg-surface/20 border border-line/40 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-tag bg-surface/20 border border-line/40 flex items-center justify-center font-semibold text-sm text-on-accent shrink-0">
              {card.libraryName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-row font-semibold leading-tight truncate text-on-accent">
              {card.libraryName}
            </p>
            <p className="text-overline text-on-accent/80 truncate">
              {card.branchName || "Study Member Pass"}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-tag bg-surface/20 border border-line/40 font-mono text-overline font-semibold tracking-wider text-on-accent shrink-0">
          <IdCard className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>ID CARD</span>
        </span>
      </div>

      {/* Student Identity Block */}
      <div className="px-4 py-3.5 border-b border-line flex items-center gap-3.5">
        <div className="w-14 h-14 rounded-control bg-accent-soft border border-line text-accent font-semibold text-base flex items-center justify-center overflow-hidden shrink-0">
          {card.avatarUrl && !avatarError ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={card.avatarUrl}
              alt={card.fullName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            card.fullName.slice(0, 2).toUpperCase()
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-sm sm:text-base font-semibold text-fg leading-snug break-words">
              {card.fullName}
            </h2>
            <span className="shrink-0">
              <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-caption tabular-nums">
            <span className="font-mono font-semibold text-accent">
              {card.studentCode}
            </span>
            {formattedGoal && (
              <span className="text-fg-2 truncate">{formattedGoal}</span>
            )}
          </div>
        </div>
      </div>

      {/* Allocation & Pass Metadata Grid */}
      <div className="px-4 py-3.5 border-b border-line grid grid-cols-2 gap-x-4 gap-y-3 text-caption tabular-nums">
        <div className="min-w-0">
          <p className="text-overline uppercase tracking-wider text-fg-3">
            ID Card No
          </p>
          <p className="font-mono font-semibold text-fg truncate mt-0.5">
            {card.cardNumber}
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-overline uppercase tracking-wider text-fg-3">
            Seat
          </p>
          <p className="font-mono font-semibold text-fg truncate mt-0.5">
            {card.seatCode ? `Seat ${card.seatCode}` : "Flexible"}
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-overline uppercase tracking-wider text-fg-3">
            Shift
          </p>
          <p className="font-medium text-fg truncate mt-0.5">
            {card.shiftName || "All Shifts"}
          </p>
          {shiftWindow && (
            <p className="text-overline text-fg-3 truncate">{shiftWindow}</p>
          )}
        </div>

        <div className="min-w-0">
          <p className="text-overline uppercase tracking-wider text-fg-3">
            Plan
          </p>
          <p className="font-medium text-fg truncate mt-0.5">
            {card.planName || "Standard Pass"}
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-overline uppercase tracking-wider text-fg-3">
            Valid From
          </p>
          <p className="font-medium text-fg-2 mt-0.5">
            {formatDisplayDate(card.validFrom || card.joinDate)}
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-overline uppercase tracking-wider text-fg-3">
            {card.validUntil ? "Valid Until" : "Locker"}
          </p>
          <p className="font-medium text-fg mt-0.5">
            {card.validUntil
              ? formatDisplayDate(card.validUntil)
              : card.lockerCode || "None"}
          </p>
        </div>
      </div>

      {/* QR Verification Band */}
      <div className="px-4 py-3.5 bg-sunken/70 flex items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-caption font-semibold text-fg flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-accent shrink-0" strokeWidth={1.75} />
            <span>Verified Library Pass</span>
          </p>
          <p className="font-mono text-caption font-semibold text-fg-2 tabular-nums">
            {card.verificationCode}
          </p>
          <p className="text-overline text-fg-3 tabular-nums">
            Issued {formatDisplayDate(card.issuedAt)}
          </p>
          {card.deskPhone && (
            <p className="text-overline text-fg-3 tabular-nums">
              Desk {card.deskPhone}
            </p>
          )}
        </div>

        <div className="w-20 h-20 rounded-tag border border-line bg-white p-1 shrink-0 flex items-center justify-center">
          {qrSvg ? (
            <div
              title={`Verify ID card ${card.cardNumber}`}
              className="w-full h-full [&>svg]:w-full [&>svg]:h-full"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          ) : (
            <span className="text-overline text-fg-3 text-center">QR</span>
          )}
        </div>
      </div>
    </article>
  );
}

export interface DigitalIdCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  card: DigitalIdCardViewModel | null;
  studentPhone?: string;
  qrSvgOverride?: string;
  shiftWindow?: string;
  portalUrl?: string;
}

/**
 * Full-screen mobile ID pass sheet + right-side desktop Drawer with Print, Download, and WhatsApp share.
 */
export function DigitalIdCardModal({
  isOpen,
  onClose,
  card,
  studentPhone,
  qrSvgOverride,
  shiftWindow,
  portalUrl,
}: DigitalIdCardModalProps) {
  const [downloadSvg, setDownloadSvg] = useState<string>(qrSvgOverride || "");

  useEffect(() => {
    if (!isOpen || !card) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, card, onClose]);

  useEffect(() => {
    if (qrSvgOverride) {
      setDownloadSvg(qrSvgOverride);
      return;
    }
    if (!isOpen || !card) return;
    let active = true;
    renderQrSvg(card.qrPayload, { width: 136, margin: 1 })
      .then((svg) => {
        if (active) setDownloadSvg(svg);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, card, qrSvgOverride]);

  if (!isOpen || !card) return null;

  const whatsappUrl = buildDigitalIdWhatsAppLink({
    phone: studentPhone,
    card,
    portalUrl,
  });

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    const svgMarkup = buildStandaloneSvg(card, downloadSvg);
    const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${card.studentCode}-Digital-ID.svg`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const handleShareWhatsApp = () => {
    if (!whatsappUrl) return;
    window.open(whatsappUrl, "_blank", "noopener,noreferrer");
  };

  const actionTileClass =
    "!h-auto !min-h-14 !py-2.5 !px-2 !rounded-control !flex-col !gap-1.5 w-full";

  return (
    <div className="fixed inset-0 z-[55] print:static print:inset-auto">
      <div
        onClick={onClose}
        className="hidden sm:block fixed inset-0 bg-night/50 backdrop-blur-xs no-print transition-opacity"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Digital ID Card ${card.cardNumber}`}
        className="fixed inset-0 sm:inset-y-0 sm:left-auto sm:right-0 sm:w-full sm:max-w-[460px] bg-page sm:bg-surface text-ink sm:border-l sm:border-line sm:shadow-lift z-10 flex flex-col overflow-hidden print:static print:inset-auto print:w-full print:max-w-none print:bg-white print:text-black print:border-0 print:shadow-none"
      >
        {/* Header Bar */}
        <div className="h-14 px-3.5 sm:px-5 bg-surface border-b border-line flex items-center justify-between gap-2 shrink-0 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Close Digital ID Card"
              className="sm:hidden -ml-1.5 !border-0 !bg-transparent !text-ink hover:!bg-sunken shrink-0"
            >
              <ArrowLeft className="w-5 h-5" strokeWidth={1.75} />
            </Button>
            <span className="hidden sm:inline-flex w-7 h-7 rounded-full bg-accent-soft border border-accent/20 items-center justify-center text-accent shrink-0">
              <BadgeCheck className="w-4 h-4" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <p className="text-row font-semibold text-fg truncate leading-tight">
                Digital ID Card
              </p>
              <p className="hidden sm:block font-mono text-overline text-fg-3 truncate">
                {card.cardNumber}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="sm:hidden font-mono text-caption text-fg-3">
              {card.cardNumber}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Close ID card drawer"
              className="hidden sm:inline-flex !border-0 !bg-transparent !text-fg-2 hover:!text-fg hover:!bg-sunken shrink-0"
            >
              <X className="w-5 h-5" strokeWidth={1.75} />
            </Button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:p-5 space-y-4 print:overflow-visible print:p-0">
          <div className="bg-surface border border-line rounded-card p-3.5 flex items-center gap-2.5 text-caption no-print">
            <CheckCircle2 className="w-4 h-4 text-ok shrink-0" strokeWidth={2} />
            <p className="text-fg-2 leading-snug">
              Automatically generated after enrollment. Scan the QR code at the desk or save for daily entry.
            </p>
          </div>

          <DigitalIdCard
            card={card}
            qrSvgOverride={qrSvgOverride}
            shiftWindow={shiftWindow}
          />

          {/* Quick Actions */}
          <div
            className={`grid ${
              whatsappUrl ? "grid-cols-3" : "grid-cols-2"
            } gap-2 no-print max-w-[380px] mx-auto w-full`}
          >
            {whatsappUrl && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleShareWhatsApp}
                aria-label="Send ID Card via WhatsApp"
                className={actionTileClass}
              >
                <MessageCircle className="w-4 h-4 text-accent shrink-0" strokeWidth={1.75} />
                <span className="text-overline font-medium text-fg truncate">
                  WhatsApp
                </span>
              </Button>
            )}

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleDownload}
              aria-label="Download ID Card"
              className={actionTileClass}
            >
              <Download className="w-4 h-4 text-accent shrink-0" strokeWidth={1.75} />
              <span className="text-overline font-medium text-fg truncate">
                Download
              </span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handlePrint}
              aria-label="Print ID Card"
              className={actionTileClass}
            >
              <Printer className="w-4 h-4 text-fg-2 shrink-0" strokeWidth={1.75} />
              <span className="text-overline font-medium text-fg truncate">
                Print
              </span>
            </Button>
          </div>
        </div>

        {/* Bottom Primary CTA */}
        <div className="px-4 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-surface border-t border-line shrink-0 no-print">
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={onClose}
            className="w-full"
          >
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
