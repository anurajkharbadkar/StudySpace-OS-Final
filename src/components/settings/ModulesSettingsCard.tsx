"use client";

import React, { useState } from "react";
import { Blocks } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import {
  WORKSPACE_MODULE_CATALOG,
  type TenantModulesConfig,
  type ToggleableModuleKey,
  type WorkspaceModuleCategory,
} from "@/lib/domain/workspace-modules";

interface ModulesSettingsCardProps {
  modules: TenantModulesConfig;
  canModifySettings: boolean;
  onRefresh: () => Promise<void>;
  showToast: (m: string, type?: "success" | "error" | "warning" | "info") => void;
}

const CATEGORY_LABELS: Record<WorkspaceModuleCategory, string> = {
  core_flex: "Seating & Attendance",
  operations: "Optional Add-on Modules",
  portals: "Public & Member Portals",
};

export function ModulesSettingsCard({
  modules,
  canModifySettings,
  onRefresh,
  showToast,
}: ModulesSettingsCardProps) {
  const [busyKey, setBusyKey] = useState<ToggleableModuleKey | null>(null);

  const handleToggle = async (
    key: ToggleableModuleKey,
    label: string,
    nextVal: boolean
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

  const categories: WorkspaceModuleCategory[] = [
    "core_flex",
    "operations",
    "portals",
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2.5 text-fg">
        <Blocks className="w-4 h-4 text-accent mt-0.5 shrink-0" />
        <div>
          <h2 className="font-semibold text-sm">Modules &amp; Features</h2>
          <p className="text-caption text-fg-3">
            Keep only what your library uses turned on. Turning a module off removes it from navigation, Student App, and APIs without losing existing records.
          </p>
        </div>
      </div>

      {categories.map((cat) => {
        const items = WORKSPACE_MODULE_CATALOG.filter((m) => m.category === cat);
        return (
          <div key={cat} className="space-y-2.5">
            <h3 className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 px-0.5">
              {CATEGORY_LABELS[cat]}
            </h3>
            <Section variant="list" className="divide-y divide-line overflow-hidden">
              {items.map((mod) => {
                const enabled = modules[mod.key] !== false;
                const isBusy = busyKey === mod.key;
                return (
                  <div
                    key={mod.key}
                    className="p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 bg-surface"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-fg">
                          {mod.label}
                        </p>
                        <Badge variant={enabled ? "active" : "neutral"}>
                          {enabled ? "On" : "Off"}
                        </Badge>
                      </div>
                      <p className="text-caption text-fg-3">
                        {mod.description}
                      </p>
                    </div>

                    {canModifySettings && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          disabled={Boolean(busyKey)}
                          loading={isBusy && !enabled}
                          variant={enabled ? "primary" : "secondary"}
                          onClick={() => {
                            if (!enabled) void handleToggle(mod.key, mod.label, true);
                          }}
                        >
                          On
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={Boolean(busyKey)}
                          loading={isBusy && enabled}
                          variant={!enabled ? "primary" : "secondary"}
                          onClick={() => {
                            if (enabled) void handleToggle(mod.key, mod.label, false);
                          }}
                        >
                          Off
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </Section>
          </div>
        );
      })}
    </div>
  );
}
