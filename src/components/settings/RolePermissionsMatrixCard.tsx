"use client";

import React, { useState } from "react";
import { Shield, CheckCircle2, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { FilterChips } from "@/components/ui/FilterChips";
import { Section } from "@/components/ui/Section";
import {
  CANONICAL_ROLE_META,
  PERMISSION_CATALOG,
  ROLE_DEFAULT_PERMISSIONS,
} from "@/lib/auth/permissions";
import type { CanonicalUserRole } from "@/types";

const ORDERED_ROLES: CanonicalUserRole[] = [
  "LIBRARY_OWNER",
  "LIBRARY_MANAGER",
  "FRONT_DESK_OPERATOR",
  "PLATFORM_ADMIN",
];

export function RolePermissionsMatrixCard({
  activeRoleLabel,
}: {
  activeRoleLabel: string;
}) {
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  const filteredDefs = PERMISSION_CATALOG.filter(
    (def) => categoryFilter === "ALL" || def.category === categoryFilter
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-fg">
          <Shield className="w-4 h-4 text-accent" />
          <div>
            <h2 className="font-semibold text-sm">Role Baseline &amp; Permission Matrix</h2>
            <p className="text-caption text-fg-3">
              Default capabilities per role. Owners can customize individual staff from the Staff Directory tab.
            </p>
          </div>
        </div>

        <Badge variant="active">Active: {activeRoleLabel}</Badge>
      </div>

      <FilterChips
        ariaLabel="Filter permissions by category"
        className="sm:flex-wrap"
        value={categoryFilter}
        onChange={setCategoryFilter}
        options={[
          { value: "ALL", label: "All", count: PERMISSION_CATALOG.length },
          {
            value: "Operations",
            label: "Operations",
            count: PERMISSION_CATALOG.filter((d) => d.category === "Operations").length,
          },
          {
            value: "Finance & Ledger",
            label: "Finance & Ledger",
            count: PERMISSION_CATALOG.filter((d) => d.category === "Finance & Ledger").length,
          },
          {
            value: "Privacy & Governance",
            label: "Privacy & Governance",
            count: PERMISSION_CATALOG.filter((d) => d.category === "Privacy & Governance").length,
          },
        ]}
      />

      {/* Role Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-caption">
        {ORDERED_ROLES.map((r) => (
          <div
            key={r}
            className="p-3.5 rounded-container bg-surface border border-line space-y-1"
          >
            <p className="font-semibold text-fg">
              {CANONICAL_ROLE_META[r].label}
            </p>
            <p className="text-overline text-fg-3 leading-relaxed">
              {CANONICAL_ROLE_META[r].description}
            </p>
          </div>
        ))}
      </div>

      {/* Permission Matrix List & Table */}
      <Section variant="bleed">
      <div className="lg:hidden divide-y divide-line">
        {filteredDefs.map((def) => (
          <div key={def.action} className="p-3.5 space-y-2 text-caption">
            <div>
              <p className="font-semibold text-fg">{def.label}</p>
              <p className="text-overline text-fg-3">{def.description}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ORDERED_ROLES.map((r) => {
                const granted = ROLE_DEFAULT_PERMISSIONS[r].has(def.action);
                return (
                  <span
                    key={r}
                    className={`px-2 py-0.5 rounded-tag text-overline font-semibold inline-flex items-center gap-1 ${
                      granted
                        ? "bg-ok-tint text-ok"
                        : "bg-sunken text-fg-3"
                    }`}
                  >
                    {granted ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : (
                      <X className="w-3 h-3" />
                    )}
                    {CANONICAL_ROLE_META[r].shortLabel}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Matrix Table */}
      <div className="hidden lg:block overflow-x-auto">
        <table className="w-full text-left text-caption">
          <thead className="sticky top-0 z-10 bg-page">
            <tr className="h-10 border-b border-line text-fg-3 text-overline uppercase tracking-wider">
              <th className="py-2 px-4">Capability</th>
              <th className="py-2 px-3">Category</th>
              {ORDERED_ROLES.map((r) => (
                <th key={r} className="py-2 px-3 text-center">
                  {CANONICAL_ROLE_META[r].shortLabel}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {filteredDefs.map((def) => (
              <tr
                key={def.action}
                className="h-[52px] hover:bg-sunken transition-colors"
              >
                <td className="py-2 px-4">
                  <p className="font-semibold text-fg">
                    {def.label}
                  </p>
                  <p className="text-overline text-fg-3">{def.description}</p>
                </td>
                <td className="py-2 px-3 text-fg-2 whitespace-nowrap">
                  {def.category}
                </td>
                {ORDERED_ROLES.map((r) => {
                  const granted = ROLE_DEFAULT_PERMISSIONS[r].has(def.action);
                  return (
                    <td key={r} className="py-2 px-3 text-center">
                      {granted ? (
                        <CheckCircle2
                          aria-label={`${CANONICAL_ROLE_META[r].label}: Granted`}
                          className="w-4 h-4 text-ok mx-auto"
                        />
                      ) : (
                        <X
                          aria-label={`${CANONICAL_ROLE_META[r].label}: Restricted`}
                          className="w-4 h-4 text-fg-3 mx-auto"
                        />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </Section>
    </div>
  );
}
