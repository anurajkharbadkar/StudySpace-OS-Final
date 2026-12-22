"use client";

import React, { useEffect, useState } from "react";
import { User, KeyRound, LogOut, Save, ShieldCheck, Building2, Camera } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { Section } from "@/components/ui/Section";
import { Button } from "@/components/ui/Button";
import { DriveMediaDialog } from "@/components/ui/DriveMediaInput";
import { CANONICAL_ROLE_META } from "@/lib/auth/permissions";
import { normalizePublicImageUrl } from "@/lib/domain/public-branch-catalog";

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
  const [avatarUrl, setAvatarUrl] = useState(sessionUser?.avatarUrl || "");
  const [avatarPreviewError, setAvatarPreviewError] = useState(false);
  const [avatarDialogOpen, setAvatarDialogOpen] = useState(false);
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
          user?: { fullName?: string; email?: string; avatarUrl?: string | null };
        };
      })
      .then((data) => {
        if (!active || !data?.user) return;
        if (data.user.fullName) setFullName(data.user.fullName);
        if (data.user.email) setEmail(data.user.email);
        if (typeof data.user.avatarUrl === "string") {
          setAvatarUrl(data.user.avatarUrl);
          setAvatarPreviewError(false);
        }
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

  const resolvedAvatarUrl =
    normalizePublicImageUrl(avatarUrl) ||
    normalizePublicImageUrl(sessionUser?.avatarUrl || "");

  const handleApplyAvatar = async (next: string) => {
    setAvatarUrl(next);
    setAvatarPreviewError(false);
    if (fullName.trim().length < 2) return;
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: fullName.trim(), avatarUrl: next }),
      });
      if (res.ok) {
        await refreshSessionUser();
        showToast(
          next ? "Profile picture updated." : "Profile picture removed.",
          "success"
        );
      }
    } catch {
      // Ignore offline/unauthenticated standalone render; Save Profile retains draft
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      showToast("Display name must be at least 2 characters.", "warning");
      return;
    }
    let nextAvatarUrl = "";
    if (avatarUrl.trim()) {
      nextAvatarUrl = normalizePublicImageUrl(avatarUrl);
      if (!nextAvatarUrl) {
        showToast(
          "Invalid profile photo link. Paste a Google Drive file share link or direct HTTPS image URL.",
          "warning"
        );
        return;
      }
    }
    setIsSavingProfile(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          avatarUrl: nextAvatarUrl,
        }),
      });
      const data = (await res.json()) as { error?: string; success?: boolean };
      if (!res.ok || !data.success) {
        showToast(data.error || "Unable to update profile.", "error");
        return;
      }
      setAvatarUrl(nextAvatarUrl);
      setAvatarPreviewError(false);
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
      {/* Identity Overview */}
      <Section variant="card" className="space-y-4">
        <div className="flex items-center gap-4">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setAvatarDialogOpen(true)}
            aria-label="Edit profile picture"
            className="group relative !w-16 !h-16 !min-h-0 !p-0 !rounded-full bg-sunken border border-line hover:!bg-sunken shrink-0 overflow-visible"
          >
            <span className="w-full h-full rounded-full overflow-hidden flex items-center justify-center text-fg-2 font-semibold text-lg">
              {resolvedAvatarUrl && !avatarPreviewError ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={resolvedAvatarUrl}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarPreviewError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                initials
              )}
            </span>
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-accent text-on-accent border-2 border-surface flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform"
            >
              <Camera className="w-3 h-3" strokeWidth={2} />
            </span>
          </Button>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-fg truncate">
              {displayName}
            </h2>
            {email && (
              <p className="text-caption text-fg-3 truncate">
                {email}
              </p>
            )}
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-overline text-fg-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sunken font-medium">
                <ShieldCheck className="w-3 h-3 text-accent" />
                {roleLabel}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sunken font-medium">
                <Building2 className="w-3 h-3 text-fg-3" />
                {branchLabel}
              </span>
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-3 pt-2 border-t border-line text-caption">
          <div className="flex items-center gap-2 text-fg font-semibold">
            <User className="w-4 h-4 text-accent" />
            <span>Profile Details</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="profile-full-name"
                className="block font-semibold text-fg-2 mb-1"
              >
                Display Name
              </label>
              <input
                id="profile-full-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your name"
                className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label
                htmlFor="profile-email"
                className="block font-semibold text-fg-2 mb-1"
              >
                Staff Email
              </label>
              <input
                id="profile-email"
                type="email"
                value={email || "Signed-in session"}
                readOnly
                className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line bg-sunken text-fg-3 text-base lg:text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={isSavingProfile}>
              <Save className="w-4 h-4" />
              <span>{isSavingProfile ? "Saving..." : "Save Profile"}</span>
            </Button>
          </div>
        </form>
      </Section>

      {/* Password Change */}
      <Section variant="card">
        <form onSubmit={handleChangePassword} className="space-y-3 text-caption">
          <div className="flex items-center gap-2 text-fg font-semibold">
            <KeyRound className="w-4 h-4 text-accent" />
            <span>Change Password</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="profile-current-pw"
                className="block font-semibold text-fg-2 mb-1"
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
                className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label
                htmlFor="profile-new-pw"
                className="block font-semibold text-fg-2 mb-1"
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
                className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label
                htmlFor="profile-confirm-pw"
                className="block font-semibold text-fg-2 mb-1"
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
                className="w-full min-h-11 lg:min-h-10 px-3 py-2 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 pt-1">
            <Button
              variant="danger"
              onClick={() => void logout()}
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </Button>
            <Button type="submit" variant="secondary" disabled={isChangingPassword}>
              <KeyRound className="w-4 h-4 text-accent" />
              <span>{isChangingPassword ? "Updating..." : "Update Password"}</span>
            </Button>
          </div>
        </form>
      </Section>
      <DriveMediaDialog
        open={avatarDialogOpen}
        onClose={() => setAvatarDialogOpen(false)}
        title="Profile Picture"
        value={avatarUrl}
        previewShape="circle"
        inputId="profile-avatar-dialog-url"
        onApply={(next) => void handleApplyAvatar(next)}
      />
    </div>
  );
}
