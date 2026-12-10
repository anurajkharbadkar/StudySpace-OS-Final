"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  QrCode,
  X,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { renderQrSvg } from "@/lib/domain/qr-svg";

interface QrTerminalModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface QrTokenPayload {
  token: string;
  tenantId: string;
  windowIndex: number;
  expiresInSeconds: number;
  windowSeconds: number;
  generatedAt: string;
}

export function QrTerminalModal({ isOpen, onClose }: QrTerminalModalProps) {
  if (!isOpen) return null;
  return <QrTerminalModalContent onClose={onClose} />;
}

function QrTerminalModalContent({ onClose }: { onClose: () => void }) {
  const { currentTenantId, currentRole, sessionUser, refreshAttendance, showToast } =
    useStudySpace();

  const [tokenData, setTokenData] = useState<QrTokenPayload | null>(null);
  const [svgMarkup, setSvgMarkup] = useState<string>("");
  const [secondsLeft, setSecondsLeft] = useState<number>(15);
  const [isLoadingToken, setIsLoadingToken] = useState<boolean>(true);
  const [tokenError, setTokenError] = useState<string | null>(null);

  // Interactive scan verification state
  const [studentInput, setStudentInput] = useState<string>("");
  const [scanAction, setScanAction] = useState<"CHECK_IN" | "CHECK_OUT">("CHECK_IN");
  const [isSubmittingScan, setIsSubmittingScan] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanSuccess, setScanSuccess] = useState<string | null>(null);
  const [scanWarning, setScanWarning] = useState<string | null>(null);

  const playScanFeedback = (allowed: boolean) => {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(allowed ? [40] : [80, 40, 80]);
      }
      const AudioCtx =
        typeof window !== "undefined"
          ? window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
          : undefined;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(allowed ? 880 : 280, ctx.currentTime);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      }
    } catch {
      // Audio / vibration may be disabled in headless environments
    }
  };

  const isFetchingRef = useRef<boolean>(false);

  const buildHeaders = useCallback((): Record<string, string> => {
    if (sessionUser?.authenticatedByCookie) {
      return { "Content-Type": "application/json" };
    }
    return {
      "Content-Type": "application/json",
      ...(currentTenantId ? { "x-tenant-id": currentTenantId } : {}),
      "x-user-role": currentRole,
      ...(sessionUser?.id ? { "x-user-id": sessionUser.id } : {}),
      ...(sessionUser?.fullName ? { "x-user-name": sessionUser.fullName } : {}),
    };
  }, [currentTenantId, currentRole, sessionUser]);

  const fetchToken = useCallback(async (showSpinner = false) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    if (showSpinner) {
      setIsLoadingToken(true);
      setTokenError(null);
    }
    try {
      const res = await fetch("/api/attendance/qr-token", {
        headers: buildHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.token) {
        throw new Error(data.error || `Token request failed (HTTP ${res.status})`);
      }

      const rawTtl = Number(data.expiresInSeconds);
      const boundedTtl =
        Number.isFinite(rawTtl) && rawTtl >= 1 && rawTtl <= 15
          ? Math.floor(rawTtl)
          : 15;

      const svg = await renderQrSvg(String(data.token), {
        width: 200,
        margin: 1,
        errorCorrectionLevel: "M",
      });

      setTokenData({
        token: String(data.token),
        tenantId: String(data.tenantId || currentTenantId),
        windowIndex: Number(data.windowIndex || 0),
        expiresInSeconds: boundedTtl,
        windowSeconds: Number(data.windowSeconds || 15),
        generatedAt: String(data.generatedAt || new Date().toISOString()),
      });
      setSvgMarkup(svg);
      setSecondsLeft(boundedTtl);
      setTokenError(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load QR token.";
      setTokenError(msg);
    } finally {
      setIsLoadingToken(false);
      isFetchingRef.current = false;
    }
  }, [buildHeaders, currentTenantId]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        void fetchToken(false);
      }
    });
    return () => {
      active = false;
    };
  }, [fetchToken]);

  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          void fetchToken(false);
          return 15;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [fetchToken]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleScanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setScanError(null);
    setScanSuccess(null);

    const trimmed = studentInput.trim();
    if (!trimmed) {
      setScanError("Please enter a Student ID or Student Code before verifying.");
      return;
    }

    setScanError(null);
    setScanSuccess(null);
    setScanWarning(null);
    setIsSubmittingScan(true);
    try {
      let activeToken = tokenData?.token || "";
      if (!activeToken) {
        const tokenRes = await fetch("/api/attendance/qr-token", {
          headers: buildHeaders(),
        });
        const tokenJson = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenJson.success || !tokenJson.token) {
          throw new Error(
            tokenJson.error || "Active QR token is not available. Please retry loading the QR code."
          );
        }
        activeToken = String(tokenJson.token);
      }

      const isStudentCode = /^[A-Za-z]+-\d+/.test(trimmed) && !trimmed.startsWith("stu-");
      const bodyPayload = isStudentCode
        ? { token: activeToken, studentCode: trimmed, action: scanAction }
        : { token: activeToken, studentId: trimmed, action: scanAction };

      const res = await fetch("/api/attendance/qr-scan", {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify(bodyPayload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || `QR verification failed (HTTP ${res.status})`);
      }

      const successMsg = data.message || `QR scan verified (${data.action}).`;
      setScanSuccess(successMsg);
      setScanWarning(data.warningMessage ? String(data.warningMessage) : null);
      setStudentInput("");
      playScanFeedback(true);
      showToast(
        data.warningMessage ? `${successMsg} · ${data.warningMessage}` : successMsg,
        data.warningMessage ? "warning" : "success"
      );
      await refreshAttendance();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to verify QR scan.";
      playScanFeedback(false);
      setScanError(msg);
    } finally {
      setIsSubmittingScan(false);
    }
  };

  const displaySeconds = Math.min(15, Math.max(1, Number.isFinite(secondsLeft) ? secondsLeft : 15));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Front-Desk Rotating QR Terminal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090D16]/70 backdrop-blur-md p-4 animate-in fade-in duration-150"
    >
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E6F7F5] text-[#00A896] flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-[#0D2137]">
                Dynamic Gate Pass QR Terminal
              </h3>
              <p className="text-xs text-slate-500">
                HMAC-SHA256 rotating attendance verification
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* QR Token Display Area (Loading / Error / Success states) */}
        {isLoadingToken && !tokenData ? (
          <div
            data-testid="qr-loading-skeleton"
            aria-busy="true"
            className="p-8 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col items-center justify-center space-y-3 animate-pulse"
          >
            <div className="w-44 h-44 rounded-xl bg-slate-200" />
            <div className="h-4 w-48 rounded bg-slate-200" />
          </div>
        ) : tokenError ? (
          <div className="p-5 rounded-2xl bg-red-50 border border-red-200 space-y-3">
            <div className="flex items-start gap-2.5 text-red-800 text-xs">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">QR Display Interrupted</p>
                <p className="mt-0.5">{tokenError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void fetchToken(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        ) : tokenData ? (
          <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col items-center space-y-3">
            <div className="flex items-center justify-between w-full text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                <ShieldCheck className="w-3.5 h-3.5" />
                Tenant: {tokenData.tenantId}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums font-bold text-[#0D2137] bg-white border border-slate-200 px-2.5 py-1 rounded-full">
                <Clock className="w-3.5 h-3.5 text-[#00A896]" />
                Refreshes in {displaySeconds}s
              </span>
            </div>

            {svgMarkup ? (
              <div
                data-testid="qr-code-svg"
                className="p-3 bg-white rounded-2xl border border-slate-200 shadow-xs"
                dangerouslySetInnerHTML={{ __html: svgMarkup }}
              />
            ) : (
              <svg
                data-testid="qr-code-svg"
                width="200"
                height="200"
                viewBox="0 0 200 200"
                className="bg-white rounded-2xl border border-slate-200"
              />
            )}

            <div className="w-full p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono tabular-nums text-slate-600 truncate">
                {tokenData.token}
              </span>
              <button
                type="button"
                onClick={() => void fetchToken(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Rotate
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
            <p className="text-xs text-slate-600">No active QR token issued.</p>
            <button
              type="button"
              onClick={() => void fetchToken(true)}
              className="px-3.5 py-1.5 rounded-xl bg-[#00A896] text-white text-xs font-semibold cursor-pointer"
            >
              Generate QR Token
            </button>
          </div>
        )}

        {/* Interactive Scan Verification Form */}
        <form onSubmit={handleScanSubmit} className="space-y-3 pt-2 border-t border-slate-200">
          <div className="flex items-center justify-between">
            <label
              htmlFor="qr-student-input"
              className="text-xs font-bold text-[#0D2137] uppercase tracking-wider"
            >
              Front-Desk Scan Verification
            </label>
            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setScanAction("CHECK_IN")}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  scanAction === "CHECK_IN"
                    ? "bg-white text-[#0D2137] shadow-2xs"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                Check In
              </button>
              <button
                type="button"
                onClick={() => setScanAction("CHECK_OUT")}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  scanAction === "CHECK_OUT"
                    ? "bg-white text-[#0D2137] shadow-2xs"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                Check Out
              </button>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              id="qr-student-input"
              type="text"
              value={studentInput}
              onChange={(e) => {
                setStudentInput(e.target.value);
                if (scanError) setScanError(null);
              }}
              placeholder="Enter Student ID or Code (e.g. APX-1039)"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-[#00A896] text-xs font-mono tabular-nums text-[#0D2137] outline-none"
            />
            <button
              type="submit"
              disabled={isSubmittingScan}
              className="px-4 py-2.5 rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <UserCheck className="w-4 h-4" />
              <span>{isSubmittingScan ? "Verifying..." : "Verify & Punch"}</span>
            </button>
          </div>

          {scanError && (
            <div
              role="alert"
              className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-start gap-2.5"
            >
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold uppercase tracking-wider text-[11px] text-red-700">
                  Not Allowed
                </p>
                <p className="font-medium">{scanError}</p>
              </div>
            </div>
          )}

          {scanSuccess && (
            <div
              role="status"
              className={`p-4 rounded-2xl border text-xs flex items-start justify-between gap-2 ${
                scanWarning
                  ? "bg-amber-50 border-amber-200 text-amber-900"
                  : "bg-emerald-50 border-emerald-200 text-emerald-900"
              }`}
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    scanWarning ? "text-amber-600" : "text-emerald-600"
                  }`}
                />
                <div className="space-y-0.5">
                  <p className="font-bold uppercase tracking-wider text-[11px]">
                    {scanWarning ? "Allowed (Due / Shift Notice)" : "Allowed"}
                  </p>
                  <p className="font-semibold">{scanSuccess}</p>
                  {scanWarning && (
                    <p className="text-[11px] font-medium text-amber-800">{scanWarning}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setScanSuccess(null);
                  setScanWarning(null);
                }}
                className="hover:underline font-semibold cursor-pointer shrink-0"
              >
                Next Scan
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

export default QrTerminalModal;
