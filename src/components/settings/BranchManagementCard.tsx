"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building,
  Copy,
  ExternalLink,
  Globe,
  Grid3X3,
  Plus,
  Pencil,
  Printer,
  QrCode,
  CheckCircle2,
  Clock,
  MapPin,
  Star,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { Section } from "@/components/ui/Section";
import { renderQrSvg } from "@/lib/domain/qr-svg";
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
    tenantMeta,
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
  const [qrBranch, setQrBranch] = useState<Branch | null>(null);
  const [qrTarget, setQrTarget] = useState<"SHOWCASE" | "ENQUIRE">("SHOWCASE");
  const [qrSvg, setQrSvg] = useState<string>("");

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

  useEffect(() => {
    if (!qrBranch) {
      setQrSvg("");
      return;
    }
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const slugOrCode = qrBranch.slug || qrBranch.code.toLowerCase();
    const url =
      qrTarget === "ENQUIRE"
        ? `${origin}/b/${encodeURIComponent(slugOrCode)}/enquire?source=qr_gate`
        : `${origin}/b/${encodeURIComponent(slugOrCode)}?source=qr_poster`;
    let active = true;
    renderQrSvg(url, { width: 220 })
      .then((svg) => {
        if (active) setQrSvg(svg);
      })
      .catch(() => {
        if (active) setQrSvg("");
      });
    return () => {
      active = false;
    };
  }, [qrBranch, qrTarget]);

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
      <Section variant="card" className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Building className="w-4 h-4 text-accent" />
          <h2 className="text-sm font-semibold text-fg">
            Multi-Branch Console
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(tenantMeta?.slug || tenantMeta?.code) && branches.filter((b) => b.isActive).length >= 2 && (
            <Link
              href={`/c/${encodeURIComponent((tenantMeta.slug || tenantMeta.code).toLowerCase())}`}
              prefetch={false}
              target="_blank"
              className={buttonClasses({ variant: "secondary", size: "md" })}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Chain Directory</span>
            </Link>
          )}
          <Button
            variant="secondary"
            onClick={() => void loadBranches()}
            disabled={isLoading}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>

          {canManageBranches && (
            <Button onClick={openCreateModal}>
              <Plus className="w-4 h-4" />
              <span>Add Branch</span>
            </Button>
          )}
        </div>
      </Section>

      {/* Loading / Error / Empty / Populated States */}
      {loadError ? (
        <div className="bg-bad-bg border border-line rounded-card p-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-caption text-bad">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <Button variant="danger" onClick={() => void loadBranches()} className="shrink-0">
            Retry
          </Button>
        </div>
      ) : isLoading && branches.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((skeleton) => (
            <div
              key={skeleton}
              className="h-44 rounded-card bg-surface border border-line animate-pulse p-5"
            />
          ))}
        </div>
      ) : branches.length === 0 ? (
        <Section variant="card" className="p-8 text-center space-y-3">
          <Building className="w-8 h-8 text-accent mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-fg">
              No Branches Configured Yet
            </p>
            <p className="text-caption text-fg-3">
              Add your primary reading room branch to separate receipts, seat capacity, and staff access.
            </p>
          </div>
          {canManageBranches && (
            <Button onClick={openCreateModal}>
              <Plus className="w-4 h-4" />
              <span>Create First Branch</span>
            </Button>
          )}
        </Section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {branches.map((branch) => {
            const isFocused = currentBranchId === branch.id;
            return (
              <div
                key={branch.id}
                className={`bg-surface rounded-card border p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isFocused ? "border-accent" : "border-line"
                }`}
              >
                {/* Point 1: Title/Code + Status */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-fg truncate">
                        {branch.name}
                      </h3>
                      <span className="px-2 py-0.5 rounded-tag bg-sunken text-overline font-mono font-semibold text-fg">
                        {branch.code}
                      </span>
                    </div>
                    <p className="text-caption text-fg-3 mt-1 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-accent shrink-0" />
                      <span className="truncate tabular-nums">
                        {branch.openingHours || "06:00 AM - 11:00 PM"}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <Badge variant={branch.isActive ? "active" : "neutral"}>
                      {branch.isActive ? "Active" : "Paused"}
                    </Badge>
                    {branch.isDefault && (
                      <span className="inline-flex items-center gap-1 text-overline font-semibold text-accent">
                        <Star className="w-3 h-3 fill-current" />
                        Default
                      </span>
                    )}
                  </div>
                </div>

                {/* Point 2 & 3: Address + Receipt / Policy Metadata */}
                <div className="space-y-1.5 text-caption text-fg-3">
                  <p className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-fg-3" />
                    <span className="line-clamp-2">
                      {branch.address || "Address not set"}
                    </span>
                  </p>
                  <p className="tabular-nums text-overline text-fg-2">
                    Prefix: <span className="font-mono">{branch.receiptPrefix || branch.code}</span> | Grace: {branch.gracePeriodDays}d | Hold: {branch.seatHoldMinutes}m
                  </p>
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-line flex flex-wrap items-center gap-2">
                  <Button
                    variant={isFocused ? "secondary" : "primary"}
                    onClick={() => {
                      setCurrentBranchId(isFocused ? "ALL" : branch.id);
                      showToast(
                        isFocused
                          ? "Showing all branches across the library."
                          : `Workspace filtered to ${branch.name} (${branch.code}).`,
                        "info"
                      );
                    }}
                    className={isFocused ? "bg-accent-soft border-accent/30 text-accent" : ""}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isFocused ? "Viewing Branch" : "Switch to Branch"}</span>
                  </Button>

                  {canManageBranches && (
                    <>
                      <Link
                        href={`/seats/builder?branchId=${encodeURIComponent(branch.id)}`}
                        className={buttonClasses({ variant: "secondary" })}
                      >
                        <Grid3X3 className="w-3.5 h-3.5 text-accent" />
                        <span>Seat Map</span>
                      </Link>

                      <Button variant="secondary" onClick={() => openEditModal(branch)}>
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </Button>

                      <Link
                        href={`/public-page?branchId=${encodeURIComponent(branch.id)}`}
                        className={buttonClasses({ variant: "secondary" })}
                      >
                        <Globe className="w-3.5 h-3.5 text-accent" />
                        <span>Library Website</span>
                      </Link>

                      <Button
                        variant="secondary"
                        onClick={() => {
                          setQrTarget("SHOWCASE");
                          setQrBranch(branch);
                          void fetch("/api/onboarding/state", {
                            method: "PATCH",
                            headers: {
                              "Content-Type": "application/json",
                              "x-tenant-id": currentTenantId,
                              "x-user-role": currentRole,
                            },
                            body: JSON.stringify({ markGateQrOpened: true }),
                          }).catch(() => {});
                        }}
                      >
                        <QrCode className="w-3.5 h-3.5 text-accent" />
                        <span>Gate QR</span>
                      </Button>

                      {!branch.isDefault && (
                        <Button
                          variant="secondary"
                          onClick={() =>
                            void handlePatchBranch(branch, { isDefault: true })
                          }
                          className="text-accent"
                        >
                          Set Default
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Branch Drawer */}
      <Drawer
        isOpen={Boolean(modalMode)}
        onClose={() => {
          setModalMode(null);
          setEditingBranch(null);
        }}
        title={
          modalMode === "create"
            ? "Add Branch"
            : `Edit ${editingBranch?.name || "Branch"}`
        }
        subtitle={
          editingBranch?.code ? `Branch Code: ${editingBranch.code}` : undefined
        }
        width="max-w-[600px]"
      >
        <form onSubmit={handleSave} className="space-y-4 text-caption">
          {formError && (
            <div className="p-3 rounded-control bg-bad-tint border border-line text-bad font-medium">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-fg-2 mb-1">
                    Branch Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Kothrud Study Hall"
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-fg-2 mb-1">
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
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface disabled:bg-sunken font-mono uppercase text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-fg-2 mb-1">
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
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface font-mono uppercase text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-fg-2 mb-1">
                    Branch Phone
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="+91 98765 43210"
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface tabular-nums text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-fg-2 mb-1">
                    Street Address
                  </label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                    placeholder="Floor 2, Karve Road, Pune"
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-fg-2 mb-1">
                    Opening Hours
                  </label>
                  <input
                    type="text"
                    value={form.openingHours}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, openingHours: e.target.value }))
                    }
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface tabular-nums text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-fg-2 mb-1">
                    GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.gstin}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))
                    }
                    placeholder="27ABCDE1234F1Z5"
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface font-mono uppercase text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-fg-2 mb-1">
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
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface tabular-nums text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-fg-2 mb-1">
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
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface tabular-nums text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-fg-2 mb-1">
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
                    className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface tabular-nums text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              {modalMode === "edit" && editingBranch && (
                <div className="p-3 rounded-control bg-sunken border border-line flex flex-wrap items-center justify-between gap-3">
                  <span className="text-caption text-fg-2">
                    Website URL, visibility, photos, safety &amp; rules are managed in Library Website.
                  </span>
                  <Link
                    href={`/public-page?branchId=${encodeURIComponent(editingBranch.id)}`}
                    className={buttonClasses({ variant: "secondary", size: "sm" })}
                  >
                    <Globe className="w-3.5 h-3.5 text-accent" />
                    <span>Configure Library Website</span>
                  </Link>
                </div>
              )}

          <div className="pt-4 border-t border-line flex items-center justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setModalMode(null);
                setEditingBranch(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving
                ? "Saving..."
                : modalMode === "create"
                ? "Create Branch"
                : "Save Branch"}
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Gate QR Poster & Public Link Drawer */}
      <Drawer
        isOpen={Boolean(qrBranch)}
        onClose={() => setQrBranch(null)}
        title="Gate QR & Website"
        subtitle={qrBranch ? `${qrBranch.name} (${qrBranch.code})` : undefined}
        width="max-w-[480px]"
      >
        {qrBranch && (
          <div className="space-y-4 text-caption">
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant={qrTarget === "SHOWCASE" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setQrTarget("SHOWCASE")}
              >
                Library Website (/b)
              </Button>
              <Button
                variant={qrTarget === "ENQUIRE" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setQrTarget("ENQUIRE")}
              >
                Quick Enquiry (/enquire)
              </Button>
            </div>

            {(() => {
              const origin = typeof window !== "undefined" ? window.location.origin : "";
              const slugOrCode = qrBranch.slug || qrBranch.code.toLowerCase();
              const path =
                qrTarget === "ENQUIRE"
                  ? `/b/${encodeURIComponent(slugOrCode)}/enquire?source=qr_gate`
                  : `/b/${encodeURIComponent(slugOrCode)}?source=qr_poster`;
              const fullUrl = `${origin}${path}`;
              return (
                <>
                  <div className="p-5 rounded-container bg-sunken border border-line text-center space-y-3">
                    {qrSvg && (
                      <div
                        className="inline-block p-3 bg-white rounded-control border border-line"
                        dangerouslySetInnerHTML={{ __html: qrSvg }}
                      />
                    )}
                    <div>
                      <p className="text-sm font-semibold text-fg">{qrBranch.name}</p>
                      <p className="text-fg-2">
                        {qrTarget === "ENQUIRE"
                          ? "Scan to send a quick seat enquiry or book a visit"
                          : "Scan to view live shift seats, plans, rules & join online"}
                      </p>
                    </div>
                    <p className="font-mono text-fg-3 break-all">{path}</p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        void navigator.clipboard.writeText(fullUrl);
                        showToast("Public branch link copied.", "success");
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy Link
                    </Button>
                    <Link
                      href={path}
                      target="_blank"
                      className={buttonClasses({ variant: "secondary", size: "sm" })}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Preview Page
                    </Link>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => window.print()}
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print Poster
                    </Button>
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </Drawer>
    </div>
  );
}
