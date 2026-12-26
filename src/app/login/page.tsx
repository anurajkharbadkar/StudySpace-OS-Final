"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
} from "lucide-react";
import { safeFetchJson } from "@/lib/http/parse-api-response";
import { Button, buttonClasses } from "@/components/ui/Button";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";

interface TenantChoiceOption {
  tenantId: string;
  userId: string;
  libraryName: string;
  libraryCode: string;
  role: string;
}

function formatRoleLabel(role: string): string {
  switch (role) {
    case "LIBRARY_OWNER":
      return "Owner";
    case "LIBRARY_MANAGER":
      return "Manager";
    case "PLATFORM_ADMIN":
      return "Platform Admin";
    default:
      return "Staff";
  }
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlError = searchParams.get("error");
  const googleNotice = searchParams.get("googleNotice");
  const googleNoticeEmail = searchParams.get("email");
  const googlePick = searchParams.get("googlePick") === "1";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [tenantCode, setTenantCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [tenantChoices, setTenantChoices] = useState<TenantChoiceOption[]>([]);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [loadingChoices, setLoadingChoices] = useState(false);
  const [pickingTenantId, setPickingTenantId] = useState<string | null>(null);

  useEffect(() => {
    if (urlError) {
      setError(urlError);
    }
    if (googleNotice === "existing_account") {
      setNotice(
        googleNoticeEmail
          ? `An account for ${googleNoticeEmail} already exists. Continue with Google below to sign in.`
          : "An account with this Google email already exists. Continue with Google below to sign in."
      );
    }
  }, [urlError, googleNotice, googleNoticeEmail]);

  useEffect(() => {
    if (!googlePick) {
      setTenantChoices([]);
      setGoogleEmail(null);
      return;
    }

    let active = true;
    setLoadingChoices(true);
    safeFetchJson<{
      active?: boolean;
      email?: string;
      tenants?: TenantChoiceOption[];
      error?: string;
    }>("/api/auth/google/context?kind=tenants")
      .then((res) => {
        if (!active) return;
        if (!res.ok || !res.data?.active || !res.data.tenants?.length) {
          setError(
            res.errorMessage ||
              "Google workspace selection expired. Please sign in again."
          );
          setTenantChoices([]);
          return;
        }
        setGoogleEmail(res.data.email || null);
        setTenantChoices(res.data.tenants);
      })
      .finally(() => {
        if (active) setLoadingChoices(false);
      });

    return () => {
      active = false;
    };
  }, [googlePick]);

  const handleSelectGoogleTenant = async (chosenTenantId: string) => {
    setError(null);
    setPickingTenantId(chosenTenantId);
    try {
      const res = await safeFetchJson<{
        success?: boolean;
        redirectTo?: string;
        error?: string;
      }>("/api/auth/google/select-tenant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: chosenTenantId }),
      });

      if (!res.ok || !res.data?.success) {
        setError(
          res.errorMessage ||
            "Unable to sign in to selected workspace. Please try again."
        );
        return;
      }

      router.push(res.data.redirectTo || "/dashboard");
      router.refresh();
    } finally {
      setPickingTenantId(null);
    }
  };

  const handleCancelGooglePick = async () => {
    await fetch("/api/auth/google/context", { method: "DELETE" }).catch(() => null);
    setTenantChoices([]);
    setGoogleEmail(null);
    router.replace("/login");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!email.trim() || !password) {
      setError("Please enter your email or mobile number and password.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await safeFetchJson<{
        error?: string;
        success?: boolean;
        redirectTo?: string;
      }>("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
          ...(tenantCode.trim() ? { tenantCode: tenantCode.trim() } : {}),
        }),
      });

      if (!result.ok || !result.data?.success) {
        setError(
          result.errorMessage || "Sign-in failed. Please verify your credentials."
        );
        return;
      }

      router.push(result.data.redirectTo || "/dashboard");
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-page flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-surface rounded-card border border-line p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-control bg-accent text-on-accent flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-page-title font-bold text-ink">
              StudySpace OS
            </h1>
            <p className="text-secondary text-ink-2">
              Library Staff &amp; Owner Sign In
            </p>
          </div>
        </div>

        {notice && !error && (
          <div
            role="status"
            className="p-3 rounded-card bg-accent-soft border border-accent/25 flex items-start gap-2 text-secondary text-accent"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-accent" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3 rounded-card bg-bad-bg border border-bad/25 flex items-start gap-2 text-secondary text-bad"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-bad" />
            <span>{error}</span>
          </div>
        )}

        {googlePick && (tenantChoices.length > 0 || loadingChoices) ? (
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-section font-semibold text-fg">
                Choose your library
              </h2>
              <p className="text-secondary text-fg-2">
                {googleEmail
                  ? `Signed in with ${googleEmail}. Select which workspace to open:`
                  : "Select which workspace to open:"}
              </p>
            </div>

            {loadingChoices ? (
              <div className="space-y-2">
                <div className="h-14 rounded-control bg-sunken animate-pulse" />
                <div className="h-14 rounded-control bg-sunken animate-pulse" />
              </div>
            ) : (
              <div className="space-y-2">
                {tenantChoices.map((choice) => (
                  <Button
                    key={`${choice.tenantId}-${choice.userId}`}
                    type="button"
                    variant="ghost"
                    size="lg"
                    loading={pickingTenantId === choice.tenantId}
                    disabled={pickingTenantId !== null}
                    onClick={() => handleSelectGoogleTenant(choice.tenantId)}
                    className="w-full !min-h-14 !justify-between !h-auto !py-3 !px-4 !bg-surface hover:!bg-sunken !text-fg hover:!border-accent"
                  >
                    <div className="text-left min-w-0">
                      <div className="text-row font-semibold text-fg truncate">
                        {choice.libraryName}
                      </div>
                      <div className="text-caption text-fg-2">
                        {formatRoleLabel(choice.role)}
                      </div>
                    </div>
                    <span className="font-mono text-caption font-semibold px-2 py-0.5 rounded-tag bg-sunken text-fg-2 shrink-0">
                      {choice.libraryCode}
                    </span>
                  </Button>
                ))}
              </div>
            )}

            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={handleCancelGooglePick}
              className="w-full justify-center"
            >
              Use a different account
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            <GoogleSignInButton mode="login" tenantCode={tenantCode} />

            <div className="relative flex items-center justify-center">
              <div className="absolute inset-x-0 top-1/2 border-t border-line" />
              <span className="relative bg-surface px-3 text-caption font-medium text-fg-3">
                or sign in with email or mobile
              </span>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-secondary">
              <div>
                <label
                  htmlFor="login-email"
                  className="block font-medium text-ink-2 mb-1.5"
                >
                  Email or Mobile Number
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-ink-3 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-email"
                    type="text"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@apexlibrary.in or 9876543210"
                    className="w-full min-h-12 pl-10 pr-3.5 py-2.5 rounded-control border-[1.5px] border-line-strong bg-surface text-ink text-input font-medium focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block font-medium text-ink-2 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-ink-3 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full min-h-12 pl-10 pr-12 py-2.5 rounded-control border-[1.5px] border-line-strong bg-surface text-ink text-input font-medium focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-0.5 top-1/2 -translate-y-1/2"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </Button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-tenant-code"
                  className="block font-medium text-ink-2 mb-1.5"
                >
                  Library Code{" "}
                  <span className="font-normal text-ink-3">(optional)</span>
                </label>
                <input
                  id="login-tenant-code"
                  type="text"
                  value={tenantCode}
                  onChange={(e) => setTenantCode(e.target.value)}
                  placeholder="e.g. APX or ZNT"
                  className="w-full min-h-12 px-3.5 py-2.5 rounded-control border-[1.5px] border-line-strong bg-surface text-ink font-mono uppercase text-input font-medium focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={isSubmitting}
                className="w-full justify-center"
              >
                <span>{isSubmitting ? "Signing in..." : "Sign In"}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>
          </div>
        )}

        <div className="pt-3 border-t border-line flex flex-col items-center gap-2 text-center">
          <Link
            href="/start-trial"
            className={buttonClasses({
              variant: "secondary",
              size: "lg",
              className: "w-full justify-center",
            })}
          >
            New library? Create workspace
          </Link>
          <Link
            href="/request-demo"
            className={buttonClasses({ variant: "link", size: "md" })}
          >
            Request Guided Demo
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-9 text-secondary font-medium text-fg-2 hover:text-fg transition-colors"
          >
            Back to StudySpace OS website
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-page flex items-center justify-center p-4 text-secondary text-fg-2">
          Loading sign-in...
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
