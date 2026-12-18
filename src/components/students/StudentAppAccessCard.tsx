"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Ban,
  CheckCircle2,
  Copy,
  KeyRound,
  LogOut,
  MessageCircle,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Trash2,
  UserPlus,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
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
  canInvite: boolean;
  canBlock: boolean;
  canResetSessions: boolean;
  showToast: (msg: string, tone?: "success" | "error" | "info") => void;
}

export function StudentAppAccessCard({
  studentId,
  studentName,
  canInvite,
  canBlock,
  canResetSessions,
  showToast,
}: StudentAppAccessCardProps) {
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
      <div className="mt-5 pt-4 border-t border-line animate-pulse space-y-2">
        <div className="h-4 w-32 bg-sunken rounded-tag" />
        <div className="h-14 bg-sunken rounded-control" />
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="mt-6 pt-5 border-t border-line space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-overline font-semibold uppercase tracking-wider text-fg-3 flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-accent" />
            Student App Access
          </h2>
          <p className="text-caption text-fg-3 mt-0.5 tabular-nums">
            {data.hasPassword
              ? "Password configured"
              : "Password not set yet"}
            {data.activatedAt
              ? ` | Activated ${new Date(data.activatedAt).toLocaleDateString("en-IN")}`
              : ""}
            {data.lastSignedInAt
              ? ` | Last active ${new Date(data.lastSignedInAt).toLocaleDateString("en-IN")}`
              : ""}
          </p>
        </div>

        <Badge variant={data.studentAppBlocked ? "overdue" : data.activatedAt ? "active" : "neutral"}>
          {data.studentAppBlocked ? "App Blocked" : data.activatedAt ? "Activated" : "Invited / Unactivated"}
        </Badge>
      </div>

      {data.studentAppBlocked && data.studentAppBlockedReason && (
        <div className="p-3 rounded-control bg-bad-tint border border-bad/25 text-caption text-bad">
          Block reason: {data.studentAppBlockedReason}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {canInvite && (
          <Button
            variant="secondary"
            size="sm"
            disabled={Boolean(busyAction)}
            onClick={() => void runAction({ action: "GENERATE_INVITE" }, "INVITE")}
          >
            {busyAction === "INVITE" ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <KeyRound className="w-3.5 h-3.5" />
            )}
            <span>Password Setup Link (24h)</span>
          </Button>
        )}

        {canResetSessions && data.sessions.length > 0 && (
          <Button
            variant="secondary"
            size="sm"
            disabled={Boolean(busyAction)}
            onClick={() => void runAction({ action: "REVOKE_ALL_SESSIONS" }, "REVOKE")}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out all ({data.sessions.length})</span>
          </Button>
        )}

        {canBlock && (
          data.studentAppBlocked ? (
            <Button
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
              variant="secondary"
              size="sm"
              onClick={() => setShowBlockInput((v) => !v)}
            >
              <Ban className="w-3.5 h-3.5 text-bad" />
              <span>Block App</span>
            </Button>
          )
        )}
      </div>

      {inviteUrl && (
        <div className="p-3 rounded-control bg-sunken border border-line space-y-2 text-caption">
          <p className="font-semibold text-fg">Single-use 24h Invite Link for {studentName}</p>
          <p className="font-mono text-fg-2 break-all">{inviteUrl}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void navigator.clipboard.writeText(inviteUrl);
                showToast("Invite link copied.", "success");
              }}
            >
              <Copy className="w-3.5 h-3.5" />
              Copy link
            </Button>
            {whatsappLink && (
              <a
                href={whatsappLink}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-9 px-3 rounded-control border border-line bg-surface text-fg font-semibold inline-flex items-center gap-1.5 hover:bg-sunken"
              >
                <MessageCircle className="w-3.5 h-3.5 text-ok" />
                Send via WhatsApp
              </a>
            )}
          </div>
        </div>
      )}

      {showBlockInput && !data.studentAppBlocked && (
        <div className="p-3 rounded-control bg-sunken border border-line space-y-2.5 text-caption">
          <label className="block font-semibold text-fg">Reason for blocking app access</label>
          <input
            type="text"
            value={blockReason}
            onChange={(e) => setBlockReason(e.target.value)}
            placeholder="e.g. Lost phone reported / dues dispute"
            className="w-full min-h-11 lg:min-h-9 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
          />
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setShowBlockInput(false)}>
              Cancel
            </Button>
            <Button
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

      {(() => {
        const effectiveLimit = data.deviceLimit ?? 1;
        const devices = data.registeredDevices ?? [];
        const hasCustomLimit = data.maxDevicesAllowed !== null && data.maxDevicesAllowed !== undefined;
        return (
          <div className="p-3 rounded-control bg-sunken border border-line space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
                  Registered Devices
                </p>
                <p className="text-caption text-fg-2 tabular-nums">
                  {devices.length} / {effectiveLimit} {effectiveLimit === 1 ? "device" : "devices"} allowed
                  {hasCustomLimit ? " (Custom permission)" : " (Library default)"}
                </p>
              </div>
              {canResetSessions && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {effectiveLimit > 1 && (
                    <Button
                      variant="secondary"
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
                      <Plus className="w-3.5 h-3.5" />
                      <span>Allow Another Device</span>
                    </Button>
                  )}
                  {devices.length > 0 && (
                    <Button
                      variant="secondary"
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
              <p className="text-caption text-fg-3">
                No device bound yet. The first phone that signs in takes slot 1.
              </p>
            ) : (
              <div className="space-y-1.5">
                {devices.map((d) => (
                  <div
                    key={d.id}
                    className="py-2 px-3 rounded-control bg-surface border border-line flex flex-wrap items-center justify-between gap-2 text-caption"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-semibold text-fg truncate">
                          {d.deviceLabel} {d.sharedDevice ? "(Shared 12h)" : ""}
                        </p>
                        <Badge variant={d.hasActiveSession ? "active" : "neutral"}>
                          {d.hasActiveSession ? "Signed in" : "Slot held"}
                        </Badge>
                      </div>
                      <p className="text-fg-3 tabular-nums mt-0.5">
                        Added {new Date(d.firstSeenAt).toLocaleDateString("en-IN")} | Seen{" "}
                        {new Date(d.lastSeenAt).toLocaleString("en-IN")}
                      </p>
                    </div>
                    {canResetSessions && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={Boolean(busyAction)}
                        onClick={() =>
                          void runAction(
                            { action: "REMOVE_DEVICE", deviceId: d.id },
                            `REMOVE_${d.id}`
                          )
                        }
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between">
          <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
            Parent / Guardian Links
          </p>
          {canInvite && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowGuardianForm((v) => !v)}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Link Guardian
            </Button>
          )}
        </div>

        {data.guardians.length === 0 ? (
          <p className="text-caption text-fg-3">No parent or guardian linked.</p>
        ) : (
          <div className="space-y-1.5">
            {data.guardians.map((g) => (
              <div
                key={g.id}
                className="py-2 px-3 rounded-control bg-sunken border border-line flex items-center justify-between gap-2 text-caption"
              >
                <div>
                  <p className="font-semibold text-fg">
                    {g.name} ({g.maskedPhone})
                  </p>
                  <p className="text-fg-3">
                    {g.canPay ? "Can pay & view" : "View only"}
                  </p>
                </div>
                {canBlock && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      void runAction({ action: "UNLINK_GUARDIAN", guardianId: g.id }, "UNLINK")
                    }
                  >
                    Remove
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}

        {showGuardianForm && (
          <div className="p-3 rounded-control bg-sunken border border-line space-y-2 text-caption">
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
              <Button variant="secondary" size="sm" onClick={() => setShowGuardianForm(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!guardianName.trim() || !guardianPhone.trim() || Boolean(busyAction)}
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
      </div>
    </div>
  );
}
