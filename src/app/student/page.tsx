"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  QrCode,
  Receipt,
  Calendar,
  PauseCircle,
  ShieldCheck,
  LogOut,
  CheckCircle2,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import type { AttendanceRecord, PaymentTransaction } from "@/types";

interface StudentPortalData {
  library: {
    name: string;
    branchName: string;
    address: string;
    openingHours: string;
  };
  student: {
    id: string;
    studentCode: string;
    fullName: string;
    maskedPhone: string;
    email: string;
    status: string;
    joinDate: string;
    depositPaise: number;
    activeMembership: {
      id: string;
      planName: string;
      shiftName: string;
      seatCode: string;
      startDate: string;
      endDate: string;
      balanceDuePaise?: number;
      balanceDue?: number;
      status: string;
    } | null;
  };
  dailyQrToken: string;
  dailyQrSvg?: string;
  activeSession: {
    seatCode: string;
    checkInTime: string;
    shiftName: string;
  } | null;
  payments: PaymentTransaction[];
  attendance: AttendanceRecord[];
  preferences: {
    whatsappServiceOptOut: boolean;
    whatsappMarketingOptOut: boolean;
  };
}

export default function StudentPortalPage() {
  const router = useRouter();
  const [data, setData] = useState<StudentPortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [qrInput, setQrInput] = useState("");
  const [pauseFrom, setPauseFrom] = useState("");
  const [pauseTo, setPauseTo] = useState("");
  const [pauseReason, setPauseReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [timerSec, setTimerSec] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setTimerSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const loadMe = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/me", { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/student/login");
        return;
      }
      const json = (await res.json()) as StudentPortalData & { error?: string };
      if (!res.ok) {
        setError(json.error || "Failed to load student profile.");
        return;
      }
      setData(json);
    } catch {
      setError("Network error while loading portal.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  const handleSelfQrToggle = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    setError(null);
    try {
      const res = await fetch("/api/student/attendance/qr-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qrCode: qrInput }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        action?: string;
        warning?: string | null;
        error?: string;
      };
      if (!res.ok || !json.success) {
        setError(json.error || "Unable to record attendance.");
        return;
      }
      setQrInput("");
      setStatusMsg(
        json.action === "CHECK_IN"
          ? `Checked in successfully${json.warning ? ` (${json.warning})` : ""}.`
          : "Checked out successfully."
      );
      await loadMe();
    } catch {
      setError("Network error during QR scan.");
    } finally {
      setBusy(false);
    }
  };

  const handlePauseRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    setError(null);
    try {
      const res = await fetch("/api/student/pause-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromDate: pauseFrom,
          toDate: pauseTo,
          reason: pauseReason,
        }),
      });
      const json = (await res.json()) as { success?: boolean; message?: string; error?: string };
      if (!res.ok || !json.success) {
        setError(json.error || "Pause request failed.");
        return;
      }
      setStatusMsg(json.message || "Pause request submitted.");
      setPauseFrom("");
      setPauseTo("");
      setPauseReason("");
    } catch {
      setError("Network error while submitting pause request.");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleConsent = async (
    purpose: "WHATSAPP_SERVICE" | "WHATSAPP_MARKETING",
    nextOptIn: boolean
  ) => {
    setBusy(true);
    try {
      const res = await fetch("/api/student/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose, optIn: nextOptIn }),
      });
      if (res.ok) {
        await loadMe();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/student/auth/logout", { method: "POST" });
    router.replace("/student/login");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] p-4 max-w-2xl mx-auto space-y-4">
        <div className="h-32 rounded-2xl bg-slate-200 animate-pulse" />
        <div className="h-48 rounded-2xl bg-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] p-4 flex items-center justify-center">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 max-w-md w-full space-y-3 text-center">
          <p className="text-sm font-bold text-[#0D2137]">Unable to load Student Portal</p>
          <p className="text-xs text-slate-600">{error || "Please sign in again."}</p>
          <button
            type="button"
            onClick={() => router.replace("/student/login")}
            className="min-h-[44px] px-4 rounded-xl bg-[#00A896] text-white text-xs font-semibold cursor-pointer"
          >
            Go to Student Login
          </button>
        </div>
      </div>
    );
  }

  const mem = data.student.activeMembership;
  const duePaise = mem?.balanceDuePaise ?? rupeesToPaise(mem?.balanceDue || 0);

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-12">
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-[#0D2137] truncate">{data.library.name}</h1>
            <p className="text-[11px] text-[#64748B] truncate">{data.library.branchName}</p>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-5 space-y-5">
        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* Digital ID Card */}
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-col sm:flex-row items-center justify-between gap-5">
          <div className="space-y-2 text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-2">
              <span className="font-mono text-xs font-bold text-[#008F80] bg-[#E6F7F5] px-2.5 py-0.5 rounded-full">
                {data.student.studentCode}
              </span>
              <Badge variant={data.student.status === "ACTIVE" ? "active" : "expiring"}>
                {data.student.status}
              </Badge>
            </div>
            <h2 className="text-lg font-bold text-[#0D2137]">{data.student.fullName}</h2>
            <p className="text-xs text-[#64748B] font-mono">Phone: {data.student.maskedPhone}</p>
            {mem ? (
              <div className="text-xs text-slate-700 space-y-0.5 pt-1">
                <div>
                  Seat <strong className="font-mono">{mem.seatCode}</strong> ({mem.shiftName})
                </div>
                <div className="font-mono text-[11px] text-slate-500">
                  {mem.planName} ({mem.startDate} to {mem.endDate})
                </div>
                {duePaise > 0 && (
                  <div className="text-red-700 font-semibold font-mono">
                    Balance Due: {formatPaise(duePaise)}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-amber-700 font-medium">No active seat pass</p>
            )}
          </div>

          <div className="p-3 rounded-xl border border-slate-200 bg-white shrink-0 flex flex-col items-center gap-1.5">
            {data.dailyQrSvg ? (
              <div
                className="w-[136px] h-[136px] flex items-center justify-center"
                dangerouslySetInnerHTML={{ __html: data.dailyQrSvg }}
              />
            ) : (
              <QrCode className="w-24 h-24 text-[#0D2137]" />
            )}
            <span className="text-[11px] font-mono text-slate-500">Daily Gate Pass</span>
          </div>
        </section>

        {/* Self QR Check-In / Check-Out */}
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0D2137] flex items-center gap-2">
              <QrCode className="w-4 h-4 text-[#00A896]" />
              <span>Desk / Gate QR Attendance</span>
            </h3>
            {data.activeSession && (
              <span className="text-[11px] font-mono text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                Checked in at {data.activeSession.checkInTime}
              </span>
            )}
          </div>
          <form onSubmit={handleSelfQrToggle} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="Optional branch QR code (leave blank to tap)"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
            />
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-4 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              {data.activeSession ? "Check Out Now" : "Check In Now"}
            </button>
          </form>
        </section>

        {/* Receipts & Payments */}
        <section className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[#00A896]" />
            <h3 className="text-sm font-bold text-[#0D2137]">Payment Receipts</h3>
          </div>
          {data.payments.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">No payments recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.payments.map((p) => (
                <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-[#0D2137]">{p.receiptNo}</div>
                    <div className="text-slate-500 truncate">
                      {p.planName} ({p.method})
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="font-bold text-[#0D2137]">
                      {formatPaise(p.amountPaise ?? rupeesToPaise(p.amount))}
                    </div>
                    <div className="text-[11px] text-slate-500">{p.date.slice(0, 10)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Attendance */}
        <section className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#00A896]" />
            <h3 className="text-sm font-bold text-[#0D2137]">Recent Attendance</h3>
          </div>
          {data.attendance.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">No attendance logs yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.attendance.slice(0, 10).map((a) => (
                <div key={a.id} className="px-5 py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-[#0D2137]">{a.type}</span>
                    <span className="text-slate-500 ml-2 font-mono">{a.seatCode}</span>
                  </div>
                  <span className="font-mono text-slate-600 tabular-nums">
                    {a.date} {a.timestamp}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Request Pass Pause */}
        {mem && (
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#0D2137] flex items-center gap-2">
              <PauseCircle className="w-4 h-4 text-amber-600" />
              <span>Request Pass Pause</span>
            </h3>
            <form onSubmit={handlePauseRequest} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs items-end">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">From</label>
                <input
                  type="date"
                  required
                  value={pauseFrom}
                  onChange={(e) => setPauseFrom(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">To</label>
                <input
                  type="date"
                  required
                  value={pauseTo}
                  onChange={(e) => setPauseTo(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Reason</label>
                <input
                  type="text"
                  placeholder="Exam / travel"
                  value={pauseReason}
                  onChange={(e) => setPauseReason(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base sm:text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] px-4 rounded-xl border border-[#00A896] text-[#008F80] font-semibold hover:bg-[#E6F7F5] cursor-pointer"
              >
                Submit Request
              </button>
            </form>
          </section>
        )}

        {/* Focus Study Timer (STU-08) */}
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0D2137]">Focus Study Timer</h3>
            <span className="font-mono text-base font-bold text-[#008F80] tabular-nums">
              {String(Math.floor(timerSec / 60)).padStart(2, "0")}:
              {String(timerSec % 60).padStart(2, "0")}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className="min-h-[44px] px-4 rounded-xl bg-[#00A896] text-white font-semibold cursor-pointer"
            >
              {timerRunning ? "Pause" : "Start 25m Focus"}
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setTimerSec(25 * 60);
              }}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-slate-700 font-semibold cursor-pointer"
            >
              Reset
            </button>
          </div>
        </section>

        {/* DPDP & WhatsApp Preferences */}
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-[#0D2137] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#00A896]" />
            <span>Communication &amp; DPDP Consent</span>
          </h3>
          <label className="min-h-[44px] flex items-center justify-between gap-3 cursor-pointer">
            <span className="text-slate-700 font-medium">
              WhatsApp renewal &amp; fee reminders
            </span>
            <input
              type="checkbox"
              checked={!data.preferences.whatsappServiceOptOut}
              onChange={(e) => void handleToggleConsent("WHATSAPP_SERVICE", e.target.checked)}
              className="w-4 h-4 accent-[#00A896]"
            />
          </label>
        </section>
      </main>
    </div>
  );
}
