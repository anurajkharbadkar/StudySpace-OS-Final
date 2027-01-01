"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, Copy, ExternalLink, Printer, Upload } from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import { Button, buttonClasses } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { renderQrSvg } from "@/lib/domain/qr-svg";
import type { Branch } from "@/types";

export function EnquiryShareDrawer({
  isOpen,
  onClose,
  branches,
  defaultBranchId,
}: {
  isOpen: boolean;
  onClose: () => void;
  branches: Branch[];
  defaultBranchId?: string | null;
}) {
  const [selectedCode, setSelectedCode] = useState("");
  const [sourceTag, setSourceTag] = useState("Website / QR");
  const [campaignTag, setCampaignTag] = useState("desk-poster");
  const [qrSvg, setQrSvg] = useState("");
  const [copied, setCopied] = useState(false);

  const activeBranches = useMemo(
    () => branches.filter((b) => b.isActive !== false),
    [branches]
  );

  useEffect(() => {
    if (!selectedCode && activeBranches.length > 0) {
      const def =
        activeBranches.find((b) => b.id === defaultBranchId) ||
        activeBranches.find((b) => b.isDefault) ||
        activeBranches[0];
      if (def) setSelectedCode(def.slug || def.code);
    }
  }, [activeBranches, defaultBranchId, selectedCode]);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  const shareUrl = useMemo(() => {
    if (!selectedCode) return "";
    const qs = new URLSearchParams();
    if (sourceTag.trim()) qs.set("source", sourceTag.trim());
    if (campaignTag.trim()) qs.set("campaign", campaignTag.trim());
    return `${origin}/enquire/${encodeURIComponent(selectedCode)}?${qs.toString()}`;
  }, [origin, selectedCode, sourceTag, campaignTag]);

  useEffect(() => {
    if (!isOpen || !shareUrl) return;
    renderQrSvg(shareUrl, { width: 200, margin: 1 })
      .then(setQrSvg)
      .catch(() => setQrSvg(""));
  }, [isOpen, shareUrl]);

  const handleCopy = async () => {
    if (!shareUrl) return;
    await navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Public Enquiry Link & QR Poster"
      subtitle="Share on Instagram bio, Google Business, WhatsApp, or print for reception."
      width="max-w-[480px]"
      mobileMode="sheet"
    >
      <div className="space-y-4 text-sm">
        <div>
          <label className="block text-caption font-medium text-fg mb-1.5">Branch</label>
          <SelectDropdown
            className="w-full"
            value={selectedCode}
            onChange={(e) => setSelectedCode(e.target.value)}
            options={activeBranches.map((b) => ({
              value: b.code,
              label: `${b.name} (${b.code})`,
            }))}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-caption font-medium text-fg mb-1.5">Default Source</label>
            <input
              type="text"
              value={sourceTag}
              onChange={(e) => setSourceTag(e.target.value)}
              className="w-full min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm"
            />
          </div>
          <div>
            <label className="block text-caption font-medium text-fg mb-1.5">Campaign Tag</label>
            <input
              type="text"
              placeholder="e.g. gate-banner"
              value={campaignTag}
              onChange={(e) => setCampaignTag(e.target.value)}
              className="w-full min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm"
            />
          </div>
        </div>

        {shareUrl && (
          <div className="p-3 rounded-control bg-sunken border border-line space-y-2">
            <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
              Shareable Enquiry URL
            </p>
            <p className="text-caption font-mono text-fg break-all">{shareUrl}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button variant="secondary" size="sm" onClick={() => void handleCopy()}>
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Copied" : "Copy Link"}</span>
              </Button>
              <a
                href={shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClasses({ variant: "secondary", size: "sm" })}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Form</span>
              </a>
            </div>
          </div>
        )}

        {qrSvg && (
          <div className="p-5 rounded-card border border-line bg-surface text-center space-y-3">
            <p className="font-semibold text-fg">Scan to Enquire &amp; Book Desk Visit</p>
            <div
              className="inline-block p-3 rounded-control bg-page border border-line"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            <div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Poster</span>
              </Button>
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}

export function BulkImportLeadsDrawer({
  isOpen,
  onClose,
  branchId,
  onImported,
}: {
  isOpen: boolean;
  onClose: () => void;
  branchId?: string | null;
  onImported: (createdCount: number) => void;
}) {
  const [csvText, setCsvText] = useState(
    "Aarav Joshi,9876543210,Justdial / Google,UPSC,Morning preference\nSneha Nair,9822001122,Walk-in,NEET,Needs quiet window desk"
  );
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    createdCount: number;
    skippedDuplicate: number;
    errorCount: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleImport = async () => {
    setError(null);
    setResult(null);
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setError("Paste at least one CSV line.");
      return;
    }

    const rows = lines
      .filter((line, idx) => !(idx === 0 && /phone|mobile/i.test(line) && /name/i.test(line)))
      .map((line) => {
        const parts = line.split(",").map((p) => p.trim());
        return {
          fullName: parts[0] || "",
          phone: parts[1] || "",
          source: parts[2] || "CSV Import",
          examGoal: parts[3] || "",
          notes: parts.slice(4).join(", "),
        };
      });

    setBusy(true);
    try {
      const res = await fetch("/api/student-leads/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rows,
          ...(branchId && branchId !== "ALL" ? { branchId } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setError(data.error || "Import failed.");
        return;
      }
      setResult({
        createdCount: data.createdCount || 0,
        skippedDuplicate: data.skippedDuplicate || 0,
        errorCount: data.errorCount || 0,
      });
      onImported(data.createdCount || 0);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Bulk CSV Enquiry Import"
      subtitle="Format per line: Name, Mobile, Source, Exam Goal, Notes"
      width="max-w-[480px]"
      mobileMode="sheet"
    >
      <div className="space-y-4 text-sm">
        {error && (
          <div className="p-3 rounded-control bg-bad-bg text-bad text-caption font-medium">
            {error}
          </div>
        )}
        {result && (
          <div className="p-3 rounded-control bg-ok-bg text-ok text-caption font-medium">
            Imported {result.createdCount} enquiries ({result.skippedDuplicate} duplicates skipped, {result.errorCount} invalid rows).
          </div>
        )}
        <textarea
          rows={8}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          className="w-full px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm font-mono"
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button disabled={busy} onClick={() => void handleImport()}>
            <Upload className="w-4 h-4" />
            <span>{busy ? "Importing..." : "Import Enquiries"}</span>
          </Button>
        </div>
      </div>
    </Drawer>
  );
}
