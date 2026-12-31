"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  IdCard,
  MessageCircle,
  Printer,
  User,
  X,
} from "lucide-react";
import { PaymentTransaction } from "@/types";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { formatShortDateTime } from "@/lib/domain/formatters";
import { LIBRARY_SAC_CODE, computeGstBreakupPaise } from "@/lib/domain/gst-invoice";
import { buildReceiptWhatsAppLink } from "@/lib/whatsapp";
import { useOptionalStudySpace } from "@/context/StudySpaceContext";
import { renderQrSvg } from "@/lib/domain/qr-svg";
import { resolveStudentDigitalIdCard } from "@/lib/domain/digital-id-card";
import { DigitalIdCardModal } from "@/components/students/DigitalIdCard";
import { Button, buttonClasses } from "./Button";

interface ReceiptModalProps {
  receipt: PaymentTransaction | null;
  onClose: () => void;
}

/**
 * Responsive Payment Receipt surface:
 * - Mobile (< 640px): dedicated full-screen PhonePe-style payment receipt view with centered
 *   success hero, 3-tile quick actions, structured slip, and pinned bottom Done CTA.
 * - Desktop / Tablet (sm+): clean right-side Drawer keeping the underlying ledger visible.
 */
export function ReceiptModal({ receipt, onClose }: ReceiptModalProps) {
  const studySpace = useOptionalStudySpace();
  const students = studySpace?.students ?? [];
  const seats = studySpace?.seats ?? [];
  const branches = studySpace?.branches ?? [];
  const currentTenantId = studySpace?.currentTenantId ?? "";
  const tenantMeta = studySpace?.tenantMeta ?? null;
  const [verifyQrSvg, setVerifyQrSvg] = useState<string>("");
  const [showIdCard, setShowIdCard] = useState(false);

  useEffect(() => {
    setShowIdCard(false);
  }, [receipt?.id]);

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
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !showIdCard) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [receipt, onClose, showIdCard]);

  if (!receipt) return null;

  const matchedStudent = students.find((s) => s.id === receipt.studentId);
  const matchedSeat = seats.find(
    (s) =>
      s.seatCode === receipt.seatCode ||
      s.id === matchedStudent?.activeMembership?.seatId
  );
  const matchedBranch =
    branches.find((b) => b.id === matchedStudent?.branchId) ||
    branches.find((b) => b.id === matchedSeat?.branchId) ||
    branches.find((b) => b.isDefault) ||
    branches[0];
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
  const gstBreakup =
    matchedBranch?.gstin &&
    amountPaise > 0 &&
    receipt.transactionType !== "REFUND"
      ? computeGstBreakupPaise({
          grossTotalPaise: amountPaise,
          gstin: matchedBranch.gstin,
          sacCode: LIBRARY_SAC_CODE,
        })
      : null;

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

  const actionTileClass =
    "!h-auto !min-h-14 !py-2.5 !px-2 !rounded-control !flex-col !gap-1.5 w-full";

  const digitalIdCard = matchedStudent
    ? resolveStudentDigitalIdCard({
        student: matchedStudent,
        libraryName,
        libraryLogoUrl: tenantMeta?.logoUrl,
      })
    : receipt.studentId
      ? resolveStudentDigitalIdCard({
          student: {
            id: receipt.studentId,
            tenantId: currentTenantId || undefined,
            studentCode: receipt.studentId,
            fullName: receipt.studentName,
            joinDate: receipt.date.slice(0, 10),
            status: "ACTIVE",
            activeMembership: {
              id: `mem-${receipt.id}`,
              planId: receipt.planName,
              planName: receipt.planName,
              shiftId: "",
              shiftName: receipt.planName,
              seatId: receipt.seatCode,
              seatCode: receipt.seatCode,
              startDate: receipt.date.slice(0, 10),
              endDate: "",
              fee: receipt.amount,
              paidAmount: receipt.amount,
              balanceDue: receipt.balanceRemaining,
              status: "ACTIVE",
            },
          },
          libraryName,
          libraryLogoUrl: tenantMeta?.logoUrl,
        })
      : null;

  return (
    <div className="fixed inset-0 z-50 print:static print:inset-auto">
      {/* Backdrop Scrim (Desktop & Tablet drawer only; full-screen page on mobile) */}
      <div
        onClick={onClose}
        className="hidden sm:block fixed inset-0 bg-night/50 backdrop-blur-xs no-print transition-opacity"
      />

      {/* Full-Screen Receipt Page on Mobile | Right Side Drawer on Desktop */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Receipt ${receipt.receiptNo}`}
        className="fixed inset-0 sm:inset-y-0 sm:left-auto sm:right-0 sm:w-full sm:max-w-[460px] bg-page sm:bg-surface text-ink sm:border-l sm:border-line sm:shadow-lift z-10 flex flex-col overflow-hidden print:static print:inset-auto print:w-full print:max-w-none print:bg-white print:text-black print:border-0 print:shadow-none"
      >
        {/* Top Navigation Bar */}
        <div className="h-14 px-3.5 sm:px-5 bg-surface border-b border-line flex items-center justify-between gap-2 shrink-0 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Close"
              className="sm:hidden -ml-1.5 !border-0 !bg-transparent !text-ink hover:!bg-sunken shrink-0"
            >
              <ArrowLeft className="w-5 h-5" strokeWidth={1.75} />
            </Button>
            <span className="hidden sm:inline-flex w-7 h-7 rounded-full bg-ok-bg border border-ok/20 items-center justify-center text-ok shrink-0">
              <CheckCircle2 className="w-4 h-4" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <p className="text-row font-semibold text-fg truncate leading-tight">
                Payment Receipt
              </p>
              <p className="hidden sm:block font-mono text-overline text-fg-3 truncate">
                {receipt.receiptNo}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="sm:hidden font-mono text-caption text-fg-3">
              {receipt.receiptNo}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Close drawer"
              className="hidden sm:inline-flex !border-0 !bg-transparent !text-fg-2 hover:!text-fg hover:!bg-sunken shrink-0"
            >
              <X className="w-5 h-5" strokeWidth={1.75} />
            </Button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:p-5 space-y-4 print:overflow-visible print:p-0">
          {/* PhonePe-style Hero Confirmation & Quick Actions */}
          <div className="bg-surface border border-line rounded-card p-4 sm:p-5 text-center space-y-4 no-print">
            <div className="space-y-2">
              <div className="w-12 h-12 mx-auto rounded-full bg-ok-bg border border-ok/20 flex items-center justify-center text-ok">
                <CheckCircle2 className="w-6 h-6" strokeWidth={2} />
              </div>
              <p className="text-overline uppercase tracking-[0.08em] font-semibold text-ok">
                Payment Successful
              </p>
              <p className="text-page-title sm:text-figure-lg font-bold tabular-nums tracking-tight text-fg">
                {formatPaise(amountPaise)}
              </p>
              <div className="text-caption text-fg-3 tabular-nums flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
                <span className="font-medium text-fg-2">{receipt.studentName}</span>
                <span>{formatShortDateTime(receipt.date)}</span>
              </div>
            </div>

            <div
              className={`grid ${
                digitalIdCard && receipt.studentId
                  ? "grid-cols-2 sm:grid-cols-4"
                  : receipt.studentId
                    ? "grid-cols-3"
                    : "grid-cols-2"
              } gap-2 pt-3 border-t border-line`}
            >
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleSendWhatsApp}
                disabled={!whatsappUrl}
                aria-label="Send via WhatsApp"
                title={
                  whatsappUrl
                    ? "Send receipt via WhatsApp"
                    : "Valid mobile number required for WhatsApp"
                }
                className={actionTileClass}
              >
                <MessageCircle className="w-4 h-4 text-accent shrink-0" strokeWidth={1.75} />
                <span className="text-overline font-medium text-fg truncate">
                  WhatsApp
                </span>
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handlePrint}
                aria-label="Print 80mm Receipt"
                className={actionTileClass}
              >
                <Printer className="w-4 h-4 text-accent shrink-0" strokeWidth={1.75} />
                <span className="text-overline font-medium text-fg truncate">
                  Print 80mm
                </span>
              </Button>

              {digitalIdCard && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowIdCard(true)}
                  aria-label="Open Digital ID Card"
                  className={actionTileClass}
                >
                  <IdCard className="w-4 h-4 text-accent shrink-0" strokeWidth={1.75} />
                  <span className="text-overline font-medium text-fg truncate">
                    ID Card
                  </span>
                </Button>
              )}

              {receipt.studentId && (
                <Link
                  href={`/students/${encodeURIComponent(receipt.studentId)}`}
                  onClick={onClose}
                  className={buttonClasses({
                    variant: "secondary",
                    size: "sm",
                    className: actionTileClass,
                  })}
                >
                  <User className="w-4 h-4 text-fg-2 shrink-0" strokeWidth={1.75} />
                  <span className="text-overline font-medium text-fg truncate">
                    Profile
                  </span>
                </Link>
              )}
            </div>

            {receipt.transactionType === "ADMISSION" && digitalIdCard && (
              <div className="pt-2 border-t border-line flex items-center justify-between gap-2 text-left text-caption">
                <div className="min-w-0">
                  <p className="font-semibold text-fg truncate">
                    Digital ID Card ready
                  </p>
                  <p className="font-mono text-overline text-fg-3 truncate">
                    {digitalIdCard.cardNumber}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowIdCard(true)}
                >
                  View ID Card
                </Button>
              </div>
            )}
          </div>

          {/* Printable Formal Receipt Slip */}
          <div className="p-4 sm:p-5 bg-surface border border-line rounded-card text-fg print:border-0 print:rounded-none print:bg-white print:text-black print:p-0">
            <div className="text-center pb-3.5 border-b border-dashed border-line-strong">
              <h1 className="text-row font-semibold tracking-tight text-fg print:text-black">
                {libraryName}
              </h1>
              <p className="text-caption text-fg-3 mt-0.5">
                {gstBreakup ? "Tax Invoice" : "Official Payment Receipt"}
              </p>
              {gstBreakup && matchedBranch?.gstin && (
                <p className="font-mono text-overline text-fg-3 mt-0.5">
                  GSTIN {matchedBranch.gstin} | SAC {gstBreakup.sacCode}
                </p>
              )}
              {gstBreakup && matchedBranch?.address && (
                <p className="text-overline text-fg-3 mt-0.5">
                  {matchedBranch.address}
                </p>
              )}
            </div>

            <div className="py-3 border-b border-dashed border-line-strong text-caption flex justify-between gap-2">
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

            <div className="py-3 border-b border-dashed border-line-strong text-caption space-y-2">
              <div className="flex justify-between gap-2">
                <span className="text-fg-3">Member</span>
                <span className="font-semibold text-fg text-right print:text-black">
                  {receipt.studentName}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-fg-3">Mobile</span>
                <span className="tabular-nums text-fg-2">
                  {receipt.studentPhone}
                </span>
              </div>
              <div className="flex justify-between items-center gap-2">
                <span className="text-fg-3">Seat</span>
                <span className="font-mono font-semibold text-fg bg-sunken px-2 py-0.5 rounded-tag">
                  Seat {receipt.seatCode}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-fg-3">Plan</span>
                <span className="font-medium text-fg-2 text-right">
                  {receipt.planName}
                </span>
              </div>
            </div>

            <div className="py-3 border-b border-dashed border-line-strong text-caption space-y-2">
              {gstBreakup && (
                <div className="space-y-1 pb-2 mb-1 border-b border-dashed border-line text-fg-2">
                  <div className="flex justify-between gap-2">
                    <span className="text-fg-3">Taxable value</span>
                    <span className="tabular-nums">
                      {formatPaise(gstBreakup.taxableValuePaise)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-fg-3">
                      CGST ({gstBreakup.cgstRatePercent}%)
                    </span>
                    <span className="tabular-nums">
                      {formatPaise(gstBreakup.cgstPaise)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-fg-3">
                      SGST ({gstBreakup.sgstRatePercent}%)
                    </span>
                    <span className="tabular-nums">
                      {formatPaise(gstBreakup.sgstPaise)}
                    </span>
                  </div>
                </div>
              )}
              <div className="flex justify-between items-baseline text-sm pt-0.5">
                <span className="font-semibold text-fg print:text-black">
                  {gstBreakup ? "Amount paid (Incl. GST)" : "Amount paid"}
                </span>
                <span className="tabular-nums font-bold text-base text-fg print:text-black">
                  {formatPaise(amountPaise)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-fg-3">Payment mode</span>
                <span className="font-semibold text-fg-2">{receipt.method}</span>
              </div>
              {receipt.refId && (
                <div className="flex justify-between gap-2 text-caption">
                  <span className="text-fg-3">Reference</span>
                  <span className="font-mono text-fg-2 truncate">
                    {receipt.refId}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-2 pt-0.5 font-medium">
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

            <div className="pt-3.5 text-caption text-fg-3 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <ul className="list-disc pl-5 space-y-1 text-left text-overline leading-4">
                  <li>
                    Reserved seat allocated strictly for the valid plan period.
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
        </div>

        {/* Sticky Single Primary CTA Footer */}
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

      <DigitalIdCardModal
        isOpen={showIdCard}
        onClose={() => setShowIdCard(false)}
        card={digitalIdCard}
        studentPhone={receipt.studentPhone || matchedStudent?.phone}
      />
    </div>
  );
}
