"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Ban,
  CheckCircle2,
  Copy,
  KeyRound,
  Laptop,
  LogOut,
  MessageCircle,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserPlus,
} from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

interface AppAccessPayload {
  activatedAt: string | null;
  lastSignedInAt: string | null;
  studentAppBlocked: boolean;
  studentAppBlockedReason: string | null;
  hasPassword?: boolean;
  passwordSetAt?: string | null;
  deviceLimit?: number;
  maxDevicesAllowed?: number | null;
  libraryDeviceLimit?: number;
  registeredDevices?: Array<{
    id: string;
    deviceLabel: string;
    firstSeenAt: string;
    lastSeenAt: string;
    hasActiveSession: boolean;
    sharedDevice: boolean;
  }>;
  sessions: Array<{
    id: string;
    deviceLabel: string;
    city: string | null;
    lastSeenAt: string;
    createdAt: string;
    sharedDevice: boolean;
  }>;
  guardians: Array<{
    id: string;
    name: string;
    maskedPhone: string;
    canPay: boolean;
    canView: boolean;
    verifiedAt: string | null;
  }>;
}

interface StudentAppAccessCardProps {
  studentId: string;
  studentName: string;
  studentStatus?: string;
  canInvite: boolean;
  canBlock: boolean;
  canResetSessions: boolean;
  showToast: (msg: string, tone?: "success" | "error" | "info") => void;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatShortDateTimeLabel(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function isDesktopDevice(label: string): boolean {
  return /\b(mac|windows|linux|chrome|firefox|edge|desktop)\b/i.test(label);
}

/**
 * Clean flat-section Student Portal access, registered devices, and guardian link controls.
 */
export function StudentAppAccessCard({
  studentId,
  studentName,
  studentStatus,
  canInvite,
  canBlock,
  canResetSessions,
  showToast,
}: StudentAppAccessCardProps) {
  if (studentStatus === "PENDING") {
    return (
      <div className="py-5 px-4 rounded-control bg-sunken border border-line space-y-2 text-center">
        <p className="text-sm font-semibold text-fg">
          Student App Locked Until Confirmation
        </p>
        <p className="text-caption text-fg-2 max-w-md mx-auto">
          This enrollment is still pending desk review and fee collection. Confirm the enrollment in Enrollments before allocating Student App access or activation links.
        </p>
        <div className="pt-1">
          <a
            href="/admissions"
            className={buttonClasses({ variant: "secondary", size: "sm" })}
          >
            Review in Enrollments
          </a>
        </div>
      </div>
    );
  }
  const [data, setData] = useState<AppAccessPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [whatsappLink, setWhatsappLink] = useState<string | null>(null);
  const [showBlockInput, setShowBlockInput] = useState(false);
  const [blockReason, setBlockReason] = useState("");
  const [showGuardianForm, setShowGuardianForm] = useState(false);
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");

  const loadAccess = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/students/${encodeURIComponent(studentId)}/app-access`, {
        cache: "no-store",
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        appAccess?: AppAccessPayload;
      } | null;
      if (res.ok && json?.success && json.appAccess) {
        setData(json.appAccess);
      }
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    void loadAccess();
  }, [loadAccess]);

  const runAction = async (payload: Record<string, unknown>, label: string) => {
    setBusyAction(label);
    try {
      const res = await fetch(`/api/students/${encodeURIComponent(studentId)}/app-access`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        inviteUrl?: string;
        activationPath?: string;
        whatsappUrl?: string;
        message?: string;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        showToast(json?.error || "Action failed.", "error");
        return;
      }
      const rawInvite = json.inviteUrl || json.activationPath;
      if (rawInvite) {
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        const fullUrl = rawInvite.startsWith("http") ? rawInvite : `${origin}${rawInvite}`;
        setInviteUrl(fullUrl);
        if (json.whatsappUrl) {
          setWhatsappLink(json.whatsappUrl);
        } else {
          const msg = `Hi ${studentName}, tap this link to open your StudySpace Student App: ${fullUrl}`;
          setWhatsappLink(`https://wa.me/?text=${encodeURIComponent(msg)}`);
        }
      }
      showToast(json.message || "Updated student app access.", "success");
      setShowBlockInput(false);
      setBlockReason("");
      setShowGuardianForm(false);
      setGuardianName("");
      setGuardianPhone("");
      await loadAccess();
    } catch {
      showToast("Network error while updating app access.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <div className="pt-4 space-y-4 animate-pulse">
        <div className="h-5 w-40 bg-sunken rounded-tag" />
        <div className="h-10 bg-sunken rounded-control" />
        <div className="h-16 bg-sunken rounded-control" />
      </div>
    );
  }

  if (!data) return null;

  const effectiveLimit = data.deviceLimit ?? 1;
  const devices = data.registeredDevices ?? [];
  const hasCustomLimit =
    data.maxDevicesAllowed !== null && data.maxDevicesAllowed !== undefined;

  return (
    <div className="pt-4 space-y-6">
      {/* 1. Portal Status & Security Controls */}
      <section className="space-y-3.5 pb-5 border-b border-line">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 className="text-overline font-semibold uppercase tracking-wider text-fg-3 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} />
              <span>Student App Access</span>
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-caption text-fg-3 tabular-nums">
              <span className="font-medium text-fg-2">
                {data.hasPassword ? "Password configured" : "Password not set"}
              </span>
              {data.activatedAt && (
                <span>Activated {formatShortDate(data.activatedAt)}</span>
              )}
              {data.lastSignedInAt && (
                <span>Last active {formatShortDate(data.lastSignedInAt)}</span>
              )}
            </div>
          </div>

          <Badge
            variant={
              data.studentAppBlocked
                ? "overdue"
                : data.activatedAt
                  ? "active"
                  : "neutral"
            }
          >
            {data.studentAppBlocked
              ? "App Blocked"
              : data.activatedAt
                ? "Activated"
                : "Unactivated"}
          </Badge>
        </div>

        {data.studentAppBlocked && data.studentAppBlockedReason && (
          <div className="p-3 rounded-control bg-bad-tint border border-bad/25 text-caption text-bad">
            Block reason: {data.studentAppBlockedReason}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {canInvite && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={Boolean(busyAction)}
              onClick={() => void runAction({ action: "GENERATE_INVITE" }, "INVITE")}
            >
              {busyAction === "INVITE" ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <KeyRound className="w-3.5 h-3.5 text-accent" />
              )}
              <span>Password Setup Link (24h)</span>
            </Button>
          )}

          {canResetSessions && data.sessions.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={Boolean(busyAction)}
              onClick={() => void runAction({ action: "REVOKE_ALL_SESSIONS" }, "REVOKE")}
            >
              <LogOut className="w-3.5 h-3.5 text-fg-2" />
              <span>Sign out all ({data.sessions.length})</span>
            </Button>
          )}

          {canBlock &&
            (data.studentAppBlocked ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={Boolean(busyAction)}
                onClick={() => void runAction({ action: "UNBLOCK_APP" }, "UNBLOCK")}
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-ok" />
                <span>Unblock App</span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowBlockInput((v) => !v)}
                className="!text-bad hover:!bg-bad-tint"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Block App</span>
              </Button>
            ))}
        </div>

        {inviteUrl && (
          <div className="p-3.5 rounded-control bg-sunken border border-line space-y-2.5 text-caption">
            <p className="font-semibold text-fg">
              Single-use 24h setup link for {studentName}
            </p>
            <p className="font-mono text-fg-2 break-all">{inviteUrl}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  void navigator.clipboard.writeText(inviteUrl);
                  showToast("Invite link copied.", "success");
                }}
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy link</span>
              </Button>
              {whatsappLink && (
                <a
                  href={whatsappLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClasses({ variant: "secondary", size: "sm" })}
                >
                  <MessageCircle className="w-3.5 h-3.5 text-ok" />
                  <span>Send via WhatsApp</span>
                </a>
              )}
            </div>
          </div>
        )}

        {showBlockInput && !data.studentAppBlocked && (
          <div className="p-3.5 rounded-control bg-sunken border border-line space-y-2.5 text-caption">
            <label className="block font-semibold text-fg">
              Reason for blocking app access
            </label>
            <input
              type="text"
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="e.g. Lost phone reported or dues dispute"
              className="w-full min-h-11 lg:min-h-9 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
            />
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShowBlockInput(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={!blockReason.trim() || Boolean(busyAction)}
                onClick={() =>
                  void runAction({ action: "BLOCK_APP", reason: blockReason.trim() }, "BLOCK")
                }
              >
                Confirm Block
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* 2. Registered Devices (Flat Hairline List) */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-overline uppercase tracking-wider font-semibold text-fg-3">
              Registered Devices
            </h2>
            <p className="text-caption text-fg-2 tabular-nums mt-0.5">
              {devices.length} / {effectiveLimit}{" "}
              {effectiveLimit === 1 ? "device" : "devices"} allowed
              {hasCustomLimit ? " (Custom limit)" : " (Library default)"}
            </p>
          </div>

          {canResetSessions && (
            <div className="flex flex-wrap items-center gap-1.5">
              {effectiveLimit > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    void runAction(
                      { action: "SET_DEVICE_LIMIT", maxDevicesAllowed: effectiveLimit - 1 },
                      "LIMIT_DOWN"
                    )
                  }
                >
                  <Minus className="w-3.5 h-3.5" />
                  <span>Reduce</span>
                </Button>
              )}
              {effectiveLimit < 10 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    void runAction(
                      { action: "SET_DEVICE_LIMIT", maxDevicesAllowed: effectiveLimit + 1 },
                      "LIMIT_UP"
                    )
                  }
                >
                  <Plus className="w-3.5 h-3.5 text-accent" />
                  <span>Allow Another Device</span>
                </Button>
              )}
              {devices.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={Boolean(busyAction)}
                  onClick={() => void runAction({ action: "RESET_DEVICES" }, "RESET_DEVICES")}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Devices</span>
                </Button>
              )}
            </div>
          )}
        </div>

        {devices.length === 0 ? (
          <p className="py-3 border-t border-b border-line text-caption text-fg-3">
            No device bound yet. The first sign-in registers Slot 1 automatically.
          </p>
        ) : (
          <div className="divide-y divide-line border-t border-b border-line">
            {devices.map((d) => {
              const DesktopIcon = isDesktopDevice(d.deviceLabel) ? Laptop : Smartphone;
              return (
                <div
                  key={d.id}
                  className="py-3 flex items-center justify-between gap-3 min-h-[56px]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-control bg-sunken flex items-center justify-center text-fg-2 shrink-0">
                      <DesktopIcon className="w-4 h-4" strokeWidth={1.75} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-fg truncate">
                          {d.deviceLabel}
                          {d.sharedDevice ? " (Shared 12h)" : ""}
                        </p>
                        <Badge variant={d.hasActiveSession ? "active" : "neutral"}>
                          {d.hasActiveSession ? "Signed in" : "Slot held"}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-caption text-fg-3 tabular-nums mt-0.5">
                        <span>Added {formatShortDate(d.firstSeenAt)}</span>
                        <span>Seen {formatShortDateTimeLabel(d.lastSeenAt)}</span>
                      </div>
                    </div>
                  </div>

                  {canResetSessions && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={Boolean(busyAction)}
                      onClick={() =>
                        void runAction(
                          { action: "REMOVE_DEVICE", deviceId: d.id },
                          `REMOVE_${d.id}`
                        )
                      }
                      className="shrink-0 !text-fg-2 hover:!text-bad hover:!bg-bad-tint"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Parent / Guardian Links (Flat Hairline List) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-overline uppercase tracking-wider font-semibold text-fg-3 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} />
            <span>Parent / Guardian Links</span>
          </h2>
          {canInvite && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowGuardianForm((v) => !v)}
            >
              <UserPlus className="w-3.5 h-3.5 text-accent" />
              <span>Link Guardian</span>
            </Button>
          )}
        </div>

        {data.guardians.length === 0 ? (
          <p className="py-3 border-t border-b border-line text-caption text-fg-3">
            No parent or guardian linked.
          </p>
        ) : (
          <div className="divide-y divide-line border-t border-b border-line">
            {data.guardians.map((g) => (
              <div
                key={g.id}
                className="py-3 flex items-center justify-between gap-3 min-h-[56px] text-caption"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-fg truncate">
                    {g.name}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-caption text-fg-3 tabular-nums mt-0.5">
                    <span>{g.maskedPhone}</span>
                    <span>{g.canPay ? "Can pay & view" : "View only"}</span>
                  </div>
                </div>
                {canBlock && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      void runAction(
                        { action: "UNLINK_GUARDIAN", guardianId: g.id },
                        "UNLINK"
                      )
                    }
                    className="shrink-0 !text-fg-2 hover:!text-bad hover:!bg-bad-tint"
                  >
                    Remove
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}

        {showGuardianForm && (
          <div className="p-3.5 rounded-control bg-sunken border border-line space-y-2.5 text-caption">
            <input
              type="text"
              value={guardianName}
              onChange={(e) => setGuardianName(e.target.value)}
              placeholder="Parent / Guardian Name"
              className="w-full min-h-11 lg:min-h-9 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
            />
            <input
              type="tel"
              inputMode="numeric"
              value={guardianPhone}
              onChange={(e) => setGuardianPhone(e.target.value)}
              placeholder="10-digit Guardian Mobile"
              className="w-full min-h-11 lg:min-h-9 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
            />
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShowGuardianForm(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={
                  !guardianName.trim() || !guardianPhone.trim() || Boolean(busyAction)
                }
                onClick={() =>
                  void runAction(
                    {
                      action: "LINK_GUARDIAN",
                      guardianName: guardianName.trim(),
                      guardianPhone: guardianPhone.trim(),
                      canPay: true,
                      canView: true,
                    },
                    "GUARDIAN"
                  )
                }
              >
                Save Guardian
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
