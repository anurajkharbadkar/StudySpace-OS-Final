"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  Download,
  Moon,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sun,
  UserPlus,
  WifiOff,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { ControlsRow } from "@/components/ui/ControlsRow";
import { Section } from "@/components/ui/Section";
import { RecordRow } from "@/components/ui/RecordRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Dropdown, SelectDropdown } from "@/components/ui/Dropdown";
import { Drawer } from "@/components/ui/Drawer";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import {
  EntityCell,
  SeatPill,
  TableActionPill,
  TableRowMoreButton,
} from "@/components/ui/DataTable";

type KitFilter = "ALL" | "ACTIVE" | "EXPIRING" | "OVERDUE";
type KitSort = "NAME" | "DUE";
type KitUiState =
  | "POPULATED"
  | "LOADING"
  | "EMPTY_INITIAL"
  | "EMPTY_FILTERED"
  | "ERROR"
  | "OFFLINE"
  | "NO_PERMISSION";

const SAMPLE_ROWS = [
  {
    id: "1",
    name: "Aarav Deshmukh",
    code: "APX-0102",
    phone: "+91 98*** **210",
    seatCode: "S-014",
    plan: "Morning + Afternoon (8h)",
    badge: "active" as BadgeVariant,
    rowTone: "ok" as const,
    statusLabel: "Active",
    metric: "19d left",
  },
  {
    id: "2",
    name: "Priya Kulkarni",
    code: "APX-0118",
    phone: "+91 97*** **409",
    seatCode: "S-022",
    plan: "Full Day Pass (14h)",
    badge: "expiring" as BadgeVariant,
    rowTone: "warn" as const,
    statusLabel: "Expiring",
    metric: "3d left",
  },
  {
    id: "3",
    name: "Vikramjit Singh",
    code: "APX-0124",
    phone: "+91 99*** **881",
    seatCode: "S-018",
    plan: "Monthly Pass (Morning)",
    badge: "overdue" as BadgeVariant,
    rowTone: "bad" as const,
    statusLabel: "Overdue",
    metric: "₹600",
  },
];

