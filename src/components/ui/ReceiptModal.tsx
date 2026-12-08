"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Printer, X, CheckCircle2, MessageCircle, User } from "lucide-react";
import { PaymentTransaction } from "@/types";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { buildReceiptWhatsAppLink } from "@/lib/whatsapp";
import { useOptionalStudySpace } from "@/context/StudySpaceContext";
import { renderQrSvg } from "@/lib/domain/qr-svg";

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

  if (!receipt) return null;

  const matchedStudent = students.find((s) => s.id === receipt.studentId);
  const matchedSeat = seats.find(
    (s) => s.seatCode === receipt.seatCode || s.id === matchedStudent?.activeMembership?.seatId
  );
  const libraryName =
    tenantMeta?.name ||
    (currentTenantId === "tenant-zenith" ? "Zenith Reading Hall" : "Study Library");

  const amountPaise =
    receipt.amountPaise !== undefined ? receipt.amountPaise : rupeesToPaise(receipt.amount);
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
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-[#0D2137]/60 backdrop-blur-xs no-print transition-opacity"
      />

      <div className="relative bg-white rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto shadow-2xl border border-[#E2E8F0] z-10 animate-in fade-in zoom-in-95 duration-200">
        {/* Top banner */}
        <div className="bg-[#00A896] text-white px-6 py-4 flex items-center justify-between no-print">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-white" />
            <span className="font-semibold text-sm">Payment Recorded & Verified</span>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-md text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Printable Receipt Body */}
        <div className="p-6 text-slate-800 font-sans print:p-0">
          {/* Library Header */}
          <div className="text-center pb-4 border-b border-dashed border-slate-300">
            <h1 className="text-xl font-bold tracking-tight text-[#0D2137]">
              {libraryName.toUpperCase()}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">24/7 Air-Conditioned Quiet Study Space</p>
          </div>

          {/* Receipt Meta */}
          <div className="py-3 border-b border-dashed border-slate-300 text-xs flex justify-between">
            <div>
              <p className="text-slate-500">Receipt No:</p>
              <p className="font-mono font-bold text-[#0D2137]">{receipt.receiptNo}</p>
            </div>
            <div className="text-right">
              <p className="text-slate-500">Date & Time:</p>
              <p className="font-mono tabular-nums font-medium text-slate-700">{receipt.date}</p>
            </div>
          </div>

          {/* Student & Membership Details */}
          <div className="py-3 border-b border-dashed border-slate-300 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500">Member:</span>
              <span className="font-bold text-[#0D2137]">{receipt.studentName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Mobile:</span>
              <span className="font-mono tabular-nums text-slate-700">{receipt.studentPhone}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Seat Allocated:</span>
              <span className="font-mono tabular-nums font-bold text-[#00A896] bg-[#E6F7F5] px-2 py-0.5 rounded">
                Seat {receipt.seatCode}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Plan:</span>
              <span className="font-medium text-slate-700">{receipt.planName}</span>
            </div>
          </div>

          {/* Financials */}
          <div className="py-3 border-b border-dashed border-slate-300 text-xs space-y-1.5">
            <div className="flex justify-between text-sm pt-1">
              <span className="font-bold text-[#0D2137]">Amount Paid:</span>
              <span className="font-mono tabular-nums font-bold text-base text-[#00A896]">
                {formatPaise(amountPaise)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Payment Mode:</span>
              <span className="font-semibold text-slate-700">{receipt.method}</span>
            </div>
            {receipt.refId && (
              <div className="flex justify-between font-mono tabular-nums text-[11px]">
                <span className="text-slate-500">Reference:</span>
                <span className="text-slate-600">{receipt.refId}</span>
              </div>
            )}
            <div className="flex justify-between pt-1 font-medium">
              <span className="text-slate-500">Balance Due:</span>
              <span className={`font-mono tabular-nums font-bold ${balanceDuePaise > 0 ? "text-amber-600" : "text-emerald-600"}`}>
                {formatPaise(balanceDuePaise)}
              </span>
            </div>
          </div>

          {/* Terms Footer & Verification QR (PAY-06) */}
          <div className="pt-4 text-xs text-slate-400 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <ul className="list-disc pl-5 space-y-1 text-left text-[10px]">
                <li>Dedicated seat reserved strictly for the valid plan period.</li>
                <li>Keep silence in study zones. Mobile phones on vibration.</li>
                <li>Fees once paid are non-refundable & non-transferable.</li>
              </ul>
              {verifyQrSvg && (
                <div
                  title={`Verify receipt ${receipt.receiptNo}`}
                  className="w-16 h-16 shrink-0 rounded border border-slate-200 p-0.5 bg-white [&>svg]:w-full [&>svg]:h-full"
                  dangerouslySetInnerHTML={{ __html: verifyQrSvg }}
                />
              )}
            </div>
            <p className="pt-1 font-mono text-slate-500 text-center">
              Thank you for studying at {libraryName}!
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="p-4 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap gap-2.5 no-print">
          <button
            type="button"
            onClick={handleSendWhatsApp}
            disabled={!whatsappUrl}
            title={whatsappUrl ? "Send receipt via WhatsApp" : "Valid mobile number required for WhatsApp"}
            className="flex-1 py-2.5 px-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] hover:bg-[#D1FAE5] disabled:opacity-50 disabled:cursor-not-allowed text-[#059669] font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>Send via WhatsApp</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 py-2.5 px-3 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors shadow-sm cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>Print 80mm Receipt</span>
          </button>
          {receipt.studentId && (
            <Link
              href={`/students/${encodeURIComponent(receipt.studentId)}`}
              onClick={onClose}
              className="py-2.5 px-3 rounded-xl border border-[#CBD5E1] text-[#0D2137] hover:bg-[#F1F5F9] font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <User className="w-4 h-4 shrink-0" />
              <span>Profile</span>
            </Link>
          )}
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 px-4 rounded-xl border border-[#CBD5E1] text-[#0D2137] hover:bg-[#F1F5F9] font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
