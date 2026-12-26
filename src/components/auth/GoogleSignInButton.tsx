"use client";

import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";

interface GoogleSignInButtonProps {
  mode: "login" | "signup";
  tenantCode?: string;
  planInterest?: string;
  label?: string;
  disabled?: boolean;
}

/**
 * Shared Google OAuth trigger built on the tokenized <Button> primitive.
 * Clears loading state on bfcache restore (`pageshow` / `pagehide`) and visibility return.
 */
export function GoogleSignInButton({
  mode,
  tenantCode,
  planInterest,
  label = "Continue with Google",
  disabled = false,
}: GoogleSignInButtonProps) {
  const [navigating, setNavigating] = useState(false);

  useEffect(() => {
    const resetNavigating = () => setNavigating(false);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        setNavigating(false);
      }
    };

    window.addEventListener("pageshow", resetNavigating);
    window.addEventListener("pagehide", resetNavigating);
    document.addEventListener("visibilitychange", handleVisibility);

    const fallbackTimer = navigating
      ? window.setTimeout(() => setNavigating(false), 8000)
      : undefined;

    return () => {
      window.removeEventListener("pageshow", resetNavigating);
      window.removeEventListener("pagehide", resetNavigating);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (fallbackTimer !== undefined) {
        window.clearTimeout(fallbackTimer);
      }
    };
  }, [navigating]);

  const handleClick = () => {
    if (disabled || navigating) return;
    setNavigating(true);

    const params = new URLSearchParams({ mode });
    if (tenantCode?.trim()) {
      params.set("tenantCode", tenantCode.trim().toUpperCase());
    }
    if (planInterest?.trim()) {
      params.set("plan", planInterest.trim());
    }
    window.location.assign(`/api/auth/google/start?${params.toString()}`);
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="lg"
      loading={navigating}
      disabled={disabled}
      onClick={handleClick}
      className="w-full !min-h-11 justify-center gap-2.5 !bg-surface hover:!bg-sunken !text-ink !border-[1.5px] !border-line-strong"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          fill="#4285F4"
          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.09.74-2.48 1.18-4.23 1.18-3.25 0-6.01-2.19-6.99-5.14H1.01v3.14C3.03 21.19 7.23 24 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.01 14.03c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.17H1.01C.37 7.45 0 8.88 0 10.67c0 1.79.37 3.22 1.01 4.5l4-1.14Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.29 0 12 0 7.23 0 3.03 2.81 1.01 6.17l4 3.14C5.99 6.94 8.75 4.75 12 4.75Z"
        />
      </svg>
      <span>{label}</span>
    </Button>
  );
}
