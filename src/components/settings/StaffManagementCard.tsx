"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Users, UserPlus, ShieldOff, RefreshCw, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import type { UserRole } from "@/types";

interface StaffItem {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: "ACTIVE" | "INACTIVE";
}

export function StaffManagementCard({
  tenantId,
  userRole,
  onNotify,
}: {
  tenantId: string;
  userRole: string;
  onNotify: (msg: string, type: "success" | "error" | "info" | "warning") => void;
}) {
  const [staff, setStaff] = useState<StaffItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [emailOrPhone, setEmailOrPhone] = useState("");
  const [role, setRole] = useState<UserRole>("FRONT_DESK_OPERATOR");
  const [isInviting, setIsInviting] = useState(false);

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
      const data = (await res.json()) as { staff?: StaffItem[]; error?: string };
      if (!res.ok) {
        setError(data.error || "Unable to load staff accounts.");
        setStaff([]);
        return;
      }
      setStaff(data.staff ?? []);
    } catch {
      setError("Network error while loading staff accounts.");
    } finally {
      setLoading(false);
    }
  }, [tenantId, userRole]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadStaff();
    });
    return () => {
      active = false;
    };
  }, [loadStaff]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !emailOrPhone.trim()) {
      onNotify("Enter staff name and email or mobile number.", "warning");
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
          role,
        }),
      });
      const data = (await res.json()) as { error?: string; success?: boolean };
      if (!res.ok || !data.success) {
        onNotify(data.error || "Failed to invite staff.", "error");
        return;
      }
      onNotify(`Invited ${fullName.trim()} successfully.`, "success");
      setFullName("");
      setEmailOrPhone("");
      await loadStaff();
    } catch {
      onNotify("Network error while inviting staff.", "error");
    } finally {
      setIsInviting(false);
    }
  };

  const handleUpdateStaff = async (
    userId: string,
    payload: { status?: "ACTIVE" | "INACTIVE"; revokeSessions?: boolean }
  ) => {
    try {
      const res = await fetch("/api/staff", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": tenantId,
          "x-user-role": userRole,
        },
        body: JSON.stringify({ userId, ...payload }),
      });
      const data = (await res.json()) as { error?: string; success?: boolean };
      if (!res.ok || !data.success) {
        onNotify(data.error || "Action failed.", "error");
        return;
      }
      onNotify(
        payload.revokeSessions
          ? "Active sessions revoked."
          : "Staff access updated.",
        "success"
      );
      await loadStaff();
    } catch {
      onNotify("Network error while updating staff.", "error");
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-[#0D2137]">
          <Users className="w-4 h-4 text-[#00A896]" />
          <h2 className="font-bold text-sm">Staff Accounts &amp; Session Control</h2>
        </div>
        <button
          type="button"
          onClick={() => void loadStaff()}
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      <form
        onSubmit={handleInvite}
        className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200"
      >
        <input
          type="text"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Staff full name"
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-hidden focus:border-[#00A896]"
        />
        <input
          type="text"
          value={emailOrPhone}
          onChange={(e) => setEmailOrPhone(e.target.value)}
          placeholder="Email or 10-digit mobile"
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-hidden focus:border-[#00A896]"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as UserRole)}
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-hidden focus:border-[#00A896]"
        >
          <option value="FRONT_DESK_OPERATOR">Front Desk Operator</option>
          <option value="LIBRARY_MANAGER">Library Manager</option>
          <option value="LIBRARY_OWNER">Library Owner</option>
        </select>
        <button
          type="submit"
          disabled={isInviting}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#00A896] hover:bg-[#008f80] disabled:opacity-60 text-white font-semibold cursor-pointer"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>{isInviting ? "Inviting..." : "Invite Staff"}</span>
        </button>
      </form>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-center gap-2 text-xs text-red-700">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <p className="text-xs text-slate-500">Loading staff directory...</p>
      ) : staff.length === 0 ? (
        <p className="text-xs text-slate-500">No staff accounts found for this tenant.</p>
      ) : (
        <>
          {/* Mobile & Tablet Staff Cards */}
          <div className="lg:hidden divide-y divide-[#F1F5F9]">
            {staff.map((u) => (
              <div key={u.id} className="py-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[#0D2137] truncate">{u.fullName}</div>
                    <div className="text-xs font-mono text-slate-500 truncate">{u.email}</div>
                    <div className="text-[11px] font-mono text-slate-600 mt-0.5">{u.role}</div>
                  </div>
                  <Badge variant={u.status === "ACTIVE" ? "active" : "overdue"}>
                    {u.status}
                  </Badge>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleUpdateStaff(u.id, { revokeSessions: true })}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    <ShieldOff className="w-3.5 h-3.5" />
                    <span>Revoke Sessions</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleUpdateStaff(u.id, {
                        status: u.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
                      })
                    }
                    className="flex-1 min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                  >
                    {u.status === "ACTIVE" ? "Revoke Access" : "Restore"}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-400 text-[11px] uppercase tracking-wider">
                <th className="py-2 px-3">Name</th>
                <th className="py-2 px-3">Login ID</th>
                <th className="py-2 px-3">Role</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {staff.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 px-3 font-semibold text-[#0D2137]">{u.fullName}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-600">{u.email}</td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">{u.role}</td>
                  <td className="py-2.5 px-3">
                    <Badge variant={u.status === "ACTIVE" ? "active" : "overdue"}>
                      {u.status}
                    </Badge>
                  </td>
                  <td className="py-2.5 px-3 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => void handleUpdateStaff(u.id, { revokeSessions: true })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] font-semibold cursor-pointer"
                    >
                      <ShieldOff className="w-3 h-3" />
                      <span>Revoke Sessions</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdateStaff(u.id, {
                          status: u.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
                        })
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer"
                    >
                      {u.status === "ACTIVE" ? "Revoke Access" : "Restore"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </>
      )}
    </div>
  );
}
