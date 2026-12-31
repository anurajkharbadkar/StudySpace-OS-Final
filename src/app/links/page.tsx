"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Check,
  Copy,
  ExternalLink,
  Globe,
  MessageCircle,
  Printer,
  QrCode,
  ShieldCheck,
  Smartphone,
  UserPlus,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { PageHeader } from "@/components/ui/PageHeader";
import { QrTerminalModal } from "@/components/attendance/QrTerminalModal";
import { renderQrSvg } from "@/lib/domain/qr-svg";
import { buildWhatsAppUrl } from "@/lib/whatsapp";

interface LibraryLinkEntry {
  id: string;
  title: string;
  description: string;
  path: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  badge?: { label: string; variant: "active" | "expiring" | "neutral" };
  shareText?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function QrLinkCard({
  entry,
  origin,
  libraryName,
  branchName,
  copiedId,
  onCopy,
}: {
  entry: LibraryLinkEntry;
  origin: string;
  libraryName: string;
  branchName?: string;
  copiedId: string | null;
  onCopy: (id: string, url: string, label: string) => void;
}) {
  const Icon = entry.icon;
  const fullUrl = origin ? `${origin}${entry.path}` : entry.path;
  const [qrSvg, setQrSvg] = useState<string>("");

  useEffect(() => {
    let active = true;
    renderQrSvg(fullUrl, { width: 164, margin: 1 })
      .then((svg) => {
        if (active) setQrSvg(svg);
      })
      .catch(() => {
        if (active) setQrSvg("");
      });
    return () => {
      active = false;
    };
  }, [fullUrl]);

  const handlePrintPoster = () => {
    if (typeof window === "undefined" || !qrSvg) return;
    const printWin = window.open("", "_blank", "width=520,height=680");
    if (!printWin) return;
    const subtitle = branchName && branchName !== libraryName ? `${libraryName} — ${branchName}` : libraryName;
    printWin.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(entry.title)} — ${escapeHtml(libraryName)}</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 32px; color: #0f172a; text-align: center; }
      .card { max-width: 400px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 16px; padding: 28px 24px; }
      .brand { font-size: 13px; font-weight: 600; color: #475569; margin-bottom: 6px; }
      h1 { font-size: 22px; margin: 0 0 8px; }
      p { font-size: 13px; color: #475569; margin: 0 0 20px; }
      .qr { display: inline-flex; padding: 14px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff; }
      .url { margin-top: 16px; font-family: ui-monospace, monospace; font-size: 11px; color: #334155; word-break: break-all; }
      @media print { body { padding: 16px; } }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="brand">${escapeHtml(subtitle)}</div>
      <h1>${escapeHtml(entry.title)}</h1>
      <p>${escapeHtml(entry.description)}</p>
      <div class="qr">${qrSvg}</div>
      <div class="url">${escapeHtml(fullUrl)}</div>
    </div>
    <script>window.onload = function(){ window.print(); };</script>
  </body>
</html>`);
    printWin.document.close();
  };

  const isCopied = copiedId === entry.id;
  const whatsappUrl = entry.shareText
    ? buildWhatsAppUrl("", `${entry.shareText}\n${fullUrl}`)
    : null;

  return (
    <section className="bg-surface rounded-card border border-line p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-tile bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2 className="text-row font-semibold text-fg leading-snug">
                {entry.title}
              </h2>
              <p className="text-caption text-fg-3 mt-0.5 leading-snug">
                {entry.description}
              </p>
            </div>
          </div>
          {entry.badge && (
            <Badge variant={entry.badge.variant}>{entry.badge.label}</Badge>
          )}
        </div>

        {/* Scannable QR Display */}
        <div className="flex items-center justify-center py-3 px-4 rounded-control bg-sunken border border-line">
          {qrSvg ? (
            <div
              className="w-40 h-40 bg-white p-2 rounded-control border border-line [&>svg]:w-full [&>svg]:h-full"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
              aria-label={`${entry.title} QR code`}
            />
          ) : (
            <div className="w-40 h-40 rounded-control bg-surface border border-line flex items-center justify-center text-caption text-fg-3">
              Generating QR...
            </div>
          )}
        </div>

        {/* Copyable URL */}
        <div className="px-3 py-2 rounded-control bg-sunken border border-line font-mono text-caption text-fg-2 truncate select-all">
          {fullUrl}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-line">
        <Button
          type="button"
          variant={isCopied ? "primary" : "secondary"}
          size="sm"
          onClick={() => onCopy(entry.id, fullUrl, entry.title)}
          className="flex-1"
        >
          {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {isCopied ? "Copied" : "Copy Link"}
        </Button>

        <a
          href={entry.path}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClasses({ variant: "secondary", size: "sm" })}
          aria-label={`Open ${entry.title}`}
        >
          <ExternalLink className="w-3.5 h-3.5" />
          Open
        </a>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={handlePrintPoster}
          disabled={!qrSvg}
          aria-label={`Print ${entry.title} QR`}
        >
          <Printer className="w-3.5 h-3.5" />
          Print
        </Button>

        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClasses({ variant: "ghost", size: "sm" })}
            aria-label={`Share ${entry.title} on WhatsApp`}
          >
            <MessageCircle className="w-3.5 h-3.5 text-ok" />
            WhatsApp
          </a>
        )}
      </div>
    </section>
  );
}

export default function LibraryLinksAndQrsPage() {
  const { branches, currentBranchId, tenantMeta, modules, showToast } = useStudySpace();

  const activeBranches = useMemo(
    () => branches.filter((b) => b.isActive !== false),
    [branches]
  );

  const defaultBranchId =
    (currentBranchId &&
    currentBranchId !== "ALL" &&
    activeBranches.some((b) => b.id === currentBranchId)
      ? currentBranchId
      : activeBranches.find((b) => b.isDefault)?.id || activeBranches[0]?.id) || "";

  const [selectedBranchId, setSelectedBranchId] = useState(defaultBranchId);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showGateQrModal, setShowGateQrModal] = useState(false);

  useEffect(() => {
    if (defaultBranchId && !activeBranches.some((b) => b.id === selectedBranchId)) {
      setSelectedBranchId(defaultBranchId);
    }
  }, [defaultBranchId, activeBranches, selectedBranchId]);

  const branch =
    activeBranches.find((b) => b.id === selectedBranchId) || activeBranches[0];
  const branchSlug = (branch?.slug || branch?.code || tenantMeta?.code || "main")
    .trim()
    .toLowerCase();
  const libraryName = tenantMeta?.name || branch?.name || "Study Library";
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const publicStatusBadge = (() => {
    if (modules?.publicPage === false) {
      return { label: "Website Off", variant: "neutral" as const };
    }
    if (branch?.publicStatus === "PUBLISHED") {
      return { label: "Live", variant: "active" as const };
    }
    if (branch?.publicStatus === "PAUSED") {
      return { label: "Paused", variant: "expiring" as const };
    }
    return { label: "Draft", variant: "neutral" as const };
  })();

  const entries: LibraryLinkEntry[] = useMemo(() => {
    const list: LibraryLinkEntry[] = [
      {
        id: "self-join",
        title: "Self-Enrollment Form",
        description: "Students choose a plan, shift, seat, and submit KYC directly.",
        path: `/b/${encodeURIComponent(branchSlug)}/join`,
        icon: QrCode,
        badge: publicStatusBadge,
        shareText: `Complete your enrollment and choose your seat at ${libraryName}:`,
      },
      {
        id: "enquiry-form",
        title: "Walk-In Enquiry Form",
        description: "Capture walk-in visitor enquiries directly into Enquiries.",
        path: `/b/${encodeURIComponent(branchSlug)}/enquire`,
        icon: UserPlus,
        badge: publicStatusBadge,
        shareText: `Share your details to enquire about seats & plans at ${libraryName}:`,
      },
      {
        id: "branch-website",
        title: "Branch Public Website",
        description: "Public landing page with photos, timings, fee plans, and availability.",
        path: `/b/${encodeURIComponent(branchSlug)}`,
        icon: Globe,
        badge: publicStatusBadge,
        shareText: `Explore plans, facilities, and seat availability at ${libraryName}:`,
      },
    ];

    if (tenantMeta?.code) {
      list.push({
        id: "library-directory",
        title: "All Branches Directory",
        description: "Single showcase page listing all active branches of your library.",
        path: `/c/${encodeURIComponent(tenantMeta.code.toLowerCase())}`,
        icon: Building2,
        shareText: `View all branches of ${libraryName}:`,
      });
    }

    list.push({
      id: "student-portal",
      title: "Student App Login",
      description: "Student portal for QR check-in, fee receipts, notices, and seat requests.",
      path: "/student/login",
      icon: Smartphone,
      shareText: `Sign in to your ${libraryName} Student Portal:`,
    });

    return list;
  }, [branchSlug, libraryName, publicStatusBadge, tenantMeta?.code]);

  const handleCopy = async (id: string, url: string, label: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      showToast(`${label} link copied.`, "success");
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2000);
    } catch {
      showToast("Copy failed. Please copy the link manually.", "error");
    }
  };

  return (
    <div className="space-y-5 lg:space-y-6">
      <PageHeader
        title="QRs & Links"
        subtitle="All shareable library links, student portals, and printable QR posters in one place."
        actions={
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto min-w-0">
            {activeBranches.length > 1 && (
              <div className="w-full sm:w-auto min-w-0 max-w-full">
                <SelectDropdown
                  aria-label="Branch for links and QRs"
                  variant="compact"
                  fullWidth
                  value={branch?.id || ""}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
                  options={activeBranches.map((b) => ({
                    value: b.id,
                    label: `${b.name} (${b.code})`,
                  }))}
                />
              </div>
            )}
            <Link
              href="/public-page"
              className={buttonClasses({ variant: "secondary", size: "sm", className: "shrink-0" })}
            >
              <Globe className="w-3.5 h-3.5" />
              Edit Website
            </Link>
          </div>
        }
      />

      {/* Live Gate Check-In QR Terminal Banner Card */}
      <section className="bg-surface rounded-card border border-line p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-tile bg-accent-soft text-accent flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-row font-semibold text-fg">
                Gate Check-In QR Terminal
              </h2>
              <Badge variant="active">Rotating QR</Badge>
            </div>
            <p className="text-caption text-fg-3 mt-0.5">
              Live anti-replay QR for the library entrance desk. Students scan from their Student App to mark attendance.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => setShowGateQrModal(true)}
          >
            <QrCode className="w-4 h-4" />
            Open Gate QR
          </Button>
          <Link
            href="/attendance"
            className={buttonClasses({ variant: "secondary", size: "md" })}
          >
            Gate Check-In
          </Link>
        </div>
      </section>

      {/* Public & Portal Links + QRs Grid */}
      <div
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        data-testid="library-qr-links-grid"
      >
        {entries.map((entry) => (
          <QrLinkCard
            key={entry.id}
            entry={entry}
            origin={origin}
            libraryName={libraryName}
            branchName={branch?.name}
            copiedId={copiedId}
            onCopy={handleCopy}
          />
        ))}
      </div>

      <QrTerminalModal
        isOpen={showGateQrModal}
        onClose={() => setShowGateQrModal(false)}
      />
    </div>
  );
}
