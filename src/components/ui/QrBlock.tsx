"use client";

import React, { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "./Button";

export interface QrBlockProps {
  qrSvg?: string | null;
  payeeName: string;
  amountText?: string;
  upiId?: string;
  onCopyUpi?: () => void;
  className?: string;
}

/**
 * Directive Section 7.5 QR Block:
 * White square (`p-2` 8px quiet zone, 4px radius) even in dark mode,
 * payee name & amount below in `ink`, UPI id text + Copy button.
 */
export function QrBlock({
  qrSvg,
  payeeName,
  amountText,
  upiId,
  onCopyUpi,
  className = "",
}: QrBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!upiId) return;
    try {
      await navigator.clipboard?.writeText(upiId);
      setCopied(true);
      onCopyUpi?.();
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure cleanly
    }
  };

  return (
    <div
      className={`rounded-card border border-line bg-surface p-4 flex flex-col items-center text-center gap-3 ${className}`}
    >
      {qrSvg && (
        <div
          aria-label={`Payment QR for ${payeeName}`}
          className="bg-white p-2 rounded-seat-sm border border-line w-44 h-44 flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
          dangerouslySetInnerHTML={{ __html: qrSvg }}
        />
      )}

      <div className="space-y-0.5">
        <p className="text-row font-semibold text-ink">{payeeName}</p>
        {amountText && (
          <p className="font-display text-price font-bold text-ink tabular-nums">
            {amountText}
          </p>
        )}
      </div>

      {upiId && (
        <div className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-control bg-sunken">
          <span className="font-mono text-secondary text-ink truncate">
            {upiId}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            icon={copied ? Check : Copy}
            onClick={() => void handleCopy()}
            className="!min-h-9 shrink-0"
          >
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      )}
    </div>
  );
}
