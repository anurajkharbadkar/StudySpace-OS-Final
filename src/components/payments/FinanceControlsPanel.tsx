"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShieldCheck, Lock, Landmark, HandCoins, Tag, QrCode } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { formatPaise, rupeesToPaise } from "@/lib/money";

export function FinanceControlsPanel() {
  const { students, showToast, retryHydration, hasUserPermission } = useStudySpace();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"utr" | "settlements" | "handover" | "coupons" | "lock">("utr");
  const [busy, setBusy] = useState(false);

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
    <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full min-h-[48px] px-4 sm:px-6 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#00A896]" />
          <span className="text-xs font-bold text-[#0D2137]">
            Finance Controls: UTR Verify, Settlements, Handover, Coupons &amp; Period Lock
          </span>
        </div>
        <span className="text-xs font-semibold text-[#008F80]">
          {open ? "Hide" : "Open"}
        </span>
      </button>

      {open && (
        <div className="border-t border-[#E2E8F0] p-4 sm:p-6 space-y-4 text-xs">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["utr", "UPI UTR Verify", QrCode],
                ["settlements", "Settlements", Landmark],
                ["handover", "Cash Handover", HandCoins],
                ["coupons", "Promo Coupons", Tag],
                ["lock", "Period Lock", Lock],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`min-h-[36px] px-3 rounded-xl inline-flex items-center gap-1.5 font-semibold border cursor-pointer ${
                  tab === id
                    ? "bg-[#E6F7F5] border-[#00A896] text-[#008F80]"
                    : "bg-white border-slate-200 text-slate-600"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {tab === "utr" && (
            <form onSubmit={handleVerifyUtr} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Student</label>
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
                <label className="block font-semibold text-slate-600 mb-1">UTR Reference</label>
                <input
                  type="text"
                  required
                  placeholder="432199887766"
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Amount (INR)</label>
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="1200"
                  value={utrAmount}
                  onChange={(e) => setUtrAmount(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] px-4 rounded-xl bg-[#00A896] text-white font-semibold cursor-pointer"
              >
                Approve &amp; Issue Receipt
              </button>
            </form>
          )}

          {tab === "settlements" && (
            <div className="space-y-3">
              {canManageAccounting && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                  <input
                    type="number"
                    placeholder="Settled Amount (INR)"
                    value={settleAmount}
                    onChange={(e) => setSettleAmount(e.target.value)}
                    className="min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Bank Settlement UTR"
                    value={settleUtr}
                    onChange={(e) => setSettleUtr(e.target.value)}
                    className="min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
                  />
                  <button
                    type="button"
                    disabled={busy}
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
                    className="min-h-[44px] px-4 rounded-xl bg-[#00A896] text-white font-semibold cursor-pointer"
                  >
                    Mark Settled
                  </button>
                </div>
              )}
              {settlements.length > 0 && (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {settlements.slice(0, 5).map((s) => (
                    <div key={s.id} className="px-3 py-2 flex justify-between font-mono">
                      <span>{s.date} ({s.utrNumber})</span>
                      <span className="font-bold text-emerald-700">{formatPaise(s.amountPaise)}</span>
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
                    placeholder="Cash Amount (INR)"
                    value={handoverAmount}
                    onChange={(e) => setHandoverAmount(e.target.value)}
                    className="min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Handed Over To"
                    value={handoverOwner}
                    onChange={(e) => setHandoverOwner(e.target.value)}
                    className="min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
                  />
                  <button
                    type="button"
                    disabled={busy}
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
                    className="min-h-[44px] px-4 rounded-xl bg-[#00A896] text-white font-semibold cursor-pointer"
                  >
                    Record Handover
                  </button>
                </div>
              )}
              {handovers.length > 0 && (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {handovers.slice(0, 5).map((h) => (
                    <div key={h.id} className="px-3 py-2 flex justify-between font-mono">
                      <span>{h.date}: {h.fromStaff} to {h.toOwner}</span>
                      <span className="font-bold">{formatPaise(h.amountPaise)}</span>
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
                  className="min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
                />
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  placeholder="Discount %"
                  value={couponValue}
                  onChange={(e) => setCouponValue(e.target.value)}
                  className="min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[44px] px-4 rounded-xl bg-[#00A896] text-white font-semibold cursor-pointer"
                >
                  Save Coupon
                </button>
              </form>
              {coupons.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {coupons.map((c) => (
                    <span
                      key={c.code}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 font-mono font-semibold text-[#0D2137]"
                    >
                      {c.code} ({c.value}%)
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "lock" && (
            <div className="space-y-2.5">
              <p className="text-slate-600">
                Current Accounting Period Lock:{" "}
                <strong className="font-mono text-[#0D2137]">
                  {periodLockDate || "Not locked"}
                </strong>
              </p>
              {canManageAccounting && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={lockInput}
                    onChange={(e) => setLockInput(e.target.value)}
                    className="min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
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
                    className="min-h-[44px] px-4 rounded-xl bg-[#0D2137] text-white font-semibold cursor-pointer"
                  >
                    Lock Through Date
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
