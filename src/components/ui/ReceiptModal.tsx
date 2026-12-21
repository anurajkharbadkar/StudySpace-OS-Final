"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Printer, X, CheckCircle2, MessageCircle, User } from "lucide-react";
import { PaymentTransaction } from "@/types";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { formatShortDateTime } from "@/lib/domain/formatters";
import { buildReceiptWhatsAppLink } from "@/lib/whatsapp";
import { useOptionalStudySpace } from "@/context/StudySpaceContext";
import { renderQrSvg } from "@/lib/domain/qr-svg";
import { buttonClasses } from "./Button";

interface ReceiptModalProps {
  receipt: PaymentTransaction | null;
  onClose: () => void;
}

export function ReceiptModal({ receipt, onClose }: ReceiptModalProps) {
  const studySpace = useOptionalStudySpace();
  const students = studySpace?.students ?? [];
  const seats = studySpace?.seats ?? [];
  const currentTenantId = studySpace?.currentTenantId ?? "";
  const tenantMeta = studySpace?.tenantMeta ?? null;
  const [verifyQrSvg, setVerifyQrSvg] = useState<string>("");

  useEffect(() => {
    let active = true;
    if (!receipt) {
      Promise.resolve().then(() => {
        if (active) setVerifyQrSvg("");
      });
      return () => {
        active = false;
      };
    }
    const payload = `RECEIPT:${receipt.receiptNo}|AMT:${receipt.amount}|DATE:${receipt.date}`;
    renderQrSvg(payload, { width: 88, margin: 1 })
      .then((svg) => {
        if (active) setVerifyQrSvg(svg);
      })
      .catch(() => {
        if (active) setVerifyQrSvg("");
      });
    return () => {
      active = false;
    };
  }, [receipt]);

  useEffect(() => {
    if (!receipt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [receipt, onClose]);

  if (!receipt) return null;

  const matchedStudent = students.find((s) => s.id === receipt.studentId);
  const matchedSeat = seats.find(
    (s) =>
      s.seatCode === receipt.seatCode ||
      s.id === matchedStudent?.activeMembership?.seatId
  );
  const libraryName =
    tenantMeta?.name ||
    (currentTenantId === "tenant-zenith"
      ? "Zenith Reading Hall"
      : "Study Library");

  const amountPaise =
    receipt.amountPaise !== undefined
      ? receipt.amountPaise
      : rupeesToPaise(receipt.amount);
  const balanceDuePaise =
    receipt.balanceRemainingPaise !== undefined
      ? receipt.balanceRemainingPaise
      : rupeesToPaise(receipt.balanceRemaining);

  const whatsappUrl = buildReceiptWhatsAppLink({
    phone: receipt.studentPhone || matchedStudent?.phone || "",
    studentName: receipt.studentName,
    libraryName,
    receiptNo: receipt.receiptNo,
    seatCode: receipt.seatCode,
    floor: matchedSeat?.floor,
    shiftName: matchedStudent?.activeMembership?.shiftName || receipt.planName,
    amountPaise,
    balanceDuePaise,
    validUntil: matchedStudent?.activeMembership?.endDate,
  });

  const handlePrint = () => {
    window.print();
  };

  const handleSendWhatsApp = () => {
    if (!whatsappUrl) return;
    window.open(whatsappUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-navy/50 backdrop-blur-xs no-print transition-opacity"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Receipt ${receipt.receiptNo}`}
        className="relative bg-surface text-fg rounded-container max-w-[480px] w-full max-h-[88dvh] overflow-y-auto elevation-2 border border-line z-10 print:bg-white print:text-black"
      >
        {/* Top banner */}
        <div className="bg-navy text-white px-5 py-3.5 flex items-center justify-between no-print">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-brand" strokeWidth={1.75} />
            <span className="font-semibold text-sm">
              Payment recorded and verified
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 inline-flex items-center justify-center rounded-control text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Printable Receipt Body */}
        <div className="p-6 bg-surface text-fg print:bg-white print:text-black print:p-0">
          <div className="text-center pb-4 border-b border-dashed border-line-strong">
            <h1 className="text-xl font-semibold tracking-tight text-fg print:text-black">
              {libraryName}
            </h1>
            <p className="text-caption text-fg-3 mt-0.5">
              Official Payment Receipt
            </p>
          </div>

          <div className="py-3 border-b border-dashed border-line-strong text-caption flex justify-between">
            <div>
              <p className="text-fg-3">Receipt no</p>
              <p className="font-mono font-semibold text-fg print:text-black">
                {receipt.receiptNo}
              </p>
            </div>
            <div className="text-right">
              <p className="text-fg-3">Date &amp; time</p>
              <p className="tabular-nums font-medium text-fg-2">
                {formatShortDateTime(receipt.date)}
              </p>
            </div>
          </div>

          <div className="py-3 border-b border-dashed border-line-strong text-caption space-y-1.5">
            <div className="flex justify-between">
              <span className="text-fg-3">Member</span>
              <span className="font-semibold text-fg print:text-black">
                {receipt.studentName}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-fg-3">Mobile</span>
              <span className="tabular-nums text-fg-2">
                {receipt.studentPhone}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-fg-3">Seat</span>
              <span className="font-mono font-semibold text-fg bg-sunken px-2 py-0.5 rounded-tag">
                Seat {receipt.seatCode}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-fg-3">Plan</span>
              <span className="font-medium text-fg-2">
                {receipt.planName}
              </span>
            </div>
          </div>

          <div className="py-3 border-b border-dashed border-line-strong text-caption space-y-1.5">
            <div className="flex justify-between items-baseline text-sm pt-1">
              <span className="font-semibold text-fg print:text-black">Amount paid</span>
              <span className="tabular-nums font-semibold text-base text-fg print:text-black">
                {formatPaise(amountPaise)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-fg-3">Payment mode</span>
              <span className="font-semibold text-fg-2">
                {receipt.method}
              </span>
            </div>
            {receipt.refId && (
              <div className="flex justify-between text-caption">
                <span className="text-fg-3">Reference</span>
                <span className="font-mono text-fg-2">
                  {receipt.refId}
                </span>
              </div>
            )}
            <div className="flex justify-between pt-1 font-medium">
              <span className="text-fg-3">Balance due</span>
              <span
                className={`tabular-nums font-semibold ${
                  balanceDuePaise > 0 ? "text-bad" : "text-ok"
                }`}
              >
                {formatPaise(balanceDuePaise)}
              </span>
            </div>
          </div>

          <div className="pt-4 text-caption text-fg-3 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <ul className="list-disc pl-5 space-y-1 text-left text-overline leading-4">
                <li>
                  Dedicated seat reserved strictly for the valid plan period.
                </li>
                <li>
                  Keep silence in study zones. Keep mobile phones on silent.
                </li>
                <li>Fees once paid are non-refundable and non-transferable.</li>
              </ul>
              {verifyQrSvg && (
                <div
                  title={`Verify receipt ${receipt.receiptNo}`}
                  className="w-16 h-16 shrink-0 rounded-tag border border-line p-0.5 bg-white [&>svg]:w-full [&>svg]:h-full"
                  dangerouslySetInnerHTML={{ __html: verifyQrSvg }}
                />
              )}
            </div>
            <p className="pt-1 text-caption text-fg-3 text-center">
              Thank you for studying at {libraryName}.
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="p-4 bg-surface border-t border-line flex flex-wrap gap-2 no-print">
          <button
            type="button"
            onClick={handleSendWhatsApp}
            disabled={!whatsappUrl}
            title={
              whatsappUrl
                ? "Send receipt via WhatsApp"
                : "Valid mobile number required for WhatsApp"
            }
            className={buttonClasses({
              variant: "secondary",
              size: "md",
              className: "flex-1",
            })}
          >
            <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>Send via WhatsApp</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className={buttonClasses({
              variant: "primary",
              size: "md",
              className: "flex-1",
            })}
          >
            <Printer className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>Print 80mm Receipt</span>
          </button>
          {receipt.studentId && (
            <Link
              href={`/students/${encodeURIComponent(receipt.studentId)}`}
              onClick={onClose}
              className={buttonClasses({ variant: "secondary", size: "md" })}
            >
              <User className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>Profile</span>
            </Link>
          )}
          <button
            type="button"
            onClick={onClose}
            className={buttonClasses({ variant: "ghost", size: "md" })}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
