"use client";

import React, { useState, useEffect, useCallback } from "react";
import { KeyRound, ShieldCheck, RefreshCw, History } from "lucide-react";
import { Badge } from "@/components/ui/Badge";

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
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#0D2137] dark:text-white">
            <KeyRound className="w-4 h-4 text-[#00A896]" />
            <div>
              <h2 className="font-bold text-sm">Owner Step-Up Security PIN</h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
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
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-[#F8FAFC] dark:bg-slate-950 p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-800"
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
              className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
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
            className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
          />
          <button
            type="submit"
            disabled={savingPin}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-60 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-white" />
            <span>{savingPin ? "Updating..." : pinConfigured ? "Rotate Owner PIN" : "Set Owner PIN"}</span>
          </button>
        </form>
      </div>

      {/* Security & Access Audit Trail */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#0D2137] dark:text-white">
            <History className="w-4 h-4 text-[#00A896]" />
            <h3 className="font-bold text-sm">Recent Access &amp; Governance Audit Log</h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSecurityOnlyFilter((v) => !v)}
              className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                securityOnlyFilter
                  ? "bg-[#E6F7F5] border-[#99E2D8] text-[#007A6E]"
                  : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              }`}
            >
              {securityOnlyFilter ? "Security Events" : "All Events"}
            </button>
            <button
              type="button"
              onClick={() => void loadSecurityState()}
              className="min-h-[44px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {loadingLogs ? (
          <div className="h-20 bg-slate-100 dark:bg-slate-800 rounded-xl animate-pulse" />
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
              <p className="text-xs text-slate-400 py-4 text-center">
                No {securityOnlyFilter ? "security or access " : ""}audit events recorded yet.
              </p>
            );
          }
          return (
            <div className="divide-y divide-[#F1F5F9] dark:divide-slate-800">
              {displayedLogs.map((log) => (
                <div
                  key={log.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0D2137] dark:text-slate-100">
                      {log.details}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      By {log.actorName} ({log.actorRole})
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                    {log.timestamp.slice(0, 19).replace("T", " ")}
                  </span>
                </div>
              ))}
            </div>
          );
        })()}
      </div>
    </div>
  );
}
