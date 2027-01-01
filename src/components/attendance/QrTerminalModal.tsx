"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  QrCode,
  X,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Printer,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { renderQrSvg } from "@/lib/domain/qr-svg";
import { openQrPosterPrintWindow } from "@/lib/domain/qr-poster-print";
import { Button } from "@/components/ui/Button";
import { fieldControlClasses } from "@/components/ui/Field";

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
  checkInCode?: string;
  checkInCodeExpiresInSeconds?: number;
  generatedAt: string;
}

export function QrTerminalModal({ isOpen, onClose }: QrTerminalModalProps) {
  if (!isOpen) return null;
  return <QrTerminalModalContent onClose={onClose} />;
}

function QrTerminalModalContent({ onClose }: { onClose: () => void }) {
  const {
    currentTenantId,
    currentBranchId,
    branches,
    tenantMeta,
    currentRole,
    sessionUser,
    refreshAttendance,
    showToast,
  } = useStudySpace();

  const [displayMode, setDisplayMode] = useState<"live" | "static">("live");
  const [tokenData, setTokenData] = useState<QrTokenPayload | null>(null);
  const [svgMarkup, setSvgMarkup] = useState<string>("");
  const [secondsLeft, setSecondsLeft] = useState<number>(15);
  const [isLoadingToken, setIsLoadingToken] = useState<boolean>(true);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [staticPosterToken, setStaticPosterToken] = useState<string>("");
  const [staticPosterSvg, setStaticPosterSvg] = useState<string>("");
  const [isLoadingPoster, setIsLoadingPoster] = useState<boolean>(false);
  const [posterError, setPosterError] = useState<string | null>(null);

  const activeBranches = branches.filter((b) => b.isActive !== false);
  const targetBranch =
    (currentBranchId && currentBranchId !== "ALL"
      ? activeBranches.find((b) => b.id === currentBranchId)
      : undefined) ||
    activeBranches.find((b) => b.isDefault) ||
    activeBranches[0];
  const targetBranchId = targetBranch?.id || "";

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
      const qs = new URLSearchParams();
      if (targetBranchId) qs.set("branchId", targetBranchId);
      const tokenUrl = qs.toString()
        ? `/api/attendance/qr-token?${qs.toString()}`
        : "/api/attendance/qr-token";
      const res = await fetch(tokenUrl, {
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
        checkInCode: data.checkInCode ? String(data.checkInCode) : undefined,
        checkInCodeExpiresInSeconds: data.checkInCodeExpiresInSeconds
          ? Number(data.checkInCodeExpiresInSeconds)
          : undefined,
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
  }, [buildHeaders, currentTenantId, targetBranchId]);

  const fetchStaticPoster = useCallback(async () => {
    setIsLoadingPoster(true);
    setPosterError(null);
    try {
      const qs = new URLSearchParams({ poster: "static" });
      if (targetBranchId) qs.set("branchId", targetBranchId);
      const res = await fetch(`/api/attendance/qr-token?${qs.toString()}`, {
        headers: buildHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.posterToken) {
        throw new Error(data.error || `Failed to load gate poster (HTTP ${res.status})`);
      }
      const svg = await renderQrSvg(String(data.posterToken), {
        width: 220,
        margin: 1,
        errorCorrectionLevel: "M",
      });
      setStaticPosterToken(String(data.posterToken));
      setStaticPosterSvg(svg);
    } catch (err: unknown) {
      setPosterError(err instanceof Error ? err.message : "Failed to load static gate poster.");
    } finally {
      setIsLoadingPoster(false);
    }
  }, [buildHeaders, targetBranchId]);

  useEffect(() => {
    if (displayMode === "static" && !staticPosterSvg && !isLoadingPoster) {
      void fetchStaticPoster();
    }
  }, [displayMode, staticPosterSvg, isLoadingPoster, fetchStaticPoster]);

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
      setScanError("Please enter a Member ID or Member Code before verifying.");
      return;
    }

    setScanError(null);
    setScanSuccess(null);
    setScanWarning(null);
    setIsSubmittingScan(true);
    try {
      let activeToken = tokenData?.token || "";
      if (!activeToken) {
        const qs = new URLSearchParams();
        if (targetBranchId) qs.set("branchId", targetBranchId);
        const tokenUrl = qs.toString()
          ? `/api/attendance/qr-token?${qs.toString()}`
          : "/api/attendance/qr-token";
        const tokenRes = await fetch(tokenUrl, {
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
      const bodyPayload = {
        ...(isStudentCode
          ? { token: activeToken, studentCode: trimmed, action: scanAction }
          : { token: activeToken, studentId: trimmed, action: scanAction }),
        ...(targetBranchId ? { branchId: targetBranchId } : {}),
      };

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
        data.warningMessage ? `${successMsg} — ${data.warningMessage}` : successMsg,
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
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-night/55 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-surface text-fg rounded-card max-w-[480px] w-full p-5 sm:p-6 space-y-5 elevation-2 border border-line max-h-[88dvh] overflow-y-auto"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-line">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-control bg-accent-soft text-accent flex items-center justify-center">
              <QrCode className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div>
              <h3 className="font-semibold text-base text-fg leading-snug">
                Gate Pass QR
              </h3>
              <p className="text-caption text-fg-3">
                Rotating check-in &amp; check-out code
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close"
            className="!w-10 !h-10 !min-h-10 !text-fg-3 hover:!text-fg hover:!bg-sunken"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </Button>
        </div>

        {/* Mode Toggle: Live Screen QR vs Printable Gate Poster */}
        <div className="inline-flex items-center w-full gap-1 bg-sunken p-1 rounded-control border border-line text-caption">
          <Button
            type="button"
            variant={displayMode === "live" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setDisplayMode("live")}
            className={`flex-1 !min-h-8 !rounded-tag !text-caption ${
              displayMode === "live"
                ? "!bg-surface !text-fg !border-line !font-semibold"
                : "!border-transparent !text-fg-2 hover:!text-fg"
            }`}
          >
            Live Screen QR (15s)
          </Button>
          <Button
            type="button"
            variant={displayMode === "static" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setDisplayMode("static")}
            className={`flex-1 !min-h-8 !rounded-tag !text-caption ${
              displayMode === "static"
                ? "!bg-surface !text-fg !border-line !font-semibold"
                : "!border-transparent !text-fg-2 hover:!text-fg"
            }`}
          >
            Printed Gate Poster
          </Button>
        </div>

        {/* QR Token Display Area (Static Gate Poster or Live Screen QR) */}
        {displayMode === "static" ? (
          isLoadingPoster ? (
            <div
              aria-busy="true"
              className="p-8 rounded-card bg-sunken border border-line flex flex-col items-center justify-center space-y-3 animate-pulse"
            >
              <div className="w-44 h-44 rounded-control bg-line" />
              <div className="h-4 w-48 rounded-tag bg-line" />
            </div>
          ) : posterError ? (
            <div className="p-5 rounded-card bg-bad-bg border border-bad/25 space-y-3">
              <div className="flex items-start gap-2.5 text-bad text-secondary">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} />
                <div>
                  <p className="font-semibold">Poster QR Unavailable</p>
                  <p className="mt-0.5">{posterError}</p>
                </div>
              </div>
              <Button
                type="button"
                variant="danger"
                size="md"
                onClick={() => void fetchStaticPoster()}
              >
                <RefreshCw className="w-4 h-4" strokeWidth={1.75} />
                Retry
              </Button>
            </div>
          ) : (
            <div className="p-4 sm:p-5 rounded-card bg-sunken border border-line flex flex-col items-center space-y-3.5 text-center">
              <div className="flex flex-wrap items-center justify-between gap-2 w-full text-caption">
                <span className="inline-flex items-center gap-1.5 font-medium text-ok bg-ok-bg px-2.5 py-1 rounded-full whitespace-nowrap">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  <span>Permanent Gate Poster</span>
                </span>
                {targetBranch?.name && (
                  <span className="text-caption font-medium text-fg-2 truncate">
                    {targetBranch.name}
                  </span>
                )}
              </div>

              {staticPosterSvg && (
                <div
                  data-testid="static-gate-qr-svg"
                  className="p-3 bg-white rounded-card border border-line"
                  dangerouslySetInnerHTML={{ __html: staticPosterSvg }}
                />
              )}

              <p className="text-caption text-fg-3">
                Print and place at the library entrance. Students scan this from the Student App to check in or out.
              </p>

              <div className="w-full pt-3 border-t border-line flex items-center justify-between gap-3">
                <span className="text-caption font-mono tabular-nums text-fg-3 min-w-0 truncate">
                  {staticPosterToken}
                </span>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={!staticPosterSvg}
                  onClick={() =>
                    openQrPosterPrintWindow({
                      title: "Gate Check-In QR Poster",
                      description:
                        "Scan this QR from your StudySpace Member App to mark arrival or exit at the library gate.",
                      libraryName: tenantMeta?.name || targetBranch?.name || "Study Library",
                      branchName: targetBranch?.name,
                      qrSvg: staticPosterSvg,
                      footerLabel: "Permanent Branch Gate Check-In Poster",
                    })
                  }
                  className="shrink-0 whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Print Poster</span>
                </Button>
              </div>
            </div>
          )
        ) : isLoadingToken && !tokenData ? (
          <div
            data-testid="qr-loading-skeleton"
            aria-busy="true"
            className="p-8 rounded-card bg-sunken border border-line flex flex-col items-center justify-center space-y-3 animate-pulse"
          >
            <div className="w-44 h-44 rounded-control bg-line" />
            <div className="h-4 w-48 rounded-tag bg-line" />
          </div>
        ) : tokenError ? (
          <div className="p-5 rounded-card bg-bad-bg border border-bad/25 space-y-3">
            <div className="flex items-start gap-2.5 text-bad text-secondary">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} />
              <div>
                <p className="font-semibold">QR Display Interrupted</p>
                <p className="mt-0.5">{tokenError}</p>
              </div>
            </div>
            <Button
              type="button"
              variant="danger"
              size="md"
              onClick={() => void fetchToken(true)}
            >
              <RefreshCw className="w-4 h-4" strokeWidth={1.75} />
              Retry
            </Button>
          </div>
        ) : tokenData ? (
          <div className="p-4 sm:p-5 rounded-card bg-sunken border border-line flex flex-col items-center space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 w-full text-caption">
              <span className="inline-flex items-center gap-1.5 font-medium text-ok bg-ok-bg px-2.5 py-1 rounded-full whitespace-nowrap">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span>Live QR</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums font-semibold text-fg bg-surface border border-line px-2.5 py-1 rounded-full whitespace-nowrap">
                <Clock className="w-3.5 h-3.5 text-accent shrink-0" strokeWidth={1.75} />
                <span>Refreshes in {displaySeconds}s</span>
              </span>
            </div>

            {svgMarkup ? (
              <div
                data-testid="qr-code-svg"
                className="p-3 bg-white rounded-card border border-line"
                dangerouslySetInnerHTML={{ __html: svgMarkup }}
              />
            ) : (
              <svg
                data-testid="qr-code-svg"
                width="200"
                height="200"
                viewBox="0 0 200 200"
                className="bg-white rounded-card border border-line"
              />
            )}

            {tokenData.checkInCode && (
              <div
                data-testid="reception-checkin-code"
                className="w-full pt-3 border-t border-line text-center space-y-1"
              >
                <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                  Reception Backup Code (90s)
                </p>
                <p className="text-title font-mono font-bold tracking-[0.22em] tabular-nums text-fg">
                  {tokenData.checkInCode}
                </p>
                <p className="text-caption text-fg-3">
                  Students can type this code if camera scanning is unavailable.
                </p>
              </div>
            )}

            <div className="w-full pt-3 border-t border-line flex items-center justify-between gap-3">
              <span className="text-caption font-mono tabular-nums text-fg-3 min-w-0 truncate">
                {tokenData.token}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void fetchToken(true)}
                className="shrink-0 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Rotate</span>
              </Button>
            </div>
          </div>
        ) : (
          <div className="p-6 rounded-card bg-sunken border border-line text-center space-y-2">
            <p className="text-secondary text-fg-2">No active QR token issued.</p>
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => void fetchToken(true)}
            >
              Generate QR Token
            </Button>
          </div>
        )}

        {/* Interactive Scan Verification Form */}
        <form onSubmit={handleScanSubmit} className="space-y-3 pt-3 border-t border-line">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <label
              htmlFor="qr-student-input"
              className="text-overline font-semibold text-fg-3 uppercase tracking-[0.06em]"
            >
              Front-Desk Scan Verification
            </label>
            <div className="inline-flex items-center self-start sm:self-auto gap-1 bg-sunken p-0.5 rounded-control text-caption font-medium shrink-0">
              <Button
                type="button"
                variant={scanAction === "CHECK_IN" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setScanAction("CHECK_IN")}
                className={`!min-h-8 !px-3 !py-1 !rounded-tag !text-caption whitespace-nowrap ${
                  scanAction === "CHECK_IN"
                    ? "!bg-surface !text-fg !border-line !font-semibold"
                    : "!border-transparent !text-fg-2 hover:!text-fg !font-medium"
                }`}
              >
                Check In
              </Button>
              <Button
                type="button"
                variant={scanAction === "CHECK_OUT" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setScanAction("CHECK_OUT")}
                className={`!min-h-8 !px-3 !py-1 !rounded-tag !text-caption whitespace-nowrap ${
                  scanAction === "CHECK_OUT"
                    ? "!bg-surface !text-fg !border-line !font-semibold"
                    : "!border-transparent !text-fg-2 hover:!text-fg !font-medium"
                }`}
              >
                Check Out
              </Button>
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
              placeholder="Enter Member ID or Code (e.g. APX-1039)"
              className={fieldControlClasses({ className: "flex-1 font-mono tabular-nums" })}
            />
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={isSubmittingScan}
              loading={isSubmittingScan}
            >
              <UserCheck className="w-4 h-4" strokeWidth={1.75} />
              <span>{isSubmittingScan ? "Verifying..." : "Verify & Punch"}</span>
            </Button>
          </div>

          {scanError && (
            <div
              role="alert"
              className="p-4 rounded-card bg-bad-bg border border-bad/25 text-bad text-secondary flex items-start gap-2.5"
            >
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.75} />
              <div className="space-y-0.5">
                <p className="font-semibold uppercase tracking-[0.06em] text-overline">
                  Not Allowed
                </p>
                <p className="font-medium">{scanError}</p>
              </div>
            </div>
          )}

          {scanSuccess && (
            <div
              role="status"
              className={`p-4 rounded-card border text-secondary flex items-start justify-between gap-2 ${
                scanWarning
                  ? "bg-warn-bg border-warn/25 text-warn"
                  : "bg-ok-bg border-ok/25 text-ok"
              }`}
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2
                  className="w-5 h-5 shrink-0 mt-0.5"
                  strokeWidth={1.75}
                />
                <div className="space-y-0.5">
                  <p className="font-semibold uppercase tracking-[0.06em] text-overline">
                    {scanWarning ? "Allowed (Due / Shift Notice)" : "Allowed"}
                  </p>
                  <p className="font-semibold text-fg">{scanSuccess}</p>
                  {scanWarning && (
                    <p className="text-caption font-medium">{scanWarning}</p>
                  )}
                </div>
              </div>
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => {
                  setScanSuccess(null);
                  setScanWarning(null);
                }}
              >
                Next Scan
              </Button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

export default QrTerminalModal;
