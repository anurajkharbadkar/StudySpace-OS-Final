"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";

interface ProfileChoice {
  studentId: string;
  tenantId: string;
  firstName: string;
  libraryName: string;
  libraryCode: string;
  studentCode: string;
  role: "STUDENT" | "GUARDIAN";
}

type LoginStep =
  | "login"
  | "setupPassword"
  | "forgotPhone"
  | "forgotOtp"
  | "otpPhone"
  | "otpVerify"
  | "chooser"
  | "idle90d";

function StudentLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const libScope = searchParams.get("lib") || "";
  const activateToken = searchParams.get("activate") || "";
  const handoffToken = searchParams.get("handoff") || "";

  const [step, setStep] = useState<LoginStep>("login");

  // Password login state
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Setup link & Reset Password state
  const [phoneConfirm, setPhoneConfirm] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);

  // OTP state (for Forgot Password or optional OTP sign-in)
  const [otpPhone, setOtpPhone] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [channel, setChannel] = useState<"WHATSAPP" | "SMS">("WHATSAPP");
  const [resendCountdown, setResendCountdown] = useState(0);
  const [devHint, setDevHint] = useState<string | null>(null);

  const [sharedDevice, setSharedDevice] = useState(false);
  const [studentCodeChallenge, setStudentCodeChallenge] = useState("");
  const [chooserMode, setChooserMode] = useState<"LOGIN" | "RESET">("LOGIN");
  const [resetStudentId, setResetStudentId] = useState("");

  const [inviteInfo, setInviteInfo] = useState<{
    firstName: string;
    maskedPhone: string;
    libraryName: string;
    branchCode: string;
    tenantId: string;
    alreadyHasPassword: boolean;
  } | null>(null);
  const [profiles, setProfiles] = useState<ProfileChoice[]>([]);
  const [pendingStudentId, setPendingStudentId] = useState("");
  const [deskPhone, setDeskPhone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Instant 1-tap handoff after /join/[branchCode]
  useEffect(() => {
    if (!handoffToken) return;
    let active = true;
    setBusy(true);
    fetch("/api/student/auth/activate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: handoffToken }),
    })
      .then(async (res) => {
        if (!active) return;
        const data = (await res.json()) as { success?: boolean; error?: string };
        if (res.ok && data.success) {
          router.replace("/student");
        } else {
          setError(data.error || "Sign in with your mobile number or password.");
          setBusy(false);
        }
      })
      .catch(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [handoffToken, router]);

  // Pre-fill staff 24h Invite / Password Setup link (?activate=...)
  useEffect(() => {
    if (!activateToken) {
      setStep((s) => (s === "setupPassword" ? "login" : s));
      return;
    }
    let active = true;
    fetch(`/api/student/auth/activate?token=${encodeURIComponent(activateToken)}`)
      .then(async (res) => {
        if (!active) return;
        const data = (await res.json()) as {
          success?: boolean;
          maskedPhone?: string;
          firstName?: string;
          libraryName?: string;
          branchCode?: string;
          tenantId?: string;
          alreadyHasPassword?: boolean;
          error?: string;
        };
        if (res.ok && data.success) {
          setInviteInfo({
            firstName: data.firstName || "Student",
            maskedPhone: data.maskedPhone || "******",
            libraryName: data.libraryName || "StudySpace Library",
            branchCode: data.branchCode || "",
            tenantId: data.tenantId || "",
            alreadyHasPassword: Boolean(data.alreadyHasPassword),
          });
          setStep("setupPassword");
          setInfoMsg(
            data.alreadyHasPassword
              ? `Welcome back, ${data.firstName}. Enter your registered mobile number and choose a new password.`
              : `Welcome, ${data.firstName}. Confirm your registered mobile number and create a password to open your app.`
          );
        } else if (data.error) {
          setError(data.error);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activateToken]);

  useEffect(() => {
    if (resendCountdown <= 0) return;
    const t = setTimeout(() => setResendCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCountdown]);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDeskPhone(null);
    setBusy(true);
    try {
      const res = await fetch("/api/student/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          branchCode: libScope || undefined,
          sharedDevice,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        requiresProfileChoice?: boolean;
        profiles?: ProfileChoice[];
        deskPhone?: string;
        error?: string;
      };
      if (!res.ok || !data.success) {
        setError(data.error || "Sign-in failed.");
        if (data.deskPhone) setDeskPhone(data.deskPhone);
        return;
      }
      if (data.requiresProfileChoice && data.profiles) {
        setProfiles(data.profiles);
        setChooserMode("LOGIN");
        setStep("chooser");
        return;
      }
      router.push("/student");
    } catch {
      setError("Network error while signing in.");
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteInviteSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.trim().length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/student/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: activateToken,
          phoneConfirm: phoneConfirm.trim(),
          password: newPassword,
          sharedDevice,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        deskPhone?: string;
        error?: string;
      };
      if (!res.ok || !data.success) {
        setError(data.error || "Could not complete password setup.");
        if (data.deskPhone) setDeskPhone(data.deskPhone);
        return;
      }
      router.replace("/student");
    } catch {
      setError("Network error while setting up your password.");
    } finally {
      setBusy(false);
    }
  };

  const requestOtp = async (
    targetPhone: string,
    preferredChannel: "WHATSAPP" | "SMS",
    purpose: "RESET" | "LOGIN"
  ) => {
    setError(null);
    setDevHint(null);
    setBusy(true);
    try {
      const res = await fetch("/api/student/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: targetPhone.trim(),
          branchCode: libScope || inviteInfo?.branchCode || undefined,
          channel: preferredChannel,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        devOtpHint?: string;
        resendAfterSeconds?: number;
        blockedHint?: string;
      };
      if (!res.ok || !data.success) {
        setError(data.error || "Could not send verification code.");
        return;
      }
      if (data.blockedHint) setDeskPhone(data.blockedHint);
      if (data.devOtpHint) setDevHint(data.devOtpHint);
      setResendCountdown(data.resendAfterSeconds ?? 30);
      setStep(purpose === "RESET" ? "forgotOtp" : "otpVerify");
    } catch {
      setError("Network error. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent, chosenId?: string) => {
    e.preventDefault();
    setError(null);
    if (newPassword.trim().length < 6) {
      setError("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/student/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: otpPhone.trim(),
          otp: otpCode.trim(),
          newPassword,
          sharedDevice,
          ...(chosenId || resetStudentId ? { studentId: chosenId || resetStudentId } : {}),
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        requiresProfileChoice?: boolean;
        profiles?: ProfileChoice[];
        deskPhone?: string;
        error?: string;
      };
      if (!res.ok || !data.success) {
        setError(data.error || "Could not reset password.");
        if (data.deskPhone) setDeskPhone(data.deskPhone);
        return;
      }
      if (data.requiresProfileChoice && data.profiles) {
        setProfiles(data.profiles);
        setChooserMode("RESET");
        setStep("chooser");
        return;
      }
      router.replace("/student");
    } catch {
      setError("Network error while resetting password.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtpSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/student/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: otpPhone.trim(),
          otp: otpCode.trim(),
          sharedDevice,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        requiresProfileChoice?: boolean;
        requiresStudentCode?: boolean;
        profiles?: ProfileChoice[];
        deskPhone?: string;
        error?: string;
      };
      if (!res.ok || !data.success) {
        setError(data.error || "Verification failed.");
        if (data.deskPhone) setDeskPhone(data.deskPhone);
        return;
      }
      if (data.requiresProfileChoice && data.profiles) {
        setProfiles(data.profiles);
        setChooserMode("LOGIN");
        setStep("chooser");
        return;
      }
      if (data.requiresStudentCode) {
        setStep("idle90d");
        return;
      }
      router.push("/student");
    } catch {
      setError("Network error while verifying code.");
    } finally {
      setBusy(false);
    }
  };

  const handleChooseProfile = async (p: ProfileChoice, codeChallenge?: string) => {
    setError(null);
    if (chooserMode === "RESET") {
      setResetStudentId(p.studentId);
      setStep("forgotOtp");
      setBusy(true);
      try {
        const res = await fetch("/api/student/auth/reset-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: p.studentId,
            newPassword,
            sharedDevice,
          }),
        });
        const data = (await res.json()) as {
          success?: boolean;
          deskPhone?: string;
          error?: string;
        };
        if (!res.ok || !data.success) {
          setError(data.error || "Could not update password.");
          if (data.deskPhone) setDeskPhone(data.deskPhone);
          return;
        }
        router.replace("/student");
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/student/auth/choose-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: p.studentId,
          tenantId: p.tenantId,
          sharedDevice,
          ...(codeChallenge ? { studentCodeChallenge: codeChallenge } : {}),
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        requiresStudentCode?: boolean;
        deskPhone?: string;
        error?: string;
      };
      if (!res.ok || !data.success) {
        setError(data.error || "Could not open profile.");
        if (data.deskPhone) setDeskPhone(data.deskPhone);
        return;
      }
      if (data.requiresStudentCode) {
        setPendingStudentId(p.studentId);
        setStep("idle90d");
        return;
      }
      router.push("/student");
    } catch {
      setError("Network error while selecting profile.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyIdleStudentCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = profiles.find((p) => p.studentId === pendingStudentId) || profiles[0];
    if (target) {
      await handleChooseProfile(target, studentCodeChallenge);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/student/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: otpPhone.trim(),
          otp: otpCode.trim(),
          sharedDevice,
          studentCodeChallenge: studentCodeChallenge.trim(),
        }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        setError(data.error || "Student code did not match.");
        return;
      }
      router.push("/student");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-page flex items-center justify-center p-4">
      <div className="w-full max-w-[440px] bg-surface rounded-card border border-line p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-control bg-accent text-on-accent flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-page-title font-bold text-ink truncate">
                {inviteInfo?.libraryName || "Student App"}
              </h1>
              <p className="text-secondary text-ink-2">
                {libScope ? `Branch ${libScope}` : "Digital pass, QR check-in & fees"}
              </p>
            </div>
          </div>
          <Link href="/" className={`${buttonClasses({ variant: "ghost", size: "sm" })} shrink-0`}>
            <ArrowLeft className="w-4 h-4" />
            <span>Home</span>
          </Link>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-container bg-bad-tint border border-bad/30 text-caption text-bad space-y-1 font-medium"
          >
            <p>{error}</p>
            {deskPhone && (
              <p className="text-fg-2 tabular-nums">
                Library desk:{" "}
                <a href={`tel:${deskPhone}`} className="text-accent font-semibold underline">
                  {deskPhone}
                </a>
              </p>
            )}
          </div>
        )}

        {infoMsg && !error && (
          <div className="p-3 rounded-container bg-info-tint border border-line text-caption text-fg-2">
            {infoMsg}
          </div>
        )}

        {devHint && (
          <div className="p-3 rounded-container bg-ok-tint border border-line text-caption text-ok font-medium tabular-nums">
            Sandbox code (not sent in production): <strong className="font-mono">{devHint}</strong>
          </div>
        )}

        {/* Default Password Login */}
        {step === "login" && (
          <form onSubmit={handlePasswordLogin} className="space-y-4">
            <div>
              <label htmlFor="student-identifier" className="block text-caption font-semibold text-fg mb-1.5">
                Mobile Number or Student Code
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="student-identifier"
                  type="text"
                  autoComplete="username"
                  required
                  placeholder="9876543210 or APX-1012"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full min-h-12 pl-9 pr-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm outline-none focus:border-accent"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="student-password" className="text-secondary font-medium text-ink-2">
                  Password
                </label>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() => {
                    setError(null);
                    setInfoMsg(null);
                    const digits = identifier.replace(/\D/g, "").slice(-10);
                    if (digits.length === 10) setOtpPhone(digits);
                    setStep("forgotPhone");
                  }}
                >
                  Forgot password?
                </Button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-ink-3 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="student-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-12 pl-10 pr-12 rounded-control border-[1.5px] border-line-strong bg-surface text-ink text-input font-medium outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-0.5 top-1/2 -translate-y-1/2"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </Button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-secondary text-ink-2 cursor-pointer min-h-11">
              <input
                type="checkbox"
                checked={sharedDevice}
                onChange={(e) => setSharedDevice(e.target.checked)}
                className="w-4 h-4 accent-accent"
              />
              <span>This is a shared device (sign out automatically after 12 hours)</span>
            </label>

            <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full justify-center">
              Sign In
            </Button>

            <div className="pt-2 border-t border-line flex flex-col items-center gap-1.5 text-center text-secondary text-ink-3">
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => {
                  setError(null);
                  setInfoMsg(null);
                  setStep("otpPhone");
                }}
              >
                Sign in with OTP code instead
              </Button>
              <span>First time? Ask your library desk for a 24h Invite Link.</span>
            </div>
          </form>
        )}

        {/* First-time Password Setup from 24h Staff Invite Link */}
        {step === "setupPassword" && (
          <form onSubmit={handleCompleteInviteSetup} className="space-y-4">
            {inviteInfo && (
              <p className="text-caption text-fg-2 tabular-nums">
                Registered mobile ending in <strong className="font-mono text-fg">{inviteInfo.maskedPhone}</strong>
              </p>
            )}

            <div>
              <label htmlFor="setup-phone-confirm" className="block text-caption font-semibold text-fg mb-1.5">
                Confirm your 10-digit Mobile Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="setup-phone-confirm"
                  type="tel"
                  inputMode="numeric"
                  required
                  placeholder="10-digit registered mobile"
                  value={phoneConfirm}
                  onChange={(e) => setPhoneConfirm(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  className="w-full min-h-12 pl-9 pr-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base sm:text-sm outline-none focus:border-accent"
                />
              </div>
            </div>

            <div>
              <label htmlFor="setup-password" className="block text-caption font-semibold text-fg mb-1.5">
                Create Password (min 6 characters)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="setup-password"
                  type={showNewPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  placeholder="Choose a strong password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full min-h-12 pl-10 pr-12 rounded-control border-[1.5px] border-line-strong bg-surface text-ink text-input font-medium outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={showNewPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowNewPassword((v) => !v)}
                  className="absolute right-0.5 top-1/2 -translate-y-1/2"
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </Button>
              </div>
            </div>

            <div>
              <label htmlFor="setup-password-confirm" className="block text-caption font-semibold text-fg mb-1.5">
                Confirm Password
              </label>
              <input
                id="setup-password-confirm"
                type={showNewPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={6}
                placeholder="Re-enter your password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                className="w-full min-h-12 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm outline-none focus:border-accent"
              />
            </div>

            <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full min-h-12 justify-center">
              Set Password &amp; Open Portal
            </Button>
          </form>
        )}

        {/* Forgot Password Step 1: Enter Phone & Send Reset OTP */}
        {step === "forgotPhone" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void requestOtp(otpPhone, channel, "RESET");
            }}
            className="space-y-4"
          >
            <div>
              <h2 className="text-sm font-semibold text-fg">Reset your password via OTP</h2>
              <p className="text-caption text-fg-2 mt-0.5">
                Enter your registered 10-digit mobile number to receive a reset code. No OTP delivery? Ask reception for a Setup Link.
              </p>
            </div>

            <div>
              <label htmlFor="forgot-phone" className="block text-caption font-semibold text-fg mb-1.5">
                Registered Mobile Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="forgot-phone"
                  type="tel"
                  inputMode="numeric"
                  required
                  placeholder="9876543210"
                  value={otpPhone}
                  onChange={(e) => setOtpPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  className="w-full min-h-12 pl-9 pr-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base sm:text-sm outline-none focus:border-accent"
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-caption">
              <span className="text-ink-3">Receive code via:</span>
              <div className="inline-flex rounded-control border border-line bg-sunken p-0.5">
                {(["WHATSAPP", "SMS"] as const).map((ch) => (
                  <Button
                    key={ch}
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setChannel(ch)}
                    className={`!min-h-8 !px-3 !rounded-tag !border-0 !text-caption !font-semibold ${
                      channel === ch ? "!bg-surface !text-ink" : "!text-ink-3"
                    }`}
                  >
                    {ch === "WHATSAPP" ? "WhatsApp" : "SMS"}
                  </Button>
                ))}
              </div>
            </div>

            <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full min-h-12 justify-center">
              Send Reset Code
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => {
                setError(null);
                setStep("login");
              }}
              className="w-full justify-center"
            >
              Back to Password Sign In
            </Button>
          </form>
        )}

        {/* Forgot Password Step 2: Enter OTP + Set New Password */}
        {step === "forgotOtp" && (
          <form onSubmit={(e) => void handleResetPassword(e)} className="space-y-4">
            <div>
              <label htmlFor="reset-otp-code" className="block text-caption font-semibold text-fg mb-1.5">
                6-digit OTP sent to {otpPhone}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="reset-otp-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  placeholder="Enter 6-digit code"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="w-full min-h-12 pl-9 pr-3 rounded-control border border-line-strong bg-surface text-fg font-mono tabular-nums tracking-[0.25em] text-base outline-none focus:border-accent"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reset-new-pwd" className="block text-caption font-semibold text-fg mb-1.5">
                New Password (min 6 characters)
              </label>
              <input
                id="reset-new-pwd"
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                placeholder="Choose a new password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full min-h-12 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm outline-none focus:border-accent"
              />
            </div>

            <div>
              <label htmlFor="reset-confirm-pwd" className="block text-caption font-semibold text-fg mb-1.5">
                Confirm New Password
              </label>
              <input
                id="reset-confirm-pwd"
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                placeholder="Re-enter new password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                className="w-full min-h-12 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm outline-none focus:border-accent"
              />
            </div>

            <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full min-h-12 justify-center">
              Reset Password &amp; Sign In
            </Button>

            <div className="flex items-center justify-between text-caption">
              <Button
                type="button"
                variant="link"
                size="sm"
                disabled={resendCountdown > 0 || busy}
                onClick={() => void requestOtp(otpPhone, channel, "RESET")}
              >
                {resendCountdown > 0 ? `Resend in ${resendCountdown}s` : "Resend code"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setError(null);
                  setStep("login");
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        {/* Optional OTP Login fallback (e.g. Guardians or OTP sign-in) */}
        {step === "otpPhone" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void requestOtp(otpPhone, channel, "LOGIN");
            }}
            className="space-y-4"
          >
            <div>
              <label htmlFor="student-otp-phone" className="block text-caption font-semibold text-fg mb-1.5">
                Mobile Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="student-otp-phone"
                  type="tel"
                  inputMode="numeric"
                  required
                  placeholder="9876543210"
                  value={otpPhone}
                  onChange={(e) => setOtpPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  className="w-full min-h-12 pl-9 pr-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base sm:text-sm outline-none focus:border-accent"
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-caption">
              <span className="text-ink-3">Send code via:</span>
              <div className="inline-flex rounded-control border border-line bg-sunken p-0.5">
                {(["WHATSAPP", "SMS"] as const).map((ch) => (
                  <Button
                    key={ch}
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setChannel(ch)}
                    className={`!min-h-8 !px-3 !rounded-tag !border-0 !text-caption !font-semibold ${
                      channel === ch ? "!bg-surface !text-ink" : "!text-ink-3"
                    }`}
                  >
                    {ch === "WHATSAPP" ? "WhatsApp" : "SMS"}
                  </Button>
                ))}
              </div>
            </div>

            <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full min-h-12 justify-center">
              Send Code
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => {
                setError(null);
                setStep("login");
              }}
              className="w-full justify-center"
            >
              Use Password instead
            </Button>
          </form>
        )}

        {step === "otpVerify" && (
          <form onSubmit={handleVerifyOtpSignIn} className="space-y-4">
            <div>
              <label htmlFor="student-otp-input" className="block text-caption font-semibold text-fg mb-1.5">
                6-digit code sent to {otpPhone}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="student-otp-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  placeholder="Enter 6-digit OTP"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="w-full min-h-12 pl-9 pr-3 rounded-control border border-line-strong bg-surface text-fg font-mono tabular-nums tracking-[0.25em] text-base outline-none focus:border-accent"
                />
              </div>
            </div>

            <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full min-h-12 justify-center">
              Verify &amp; Open Pass
            </Button>

            <div className="flex items-center justify-between text-caption">
              <Button
                type="button"
                variant="link"
                size="sm"
                disabled={resendCountdown > 0 || busy}
                onClick={() => void requestOtp(otpPhone, channel, "LOGIN")}
              >
                {resendCountdown > 0 ? `Resend in ${resendCountdown}s` : "Resend code"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setStep("login");
                  setOtpCode("");
                }}
              >
                Back
              </Button>
            </div>
          </form>
        )}

        {/* Multiple profiles/siblings verified chooser */}
        {step === "chooser" && (
          <div className="space-y-3">
            <p className="text-secondary font-semibold text-ink">
              {chooserMode === "RESET" ? "Choose profile to update password:" : "Choose your library pass:"}
            </p>
            <div className="divide-y divide-line border border-line rounded-card overflow-hidden">
              {profiles.map((p) => (
                <Button
                  key={`${p.tenantId}-${p.studentId}-${p.role}`}
                  type="button"
                  variant="ghost"
                  size="md"
                  disabled={busy}
                  onClick={() => void handleChooseProfile(p)}
                  className="w-full !min-h-15 !p-4 !rounded-none !border-0 !justify-between !text-left hover:!bg-sunken"
                >
                  <div className="min-w-0 text-left">
                    <p className="text-row font-semibold text-ink flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-accent shrink-0" />
                      <span className="truncate">{p.libraryName}</span>
                    </p>
                    <p className="text-secondary text-ink-2 tabular-nums">
                      {p.firstName} ({p.studentCode}){p.role === "GUARDIAN" ? " - Guardian" : ""}
                    </p>
                  </div>
                  <span className="text-secondary font-semibold text-accent shrink-0">Select</span>
                </Button>
              ))}
            </div>
          </div>
        )}

        {/* Dormant (>90 days) studentCode challenge */}
        {step === "idle90d" && (
          <form onSubmit={handleVerifyIdleStudentCode} className="space-y-4">
            <div className="flex items-start gap-2.5 text-caption text-fg-2">
              <ShieldCheck className="w-4 h-4 text-accent shrink-0 mt-0.5" />
              <p>Confirm your Student Code to unlock this account after 90 days away.</p>
            </div>
            <input
              type="text"
              required
              placeholder="e.g. APX-1042"
              value={studentCodeChallenge}
              onChange={(e) => setStudentCodeChallenge(e.target.value.toUpperCase())}
              className="w-full min-h-12 px-3 rounded-control border border-line-strong bg-surface text-fg font-mono text-base outline-none focus:border-accent"
            />
            <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full min-h-12 justify-center">
              Confirm &amp; Open Pass
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function StudentLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-page flex items-center justify-center p-4">
          <div className="w-full max-w-[440px] h-64 rounded-container border border-line bg-surface animate-pulse" />
        </div>
      }
    >
      <StudentLoginContent />
    </Suspense>
  );
}
