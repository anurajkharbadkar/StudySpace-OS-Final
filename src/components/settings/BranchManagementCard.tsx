"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Building,
  Plus,
  Pencil,
  CheckCircle2,
  MapPin,
  Clock,
  Star,
  RefreshCw,
  AlertTriangle,
  X,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { Badge } from "@/components/ui/Badge";
import type { Branch } from "@/types";

interface BranchFormState {
  name: string;
  code: string;
  address: string;
  phone: string;
  openingHours: string;
  receiptPrefix: string;
  gstin: string;
  gracePeriodDays: string;
  expiringWindowDays: string;
  seatHoldMinutes: string;
}

const EMPTY_FORM: BranchFormState = {
  name: "",
  code: "",
  address: "",
  phone: "",
  openingHours: "06:00 AM - 11:00 PM",
  receiptPrefix: "",
  gstin: "",
  gracePeriodDays: "3",
  expiringWindowDays: "7",
  seatHoldMinutes: "10",
};

export function BranchManagementCard() {
  const {
    currentTenantId,
    currentRole,
    currentBranchId,
    setCurrentBranchId,
    branches,
    refreshBranches,
    hasUserPermission,
    showToast,
  } = useStudySpace();

  const canManageBranches = hasUserPermission("SETTINGS_MODIFY");

  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [form, setForm] = useState<BranchFormState>(EMPTY_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadBranches = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      await refreshBranches();
    } catch (err: unknown) {
      setLoadError(
        err instanceof Error ? err.message : "Failed to load library branches."
      );
    } finally {
      setIsLoading(false);
    }
  }, [refreshBranches]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadBranches();
    });
    return () => {
      active = false;
    };
  }, [loadBranches]);

  useEffect(() => {
    if (!modalMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setModalMode(null);
        setEditingBranch(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalMode]);

  const openCreateModal = () => {
    setForm(EMPTY_FORM);
    setFormError(null);
    setEditingBranch(null);
    setModalMode("create");
  };

  const openEditModal = (branch: Branch) => {
    setEditingBranch(branch);
    setForm({
      name: branch.name,
      code: branch.code,
      address: branch.address || "",
      phone: branch.phone || "",
      openingHours: branch.openingHours || "06:00 AM - 11:00 PM",
      receiptPrefix: branch.receiptPrefix || branch.code,
      gstin: branch.gstin || "",
      gracePeriodDays: String(branch.gracePeriodDays ?? 3),
      expiringWindowDays: String(branch.expiringWindowDays ?? 7),
      seatHoldMinutes: String(branch.seatHoldMinutes ?? 10),
    });
    setFormError(null);
    setModalMode("edit");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const name = form.name.trim();
    const code = form.code.trim().toUpperCase();
    if (!name || !code) {
      setFormError("Branch name and branch code are required.");
      return;
    }

    setIsSaving(true);
    try {
      const headers = {
        "Content-Type": "application/json",
        "x-tenant-id": currentTenantId,
        "x-user-role": currentRole,
      };
      const payload = {
        ...(modalMode === "edit" && editingBranch ? { id: editingBranch.id } : {}),
        name,
        code,
        address: form.address.trim(),
        phone: form.phone.trim(),
        openingHours: form.openingHours.trim() || "06:00 AM - 11:00 PM",
        receiptPrefix: (form.receiptPrefix.trim() || code).toUpperCase(),
        gstin: form.gstin.trim(),
        gracePeriodDays: Number(form.gracePeriodDays || 3),
        expiringWindowDays: Number(form.expiringWindowDays || 7),
        seatHoldMinutes: Number(form.seatHoldMinutes || 10),
      };

      const res = await fetch("/api/branches", {
        method: modalMode === "edit" ? "PATCH" : "POST",
        headers,
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        success?: boolean;
        branch?: Branch;
      };
      if (!res.ok || !data.success) {
        setFormError(data.error || "Unable to save branch settings.");
        return;
      }

      await refreshBranches();
      showToast(
        modalMode === "edit"
          ? `Updated branch ${name} (${code}).`
          : `Created new branch ${name} (${code}).`,
        "success"
      );
      setModalMode(null);
      setEditingBranch(null);
    } catch {
      setFormError("Network error while saving branch.");
    } finally {
      setIsSaving(false);
    }
  };

  const handlePatchBranch = async (
    branch: Branch,
    patch: { isDefault?: boolean; isActive?: boolean }
  ) => {
    try {
      const res = await fetch("/api/branches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({ id: branch.id, ...patch }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        success?: boolean;
      };
      if (!res.ok || !data.success) {
        showToast(data.error || "Failed to update branch.", "error");
        return;
      }
      await refreshBranches();
      if (patch.isDefault) {
        showToast(`${branch.name} is now the default branch.`, "success");
      } else if (patch.isActive !== undefined) {
        showToast(
          `${branch.name} marked ${patch.isActive ? "Active" : "Paused"}.`,
          "info"
        );
      }
    } catch {
      showToast("Network error while updating branch.", "error");
    }
  };

  return (
    <div className="space-y-4">
      {/* Minimal Header Row */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Building className="w-4 h-4 text-[#00A896]" />
          <h2 className="text-sm font-bold text-[#0D2137] dark:text-white">
            Multi-Branch Console
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadBranches()}
            disabled={isLoading}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-[#0D2137] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          {canManageBranches && (
            <button
              type="button"
              onClick={openCreateModal}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Branch</span>
            </button>
          )}
        </div>
      </div>

      {/* Loading / Error / Empty / Populated States */}
      {loadError ? (
        <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 rounded-2xl p-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-rose-800 dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadBranches()}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      ) : isLoading && branches.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((skeleton) => (
            <div
              key={skeleton}
              className="h-44 rounded-2xl bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 animate-pulse p-5"
            />
          ))}
        </div>
      ) : branches.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-8 text-center space-y-3">
          <Building className="w-8 h-8 text-[#00A896] mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-[#0D2137] dark:text-white">
              No Branches Configured Yet
            </p>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Add your primary reading room branch to separate receipts, seat capacity, and staff access.
            </p>
          </div>
          {canManageBranches && (
            <button
              type="button"
              onClick={openCreateModal}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Branch</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {branches.map((branch) => {
            const isFocused = currentBranchId === branch.id;
            return (
              <div
                key={branch.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isFocused
                    ? "border-[#00A896]"
                    : "border-[#E2E8F0] dark:border-slate-800"
                }`}
              >
                {/* Point 1: Title/Code + Status */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-[#0D2137] dark:text-white truncate">
                        {branch.name}
                      </h3>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-mono font-semibold text-[#0D2137] dark:text-slate-200">
                        {branch.code}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#00A896] shrink-0" />
                      <span className="truncate font-mono">
                        {branch.openingHours || "06:00 AM - 11:00 PM"}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <Badge variant={branch.isActive ? "active" : "neutral"}>
                      {branch.isActive ? "Active" : "Paused"}
                    </Badge>
                    {branch.isDefault && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#007A6E] dark:text-[#2DD4BF]">
                        <Star className="w-3 h-3 fill-current" />
                        Default
                      </span>
                    )}
                  </div>
                </div>

                {/* Point 2 & 3: Address + Receipt / Policy Metadata */}
                <div className="space-y-1.5 text-xs text-[#64748B] dark:text-slate-400">
                  <p className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
                    <span className="line-clamp-2">
                      {branch.address || "Address not set"}
                    </span>
                  </p>
                  <p className="font-mono tabular-nums text-[11px] text-[#0D2137] dark:text-slate-300">
                    Prefix: {branch.receiptPrefix || branch.code} | Grace: {branch.gracePeriodDays}d | Hold: {branch.seatHoldMinutes}m
                  </p>
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-[#F1F5F9] dark:border-slate-800 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentBranchId(isFocused ? "ALL" : branch.id);
                      showToast(
                        isFocused
                          ? "Showing all branches across the library."
                          : `Workspace filtered to ${branch.name} (${branch.code}).`,
                        "info"
                      );
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isFocused
                        ? "bg-[#E6F7F5] text-[#007A6E] dark:bg-[#00A896]/20 dark:text-[#2DD4BF]"
                        : "bg-[#00A896] hover:bg-[#008f80] text-white"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isFocused ? "Viewing Branch" : "Switch to Branch"}</span>
                  </button>

                  {canManageBranches && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditModal(branch)}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-[#0D2137] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      {!branch.isDefault && (
                        <button
                          type="button"
                          onClick={() =>
                            void handlePatchBranch(branch, { isDefault: true })
                          }
                          className="min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-[#007A6E] dark:text-[#2DD4BF] hover:bg-[#E6F7F5]/60 transition-colors cursor-pointer"
                        >
                          Set Default
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Branch Modal */}
      {modalMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={modalMode === "create" ? "Add Branch" : "Edit Branch"}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0D2137]/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg max-h-[90dvh] bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <h3 className="text-sm font-bold text-[#0D2137] dark:text-white">
                {modalMode === "create"
                  ? "Add Reading Room Branch"
                  : `Edit ${editingBranch?.name || "Branch"}`}
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  setModalMode(null);
                  setEditingBranch(null);
                }}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSave}
              className="flex-1 min-h-0 flex flex-col text-xs"
            >
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-200 font-medium">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1">
                    Branch Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Kothrud Study Hall"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-base sm:text-xs text-[#0D2137] dark:text-white focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1">
                    Branch Code *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={modalMode === "edit"}
                    value={form.code}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))
                    }
                    placeholder="e.g. KTH-02"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 disabled:bg-slate-100 dark:disabled:bg-slate-800 font-mono uppercase text-base sm:text-xs text-[#0D2137] dark:text-white focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1">
                    Receipt Prefix
                  </label>
                  <input
                    type="text"
                    value={form.receiptPrefix}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        receiptPrefix: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="e.g. KTH"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 font-mono uppercase text-base sm:text-xs text-[#0D2137] dark:text-white focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1">
                    Branch Phone
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="+91 98765 43210"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-xs text-[#0D2137] dark:text-white focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1">
                    Street Address
                  </label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                    placeholder="Floor 2, Karve Road, Pune"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-base sm:text-xs text-[#0D2137] dark:text-white focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1">
                    Opening Hours
                  </label>
                  <input
                    type="text"
                    value={form.openingHours}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, openingHours: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-xs text-[#0D2137] dark:text-white focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1">
                    GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.gstin}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))
                    }
                    placeholder="27ABCDE1234F1Z5"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 font-mono uppercase text-base sm:text-xs text-[#0D2137] dark:text-white focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1">
                    Grace Period (Days)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={form.gracePeriodDays}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, gracePeriodDays: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-xs text-[#0D2137] dark:text-white focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1">
                    Expiring Window (Days)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={30}
                    value={form.expiringWindowDays}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, expiringWindowDays: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-xs text-[#0D2137] dark:text-white focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1">
                    Seat Hold Window (Minutes)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={form.seatHoldMinutes}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, seatHoldMinutes: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-xs text-[#0D2137] dark:text-white focus:outline-hidden focus:border-[#00A896]"
                  />
                </div>
              </div>
              </div>

              <div className="px-5 py-3.5 border-t border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setModalMode(null);
                    setEditingBranch(null);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 text-xs font-semibold text-[#0D2137] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-60 text-white text-xs font-semibold shadow-xs cursor-pointer"
                >
                  {isSaving
                    ? "Saving..."
                    : modalMode === "create"
                    ? "Create Branch"
                    : "Save Branch"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
