"use client";

import React from "react";
import { Badge } from "@/components/ui/Badge";
import { Section } from "@/components/ui/Section";
import { Switch } from "@/components/ui/Switch";
import {
  WORKSPACE_MODULE_CATALOG,
  type TenantModulesConfig,
  type ToggleableModuleKey,
  type WorkspaceModuleCategory,
} from "@/lib/domain/workspace-modules";

export const WORKSPACE_MODULE_CATEGORY_LABELS: Record<WorkspaceModuleCategory, string> = {
  core_flex: "Seating & Attendance",
  operations: "Optional Add-on Modules",
  portals: "Public & Member Portals",
};

export interface WorkspaceModulesPanelProps {
  modules: TenantModulesConfig;
  onToggle: (
    key: ToggleableModuleKey,
    nextEnabled: boolean,
    label: string
  ) => void | Promise<void>;
  /** Module key currently saving asynchronously; shows spinner inside clicked button. */
  busyKey?: ToggleableModuleKey | null;
  /** Target state (`true` for On, `false` for Off) of the active loading toggle. */
  busyTarget?: boolean | null;
  disabled?: boolean;
  excludeKeys?: ToggleableModuleKey[];
  /** Hide category headers/cards when embedding in compact single-card containers. */
  flat?: boolean;
}

/**
 * Shared feature & module toggle list used across onboarding, guided setup, and Settings.
 * Renders On/Off toggle buttons with an inline spinner inside whichever button is loading.
 */
export function WorkspaceModulesPanel({
  modules,
  onToggle,
  busyKey = null,
  busyTarget = null,
  disabled = false,
  excludeKeys,
  flat = false,
}: WorkspaceModulesPanelProps) {
  const excluded = new Set(excludeKeys ?? []);
  const categories: WorkspaceModuleCategory[] = [
    "core_flex",
    "operations",
    "portals",
  ];

  const renderRows = (items: typeof WORKSPACE_MODULE_CATALOG) =>
    items.map((mod) => {
      const enabled = modules[mod.key] !== false;
      const isBusy = busyKey === mod.key;
      const rowDisabled = disabled || Boolean(busyKey);

      return (
        <div
          key={mod.key}
          data-testid={`module-toggle-row-${mod.key}`}
          className="p-3.5 sm:p-4 flex items-center justify-between gap-3 bg-surface"
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-semibold text-fg">{mod.label}</p>
              <Badge variant={enabled ? "active" : "neutral"}>
                {enabled ? "On" : "Off"}
              </Badge>
            </div>
            <p className="text-caption text-fg-3">{mod.description}</p>
          </div>

          <div className="shrink-0">
            <Switch
              checked={enabled}
              loading={isBusy}
              disabled={rowDisabled}
              showStateText={false}
              ariaLabel={`${mod.label} toggle`}
              onChange={(next) => {
                if (!rowDisabled) {
                  void onToggle(mod.key, next, mod.label);
                }
              }}
            />
          </div>
        </div>
      );
    });

  if (flat) {
    const visible = WORKSPACE_MODULE_CATALOG.filter((m) => !excluded.has(m.key));
    return (
      <Section variant="list" className="divide-y divide-line overflow-hidden">
        {renderRows(visible)}
      </Section>
    );
  }

  return (
    <div className="space-y-5">
      {categories.map((cat) => {
        const items = WORKSPACE_MODULE_CATALOG.filter(
          (m) => m.category === cat && !excluded.has(m.key)
        );
        if (items.length === 0) return null;
        return (
          <div key={cat} className="space-y-2">
            <h3 className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 px-0.5">
              {WORKSPACE_MODULE_CATEGORY_LABELS[cat]}
            </h3>
            <Section variant="list" className="divide-y divide-line overflow-hidden">
              {renderRows(items)}
            </Section>
          </div>
        );
      })}
    </div>
  );
}
