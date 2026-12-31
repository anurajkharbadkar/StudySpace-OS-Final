"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDownUp,
  Download,
  FileSpreadsheet,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { Section } from "@/components/ui/Section";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { formatCsvRow } from "@/lib/csv";
import { downloadXlsx } from "@/lib/domain/xlsx-export";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import type {
  AttendanceRecord,
  Branch,
  Expense,
  PaymentTransaction,
  Student,
} from "@/types";

export type CustomReportDataset =
  | "students"
  | "payments"
  | "expenses"
  | "attendance"
  | "leads";

interface LeadRow {
  id: string;
  leadCode: string;
  fullName: string;
  phone: string;
  source: string;
  stage: string;
  preferredShiftName?: string | null;
  followUpDate?: string | null;
  createdAt?: string;
}

interface CustomColumnDef<Row> {
  id: string;
  label: string;
  defaultVisible?: boolean;
  align?: "left" | "right";
  mono?: boolean;
  tabular?: boolean;
  getSortValue: (row: Row) => string | number;
  getDisplayValue: (row: Row) => string;
  getExportValue: (row: Row) => string | number;
}

interface CustomReportBuilderProps {
  students: Student[];
  payments: PaymentTransaction[];
  expenses: Expense[];
  attendance: AttendanceRecord[];
  branches: Branch[];
  todayIso: string;
  canViewFinancials: boolean;
  canExportCsv: boolean;
  canViewLeads: boolean;
}

