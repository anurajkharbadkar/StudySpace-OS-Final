"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BookOpen, KeyRound, Phone, ArrowLeft } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";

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
    <div className="min-h-screen bg-page flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-surface rounded-container border border-line elevation-1 p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-control bg-brand text-white flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-section font-semibold text-fg">Student Portal</h1>
              <p className="text-secondary text-fg-2">Digital ID, receipts &amp; QR check-in</p>
            </div>
          </div>
          <Link
            href="/"
            className={buttonClasses({ variant: "ghost", size: "md" })}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Home</span>
          </Link>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-container bg-bad-tint border border-bad/30 text-secondary text-bad font-medium"
          >
            {error}
          </div>
        )}

        {devHint && (
          <div className="p-3 rounded-container bg-accent-soft border border-accent/30 text-secondary text-accent font-mono">
            Dev OTP code: <strong>{devHint}</strong>
          </div>
        )}

        {step === "phone" ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <div>
              <label
                htmlFor="student-phone"
                className="block text-secondary font-semibold text-fg mb-1.5"
              >
                Registered Mobile Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="student-phone"
                  type="tel"
                  inputMode="numeric"
                  required
                  placeholder="9876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full min-h-11 lg:min-h-10 pl-10 pr-3 rounded-control border border-line-strong bg-surface tabular-nums text-base sm:text-sm text-fg focus:outline-none focus:border-accent"
                />
              </div>
            </div>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={busy}
              className="w-full justify-center"
            >
              {busy ? "Sending OTP..." : "Send 6-Digit OTP"}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label
                htmlFor="student-otp"
                className="block text-secondary font-semibold text-fg mb-1.5"
              >
                Enter 6-Digit OTP
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="student-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  placeholder="123456"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  className="w-full min-h-11 lg:min-h-10 pl-10 pr-3 rounded-control border border-line-strong bg-surface font-mono tracking-widest text-base sm:text-sm text-fg focus:outline-none focus:border-accent"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => {
                  setStep("phone");
                  setOtp("");
                  setDevHint(null);
                }}
              >
                Back
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={busy}
                className="flex-1 justify-center"
              >
                {busy ? "Verifying..." : "Verify & Sign In"}
              </Button>
            </div>
          </form>
        )}

        <p className="text-overline text-fg-2 text-center">
          Are you library staff?{" "}
          <Link href="/login" className="font-semibold text-accent hover:underline">
            Desk Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
