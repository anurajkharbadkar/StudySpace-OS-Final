"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Users,
  UserPlus,
  ShieldOff,
  RefreshCw,
  AlertTriangle,
  SlidersHorizontal,
  KeyRound,
  Copy,
  Check,
  X,
  Lock,
  GitBranch,
  MoreHorizontal,
  Eye,
  EyeOff,
} from "lucide-react";
import { formatStaffLoginIdentifier } from "@/lib/domain/staff-display";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { SearchBar } from "@/components/ui/SearchBar";
import { Section } from "@/components/ui/Section";
import { Dropdown, SelectDropdown } from "@/components/ui/Dropdown";
import { SortControl } from "@/components/ui/SortControl";
import { useModuleSort } from "@/hooks/useModuleSort";
import { sortStaff, type StaffSortKey } from "@/lib/domain/sorting";
import {
  CANONICAL_ROLE_META,
  PERMISSION_CATALOG,
  ROLE_DEFAULT_PERMISSIONS,
  resolveEffectivePermissions,
  toCanonicalRoleSafe,
  type PermissionAction,
} from "@/lib/auth/permissions";
import type { BranchAccessMode, CanonicalUserRole, UserRole } from "@/types";

interface StaffItem {
  id: string;
  email: string;
  phone?: string | null;
  fullName: string;
  role: UserRole;
  canonicalRole: CanonicalUserRole;
  defaultBranchId: string | null;
  branchAccessMode: BranchAccessMode;
  permissionOverrides: Record<string, boolean>;
  effectivePermissions: PermissionAction[];
  mustChangePassword?: boolean;
  status: "ACTIVE" | "INACTIVE";
}

interface BranchOption {
  id: string;
  name: string;
  code: string;
  isDefault: boolean;
}

