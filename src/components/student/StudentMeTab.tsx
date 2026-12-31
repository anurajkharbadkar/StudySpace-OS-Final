"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ChevronRight,
  Download,
  Globe,
  IdCard,
  KeyRound,
  Lock,
  LogOut,
  Map as MapIcon,
  Phone,
  Share2,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";
import { DriveMediaInput } from "@/components/ui/DriveMediaInput";
import { formatPaise } from "@/lib/money";
import type { StudentLocale, StudentPortalCopy } from "@/lib/i18n/student-translations";
import type { StudentPortalMeResponse } from "./types";

interface StudentMeTabProps {
  me: StudentPortalMeResponse;
  locale: StudentLocale;
  onChangeLocale: (next: StudentLocale) => void;
  copy: StudentPortalCopy;
  onOpenIdCard: () => void;
  onRefreshMe: () => Promise<void>;
  onSignedOut: () => void;
}

interface ActiveDeviceRow {
  id: string;
  deviceLabel: string;
  city: string | null;
  lastSeenAt: string;
  isCurrent: boolean;
  sharedDevice: boolean;
}

export function StudentMeTab({
  me,
  locale,
  onChangeLocale,
  copy,
  onOpenIdCard,
  onRefreshMe,
  onSignedOut,
}: StudentMeTabProps) {
  const student = me.student!;
  const m = student.activeMembership;
  const prefs = me.preferences;
  const enabledLocales = me.appConfig?.languages.enabled || ["en", "hi", "mr"];

  const [devices, setDevices] = useState<ActiveDeviceRow[]>([]);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [emailInput, setEmailInput] = useState(student.email || "");
  const [examInput, setExamInput] = useState(student.examTarget || "");
  const [avatarInput, setAvatarInput] = useState(student.avatarUrl || "");
  const [docUploadUrl, setDocUploadUrl] = useState("");
  const [avatarError, setAvatarError] = useState(false);
  const [erasureOpen, setErasureOpen] = useState(false);
  const [erasureReason, setErasureReason] = useState("");
  const [pinOpen, setPinOpen] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pwdOpen, setPwdOpen] = useState(false);
  const [currentPwdInput, setCurrentPwdInput] = useState("");
  const [newPwdInput, setNewPwdInput] = useState("");
  const [confirmPwdInput, setConfirmPwdInput] = useState("");
  const [referOpen, setReferOpen] = useState(false);
  const [friendName, setFriendName] = useState("");
  const [friendPhone, setFriendPhone] = useState("");
  const [referrals, setReferrals] = useState<Array<{ id: string; maskedPhone: string; status: string; createdAt: string }>>([]);
  const [seatMapOpen, setSeatMapOpen] = useState(false);
  const [seatRooms, setSeatRooms] = useState<
    Array<{
      id: string;
      name: string;
      floor: number;
      rows: number;
      cols: number;
      cells: Array<{ row: number; col: number; cellType: string; state: string; label: string }>;
    }>
  >([]);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadDevices = useCallback(async () => {
    const res = await fetch("/api/student/sessions", { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as { sessions?: ActiveDeviceRow[] };
      setDevices(json.sessions || []);
    }
  }, []);

  useEffect(() => {
    if (devicesOpen) void loadDevices();
  }, [devicesOpen, loadDevices]);

  const loadReferrals = useCallback(async () => {
    const res = await fetch("/api/student/referrals", { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as {
        referrals?: Array<{ id: string; maskedPhone: string; status: string; createdAt: string }>;
      };
      setReferrals(json.referrals || []);
    }
  }, []);

  const loadSeatView = useCallback(async () => {
    const res = await fetch("/api/student/seat-view", { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as {
        rooms?: Array<{
          id: string;
          name: string;
          floor: number;
          rows: number;
          cols: number;
          cells: Array<{ row: number; col: number; cellType: string; state: string; label: string }>;
        }>;
      };
      setSeatRooms(json.rooms || []);
    }
  }, []);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPwdInput.trim().length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (newPwdInput !== confirmPwdInput) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/student/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(me.appConfig?.hasPassword ? { currentPassword: currentPwdInput } : {}),
          newPassword: newPwdInput,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string; message?: string };
      if (!res.ok || !json.success) {
        setError(json.error || "Could not update password.");
        return;
      }
      setPwdOpen(false);
      setCurrentPwdInput("");
      setNewPwdInput("");
      setConfirmPwdInput("");
      setStatusNote(json.message || "Portal password updated.");
      await onRefreshMe();
    } finally {
      setBusy(false);
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/student/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SET_PIN", pin: pinInput.trim() }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string; message?: string };
      if (!res.ok || !json.success) {
        setError(json.error || "Could not save App PIN.");
        return;
      }
      setPinOpen(false);
      setPinInput("");
      setStatusNote(json.message || "App PIN updated.");
      await onRefreshMe();
    } finally {
      setBusy(false);
    }
  };

  const handleReferFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/student/referrals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ friendName: friendName.trim(), friendPhone: friendPhone.trim() }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string; message?: string };
      if (!res.ok || !json.success) {
        setError(json.error || "Could not submit referral.");
        return;
      }
      setFriendName("");
      setFriendPhone("");
      setStatusNote(json.message || "Referral saved.");
      await loadReferrals();
    } finally {
      setBusy(false);
    }
  };

  const handleConsentToggle = async (
    purpose: "WHATSAPP_SERVICE" | "WHATSAPP_MARKETING" | "ATTENDANCE_LOCATION",
    optIn: boolean
  ) => {
    setError(null);
    const res = await fetch("/api/student/consent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ purpose, optIn }),
    });
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !data.success) {
      setError(data.error || "Could not update preference.");
      return;
    }
    await onRefreshMe();
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/student/me/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: emailInput.trim(),
          examTarget: examInput.trim(),
          avatarUrl: avatarInput.trim(),
          ...(docUploadUrl.trim()
            ? {
                uploadDocument: {
                  kind: "ID_PROOF",
                  fileName: "Student Document (Drive)",
                  mimeType: docUploadUrl.startsWith("data:application/pdf")
                    ? "application/pdf"
                    : "image/jpeg",
                  dataUrl: docUploadUrl.trim(),
                },
              }
            : {}),
          preferredLocale: locale,
        }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        setError(data.error || "Could not save profile.");
        return;
      }
      setEditOpen(false);
      setDocUploadUrl("");
      setAvatarError(false);
      setStatusNote("Profile updated.");
      await onRefreshMe();
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/student/sessions?sessionId=${encodeURIComponent(sessionId)}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { success?: boolean; signedOutCurrent?: boolean };
      if (res.ok && data.success) {
        if (data.signedOutCurrent) {
          onSignedOut();
          return;
        }
        await loadDevices();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLogoutEverywhere = async () => {
    setBusy(true);
    try {
      await fetch("/api/student/auth/logout-all", { method: "POST" });
      if (typeof window !== "undefined") {
        localStorage.removeItem("studyspace_student_me_cache_v1");
        sessionStorage.clear();
      }
      onSignedOut();
    } finally {
      setBusy(false);
    }
  };

  const handleLogoutCurrent = async () => {
    await fetch("/api/student/auth/logout", { method: "POST" });
    if (typeof window !== "undefined") {
      localStorage.removeItem("studyspace_student_me_cache_v1");
      sessionStorage.clear();
    }
    onSignedOut();
  };

  const handleDownloadData = async () => {
    setError(null);
    const res = await fetch("/api/student/data-export", { method: "POST" });
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setError(j.error || "Export is available shortly.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${student.studentCode}-my-data.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusNote(`Downloaded ${student.studentCode}-my-data.json.`);
  };

  const handleErasureSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/student/erasure-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: erasureReason.trim() || "Leaving library" }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string; message?: string };
      if (!res.ok || !data.success) {
        setError(data.error || "Could not submit erasure request.");
        return;
      }
      setErasureOpen(false);
      setStatusNote(data.message || "Erasure request sent to the library owner.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-base font-semibold text-fg flex items-center gap-2">
        <User className="w-4 h-4 text-accent" />
        <span>{copy.tabs.me}</span>
      </h1>

      {error && (
        <div role="alert" className="p-3 rounded-container bg-bad-tint border border-bad/30 text-caption text-bad font-medium">
          {error}
        </div>
      )}
      {statusNote && (
        <div className="p-3 rounded-container bg-ok-tint border border-line text-caption text-ok font-medium">
          {statusNote}
        </div>
      )}

      {/* Identity & Read-only Pass Facts */}
      <Section className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-full bg-sunken text-fg-2 font-semibold text-sm flex items-center justify-center overflow-hidden shrink-0">
              {student.avatarUrl && !avatarError ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={student.avatarUrl}
                  alt={student.fullName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                student.fullName.slice(0, 2).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-fg truncate">{student.fullName}</p>
              <p className="text-caption text-fg-3 tabular-nums">
                <span className="font-mono">{student.studentCode}</span> {student.maskedPhone}
              </p>
              {student.examTarget && (
                <p className="text-caption text-fg-2 mt-0.5">
                  {student.examTarget.includes("_")
                    ? student.examTarget
                        .split("_")
                        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
                        .join(" ")
                        .replace(/\bUpsc\b/g, "UPSC")
                    : student.examTarget}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button type="button" variant="secondary" size="sm" onClick={onOpenIdCard}>
              <IdCard className="w-3.5 h-3.5 text-accent" />
              <span>ID Card</span>
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
              Edit
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-line text-caption tabular-nums">
          <div>
            <span className="text-fg-3 block text-overline">Seat &amp; Plan</span>
            <span className="font-medium text-fg">
              {m ? `${m.seatCode} (${m.planName})` : "No active pass"}
            </span>
          </div>
          <div>
            <span className="text-fg-3 block text-overline">Security Deposit</span>
            <span className="font-medium text-fg">{formatPaise(student.depositPaise)}</span>
          </div>
        </div>
        {Array.isArray(student.documents) && student.documents.length > 0 && (
          <div className="pt-2 border-t border-line text-caption space-y-1">
            <span className="text-fg-3 block text-overline">Documents</span>
            <div className="flex flex-wrap gap-2">
              {student.documents.map((doc) => (
                <a
                  key={doc.id}
                  href={doc.dataUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-tag bg-sunken border border-line text-accent font-medium hover:underline"
                >
                  <span>{doc.fileName}</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </Section>

      {/* Language Switcher */}
      <Section className="p-4 flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-fg flex items-center gap-2">
          <Globe className="w-4 h-4 text-accent" />
          <span>{copy.language}</span>
        </span>
        <div className="inline-flex items-center gap-1 p-1 rounded-control bg-sunken border border-line">
          {enabledLocales.map((loc) => (
            <Button
              key={loc}
              type="button"
              variant="ghost"
              size="sm"
              onClick={async () => {
                onChangeLocale(loc);
                await fetch("/api/student/me/profile", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ preferredLocale: loc }),
                }).catch(() => {});
              }}
              className={`!min-h-9 !px-3 !rounded-tag !text-caption !font-semibold uppercase ${
                locale === loc
                  ? "!bg-surface !text-ink !border !border-line-strong"
                  : "!border !border-transparent !text-ink-3 hover:!text-ink"
              }`}
            >
              {loc}
            </Button>
          ))}
        </div>
      </Section>

      {/* Privacy & Notification Preferences (ST-S03) */}
      <Section variant="bleed">
        <div className="px-4 py-2.5 border-b border-line flex items-center gap-2 text-overline font-bold text-ink-3 uppercase tracking-[0.07em]">
          <ShieldCheck className="w-3.5 h-3.5 text-accent" />
          <span>{copy.privacyConsent}</span>
        </div>
        <div className="divide-y divide-line px-4 text-caption">
          <label className="min-h-12 flex items-center justify-between gap-3 cursor-pointer">
            <span className="font-medium text-ink">WhatsApp pass &amp; fee reminders</span>
            <input
              type="checkbox"
              checked={!prefs?.whatsappServiceOptOut}
              onChange={(e) => void handleConsentToggle("WHATSAPP_SERVICE", e.target.checked)}
              className="w-5 h-5 accent-accent"
            />
          </label>
          <label className="min-h-12 flex items-center justify-between gap-3 cursor-pointer">
            <span className="font-medium text-ink">
              Library offers &amp; promotional updates
              {student.isMinor && (
                <span className="block text-overline text-ink-3">Off for students under 18</span>
              )}
            </span>
            <input
              type="checkbox"
              disabled={Boolean(student.isMinor)}
              checked={!prefs?.whatsappMarketingOptOut}
              onChange={(e) => void handleConsentToggle("WHATSAPP_MARKETING", e.target.checked)}
              className="w-5 h-5 accent-accent"
            />
          </label>
        </div>
      </Section>

      {/* Actions List: Devices, App PIN, Hall Map, Referrals, Export, Desk Help, Erasure */}
      <Section variant="bleed">
        <div className="divide-y divide-line">
          <Button
            type="button"
            variant="ghost"
            size="md"
            onClick={() => setDevicesOpen(true)}
            className="w-full !min-h-15 !px-4 !py-3 !rounded-none !border-0 !justify-between hover:!bg-sunken"
          >
            <span className="flex items-center gap-2.5 text-row font-medium text-ink">
              <Smartphone className="w-4 h-4 text-accent" />
              <span>{copy.devices}</span>
            </span>
            <ChevronRight className="w-4 h-4 text-ink-3" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="md"
            onClick={() => setPwdOpen(true)}
            className="w-full !min-h-15 !px-4 !py-3 !rounded-none !border-0 !justify-between hover:!bg-sunken"
          >
            <span className="flex items-center gap-2.5 text-row font-medium text-ink">
              <Lock className="w-4 h-4 text-accent" />
              <span>{me.appConfig?.hasPassword ? "Change Portal Password" : "Set Portal Password"}</span>
            </span>
            <ChevronRight className="w-4 h-4 text-ink-3" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="md"
            onClick={() => setPinOpen(true)}
            className="w-full !min-h-15 !px-4 !py-3 !rounded-none !border-0 !justify-between hover:!bg-sunken"
          >
            <span className="flex items-center gap-2.5 text-row font-medium text-ink">
              <KeyRound className="w-4 h-4 text-accent" />
              <span>{me.appConfig?.hasAppPin ? "Change / Remove 4-digit App PIN" : "Set 4-digit App PIN Lock"}</span>
            </span>
            <ChevronRight className="w-4 h-4 text-ink-3" />
          </Button>

          {me.appConfig?.features.seatView && (
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => {
                setSeatMapOpen(true);
                void loadSeatView();
              }}
              className="w-full !min-h-15 !px-4 !py-3 !rounded-none !border-0 !justify-between hover:!bg-sunken"
            >
              <span className="flex items-center gap-2.5 text-row font-medium text-ink">
                <MapIcon className="w-4 h-4 text-accent" />
                <span>View My Seat on Hall Map</span>
              </span>
              <ChevronRight className="w-4 h-4 text-ink-3" />
            </Button>
          )}

          {me.appConfig?.features.referrals && (
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => {
                setReferOpen(true);
                void loadReferrals();
              }}
              className="w-full !min-h-15 !px-4 !py-3 !rounded-none !border-0 !justify-between hover:!bg-sunken"
            >
              <span className="flex items-center gap-2.5 text-row font-medium text-ink">
                <Share2 className="w-4 h-4 text-accent" />
                <span>Refer a Friend</span>
              </span>
              <ChevronRight className="w-4 h-4 text-ink-3" />
            </Button>
          )}

          {me.library.deskPhone && (
            <a
              href={`tel:${me.library.deskPhone}`}
              className="w-full min-h-15 px-4 py-3 flex items-center justify-between text-left hover:bg-sunken transition-colors"
            >
              <span className="flex items-center gap-2.5 text-row font-medium text-ink">
                <Phone className="w-4 h-4 text-accent" />
                <span>{copy.callDesk} ({me.library.deskPhone})</span>
              </span>
              <ChevronRight className="w-4 h-4 text-ink-3" />
            </a>
          )}

          <Button
            type="button"
            variant="ghost"
            size="md"
            onClick={() => void handleDownloadData()}
            className="w-full !min-h-15 !px-4 !py-3 !rounded-none !border-0 !justify-between hover:!bg-sunken"
          >
            <span className="flex items-center gap-2.5 text-row font-medium text-ink">
              <Download className="w-4 h-4 text-accent" />
              <span>Download my library data</span>
            </span>
            <ChevronRight className="w-4 h-4 text-ink-3" />
          </Button>

          <Button
            type="button"
            variant="danger"
            size="md"
            onClick={() => setErasureOpen(true)}
            className="w-full !min-h-15 !px-4 !py-3 !rounded-none !border-0 !justify-between !bg-transparent hover:!bg-bad-bg"
          >
            <span className="flex items-center gap-2.5 text-row font-medium text-bad">
              <Trash2 className="w-4 h-4" />
              <span>Request data erasure</span>
            </span>
            <ChevronRight className="w-4 h-4 text-ink-3" />
          </Button>
        </div>
      </Section>

      {/* Sign out */}
      <Button
        type="button"
        variant="secondary"
        size="lg"
        onClick={() => void handleLogoutCurrent()}
        className="w-full min-h-11 justify-center"
      >
        <LogOut className="w-4 h-4" />
        <span>{copy.signOut}</span>
      </Button>

      {/* Devices Sheet */}
      <MobileDetailSheet
        isOpen={devicesOpen}
        onClose={() => setDevicesOpen(false)}
        title={copy.devices}
        subtitle="Manage active phones and browsers signed in to your pass."
        fields={[]}
      >
        <div className="space-y-4">
          <div className="divide-y divide-line border border-line rounded-container overflow-hidden">
            {devices.length === 0 ? (
              <p className="p-4 text-caption text-fg-3">Current browser session active.</p>
            ) : (
              devices.map((d) => (
                <div key={d.id} className="p-3.5 flex items-center justify-between gap-3 text-caption">
                  <div className="min-w-0">
                    <p className="font-semibold text-fg flex items-center gap-1.5 truncate">
                      <span>{d.deviceLabel}</span>
                      {d.isCurrent && <Badge variant="active">This device</Badge>}
                    </p>
                    <p className="text-fg-3 tabular-nums mt-0.5">
                      Last seen {d.lastSeenAt.slice(0, 10)}
                      {d.city ? ` (${d.city})` : ""}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleRevokeSession(d.id)}
                  >
                    {copy.signOut}
                  </Button>
                </div>
              ))
            )}
          </div>

          <Button
            type="button"
            variant="secondary"
            size="lg"
            disabled={busy}
            onClick={() => void handleLogoutEverywhere()}
            className="w-full justify-center text-bad border-bad/30"
          >
            <LogOut className="w-4 h-4" />
            <span>{copy.signOutAll}</span>
          </Button>
        </div>
      </MobileDetailSheet>

      {/* Edit Allowed Details Sheet */}
      <MobileDetailSheet
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Profile Details"
        subtitle="To change your mobile number or ID proof, ask the library desk."
        fields={[]}
      >
        <form onSubmit={handleSaveProfile} className="space-y-4 text-caption">
          <div>
            <label className="block font-semibold text-fg-2 mb-1">Email</label>
            <input
              type="email"
              inputMode="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold text-fg-2 mb-1">Exam / Study Goal</label>
            <input
              type="text"
              placeholder="e.g. UPSC, CA Final, NEET"
              value={examInput}
              onChange={(e) => setExamInput(e.target.value)}
              className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm"
            />
          </div>
          <DriveMediaInput
            id="student-me-avatar-url"
            layout="minimal"
            label="Profile Photo"
            optionalTag="(Optional)"
            value={avatarInput}
            onChange={setAvatarInput}
            acceptLocalFile
            previewShape="circle"
          />
          {me.appConfig?.features.documentsUpload && (
            <DriveMediaInput
              id="student-me-doc-url"
              layout="minimal"
              label="ID Proof Document"
              optionalTag="(Optional)"
              value={docUploadUrl}
              onChange={setDocUploadUrl}
              acceptLocalFile
              allowPdfLocalFile
              previewShape="square"
            />
          )}
          <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full justify-center">
            Save Changes
          </Button>
        </form>
      </MobileDetailSheet>

      {/* Erasure Sheet */}
      <MobileDetailSheet
        isOpen={erasureOpen}
        onClose={() => setErasureOpen(false)}
        title="Request Data Erasure"
        subtitle={`Data fiduciary: ${me.appConfig?.retention.dataFiduciaryName || me.library.name}`}
        fields={[]}
      >
        <form onSubmit={handleErasureSubmit} className="space-y-4 text-caption">
          <p className="text-fg-2">
            Your personal contact details and documents will be erased once any dues are cleared.
            Tax invoices and payment receipts remain archived per accounting law.
          </p>
          <input
            type="text"
            placeholder="Reason (e.g. Finished exams)"
            value={erasureReason}
            onChange={(e) => setErasureReason(e.target.value)}
            className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm"
          />
          <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full justify-center">
            Send Erasure Request
          </Button>
        </form>
      </MobileDetailSheet>

      {/* App PIN Lock Sheet */}
      <MobileDetailSheet
        isOpen={pinOpen}
        onClose={() => setPinOpen(false)}
        title="4-Digit App PIN Lock"
        subtitle="Protect your pass & receipts when opening the Student App."
        fields={[]}
      >
        <form onSubmit={handleSavePin} className="space-y-4 text-caption">
          <div>
            <label className="block font-semibold text-fg-2 mb-1">Enter 4-digit numeric PIN</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              required
              pattern="\d{4}"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="1234"
              className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-center font-mono tracking-[0.4em] text-base"
            />
          </div>
          <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full justify-center">
            Save 4-Digit PIN
          </Button>
          {me.appConfig?.hasAppPin && !me.appConfig?.requirePinOrPasskey && (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await fetch("/api/student/pin", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "CLEAR_PIN" }),
                  });
                  setPinOpen(false);
                  await onRefreshMe();
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full justify-center"
            >
              Remove App PIN
            </Button>
          )}
        </form>
      </MobileDetailSheet>

      {/* Read-Only Privacy-Safe Seat Map Sheet */}
      <MobileDetailSheet
        isOpen={seatMapOpen}
        onClose={() => setSeatMapOpen(false)}
        title="Study Hall Seat Map"
        subtitle={`Your seat: ${m?.seatCode || "Flexible"} (Only your seat is labeled)`}
        fields={[]}
      >
        <div className="space-y-4 text-caption">
          {seatRooms.length === 0 ? (
            <p className="text-fg-3 py-4 text-center">Seat map unavailable for your branch.</p>
          ) : (
            seatRooms.map((room) => (
              <div key={room.id} className="space-y-2">
                <p className="font-semibold text-fg">
                  {room.name} (Floor {room.floor})
                </p>
                <div className="overflow-x-auto pb-1">
                  <div
                    className="grid gap-1.5 min-w-0"
                    style={{ gridTemplateColumns: `repeat(${Math.max(1, room.cols)}, minmax(28px, 1fr))` }}
                  >
                  {room.cells.map((cell, idx) => {
                    if (cell.cellType !== "SEAT") {
                      return (
                        <div
                          key={`${room.id}-${idx}`}
                          className="h-8 rounded-tag bg-page border border-dashed border-line flex items-center justify-center text-overline text-fg-3"
                        >
                          {cell.cellType === "DOOR" ? "Door" : ""}
                        </div>
                      );
                    }
                    const cls =
                      cell.state === "MINE"
                        ? "bg-accent text-on-accent border-accent font-semibold"
                        : cell.state === "FREE"
                          ? "bg-ok-tint text-ok border-ok/30"
                          : "bg-sunken text-fg-3 border-line";
                    return (
                      <div
                        key={`${room.id}-${idx}`}
                        className={`h-8 rounded-tag border flex items-center justify-center font-mono text-overline tabular-nums ${cls}`}
                      >
                        {cell.state === "MINE" ? cell.label : cell.state === "FREE" ? "Free" : "Seat"}
                      </div>
                    );
                  })}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </MobileDetailSheet>

      {/* Set / Change Password Sheet */}
      <MobileDetailSheet
        isOpen={pwdOpen}
        onClose={() => setPwdOpen(false)}
        title={me.appConfig?.hasPassword ? "Change Portal Password" : "Set Portal Password"}
        subtitle="Use your phone number or student code with this password to sign in anywhere."
        fields={[]}
      >
        <form onSubmit={handleChangePassword} className="space-y-4 text-caption">
          {me.appConfig?.hasPassword && (
            <div>
              <label className="block font-semibold text-fg-2 mb-1">Current Password</label>
              <input
                type="password"
                required
                value={currentPwdInput}
                onChange={(e) => setCurrentPwdInput(e.target.value)}
                className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm"
              />
            </div>
          )}
          <div>
            <label className="block font-semibold text-fg-2 mb-1">New Password (min 6 characters)</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPwdInput}
              onChange={(e) => setNewPwdInput(e.target.value)}
              className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold text-fg-2 mb-1">Confirm New Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPwdInput}
              onChange={(e) => setConfirmPwdInput(e.target.value)}
              className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm"
            />
          </div>
          <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full justify-center">
            Save Password
          </Button>
        </form>
      </MobileDetailSheet>

      {/* Refer a Friend Sheet */}
      <MobileDetailSheet
        isOpen={referOpen}
        onClose={() => setReferOpen(false)}
        title="Refer a Friend"
        subtitle={`Your referral code: ${student.studentCode}`}
        fields={[]}
      >
        <div className="space-y-4 text-caption">
          <form onSubmit={handleReferFriend} className="space-y-3">
            <input
              type="text"
              required
              value={friendName}
              onChange={(e) => setFriendName(e.target.value)}
              placeholder="Friend's Full Name"
              className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm"
            />
            <input
              type="tel"
              inputMode="numeric"
              required
              value={friendPhone}
              onChange={(e) => setFriendPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
              placeholder="10-digit Mobile Number"
              className="w-full min-h-11 px-3 rounded-control border border-line-strong bg-surface text-fg text-base sm:text-sm"
            />
            <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full justify-center">
              Send Referral
            </Button>
          </form>

          {referrals.length > 0 && (
            <div className="pt-3 border-t border-line space-y-1.5">
              <p className="text-overline uppercase font-semibold text-fg-3">Your Referrals</p>
              {referrals.map((r) => (
                <div key={r.id} className="p-2.5 rounded-control bg-sunken border border-line flex justify-between">
                  <span className="font-mono text-fg">{r.maskedPhone}</span>
                  <Badge variant={r.status === "CREDITED" ? "active" : "neutral"}>{r.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      </MobileDetailSheet>
    </div>
  );
}
