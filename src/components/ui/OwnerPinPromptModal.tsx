"use client";

import React, { useState, useEffect } from "react";
import { KeyRound, X, AlertTriangle, ShieldCheck } from "lucide-react";

interface OwnerPinPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApproved: (overrideToken: string) => void | Promise<void>;
  tenantId: string;
  userRole: string;
  scope: string;
  title?: string;
  description?: string;
}

export function OwnerPinPromptModal({
  isOpen,
  onClose,
  onApproved,
  tenantId,
  userRole,
  scope,
  title = "Owner Authorization Required",
  description = "Enter the 4-6 digit Owner Security PIN to authorize this sensitive operation.",
}: OwnerPinPromptModalProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{4,6}$/.test(pin.trim())) {
      setError("Enter a valid 4 to 6 digit Owner PIN.");
      return;
    }

    setIsVerifying(true);
    try {
      const res = await fetch("/api/auth/owner-override", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": tenantId,
          "x-user-role": userRole,
        },
        body: JSON.stringify({ pin: pin.trim(), scope }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        overrideToken?: string;
        error?: string;
      };
      if (!res.ok || !data.success || !data.overrideToken) {
        setError(data.error || "Invalid Owner Security PIN.");
        return;
      }

      const token = data.overrideToken;
      setPin("");
      await onApproved(token);
      onClose();
    } catch {
      setError("Network error while verifying Owner PIN.");
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-pin-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0D2137]/60 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm max-h-[90dvh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#0D2137] dark:text-white min-w-0">
            <KeyRound className="w-4 h-4 text-[#00A896] shrink-0" />
            <h3 id="owner-pin-modal-title" className="text-sm font-bold truncate">
              {title}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
            {description}
          </p>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-center gap-2 text-xs text-red-700"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="owner-override-pin-input"
              className="block text-xs font-semibold text-[#0D2137] dark:text-slate-200 mb-1"
            >
              Owner Security PIN
            </label>
            <input
              id="owner-override-pin-input"
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Enter 4-6 digit PIN"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-sm tracking-widest focus:outline-hidden focus:border-[#00A896]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isVerifying}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-white" />
              <span>{isVerifying ? "Verifying..." : "Authorize"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
