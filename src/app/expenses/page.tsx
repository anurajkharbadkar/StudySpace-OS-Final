"use client";

import React, { useState, useEffect } from "react";
import {
  Wallet,
  Plus,
  Search,
  Filter,
  Zap,
  Wifi,
  Coffee,
  IndianRupee,
  X,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { MetricCard } from "@/components/ui/MetricCard";
import { MobileKpiGrid } from "@/components/mobile/MobileKpiGrid";
import { Badge } from "@/components/ui/Badge";
import { EntityCell, TableActionPill } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { fieldControlClasses } from "@/components/ui/Field";
import { RecordRow, type RecordRowTone } from "@/components/ui/RecordRow";
import { Section } from "@/components/ui/Section";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { ControlsRow } from "@/components/ui/ControlsRow";
import { Drawer } from "@/components/ui/Drawer";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";
import { useModuleSort } from "@/hooks/useModuleSort";
import { sortExpenses, type ExpenseSortKey } from "@/lib/domain/sorting";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { ExpenseCategory } from "@/types";
import {
  formatDayGroupLabel,
  formatExpenseCategoryLabel,
  formatShortDate,
  getTodayIstDateString,
  matchesSearchQuery,
} from "@/lib/domain/formatters";
import { formatPaise, formatWholeRupees, rupeesToPaise } from "@/lib/money";

export default function ExpensesPage() {
  const {
    expenses,
    addExpense,
    currentTenantId,
    sessionUser,
    isAuthReady,
    hasUserPermission,
    showToast,
  } = useStudySpace();
  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const canRecordExpense = hasUserPermission("EXPENSE_CREATE");

  const {
    sortKey,
    defaultKey,
    setSortKey,
    resetSort,
    stabilizeOrder,
  } = useModuleSort<ExpenseSortKey>({
    moduleKey: "expenses",
    userId: sessionUser?.id || currentTenantId,
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | ExpenseCategory>("ALL");
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<(typeof expenses)[number] | null>(null);

  // Form states
  const [formCategory, setFormCategory] = useState<ExpenseCategory>("ELECTRICITY");
  const [formAmount, setFormAmount] = useState<string>("");
  const [formDescription, setFormDescription] = useState<string>("");
  const [formReference, setFormReference] = useState<string>("");
  const [formDate, setFormDate] = useState<string>("");

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        setFormDate(getTodayIstDateString());
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const sortedExpenses = stabilizeOrder(
    sortExpenses(expenses, sortKey),
    (e) => e.id
  );

  const filteredExpenses = sortedExpenses.filter((e) => {
    const matchesSearch = matchesSearchQuery(searchQuery, [
      e.description,
      e.reference,
      e.recordedBy,
    ]);

    const matchesCategory = categoryFilter === "ALL" || e.category === categoryFilter;

    return matchesSearch && matchesCategory;
  });

  // Calculate Metrics
  const totalExpensePaise = expenses.reduce(
    (acc, e) => acc + (e.amountPaise ?? rupeesToPaise(e.amount)),
    0
  );

  const categoryBreakdown = (
    [
      "ELECTRICITY",
      "INTERNET",
      "RENT",
      "REFRESHMENTS",
      "MAINTENANCE",
      "STAFF",
      "OTHER",
    ] as ExpenseCategory[]
  )
    .map((cat) => ({
      category: cat,
      label: formatExpenseCategoryLabel(cat),
      totalPaise: expenses
        .filter((e) => e.category === cat)
        .reduce((acc, e) => acc + (e.amountPaise ?? rupeesToPaise(e.amount)), 0),
      count: expenses.filter((e) => e.category === cat).length,
    }))
    .sort((a, b) => b.totalPaise - a.totalPaise);

  const nonZeroCategories = categoryBreakdown.filter((c) => c.totalPaise > 0);
  const topTwoCategories = nonZeroCategories.slice(0, 2);
  const topThreeCategories = nonZeroCategories.slice(0, 3);

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = parseFloat(formAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      showToast("Please enter a valid expense amount greater than 0", "warning");
      return;
    }
    if (!formDescription.trim()) {
      showToast("Please provide an expense description", "warning");
      return;
    }

    const res = await addExpense({
      category: formCategory,
      amount: amountNum,
      description: formDescription.trim(),
      reference: formReference.trim() || undefined,
      date: formDate,
    });

    showToast(res.message, res.success ? "success" : "error");
    if (res.success) {
      setShowAddModal(false);
      setFormAmount("");
      setFormDescription("");
      setFormReference("");
    }
  };

  const getCategoryBadge = (cat: ExpenseCategory) => (
    <Badge variant="neutral">{formatExpenseCategoryLabel(cat)}</Badge>
  );

  const canAccessExpenses =
    hasUserPermission("EXPENSE_CREATE") ||
    hasUserPermission("REPORTS_FINANCIAL_VIEW");

  useRegisterMobileActions(
    {
      fab:
        canAccessExpenses && canRecordExpense
          ? {
              label: "Record Expense",
              onClick: () => setShowAddModal(true),
              hidden: showAddModal,
            }
          : null,
    },
    [canAccessExpenses, canRecordExpense, showAddModal]
  );

  if (!authReady) {
    return (
      <div
        data-testid="loading-skeleton"
        aria-busy="true"
        className="space-y-4 animate-pulse"
      >
        <div className="h-7 w-48 rounded-tag bg-sunken" />
        <div className="h-24 rounded-container bg-sunken" />
        <div className="h-14 rounded-control bg-sunken" />
        <div className="h-14 rounded-control bg-sunken" />
      </div>
    );
  }

  if (isPlatformAdmin) {
    return (
      <AccessRestrictedCard
        title="Platform Admin Console Scope"
        description="Platform Admin accounts manage SaaS tenants from the Platform Console rather than an individual library branch."
        backHref="/admin"
        backLabel="Back to Platform Console"
      />
    );
  }

  if (!canAccessExpenses) {
    return (
      <AccessRestrictedCard
        title="Expenses Access Restricted"
        description="Your role does not currently have permission to view or record facility expenses."
      />
    );
  }

  return (
    <div className="space-y-4 lg:space-y-5">
      {/* Header (Desktop lg+; Mobile uses TopNavbar + FAB) */}
      <div data-guide="expenses-header">
      <PageHeader
        title="Expenses"
        hideOnMobile
        actions={
          canRecordExpense ? (
            <Button onClick={() => setShowAddModal(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>Record Expense</span>
            </Button>
          ) : null
        }
      />
      </div>

      {/* Layer 1: Unified Summary Strip (Top 2 categories on phone; breakdown sheet has all categories) */}
      <SummaryStrip
        mainLabel="Total expenses"
        mainValue={formatWholeRupees(totalExpensePaise)}
        secondary={topTwoCategories.map((c) => ({
          label: formatWholeRupees(c.totalPaise),
          value: c.label,
        }))}
        desktopItems={[
          { label: "Total Expenses", value: formatWholeRupees(totalExpensePaise) },
          ...topThreeCategories.map((c) => ({
            label: c.label,
            value: formatWholeRupees(c.totalPaise),
          })),
        ]}
        breakdownTitle="Expenses by Category"
        breakdownContent={
          nonZeroCategories.length <= 2 && expenses.length <= 2
            ? undefined
            : (close) => {
                const largestExpense =
                  expenses.length > 0
                    ? [...expenses].sort(
                        (a, b) =>
                          (b.amountPaise ?? rupeesToPaise(b.amount)) -
                          (a.amountPaise ?? rupeesToPaise(a.amount))
                      )[0]
                    : null;
                const largestPaise = largestExpense
                  ? largestExpense.amountPaise ?? rupeesToPaise(largestExpense.amount)
                  : 0;

                return (
                  <div className="space-y-4">
                    {largestExpense && (
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                          setSelectedExpense(largestExpense);
                          close();
                        }}
                        className="w-full !h-auto !p-3.5 !rounded-card !border !border-line !bg-sunken/50 hover:!bg-sunken !flex !items-center !justify-between !gap-3 !text-left"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                            Largest Single Expense
                          </span>
                          <span className="mt-0.5 block text-row font-semibold text-fg truncate">
                            {largestExpense.description}
                          </span>
                          <span className="block text-caption text-fg-3">
                            {formatExpenseCategoryLabel(largestExpense.category)} ({formatShortDate(largestExpense.date)})
                          </span>
                        </span>
                        <span className="text-price font-bold text-fg tabular-nums shrink-0">
                          {formatPaise(largestPaise)}
                        </span>
                      </Button>
                    )}

                    <section aria-label="All Categories" className="space-y-2">
                      <h4 className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                        All Categories (Tap to filter)
                      </h4>
                      <div className="rounded-card border border-line bg-surface divide-y divide-line overflow-hidden">
                        {nonZeroCategories.map((c) => {
                          const pct =
                            totalExpensePaise > 0
                              ? Math.round((c.totalPaise / totalExpensePaise) * 100)
                              : 0;
                          return (
                            <Button
                              key={c.category}
                              type="button"
                              variant="ghost"
                              onClick={() => {
                                setCategoryFilter(c.category);
                                close();
                              }}
                              className="w-full !h-auto !px-3.5 !py-3 !rounded-none !border-0 hover:!bg-sunken/60 !block !text-left"
                            >
                              <div className="flex items-center justify-between gap-3">
                                <span className="min-w-0">
                                  <span className="block text-secondary font-medium text-ink">
                                    {c.label}
                                  </span>
                                  <span className="block text-caption text-fg-3 tabular-nums">
                                    {c.count} {c.count === 1 ? "entry" : "entries"} ({pct}%)
                                  </span>
                                </span>
                                <span className="text-row font-semibold text-fg tabular-nums shrink-0">
                                  {formatPaise(c.totalPaise)}
                                </span>
                              </div>
                              <div className="mt-2 h-1.5 rounded-full bg-sunken overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-accent"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </Button>
                          );
                        })}
                      </div>
                    </section>
                  </div>
                );
              }
        }
      />

      {/* Layer 3: Controls Row */}
      <ControlsRow
        dataGuide="expenses-controls"
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search description, bill ref, staff..."
        searchVariant="minimal"
        filterAriaLabel="Filter expense category"
        filterValue={categoryFilter}
        onFilterChange={(next) =>
          setCategoryFilter((prev) => (next === "ALL" ? "ALL" : prev === next ? "ALL" : next))
        }
        chips={[
          { value: "ALL", label: "All", count: expenses.length },
          {
            value: "ELECTRICITY",
            label: "Electricity",
            count: expenses.filter((e) => e.category === "ELECTRICITY").length,
          },
          {
            value: "INTERNET",
            label: "Internet",
            count: expenses.filter((e) => e.category === "INTERNET").length,
          },
          {
            value: "RENT",
            label: "Rent",
            count: expenses.filter((e) => e.category === "RENT").length,
          },
          {
            value: "REFRESHMENTS",
            label: "Refreshments",
            count: expenses.filter((e) => e.category === "REFRESHMENTS").length,
          },
          {
            value: "MAINTENANCE",
            label: "Maintenance",
            count: expenses.filter((e) => e.category === "MAINTENANCE").length,
          },
          {
            value: "OTHER",
            label: "Other",
            count: expenses.filter((e) => e.category === "OTHER").length,
          },
        ]}
        resultCount={filteredExpenses.length}
        resultNoun={filteredExpenses.length === 1 ? "entry" : "entries"}
        sortValue={sortKey}
        defaultSortValue={defaultKey}
        onSortChange={setSortKey}
        onSortReset={resetSort}
        sortOptions={[
          { key: "default", label: "Newest first", description: "Grouped by day" },
          { key: "highest_amount", label: "Highest amount" },
          { key: "category", label: "Category" },
        ]}
      />

      {/* Expenses List & Table */}
      <Section variant="list">
        {/* Mobile & Tablet 2-Line Text-Led Rows */}
        <div className="lg:hidden">
          {filteredExpenses.length === 0 ? (
            <div className="py-12 px-4 text-center text-fg-3 space-y-3">
              {searchQuery || categoryFilter !== "ALL" ? (
                <>
                  <p className="text-sm font-medium text-fg">
                    No expenses match the selected filter.
                  </p>
                  <Button
                    type="button"
                    variant="link"
                    size="md"
                    onClick={() => {
                      setSearchQuery("");
                      setCategoryFilter("ALL");
                    }}
                  >
                    Clear filters
                  </Button>
                </>
              ) : (
                <>
                  <p className="text-base font-semibold text-fg">No expenses yet.</p>
                  <p className="text-secondary text-fg-3">
                    Record facility bills or petty cash entries here.
                  </p>
                  {canRecordExpense && (
                    <Button
                      type="button"
                      variant="primary"
                      size="md"
                      icon={Plus}
                      onClick={() => setShowAddModal(true)}
                    >
                      Record Expense
                    </Button>
                  )}
                </>
              )}
            </div>
          ) : (
            (() => {
              const todayIst = formDate || getTodayIstDateString();
              let prevGroup = "";
              return filteredExpenses.map((exp, idx) => {
                const groupLabel =
                  sortKey === "default"
                    ? formatDayGroupLabel(exp.date, todayIst)
                    : "";
                const isNewGroup = Boolean(groupLabel) && groupLabel !== prevGroup;
                if (groupLabel) prevGroup = groupLabel;
                return (
                  <React.Fragment key={exp.id}>
                    {isNewGroup && (
                      <div className="sticky top-[var(--sticky-day-top)] lg:top-0 z-[5] transition-[top] duration-200 ease-out bg-page px-4 py-1.5 text-overline font-semibold uppercase tracking-[0.06em] text-fg-3 border-y border-line first:border-t-0">
                        {groupLabel}
                      </div>
                    )}
                    <RecordRow
                      showDivider={idx > 0 && !isNewGroup}
                      twoLineTitle
                      title={exp.description}
                      status={{
                        tone: "neutral",
                        label: formatExpenseCategoryLabel(exp.category),
                      }}
                      context={[formatShortDate(exp.date), exp.recordedBy]}
                      keyMetric={formatWholeRupees(exp.amountPaise ?? rupeesToPaise(exp.amount))}
                      onPress={() => setSelectedExpense(exp)}
                    />
                  </React.Fragment>
                );
              });
            })()
          )}
        </div>

        {/* Expenses Table (Desktop — open page background) */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="h-10 bg-page sticky top-0 z-20 border-b border-line text-fg-3 text-overline font-semibold uppercase tracking-[0.06em]">
                <th className="py-2 px-4">Date</th>
                <th className="py-2 px-4">Category</th>
                <th className="py-2 px-4">Description</th>
                <th className="py-2 px-4">Reference / Bill #</th>
                <th className="py-2 px-4">Recorded By</th>
                <th className="py-2 px-4 text-right">Amount</th>
                <th className="py-2 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-fg-3 text-secondary">
                    {searchQuery || categoryFilter !== "ALL"
                      ? "No expenses match the selected filter."
                      : "No operating expenses recorded yet."}
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((exp) => (
                  <tr
                    key={exp.id}
                    onClick={() => setSelectedExpense(exp)}
                    className="h-[52px] border-b border-line hover:bg-sunken transition-colors duration-[120ms] cursor-pointer group"
                  >
                    <td className="py-2 px-4 tabular-nums text-secondary text-fg-2">
                      {formatShortDate(exp.date)}
                    </td>
                    <td className="py-2 px-4">{getCategoryBadge(exp.category)}</td>
                    <td className="py-2 px-4">
                      <EntityCell title={exp.description} />
                    </td>
                    <td className="py-2 px-4 font-mono text-caption text-fg-3">
                      {exp.reference || "—"}
                    </td>
                    <td className="py-2 px-4 text-fg-2 text-secondary">{exp.recordedBy}</td>
                    <td className="py-2 px-4 text-right tabular-nums font-semibold text-sm text-fg">
                      {formatWholeRupees(exp.amountPaise ?? rupeesToPaise(exp.amount))}
                    </td>
                    <td className="py-2 px-4 text-right">
                      <TableActionPill
                        label="Details"
                        showChevron
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedExpense(exp);
                        }}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Section>

      {/* Record Expense Drawer */}
      <Drawer
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="Record Operating Expense"
        width="max-w-[480px]"
      >
        <form onSubmit={handleCreateExpense} className="space-y-4">
              <div>
                <label className="block text-secondary font-medium text-fg mb-1.5">
                  Category
                </label>
                <SelectDropdown
                  fullWidth
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as ExpenseCategory)}
                >
                  <option value="ELECTRICITY">Electricity &amp; Power</option>
                  <option value="INTERNET">Broadband Internet</option>
                  <option value="RENT">Facility Rent</option>
                  <option value="REFRESHMENTS">Water &amp; Refreshments</option>
                  <option value="MAINTENANCE">Maintenance &amp; Repairs</option>
                  <option value="STAFF">Staff Salaries &amp; Honorarium</option>
                  <option value="OTHER">Other Operating Petty Cash</option>
                </SelectDropdown>
              </div>

              <div>
                <label className="block text-secondary font-medium text-fg mb-1.5">
                  Amount (₹)
                </label>
                <div className="relative">
                  <IndianRupee className="w-4 h-4 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="1"
                    placeholder="e.g. 2500"
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    className="w-full min-h-12 pl-9 pr-3.5 py-2.5 text-input font-medium rounded-control border-[1.5px] border-line-strong bg-surface text-fg tabular-nums focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-secondary font-medium text-fg mb-1.5">
                  Description
                </label>
                <input
                  type="text"
                  placeholder="e.g. Oct 2026 AC Servicing & Filter Replacement"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className={fieldControlClasses()}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-secondary font-medium text-fg mb-1.5">
                    Invoice / Receipt # (optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. INV-90412"
                    value={formReference}
                    onChange={(e) => setFormReference(e.target.value)}
                    className={fieldControlClasses({ className: "font-mono" })}
                  />
                </div>
                <div>
                  <label className="block text-secondary font-medium text-fg mb-1.5">
                    Date
                  </label>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className={fieldControlClasses()}
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                >
                  Save Expense
                </Button>
              </div>
            </form>
      </Drawer>

      {/* Read-only Expense Voucher Detail Sheet */}
      <MobileDetailSheet
        isOpen={Boolean(selectedExpense)}
        onClose={() => setSelectedExpense(null)}
        title={selectedExpense?.description || "Expense Entry"}
        subtitle={
          selectedExpense
            ? `${formatExpenseCategoryLabel(selectedExpense.category)} voucher`
            : undefined
        }
        fields={
          selectedExpense
            ? [
                {
                  label: "Amount",
                  value: formatPaise(
                    selectedExpense.amountPaise ?? rupeesToPaise(selectedExpense.amount)
                  ),
                },
                {
                  label: "Category",
                  value: formatExpenseCategoryLabel(selectedExpense.category),
                },
                {
                  label: "Date",
                  value: formatShortDate(selectedExpense.date),
                },
                {
                  label: "Recorded by",
                  value: selectedExpense.recordedBy,
                },
                {
                  label: "Bill reference",
                  value: selectedExpense.reference || "Not attached",
                  mono: Boolean(selectedExpense.reference),
                },
              ]
            : []
        }
      />
    </div>
  );
}