export function StaffManagementCard({
  tenantId,
  userRole,
  onNotify,
  embedded = false,
  onStaffChanged,
}: {
  tenantId: string;
  userRole: string;
  onNotify: (msg: string, type: "success" | "error" | "info" | "warning") => void;
  embedded?: boolean;
  onStaffChanged?: () => void;
}) {
  const [staff, setStaff] = useState<StaffItem[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const {
    sortKey: staffSortKey,
    defaultKey: staffDefaultKey,
    setSortKey: setStaffSortKey,
    resetSort: resetStaffSort,
  } = useModuleSort<StaffSortKey>({
    moduleKey: "staff",
    userId: tenantId,
  });

  // Invite form state
  const [fullName, setFullName] = useState("");
  const [emailOrPhone, setEmailOrPhone] = useState("");
  const [initialPassword, setInitialPassword] = useState("");
  const [showInitialPassword, setShowInitialPassword] = useState(false);
  const [role, setRole] = useState<UserRole>("FRONT_DESK_OPERATOR");
  const [inviteBranchId, setInviteBranchId] = useState<string>("");
  const [inviteBranchMode, setInviteBranchMode] = useState<BranchAccessMode>("LOCKED");
  const [isInviting, setIsInviting] = useState(false);

  // Generated one-time credential banner
  const [issuedCred, setIssuedCred] = useState<{
    name: string;
    identifierLabel: "Mobile" | "Email";
    identifierValue: string;
    password: string;
    isCustom: boolean;
  } | null>(null);
  const [copiedCred, setCopiedCred] = useState(false);

  // Edit Access & Custom Permission Modal
  const [editingStaff, setEditingStaff] = useState<StaffItem | null>(null);
  const [editRole, setEditRole] = useState<UserRole>("FRONT_DESK_OPERATOR");
  const [editBranchId, setEditBranchId] = useState<string>("");
  const [editBranchMode, setEditBranchMode] = useState<BranchAccessMode>("LOCKED");
  const [editOverrides, setEditOverrides] = useState<Record<string, boolean>>({});
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/staff", {
        headers: {
          "x-tenant-id": tenantId,
          "x-user-role": userRole,
        },
      });
      const data = (await res.json()) as {
        staff?: StaffItem[];
        branches?: BranchOption[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Unable to load staff accounts.");
        setStaff([]);
        return;
      }
      setStaff(data.staff ?? []);
      const loadedBranches = data.branches ?? [];
      setBranches(loadedBranches);
      const defaultBr = loadedBranches.find((b) => b.isDefault) || loadedBranches[0];
      if (defaultBr && !inviteBranchId) {
        setInviteBranchId(defaultBr.id);
      }
    } catch {
      setError("Network error while loading staff accounts.");
    } finally {
      setLoading(false);
    }
  }, [tenantId, userRole, inviteBranchId]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadStaff();
    });
    return () => {
      active = false;
    };
  }, [loadStaff]);

  useEffect(() => {
    if (!editingStaff) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEditingStaff(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingStaff]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !emailOrPhone.trim()) {
      onNotify("Enter staff name and email or mobile number.", "warning");
      return;
    }
    const cleanPassword = initialPassword.trim();
    if (cleanPassword.length > 0 && cleanPassword.length < 8) {
      onNotify("Initial password must be at least 8 characters.", "warning");
      return;
    }

    setIsInviting(true);
    try {
      const isEmail = emailOrPhone.includes("@");
      const res = await fetch("/api/staff", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": tenantId,
          "x-user-role": userRole,
        },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: isEmail ? emailOrPhone.trim() : undefined,
          phone: !isEmail ? emailOrPhone.trim() : undefined,
          password: cleanPassword || undefined,
          role,
          defaultBranchId: inviteBranchId || null,
          branchAccessMode:
            role === "LIBRARY_OWNER" ? "MULTI_BRANCH" : inviteBranchMode,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        success?: boolean;
        temporaryPassword?: string;
        user?: StaffItem;
      };
      if (!res.ok || !data.success) {
        onNotify(data.error || "Failed to invite staff.", "error");
        return;
      }
      const issuedPassword = data.temporaryPassword || cleanPassword;
      if (issuedPassword && data.user) {
        const contact = formatStaffLoginIdentifier(data.user.email, data.user.phone);
        setIssuedCred({
          name: data.user.fullName,
          identifierLabel: contact.label,
          identifierValue: contact.value,
          password: issuedPassword,
          isCustom: Boolean(cleanPassword),
        });
        setCopiedCred(false);
      }
      onNotify(`Invited ${fullName.trim()} successfully.`, "success");
      setFullName("");
      setEmailOrPhone("");
      setInitialPassword("");
      await loadStaff();
      onStaffChanged?.();
    } catch {
      onNotify("Network error while inviting staff.", "error");
    } finally {
      setIsInviting(false);
    }
  };

  const handlePatchStaff = async (
    userId: string,
    payload: {
      status?: "ACTIVE" | "INACTIVE";
      role?: UserRole;
      defaultBranchId?: string | null;
      branchAccessMode?: BranchAccessMode;
      permissionOverrides?: Record<string, boolean> | null;
      revokeSessions?: boolean;
      resetPassword?: boolean;
    },
    successMsg = "Staff access updated."
  ) => {
    const res = await fetch("/api/staff", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-tenant-id": tenantId,
        "x-user-role": userRole,
      },
      body: JSON.stringify({ userId, ...payload }),
    });
    const data = (await res.json()) as {
      error?: string;
      success?: boolean;
      temporaryPassword?: string;
      user?: StaffItem;
    };
    if (!res.ok || !data.success) {
      onNotify(data.error || "Action failed.", "error");
      return false;
    }
    if (data.temporaryPassword && data.user) {
      const contact = formatStaffLoginIdentifier(data.user.email, data.user.phone);
      setIssuedCred({
        name: data.user.fullName,
        identifierLabel: contact.label,
        identifierValue: contact.value,
        password: data.temporaryPassword,
        isCustom: false,
      });
      setCopiedCred(false);
    }
    onNotify(successMsg, "success");
    await loadStaff();
    return true;
  };

  const openManageModal = (member: StaffItem) => {
    setEditingStaff(member);
    setEditRole(member.canonicalRole ?? toCanonicalRoleSafe(member.role));
    setEditBranchId(member.defaultBranchId || "");
    setEditBranchMode(
      member.branchAccessMode ??
        (toCanonicalRoleSafe(member.role) === "LIBRARY_OWNER"
          ? "MULTI_BRANCH"
          : "LOCKED")
    );
    setEditOverrides({ ...(member.permissionOverrides ?? {}) });
  };

  const handleSavePermissions = async () => {
    if (!editingStaff) return;
    setIsSavingEdit(true);
    try {
      const ok = await handlePatchStaff(
        editingStaff.id,
        {
          role: editRole,
          defaultBranchId: editBranchId || null,
          branchAccessMode: editBranchMode,
          permissionOverrides:
            Object.keys(editOverrides).length > 0 ? editOverrides : null,
        },
        `Updated access & permissions for ${editingStaff.fullName}.`
      );
      if (ok) setEditingStaff(null);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const toggleCustomPermission = (action: PermissionAction) => {
    const canonical = toCanonicalRoleSafe(editRole);
    const defaultGranted = ROLE_DEFAULT_PERMISSIONS[canonical]?.has(action) ?? false;
    const currentEffective =
      typeof editOverrides[action] === "boolean"
        ? editOverrides[action]
        : defaultGranted;
    const nextValue = !currentEffective;

    setEditOverrides((prev) => {
      const updated = { ...prev };
      if (nextValue === defaultGranted) {
        delete updated[action];
      } else {
        updated[action] = nextValue;
      }
      return updated;
    });
  };

  const filteredStaff = sortStaff(
    staff
      .filter((u) => {
        const canonical = u.canonicalRole ?? toCanonicalRoleSafe(u.role);
        const matchesRole = roleFilter === "ALL" || canonical === roleFilter;
        const q = searchQuery.trim().toLowerCase();
        const contact = formatStaffLoginIdentifier(u.email, u.phone);
        const matchesQuery =
          !q ||
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          contact.value.toLowerCase().includes(q);
        return matchesRole && matchesQuery;
      })
      .map((u) => ({
        ...u,
        name: u.fullName,
        role: u.canonicalRole ?? toCanonicalRoleSafe(u.role),
      })),
    staffSortKey
  );

  const getBranchLabel = (branchId: string | null, mode: BranchAccessMode) => {
    if (mode === "MULTI_BRANCH") return "All / Multi-Branch";
    const match = branches.find((b) => b.id === branchId);
    return match ? `${match.name} (${match.code})` : "Primary Branch (Locked)";
  };

  const copyCredentials = async () => {
    if (!issuedCred) return;
    const passLabel = issuedCred.isCustom ? "Initial Password" : "Temporary Password";
    const text = `StudySpace OS Login\nName: ${issuedCred.name}\n${issuedCred.identifierLabel}: ${issuedCred.identifierValue}\n${passLabel}: ${issuedCred.password}\nNote: You will be asked to set a new password at first login.`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCred(true);
    } catch {
      onNotify("Copy failed; please copy the password manually.", "warning");
    }
  };

  const permissionCategories = ["Operations", "Finance & Ledger", "Privacy & Governance"] as const;

  return (
    <div className="space-y-5">
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-fg">
            <Users className="w-4 h-4 text-accent" />
            <div>
              <h2 className="font-semibold text-sm">Staff Directory &amp; Access Control</h2>
              <p className="text-caption text-fg-3">
                Invite team members, assign branch locks, and toggle custom permissions.
              </p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void loadStaff()}>
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </Button>
        </div>
      )}

      {/* One-time credential banner */}
      {issuedCred && (
        <div
          role="status"
          className="p-4 rounded-control bg-ok-bg border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-caption"
        >
          <div className="space-y-1 min-w-0">
            <p className="font-semibold text-ok">
              One-Time Credentials Ready for {issuedCred.name}
            </p>
            <p className="text-fg break-all">
              {issuedCred.identifierLabel}:{" "}
              <strong className="font-mono">{issuedCred.identifierValue}</strong> |{" "}
              {issuedCred.isCustom ? "Initial Password" : "Temp Password"}:{" "}
              <strong className="font-mono">{issuedCred.password}</strong>
            </p>
            <p className="text-overline text-fg-2">
              {issuedCred.name} can sign in with this {issuedCred.identifierLabel.toLowerCase()} and will be prompted to change the password on first login.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button size="sm" onClick={() => void copyCredentials()}>
              {copiedCred ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCred ? "Copied" : "Copy"}</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setIssuedCred(null)}
              aria-label="Dismiss credentials banner"
              className="!min-h-9 !min-w-9 !text-ok hover:!bg-surface/40"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Invite Form: clean 2-row responsive grid so labels and inputs never truncate */}
      <form
        onSubmit={handleInvite}
        className="space-y-2.5 text-caption bg-surface p-4 rounded-card border border-line"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Staff full name"
            className="min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
          />
          <input
            type="text"
            value={emailOrPhone}
            onChange={(e) => setEmailOrPhone(e.target.value)}
            placeholder="Email or 10-digit mobile"
            className="min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
          />
          <div className="relative">
            <input
              type={showInitialPassword ? "text" : "password"}
              value={initialPassword}
              minLength={8}
              onChange={(e) => setInitialPassword(e.target.value)}
              placeholder="Initial password (optional)"
              aria-label="Initial password (optional)"
              className="w-full min-h-11 lg:min-h-10 pr-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={showInitialPassword ? "Hide initial password" : "Show initial password"}
              onClick={() => setShowInitialPassword((v) => !v)}
              className="!absolute !right-1 !top-1/2 !-translate-y-1/2 !w-9 !h-9 !min-h-9"
            >
              {showInitialPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
          <div className="lg:col-span-3">
            <SelectDropdown
              fullWidth
              aria-label="Staff role"
              value={role}
              onChange={(e) => {
                const nextRole = e.target.value as UserRole;
                setRole(nextRole);
                setInviteBranchMode(
                  nextRole === "LIBRARY_OWNER" ? "MULTI_BRANCH" : "LOCKED"
                );
              }}
            >
              <option value="FRONT_DESK_OPERATOR">Front-Desk Operator</option>
              <option value="LIBRARY_MANAGER">Library Manager</option>
              <option value="LIBRARY_OWNER">Library Owner</option>
            </SelectDropdown>
          </div>
          <div className="lg:col-span-4">
            <SelectDropdown
              fullWidth
              aria-label="Assigned branch"
              value={inviteBranchId}
              onChange={(e) => setInviteBranchId(e.target.value)}
            >
              <option value="">Default Branch</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </SelectDropdown>
          </div>
          <div className="lg:col-span-3">
            <SelectDropdown
              fullWidth
              aria-label="Branch switching access"
              value={role === "LIBRARY_OWNER" ? "MULTI_BRANCH" : inviteBranchMode}
              disabled={role === "LIBRARY_OWNER"}
              onChange={(e) => setInviteBranchMode(e.target.value as BranchAccessMode)}
            >
              <option value="LOCKED">Locked to Branch</option>
              <option value="MULTI_BRANCH">Can Switch Branches</option>
            </SelectDropdown>
          </div>
          <div className="sm:col-span-2 lg:col-span-2">
            <Button
              type="submit"
              disabled={isInviting}
              className="w-full whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span>{isInviting ? "Inviting..." : "Invite Staff"}</span>
            </Button>
          </div>
        </div>
      </form>

      {/* Filter, Search & Sort Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <SearchBar
            variant="minimal"
            size="sm"
            minimalLabel="Search staff"
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search staff by name or email..."
          />
          <SelectDropdown
            variant="compact"
            aria-label="Filter staff by role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
          >
            <option value="ALL">All Roles</option>
            <option value="LIBRARY_OWNER">Library Owners</option>
            <option value="LIBRARY_MANAGER">Library Managers</option>
            <option value="FRONT_DESK_OPERATOR">Front-Desk Operators</option>
          </SelectDropdown>
        </div>

        <SortControl
          value={staffSortKey}
          defaultValue={staffDefaultKey}
          onChange={setStaffSortKey}
          onReset={resetStaffSort}
          options={[
            { key: "default", label: "Role, then name", description: "Owner, Manager, Front desk" },
            { key: "last_active", label: "Last active" },
          ]}
        />
      </div>

      {error ? (
        <div
          role="alert"
          className="p-3 rounded-control bg-warn-tint border border-line flex items-center gap-2 text-caption text-warn"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : loading ? (
        <div className="space-y-2 animate-pulse">
          <div className="h-12 bg-sunken rounded-control" />
          <div className="h-12 bg-sunken rounded-control" />
        </div>
      ) : filteredStaff.length === 0 ? (
        <div className="py-8 text-center text-caption text-fg-3">
          No staff accounts matching your search criteria.
        </div>
      ) : (
        <Section variant="bleed">
          {/* Mobile & Tablet 2-Row Staff Cards */}
          <div className="lg:hidden divide-y divide-line px-4">
            {filteredStaff.map((member) => {
              const overrideCount = Object.keys(member.permissionOverrides ?? {}).length;
              return (
                <div key={member.id} className="py-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-fg truncate">
                        {member.fullName}
                      </p>
                      <p className="text-caption text-fg-3 truncate mt-0.5">
                        {formatStaffLoginIdentifier(member.email, member.phone).value}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge variant={member.status === "ACTIVE" ? "active" : "neutral"}>
                        {member.status}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-caption">
                    <span className="text-fg-2 font-medium">
                      {CANONICAL_ROLE_META[member.canonicalRole]?.shortLabel || member.role} |{" "}
                      {getBranchLabel(member.defaultBranchId, member.branchAccessMode)}
                      {overrideCount > 0 ? ` | ${overrideCount} custom` : ""}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button variant="secondary" size="sm" onClick={() => openManageModal(member)}>
                        <SlidersHorizontal className="w-3.5 h-3.5 text-accent" />
                        <span>Access</span>
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          void handlePatchStaff(
                            member.id,
                            { revokeSessions: true },
                            "Active sessions revoked."
                          )
                        }
                        className="text-warn"
                      >
                        Revoke
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Open-Canvas Table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left text-caption">
              <thead className="sticky top-0 z-10 bg-page">
                <tr className="h-10 border-b border-line text-fg-3 text-overline uppercase tracking-wider">
                  <th className="py-2 px-4">Staff Member</th>
                  <th className="py-2 px-4">Role</th>
                  <th className="py-2 px-4">Branch Scope</th>
                  <th className="py-2 px-4">Status</th>
                  <th className="py-2 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredStaff.map((member) => {
                  const overrideCount = Object.keys(
                    member.permissionOverrides ?? {}
                  ).length;
                  const branchLabel = getBranchLabel(
                    member.defaultBranchId,
                    member.branchAccessMode
                  );
                  return (
                    <tr
                      key={member.id}
                      className="h-[52px] hover:bg-sunken transition-colors"
                    >
                      <td className="py-2 px-4 max-w-[240px]">
                        <p className="font-semibold text-fg truncate">
                          {member.fullName}
                        </p>
                        <p className="text-overline text-fg-3 truncate">
                          {formatStaffLoginIdentifier(member.email, member.phone).value}
                        </p>
                      </td>
                      <td className="py-2 px-4 whitespace-nowrap">
                        <span className="font-medium text-fg">
                          {CANONICAL_ROLE_META[member.canonicalRole]?.shortLabel ||
                            CANONICAL_ROLE_META[member.canonicalRole]?.label ||
                            member.role}
                        </span>
                        {overrideCount > 0 && (
                          <span className="ml-2 px-1.5 py-0.5 rounded-tag bg-accent-soft text-accent text-overline font-semibold">
                            +{overrideCount} custom
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-4 text-fg-2 max-w-[220px]" title={branchLabel}>
                        <span className="inline-flex items-center gap-1.5 max-w-full">
                          {member.branchAccessMode === "MULTI_BRANCH" ? (
                            <GitBranch className="w-3.5 h-3.5 text-accent shrink-0" />
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-fg-3 shrink-0" />
                          )}
                          <span className="truncate">{branchLabel}</span>
                        </span>
                      </td>
                      <td className="py-2 px-4 whitespace-nowrap">
                        <Badge variant={member.status === "ACTIVE" ? "active" : "neutral"}>
                          {member.status}
                        </Badge>
                      </td>
                      <td className="py-2 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openManageModal(member)}
                            className="whitespace-nowrap"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5 text-accent shrink-0" />
                            <span>Manage Access</span>
                          </Button>
                          <Dropdown<"revoke" | "toggle_status">
                            triggerVariant="ghost"
                            size="sm"
                            triggerIcon={MoreHorizontal}
                            triggerLabel=""
                            ariaLabel={`More actions for ${member.fullName}`}
                            menuAlign="right"
                            menuWidthClassName="w-48"
                            options={[
                              {
                                value: "revoke",
                                label: "Revoke sessions",
                              },
                              {
                                value: "toggle_status",
                                label:
                                  member.status === "ACTIVE"
                                    ? "Deactivate"
                                    : "Reactivate",
                              },
                            ]}
                            onChange={(action) => {
                              if (action === "revoke") {
                                void handlePatchStaff(
                                  member.id,
                                  { revokeSessions: true },
                                  "Active sessions revoked."
                                );
                              } else {
                                void handlePatchStaff(member.id, {
                                  status:
                                    member.status === "ACTIVE"
                                      ? "INACTIVE"
                                      : "ACTIVE",
                                });
                              }
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {/* Manage Access, Branch Lock & Custom Permission Overrides Drawer */}
      <Drawer
        isOpen={Boolean(editingStaff)}
        onClose={() => setEditingStaff(null)}
        title={editingStaff ? `Manage Access: ${editingStaff.fullName}` : "Manage Access"}
        subtitle={
          editingStaff
            ? formatStaffLoginIdentifier(editingStaff.email, editingStaff.phone).value
            : undefined
        }
        width="max-w-[560px]"
      >
        {editingStaff && (
          <div className="space-y-5 text-caption">
              {/* Role & Branch Scope Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-fg-2 mb-1">
                    Baseline Role
                  </label>
                  <SelectDropdown
                    fullWidth
                    aria-label="Edit staff role"
                    value={editRole}
                    onChange={(e) => {
                      const next = e.target.value as UserRole;
                      setEditRole(next);
                      if (toCanonicalRoleSafe(next) === "LIBRARY_OWNER") {
                        setEditBranchMode("MULTI_BRANCH");
                      }
                    }}
                  >
                    <option value="FRONT_DESK_OPERATOR">Front-Desk Operator</option>
                    <option value="LIBRARY_MANAGER">Library Manager</option>
                    <option value="LIBRARY_OWNER">Library Owner</option>
                  </SelectDropdown>
                </div>
                <div>
                  <label className="block font-semibold text-fg-2 mb-1">
                    Assigned Branch
                  </label>
                  <SelectDropdown
                    fullWidth
                    aria-label="Edit assigned branch"
                    value={editBranchId}
                    onChange={(e) => setEditBranchId(e.target.value)}
                  >
                    <option value="">Default Branch</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </SelectDropdown>
                </div>
                <div>
                  <label className="block font-semibold text-fg-2 mb-1">
                    Branch Access Policy
                  </label>
                  <SelectDropdown
                    fullWidth
                    aria-label="Edit branch access policy"
                    value={
                      toCanonicalRoleSafe(editRole) === "LIBRARY_OWNER"
                        ? "MULTI_BRANCH"
                        : editBranchMode
                    }
                    disabled={toCanonicalRoleSafe(editRole) === "LIBRARY_OWNER"}
                    onChange={(e) =>
                      setEditBranchMode(e.target.value as BranchAccessMode)
                    }
                  >
                    <option value="LOCKED">Locked to Assigned Branch</option>
                    <option value="MULTI_BRANCH">Allow Branch Switching</option>
                  </SelectDropdown>
                </div>
              </div>

              {/* Per-User Toggleable Permission Overrides */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-semibold text-sm text-fg">
                      Custom Permission Toggles
                    </h4>
                    <p className="text-caption text-fg-3">
                      Grant or restrict specific capabilities on top of the baseline role.
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => setEditOverrides({})}>
                    Reset to Role Defaults
                  </Button>
                </div>

                {permissionCategories.map((category) => {
                  const defs = PERMISSION_CATALOG.filter(
                    (d) => d.category === category && d.action !== "TENANT_MANAGE"
                  );
                  return (
                    <div
                      key={category}
                      className="rounded-control border border-line overflow-hidden"
                    >
                      <div className="px-3.5 py-2 bg-sunken border-b border-line font-semibold text-overline uppercase tracking-wider text-fg-3">
                        {category}
                      </div>
                      <div className="divide-y divide-line">
                        {defs.map((def) => {
                          const canonical = toCanonicalRoleSafe(editRole);
                          const effective = resolveEffectivePermissions(
                            canonical,
                            editOverrides
                          ).includes(def.action);
                          const isCustom = typeof editOverrides[def.action] === "boolean";
                          return (
                            <label
                              key={def.action}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-sunken transition-colors"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-fg">
                                    {def.label}
                                  </span>
                                  {isCustom && (
                                    <span className="px-1.5 py-0.5 rounded-tag bg-accent-soft text-accent text-overline font-semibold">
                                      Custom
                                    </span>
                                  )}
                                </div>
                                <p className="text-overline text-fg-3">
                                  {def.description}
                                </p>
                              </div>
                              <input
                                type="checkbox"
                                checked={effective}
                                onChange={() => toggleCustomPermission(def.action)}
                                className="w-5 h-5 accent-accent rounded-tag shrink-0 cursor-pointer"
                              />
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Password Reset Quick Action */}
              <div className="p-3.5 rounded-control bg-sunken border border-line flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-fg">
                    Password &amp; Session Security
                  </p>
                  <p className="text-overline text-fg-3">
                    Generates a fresh one-time password and signs out existing devices.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  onClick={() =>
                    void handlePatchStaff(
                      editingStaff.id,
                      { resetPassword: true },
                      `Password reset and sessions rotated for ${editingStaff.fullName}.`
                    )
                  }
                >
                  <KeyRound className="w-3.5 h-3.5 text-accent" />
                  <span>Reset Temp Password</span>
                </Button>
              </div>

            <div className="pt-4 border-t border-line flex items-center justify-end gap-2.5">
              <Button variant="secondary" onClick={() => setEditingStaff(null)}>
                Cancel
              </Button>
              <Button disabled={isSavingEdit} onClick={() => void handleSavePermissions()}>
                {isSavingEdit ? "Saving..." : "Save Access Policy"}
              </Button>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
