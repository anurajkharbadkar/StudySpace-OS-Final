"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BookOpen, KeyRound, Phone, ArrowLeft } from "lucide-react";

export default function StudentLoginPage() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [devHint, setDevHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/student/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        devOtpHint?: string;
      };
      if (!res.ok || !data.success) {
        setError(data.error || "Unable to send OTP.");
        return;
      }
      setDevHint(data.devOtpHint || null);
      setStep("otp");
    } catch {
      setError("Network error while requesting OTP.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/student/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, otp }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        setError(data.error || "Invalid OTP code.");
        return;
      }
      router.push("/student");
    } catch {
      setError("Network error while verifying OTP.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#00A896] text-white flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#0D2137]">Student Portal</h1>
              <p className="text-xs text-[#64748B]">Digital ID, receipts &amp; QR check-in</p>
            </div>
          </div>
          <Link
            href="/"
            className="min-h-[44px] px-2.5 inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#0D2137]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Home</span>
          </Link>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium"
          >
            {error}
          </div>
        )}

        {devHint && (
          <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-800 font-mono">
            Dev OTP code: <strong>{devHint}</strong>
          </div>
        )}

        {step === "phone" ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <div>
              <label
                htmlFor="student-phone"
                className="block text-xs font-semibold text-[#0D2137] mb-1.5"
              >
                Registered Mobile Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="student-phone"
                  type="tel"
                  inputMode="numeric"
                  required
                  placeholder="9876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-[#CBD5E1] bg-white font-mono text-base sm:text-xs text-[#0D2137] focus:outline-hidden focus:border-[#00A896]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {busy ? "Sending OTP..." : "Send 6-Digit OTP"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label
                htmlFor="student-otp"
                className="block text-xs font-semibold text-[#0D2137] mb-1.5"
              >
                Enter 6-Digit OTP
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="student-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  placeholder="123456"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-[#CBD5E1] bg-white font-mono tracking-widest text-base sm:text-xs text-[#0D2137] focus:outline-hidden focus:border-[#00A896]"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setStep("phone");
                  setOtp("");
                  setDevHint(null);
                }}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 min-h-[44px] rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {busy ? "Verifying..." : "Verify & Sign In"}
              </button>
            </div>
          </form>
        )}

        <p className="text-[11px] text-slate-500 text-center">
          Are you library staff?{" "}
          <Link href="/login" className="font-semibold text-[#008F80] hover:underline">
            Desk Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
