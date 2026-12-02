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
import { MetricCard } from "@/components/ui/MetricCard";
import { MobileKpiGrid } from "@/components/mobile/MobileKpiGrid";
import { Badge } from "@/components/ui/Badge";
import { ExpenseCategory } from "@/types";
import { formatPaise, rupeesToPaise } from "@/lib/money";

export default function ExpensesPage() {
  const { expenses, addExpense, showToast } = useStudySpace();

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | ExpenseCategory>("ALL");
  const [showAddModal, setShowAddModal] = useState(false);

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

  const filteredExpenses = expenses.filter((e) => {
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#00A896]/10 text-[#00A896] flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0D2137]">
              Operating Expenses
            </h1>
          </div>
          <p className="hidden sm:block text-xs sm:text-sm text-[#64748B] mt-1">
            Log facility overheads, utilities, fiber broadband, maintenance, and petty cash.
          </p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Record Expense
        </button>
      </div>

      {/* Mobile Compact 2x2 KPIs */}
      <MobileKpiGrid
        items={[
          { label: "Total Expenses", value: formatPaise(totalExpensePaise), tone: "danger" },
          { label: "Electricity", value: formatPaise(electricityPaise), tone: "warning" },
          { label: "Broadband", value: formatPaise(internetPaise), tone: "default" },
          { label: "Water & Pantry", value: formatPaise(refreshmentsPaise), tone: "success" },
        ]}
      />

      {/* Metrics Row (Tablet/Desktop) */}
      <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          label="Total Expenses"
          value={formatPaise(totalExpensePaise)}
          icon={Wallet}
          variant="danger"
          subValue="Total facility operational costs"
        />
        <MetricCard
          label="Electricity & Power"
          value={formatPaise(electricityPaise)}
          icon={Zap}
          variant="warning"
          subValue="Lighting & air conditioning"
        />
        <MetricCard
          label="Broadband Lease"
          value={formatPaise(internetPaise)}
          icon={Wifi}
          variant="default"
          subValue="High-speed optical fiber"
        />
        <MetricCard
          label="Water & Supplies"
          value={formatPaise(refreshmentsPaise)}
          icon={Coffee}
          variant="success"
          subValue="RO jars & sanitization"
        />
      </div>

      {/* Filter and Table */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Search bar */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search expenses by description, bill reference, staff..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm rounded-xl border border-[#E2E8F0] focus:outline-hidden focus:border-[#00A896]"
            />
          </div>

          {/* Category Filter */}
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400" />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as "ALL" | ExpenseCategory)}
              className="text-xs sm:text-sm px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-slate-700"
            >
              <option value="ALL">All Categories</option>
              <option value="ELECTRICITY">Electricity</option>
              <option value="INTERNET">Internet</option>
              <option value="RENT">Rent</option>
              <option value="REFRESHMENTS">Refreshments</option>
              <option value="MAINTENANCE">Maintenance</option>
              <option value="STAFF">Staff</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
        </div>

        {/* Mobile Expenses Cards */}
        <div className="md:hidden divide-y divide-[#F1F5F9]">
          {filteredExpenses.length === 0 ? (
            <div className="py-8 text-center text-slate-400 text-xs">
              No operating expenses recorded matching the query.
            </div>
          ) : (
            filteredExpenses.map((exp) => (
              <div key={exp.id} className="py-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-[#0D2137]">{exp.description}</p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      {exp.date} {exp.reference ? `· ${exp.reference}` : ""}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-sm text-[#0D2137] shrink-0">
                    {formatPaise(exp.amountPaise ?? rupeesToPaise(exp.amount))}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  {getCategoryBadge(exp.category)}
                  <span className="text-slate-500">By {exp.recordedBy}</span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Expenses Table (Desktop/Tablet) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-slate-400 text-[11px] uppercase tracking-wider">
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Category</th>
                <th className="py-3 px-3">Description</th>
                <th className="py-3 px-3">Reference / Bill #</th>
                <th className="py-3 px-3">Recorded By</th>
                <th className="py-3 px-3 text-right">Amount</th>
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
                  <tr key={exp.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-600">{exp.date}</td>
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
      </div>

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
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as ExpenseCategory)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#00A896]"
                >
                  <option value="ELECTRICITY">Electricity & Power</option>
                  <option value="INTERNET">Broadband Internet</option>
                  <option value="RENT">Facility Rent</option>
                  <option value="REFRESHMENTS">Water & Refreshments</option>
                  <option value="MAINTENANCE">Maintenance & Repairs</option>
                  <option value="STAFF">Staff Salaries & Honorarium</option>
                  <option value="OTHER">Other Operating Petty Cash</option>
                </select>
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
    </div>
  );
}
