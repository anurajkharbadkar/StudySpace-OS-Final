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
import { Button } from "@/components/ui/Button";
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
      <div className="min-h-screen bg-page p-4 max-w-2xl mx-auto space-y-4">
        <div className="h-32 rounded-container bg-sunken animate-pulse" />
        <div className="h-48 rounded-container bg-sunken animate-pulse" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-page p-4 flex items-center justify-center">
        <div className="bg-surface rounded-container border border-line p-6 max-w-md w-full space-y-3 text-center">
          <p className="text-section font-semibold text-fg">Unable to load Student Portal</p>
          <p className="text-secondary text-fg-2">{error || "Please sign in again."}</p>
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={() => router.replace("/student/login")}
          >
            Go to Student Login
          </Button>
        </div>
      </div>
    );
  }

  const mem = data.student.activeMembership;
  const duePaise = mem?.balanceDuePaise ?? rupeesToPaise(mem?.balanceDue || 0);

  return (
    <div className="min-h-screen bg-page pb-12">
      <header className="h-14 bg-surface border-b border-line sticky top-0 z-30">
        <div className="max-w-3xl mx-auto h-full px-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-base font-semibold tracking-tight text-fg truncate">
              {data.library.name}
            </h1>
            <p className="text-caption text-fg-3 truncate">
              {data.library.branchName}
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void handleLogout()}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </Button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-5 space-y-5">
        {error && (
          <div role="alert" className="p-3 rounded-container bg-bad-tint border border-bad/30 text-secondary text-bad font-medium">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="p-3 rounded-container bg-ok-tint border border-ok/30 text-secondary text-ok font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* Digital ID Card */}
        <section className="bg-surface rounded-container border border-line p-5 flex flex-col sm:flex-row items-center justify-between gap-5">
          <div className="space-y-2 text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-2">
              <span className="font-mono text-overline font-semibold text-accent bg-accent-soft px-2.5 h-5.5 inline-flex items-center rounded-pill">
                {data.student.studentCode}
              </span>
              <Badge variant={data.student.status === "ACTIVE" ? "active" : "expiring"} appearance="pill">
                {data.student.status}
              </Badge>
            </div>
            <h2 className="text-page-title font-semibold text-fg">{data.student.fullName}</h2>
            <p className="text-secondary text-fg-2 tabular-nums">Phone: {data.student.maskedPhone}</p>
            {mem ? (
              <div className="text-secondary text-fg-2 space-y-0.5 pt-1">
                <div>
                  Seat <strong className="font-mono text-fg">{mem.seatCode}</strong> ({mem.shiftName})
                </div>
                <div className="tabular-nums text-overline text-fg-3">
                  {mem.planName} ({mem.startDate} to {mem.endDate})
                </div>
                {duePaise > 0 && (
                  <div className="text-bad font-semibold tabular-nums">
                    Balance Due: {formatPaise(duePaise)}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-secondary text-warn font-medium">No active seat pass</p>
            )}
          </div>

          <div className="p-3 rounded-container border border-line bg-white shrink-0 flex flex-col items-center gap-1.5">
            {data.dailyQrSvg ? (
              <div
                className="w-34 h-34 flex items-center justify-center"
                dangerouslySetInnerHTML={{ __html: data.dailyQrSvg }}
              />
            ) : (
              <QrCode className="w-24 h-24 text-navy" />
            )}
            <span className="text-overline font-medium text-fg-3">Daily Gate Pass</span>
          </div>
        </section>

        {/* Self QR Check-In / Check-Out */}
        <section className="bg-surface rounded-container border border-line p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-section font-semibold text-fg flex items-center gap-2">
              <QrCode className="w-4 h-4 text-brand" />
              <span>Desk / Gate QR Attendance</span>
            </h3>
            {data.activeSession && (
              <span className="text-overline tabular-nums text-ok bg-ok-tint px-2.5 h-5.5 inline-flex items-center rounded-pill">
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
              className="flex-1 min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg font-mono text-base sm:text-sm outline-none focus:border-accent"
            />
            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={busy}
              className="shrink-0"
            >
              {data.activeSession ? "Check Out Now" : "Check In Now"}
            </Button>
          </form>
        </section>

        {/* Receipts & Payments */}
        <section className="bg-surface rounded-container border border-line overflow-hidden">
          <div className="px-5 py-3.5 border-b border-line flex items-center gap-2">
            <Receipt className="w-4 h-4 text-brand" />
            <h3 className="text-section font-semibold text-fg">Payment Receipts</h3>
          </div>
          {data.payments.length === 0 ? (
            <p className="p-5 text-secondary text-fg-3">No payments recorded yet.</p>
          ) : (
            <div className="divide-y divide-line">
              {data.payments.map((p) => (
                <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3 text-secondary">
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-fg">{p.receiptNo}</div>
                    <div className="text-fg-2 truncate">
                      {p.planName} ({p.method})
                    </div>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <div className="font-semibold text-fg">
                      {formatPaise(p.amountPaise ?? rupeesToPaise(p.amount))}
                    </div>
                    <div className="text-overline text-fg-3">{p.date.slice(0, 10)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Attendance */}
        <section className="bg-surface rounded-container border border-line overflow-hidden">
          <div className="px-5 py-3.5 border-b border-line flex items-center gap-2">
            <Calendar className="w-4 h-4 text-brand" />
            <h3 className="text-section font-semibold text-fg">Recent Attendance</h3>
          </div>
          {data.attendance.length === 0 ? (
            <p className="p-5 text-secondary text-fg-3">No attendance logs yet.</p>
          ) : (
            <div className="divide-y divide-line">
              {data.attendance.slice(0, 10).map((a) => (
                <div key={a.id} className="px-5 py-2.5 flex items-center justify-between text-secondary">
                  <div>
                    <span className="font-semibold text-fg">{a.type}</span>
                    <span className="text-fg-2 ml-2 font-mono">{a.seatCode}</span>
                  </div>
                  <span className="text-fg-2 tabular-nums">
                    {a.date} {a.timestamp}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Request Pass Pause */}
        {mem && (
          <section className="bg-surface rounded-container border border-line p-5 space-y-3">
            <h3 className="text-section font-semibold text-fg flex items-center gap-2">
              <PauseCircle className="w-4 h-4 text-warn" />
              <span>Request Pass Pause</span>
            </h3>
            <form onSubmit={handlePauseRequest} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-secondary items-end">
              <div>
                <label className="block font-semibold text-fg-2 mb-1">From</label>
                <input
                  type="date"
                  required
                  value={pauseFrom}
                  onChange={(e) => setPauseFrom(e.target.value)}
                  className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base sm:text-sm outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block font-semibold text-fg-2 mb-1">To</label>
                <input
                  type="date"
                  required
                  value={pauseTo}
                  onChange={(e) => setPauseTo(e.target.value)}
                  className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base sm:text-sm outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block font-semibold text-fg-2 mb-1">Reason</label>
                <input
                  type="text"
                  placeholder="Exam / travel"
                  value={pauseReason}
                  onChange={(e) => setPauseReason(e.target.value)}
                  className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm outline-none focus:border-accent"
                />
              </div>
              <Button
                type="submit"
                variant="secondary"
                size="lg"
                disabled={busy}
                className="border-accent text-accent hover:bg-accent-soft"
              >
                Submit Request
              </Button>
            </form>
          </section>
        )}

        {/* Focus Study Timer (STU-08) */}
        <section className="bg-surface rounded-container border border-line p-5 space-y-3 text-secondary">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-section font-semibold text-fg">Focus Study Timer</h3>
            <span className="text-base font-semibold text-accent tabular-nums">
              {String(Math.floor(timerSec / 60)).padStart(2, "0")}:
              {String(timerSec % 60).padStart(2, "0")}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => setTimerRunning((r) => !r)}
              className={timerRunning ? "" : "border-accent text-accent bg-accent-soft"}
            >
              {timerRunning ? "Pause" : "Start 25m Focus"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => {
                setTimerRunning(false);
                setTimerSec(25 * 60);
              }}
            >
              Reset
            </Button>
          </div>
        </section>

        {/* DPDP & WhatsApp Preferences */}
        <section className="bg-surface rounded-container border border-line p-5 space-y-3 text-secondary">
          <h3 className="text-section font-semibold text-fg flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-brand" />
            <span>Communication &amp; DPDP Consent</span>
          </h3>
          <label className="min-h-11 flex items-center justify-between gap-3 cursor-pointer">
            <span className="text-fg font-medium">
              WhatsApp renewal &amp; fee reminders
            </span>
            <input
              type="checkbox"
              checked={!data.preferences.whatsappServiceOptOut}
              onChange={(e) => void handleToggleConsent("WHATSAPP_SERVICE", e.target.checked)}
              className="w-4 h-4 accent-accent"
            />
          </label>
        </section>
      </main>
    </div>
  );
}
