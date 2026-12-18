"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  MapPin,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  Wallet,
} from "lucide-react";
import { Section } from "@/components/ui/Section";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Dropdown } from "@/components/ui/Dropdown";
import type { ErasureRequest, StudentAppFeatureToggles, StudentAppSettings } from "@/types";

interface SanitizedGateway {
  enabled: boolean;
  provider: "SANDBOX" | "RAZORPAY" | "CASHFREE";
  keyId: string;
  hasKeySecret: boolean;
  hasWebhookSecret: boolean;
  upiId: string;
  upiQrDirectEnabled: boolean;
  allowPartPayment: boolean;
  highValueStepUpPaise: number;
  allowCouponStacking: boolean;
}

type StaffAppSettingsView = Omit<StudentAppSettings, "paymentGateway"> & {
  paymentGateway: SanitizedGateway;
};

interface AdoptionStats {
  totalStudents: number;
  activatedCount: number;
  signedIn7dCount: number;
  notActivatedCount: number;
  pendingRequestsCount: number;
}

interface StudentAppSettingsCardProps {
  canConfigure: boolean;
  showToast: (message: string, tone?: "success" | "error" | "info") => void;
}

const FEATURE_LABELS: Array<{ key: keyof StudentAppFeatureToggles; label: string; desc: string }> = [
  { key: "onlinePayment", label: "Online dues & renewal", desc: "Razorpay/Cashfree or UPI direct renewal in app" },
  { key: "upiQrFallback", label: "UPI QR fallback", desc: "Direct branch UPI QR & UTR submission mode" },
  { key: "coupons", label: "Promo coupons", desc: "Allow entering discount codes during renewal" },
  { key: "pausePass", label: "Self-service pause pass", desc: "Pause pass within monthly & plan limits" },
  { key: "seatChange", label: "Seat change requests", desc: "Submit seat switch or waitlist requests" },
  { key: "shiftChange", label: "Shift change requests", desc: "Request shift upgrade/switch from desk" },
  { key: "lockerRequests", label: "Locker requests", desc: "Request or manage locker allocation" },
  { key: "documentsUpload", label: "Document status view", desc: "View verification status & retention info" },
  { key: "studyTimer", label: "In-app study timer", desc: "Session focus & Pomodoro timer on Home" },
  { key: "streaks", label: "Attendance streaks", desc: "Show present days & timing compliance" },
  { key: "seatView", label: "Read-only floor view", desc: "Highlight own seat location on hall map" },
  { key: "notices", label: "Noticeboard", desc: "Show library announcements and holiday alerts" },
  { key: "referrals", label: "Referral friend rewards", desc: "Share referral code and view status" },
];

