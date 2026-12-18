"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { Section } from "@/components/ui/Section";
import { Button, buttonClasses } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { formatPaise, rupeesToPaise } from "@/lib/money";

export type FinanceControlsTab =
  | "utr"
  | "settlements"
  | "handover"
  | "coupons"
  | "lock";

export function FinanceControlsPanel({
  defaultTab = "utr",
  collapsible = false,
}: {
  defaultTab?: FinanceControlsTab;
  collapsible?: boolean;
}) {
  const { students, showToast, retryHydration, hasUserPermission } = useStudySpace();
  const [open, setOpen] = useState(!collapsible);
  const [tab, setTab] = useState<FinanceControlsTab>(defaultTab);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  // UTR verification state
  const [utrStudentId, setUtrStudentId] = useState("");
  const [utrNumber, setUtrNumber] = useState("");
  const [utrAmount, setUtrAmount] = useState("");

  // Accounting state
  const [periodLockDate, setPeriodLockDate] = useState<string | null>(null);
  const [lockInput, setLockInput] = useState("");
  const [settlements, setSettlements] = useState<
    Array<{ id: string; date: string; method: string; amountPaise: number; utrNumber: string }>
  >([]);
  const [handovers, setHandovers] = useState<
    Array<{ id: string; date: string; amountPaise: number; fromStaff: string; toOwner: string }>
  >([]);
  const [settleAmount, setSettleAmount] = useState("");
  const [settleUtr, setSettleUtr] = useState("");
  const [handoverAmount, setHandoverAmount] = useState("");
  const [handoverOwner, setHandoverOwner] = useState("Owner");

  // Coupons state
  const [coupons, setCoupons] = useState<
    Array<{ code: string; discountType: string; value: number; usedCount: number }>
  >([]);
  const [couponCode, setCouponCode] = useState("");
  const [couponValue, setCouponValue] = useState("10");

  const canManageAccounting = hasUserPermission("SETTINGS_MODIFY");

  const loadMeta = useCallback(async () => {
    try {
      const [accRes, coupRes] = await Promise.all([
        fetch("/api/accounting"),
        fetch("/api/coupons"),
      ]);
      if (accRes.ok) {
        const acc = (await accRes.json()) as {
          periodLockDate?: string | null;
          settlements?: typeof settlements;
          cashHandovers?: typeof handovers;
        };
        setPeriodLockDate(acc.periodLockDate || null);
        setSettlements(acc.settlements || []);
        setHandovers(acc.cashHandovers || []);
      }
      if (coupRes.ok) {
        const c = (await coupRes.json()) as { coupons?: typeof coupons };
        setCoupons(c.coupons || []);
      }
    } catch {
      // Ignore transient errors
    }
  }, []);

  useEffect(() => {
    if (open) void loadMeta();
  }, [open, loadMeta]);

  const handleVerifyUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!utrStudentId || !utrNumber.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/payments/verify-screenshot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: utrStudentId,
          utrNumber: utrNumber.trim(),
          amount: Number(utrAmount) || undefined,
          decision: "APPROVE",
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        showToast(json.error || "UTR verification failed.", "error");
        return;
      }
      setUtrNumber("");
      setUtrAmount("");
      await retryHydration();
      showToast("UPI UTR verified and receipt issued.", "success");
    } finally {
      setBusy(false);
    }
  };

  const handleAccountingAction = async (payload: Record<string, unknown>, okMsg: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/accounting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        showToast(json.error || "Accounting action failed.", "error");
        return;
      }
      await loadMeta();
      showToast(okMsg, "success");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCode.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE",
          code: couponCode.trim().toUpperCase(),
          discountType: "PERCENT",
          value: Number(couponValue) || 10,
        }),
      });
      if (res.ok) {
        setCouponCode("");
        await loadMeta();
        showToast("Promo coupon saved.", "success");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section variant="card" className="p-0 overflow-hidden">
      {collapsible && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="w-full min-h-12 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 text-left hover:bg-sunken transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-accent shrink-0" strokeWidth={1.75} />
            <span className="text-secondary font-semibold text-fg truncate">
              Finance Controls: UTR Verify, Settlements, Handover, Coupons &amp; Period Lock
            </span>
          </div>
          <span className="text-secondary font-semibold text-accent shrink-0">
            {open ? "Hide" : "Open"}
          </span>
        </button>
      )}

      {open && (
        <div
          className={`${
            collapsible ? "border-t border-line " : ""
          }p-4 sm:p-6 space-y-4 text-secondary`}
        >
          <SegmentedControl
            variant="underline"
            ariaLabel="Finance controls sections"
            value={tab}
            onChange={(val) => setTab(val)}
            options={[
              { value: "utr", label: "UPI UTR Verify" },
              { value: "settlements", label: "Settlements" },
              { value: "handover", label: "Cash Handover" },
              { value: "coupons", label: "Promo Coupons" },
              { value: "lock", label: "Period Lock" },
            ]}
          />

          {tab === "utr" && (
            <form onSubmit={handleVerifyUtr} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block font-medium text-fg mb-1.5">Student</label>
                <SelectDropdown
                  className="w-full"
                  value={utrStudentId}
                  onChange={(e) => setUtrStudentId(e.target.value)}
                  options={[
                    { value: "", label: "Select student..." },
                    ...students.slice(0, 60).map((s) => ({
                      value: s.id,
                      label: `${s.fullName} (${s.studentCode})`,
                    })),
                  ]}
                />
              </div>
              <div>
                <label className="block font-medium text-fg mb-1.5">UTR Reference</label>
                <input
                  type="text"
                  required
                  placeholder="432199887766"
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value)}
                  className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg font-mono text-base lg:text-sm focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
                />
              </div>
              <div>
                <label className="block font-medium text-fg mb-1.5">Amount (INR)</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  required
                  placeholder="1200"
                  value={utrAmount}
                  onChange={(e) => setUtrAmount(e.target.value)}
                  className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
                />
              </div>
              <Button type="submit" disabled={busy} size="lg">
                Approve &amp; Issue Receipt
              </Button>
            </form>
          )}

          {tab === "settlements" && (
            <div className="space-y-3">
              {canManageAccounting && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                  <input
                    type="number"
                    inputMode="numeric"
                    placeholder="Settled Amount (INR)"
                    value={settleAmount}
                    onChange={(e) => setSettleAmount(e.target.value)}
                    className="min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
                  />
                  <input
                    type="text"
                    placeholder="Bank Settlement UTR"
                    value={settleUtr}
                    onChange={(e) => setSettleUtr(e.target.value)}
                    className="min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg font-mono text-base lg:text-sm focus:outline-none focus:border-accent"
                  />
                  <Button
                    type="button"
                    disabled={busy}
                    size="lg"
                    onClick={() =>
                      void handleAccountingAction(
                        {
                          action: "SETTLE_BANK",
                          amountPaise: rupeesToPaise(Number(settleAmount) || 0),
                          utrNumber: settleUtr,
                        },
                        "Bank settlement reconciled."
                      )
                    }
                  >
                    Mark Settled
                  </Button>
                </div>
              )}
              {settlements.length > 0 && (
                <div className="divide-y divide-line border border-line rounded-control">
                  {settlements.slice(0, 5).map((s) => (
                    <div key={s.id} className="px-3 py-2 flex justify-between text-caption">
                      <span className="text-fg-2 tabular-nums">
                        {s.date} (<span className="font-mono">{s.utrNumber}</span>)
                      </span>
                      <span className="font-semibold text-ok tabular-nums">{formatPaise(s.amountPaise)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "handover" && (
            <div className="space-y-3">
              {canManageAccounting && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                  <input
                    type="number"
                    inputMode="numeric"
                    placeholder="Cash Amount (INR)"
                    value={handoverAmount}
                    onChange={(e) => setHandoverAmount(e.target.value)}
                    className="min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
                  />
                  <input
                    type="text"
                    placeholder="Handed Over To"
                    value={handoverOwner}
                    onChange={(e) => setHandoverOwner(e.target.value)}
                    className="min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
                  />
                  <Button
                    type="button"
                    disabled={busy}
                    size="lg"
                    onClick={() =>
                      void handleAccountingAction(
                        {
                          action: "CASH_HANDOVER",
                          amountPaise: rupeesToPaise(Number(handoverAmount) || 0),
                          toOwner: handoverOwner,
                        },
                        "Cash handover logged."
                      )
                    }
                  >
                    Record Handover
                  </Button>
                </div>
              )}
              {handovers.length > 0 && (
                <div className="divide-y divide-line border border-line rounded-control">
                  {handovers.slice(0, 5).map((h) => (
                    <div key={h.id} className="px-3 py-2 flex justify-between text-caption">
                      <span className="text-fg-2 tabular-nums">
                        {h.date}: {h.fromStaff} to {h.toOwner}
                      </span>
                      <span className="font-semibold text-fg tabular-nums">{formatPaise(h.amountPaise)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "coupons" && (
            <div className="space-y-3">
              <form onSubmit={handleCreateCoupon} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                <input
                  type="text"
                  required
                  placeholder="Code (e.g. EARLY20)"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  className="min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg font-mono text-base lg:text-sm focus:outline-none focus:border-accent"
                />
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={100}
                  required
                  placeholder="Discount %"
                  value={couponValue}
                  onChange={(e) => setCouponValue(e.target.value)}
                  className="min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
                />
                <Button type="submit" disabled={busy} size="lg">
                  Save Coupon
                </Button>
              </form>
              {coupons.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {coupons.map((c) => (
                    <span
                      key={c.code}
                      className="px-2.5 py-1 rounded-tag bg-sunken border border-line font-medium text-caption text-fg tabular-nums"
                    >
                      <span className="font-mono font-semibold">{c.code}</span> ({c.value}%)
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "lock" && (
            <div className="space-y-2.5">
              <p className="text-fg-2">
                Current Accounting Period Lock:{" "}
                <strong className="tabular-nums text-fg">
                  {periodLockDate || "Not locked"}
                </strong>
              </p>
              {canManageAccounting && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={lockInput}
                    onChange={(e) => setLockInput(e.target.value)}
                    className="min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    disabled={busy || !lockInput}
                    onClick={() =>
                      void handleAccountingAction(
                        { action: "LOCK_PERIOD", lockDate: lockInput },
                        `Locked accounting period through ${lockInput}.`
                      )
                    }
                    className={buttonClasses({ variant: "secondary", size: "lg" })}
                  >
                    Lock Through Date
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Section>
  );
}
