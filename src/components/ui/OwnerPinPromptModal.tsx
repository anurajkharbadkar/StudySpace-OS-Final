"use client";

import React, { useState, useEffect } from "react";
import { KeyRound, X, AlertTriangle, ShieldCheck } from "lucide-react";
import { buttonClasses } from "./Button";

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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy/50 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] max-h-[88dvh] flex flex-col bg-surface text-fg rounded-container border border-line elevation-2 overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-fg min-w-0">
            <KeyRound
              className="w-4 h-4 text-accent shrink-0"
              strokeWidth={1.75}
            />
            <h3
              id="owner-pin-modal-title"
              className="text-base font-semibold truncate"
            >
              {title}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center rounded-control text-fg-3 hover:text-fg hover:bg-sunken cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-secondary text-fg-3">{description}</p>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-control bg-bad-tint border border-bad/25 flex items-center gap-2 text-secondary text-bad"
            >
              <AlertTriangle
                className="w-4 h-4 shrink-0"
                strokeWidth={1.75}
              />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="owner-override-pin-input"
              className="block text-secondary font-medium text-fg mb-1.5"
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
              className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg font-mono text-base lg:text-sm tracking-widest focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className={buttonClasses({ variant: "secondary", size: "md" })}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isVerifying}
              className={buttonClasses({ variant: "primary", size: "md" })}
            >
              <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
              <span>{isVerifying ? "Verifying..." : "Authorize"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
