"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, EyeOff } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { Drawer } from "@/components/ui/Drawer";
import { OwnerPinPromptModal } from "@/components/ui/OwnerPinPromptModal";
import { buttonClasses } from "@/components/ui/Button";
import {
  calculateDenominationsTotalPaise,
  computeSystemCashBreakdownPaise,
  DENOMINATION_VALUES_RUPEES,
} from "@/lib/domain/daily-closing";
import { formatPaise } from "@/lib/money";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import type { CashDenominations } from "@/types";

export const INITIAL_DENOMINATIONS: CashDenominations = {
  d500: 0,
  d200: 0,
  d100: 0,
  d50: 0,
  d20: 0,
  d10: 0,
};

export function getIstTodayDate(): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000)
    .toISOString()
    .slice(0, 10);
}

export interface DailyClosingDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  targetDate: string;
}

export function DailyClosingDrawer({
  isOpen,
  onClose,
  targetDate,
}: DailyClosingDrawerProps) {
  const {
    payments,
    currentTenantId,
    currentRole,
    dailyClosingMeta,
    refreshDailyClosing,
    submitServerDailyClosing,
    hasUserPermission,
    showToast,
  } = useStudySpace();

  const [denominations, setDenominations] =
    useState<CashDenominations>(INITIAL_DENOMINATIONS);
  const [varianceReason, setVarianceReason] = useState("");
  const [closingError, setClosingError] = useState<string | null>(null);
  const [isSubmittingClosing, setIsSubmittingClosing] = useState(false);
  const [showOwnerPinModal, setShowOwnerPinModal] = useState(false);

  const resolvedDate = targetDate || getIstTodayDate();

  useEffect(() => {
    if (!isOpen) return;
    setDenominations(INITIAL_DENOMINATIONS);
    setVarianceReason("");
    setClosingError(null);
    void refreshDailyClosing(resolvedDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, resolvedDate]);

  const isBlindOperator = !hasUserPermission("DAILY_CASH_TOTAL_VIEW");
  const isBlindMode =
    resolvedDate && dailyClosingMeta?.date === resolvedDate
      ? dailyClosingMeta.blindMode && !dailyClosingMeta.alreadyClosed
      : isBlindOperator;

  const fallbackBreakdown = computeSystemCashBreakdownPaise(
    payments,
    currentTenantId,
    resolvedDate
  );
  const expectedBreakdown =
    !isBlindMode && dailyClosingMeta?.expectedSummary
      ? {
          cashAdmissionsPaise:
            dailyClosingMeta.expectedSummary.cashAdmissionsPaise,
          cashDuesPaise: dailyClosingMeta.expectedSummary.cashDuesPaise,
          cashRefundsPaise: dailyClosingMeta.expectedSummary.cashRefundsPaise,
          systemCashPaise: dailyClosingMeta.expectedSummary.systemCashPaise,
        }
      : fallbackBreakdown;

  const countedCashPaise = calculateDenominationsTotalPaise(denominations);
  const variancePaise = countedCashPaise - expectedBreakdown.systemCashPaise;

  const handleDenominationChange = (
    key: keyof CashDenominations,
    rawValue: string
  ) => {
    const parsed = Number(rawValue);
    const clamped =
      Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
    setDenominations((prev) => ({
      ...prev,
      [key]: clamped,
    }));
    if (closingError) setClosingError(null);
  };

  const executeClosingSubmission = async (ownerOverrideToken?: string) => {
    setIsSubmittingClosing(true);
    try {
      const result = await submitServerDailyClosing({
        date: resolvedDate,
        denominations,
        reason: varianceReason.trim() || undefined,
        ownerOverrideToken,
      });

      if (!result.success || !result.closing) {
        if (result.requiresOwnerPin) {
          setShowOwnerPinModal(true);
          return;
        }
        setClosingError(
          result.error || "Failed to commit daily cash closing."
        );
        return;
      }

      onClose();
      showToast(
        `Daily cash closing committed (${result.closing.status}) with variance ${formatPaise(
          result.closing.variancePaise ?? 0
        )}.`,
        "success"
      );
    } finally {
      setIsSubmittingClosing(false);
    }
  };

  const handleClosingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setClosingError(null);

    if (
      !isBlindMode &&
      variancePaise !== 0 &&
      varianceReason.trim().length < 10
    ) {
      setClosingError(
        "Variance explanation of at least 10 characters is required when counted cash differs from system cash."
      );
      return;
    }

    await executeClosingSubmission();
  };

  return (
    <>
      <Drawer
        isOpen={isOpen}
        onClose={onClose}
        title="Daily Drawer Cash Closing"
        subtitle={`Closing Date: ${resolvedDate}`}
        width="max-w-[480px]"
      >
        <form onSubmit={handleClosingSubmit} className="space-y-4">
          {isBlindMode ? (
            <div className="p-3.5 rounded-control bg-info-tint border border-line text-secondary text-info flex items-start gap-2">
              <EyeOff className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} />
              <div>
                <p className="font-semibold">Blind Closing Mode Active</p>
                <p className="mt-0.5">
                  Expected system cash is hidden for front-desk operators until
                  you submit the physical denomination count.
                </p>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-container bg-sunken border border-line text-secondary space-y-1.5">
              <div className="flex justify-between">
                <span className="text-fg-3">Cash Admissions / Renewals</span>
                <span className="tabular-nums text-fg">
                  {formatPaise(expectedBreakdown.cashAdmissionsPaise)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-fg-3">Cash Dues Collected</span>
                <span className="tabular-nums text-fg">
                  {formatPaise(expectedBreakdown.cashDuesPaise)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-fg-3">Cash Refunds Issued</span>
                <span className="tabular-nums text-bad">
                  - {formatPaise(expectedBreakdown.cashRefundsPaise)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-line font-semibold">
                <span className="text-fg">System Recorded Cash</span>
                <span className="text-fg tabular-nums">
                  {formatPaise(expectedBreakdown.systemCashPaise)}
                </span>
              </div>
            </div>
          )}

          {/* 6-Denomination Physical Note Counter */}
          <div className="space-y-2">
            <p className="text-overline font-semibold text-fg-3 uppercase tracking-[0.06em]">
              Physical Currency Denominations
            </p>
            <div className="divide-y divide-line border border-line rounded-container overflow-hidden">
              {DENOMINATION_VALUES_RUPEES.map(([key, rupeeValue]) => {
                const count = denominations[key];
                const linePaise = count * rupeeValue * 100;
                const inputId = `denom-${rupeeValue}`;

                return (
                  <div
                    key={key}
                    className="px-3.5 py-2 flex items-center justify-between gap-3 bg-surface"
                  >
                    <label
                      htmlFor={inputId}
                      className="text-secondary font-semibold text-fg tabular-nums w-24"
                    >
                      ₹{rupeeValue} Notes
                    </label>
                    <input
                      id={inputId}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      value={count}
                      onChange={(e) =>
                        handleDenominationChange(key, e.target.value)
                      }
                      className="w-24 min-h-10 px-2.5 py-1.5 rounded-control border border-line-strong bg-surface text-base lg:text-sm tabular-nums font-semibold text-right text-fg focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
                    />
                    <span className="text-secondary tabular-nums font-medium text-fg-2 w-28 text-right">
                      {formatPaise(linePaise)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Grand Counted Cash & Variance Indicator */}
          <div className="p-3.5 rounded-container bg-sunken border border-line space-y-2 text-secondary">
            <div className="flex justify-between items-center">
              <span className="font-semibold text-fg">Total Counted Cash</span>
              <span className="tabular-nums text-base font-semibold text-accent">
                {formatPaise(countedCashPaise)}
              </span>
            </div>

            {!isBlindMode && (
              <div
                className={`p-2.5 rounded-control font-semibold flex justify-between items-center ${
                  variancePaise === 0
                    ? "bg-ok-tint text-ok"
                    : "bg-warn-tint text-warn"
                }`}
              >
                <span>Cash Variance</span>
                <span className="tabular-nums text-sm font-semibold">
                  {formatPaise(variancePaise)}
                </span>
              </div>
            )}
          </div>

          {/* Variance Reason */}
          {(isBlindMode || variancePaise !== 0) && (
            <div>
              <label
                htmlFor="closing-variance-reason"
                className="block text-secondary font-medium text-fg mb-1.5"
              >
                Variance Explanation Note{" "}
                {!isBlindMode && variancePaise !== 0 && "(required)"}
              </label>
              <textarea
                id="closing-variance-reason"
                rows={2}
                value={varianceReason}
                onChange={(e) => {
                  setVarianceReason(e.target.value);
                  if (closingError) setClosingError(null);
                }}
                placeholder="Enter variance explanation or drawer audit note (minimum 10 characters if variance exists)..."
                className="w-full px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
              />
            </div>
          )}

          {closingError && (
            <div
              role="alert"
              className="p-3 rounded-control bg-bad-tint border border-bad/25 text-bad text-secondary flex items-start gap-2"
            >
              <AlertTriangle
                className="w-4 h-4 shrink-0 mt-0.5"
                strokeWidth={1.75}
              />
              <span>{closingError}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className={buttonClasses({ variant: "secondary", size: "md" })}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmittingClosing}
              className={buttonClasses({ variant: "primary", size: "md" })}
            >
              <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
              <span>
                {isSubmittingClosing ? "Committing..." : "Lock & Reconcile Day"}
              </span>
            </button>
          </div>
        </form>
      </Drawer>

      <OwnerPinPromptModal
        isOpen={showOwnerPinModal}
        onClose={() => setShowOwnerPinModal(false)}
        tenantId={currentTenantId}
        userRole={currentRole}
        scope="CASH_VARIANCE_OVERRIDE"
        title="Approve Cash Variance Override"
        description="Counted drawer cash differs from system total. Enter the Owner Security PIN to commit this daily closing."
        onApproved={(overrideToken) => executeClosingSubmission(overrideToken)}
      />
    </>
  );
}
