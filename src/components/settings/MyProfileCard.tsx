"use client";

import React, { useEffect, useState } from "react";
import { User, KeyRound, LogOut, Save, ShieldCheck, Building2 } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { Section } from "@/components/ui/Section";
import { CANONICAL_ROLE_META } from "@/lib/auth/permissions";

export function MyProfileCard() {
  const {
    sessionUser,
    currentRole,
    branches,
    refreshSessionUser,
    logout,
    showToast,
  } = useStudySpace();

  const [fullName, setFullName] = useState(sessionUser?.fullName || "");
  const [email, setEmail] = useState("");
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          user?: { fullName?: string; email?: string };
        };
      })
      .then((data) => {
        if (!active || !data?.user) return;
        if (data.user.fullName) setFullName(data.user.fullName);
        if (data.user.email) setEmail(data.user.email);
      })
      .catch(() => {
        // Ignore if unauthenticated in standalone test render
      });
    return () => {
      active = false;
    };
  }, []);

  const displayName = fullName || sessionUser?.fullName || "StudySpace User";
  const initials =
    displayName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] ?? "")
      .join("")
      .toUpperCase() || "SU";

  const canonicalRole = sessionUser?.canonicalRole ?? "LIBRARY_OWNER";
  const roleLabel = CANONICAL_ROLE_META[canonicalRole]?.label || currentRole;
  const branchLabel =
    canonicalRole === "PLATFORM_ADMIN"
      ? "SaaS Platform"
      : sessionUser?.branchAccessMode === "LOCKED" && sessionUser.defaultBranchId
      ? branches.find((b) => b.id === sessionUser.defaultBranchId)?.name ||
        sessionUser.defaultBranchId
      : "All branches";

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      showToast("Display name must be at least 2 characters.", "warning");
      return;
    }
    setIsSavingProfile(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: fullName.trim() }),
      });
      const data = (await res.json()) as { error?: string; success?: boolean };
      if (!res.ok || !data.success) {
        showToast(data.error || "Unable to update profile.", "error");
        return;
      }
      await refreshSessionUser();
      showToast("Profile updated.", "success");
    } catch {
      showToast("Network error while updating profile.", "error");
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      showToast("Enter your current password.", "warning");
      return;
    }
    if (newPassword.length < 8) {
      showToast("New password must be at least 8 characters.", "warning");
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast("New passwords do not match.", "warning");
      return;
    }

    setIsChangingPassword(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as { error?: string; success?: boolean };
      if (!res.ok || !data.success) {
        showToast(data.error || "Unable to change password.", "error");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      showToast("Password updated successfully.", "success");
    } catch {
      showToast("Network error while changing password.", "error");
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Identity Overview (Avatar Placeholder, No Upload) */}
      <Section variant="card" className="space-y-4">
        <div className="flex items-center gap-4">
          <div
            aria-hidden="true"
            className="w-14 h-14 rounded-full bg-[#E6F7F5] dark:bg-teal-950/60 text-[#007A6E] dark:text-teal-200 font-bold text-lg flex items-center justify-center shrink-0"
          >
            {initials}
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#0D2137] dark:text-white truncate">
              {displayName}
            </h2>
            {email && (
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {email}
              </p>
            )}
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-medium">
                <ShieldCheck className="w-3 h-3 text-[#00A896]" />
                {roleLabel}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-medium">
                <Building2 className="w-3 h-3 text-slate-500" />
                {branchLabel}
              </span>
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-3 pt-2 border-t border-[#F1F5F9] dark:border-slate-800 text-xs">
          <div className="flex items-center gap-2 text-[#0D2137] dark:text-white font-semibold">
            <User className="w-4 h-4 text-[#00A896]" />
            <span>Profile Details</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="profile-full-name"
                className="block font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Display Name
              </label>
              <input
                id="profile-full-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your name"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base sm:text-xs focus:outline-hidden focus:border-[#00A896]"
              />
            </div>
            <div>
              <label
                htmlFor="profile-email"
                className="block font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Staff Email
              </label>
              <input
                id="profile-email"
                type="email"
                value={email || "Signed-in session"}
                readOnly
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-500 text-base sm:text-xs"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSavingProfile}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-60 text-white font-semibold cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{isSavingProfile ? "Saving..." : "Save Profile"}</span>
            </button>
          </div>
        </form>
      </Section>

      {/* Password Change */}
      <Section variant="card">
        <form onSubmit={handleChangePassword} className="space-y-3 text-xs">
          <div className="flex items-center gap-2 text-[#0D2137] dark:text-white font-semibold">
            <KeyRound className="w-4 h-4 text-[#00A896]" />
            <span>Change Password</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="profile-current-pw"
                className="block font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Current Password
              </label>
              <input
                id="profile-current-pw"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base sm:text-xs focus:outline-hidden focus:border-[#00A896]"
              />
            </div>
            <div>
              <label
                htmlFor="profile-new-pw"
                className="block font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                New Password
              </label>
              <input
                id="profile-new-pw"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 characters"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base sm:text-xs focus:outline-hidden focus:border-[#00A896]"
              />
            </div>
            <div>
              <label
                htmlFor="profile-confirm-pw"
                className="block font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Confirm New Password
              </label>
              <input
                id="profile-confirm-pw"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base sm:text-xs focus:outline-hidden focus:border-[#00A896]"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => void logout()}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 font-semibold cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
            <button
              type="submit"
              disabled={isChangingPassword}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#00A896] text-[#0D2137] dark:text-white font-semibold cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-[#00A896]" />
              <span>{isChangingPassword ? "Updating..." : "Update Password"}</span>
            </button>
          </div>
        </form>
      </Section>
    </div>
  );
}
