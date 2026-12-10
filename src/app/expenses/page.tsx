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
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { RecordRow, type RecordRowTone } from "@/components/ui/RecordRow";
import { Section } from "@/components/ui/Section";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { ControlsRow } from "@/components/ui/ControlsRow";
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
        setFormDate(new Date().toISOString().split("T")[0]);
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
    const matchesSearch =
      e.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (e.reference && e.reference.toLowerCase().includes(searchQuery.toLowerCase())) ||
      e.recordedBy.toLowerCase().includes(searchQuery.toLowerCase());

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

  const getCategoryBadge = (cat: ExpenseCategory) => {
    switch (cat) {
      case "ELECTRICITY":
        return <Badge variant="expiring">Electricity</Badge>;
      case "INTERNET":
        return <Badge variant="upi">Internet</Badge>;
      case "RENT":
        return <Badge variant="blocked">Rent</Badge>;
      case "REFRESHMENTS":
        return <Badge variant="active">Refreshments</Badge>;
      case "STAFF":
        return <Badge variant="available">Staff</Badge>;
      default:
        return <Badge variant="neutral">{cat}</Badge>;
    }
  };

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
        <div className="h-7 w-48 rounded-lg bg-slate-200/80" />
        <div className="h-24 rounded-2xl bg-slate-200/70" />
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
    <div className="space-y-2.5 lg:space-y-4">
      {/* Header (Desktop lg+; Mobile uses TopNavbar + FAB) */}
      <PageHeader
        title="Operating Expenses"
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
        breakdownSubtitle={`Total ${formatPaise(totalExpensePaise)}`}
        breakdownRows={categoryBreakdown
          .filter((c) => c.count > 0 || c.totalPaise > 0)
          .map((c) => ({
            label: c.label,
            value: formatPaise(c.totalPaise),
            note: `${c.count} ${c.count === 1 ? "entry" : "entries"}`,
          }))}
      />

      {/* Layer 3: Controls Row */}
      <ControlsRow
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search description, bill ref, staff..."
        filterAriaLabel="Filter expense category"
        filterValue={categoryFilter}
        onFilterChange={(next) =>
          setCategoryFilter((prev) => (prev === next ? "ALL" : next))
        }
        chips={[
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
        {/* Mobile & Tablet 2-Line Expense Rows */}
        <div className="lg:hidden">
          {filteredExpenses.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs">
              No operating expenses recorded matching the query.
            </div>
          ) : (
            (() => {
              const todayIst = formDate || getTodayIstDateString();
              let prevGroup = "";
              return filteredExpenses.map((exp, idx) => {
                const catTone: RecordRowTone =
                  exp.category === "ELECTRICITY" || exp.category === "MAINTENANCE"
                    ? "warn"
                    : exp.category === "OTHER"
                    ? "neutral"
                    : "ok";
                const groupLabel =
                  sortKey === "default"
                    ? formatDayGroupLabel(exp.date, todayIst)
                    : "";
                const isNewGroup = Boolean(groupLabel) && groupLabel !== prevGroup;
                if (groupLabel) prevGroup = groupLabel;
                return (
                  <React.Fragment key={exp.id}>
                    {isNewGroup && (
                      <div className="sticky top-0 z-10 bg-[#F8FAFC] dark:bg-slate-800/70 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5E7279] dark:text-slate-400 border-y border-[#E2E8F0] dark:border-slate-800 first:border-t-0">
                        {groupLabel}
                      </div>
                    )}
                    <RecordRow
                      showDivider={idx > 0 && !isNewGroup}
                      twoLineTitle
                      title={exp.description}
                      status={{
                        tone: catTone,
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

        {/* Expenses Table (Desktop) */}
        <div className="hidden lg:block overflow-x-auto rounded-xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F8FAFC] dark:bg-slate-950/60 border-b border-[#E2E8F0] dark:border-slate-800 text-[#64748B] text-[11px] font-semibold uppercase tracking-[0.06em]">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4">Reference / Bill #</th>
                <th className="py-3 px-4">Recorded By</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-slate-800">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No operating expenses recorded matching the query.
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((exp) => (
                  <tr
                    key={exp.id}
                    onClick={() => setSelectedExpense(exp)}
                    className="h-[60px] hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40 transition-colors cursor-pointer group"
                  >
                    <td className="py-2.5 px-4 tabular-nums text-xs font-medium text-slate-600 dark:text-slate-300">{formatShortDate(exp.date)}</td>
                    <td className="py-2.5 px-4">{getCategoryBadge(exp.category)}</td>
                    <td className="py-2.5 px-4 font-semibold text-[13px] text-[#0D2137] dark:text-slate-100">{exp.description}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 text-xs">
                      {exp.reference || "-"}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 text-xs">{exp.recordedBy}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums font-bold text-sm text-[#0D2137] dark:text-slate-100">
                      {formatWholeRupees(exp.amountPaise ?? rupeesToPaise(exp.amount))}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <span className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#E6F7F5] text-[#00796B] group-hover:bg-[#D1F2ED] transition-colors">
                        Details
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Section>

      {/* Record Expense Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D2137]/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between text-[#0D2137]">
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-[#00A896]" />
                <h3 className="font-bold text-base">Record Operating Expense</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateExpense} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Category
                </label>
                <SelectDropdown
                  fullWidth
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as ExpenseCategory)}
                >
                  <option value="ELECTRICITY">Electricity & Power</option>
                  <option value="INTERNET">Broadband Internet</option>
                  <option value="RENT">Facility Rent</option>
                  <option value="REFRESHMENTS">Water & Refreshments</option>
                  <option value="MAINTENANCE">Maintenance & Repairs</option>
                  <option value="STAFF">Staff Salaries & Honorarium</option>
                  <option value="OTHER">Other Operating Petty Cash</option>
                </SelectDropdown>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Amount (₹)
                </label>
                <div className="relative">
                  <IndianRupee className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    placeholder="e.g. 2500"
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#00A896]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  placeholder="e.g. Oct 2026 AC Servicing & Filter Replacement"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#00A896]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Invoice / Receipt #
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. INV-90412"
                    value={formReference}
                    onChange={(e) => setFormReference(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#00A896]"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#00A896] hover:bg-[#008f80] text-white"
                >
                  Save Expense
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
