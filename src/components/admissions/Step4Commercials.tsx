"use client";

import React, { useEffect, useState } from "react";
import { CreditCard, AlertCircle, CheckCircle, QrCode } from "lucide-react";
import { MembershipPlan, PaymentMethod } from "@/types";
import { formatPaise, paiseToRupees, rupeesToPaise } from "@/lib/money";
import { computePlanAdmissionCharge } from "@/lib/domain/billing-rules";
import { generateUpiQrSvg } from "@/lib/domain/upi-qr";
import { Button } from "@/components/ui/Button";

interface Step4CommercialsProps {
  plan: MembershipPlan;
  startDate?: string;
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
  startDate,
  deposit,
  onChangeDeposit,
  paidAmount,
  onChangePaidAmount,
  paymentMethod,
  onChangePaymentMethod,
  paymentRef,
  onChangePaymentRef,
}: Step4CommercialsProps) {
  const effectiveStartDate = startDate || new Date().toISOString().split("T")[0];
  const planCharge = computePlanAdmissionCharge({ plan, startDate: effectiveStartDate });
  const registrationFeePaise = planCharge.registrationFeePaise ?? 0;
  const depositPaise = rupeesToPaise(deposit);
  const totalChargePaise = planCharge.feePaise + registrationFeePaise + depositPaise;
  const paidPaise = rupeesToPaise(paidAmount);
  const balanceDuePaise = Math.max(0, totalChargePaise - paidPaise);
  const [upiQrSvg, setUpiQrSvg] = useState<string>("");

  useEffect(() => {
    let active = true;
    if (paymentMethod !== "UPI" || paidPaise <= 0) {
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
      amountRupees: paiseToRupees(paidPaise),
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
      <div className="border-b border-line pb-3">
        <h2 className="text-section font-semibold text-fg flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-brand" />
          Financial Commercials &amp; Payment Recording
        </h2>
        <p className="text-secondary text-fg-2 mt-0.5">
          Step 4: Auto-calculate plan subscription fees, security deposits, and record tenant receipt.
        </p>
      </div>

      {/* Fee Calculation Breakdown Card */}
      <div className="p-4 rounded-container bg-sunken border border-line space-y-2.5 text-secondary">
        <div className="flex justify-between items-center text-fg-2 gap-3">
          <span>
            Membership Subscription Fee ({plan.name}
            {planCharge.isProRated
              ? ` — Pro-rated ${planCharge.daysCovered} days`
              : ""}
            ):
          </span>
          <span className="font-semibold text-fg tabular-nums shrink-0 flex items-center gap-2">
            {planCharge.isProRated && (
              <span className="text-caption text-fg-3 line-through">
                {formatPaise(planCharge.baseFeePaise)}
              </span>
            )}
            <span>{formatPaise(planCharge.feePaise)}</span>
          </span>
        </div>

        {registrationFeePaise > 0 && (
          <div className="flex justify-between items-center text-fg-2 gap-3">
            <span>One-Time Registration Fee:</span>
            <span className="font-semibold text-fg tabular-nums shrink-0">
              {formatPaise(registrationFeePaise)}
            </span>
          </div>
        )}

        <div className="flex justify-between items-center text-fg-2">
          <span>Refundable Security Deposit (Locker/Card):</span>
          <div className="flex items-center gap-1.5">
            <span className="text-fg-3">₹</span>
            <input
              type="number"
              inputMode="numeric"
              data-testid="input-deposit"
              value={deposit}
              onChange={(e) => onChangeDeposit(Math.max(0, Number(e.target.value)))}
              className="w-28 px-2.5 min-h-11 lg:min-h-9 bg-surface rounded-control border border-line-strong text-right tabular-nums text-base lg:text-sm font-semibold text-fg outline-none focus:border-accent"
            />
          </div>
        </div>

        <div className="flex justify-between items-center border-t border-line pt-2.5 text-sm font-semibold text-fg">
          <span>Total Payable at Intake:</span>
          <span data-testid="total-charge" className="tabular-nums">
            {formatPaise(totalChargePaise)}
          </span>
        </div>
      </div>

      {/* Amount Collected Input */}
      <div className="space-y-2">
        <label className="block text-overline font-semibold text-fg-2 uppercase tracking-wider">
          Funds Collected Now (₹) <span className="text-bad">*</span>
        </label>
        <div className="relative">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-semibold text-accent">
            ₹
          </span>
          <input
            type="number"
            inputMode="numeric"
            data-testid="input-paid-amount"
            value={paidAmount}
            onChange={(e) => onChangePaidAmount(Math.max(0, Number(e.target.value)))}
            className="w-full pl-9 pr-3.5 min-h-11 lg:min-h-10 rounded-control border border-line-strong bg-surface focus:border-accent outline-none text-base font-semibold text-accent tabular-nums"
          />
        </div>

        {balanceDuePaise > 0 ? (
          <div className="p-3 rounded-container bg-warn-tint border border-warn/30 text-warn text-secondary flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-warn shrink-0" />
            <span>
              Outstanding balance of <strong className="tabular-nums">{formatPaise(balanceDuePaise)}</strong> will be tracked in student dues and flagged on their profile.
            </span>
          </div>
        ) : (
          <p className="text-secondary text-ok font-semibold flex items-center gap-1.5">
            <CheckCircle className="w-4 h-4 text-ok shrink-0" />
            <span>100% full payment collected. No outstanding balance due.</span>
          </p>
        )}
      </div>

      {/* Payment Method Selector */}
      <div className="space-y-2">
        <label className="block text-overline font-semibold text-fg-2 uppercase tracking-wider">
          Payment Method
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {(["UPI", "CASH", "CARD", "BANK_TRANSFER"] as const).map((method) => {
            const isSelected = paymentMethod === method;
            return (
              <Button
                key={method}
                type="button"
                variant="secondary"
                size="md"
                data-testid={`payment-method-${method}`}
                onClick={() => onChangePaymentMethod(method)}
                aria-pressed={isSelected}
                className={`w-full justify-center ${
                  isSelected
                    ? "border-accent bg-accent-soft text-accent hover:bg-accent-soft"
                    : "text-fg-2"
                }`}
              >
                {method === "BANK_TRANSFER"
                  ? "Bank Transfer"
                  : method === "CARD"
                  ? "Card / POS"
                  : method === "CASH"
                  ? "Cash"
                  : "UPI"}
              </Button>
            );
          })}
        </div>
      </div>

      {/* Digital Payment Reference */}
      {paymentMethod !== "CASH" && (
        <div className="space-y-3">
          {paymentMethod === "UPI" && upiQrSvg && (
            <div className="p-3.5 rounded-container bg-sunken border border-line flex flex-col sm:flex-row items-center gap-3">
              <div
                className="w-28 h-28 bg-white p-1.5 rounded-control border border-line shrink-0 [&>svg]:w-full [&>svg]:h-full"
                dangerouslySetInnerHTML={{ __html: upiQrSvg }}
              />
              <div className="text-secondary space-y-1 text-center sm:text-left">
                <p className="font-semibold text-fg flex items-center justify-center sm:justify-start gap-1.5 tabular-nums">
                  <QrCode className="w-4 h-4 text-brand" />
                  <span>Scan Library UPI QR ({formatPaise(paidPaise)})</span>
                </p>
                <p className="text-fg-2">
                  Show this QR to the student, then enter the UTR reference below once confirmed.
                </p>
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <label className="block text-secondary font-semibold text-fg">
              UPI UTR / Bank Reference Number <span className="text-fg-3 font-normal">(Optional)</span>
            </label>
            <input
              type="text"
              data-testid="input-payment-ref"
              value={paymentRef}
              onChange={(e) => onChangePaymentRef(e.target.value)}
              placeholder="e.g. UPI/998182749102 or IMPS-492019"
              className="w-full px-3.5 min-h-11 lg:min-h-10 rounded-control border border-line-strong bg-surface text-fg font-mono text-base lg:text-sm focus:border-accent outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
