"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, QrCode, MapPin, Wifi, CheckCircle2, AlertTriangle } from "lucide-react";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";
import { Button } from "@/components/ui/Button";
import type { StudentPortalCopy } from "@/lib/i18n/student-translations";

interface QrCheckInSheetProps {
  isOpen: boolean;
  onClose: () => void;
  isCheckedIn: boolean;
  qrCheckInMode: "LIVE_SCREEN" | "STATIC_POSTER" | "BOTH";
  secondCheckMode: "NONE" | "WIFI" | "LOCATION" | "STAFF_CONFIRM";
  dailyQrSvg?: string;
  studentCode?: string;
  copy: StudentPortalCopy;
  onSubmitScan: (payload: {
    qrCode?: string;
    manualCode?: string;
    wifiSsid?: string;
    location?: { lat: number; lng: number } | null;
  }) => Promise<{ ok: boolean; error?: string; actionRequired?: string }>;
  onJumpToPay: () => void;
}

export function QrCheckInSheet({
  isOpen,
  onClose,
  isCheckedIn,
  qrCheckInMode,
  secondCheckMode,
  dailyQrSvg,
  studentCode,
  copy,
  onSubmitScan,
  onJumpToPay,
}: QrCheckInSheetProps) {
  const [manualCode, setManualCode] = useState("");
  const [qrInput, setQrInput] = useState("");
  const [wifiSsid, setWifiSsid] = useState("");
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locStatus, setLocStatus] = useState<string | null>(null);
  const [showDigitalId, setShowDigitalId] = useState(false);
  const [scannerActive, setScannerActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [autoScanSupported, setAutoScanSupported] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionRequired, setActionRequired] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const onSubmitScanRef = useRef(onSubmitScan);
  onSubmitScanRef.current = onSubmitScan;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const stopCameraTracks = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopCameraTracks();
      setScannerActive(false);
      setCameraStarting(false);
      setError(null);
      setActionRequired(null);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      stopCameraTracks();
    };
  }, []);

  const stopCamera = () => {
    stopCameraTracks();
    setScannerActive(false);
    setCameraStarting(false);
  };

  // Attach MediaStream to <video> and start QR frame detection AFTER React mounts the <video> element
  useEffect(() => {
    if (!isOpen || !scannerActive) return;
    const videoEl = videoRef.current;
    const stream = streamRef.current;
    if (!videoEl || !stream) return;

    let cancelled = false;
    let tickTimer: number | null = null;
    let scanSubmitted = false;

    videoEl.srcObject = stream;
    void videoEl.play().catch(() => {
      // Autoplay handled via muted + playsInline attributes
    });

    const Detector = (
      window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
        };
      }
    ).BarcodeDetector;

    if (!Detector) {
      setAutoScanSupported(false);
      return () => {
        cancelled = true;
      };
    }

    let detector: {
      detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
    };
    try {
      detector = new Detector({ formats: ["qr_code"] });
      setAutoScanSupported(true);
    } catch {
      setAutoScanSupported(false);
      return () => {
        cancelled = true;
      };
    }

    const tick = async () => {
      if (cancelled || scanSubmitted || !streamRef.current || !videoRef.current) return;
      try {
        if (videoRef.current.readyState >= 2) {
          const barcodes = await detector.detect(videoRef.current);
          const raw = barcodes[0]?.rawValue?.trim();
          if (raw && !cancelled && !scanSubmitted) {
            scanSubmitted = true;
            stopCameraTracks();
            setScannerActive(false);
            setQrInput(raw);
            setError(null);
            setActionRequired(null);
            setBusy(true);
            try {
              const res = await onSubmitScanRef.current({ qrCode: raw });
              if (!res.ok) {
                setError(res.error || "Check-in failed.");
                setActionRequired(res.actionRequired || null);
              } else {
                setManualCode("");
                setQrInput("");
                onCloseRef.current();
              }
            } finally {
              setBusy(false);
            }
            return;
          }
        }
      } catch {
        // Ignore single-frame detection errors while camera initializes
      }
      if (!cancelled && streamRef.current) {
        tickTimer = window.setTimeout(() => void tick(), 400);
      }
    };

    tickTimer = window.setTimeout(() => void tick(), 350);

    return () => {
      cancelled = true;
      if (tickTimer !== null) {
        window.clearTimeout(tickTimer);
      }
    };
  }, [isOpen, scannerActive]);

  const handleStartCamera = async () => {
    setError(null);
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      setError(
        "Camera requires HTTPS (or localhost). Open this page over HTTPS or enter the 6-character code below."
      );
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Camera access unavailable in this browser. Enter the 6-character code below.");
      return;
    }

    setCameraStarting(true);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
      } catch (firstErr) {
        const errName = firstErr instanceof DOMException ? firstErr.name : "";
        if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
          throw firstErr;
        }
        // Fallback to any available webcam when rear environment camera constraints fail
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      stopCameraTracks();
      streamRef.current = stream;
      setScannerActive(true);
    } catch (err) {
      const errName = err instanceof DOMException ? err.name : "";
      if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
        setError("No camera found on this device. Enter the 6-character code below.");
      } else if (errName === "NotReadableError" || errName === "TrackStartError") {
        setError(
          "Camera is in use by another app. Close it and retry, or enter the 6-character code below."
        );
      } else {
        setError("Camera permission denied. Allow camera access or enter the 6-character code on the reception screen.");
      }
      setScannerActive(false);
    } finally {
      setCameraStarting(false);
    }
  };

  const handleFetchLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocStatus("Location is not supported on this device.");
      return;
    }
    setLocStatus("Checking location...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocStatus("Location verified.");
      },
      () => {
        setLocStatus("Could not read location. Allow location permission and retry.");
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const submitPayload = async (explicitQr?: string, explicitPin?: string) => {
    setError(null);
    setActionRequired(null);
    setBusy(true);
    try {
      const codeVal = (explicitPin ?? manualCode).trim();
      const qrVal = (explicitQr ?? qrInput).trim();
      const res = await onSubmitScan({
        ...(qrVal ? { qrCode: qrVal } : {}),
        ...(codeVal ? { manualCode: codeVal } : {}),
        ...(secondCheckMode === "WIFI" && wifiSsid.trim() ? { wifiSsid: wifiSsid.trim() } : {}),
        ...(secondCheckMode === "LOCATION" && location ? { location } : {}),
      });
      if (!res.ok) {
        setError(res.error || "Check-in failed.");
        setActionRequired(res.actionRequired || null);
        return;
      }
      setManualCode("");
      setQrInput("");
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitPayload();
  };

  return (
    <MobileDetailSheet
      isOpen={isOpen}
      onClose={onClose}
      title={isCheckedIn ? copy.checkOut : copy.checkIn}
      subtitle={copy.scanPosterHint}
      fields={[]}
    >
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-container bg-bad-tint border border-bad/30 text-caption text-bad space-y-2 font-medium"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            {actionRequired === "RENEW" && (
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={() => {
                  onClose();
                  onJumpToPay();
                }}
              >
                {copy.renew}
              </Button>
            )}
          </div>
        )}

        {scannerActive ? (
          <div className="space-y-2">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-52 object-cover rounded-container border border-line bg-sunken"
            />
            {!autoScanSupported && (
              <p className="text-overline text-fg-3">
                Live camera preview active — if auto-scan isn&apos;t supported in this browser, enter the 6-character code below.
              </p>
            )}
            <Button type="button" variant="secondary" size="md" onClick={stopCamera} className="w-full justify-center">
              Stop camera
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            loading={cameraStarting}
            onClick={() => void handleStartCamera()}
            className="w-full justify-center"
          >
            <Camera className="w-4 h-4 text-accent" />
            <span>{cameraStarting ? "Starting camera..." : "Open Camera Scanner"}</span>
          </Button>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {qrCheckInMode !== "STATIC_POSTER" && (
            <div>
              <label htmlFor="manual-checkin-code" className="block text-caption font-semibold text-fg mb-1">
                {copy.enterSixCharCode}
              </label>
              <input
                id="manual-checkin-code"
                type="text"
                maxLength={6}
                placeholder="e.g. K7M4P2"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg font-mono text-center tracking-[0.2em] text-base outline-none focus:border-accent"
              />
            </div>
          )}

          <div>
            <label htmlFor="qr-token-input" className="block text-caption font-semibold text-fg-2 mb-1">
              Or paste scanned library QR text
            </label>
            <input
              id="qr-token-input"
              type="text"
              placeholder="SSBR:... or reception token"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              className="w-full min-h-11 px-3 rounded-control border border-line bg-surface text-fg font-mono text-base sm:text-sm outline-none focus:border-accent"
            />
          </div>

          {secondCheckMode === "LOCATION" && (
            <div className="p-3 rounded-container bg-sunken border border-line flex items-center justify-between gap-3">
              <div className="text-caption text-fg-2 flex items-center gap-2 min-w-0">
                <MapPin className="w-4 h-4 text-accent shrink-0" />
                <span className="truncate">{locStatus || "Verify you are inside the library."}</span>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={handleFetchLocation}>
                {location ? "Verified" : "Verify GPS"}
              </Button>
            </div>
          )}

          {secondCheckMode === "WIFI" && (
            <div>
              <label htmlFor="wifi-ssid-input" className="flex items-center gap-1.5 text-caption font-semibold text-fg mb-1">
                <Wifi className="w-3.5 h-3.5 text-accent" />
                <span>Library Wi-Fi Network Name (SSID)</span>
              </label>
              <input
                id="wifi-ssid-input"
                type="text"
                placeholder="e.g. Apex-Study-5G"
                value={wifiSsid}
                onChange={(e) => setWifiSsid(e.target.value)}
                className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm outline-none focus:border-accent"
              />
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={busy}
            disabled={!manualCode.trim() && !qrInput.trim()}
            className="w-full min-h-12 justify-center"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{isCheckedIn ? copy.checkOut : copy.checkIn}</span>
          </Button>
        </form>

        {dailyQrSvg && (
          <div className="pt-2 border-t border-line">
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => setShowDigitalId((v) => !v)}
              className="w-full !justify-between !border-0 !px-1 !text-ink-2 hover:!text-ink"
            >
              <span className="flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-accent" />
                <span>Show Digital ID pass for reception tablet</span>
              </span>
              <span className="text-accent font-semibold">{showDigitalId ? "Hide" : "Show"}</span>
            </Button>
            {showDigitalId && (
              <div className="mt-2 p-4 rounded-card bg-surface border border-line flex flex-col items-center gap-2">
                <div
                  className="w-40 h-40 bg-white p-2 rounded-seat-sm border border-line [&>svg]:w-full [&>svg]:h-full"
                  dangerouslySetInnerHTML={{ __html: dailyQrSvg }}
                />
                {studentCode && <span className="font-mono text-caption font-semibold text-ink">{studentCode}</span>}
              </div>
            )}
          </div>
        )}
      </div>
    </MobileDetailSheet>
  );
}
