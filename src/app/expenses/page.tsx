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
import { SearchInput } from "@/components/ui/SearchInput";
import { FilterChips } from "@/components/ui/FilterChips";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";
import { SortControl } from "@/components/ui/SortControl";
import { useModuleSort } from "@/hooks/useModuleSort";
import { sortExpenses, type ExpenseSortKey } from "@/lib/domain/sorting";
import { RecordRow, type RecordRowTone } from "@/components/ui/RecordRow";
import { Section } from "@/components/ui/Section";
import { SummaryBar } from "@/components/ui/SummaryBar";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { ExpenseCategory } from "@/types";
import {
  formatDayGroupLabel,
  formatExpenseCategoryLabel,
  formatShortDate,
  getTodayIstDateString,
} from "@/lib/domain/formatters";
import { formatPaise, rupeesToPaise } from "@/lib/money";

export default function ExpensesPage() {
  const {
    expenses,
    addExpense,
    currentTenantId,
    sessionUser,
    hasUserPermission,
    showToast,
  } = useStudySpace();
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

  const electricityPaise = expenses
    .filter((e) => e.category === "ELECTRICITY")
    .reduce((acc, e) => acc + (e.amountPaise ?? rupeesToPaise(e.amount)), 0);

  const internetPaise = expenses
    .filter((e) => e.category === "INTERNET")
    .reduce((acc, e) => acc + (e.amountPaise ?? rupeesToPaise(e.amount)), 0);

  const refreshmentsPaise = expenses
    .filter((e) => e.category === "REFRESHMENTS")
    .reduce((acc, e) => acc + (e.amountPaise ?? rupeesToPaise(e.amount)), 0);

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

  if (!canAccessExpenses) {
    return (
      <AccessRestrictedCard
        title="Expenses Access Restricted"
        description="Your role does not currently have permission to view or record facility expenses."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header (Desktop lg+; Mobile uses TopNavbar + FAB) */}
      <PageHeader
        title="Operating Expenses"
        icon={Wallet}
        hideOnMobile
        actions={
          canRecordExpense ? (
            <button
              onClick={() => setShowAddModal(true)}
              className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span className="sm:hidden">Record</span>
              <span className="hidden sm:inline">Record Expense</span>
            </button>
          ) : null
        }
      />

      {/* Unified Calm Summary Bar across all viewports */}
      <SummaryBar
        items={[
          {
            label: "Total Expenses",
            value: formatPaise(totalExpensePaise),
            subLabel: "Facility operational costs",
          },
          {
            label: "Electricity",
            value: formatPaise(electricityPaise),
            subLabel: "Lighting & AC",
          },
          {
            label: "Broadband",
            value: formatPaise(internetPaise),
            subLabel: "Optical fiber lease",
          },
          {
            label: "Water & Pantry",
            value: formatPaise(refreshmentsPaise),
            subLabel: "RO jars & supplies",
          },
        ]}
      />

      {/* Minimal Search & Category Filter Strip */}
      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search description, bill ref, staff..."
            className="flex-1"
          />

          <FilterChips
            ariaLabel="Filter expense category"
            className="sm:flex-wrap"
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={[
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
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E7279] px-0.5 tabular-nums">
          <span>
            <strong className="text-[#0D2137] font-semibold">
              {formatPaise(
                filteredExpenses.reduce(
                  (acc, e) => acc + (e.amountPaise ?? rupeesToPaise(e.amount)),
                  0
                )
              )}
            </strong>{" "}
            total
            {"  "}
            <strong className="text-[#0D2137] font-semibold">{filteredExpenses.length}</strong> entries
          </span>
          <SortControl
            value={sortKey}
            defaultValue={defaultKey}
            onChange={setSortKey}
            onReset={resetSort}
            options={[
              { key: "default", label: "Newest first", description: "Grouped by day" },
              { key: "highest_amount", label: "Highest amount" },
              { key: "category", label: "Category" },
            ]}
          />
        </div>
      </div>

      {/* Expenses List & Table */}
      <Section variant="bleed">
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
                      keyMetric={formatPaise(exp.amountPaise ?? rupeesToPaise(exp.amount))}
                      onPress={() => setSelectedExpense(exp)}
                    />
                  </React.Fragment>
                );
              });
            })()
          )}
        </div>

        {/* Expenses Table (Desktop) */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500 text-[11px] uppercase tracking-wider">
                <th className="py-3.5 px-5">Date</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4">Description</th>
                <th className="py-3.5 px-4">Reference / Bill #</th>
                <th className="py-3.5 px-4">Recorded By</th>
                <th className="py-3.5 px-5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No operating expenses recorded matching the query.
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((exp) => (
                  <tr
                    key={exp.id}
                    onClick={() => setSelectedExpense(exp)}
                    className="hover:bg-slate-50/60 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-3 tabular-nums text-slate-600">{formatShortDate(exp.date)}</td>
                    <td className="py-3 px-3">{getCategoryBadge(exp.category)}</td>
                    <td className="py-3 px-3 font-medium text-[#0D2137]">{exp.description}</td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-500 text-xs">
                      {exp.reference || "-"}
                    </td>
                    <td className="py-3 px-3 text-slate-600 text-xs">{exp.recordedBy}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#0D2137]">
                      {formatPaise(exp.amountPaise ?? rupeesToPaise(exp.amount))}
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
