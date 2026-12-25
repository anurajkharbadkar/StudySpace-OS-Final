"use client";

import React, { useState } from "react";
import { Blocks } from "lucide-react";
import { WorkspaceModulesPanel } from "@/components/ui/WorkspaceModulesPanel";
import type {
  TenantModulesConfig,
  ToggleableModuleKey,
} from "@/lib/domain/workspace-modules";
import type {
  SaasAddonId,
  TenantSubscriptionTier,
} from "@/lib/domain/subscription-plans";

interface ModulesSettingsCardProps {
  modules: TenantModulesConfig;
  subscriptionTier?: TenantSubscriptionTier | null;
  addons?: readonly SaasAddonId[];
  canModifySettings: boolean;
  onRefresh: () => Promise<void>;
  showToast: (m: string, type?: "success" | "error" | "warning" | "info") => void;
}

export function ModulesSettingsCard({
  modules,
  subscriptionTier = null,
  addons,
  canModifySettings,
  onRefresh,
  showToast,
}: ModulesSettingsCardProps) {
  const [busyKey, setBusyKey] = useState<ToggleableModuleKey | null>(null);

  const handleToggle = async (
    key: ToggleableModuleKey,
    nextVal: boolean,
    label: string
  ) => {
    if (!canModifySettings) return;
    setBusyKey(key);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modules: { [key]: nextVal } }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!res.ok || !data.success) {
        showToast(data.error || `Could not update ${label}.`, "error");
        return;
      }
      await onRefresh();
      showToast(
        nextVal ? `${label} enabled.` : `${label} turned off.`,
        "success"
      );
    } catch {
      showToast("Network error while saving module preference.", "error");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 text-fg">
        <Blocks className="w-4 h-4 text-accent mt-0.5 shrink-0" />
        <div>
          <h2 className="font-semibold text-sm">Modules &amp; Features</h2>
          <p className="text-caption text-fg-3">
            Keep only what your library uses turned on. Turning a module off removes it from navigation, Student App, and APIs without losing existing records.
          </p>
        </div>
      </div>

      <WorkspaceModulesPanel
        modules={modules}
        subscriptionTier={subscriptionTier}
        addons={addons}
        onToggle={handleToggle}
        busyKey={busyKey}
        disabled={!canModifySettings}
      />
    </div>
  );
}