export function KitShowcase() {
  const { resolvedTheme, setTheme } = useTheme();
  const [filter, setFilter] = useState<KitFilter>("ALL");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<KitSort>("NAME");
  const [tab, setTab] = useState<"PILL" | "DETAILS" | "AUDIT">("PILL");
  const [dropdownVal, setDropdownVal] = useState("MAIN");
  const [selectVal, setSelectVal] = useState("ALL_SHIFTS");
  const [uiState, setUiState] = useState<KitUiState>("POPULATED");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  const visibleRows = SAMPLE_ROWS.filter((row) => {
    if (filter !== "ALL" && row.statusLabel.toUpperCase() !== filter) {
      return false;
    }
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      row.name.toLowerCase().includes(q) ||
      row.code.toLowerCase().includes(q) ||
      row.seatCode.toLowerCase().includes(q)
    );
  }).sort((a, b) =>
    sort === "DUE"
      ? (b.badge === "overdue" ? 1 : 0) - (a.badge === "overdue" ? 1 : 0)
      : a.name.localeCompare(b.name)
  );

  return (
    <div className="min-h-screen bg-page text-fg">
      {/* Top Dev Kit Bar */}
      <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur border-b border-line">
        <div className="max-w-6xl mx-auto px-4 lg:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-control bg-brand text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-fg truncate">
                StudySpace UI Kit
              </div>
              <div className="text-overline text-fg-3 truncate">
                Non-production design system inspection
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              aria-label="Toggle color theme"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="w-3.5 h-3.5 text-warn" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-fg-2" />
              )}
              <span>{resolvedTheme === "dark" ? "Light Mode" : "Dark Mode"}</span>
            </Button>
            <Link
              href="/dashboard"
              className={buttonClasses({ variant: "ghost", size: "sm" })}
            >
              Dashboard
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 lg:px-6 py-6 space-y-8 pb-16">
        <PageHeader
          title="Design System & Component Kit"
          subtitle="Canonical StudySpace OS tokens, primitives, open-canvas tables, and 5 UI states"
          actions={
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => setSheetOpen(true)}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>Bottom Sheet</span>
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={() => setDrawerOpen(true)}
              >
                <Plus className="w-4 h-4" />
                <span>Open Drawer</span>
              </Button>
            </div>
          }
        />

        {/* 1. Token Surfaces & Status Palette */}
        <Section variant="plain" className="space-y-3">
          <h2 className="text-overline font-semibold uppercase tracking-wider text-fg-3">
            Semantic Surfaces &amp; Accents
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {[
              { name: "bg-page", box: "bg-page border border-line", note: "Canvas" },
              { name: "bg-surface", box: "bg-surface border border-line", note: "Card / Row" },
              { name: "bg-sunken", box: "bg-sunken border border-line", note: "Field / Inset" },
              { name: "bg-navy", box: "bg-navy text-white", note: "Shell Brand" },
              { name: "bg-accent", box: "bg-accent text-on-accent", note: "Primary CTA" },
              { name: "bg-brand", box: "bg-brand text-white", note: "Logo / Dots" },
            ].map((swatch) => (
              <div
                key={swatch.name}
                className="bg-surface border border-line rounded-container p-3 space-y-2"
              >
                <div className={`h-10 rounded-control ${swatch.box}`} />
                <div>
                  <div className="text-caption font-semibold text-fg">
                    {swatch.name}
                  </div>
                  <div className="text-overline text-fg-3">{swatch.note}</div>
                </div>
              </div>
            ))}
          </div>
        </Section>

        {/* 2. Buttons & Badges */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Section variant="card" className="space-y-4">
            <h2 className="text-section font-semibold text-fg">Buttons</h2>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="primary" size="md">
                <UserPlus className="w-4 h-4" />
                <span>Primary</span>
              </Button>
              <Button variant="secondary" size="md">
                Secondary
              </Button>
              <Button variant="ghost" size="md">
                Ghost
              </Button>
              <Button variant="danger" size="md">
                Danger
              </Button>
              <Button variant="danger-outline" size="md">
                Danger Outline
              </Button>
              <Button variant="link" size="md">
                Action Link
              </Button>
              <Button variant="primary" size="md" loading>
                Saving
              </Button>
              <Button variant="secondary" size="icon" aria-label="Export CSV">
                <Download className="w-4 h-4" />
              </Button>
            </div>
          </Section>

          <Section variant="card" className="space-y-4">
            <h2 className="text-section font-semibold text-fg">
              Badges (22px Pill vs Inline Dot)
            </h2>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="active" appearance="pill">Active</Badge>
                <Badge variant="expiring" appearance="pill">Expiring</Badge>
                <Badge variant="overdue" appearance="pill">Overdue</Badge>
                <Badge variant="occupied" appearance="pill">Occupied</Badge>
                <Badge variant="neutral" appearance="pill">UPI</Badge>
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-line">
                <Badge variant="active" appearance="inline">Active</Badge>
                <Badge variant="expiring" appearance="inline">Expiring</Badge>
                <Badge variant="overdue" appearance="inline">Overdue</Badge>
                <Badge variant="on_time" appearance="inline">On Time</Badge>
                <Badge variant="overstay" appearance="inline">Overstay</Badge>
              </div>
            </div>
          </Section>
        </div>

        {/* 3. Navigation & Pickers */}
        <Section variant="card" className="space-y-4">
          <h2 className="text-section font-semibold text-fg">
            Segmented Tabs &amp; Dropdown Controls
          </h2>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <SegmentedControl
              ariaLabel="Kit tabs"
              variant="pill"
              value={tab}
              onChange={setTab}
              options={[
                { value: "PILL", label: "Overview", count: 12 },
                { value: "DETAILS", label: "Ledger" },
                { value: "AUDIT", label: "Audit Trail" },
              ]}
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <Dropdown
                triggerVariant="field"
                ariaLabel="Branch selector"
                value={dropdownVal}
                onChange={setDropdownVal}
                options={[
                  { value: "MAIN", label: "Main Branch (APX-01)" },
                  { value: "NORTH", label: "Kothrud Annex (KTH)" },
                ]}
              />
              <SelectDropdown
                aria-label="Shift filter"
                value={selectVal}
                onChange={(e) => setSelectVal(e.target.value)}
              >
                <option value="ALL_SHIFTS">All Shifts</option>
                <option value="MORNING">Morning (6 AM - 2 PM)</option>
                <option value="EVENING">Evening (2 PM - 10 PM)</option>
              </SelectDropdown>
            </div>
          </div>
          <SegmentedControl
            ariaLabel="Underline tabs"
            variant="underline"
            value={tab}
            onChange={setTab}
            options={[
              { value: "PILL", label: "Overview", count: 12 },
              { value: "DETAILS", label: "Ledger" },
              { value: "AUDIT", label: "Audit Trail" },
            ]}
          />
        </Section>

        {/* 4. List Page Anatomy: SummaryStrip + ControlsRow + Open-Canvas Table & Mobile Rows */}
        <Section variant="plain" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-overline font-semibold uppercase tracking-wider text-fg-3">
              List Page Anatomy (5 UI States Switcher)
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["POPULATED", "Populated"],
                  ["LOADING", "Loading"],
                  ["EMPTY_INITIAL", "Empty (Initial)"],
                  ["EMPTY_FILTERED", "Empty (Filtered)"],
                  ["ERROR", "Error Retry"],
                  ["OFFLINE", "Offline"],
                  ["NO_PERMISSION", "No Permission"],
                ] as const
              ).map(([key, label]) => (
                <Button
                  key={key}
                  variant={uiState === key ? "primary" : "secondary"}
                  size="sm"
                  onClick={() => setUiState(key)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>

          {uiState === "NO_PERMISSION" && (
            <AccessRestrictedCard
              title="Staff Management Restricted"
              description="Only Library Owners can manage staff credentials, payouts, or Owner PIN overrides."
              backHref="/dev/kit"
              backLabel="Reset Demo State"
            />
          )}

          {uiState === "OFFLINE" && (
            <div className="rounded-container border border-warn/30 bg-warn-tint p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-warn">
                <WifiOff className="w-4 h-4 shrink-0" />
                <div className="text-secondary">
                  <span className="font-semibold">Offline mode</span> —{" "}
                  <span>Updated 6 min ago. Network actions are queued until reconnected.</span>
                </div>
              </div>
              <Button variant="secondary" size="sm" disabled>
                Sync Now
              </Button>
            </div>
          )}

          {uiState === "ERROR" && (
            <div
              role="alert"
              className="rounded-container border border-bad/30 bg-bad-tint p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 text-bad text-secondary">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Unable to sync student ledger due to a temporary network timeout.</span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setUiState("POPULATED")}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </Button>
            </div>
          )}

          {uiState === "LOADING" && (
            <div className="space-y-4 animate-pulse" aria-busy="true">
              <div className="h-20 rounded-container bg-surface border border-line" />
              <div className="h-10 rounded-control bg-sunken" />
              <div className="divide-y divide-line border-y border-line bg-surface">
                <div className="h-[52px] px-4 flex items-center justify-between">
                  <div className="h-4 w-40 rounded-tag bg-sunken" />
                  <div className="h-5 w-16 rounded-pill bg-sunken" />
                </div>
                <div className="h-[52px] px-4 flex items-center justify-between">
                  <div className="h-4 w-48 rounded-tag bg-sunken" />
                  <div className="h-5 w-16 rounded-pill bg-sunken" />
                </div>
              </div>
            </div>
          )}

          {uiState === "EMPTY_INITIAL" && (
            <Section variant="card" className="text-center py-10 space-y-3">
              <p className="text-section font-semibold text-fg">
                No students admitted yet
              </p>
              <p className="text-secondary text-fg-2 max-w-md mx-auto">
                Admit your first student or import an Excel CSV roster to assign desks and start tracking attendance.
              </p>
              <Button variant="primary" size="md" onClick={() => setUiState("POPULATED")}>
                <UserPlus className="w-4 h-4" />
                <span>New Admission</span>
              </Button>
            </Section>
          )}

          {uiState === "EMPTY_FILTERED" && (
            <Section variant="card" className="text-center py-10 space-y-3">
              <Search className="w-6 h-6 text-fg-3 mx-auto" />
              <p className="text-section font-semibold text-fg">
                No matching records found
              </p>
              <p className="text-secondary text-fg-2">
                No members match the selected status chip or search term.
              </p>
              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  setFilter("ALL");
                  setSearch("");
                  setUiState("POPULATED");
                }}
              >
                Clear Filters
              </Button>
            </Section>
          )}

          {(uiState === "POPULATED" || uiState === "OFFLINE") && (
            <div className="space-y-4">
              <SummaryStrip
                mainLabel="Total Receivables"
                mainValue="₹1,24,500"
                secondary={[
                  { label: "Active", value: 64, tone: "ok" },
                  { label: "Expiring", value: 8, tone: "warn" },
                  { label: "Overdue", value: 3, tone: "bad" },
                ]}
                desktopItems={[
                  { label: "Collected Today", value: "₹24,500" },
                  { label: "Active Passes", value: 64, tone: "ok" },
                  { label: "Expiring Soon", value: 8, tone: "warn" },
                  { label: "Overdue Dues", value: "₹3,600", tone: "bad" },
                ]}
                breakdownTitle="Receivables Breakdown"
                breakdownSubtitle="Main Branch (APX-01)"
                breakdownRows={[
                  { label: "UPI & Digital", value: "₹18,200", tone: "ok" },
                  { label: "Cash Drawer", value: "₹6,300" },
                  { label: "Overdue Follow-ups", value: "₹3,600", tone: "bad" },
                ]}
              />

              <ControlsRow
                searchQuery={search}
                onSearchChange={setSearch}
                searchPlaceholder="Search student, code, or seat..."
                chips={[
                  { value: "ALL", label: "All", count: 3 },
                  { value: "ACTIVE", label: "Active", count: 1, dotTone: "teal" },
                  { value: "EXPIRING", label: "Expiring", count: 1, dotTone: "amber" },
                  { value: "OVERDUE", label: "Overdue", count: 1, dotTone: "red" },
                ]}
                filterValue={filter}
                onFilterChange={setFilter}
                resultCount={visibleRows.length}
                resultNoun={visibleRows.length === 1 ? "member" : "members"}
                sortOptions={[
                  { key: "NAME", label: "Name A-Z" },
                  { key: "DUE", label: "Overdue first" },
                ]}
                sortValue={sort}
                defaultSortValue="NAME"
                onSortChange={setSort}
              />

              {/* Mobile Phone Stack */}
              <Section variant="list" className="lg:hidden">
                {visibleRows.map((row, idx) => (
                  <RecordRow
                    key={row.id}
                    title={row.name}
                    avatarText={row.name
                      .split(" ")
                      .map((p) => p[0])
                      .join("")}
                    status={{ tone: row.rowTone, label: row.statusLabel }}
                    context={[row.seatCode, row.plan]}
                    keyMetric={row.metric}
                    keyTone={row.rowTone}
                    primaryAction={{
                      label: row.badge === "overdue" ? "Collect" : "Manage",
                      tone: row.badge === "overdue" ? "primary" : "soft",
                      onClick: () => setDrawerOpen(true),
                    }}
                    onPress={() => setSheetOpen(true)}
                    showDivider={idx > 0}
                  />
                ))}
              </Section>

              {/* Desktop Open-Canvas Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-page border-b border-line-strong">
                    <tr className="h-10 text-overline font-semibold uppercase tracking-wider text-fg-3">
                      <th className="px-4">Member</th>
                      <th className="px-4">Plan &amp; Shift</th>
                      <th className="px-4">Seat</th>
                      <th className="px-4">Status</th>
                      <th className="px-4 text-right">Due / Validity</th>
                      <th className="px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row) => (
                      <tr
                        key={row.id}
                        onClick={() => setDrawerOpen(true)}
                        className="h-[52px] border-b border-line hover:bg-sunken transition-colors duration-[120ms] cursor-pointer group"
                      >
                        <td className="px-4 py-2">
                          <EntityCell
                            title={row.name}
                            code={row.code}
                            subtitle={row.phone}
                            showAvatar
                          />
                        </td>
                        <td className="px-4 py-2 text-secondary text-fg-2">
                          {row.plan}
                        </td>
                        <td className="px-4 py-2">
                          <SeatPill seatCode={row.seatCode} />
                        </td>
                        <td className="px-4 py-2">
                          <Badge variant={row.badge} appearance="pill">
                            {row.statusLabel}
                          </Badge>
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums text-sm font-semibold text-fg">
                          {row.metric}
                        </td>
                        <td
                          className="px-4 py-2 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1">
                            <TableActionPill
                              label={row.badge === "overdue" ? "Collect" : "Manage"}
                              tone="link"
                              showChevron={row.badge !== "overdue"}
                              onClick={() => setDrawerOpen(true)}
                            />
                            <TableRowMoreButton
                              ariaLabel={`More actions for ${row.name}`}
                              onClick={() => setSheetOpen(true)}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Section>
      </main>

      <Drawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Member Detail Drawer"
        subtitle="APX-0102 | Seat S-014"
        width="max-w-[480px]"
      >
        <div className="space-y-4 text-secondary text-fg-2">
          <div className="p-4 rounded-container bg-sunken border border-line space-y-1.5">
            <div className="text-section font-semibold text-fg">
              Aarav Deshmukh
            </div>
            <div>Morning + Afternoon (8h) | Active for 19 more days</div>
          </div>
          <p>
            Desktop opens right-hand inspector drawers without obscuring table scanlines; phones render this cleanly as a draggable bottom sheet.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
              Close
            </Button>
            <Button variant="primary" onClick={() => setDrawerOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      </Drawer>

      <MobileDetailSheet
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Aarav Deshmukh"
        subtitle="Morning + Afternoon (8h)"
        fields={[
          { label: "Member Code", value: "APX-0102", mono: true },
          { label: "Seat", value: "S-014", mono: true },
          { label: "Balance Due", value: "₹0.00" },
          { label: "Valid Until", value: "31 Dec 2026" },
        ]}
        primaryAction={{
          label: "Collect Fee",
          onClick: () => setSheetOpen(false),
          tone: "primary",
        }}
        secondaryActions={[
          {
            id: "renew",
            label: "Renew Pass",
            onClick: () => setSheetOpen(false),
          },
        ]}
      />
    </div>
  );
}
