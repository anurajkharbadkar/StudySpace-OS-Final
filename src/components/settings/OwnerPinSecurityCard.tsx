"use client";

import React, { useState, useEffect, useCallback } from "react";
import { KeyRound, ShieldCheck, RefreshCw, History } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";

interface AuditEventItem {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  details: string;
  timestamp: string;
}

export function OwnerPinSecurityCard({
  tenantId,
  userRole,
  onNotify,
}: {
  tenantId: string;
  userRole: string;
  onNotify: (msg: string, type: "success" | "error" | "info" | "warning") => void;
}) {
  const [pinConfigured, setPinConfigured] = useState(false);
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [savingPin, setSavingPin] = useState(false);

  const [auditLogs, setAuditLogs] = useState<AuditEventItem[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [securityOnlyFilter, setSecurityOnlyFilter] = useState(true);

  const loadSecurityState = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const [pinRes, auditRes] = await Promise.all([
        fetch("/api/auth/owner-override", {
          headers: { "x-tenant-id": tenantId, "x-user-role": userRole },
        }),
        fetch("/api/audit?limit=15", {
          headers: { "x-tenant-id": tenantId, "x-user-role": userRole },
        }),
      ]);

      if (pinRes.ok) {
        const pinData = (await pinRes.json()) as { configured?: boolean };
        setPinConfigured(Boolean(pinData.configured));
      }
      if (auditRes.ok) {
        const auditData = (await auditRes.json()) as { logs?: AuditEventItem[] };
        setAuditLogs(auditData.logs ?? []);
      }
    } finally {
      setLoadingLogs(false);
    }
  }, [tenantId, userRole]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadSecurityState();
    });
    return () => {
      active = false;
    };
  }, [loadSecurityState]);

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(newPin.trim())) {
      onNotify("Owner Security PIN must be 4 to 6 digits.", "warning");
      return;
    }

    setSavingPin(true);
    try {
      const res = await fetch("/api/auth/owner-override", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": tenantId,
          "x-user-role": userRole,
        },
        body: JSON.stringify({
          currentPin: pinConfigured ? currentPin.trim() : undefined,
          newPin: newPin.trim(),
        }),
      });
      const data = (await res.json()) as { error?: string; success?: boolean };
      if (!res.ok || !data.success) {
        onNotify(data.error || "Failed to update Owner Security PIN.", "error");
        return;
      }
      setCurrentPin("");
      setNewPin("");
      onNotify("Owner Security PIN saved securely.", "success");
      await loadSecurityState();
    } catch {
      onNotify("Network error while saving Owner PIN.", "error");
    } finally {
      setSavingPin(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Owner Security PIN Configuration */}
      <Section variant="card" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-fg">
            <KeyRound className="w-4 h-4 text-accent" />
            <div>
              <h2 className="font-semibold text-sm">Owner Step-Up Security PIN</h2>
              <p className="text-caption text-fg-3">
                Required to authorize cash drawer variance overrides and staff-initiated refunds.
              </p>
            </div>
          </div>
          <Badge variant={pinConfigured ? "active" : "expiring"}>
            {pinConfigured ? "PIN ACTIVE" : "NOT SET"}
          </Badge>
        </div>

        <form
          onSubmit={handleSavePin}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-caption bg-sunken p-4 rounded-control border border-line"
        >
          {pinConfigured && (
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value)}
              placeholder="Current Owner PIN"
              aria-label="Current Owner PIN"
              className="min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
            />
          )}
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            placeholder={pinConfigured ? "New 4-6 digit PIN" : "Set 4-6 digit Owner PIN"}
            aria-label="New Owner Security PIN"
            className="min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm focus:outline-none focus:border-accent"
          />
          <Button type="submit" disabled={savingPin}>
            <ShieldCheck className="w-4 h-4" />
            <span>{savingPin ? "Updating..." : pinConfigured ? "Rotate Owner PIN" : "Set Owner PIN"}</span>
          </Button>
        </form>
      </Section>

      {/* Security & Access Audit Trail */}
      <Section variant="card" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-fg">
            <History className="w-4 h-4 text-accent" />
            <h3 className="font-semibold text-sm">Recent Access &amp; Governance Audit Log</h3>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSecurityOnlyFilter((v) => !v)}
              className={securityOnlyFilter ? "bg-accent-soft border-accent/30 text-accent" : ""}
            >
              {securityOnlyFilter ? "Security Events" : "All Events"}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadSecurityState()}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </Button>
          </div>
        </div>

        {loadingLogs ? (
          <div className="h-20 bg-sunken rounded-control animate-pulse" />
        ) : (() => {
          const displayedLogs = securityOnlyFilter
            ? auditLogs.filter(
                (log) =>
                  log.action === "SETTINGS_UPDATE" ||
                  log.action === "VIEW_STUDENT_PII" ||
                  /staff|session|pin|override|role|pii/i.test(log.details)
              )
            : auditLogs;
          if (displayedLogs.length === 0) {
            return (
              <p className="text-caption text-fg-3 py-4 text-center">
                No {securityOnlyFilter ? "security or access " : ""}audit events recorded yet.
              </p>
            );
          }
          return (
            <div className="divide-y divide-line">
              {displayedLogs.map((log) => (
                <div
                  key={log.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-caption"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-fg">
                      {log.details}
                    </p>
                    <p className="text-overline text-fg-3 mt-0.5">
                      By {log.actorName} ({log.actorRole})
                    </p>
                  </div>
                  <span className="tabular-nums text-overline text-fg-3 shrink-0">
                    {log.timestamp.slice(0, 19).replace("T", " ")}
                  </span>
                </div>
              ))}
            </div>
          );
        })()}
      </Section>
    </div>
  );
}