export function StudentAppSettingsCard({
  canConfigure,
  showToast,
}: StudentAppSettingsCardProps) {
  const [settings, setSettings] = useState<StaffAppSettingsView | null>(null);
  const [adoption, setAdoption] = useState<AdoptionStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [wifiInput, setWifiInput] = useState("");
  const [keySecretDraft, setKeySecretDraft] = useState("");
  const [webhookSecretDraft, setWebhookSecretDraft] = useState("");
  const [posterCode, setPosterCode] = useState<{ token: string; svg: string; label: string } | null>(null);
  const [erasureRequests, setErasureRequests] = useState<ErasureRequest[]>([]);
  const [erasureBusyId, setErasureBusyId] = useState<string | null>(null);

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [res, erRes] = await Promise.all([
        fetch("/api/settings/student-app", { cache: "no-store" }),
        fetch("/api/students/erasure-requests", { cache: "no-store" }),
      ]);
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        settings?: StaffAppSettingsView;
        adoption?: AdoptionStats;
        error?: string;
      } | null;
      if (!res.ok || !json?.success || !json.settings) {
        throw new Error(json?.error || "Failed to load Student App settings.");
      }
      setSettings(json.settings);
      setAdoption(json.adoption || null);
      setWifiInput((json.settings.allowedWifiSsids || []).join(", "));

      if (erRes.ok) {
        const erJson = (await erRes.json().catch(() => null)) as {
          success?: boolean;
          requests?: ErasureRequest[];
        } | null;
        if (erJson?.success) setErasureRequests(erJson.requests || []);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load Student App settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSettings();
  }, [fetchSettings]);

  const handleSave = async () => {
    if (!settings || !canConfigure) return;
    setSaving(true);
    try {
      const allowedWifiSsids = wifiInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/settings/student-app", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...settings,
          allowedWifiSsids,
          paymentGateway: {
            ...settings.paymentGateway,
            ...(keySecretDraft.trim() ? { keySecret: keySecretDraft.trim() } : {}),
            ...(webhookSecretDraft.trim() ? { webhookSecret: webhookSecretDraft.trim() } : {}),
          },
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        settings?: StaffAppSettingsView;
        error?: string;
      } | null;
      if (!res.ok || !json?.success || !json.settings) {
        showToast(json?.error || "Failed to save Student App settings.", "error");
        return;
      }
      setSettings(json.settings);
      setKeySecretDraft("");
      setWebhookSecretDraft("");
      showToast("Student App settings saved.", "success");
    } catch {
      showToast("Network error while saving settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation || !settings) {
      showToast("Browser GPS unavailable.", "error");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSettings((prev) =>
          prev
            ? {
                ...prev,
                branchLatLng: {
                  lat: Number(pos.coords.latitude.toFixed(6)),
                  lng: Number(pos.coords.longitude.toFixed(6)),
                },
              }
            : prev
        );
        showToast("Captured current branch coordinates.", "success");
      },
      () => {
        showToast("Location permission denied.", "error");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleGeneratePoster = async (kind: "daily" | "static") => {
    try {
      const res = await fetch(`/api/attendance/qr-token?poster=${kind}`, { cache: "no-store" });
      const data = (await res.json().catch(() => null)) as {
        success?: boolean;
        posterToken?: string;
        token?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.success) {
        showToast(data?.error || "Could not generate branch poster QR.", "error");
        return;
      }
      const qrToken = data.posterToken || data.token || "";
      const { renderQrSvg } = await import("@/lib/domain/qr-svg");
      const svg = await renderQrSvg(qrToken, { width: 180, margin: 1, errorCorrectionLevel: "M" });
      setPosterCode({
        token: qrToken,
        svg,
        label: kind === "daily" ? "Today's Reception Poster QR" : "Permanent Desk Poster QR",
      });
    } catch {
      showToast("Could not render poster QR.", "error");
    }
  };

  if (loading) {
    return (
      <Section variant="card">
        <div className="space-y-3 animate-pulse">
          <div className="h-5 w-40 bg-sunken rounded-tag" />
          <div className="h-10 bg-sunken rounded-control" />
          <div className="h-24 bg-sunken rounded-control" />
        </div>
      </Section>
    );
  }

  if (loadError || !settings) {
    return (
      <Section variant="card">
        <div className="space-y-3">
          <p className="text-secondary text-bad">{loadError || "Settings unavailable."}</p>
          <Button variant="secondary" onClick={() => void fetchSettings()}>
            <RefreshCw className="w-4 h-4" />
            Retry
          </Button>
        </div>
      </Section>
    );
  }

  const inputClass =
    "w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent";

  return (
    <div className="space-y-4">
      {adoption && (
        <Section variant="card">
          <div className="mb-3">
            <h3 className="text-section font-semibold text-fg">Portal Adoption</h3>
            <p className="text-caption text-fg-3">Live student portal usage across active members</p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-line border border-line rounded-control">
            <div className="p-3.5">
              <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">Activated</p>
              <p className="text-figure font-semibold tabular-nums text-fg mt-0.5">
                {adoption.activatedCount} / {adoption.totalStudents}
              </p>
            </div>
            <div className="p-3.5">
              <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">Active (7d)</p>
              <p className="text-figure font-semibold tabular-nums text-accent mt-0.5">
                {adoption.signedIn7dCount}
              </p>
            </div>
            <div className="p-3.5">
              <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">Pending Requests</p>
              <p className="text-figure font-semibold tabular-nums text-warn mt-0.5">
                {adoption.pendingRequestsCount}
              </p>
            </div>
            <div className="p-3.5">
              <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">Not Activated</p>
              <p className="text-figure font-semibold tabular-nums text-fg-2 mt-0.5">
                {adoption.notActivatedCount}
              </p>
            </div>
          </div>
        </Section>
      )}

      <Section variant="card">
        <div className="mb-3">
          <h3 className="text-section font-semibold text-fg">Access &amp; Recovery</h3>
          <p className="text-caption text-fg-3">
            Students sign in with password after setting up via their 24h invite link. Configure Forgot-Password OTP channels below.
          </p>
        </div>
        <div className="space-y-4 text-secondary">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-semibold text-fg flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-accent" />
                Enable Student Portal
              </p>
              <p className="text-caption text-fg-3">
                Allow admitted students and linked guardians to sign in at /student.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.enabled}
              disabled={!canConfigure}
              onClick={() => setSettings({ ...settings, enabled: !settings.enabled })}
              className={`min-h-11 px-3 rounded-control border text-caption font-semibold cursor-pointer ${
                settings.enabled
                  ? "bg-ok-tint border-ok/30 text-ok"
                  : "bg-sunken border-line text-fg-2"
              }`}
            >
              {settings.enabled ? "Enabled" : "Disabled"}
            </button>
          </div>

          {!settings.enabled && (
            <div>
              <label className="block font-semibold text-fg-2 mb-1">
                Notice shown when disabled
              </label>
              <input
                type="text"
                value={settings.disabledMessage || ""}
                onChange={(e) => setSettings({ ...settings, disabledMessage: e.target.value })}
                placeholder="Student portal is temporarily unavailable."
                className={inputClass}
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-line">
            <div>
              <label className="block font-semibold text-fg-2 mb-1">
                Forgot-Password &amp; Recovery OTP Channels
              </label>
              <div className="flex flex-wrap gap-2">
                {(["WHATSAPP", "SMS"] as const).map((ch) => {
                  const active = settings.allowedOtpChannels.includes(ch);
                  return (
                    <button
                      key={ch}
                      type="button"
                      disabled={!canConfigure}
                      onClick={() => {
                        const next = active
                          ? settings.allowedOtpChannels.filter((c) => c !== ch)
                          : [...settings.allowedOtpChannels, ch];
                        if (next.length > 0) {
                          setSettings({ ...settings, allowedOtpChannels: next });
                        }
                      }}
                      className={`min-h-11 px-3 rounded-control border text-caption font-semibold cursor-pointer ${
                        active
                          ? "bg-accent-soft border-accent/30 text-accent"
                          : "bg-surface border-line text-fg-2"
                      }`}
                    >
                      {ch === "WHATSAPP" ? "WhatsApp" : "SMS fallback"}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-fg-2 mb-1">
                Default Device Limit
              </label>
              <Dropdown
                disabled={!canConfigure}
                triggerVariant="field"
                value={String(settings.maxDevicesPerStudent ?? 1)}
                onChange={(val) =>
                  setSettings({
                    ...settings,
                    maxDevicesPerStudent: Number(val),
                  })
                }
                options={[
                  { value: "1", label: "1 device (Hard Cap — Recommended)" },
                  { value: "2", label: "2 devices (Phone + Tablet)" },
                  { value: "3", label: "3 devices" },
                  { value: "5", label: "5 devices" },
                ]}
              />
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 pt-2 border-t border-line cursor-pointer">
            <div>
              <span className="font-semibold text-fg flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-accent" />
                Require App PIN / Passkey on reopen
              </span>
              <p className="text-caption text-fg-3">
                Prompts students to set a 4-digit unlock PIN or biometric lock.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.requirePinOrPasskey}
              disabled={!canConfigure}
              onChange={(e) =>
                setSettings({ ...settings, requirePinOrPasskey: e.target.checked })
              }
              className="w-5 h-5 accent-teal-700"
            />
          </label>
        </div>
      </Section>

      <Section variant="card">
        <div className="mb-3">
          <h3 className="text-section font-semibold text-fg">QR Check-in &amp; Second Verification</h3>
          <p className="text-caption text-fg-3">
            Support rotating desk screen QR, static poster QR, and optional Wi-Fi or GPS presence
          </p>
        </div>
        <div className="space-y-4 text-secondary">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-fg-2 mb-1">Allowed QR Mode</label>
              <Dropdown
                triggerVariant="field"
                ariaLabel="QR Check-in mode"
                fullWidth
                disabled={!canConfigure}
                value={settings.qrCheckInMode}
                onChange={(val) =>
                  setSettings({
                    ...settings,
                    qrCheckInMode: val as StudentAppSettings["qrCheckInMode"],
                  })
                }
                options={[
                  { value: "BOTH", label: "Both Live Screen + Reception Poster" },
                  { value: "LIVE_SCREEN", label: "Live Rotating Screen QR Only" },
                  { value: "STATIC_POSTER", label: "Reception Printed Poster Only" },
                ]}
              />
            </div>
            <div>
              <label className="block font-semibold text-fg-2 mb-1">Second Check Factor</label>
              <Dropdown
                triggerVariant="field"
                ariaLabel="Second verification factor"
                fullWidth
                disabled={!canConfigure}
                value={settings.secondCheckMode}
                onChange={(val) =>
                  setSettings({
                    ...settings,
                    secondCheckMode: val as StudentAppSettings["secondCheckMode"],
                  })
                }
                options={[
                  { value: "NONE", label: "None (QR / Code only)" },
                  { value: "LOCATION", label: "GPS Proximity (150m)" },
                  { value: "WIFI", label: "Library Wi-Fi SSID" },
                  { value: "STAFF_CONFIRM", label: "Require Desk Confirm" },
                ]}
              />
            </div>
          </div>

          {settings.secondCheckMode === "WIFI" && (
            <div>
              <label className="block font-semibold text-fg-2 mb-1">
                Library Wi-Fi Network Names (comma-separated)
              </label>
              <input
                type="text"
                value={wifiInput}
                onChange={(e) => setWifiInput(e.target.value)}
                placeholder="ApexStudy_5G, ApexReadingHall"
                className={inputClass}
              />
            </div>
          )}

          {settings.secondCheckMode === "LOCATION" && (
            <div className="p-3 rounded-control bg-sunken border border-line space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-fg">Branch GPS Pin</span>
                <Button variant="secondary" size="sm" onClick={handleCaptureGps}>
                  <MapPin className="w-3.5 h-3.5" />
                  Use current GPS
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  placeholder="Latitude"
                  value={settings.branchLatLng?.lat ?? ""}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      branchLatLng: {
                        lat: Number(e.target.value),
                        lng: settings.branchLatLng?.lng ?? 0,
                      },
                    })
                  }
                  className={inputClass}
                />
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  placeholder="Longitude"
                  value={settings.branchLatLng?.lng ?? ""}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      branchLatLng: {
                        lat: settings.branchLatLng?.lat ?? 0,
                        lng: Number(e.target.value),
                      },
                    })
                  }
                  className={inputClass}
                />
                <input
                  type="number"
                  inputMode="numeric"
                  min={50}
                  max={1000}
                  placeholder="Radius (m)"
                  value={settings.geofenceRadiusMeters}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      geofenceRadiusMeters: Number(e.target.value) || 150,
                    })
                  }
                  className={inputClass}
                />
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-line flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-fg">Printed Desk Posters</p>
              <p className="text-caption text-fg-3">
                Generate signed daily or permanent desk poster QR when tablet display is offline.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => void handleGeneratePoster("daily")}>
                <QrCode className="w-3.5 h-3.5" />
                Today&apos;s Poster QR
              </Button>
              <Button variant="secondary" size="sm" onClick={() => void handleGeneratePoster("static")}>
                <QrCode className="w-3.5 h-3.5" />
                Branch Poster QR
              </Button>
            </div>
          </div>

          {posterCode && (
            <div className="p-4 rounded-control bg-sunken border border-line flex flex-col sm:flex-row items-center gap-4">
              <div
                className="p-2 bg-white rounded-control border border-line shrink-0"
                dangerouslySetInnerHTML={{ __html: posterCode.svg }}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-semibold text-fg">{posterCode.label}</p>
                <p className="text-caption font-mono text-fg-3 break-all">{posterCode.token}</p>
                <Button variant="secondary" size="sm" onClick={() => window.print()}>
                  Print Poster
                </Button>
              </div>
            </div>
          )}
        </div>
      </Section>

      <Section variant="card">
        <div className="mb-3">
          <h3 className="text-section font-semibold text-fg">Features &amp; Request Rules</h3>
          <p className="text-caption text-fg-3">Toggle student modules, self-pause rules, and approval limits</p>
        </div>
        <div className="space-y-4 text-secondary">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FEATURE_LABELS.map((item) => (
              <label
                key={item.key}
                className="p-3 rounded-control border border-line bg-surface flex items-start justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-fg">{item.label}</p>
                  <p className="text-caption text-fg-3">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.features[item.key]}
                  disabled={!canConfigure}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      features: { ...settings.features, [item.key]: e.target.checked },
                    })
                  }
                  className="w-5 h-5 mt-0.5 accent-teal-700 shrink-0"
                />
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-line">
            <div>
              <label className="block font-semibold text-fg-2 mb-1">Max auto-pause days</label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={30}
                value={settings.approvalRules.pauseMaxAutoDays}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    approvalRules: {
                      ...settings.approvalRules,
                      pauseMaxAutoDays: Math.max(0, Number(e.target.value) || 0),
                    },
                  })
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="block font-semibold text-fg-2 mb-1">Front-desk max refund (INR)</label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={Math.round((settings.approvalRules.frontDeskMaxRefundPaise || 0) / 100)}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    approvalRules: {
                      ...settings.approvalRules,
                      frontDeskMaxRefundPaise: Math.max(0, Number(e.target.value) || 0) * 100,
                    },
                  })
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="block font-semibold text-fg-2 mb-1">Request SLA (hours)</label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={168}
                value={settings.requestSlaHours}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    requestSlaHours: Math.max(1, Number(e.target.value) || 24),
                  })
                }
                className={inputClass}
              />
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 pt-2 border-t border-line cursor-pointer">
            <div>
              <span className="font-semibold text-fg">Auto-approve pause within plan quota</span>
              <p className="text-caption text-fg-3">
                Extends end date immediately if student is below plan &amp; auto-pause cap.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.approvalRules.autoApprovePause}
              disabled={!canConfigure}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  approvalRules: {
                    ...settings.approvalRules,
                    autoApprovePause: e.target.checked,
                  },
                })
              }
              className="w-5 h-5 accent-teal-700"
            />
          </label>
        </div>
      </Section>

      <Section variant="card">
        <div className="mb-3">
          <h3 className="text-section font-semibold text-fg">Online Payments &amp; UPI</h3>
          <p className="text-caption text-fg-3">Configure automated payment gateway and optional direct library UPI QR</p>
        </div>
        <div className="space-y-4 text-secondary">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-fg-2 mb-1 flex items-center gap-1.5">
                <Wallet className="w-4 h-4 text-accent" />
                Payment Gateway Provider
              </label>
              <Dropdown
                triggerVariant="field"
                ariaLabel="Payment gateway provider"
                fullWidth
                disabled={!canConfigure}
                value={settings.paymentGateway.provider}
                onChange={(val) =>
                  setSettings({
                    ...settings,
                    paymentGateway: {
                      ...settings.paymentGateway,
                      enabled: true,
                      provider: val as "SANDBOX" | "RAZORPAY" | "CASHFREE",
                    },
                  })
                }
                options={[
                  { value: "SANDBOX", label: "StudySpace Built-in Sandbox" },
                  { value: "RAZORPAY", label: "Razorpay" },
                  { value: "CASHFREE", label: "Cashfree" },
                ]}
              />
            </div>
            <div>
              <label className="block font-semibold text-fg-2 mb-1">Key ID / Merchant ID</label>
              <input
                type="text"
                value={settings.paymentGateway.keyId}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    paymentGateway: { ...settings.paymentGateway, keyId: e.target.value },
                  })
                }
                placeholder="rzp_live_..."
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-fg-2">Gateway Key Secret</label>
                {settings.paymentGateway.hasKeySecret && <Badge variant="active">Configured</Badge>}
              </div>
              <input
                type="password"
                value={keySecretDraft}
                onChange={(e) => setKeySecretDraft(e.target.value)}
                placeholder={settings.paymentGateway.hasKeySecret ? "Leave blank to keep existing" : "Enter secret"}
                className={inputClass}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-fg-2">Webhook Secret</label>
                {settings.paymentGateway.hasWebhookSecret && <Badge variant="active">Configured</Badge>}
              </div>
              <input
                type="password"
                value={webhookSecretDraft}
                onChange={(e) => setWebhookSecretDraft(e.target.value)}
                placeholder={settings.paymentGateway.hasWebhookSecret ? "Leave blank to keep existing" : "Enter webhook secret"}
                className={inputClass}
              />
            </div>
          </div>

          <div className="pt-3 border-t border-line space-y-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <span className="font-semibold text-fg">Allow Direct Library UPI QR + UTR Mode</span>
                <p className="text-caption text-fg-3">
                  Show branch UPI QR for students to pay and submit UTR for staff confirmation.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.paymentGateway.upiQrDirectEnabled}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    paymentGateway: {
                      ...settings.paymentGateway,
                      upiQrDirectEnabled: e.target.checked,
                    },
                  })
                }
                className="w-5 h-5 accent-teal-700"
              />
            </label>

            {settings.paymentGateway.upiQrDirectEnabled && (
              <div>
                <label className="block font-semibold text-fg-2 mb-1">Branch UPI ID (VPA)</label>
                <input
                  type="text"
                  value={settings.paymentGateway.upiId}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      paymentGateway: { ...settings.paymentGateway, upiId: e.target.value },
                    })
                  }
                  placeholder="apexstudy@okicici"
                  className={inputClass}
                />
              </div>
            )}
          </div>
        </div>
      </Section>

      <Section variant="card">
        <div className="mb-3">
          <h3 className="text-section font-semibold text-fg">Quiet Hours, Languages &amp; DPDP Retention</h3>
          <p className="text-caption text-fg-3">
            Control reminder frequency, supported portal languages, and automatic document pruning
          </p>
        </div>
        <div className="space-y-4 text-secondary">
          <div className="flex flex-wrap gap-3">
            {(
              [
                { key: "en", label: "English" },
                { key: "hi", label: "Hindi (हिन्दी)" },
                { key: "mr", label: "Marathi (मराठी)" },
              ] as const
            ).map((lang) => {
              const checked = settings.languages.enabled.includes(lang.key);
              return (
                <label
                  key={lang.key}
                  className="min-h-11 px-3 rounded-control border border-line bg-surface inline-flex items-center gap-2 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={lang.key === "en"}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? Array.from(new Set([...settings.languages.enabled, lang.key]))
                        : settings.languages.enabled.filter((k) => k !== lang.key);
                      setSettings({
                        ...settings,
                        languages: {
                          ...settings.languages,
                          enabled: next.length > 0 ? next : ["en"],
                        },
                      });
                    }}
                    className="w-4 h-4 accent-teal-700"
                  />
                  <span className="font-medium text-fg">{lang.label}</span>
                </label>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-line">
            <div>
              <label className="block font-semibold text-fg-2 mb-1">Quiet start (IST hr)</label>
              <input
                type="number"
                min={18}
                max={23}
                value={settings.quietHours.startHourIst}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    quietHours: { ...settings.quietHours, startHourIst: Number(e.target.value) || 21 },
                  })
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="block font-semibold text-fg-2 mb-1">Quiet end (IST hr)</label>
              <input
                type="number"
                min={4}
                max={11}
                value={settings.quietHours.endHourIst}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    quietHours: { ...settings.quietHours, endHourIst: Number(e.target.value) || 7 },
                  })
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="block font-semibold text-fg-2 mb-1">ID doc auto-delete (days)</label>
              <input
                type="number"
                min={30}
                max={365}
                value={settings.retention.idDocDeleteAfterDays}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    retention: {
                      ...settings.retention,
                      idDocDeleteAfterDays: Math.max(30, Number(e.target.value) || 90),
                    },
                  })
                }
                className={inputClass}
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <Button
              variant="primary"
              disabled={saving || !canConfigure}
              onClick={() => void handleSave()}
            >
              {saving ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{saving ? "Saving..." : "Save Student App Settings"}</span>
            </Button>
          </div>
        </div>
      </Section>

      {erasureRequests.length > 0 && (
        <Section variant="card">
          <div className="mb-3">
            <h3 className="text-section font-semibold text-fg">DPDP Data Erasure Requests</h3>
            <p className="text-caption text-fg-3">
              Student self-service erasure queue. Tax receipts stay archived after PII anonymization.
            </p>
          </div>
          <div className="divide-y divide-line border border-line rounded-control">
            {erasureRequests.slice(0, 10).map((req) => (
              <div key={req.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-caption">
                <div>
                  <p className="font-semibold text-fg">
                    <span className="font-mono">{req.studentCode}</span> — {req.reason}
                  </p>
                  <p className="text-fg-3 tabular-nums">
                    Requested {req.createdAt.slice(0, 10)} | Status: {req.status}
                  </p>
                </div>
                {req.status === "PENDING" ? (
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={erasureBusyId === req.id}
                      onClick={async () => {
                        setErasureBusyId(req.id);
                        try {
                          await fetch("/api/students/erasure-requests", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ requestId: req.id, action: "DECLINE" }),
                          });
                          await fetchSettings();
                          showToast("Erasure request declined.", "info");
                        } finally {
                          setErasureBusyId(null);
                        }
                      }}
                    >
                      Decline
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={erasureBusyId === req.id}
                      onClick={async () => {
                        setErasureBusyId(req.id);
                        try {
                          const r = await fetch("/api/students/erasure-requests", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ requestId: req.id, action: "APPROVE" }),
                          });
                          const j = (await r.json().catch(() => ({}))) as { error?: string };
                          if (!r.ok) {
                            showToast(j.error || "Could not process erasure.", "error");
                          } else {
                            showToast("Student PII erased (receipts archived).", "success");
                          }
                          await fetchSettings();
                        } finally {
                          setErasureBusyId(null);
                        }
                      }}
                    >
                      Approve &amp; Erase PII
                    </Button>
                  </div>
                ) : (
                  <Badge variant={req.status === "COMPLETED" ? "active" : "neutral"}>
                    {req.status}
                  </Badge>
                )}
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