export function CustomReportBuilder({
  students,
  payments,
  expenses,
  attendance,
  branches,
  todayIso,
  canViewFinancials,
  canExportCsv,
  canViewLeads,
}: CustomReportBuilderProps) {
  const datasetOptions = useMemo(() => {
    const opts: Array<{ value: CustomReportDataset; label: string }> = [];
    if (canExportCsv || canViewFinancials) {
      opts.push({ value: "students", label: "Members Roster" });
    }
    if (canViewFinancials) {
      opts.push({ value: "payments", label: "Payments Ledger" });
      opts.push({ value: "expenses", label: "Operating Expenses" });
    }
    if (canExportCsv || canViewFinancials) {
      opts.push({ value: "attendance", label: "Attendance Logs" });
    }
    if (canViewLeads) {
      opts.push({ value: "leads", label: "Enquiries Pipeline" });
    }
    return opts;
  }, [canExportCsv, canViewFinancials, canViewLeads]);

  const [dataset, setDataset] = useState<CustomReportDataset>(
    () => datasetOptions[0]?.value || "students"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [studentStatusFilter, setStudentStatusFilter] = useState("ALL");
  const [onlyWithDues, setOnlyWithDues] = useState(false);
  const [paymentMethodFilter, setPaymentMethodFilter] = useState("ALL");
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState("ALL");
  const [attendanceTypeFilter, setAttendanceTypeFilter] = useState("ALL");
  const [leadStageFilter, setLeadStageFilter] = useState("ALL");

  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [loadingLeads, setLoadingLeads] = useState(false);

  useEffect(() => {
    if (!datasetOptions.some((o) => o.value === dataset) && datasetOptions[0]) {
      setDataset(datasetOptions[0].value);
    }
  }, [dataset, datasetOptions]);

  useEffect(() => {
    if (dataset !== "leads" || !canViewLeads || leads.length > 0) return;
    let active = true;
    setLoadingLeads(true);
    fetch("/api/student-leads?limit=500")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.leads)) {
          setLeads(data.leads as LeadRow[]);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingLeads(false);
      });
    return () => {
      active = false;
    };
  }, [dataset, canViewLeads, leads.length]);

  const branchNameMap = useMemo(
    () => new Map(branches.map((b) => [b.id, b.name])),
    [branches]
  );

  const studentColumns = useMemo<CustomColumnDef<Student>[]>(
    () => [
      {
        id: "code",
        label: "Code",
        defaultVisible: true,
        mono: true,
        getSortValue: (s) => s.studentCode,
        getDisplayValue: (s) => s.studentCode,
        getExportValue: (s) => s.studentCode,
      },
      {
        id: "name",
        label: "Member Name",
        defaultVisible: true,
        getSortValue: (s) => s.fullName.toLowerCase(),
        getDisplayValue: (s) => s.fullName,
        getExportValue: (s) => s.fullName,
      },
      {
        id: "phone",
        label: "Phone",
        defaultVisible: true,
        tabular: true,
        getSortValue: (s) => s.phone,
        getDisplayValue: (s) => s.phone,
        getExportValue: (s) => s.phone,
      },
      {
        id: "branch",
        label: "Branch",
        defaultVisible: false,
        getSortValue: (s) => (s.branchId ? branchNameMap.get(s.branchId) || "" : ""),
        getDisplayValue: (s) =>
          s.branchId ? branchNameMap.get(s.branchId) || s.branchId : "Main",
        getExportValue: (s) =>
          s.branchId ? branchNameMap.get(s.branchId) || s.branchId : "Main",
      },
      {
        id: "status",
        label: "Status",
        defaultVisible: true,
        getSortValue: (s) => s.status,
        getDisplayValue: (s) => s.status,
        getExportValue: (s) => s.status,
      },
      {
        id: "plan",
        label: "Plan",
        defaultVisible: true,
        getSortValue: (s) => s.activeMembership?.planName || "",
        getDisplayValue: (s) => s.activeMembership?.planName || "None",
        getExportValue: (s) => s.activeMembership?.planName || "None",
      },
      {
        id: "shift",
        label: "Shift",
        defaultVisible: false,
        getSortValue: (s) => s.activeMembership?.shiftName || "",
        getDisplayValue: (s) => s.activeMembership?.shiftName || "None",
        getExportValue: (s) => s.activeMembership?.shiftName || "None",
      },
      {
        id: "seat",
        label: "Seat",
        defaultVisible: true,
        mono: true,
        getSortValue: (s) => s.activeMembership?.seatCode || "",
        getDisplayValue: (s) => s.activeMembership?.seatCode || "None",
        getExportValue: (s) => s.activeMembership?.seatCode || "None",
      },
      {
        id: "joinDate",
        label: "Join Date",
        defaultVisible: false,
        tabular: true,
        getSortValue: (s) => s.joinDate,
        getDisplayValue: (s) => s.joinDate.slice(0, 10),
        getExportValue: (s) => s.joinDate.slice(0, 10),
      },
      {
        id: "endDate",
        label: "Valid Until",
        defaultVisible: true,
        tabular: true,
        getSortValue: (s) => s.activeMembership?.endDate || "",
        getDisplayValue: (s) =>
          s.activeMembership?.endDate ? s.activeMembership.endDate.slice(0, 10) : "None",
        getExportValue: (s) =>
          s.activeMembership?.endDate ? s.activeMembership.endDate.slice(0, 10) : "",
      },
      {
        id: "due",
        label: "Balance Due",
        defaultVisible: true,
        align: "right",
        tabular: true,
        getSortValue: (s) =>
          s.activeMembership?.balanceDuePaise ??
          rupeesToPaise(s.activeMembership?.balanceDue ?? 0),
        getDisplayValue: (s) =>
          formatPaise(
            s.activeMembership?.balanceDuePaise ??
              rupeesToPaise(s.activeMembership?.balanceDue ?? 0)
          ),
        getExportValue: (s) =>
          Number(
            (
              (s.activeMembership?.balanceDuePaise ??
                rupeesToPaise(s.activeMembership?.balanceDue ?? 0)) / 100
            ).toFixed(2)
          ),
      },
    ],
    [branchNameMap]
  );

  const paymentColumns = useMemo<CustomColumnDef<PaymentTransaction>[]>(
    () => [
      {
        id: "receiptNo",
        label: "Receipt No",
        defaultVisible: true,
        mono: true,
        getSortValue: (p) => p.receiptNo,
        getDisplayValue: (p) => p.receiptNo,
        getExportValue: (p) => p.receiptNo,
      },
      {
        id: "date",
        label: "Date",
        defaultVisible: true,
        tabular: true,
        getSortValue: (p) => p.date,
        getDisplayValue: (p) => (p.date || "").slice(0, 10),
        getExportValue: (p) => p.date,
      },
      {
        id: "studentName",
        label: "Member",
        defaultVisible: true,
        getSortValue: (p) => p.studentName.toLowerCase(),
        getDisplayValue: (p) => p.studentName,
        getExportValue: (p) => p.studentName,
      },
      {
        id: "studentPhone",
        label: "Phone",
        defaultVisible: false,
        tabular: true,
        getSortValue: (p) => p.studentPhone,
        getDisplayValue: (p) => p.studentPhone,
        getExportValue: (p) => p.studentPhone,
      },
      {
        id: "planName",
        label: "Plan",
        defaultVisible: true,
        getSortValue: (p) => p.planName,
        getDisplayValue: (p) => p.planName,
        getExportValue: (p) => p.planName,
      },
      {
        id: "seatCode",
        label: "Seat",
        defaultVisible: false,
        mono: true,
        getSortValue: (p) => p.seatCode,
        getDisplayValue: (p) => p.seatCode,
        getExportValue: (p) => p.seatCode,
      },
      {
        id: "method",
        label: "Method",
        defaultVisible: true,
        getSortValue: (p) => p.method,
        getDisplayValue: (p) => p.method,
        getExportValue: (p) => p.method,
      },
      {
        id: "refId",
        label: "Reference",
        defaultVisible: false,
        mono: true,
        getSortValue: (p) => p.refId || "",
        getDisplayValue: (p) => p.refId || "None",
        getExportValue: (p) => p.refId || "",
      },
      {
        id: "amount",
        label: "Amount",
        defaultVisible: true,
        align: "right",
        tabular: true,
        getSortValue: (p) => p.amountPaise ?? rupeesToPaise(p.amount),
        getDisplayValue: (p) => formatPaise(p.amountPaise ?? rupeesToPaise(p.amount)),
        getExportValue: (p) =>
          Number(((p.amountPaise ?? rupeesToPaise(p.amount)) / 100).toFixed(2)),
      },
    ],
    []
  );

  const expenseColumns = useMemo<CustomColumnDef<Expense>[]>(
    () => [
      {
        id: "date",
        label: "Date",
        defaultVisible: true,
        tabular: true,
        getSortValue: (e) => e.date,
        getDisplayValue: (e) => (e.date || "").slice(0, 10),
        getExportValue: (e) => e.date,
      },
      {
        id: "category",
        label: "Category",
        defaultVisible: true,
        getSortValue: (e) => e.category,
        getDisplayValue: (e) => e.category.replace(/_/g, " "),
        getExportValue: (e) => e.category,
      },
      {
        id: "description",
        label: "Description",
        defaultVisible: true,
        getSortValue: (e) => e.description.toLowerCase(),
        getDisplayValue: (e) => e.description,
        getExportValue: (e) => e.description,
      },
      {
        id: "reference",
        label: "Reference",
        defaultVisible: true,
        mono: true,
        getSortValue: (e) => e.reference || "",
        getDisplayValue: (e) => e.reference || "None",
        getExportValue: (e) => e.reference || "",
      },
      {
        id: "recordedBy",
        label: "Recorded By",
        defaultVisible: false,
        getSortValue: (e) => e.recordedBy || "",
        getDisplayValue: (e) => e.recordedBy || "Staff",
        getExportValue: (e) => e.recordedBy || "",
      },
      {
        id: "amount",
        label: "Amount",
        defaultVisible: true,
        align: "right",
        tabular: true,
        getSortValue: (e) => e.amountPaise ?? rupeesToPaise(e.amount),
        getDisplayValue: (e) => formatPaise(e.amountPaise ?? rupeesToPaise(e.amount)),
        getExportValue: (e) =>
          Number(((e.amountPaise ?? rupeesToPaise(e.amount)) / 100).toFixed(2)),
      },
    ],
    []
  );

  const attendanceColumns = useMemo<CustomColumnDef<AttendanceRecord>[]>(
    () => [
      {
        id: "date",
        label: "Date",
        defaultVisible: true,
        tabular: true,
        getSortValue: (a) => a.date,
        getDisplayValue: (a) => (a.date || "").slice(0, 10),
        getExportValue: (a) => a.date,
      },
      {
        id: "timestamp",
        label: "Time",
        defaultVisible: true,
        tabular: true,
        getSortValue: (a) => a.timestamp,
        getDisplayValue: (a) => a.timestamp,
        getExportValue: (a) => a.timestamp,
      },
      {
        id: "studentName",
        label: "Member",
        defaultVisible: true,
        getSortValue: (a) => a.studentName.toLowerCase(),
        getDisplayValue: (a) => a.studentName,
        getExportValue: (a) => a.studentName,
      },
      {
        id: "studentPhone",
        label: "Phone",
        defaultVisible: false,
        tabular: true,
        getSortValue: (a) => a.studentPhone,
        getDisplayValue: (a) => a.studentPhone,
        getExportValue: (a) => a.studentPhone,
      },
      {
        id: "seatCode",
        label: "Seat",
        defaultVisible: true,
        mono: true,
        getSortValue: (a) => a.seatCode,
        getDisplayValue: (a) => a.seatCode,
        getExportValue: (a) => a.seatCode,
      },
      {
        id: "shiftName",
        label: "Shift",
        defaultVisible: true,
        getSortValue: (a) => a.shiftName,
        getDisplayValue: (a) => a.shiftName,
        getExportValue: (a) => a.shiftName,
      },
      {
        id: "type",
        label: "Type",
        defaultVisible: true,
        getSortValue: (a) => a.type,
        getDisplayValue: (a) => a.type,
        getExportValue: (a) => a.type,
      },
    ],
    []
  );

  const leadColumns = useMemo<CustomColumnDef<LeadRow>[]>(
    () => [
      {
        id: "leadCode",
        label: "Enquiry Code",
        defaultVisible: true,
        mono: true,
        getSortValue: (l) => l.leadCode,
        getDisplayValue: (l) => l.leadCode,
        getExportValue: (l) => l.leadCode,
      },
      {
        id: "fullName",
        label: "Name",
        defaultVisible: true,
        getSortValue: (l) => l.fullName.toLowerCase(),
        getDisplayValue: (l) => l.fullName,
        getExportValue: (l) => l.fullName,
      },
      {
        id: "phone",
        label: "Phone",
        defaultVisible: true,
        tabular: true,
        getSortValue: (l) => l.phone,
        getDisplayValue: (l) => l.phone,
        getExportValue: (l) => l.phone,
      },
      {
        id: "source",
        label: "Source",
        defaultVisible: true,
        getSortValue: (l) => l.source,
        getDisplayValue: (l) => l.source,
        getExportValue: (l) => l.source,
      },
      {
        id: "stage",
        label: "Stage",
        defaultVisible: true,
        getSortValue: (l) => l.stage,
        getDisplayValue: (l) => l.stage,
        getExportValue: (l) => l.stage,
      },
      {
        id: "shift",
        label: "Preferred Shift",
        defaultVisible: false,
        getSortValue: (l) => l.preferredShiftName || "",
        getDisplayValue: (l) => l.preferredShiftName || "Any",
        getExportValue: (l) => l.preferredShiftName || "Any",
      },
      {
        id: "followUp",
        label: "Follow-Up",
        defaultVisible: true,
        tabular: true,
        getSortValue: (l) => l.followUpDate || "",
        getDisplayValue: (l) => (l.followUpDate ? l.followUpDate.slice(0, 10) : "None"),
        getExportValue: (l) => (l.followUpDate ? l.followUpDate.slice(0, 10) : ""),
      },
    ],
    []
  );

  // Active columns definition for current dataset
  const currentColumns = useMemo<CustomColumnDef<unknown>[]>(() => {
    if (dataset === "payments") return paymentColumns as CustomColumnDef<unknown>[];
    if (dataset === "expenses") return expenseColumns as CustomColumnDef<unknown>[];
    if (dataset === "attendance") return attendanceColumns as CustomColumnDef<unknown>[];
    if (dataset === "leads") return leadColumns as CustomColumnDef<unknown>[];
    return studentColumns as CustomColumnDef<unknown>[];
  }, [
    dataset,
    studentColumns,
    paymentColumns,
    expenseColumns,
    attendanceColumns,
    leadColumns,
  ]);

  const [selectedColumnIds, setSelectedColumnIds] = useState<string[]>(() =>
    studentColumns.filter((c) => c.defaultVisible !== false).map((c) => c.id)
  );
  const [sortColId, setSortColId] = useState<string>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  useEffect(() => {
    const defaults = currentColumns
      .filter((c) => c.defaultVisible !== false)
      .map((c) => c.id);
    setSelectedColumnIds(defaults.length > 0 ? defaults : currentColumns.map((c) => c.id));
    setSortColId(currentColumns[0]?.id || "");
    setSortDir(dataset === "payments" || dataset === "expenses" || dataset === "attendance" ? "desc" : "asc");
  }, [dataset, currentColumns]);

  const expenseCategories = useMemo(
    () => Array.from(new Set(expenses.map((e) => e.category).filter(Boolean))),
    [expenses]
  );

  const visibleColumns = useMemo(
    () => currentColumns.filter((col) => selectedColumnIds.includes(col.id)),
    [currentColumns, selectedColumnIds]
  );

  const { rows: filteredRows, summaryLabel } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let baseRows: unknown[] = [];
    let summary = "";

    if (dataset === "students") {
      const list = students.filter((s) => {
        if (studentStatusFilter !== "ALL" && s.status !== studentStatusFilter) return false;
        const duePaise =
          s.activeMembership?.balanceDuePaise ??
          rupeesToPaise(s.activeMembership?.balanceDue ?? 0);
        if (onlyWithDues && duePaise <= 0) return false;
        if (!q) return true;
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.studentCode.toLowerCase().includes(q) ||
          s.phone.toLowerCase().includes(q) ||
          (s.activeMembership?.seatCode || "").toLowerCase().includes(q)
        );
      });
      const totalDuesPaise = list.reduce(
        (acc, s) =>
          acc +
          (s.activeMembership?.balanceDuePaise ??
            rupeesToPaise(s.activeMembership?.balanceDue ?? 0)),
        0
      );
      baseRows = list;
      summary = totalDuesPaise > 0 ? `Total dues: ${formatPaise(totalDuesPaise)}` : "";
    } else if (dataset === "payments") {
      const list = payments.filter((p) => {
        if (paymentMethodFilter !== "ALL" && p.method !== paymentMethodFilter) return false;
        if (!q) return true;
        return (
          p.studentName.toLowerCase().includes(q) ||
          p.receiptNo.toLowerCase().includes(q) ||
          p.studentPhone.toLowerCase().includes(q) ||
          (p.refId || "").toLowerCase().includes(q)
        );
      });
      const totalPaise = list.reduce(
        (acc, p) => acc + (p.amountPaise ?? rupeesToPaise(p.amount)),
        0
      );
      baseRows = list;
      summary = `Total: ${formatPaise(totalPaise)}`;
    } else if (dataset === "expenses") {
      const list = expenses.filter((e) => {
        if (expenseCategoryFilter !== "ALL" && e.category !== expenseCategoryFilter) return false;
        if (!q) return true;
        return (
          e.description.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q)
        );
      });
      const totalPaise = list.reduce(
        (acc, e) => acc + (e.amountPaise ?? rupeesToPaise(e.amount)),
        0
      );
      baseRows = list;
      summary = `Total: ${formatPaise(totalPaise)}`;
    } else if (dataset === "attendance") {
      const list = attendance.filter((a) => {
        if (attendanceTypeFilter !== "ALL" && a.type !== attendanceTypeFilter) return false;
        if (!q) return true;
        return (
          a.studentName.toLowerCase().includes(q) ||
          a.seatCode.toLowerCase().includes(q) ||
          a.shiftName.toLowerCase().includes(q)
        );
      });
      baseRows = list;
      summary = `${list.filter((a) => a.type === "CHECK_IN").length} check-ins`;
    } else {
      const list = leads.filter((l) => {
        if (leadStageFilter !== "ALL" && l.stage !== leadStageFilter) return false;
        if (!q) return true;
        return (
          l.fullName.toLowerCase().includes(q) ||
          l.leadCode.toLowerCase().includes(q) ||
          l.phone.toLowerCase().includes(q) ||
          l.source.toLowerCase().includes(q)
        );
      });
      baseRows = list;
      summary = `${list.filter((l) => l.stage === "WON").length} converted`;
    }

    const sortCol =
      currentColumns.find((c) => c.id === sortColId) || currentColumns[0];
    if (sortCol) {
      baseRows = [...baseRows].sort((a, b) => {
        const av = sortCol.getSortValue(a);
        const bv = sortCol.getSortValue(b);
        let cmp = 0;
        if (typeof av === "number" && typeof bv === "number") {
          cmp = av - bv;
        } else {
          cmp = String(av).localeCompare(String(bv));
        }
        return sortDir === "asc" ? cmp : -cmp;
      });
    }

    return { rows: baseRows, summaryLabel: summary };
  }, [
    dataset,
    students,
    payments,
    expenses,
    attendance,
    leads,
    searchQuery,
    studentStatusFilter,
    onlyWithDues,
    paymentMethodFilter,
    expenseCategoryFilter,
    attendanceTypeFilter,
    leadStageFilter,
    currentColumns,
    sortColId,
    sortDir,
  ]);

  const toggleColumn = (colId: string) => {
    setSelectedColumnIds((prev) => {
      if (prev.includes(colId)) {
        return prev.length > 1 ? prev.filter((id) => id !== colId) : prev;
      }
      return [...prev, colId];
    });
  };

  const handleExportCsv = () => {
    if (visibleColumns.length === 0) return;
    const headerRow = formatCsvRow(visibleColumns.map((c) => c.label));
    const dataRows = filteredRows.map((row) =>
      formatCsvRow(visibleColumns.map((c) => c.getExportValue(row)))
    );
    const csvContent = `\uFEFF${[headerRow, ...dataRows].join("\r\n")}\r\n`;
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `studyspace-custom-${dataset}-${todayIso}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportXlsx = () => {
    if (visibleColumns.length === 0) return;
    const headers = visibleColumns.map((c) => c.label);
    const rows = filteredRows.map((row) =>
      visibleColumns.map((c) => c.getExportValue(row))
    );
    downloadXlsx(
      `studyspace-custom-${dataset}-${todayIso}.xlsx`,
      `Custom ${dataset}`,
      [headers, ...rows]
    );
  };

  const previewRows = filteredRows.slice(0, 100);

  return (
    <div className="space-y-4">
      <Section variant="card" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-accent shrink-0" />
            <h2 className="text-sm font-semibold text-fg">Custom Report Builder</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={filteredRows.length === 0}
              onClick={handleExportCsv}
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={filteredRows.length === 0}
              onClick={handleExportXlsx}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export .xlsx
            </Button>
          </div>
        </div>

        {/* Row 1: Dataset + Search + Dataset Filter + Sort */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-caption items-end">
          <div>
            <label className="block font-semibold text-fg-2 mb-1">Dataset</label>
            <SelectDropdown
              fullWidth
              aria-label="Custom report dataset"
              value={dataset}
              onChange={(e) => setDataset(e.target.value as CustomReportDataset)}
              options={datasetOptions}
            />
          </div>

          <div>
            <label className="block font-semibold text-fg-2 mb-1">Quick Search</label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="w-4 h-4 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter rows..."
                className="w-full min-h-11 lg:min-h-10 pl-9 pr-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
              />
            </div>
          </div>

          {/* Dataset-specific quick filter */}
          <div>
            {dataset === "students" && (
              <>
                <label className="block font-semibold text-fg-2 mb-1">Member Status</label>
                <SelectDropdown
                  fullWidth
                  value={studentStatusFilter}
                  onChange={(e) => setStudentStatusFilter(e.target.value)}
                  options={[
                    { value: "ALL", label: "All Statuses" },
                    { value: "ACTIVE", label: "Active" },
                    { value: "EXPIRING", label: "Expiring" },
                    { value: "OVERDUE", label: "Overdue" },
                    { value: "EXPIRED", label: "Expired" },
                    { value: "FROZEN", label: "Paused" },
                    { value: "PENDING", label: "Pending" },
                    { value: "EXITED", label: "Left" },
                  ]}
                />
              </>
            )}
            {dataset === "payments" && (
              <>
                <label className="block font-semibold text-fg-2 mb-1">Payment Mode</label>
                <SelectDropdown
                  fullWidth
                  value={paymentMethodFilter}
                  onChange={(e) => setPaymentMethodFilter(e.target.value)}
                  options={[
                    { value: "ALL", label: "All Methods" },
                    { value: "UPI", label: "UPI" },
                    { value: "CASH", label: "Cash" },
                    { value: "CARD", label: "Card" },
                    { value: "BANK_TRANSFER", label: "Bank Transfer" },
                  ]}
                />
              </>
            )}
            {dataset === "expenses" && (
              <>
                <label className="block font-semibold text-fg-2 mb-1">Category</label>
                <SelectDropdown
                  fullWidth
                  value={expenseCategoryFilter}
                  onChange={(e) => setExpenseCategoryFilter(e.target.value)}
                  options={[
                    { value: "ALL", label: "All Categories" },
                    ...expenseCategories.map((c) => ({
                      value: c,
                      label: c.replace(/_/g, " "),
                    })),
                  ]}
                />
              </>
            )}
            {dataset === "attendance" && (
              <>
                <label className="block font-semibold text-fg-2 mb-1">Punch Type</label>
                <SelectDropdown
                  fullWidth
                  value={attendanceTypeFilter}
                  onChange={(e) => setAttendanceTypeFilter(e.target.value)}
                  options={[
                    { value: "ALL", label: "Check-Ins & Outs" },
                    { value: "CHECK_IN", label: "Check-Ins Only" },
                    { value: "CHECK_OUT", label: "Check-Outs Only" },
                  ]}
                />
              </>
            )}
            {dataset === "leads" && (
              <>
                <label className="block font-semibold text-fg-2 mb-1">Stage</label>
                <SelectDropdown
                  fullWidth
                  value={leadStageFilter}
                  onChange={(e) => setLeadStageFilter(e.target.value)}
                  options={[
                    { value: "ALL", label: "All Stages" },
                    { value: "NEW", label: "New" },
                    { value: "CONTACTED", label: "Contacted" },
                    { value: "TRIAL", label: "Trial / Visit" },
                    { value: "WON", label: "Won" },
                    { value: "LOST", label: "Lost" },
                  ]}
                />
              </>
            )}
          </div>

          <div>
            <label className="block font-semibold text-fg-2 mb-1">Sort By</label>
            <div className="flex items-center gap-1.5">
              <SelectDropdown
                fullWidth
                aria-label="Sort column"
                value={sortColId}
                onChange={(e) => setSortColId(e.target.value)}
                options={currentColumns.map((c) => ({ value: c.id, label: c.label }))}
              />
              <Button
                type="button"
                variant="secondary"
                size="icon"
                aria-label={`Sort ${sortDir === "asc" ? "descending" : "ascending"}`}
                onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
                className="shrink-0"
              >
                <ArrowDownUp className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>

        {dataset === "students" && (
          <label className="inline-flex items-center gap-2 text-caption text-fg-2 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyWithDues}
              onChange={(e) => setOnlyWithDues(e.target.checked)}
              className="w-4 h-4 accent-accent"
            />
            <span>Only include students with pending dues</span>
          </label>
        )}

        {/* Column Toggle Chips */}
        <div className="space-y-2 pt-2 border-t border-line">
          <div className="flex flex-wrap items-center justify-between gap-2 text-caption">
            <span className="font-semibold text-fg-2">
              Columns ({visibleColumns.length} / {currentColumns.length})
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="link"
                size="sm"
                className="!px-0"
                onClick={() => setSelectedColumnIds(currentColumns.map((c) => c.id))}
              >
                Select All
              </Button>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="!px-0"
                onClick={() =>
                  setSelectedColumnIds(
                    currentColumns
                      .filter((c) => c.defaultVisible !== false)
                      .map((c) => c.id)
                  )
                }
              >
                Reset Columns
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {currentColumns.map((col) => {
              const selected = selectedColumnIds.includes(col.id);
              return (
                <Button
                  key={col.id}
                  type="button"
                  size="sm"
                  variant={selected ? "primary" : "secondary"}
                  aria-pressed={selected}
                  onClick={() => toggleColumn(col.id)}
                  className="!min-h-8 !px-2.5 !rounded-pill !text-caption"
                >
                  {col.label}
                </Button>
              );
            })}
          </div>
        </div>
      </Section>

      {/* Live Preview Table */}
      <Section variant="bleed">
        <div className="px-4 sm:px-6 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-fg">
              Report Preview ({filteredRows.length} rows)
            </h3>
            {summaryLabel && <Badge variant="active">{summaryLabel}</Badge>}
          </div>
          {filteredRows.length > 100 && (
            <span className="text-caption text-fg-3">
              Showing first 100 rows (exports include all {filteredRows.length} rows)
            </span>
          )}
        </div>

        {dataset === "leads" && loadingLeads ? (
          <div className="p-8 text-center text-caption text-fg-3">
            Loading enquiries dataset...
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-8 text-center text-caption text-fg-3">
            No matching records found. Try adjusting the date range or dataset filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-caption">
              <thead className="sticky top-0 z-10 bg-page">
                <tr className="h-10 border-b border-line text-fg-3 text-overline uppercase tracking-wider">
                  {visibleColumns.map((col) => (
                    <th
                      key={col.id}
                      className={`py-2 px-4 whitespace-nowrap ${
                        col.align === "right" ? "text-right" : "text-left"
                      }`}
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {previewRows.map((row, idx) => (
                  <tr key={idx} className="h-11 hover:bg-sunken transition-colors">
                    {visibleColumns.map((col) => (
                      <td
                        key={col.id}
                        className={`py-2 px-4 whitespace-nowrap ${
                          col.align === "right" ? "text-right" : "text-left"
                        } ${col.mono ? "font-mono text-fg" : "text-fg-2"} ${
                          col.tabular ? "tabular-nums" : ""
                        }`}
                      >
                        {col.getDisplayValue(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}
