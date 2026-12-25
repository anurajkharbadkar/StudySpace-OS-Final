"use client";

import React, { useState } from "react";
import { AlertTriangle, Eye, EyeOff, Lock, LogOut } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface ForcePasswordChangeModalProps {
  fullName: string;
  onUpdated: () => Promise<void>;
  onLogout: () => Promise<void>;
  onNotify: (msg: string, type: "success" | "error" | "warning" | "info") => void;
}

/**
 * Blocks workspace access on first login (or after an owner password reset)
 * until the staff member replaces their temporary/initial password.
 */
export function ForcePasswordChangeModal({
  fullName,
  onUpdated,
  onLogout,
  onNotify,
}: ForcePasswordChangeModalProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!currentPassword) {
      setError("Enter the initial password given by your library owner.");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("Choose a new password different from your initial password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          currentPassword,
          newPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!res.ok || !data.success) {
        setError(data.error || "Could not update password.");
        return;
      }
      await onUpdated();
      onNotify("Password updated. You are all set.", "success");
    } catch {
      setError("Network error while updating password.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="force-password-title"
      className="fixed inset-0 z-[65] bg-night/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-surface rounded-container border border-line elevation-3 p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-control bg-accent-soft text-accent flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2
              id="force-password-title"
              className="font-display text-section font-bold text-fg"
            >
              Set your new password
            </h2>
            <p className="text-caption text-fg-2 mt-0.5">
              Welcome, {fullName}. For security, replace your initial password before continuing.
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-control bg-bad-bg border border-bad/25 flex items-center gap-2 text-caption text-bad"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-caption">
          <div>
            <label
              htmlFor="force-current-password"
              className="block font-medium text-fg-2 mb-1"
            >
              Initial Password
            </label>
            <div className="relative">
              <input
                id="force-current-password"
                type={showCurrent ? "text" : "password"}
                required
                autoFocus
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter initial password"
                className="w-full min-h-11 pr-11 px-3 rounded-control border border-line-strong bg-surface text-base sm:text-sm text-fg focus:outline-none focus:border-accent"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={showCurrent ? "Hide initial password" : "Show initial password"}
                onClick={() => setShowCurrent((v) => !v)}
                className="!absolute !right-1 !top-1/2 !-translate-y-1/2 !w-9 !h-9 !min-h-9"
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </Button>
            </div>
          </div>

          <div>
            <label
              htmlFor="force-new-password"
              className="block font-medium text-fg-2 mb-1"
            >
              New Password (min 8 characters)
            </label>
            <div className="relative">
              <input
                id="force-new-password"
                type={showNew ? "text" : "password"}
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Choose a strong password"
                className="w-full min-h-11 pr-11 px-3 rounded-control border border-line-strong bg-surface text-base sm:text-sm text-fg focus:outline-none focus:border-accent"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={showNew ? "Hide new password" : "Show new password"}
                onClick={() => setShowNew((v) => !v)}
                className="!absolute !right-1 !top-1/2 !-translate-y-1/2 !w-9 !h-9 !min-h-9"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </Button>
            </div>
          </div>

          <div>
            <label
              htmlFor="force-confirm-password"
              className="block font-medium text-fg-2 mb-1"
            >
              Confirm New Password
            </label>
            <input
              id="force-confirm-password"
              type={showNew ? "text" : "password"}
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-base sm:text-sm text-fg focus:outline-none focus:border-accent"
            />
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void onLogout()}
              className="!text-fg-3 hover:!text-fg"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Update Password
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
