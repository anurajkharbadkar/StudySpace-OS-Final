"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CreditCard, Receipt, RefreshCw, Tag, CheckCircle2, Clock } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import type { PaymentOrder, PaymentTransaction } from "@/types";
import type { StudentPortalCopy } from "@/lib/i18n/student-translations";
import type { StudentPassesPayload, StudentPortalMeResponse } from "./types";

interface StudentPayTabProps {
  me: StudentPortalMeResponse;
  copy: StudentPortalCopy;
  onRefreshMe: () => Promise<void>;
}

export function StudentPayTab({ me, copy, onRefreshMe }: StudentPayTabProps) {
  const [payments, setPayments] = useState<PaymentTransaction[]>(me.payments || []);
  const [orders, setOrders] = useState<PaymentOrder[]>([]);
  const [passesInfo, setPassesInfo] = useState<StudentPassesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [utrInput, setUtrInput] = useState("");
  const [activeOrder, setActiveOrder] = useState<PaymentOrder | null>(null);
  const [upiQrSvg, setUpiQrSvg] = useState<string>("");
  const [receiptModal, setReceiptModal] = useState<PaymentTransaction | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [payRes, passRes] = await Promise.all([
        fetch("/api/student/payments", { cache: "no-store" }),
        fetch("/api/student/passes", { cache: "no-store" }),
      ]);
      if (payRes.ok) {
        const payJson = (await payRes.json()) as {
          payments?: PaymentTransaction[];
          orders?: PaymentOrder[];
        };
        setPayments(payJson.payments || []);
        setOrders(payJson.orders || []);
      }
      if (passRes.ok) {
        const passJson = (await passRes.json()) as StudentPassesPayload & { success?: boolean };
        setPassesInfo(passJson);
        if (passJson.availablePlans?.[0]) {
          setSelectedPlanId((prev) =>
            prev || passJson.activeMembership?.planId || passJson.availablePlans[0].id
          );
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Poll pending online order status up to 60s when waiting on webhook (Section 7.1 step 5)
  useEffect(() => {
    if (!activeOrder || activeOrder.status !== "PENDING") return;
    const interval = setInterval(async () => {
      const res = await fetch(`/api/student/payments/${encodeURIComponent(activeOrder.id)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { order?: PaymentOrder };
      if (data.order && data.order.status !== "PENDING") {
        setActiveOrder(data.order);
        await loadData();
        await onRefreshMe();
      }
    }, 4000);
    return () => clearInterval(interval);
  }, [activeOrder, loadData, onRefreshMe]);

  const student = me.student!;
  const m = student.activeMembership;
  const duePaise = m?.balanceDuePaise ?? 0;
  const payFeatures = me.appConfig?.features;
  const pgConfig = me.appConfig?.paymentGateway;
  const canPayRole = me.guardianCanPay !== false;

  const handleStartPaymentOrder = async (kind: "DUES" | "RENEWAL", mode: "GATEWAY" | "UPI_DIRECT") => {
    setError(null);
    setStatusNote(null);
    setBusy(true);
    try {
      const res = await fetch("/api/student/payments/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          ...(kind === "RENEWAL" && selectedPlanId ? { planId: selectedPlanId } : {}),
          ...(couponCode.trim() ? { couponCode: couponCode.trim().toUpperCase() } : {}),
          mode,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        order?: PaymentOrder;
        upiQrSvg?: string;
      };
      if (!res.ok || !data.success || !data.order) {
        setError(data.error || "Could not start payment.");
        return;
      }
      setActiveOrder(data.order);
      setUpiQrSvg(data.upiQrSvg || "");
      await loadData();
    } catch {
      setError("Network error while starting payment.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmUtrOrSandbox = async () => {
    if (!activeOrder) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/student/payments/${encodeURIComponent(activeOrder.id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          utrNumber: utrInput.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        message?: string;
        order?: PaymentOrder;
      };
      if (!res.ok || !data.success) {
        setError(data.error || "Failed to confirm payment.");
        return;
      }
      setActiveOrder(data.order || null);
      setStatusNote(data.message || "Payment recorded.");
      setUtrInput("");
      await loadData();
      await onRefreshMe();
    } catch {
      setError("Network error while confirming payment.");
    } finally {
      setBusy(false);
    }
  };

  const onlineAllowed = Boolean(payFeatures?.onlinePayment && (pgConfig?.enabled || pgConfig?.upiQrDirectEnabled));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-base font-semibold text-fg flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-accent" />
          <span>{copy.tabs.pay} &amp; Receipts</span>
        </h1>
        <Button type="button" variant="ghost" size="sm" onClick={() => void loadData()}>
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </Button>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-container bg-bad-tint border border-bad/30 text-caption text-bad font-medium">
          {error}
        </div>
      )}

      {statusNote && (
        <div className="p-3 rounded-container bg-ok-tint border border-line text-caption text-ok font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusNote}</span>
        </div>
      )}

      {/* Dues / Renewal Card */}
      <Section className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-overline font-semibold text-fg-3 uppercase">Current Balance Due</p>
            <p className={`text-lg font-semibold tabular-nums mt-0.5 ${duePaise > 0 ? "text-warn" : "text-fg"}`}>
              {formatPaise(duePaise)}
            </p>
          </div>
          {m && (
            <div className="text-right text-caption text-fg-2 tabular-nums">
              <p className="font-medium text-fg">{m.planName}</p>
              <p>Ends {m.endDate}</p>
            </div>
          )}
        </div>

        {payFeatures?.coupons && (
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-accent shrink-0" />
            <input
              type="text"
              placeholder="Coupon code (optional)"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              className="flex-1 min-h-10 px-3 rounded-control border border-line bg-surface text-fg font-mono text-base sm:text-sm outline-none focus:border-accent"
            />
          </div>
        )}

        {!canPayRole ? (
          <p className="text-caption text-fg-3">Guardian payment permission is currently disabled by library staff.</p>
        ) : !onlineAllowed ? (
          <p className="text-caption text-fg-3">
            Online fees payment is disabled by your library. Pay via Cash or UPI at the front desk.
          </p>
        ) : (
          <div className="space-y-2.5 pt-1">
            {duePaise > 0 && (
              <div className="flex flex-wrap gap-2">
                {pgConfig?.enabled && (
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    disabled={busy}
                    onClick={() => void handleStartPaymentOrder("DUES", "GATEWAY")}
                    className="flex-1 min-h-11 justify-center"
                  >
                    Pay {formatPaise(duePaise)} Online
                  </Button>
                )}
                {pgConfig?.upiQrDirectEnabled && (
                  <Button
                    type="button"
                    variant={pgConfig?.enabled ? "secondary" : "primary"}
                    size="lg"
                    disabled={busy}
                    onClick={() => void handleStartPaymentOrder("DUES", "UPI_DIRECT")}
                    className="flex-1 min-h-11 justify-center"
                  >
                    Pay via Library UPI QR
                  </Button>
                )}
              </div>
            )}

            {passesInfo?.availablePlans && passesInfo.availablePlans.length > 0 && (
              <div className="pt-2 border-t border-line space-y-2">
                <label htmlFor="renew-plan-select" className="block text-caption font-semibold text-fg-2">
                  Extend / Renew Pass
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    id="renew-plan-select"
                    value={selectedPlanId}
                    onChange={(e) => setSelectedPlanId(e.target.value)}
                    className="flex-1 min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm outline-none focus:border-accent"
                  >
                    {passesInfo.availablePlans.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.name} ({formatPaise(pl.basePricePaise)})
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    disabled={busy || !selectedPlanId}
                    onClick={() =>
                      void handleStartPaymentOrder(
                        "RENEWAL",
                        pgConfig?.enabled ? "GATEWAY" : "UPI_DIRECT"
                      )
                    }
                    className="shrink-0"
                  >
                    {copy.renew}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Section>

      {/* Active Checkout Sheet */}
      {activeOrder && activeOrder.status !== "PAID" && (
        <Section className="p-4 space-y-3 border-accent">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-fg">
                Order {activeOrder.gatewayOrderId}
              </p>
              <p className="text-caption text-fg-2 tabular-nums">
                Total payable: <strong>{formatPaise(activeOrder.amountPaise)}</strong>
                {activeOrder.discountPaise > 0
                  ? ` (saved ${formatPaise(activeOrder.discountPaise)})`
                  : ""}
              </p>
            </div>
            <Badge variant={activeOrder.status === "PENDING" ? "expiring" : "neutral"}>
              {activeOrder.status}
            </Badge>
          </div>

          {upiQrSvg && (
            <div className="flex flex-col items-center p-3 rounded-container bg-sunken border border-line gap-2">
              <div
                className="w-36 h-36 bg-white p-2 rounded-control [&>svg]:w-full [&>svg]:h-full"
                dangerouslySetInnerHTML={{ __html: upiQrSvg }}
              />
              <p className="text-caption text-fg-2">
                Scan in any UPI app, then enter your 12-digit UTR below.
              </p>
            </div>
          )}

          {activeOrder.gatewayProvider === "UPI_DIRECT" || activeOrder.gatewayProvider === "SANDBOX" ? (
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="UPI UTR / Ref (12 digits)"
                value={utrInput}
                onChange={(e) => setUtrInput(e.target.value)}
                className="flex-1 min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg font-mono text-base sm:text-sm outline-none focus:border-accent"
              />
              <Button
                type="button"
                variant="primary"
                size="lg"
                disabled={busy || (activeOrder.gatewayProvider === "UPI_DIRECT" && utrInput.trim().length < 6)}
                onClick={() => void handleConfirmUtrOrSandbox()}
              >
                {activeOrder.gatewayProvider === "SANDBOX" ? "Complete Demo Pay" : "Submit UTR"}
              </Button>
            </div>
          ) : (
            <p className="text-caption text-fg-2 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-accent" />
              <span>Waiting for your bank confirmation... We will update your pass once verified.</span>
            </p>
          )}
        </Section>
      )}

      {/* Pending Gateway Orders */}
      {orders.some((o) => o.status === "PENDING") && (
        <div className="p-3 rounded-container bg-warn-tint border border-line text-caption text-warn font-medium">
          One or more UPI payments are pending verification. Desk staff will confirm within 15 minutes.
        </div>
      )}

      {/* Payment History (newest first) */}
      <h2 className="text-overline font-semibold text-fg-3 uppercase tracking-wider">
        Payment History
      </h2>

      {loading && payments.length === 0 ? (
        <Section className="p-4 space-y-3">
          <div className="h-10 rounded bg-sunken animate-pulse" />
          <div className="h-10 rounded bg-sunken animate-pulse" />
        </Section>
      ) : payments.length === 0 ? (
        <Section className="p-4 text-center text-caption text-fg-3">
          No payments recorded yet.
        </Section>
      ) : (
        <Section variant="bleed">
          <div className="divide-y divide-line">
            {payments.map((p) => (
              <Button
                key={p.id}
                type="button"
                variant="ghost"
                size="md"
                onClick={() => setReceiptModal(p)}
                className="w-full !min-h-15 !px-4 !py-3 !rounded-none !border-0 !justify-between !font-normal hover:!bg-sunken"
              >
                <div className="min-w-0 text-left">
                  <p className="text-row font-semibold text-ink tabular-nums truncate">
                    {formatPaise(p.amountPaise ?? rupeesToPaise(p.amount))}
                  </p>
                  <p className="text-secondary text-ink-3 truncate">
                    <span className="font-mono">{p.receiptNo}</span> {p.planName}
                  </p>
                </div>
                <div className="text-right shrink-0 space-y-0.5">
                  <Badge variant="neutral">{p.method}</Badge>
                  <p className="text-caption text-ink-3 tabular-nums">
                    {String(p.date || "").slice(0, 10)}
                  </p>
                </div>
              </Button>
            ))}
          </div>
        </Section>
      )}

      {/* Receipt Preview Sheet */}
      <MobileDetailSheet
        isOpen={Boolean(receiptModal)}
        onClose={() => setReceiptModal(null)}
        title={`Receipt ${receiptModal?.receiptNo || ""}`}
        subtitle={me.library.name}
        fields={[]}
      >
        {receiptModal && (
          <div className="space-y-3 text-caption">
            <div className="p-3.5 rounded-container bg-sunken border border-line space-y-2 tabular-nums">
              <div className="flex justify-between">
                <span className="text-fg-3">Student</span>
                <span className="font-semibold text-fg">
                  {student.fullName} ({student.studentCode})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-fg-3">Plan &amp; Seat</span>
                <span className="font-medium text-fg">
                  {receiptModal.planName} ({receiptModal.seatCode})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-fg-3">Method</span>
                <span className="font-medium text-fg">{receiptModal.method}</span>
              </div>
              {me.library.gstin && (
                <div className="flex justify-between">
                  <span className="text-fg-3">GSTIN</span>
                  <span className="font-mono text-fg">{me.library.gstin}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-line text-sm font-semibold text-fg">
                <span>Amount Paid</span>
                <span>{formatPaise(receiptModal.amountPaise ?? rupeesToPaise(receiptModal.amount))}</span>
              </div>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => window.print()}
              className="w-full justify-center"
            >
              <Receipt className="w-4 h-4" />
              <span>Print / Save PDF</span>
            </Button>
          </div>
        )}
      </MobileDetailSheet>
    </div>
  );
}
