import React from "react";

export interface WhatsAppPreviewProps {
  libraryName: string;
  studentName: string;
  amountText: string;
  paidTillText: string;
  receiptNo: string;
  nextStep?: string;
  className?: string;
}

/**
 * Directive Section 7.6 & 8.3 WhatsApp Receipt Preview:
 * `ok-bg` message bubble, 14px radius with sharp tail corner on the left,
 * reflecting live values from the payment form.
 */
export function WhatsAppPreview({
  libraryName,
  studentName,
  amountText,
  paidTillText,
  receiptNo,
  nextStep = "Show this receipt at the desk if needed.",
  className = "",
}: WhatsAppPreviewProps) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <p className="text-overline uppercase tracking-[0.07em] font-bold text-ink-3">
        Student message preview
      </p>
      <div className="rounded-tile rounded-bl-seat-sm bg-ok-bg border border-line p-3.5 text-ink space-y-1.5">
        <p className="text-row font-semibold text-ink">{libraryName}</p>
        <p className="text-secondary text-ink-2">
          Received <span className="font-semibold text-ink tabular-nums">{amountText}</span> from{" "}
          <span className="font-semibold text-ink">{studentName || "Student"}</span>.
        </p>
        <p className="text-secondary text-ink-2 tabular-nums">
          Paid till {paidTillText} — Receipt{" "}
          <span className="font-mono font-semibold text-ink">{receiptNo}</span>
        </p>
        <p className="text-secondary text-ok font-medium">{nextStep}</p>
      </div>
    </div>
  );
}
