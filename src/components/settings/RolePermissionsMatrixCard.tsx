"use client";

import React, { useState } from "react";
import { Shield, CheckCircle2, X } from "lucide-react";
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
        <div className="flex items-center gap-2 text-[#0D2137] dark:text-white">
          <Shield className="w-4 h-4 text-[#00A896]" />
          <div>
            <h2 className="font-bold text-sm">Role Baseline &amp; Permission Matrix</h2>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Default capabilities per role. Owners can customize individual staff from the Staff Directory tab.
            </p>
          </div>
        </div>

        <span className="text-xs text-[#007A6E] dark:text-[#2DD4BF] bg-[#E6F7F5] dark:bg-[#00A896]/20 px-2.5 py-1 rounded-lg border border-[#99E2D8] dark:border-[#00A896]/40 font-semibold">
          Active: {activeRoleLabel}
        </span>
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
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        {ORDERED_ROLES.map((r) => (
          <div
            key={r}
            className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 space-y-1"
          >
            <p className="font-bold text-[#0D2137] dark:text-white">
              {CANONICAL_ROLE_META[r].label}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {CANONICAL_ROLE_META[r].description}
            </p>
          </div>
        ))}
      </div>

      {/* Permission Matrix List & Table */}
      <Section variant="bleed">
      <div className="lg:hidden divide-y divide-[#F1F5F9] dark:divide-slate-800">
        {filteredDefs.map((def) => (
          <div key={def.action} className="p-3.5 space-y-2 text-xs">
            <div>
              <p className="font-bold text-[#0D2137] dark:text-white">{def.label}</p>
              <p className="text-[11px] text-slate-500">{def.description}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ORDERED_ROLES.map((r) => {
                const granted = ROLE_DEFAULT_PERMISSIONS[r].has(def.action);
                return (
                  <span
                    key={r}
                    className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold inline-flex items-center gap-1 ${
                      granted
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-slate-100 text-slate-400"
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
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 text-[11px] uppercase tracking-wider">
              <th className="py-3 px-4">Capability</th>
              <th className="py-3 px-3">Category</th>
              {ORDERED_ROLES.map((r) => (
                <th key={r} className="py-3 px-3 text-center">
                  {CANONICAL_ROLE_META[r].shortLabel}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredDefs.map((def) => (
              <tr
                key={def.action}
                className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
              >
                <td className="py-3 px-4">
                  <p className="font-semibold text-[#0D2137] dark:text-white">
                    {def.label}
                  </p>
                  <p className="text-[11px] text-slate-500">{def.description}</p>
                </td>
                <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                  {def.category}
                </td>
                {ORDERED_ROLES.map((r) => {
                  const granted = ROLE_DEFAULT_PERMISSIONS[r].has(def.action);
                  return (
                    <td key={r} className="py-3 px-3 text-center">
                      {granted ? (
                        <CheckCircle2
                          aria-label={`${CANONICAL_ROLE_META[r].label}: Granted`}
                          className="w-4 h-4 text-emerald-600 mx-auto"
                        />
                      ) : (
                        <X
                          aria-label={`${CANONICAL_ROLE_META[r].label}: Restricted`}
                          className="w-4 h-4 text-slate-300 mx-auto"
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
