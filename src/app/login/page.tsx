"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Lock, Mail, AlertTriangle, ArrowRight, Eye, EyeOff } from "lucide-react";
import { safeFetchJson } from "@/lib/http/parse-api-response";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [tenantCode, setTenantCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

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
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#00A896] text-white flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#0D2137]">StudySpace OS</h1>
            <p className="text-xs text-[#64748B]">
              Library Staff &amp; Owner Sign In
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-center gap-2 text-xs text-red-700"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label
              htmlFor="login-email"
              className="block font-semibold text-slate-700 mb-1"
            >
              Email or Mobile Number
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="login-email"
                type="text"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@apexlibrary.in or 9876543210"
                className="w-full min-h-[44px] pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-base sm:text-xs focus:outline-hidden focus:border-[#00A896]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block font-semibold text-slate-700 mb-1"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full min-h-[44px] pl-9 pr-12 py-2.5 rounded-xl border border-slate-300 text-base sm:text-xs focus:outline-hidden focus:border-[#00A896]"
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:text-[#0D2137] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A896] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="login-tenant-code"
              className="block font-semibold text-slate-700 mb-1"
            >
              Library Code <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="login-tenant-code"
              type="text"
              value={tenantCode}
              onChange={(e) => setTenantCode(e.target.value)}
              placeholder="e.g. APX or ZNT"
              className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-300 font-mono uppercase text-base sm:text-xs focus:outline-hidden focus:border-[#00A896]"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-60 text-white font-semibold transition-colors cursor-pointer"
          >
            <span>{isSubmitting ? "Signing in..." : "Sign In"}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="pt-3 border-t border-slate-100 flex flex-col items-center gap-2 text-center">
          <Link
            href="/start-trial"
            className="min-h-[44px] w-full rounded-xl border border-[#CBD5E1] hover:border-[#00A896] text-xs font-semibold text-[#0D2137] hover:text-[#00A896] transition-colors inline-flex items-center justify-center"
          >
            New library? Start 14-day free trial
          </Link>
          <Link
            href="/request-demo"
            className="inline-flex items-center justify-center min-h-[36px] text-xs font-semibold text-[#00A896] hover:text-[#008f80] transition-colors"
          >
            Request Guided Demo
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-[36px] text-xs font-medium text-[#64748B] hover:text-[#0D2137] transition-colors"
          >
            Back to StudySpace OS website
          </Link>
        </div>
      </div>
    </div>
  );
}
