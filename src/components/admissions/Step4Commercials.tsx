"use client";

import React, { useEffect, useState } from "react";
import { CreditCard, AlertCircle, CheckCircle, QrCode } from "lucide-react";
import { MembershipPlan, PaymentMethod } from "@/types";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { generateUpiQrSvg } from "@/lib/domain/upi-qr";

interface Step4CommercialsProps {
  plan: MembershipPlan;
  deposit: number;
  onChangeDeposit: (deposit: number) => void;
  paidAmount: number;
  onChangePaidAmount: (amount: number) => void;
  paymentMethod: PaymentMethod;
  onChangePaymentMethod: (method: PaymentMethod) => void;
  paymentRef: string;
  onChangePaymentRef: (ref: string) => void;
}

export function Step4Commercials({
  plan,
  deposit,
  onChangeDeposit,
  paidAmount,
  onChangePaidAmount,
  paymentMethod,
  onChangePaymentMethod,
  paymentRef,
  onChangePaymentRef,
}: Step4CommercialsProps) {
  const totalCharge = plan.basePrice + deposit;
  const balanceDue = Math.max(0, totalCharge - paidAmount);
  const [upiQrSvg, setUpiQrSvg] = useState<string>("");

  useEffect(() => {
    let active = true;
    if (paymentMethod !== "UPI" || paidAmount <= 0) {
      Promise.resolve().then(() => {
        if (active) setUpiQrSvg("");
      });
      return () => {
        active = false;
      };
    }
    generateUpiQrSvg({
      upiId: "studyspace@upi",
      payeeName: "StudySpace Library",
      amountRupees: paidAmount,
      transactionNote: `${plan.name} Admission`,
    })
      .then((res) => {
        if (active) setUpiQrSvg(res.svg);
      })
      .catch(() => {
        if (active) setUpiQrSvg("");
      });
    return () => {
      active = false;
    };
  }, [paymentMethod, paidAmount, plan.name]);

  return (
    <div className="space-y-6 animate-in fade-in" data-testid="admissions-step-4">
      <div className="border-b border-slate-100 pb-3">
        <h2 className="text-base font-bold text-[#0D2137] flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-[#00A896]" />
          Financial Commercials & Payment Recording
        </h2>
        <p className="text-xs text-[#64748B] mt-0.5">
          Step 4: Auto-calculate plan subscription fees, security deposits, and record tenant receipt.
        </p>
      </div>

      {/* Fee Calculation Breakdown Card */}
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
        <div className="flex justify-between items-center text-slate-700">
          <span>Membership Subscription Fee ({plan.name}):</span>
          <span className="font-bold text-slate-900 num-tabular font-mono">
            {formatPaise(plan.basePricePaise ?? rupeesToPaise(plan.basePrice))}
          </span>
        </div>

        <div className="flex justify-between items-center text-slate-700">
          <span>Refundable Security Deposit (Locker/Card):</span>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">₹</span>
            <input
              type="number"
              inputMode="numeric"
              data-testid="input-deposit"
              value={deposit}
              onChange={(e) => onChangeDeposit(Math.max(0, Number(e.target.value)))}
              className="w-24 px-2 py-1 bg-white rounded-lg border border-slate-300 text-right font-mono font-bold text-slate-800"
            />
          </div>
        </div>

        <div className="flex justify-between items-center border-t border-slate-200 pt-2.5 text-sm font-bold text-[#0D2137]">
          <span>Total Payable at Intake:</span>
          <span data-testid="total-charge" className="num-tabular font-mono">
            {formatPaise(rupeesToPaise(totalCharge))}
          </span>
        </div>
      </div>

      {/* Amount Collected Input */}
      <div className="space-y-2">
        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
          Funds Collected Now (₹) <span className="text-red-500">*</span>
        </label>
        <div className="relative">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-bold text-[#00A896]">
            ₹
          </span>
          <input
            type="number"
            data-testid="input-paid-amount"
            value={paidAmount}
            onChange={(e) => onChangePaidAmount(Math.max(0, Number(e.target.value)))}
            className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-[#00A896] outline-none text-base font-mono font-bold text-[#00A896]"
          />
        </div>

        {balanceDue > 0 ? (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Outstanding balance of <strong className="font-mono">{formatPaise(rupeesToPaise(balanceDue))}</strong> will be tracked in student dues and flagged on their profile.
            </span>
          </div>
        ) : (
          <p className="text-xs text-emerald-700 font-semibold flex items-center gap-1.5">
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>100% full payment collected. No outstanding balance due.</span>
          </p>
        )}
      </div>

      {/* Payment Method Selector */}
      <div className="space-y-2">
        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
          Payment Method
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {(["UPI", "CASH", "CARD", "BANK_TRANSFER"] as const).map((method) => {
            const isSelected = paymentMethod === method;
            return (
              <button
                key={method}
                type="button"
                data-testid={`payment-method-${method}`}
                onClick={() => onChangePaymentMethod(method)}
                className={`py-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  isSelected
                    ? "border-[#00A896] bg-[#00A896] text-white shadow-xs"
                    : "border-slate-200 text-slate-700 hover:bg-slate-50 bg-white"
                }`}
              >
                {method === "BANK_TRANSFER"
                  ? "Bank Transfer"
                  : method === "CARD"
                  ? "Card / POS"
                  : method === "CASH"
                  ? "Cash"
                  : "UPI"}
              </button>
            );
          })}
        </div>
      </div>

      {/* Digital Payment Reference */}
      {paymentMethod !== "CASH" && (
        <div className="space-y-3">
          {paymentMethod === "UPI" && upiQrSvg && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center gap-3">
              <div
                className="w-28 h-28 bg-white p-1.5 rounded-lg border border-slate-200 shrink-0 [&>svg]:w-full [&>svg]:h-full"
                dangerouslySetInnerHTML={{ __html: upiQrSvg }}
              />
              <div className="text-xs space-y-1 text-center sm:text-left">
                <p className="font-bold text-[#0D2137] flex items-center justify-center sm:justify-start gap-1.5">
                  <QrCode className="w-4 h-4 text-[#00A896]" />
                  <span>Scan Library UPI QR ({formatPaise(rupeesToPaise(paidAmount))})</span>
                </p>
                <p className="text-slate-600">
                  Show this QR to the student, then enter the UTR reference below once confirmed.
                </p>
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              UPI UTR / Bank Reference Number <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              type="text"
              data-testid="input-payment-ref"
              value={paymentRef}
              onChange={(e) => onChangePaymentRef(e.target.value)}
              placeholder="e.g. UPI/998182749102 or IMPS-492019"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-xs focus:border-[#00A896] outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
