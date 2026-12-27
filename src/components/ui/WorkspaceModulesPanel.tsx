"use client";

import React from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { Switch } from "@/components/ui/Switch";
import {
  isModuleIncludedInSubscription,
  type SaasAddonId,
  type TenantSubscriptionTier,
} from "@/lib/domain/subscription-plans";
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
  /** Module key currently saving asynchronously; shows spinner inside active switch thumb. */
  busyKey?: ToggleableModuleKey | null;
  disabled?: boolean;
  excludeKeys?: ToggleableModuleKey[];
  /** Optional opted SaaS plan tier & add-ons to reflect plan-included vs upgrade-gated modules. */
  subscriptionTier?: TenantSubscriptionTier | null;
  addons?: readonly SaasAddonId[];
  /** Render flat without outer Section cards when already inside a wizard/setup card (Two-Surface Rule). */
  embedded?: boolean;
}

/**
 * Shared feature & module toggle list used across onboarding, guided setup, and Settings.
 * Reuses the canonical Switch primitive (with inline thumb spinner while saving).
 */
export function WorkspaceModulesPanel({
  modules,
  onToggle,
  busyKey = null,
  disabled = false,
  excludeKeys,
  subscriptionTier = null,
  addons,
  embedded = false,
}: WorkspaceModulesPanelProps) {
  const excluded = new Set(excludeKeys ?? []);
  const categories: WorkspaceModuleCategory[] = [
    "core_flex",
    "operations",
    "portals",
  ];

  const renderRows = (items: typeof WORKSPACE_MODULE_CATALOG) => (
    <div className="divide-y divide-line">
      {items.map((mod) => {
        const enabled = modules[mod.key] !== false;
        const isBusy = busyKey === mod.key;
        const entitlement = subscriptionTier
          ? isModuleIncludedInSubscription({
              key: mod.key,
              tier: subscriptionTier,
              addons,
            })
          : {
              included: true,
              badgeLabel: null as string | null,
              reason: undefined as string | undefined,
            };
        const lockedByPlan = !entitlement.included && !enabled;
        const rowDisabled = disabled || Boolean(busyKey) || lockedByPlan;

        return (
          <div
            key={mod.key}
            data-testid={`module-toggle-row-${mod.key}`}
            className="py-2 first:pt-0 last:pb-0"
          >
            <Switch
              checked={enabled}
              loading={isBusy}
              disabled={rowDisabled}
              label={mod.label}
              description={mod.description}
              onChange={(next) => {
                if (!rowDisabled && (!next || entitlement.included)) {
                  void onToggle(mod.key, next, mod.label);
                }
              }}
            />
            {!entitlement.included && (
              <div className="mt-1 pb-1 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  {entitlement.badgeLabel && (
                    <Badge variant="neutral">{entitlement.badgeLabel}</Badge>
                  )}
                  <span className="text-caption text-fg-3">
                    {entitlement.reason}
                  </span>
                </div>
                <Link
                  href="/subscription"
                  className={buttonClasses({ variant: "link", size: "sm", className: "!px-0 shrink-0" })}
                >
                  Upgrade plan
                </Link>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className={embedded ? "space-y-5" : "space-y-4"}>
      {categories.map((cat) => {
        const items = WORKSPACE_MODULE_CATALOG.filter(
          (m) => m.category === cat && !excluded.has(m.key)
        );
        if (items.length === 0) return null;

        if (embedded) {
          return (
            <div key={cat} className="space-y-2">
              <h3 className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                {WORKSPACE_MODULE_CATEGORY_LABELS[cat]}
              </h3>
              <div className="rounded-control border border-line bg-surface px-3.5 sm:px-4 py-1.5">
                {renderRows(items)}
              </div>
            </div>
          );
        }

        return (
          <Section key={cat} variant="card" className="space-y-3">
            <div className="pb-2 border-b border-line">
              <h3 className="text-sm font-semibold text-fg">
                {WORKSPACE_MODULE_CATEGORY_LABELS[cat]}
              </h3>
            </div>
            {renderRows(items)}
          </Section>
        );
      })}
    </div>
  );
}
