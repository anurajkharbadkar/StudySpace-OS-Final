"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  MessageCircle,
  Printer,
  QrCode,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { PageHeader } from "@/components/ui/PageHeader";
import { QrTerminalModal } from "@/components/attendance/QrTerminalModal";
import { renderQrSvg } from "@/lib/domain/qr-svg";
import {
  openAllQrPostersPrintWindow,
  openQrPosterPrintWindow,
  QR_PRINT_FORMAT_OPTIONS,
  type QrPosterItem,
  type QrPrintFormat,
} from "@/lib/domain/qr-poster-print";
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

function QrLinkCard({
  entry,
  origin,
  libraryName,
  branchName,
  qrSvg,
  printFormat,
  copiedId,
  onCopy,
}: {
  entry: LibraryLinkEntry;
  origin: string;
  libraryName: string;
  branchName?: string;
  qrSvg: string;
  printFormat: QrPrintFormat;
  copiedId: string | null;
  onCopy: (id: string, url: string, label: string) => void;
}) {
  const Icon = entry.icon;
  const fullUrl = origin ? `${origin}${entry.path}` : entry.path;

  const handlePrintPoster = () => {
    openQrPosterPrintWindow({
      title: entry.title,
      description: entry.description,
      libraryName,
      branchName,
      qrSvg,
      footerLabel: fullUrl,
      badgeLabel: entry.badge?.label,
      format: printFormat,
    });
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
  const {
    branches,
    currentBranchId,
    currentTenantId,
    currentRole,
    sessionUser,
    tenantMeta,
    modules,
    showToast,
  } = useStudySpace();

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
  const [printFormat, setPrintFormat] = useState<QrPrintFormat>("a4-poster");
  const [qrSvgById, setQrSvgById] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showGateQrModal, setShowGateQrModal] = useState(false);
  const [gatePosterToken, setGatePosterToken] = useState<string>("");
  const [gatePosterSvg, setGatePosterSvg] = useState<string>("");
  const [loadingGatePoster, setLoadingGatePoster] = useState<boolean>(false);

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
  const attendanceEnabled = modules?.attendance !== false;

  useEffect(() => {
    if (!attendanceEnabled) {
      setGatePosterSvg("");
      return;
    }
    let active = true;
    setLoadingGatePoster(true);
    const qs = new URLSearchParams({ poster: "static" });
    if (branch?.id) qs.set("branchId", branch.id);
    const headers: Record<string, string> = {};
    if (!sessionUser?.authenticatedByCookie) {
      if (currentTenantId) headers["x-tenant-id"] = currentTenantId;
      headers["x-user-role"] = currentRole;
      if (sessionUser?.id) headers["x-user-id"] = sessionUser.id;
    }
    fetch(`/api/attendance/qr-token?${qs.toString()}`, { headers })
      .then((res) => (res.ok ? res.json() : null))
      .then(async (data) => {
        if (!active || !data?.posterToken) return;
        const tokenStr = String(data.posterToken);
        const svg = await renderQrSvg(tokenStr, {
          width: 164,
          margin: 1,
          errorCorrectionLevel: "M",
        });
        if (active) {
          setGatePosterToken(tokenStr);
          setGatePosterSvg(svg);
        }
      })
      .catch(() => {
        if (active) setGatePosterSvg("");
      })
      .finally(() => {
        if (active) setLoadingGatePoster(false);
      });
    return () => {
      active = false;
    };
  }, [
    attendanceEnabled,
    branch?.id,
    currentRole,
    currentTenantId,
    sessionUser?.authenticatedByCookie,
    sessionUser?.id,
  ]);

  const publicStatusBadge = useMemo(() => {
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
  }, [branch?.publicStatus, modules?.publicPage]);

  const entries: LibraryLinkEntry[] = useMemo(() => {
    return [
      {
        id: "self-join",
        title: "Self-Enrollment Form",
        description: "Members choose a plan, shift, seat, and submit KYC directly.",
        path: `/b/${encodeURIComponent(branchSlug)}/join`,
        icon: QrCode,
        badge: publicStatusBadge,
        shareText: `Complete your enrollment and choose your seat at ${libraryName}:`,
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
      {
        id: "student-portal",
        title: "Member App Login",
        description: "Member portal for QR check-in, fee receipts, notices, and seat requests.",
        path: "/student/login",
        icon: Smartphone,
        shareText: `Sign in to your ${libraryName} Member Portal:`,
      },
    ];
  }, [branchSlug, libraryName, publicStatusBadge]);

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

  useEffect(() => {
    let active = true;
    Promise.all(
      entries.map(async (entry) => {
        const fullUrl = origin ? `${origin}${entry.path}` : entry.path;
        try {
          const svg = await renderQrSvg(fullUrl, { width: 164, margin: 1 });
          return [entry.id, svg] as const;
        } catch {
          return [entry.id, ""] as const;
        }
      })
    ).then((pairs) => {
      if (!active) return;
      const next: Record<string, string> = {};
      for (const [id, svg] of pairs) {
        next[id] = svg;
      }
      setQrSvgById(next);
    });
    return () => {
      active = false;
    };
  }, [entries, origin]);

  const allPrintableItems: QrPosterItem[] = useMemo(() => {
    const items: QrPosterItem[] = entries
      .filter((entry) => Boolean(qrSvgById[entry.id]))
      .map((entry) => ({
        title: entry.title,
        description: entry.description,
        qrSvg: qrSvgById[entry.id] || "",
        footerLabel: origin ? `${origin}${entry.path}` : entry.path,
        badgeLabel: entry.badge?.label,
        scanHint: "Scan with phone camera",
      }));
    if (attendanceEnabled && gatePosterSvg) {
      items.push({
        title: "Gate Check-In QR Poster",
        description:
          "Fixed entrance QR poster scanned by members from the Member App.",
        qrSvg: gatePosterSvg,
        footerLabel: "Permanent Branch Gate Check-In Poster",
        badgeLabel: "Fixed",
        scanHint: "Scan from Member App",
      });
    }
    return items;
  }, [attendanceEnabled, entries, gatePosterSvg, origin, qrSvgById]);

  const handlePrintAll = () => {
    openAllQrPostersPrintWindow({
      libraryName,
      branchName: branch?.name,
      items: allPrintableItems,
    });
  };

  return (
    <div className="space-y-5 lg:space-y-6">
      <PageHeader
        title="QRs & Links"
        subtitle="All shareable library links, member portals, and printable QR posters in one place."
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
            <div className="w-auto min-w-0">
              <SelectDropdown
                aria-label="QR print format"
                variant="compact"
                value={printFormat}
                onChange={(e) => setPrintFormat(e.target.value as QrPrintFormat)}
                options={QR_PRINT_FORMAT_OPTIONS}
              />
            </div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={allPrintableItems.length === 0}
              onClick={handlePrintAll}
              className="shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              Print All (1 Page)
            </Button>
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
            qrSvg={qrSvgById[entry.id] || ""}
            printFormat={printFormat}
            copiedId={copiedId}
            onCopy={handleCopy}
          />
        ))}

        {attendanceEnabled && (
          <section className="bg-surface rounded-card border border-line p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-tile bg-accent-soft text-accent flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-row font-semibold text-fg leading-snug">
                      Gate Check-In QR Poster
                    </h2>
                    <p className="text-caption text-fg-3 mt-0.5 leading-snug">
                      Fixed entrance QR poster scanned by members from the Member App.
                    </p>
                  </div>
                </div>
                <Badge variant="active">Fixed</Badge>
              </div>

              <div className="flex items-center justify-center py-3 px-4 rounded-control bg-sunken border border-line">
                {gatePosterSvg ? (
                  <div
                    className="w-40 h-40 bg-white p-2 rounded-control border border-line [&>svg]:w-full [&>svg]:h-full"
                    dangerouslySetInnerHTML={{ __html: gatePosterSvg }}
                    aria-label="Gate Check-In QR Poster code"
                  />
                ) : (
                  <div className="w-40 h-40 rounded-control bg-surface border border-line flex items-center justify-center text-caption text-fg-3">
                    {loadingGatePoster ? "Generating QR..." : "Unavailable"}
                  </div>
                )}
              </div>

              <div className="px-3 py-2 rounded-control bg-sunken border border-line font-mono text-caption text-fg-2 truncate select-all">
                {gatePosterToken || "Permanent Branch Gate Poster"}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-line">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!gatePosterSvg}
                onClick={() =>
                  openQrPosterPrintWindow({
                    title: "Gate Check-In QR Poster",
                    description:
                      "Scan this QR from your StudySpace Member App to mark arrival or exit at the library gate.",
                    libraryName,
                    branchName: branch?.name,
                    qrSvg: gatePosterSvg,
                    footerLabel: "Permanent Branch Gate Check-In Poster",
                    badgeLabel: "Fixed",
                    scanHint: "Scan from Member App",
                    format: printFormat,
                  })
                }
                className="flex-1"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShowGateQrModal(true)}
              >
                <QrCode className="w-3.5 h-3.5" />
                Live 15s
              </Button>

              <Link
                href="/attendance"
                className={buttonClasses({ variant: "secondary", size: "sm" })}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open
              </Link>
            </div>
          </section>
        )}
      </div>

      <QrTerminalModal
        isOpen={showGateQrModal}
        onClose={() => setShowGateQrModal(false)}
      />
    </div>
  );
}
