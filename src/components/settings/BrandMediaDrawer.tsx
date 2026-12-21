"use client";

import React, { useEffect, useState } from "react";
import { Building2, Save } from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import { Button } from "@/components/ui/Button";
import { DriveMediaInput } from "@/components/ui/DriveMediaInput";
import { normalizePublicImageUrl } from "@/lib/domain/public-branch-catalog";

interface BrandMediaDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  canModifyLibraryBrand: boolean;
  libraryName: string;
  receiptPrefix: string;
  branchName: string;
  userName: string;
  userInitials: string;
  roleLabel: string;
  initialBannerUrl?: string;
  initialLogoUrl?: string;
  initialAvatarUrl?: string | null;
  onSave: (payload: {
    bannerUrl?: string;
    logoUrl?: string;
    avatarUrl: string;
  }) => Promise<boolean>;
}

export function BrandMediaDrawer({
  isOpen,
  onClose,
  canModifyLibraryBrand,
  libraryName,
  receiptPrefix,
  branchName,
  userName,
  userInitials,
  roleLabel,
  initialBannerUrl = "",
  initialLogoUrl = "",
  initialAvatarUrl = "",
  onSave,
}: BrandMediaDrawerProps) {
  const [bannerUrl, setBannerUrl] = useState(initialBannerUrl);
  const [logoUrl, setLogoUrl] = useState(initialLogoUrl);
  const [avatarUrl, setAvatarUrl] = useState(initialAvatarUrl || "");
  const [failedPreview, setFailedPreview] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setBannerUrl(initialBannerUrl || "");
      setLogoUrl(initialLogoUrl || "");
      setAvatarUrl(initialAvatarUrl || "");
      setFailedPreview({});
      setErrorMsg(null);
    }
  }, [isOpen, initialBannerUrl, initialLogoUrl, initialAvatarUrl]);

  const previewBanner = normalizePublicImageUrl(bannerUrl);
  const previewLogo = normalizePublicImageUrl(logoUrl);
  const previewAvatar = normalizePublicImageUrl(avatarUrl);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    let nextBanner = "";
    let nextLogo = "";
    let nextAvatar = "";

    if (canModifyLibraryBrand) {
      if (bannerUrl.trim()) {
        nextBanner = normalizePublicImageUrl(bannerUrl);
        if (!nextBanner) {
          setErrorMsg(
            "Invalid Library Banner URL. Paste a Google Drive file share link or direct HTTPS image link."
          );
          return;
        }
      }
      if (logoUrl.trim()) {
        nextLogo = normalizePublicImageUrl(logoUrl);
        if (!nextLogo) {
          setErrorMsg(
            "Invalid Library Logo URL. Paste a Google Drive file share link or direct HTTPS image link."
          );
          return;
        }
      }
    }

    if (avatarUrl.trim()) {
      nextAvatar = normalizePublicImageUrl(avatarUrl);
      if (!nextAvatar) {
        setErrorMsg(
          "Invalid Profile Picture URL. Paste a Google Drive file share link or direct HTTPS image link."
        );
        return;
      }
    }

    setIsSaving(true);
    try {
      const ok = await onSave({
        ...(canModifyLibraryBrand
          ? { bannerUrl: nextBanner, logoUrl: nextLogo }
          : {}),
        avatarUrl: nextAvatar,
      });
      if (ok) {
        onClose();
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Library & Profile Media"
      subtitle="Add via Google Drive or direct HTTPS image link"
      width="max-w-[540px]"
    >
      <form onSubmit={handleSubmit} className="space-y-5 text-caption">
        {/* Live Preview Matching Settings Card */}
        <div className="rounded-card border border-line overflow-hidden bg-surface">
          <div className="relative h-28 bg-night px-4 pt-4 flex items-start justify-between overflow-hidden">
            {previewBanner && !failedPreview[previewBanner] && (
              <>
                <img
                  src={previewBanner}
                  alt={`${libraryName} banner preview`}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedPreview((prev) => ({ ...prev, [previewBanner]: true }))
                  }
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-b from-night/70 via-night/75 to-night/90"
                />
              </>
            )}
            <div className="relative z-10 min-w-0 pr-3">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-tag bg-white/15 text-overline font-mono font-semibold text-lamp">
                {receiptPrefix}
              </span>
              <p className="mt-1.5 text-sm font-semibold text-white truncate">
                {libraryName}
              </p>
              <p className="text-overline text-white/80 truncate">{branchName}</p>
            </div>
            <div className="relative z-10 w-10 h-10 rounded-control bg-white/15 border border-white/20 flex items-center justify-center text-white overflow-hidden shrink-0">
              {previewLogo && !failedPreview[previewLogo] ? (
                <img
                  src={previewLogo}
                  alt={`${libraryName} logo preview`}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedPreview((prev) => ({ ...prev, [previewLogo]: true }))
                  }
                  className="w-full h-full object-cover"
                />
              ) : (
                <Building2 className="w-4 h-4" />
              )}
            </div>
          </div>

          <div className="px-4 py-3 flex items-center gap-3 bg-surface border-t border-line">
            <div className="w-11 h-11 rounded-full bg-sunken text-fg-2 font-semibold text-sm flex items-center justify-center overflow-hidden shrink-0">
              {previewAvatar && !failedPreview[previewAvatar] ? (
                <img
                  src={previewAvatar}
                  alt={`${userName} avatar preview`}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedPreview((prev) => ({ ...prev, [previewAvatar]: true }))
                  }
                  className="w-full h-full object-cover"
                />
              ) : (
                userInitials
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-fg truncate">{userName}</p>
              <p className="text-caption text-fg-3 truncate">{roleLabel}</p>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-control border border-bad/30 bg-bad-bg px-3 py-2 text-caption text-bad"
          >
            {errorMsg}
          </div>
        )}

        {canModifyLibraryBrand && (
          <div className="space-y-4">
            <DriveMediaInput
              id="brand-banner-url"
              label="Library Banner (Google Drive or image link)"
              value={bannerUrl}
              onChange={(next) => {
                setBannerUrl(next);
                setFailedPreview({});
                setErrorMsg(null);
              }}
              previewShape="banner"
            />

            <DriveMediaInput
              id="brand-logo-url"
              label="Library Logo (Google Drive or image link)"
              value={logoUrl}
              onChange={(next) => {
                setLogoUrl(next);
                setFailedPreview({});
                setErrorMsg(null);
              }}
              previewShape="square"
            />
          </div>
        )}

        <div className={canModifyLibraryBrand ? "pt-2 border-t border-line" : ""}>
          <DriveMediaInput
            id="brand-avatar-url"
            label="Your Profile Picture (Google Drive or image link)"
            value={avatarUrl}
            onChange={(next) => {
              setAvatarUrl(next);
              setFailedPreview({});
              setErrorMsg(null);
            }}
            previewShape="circle"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-line">
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSaving}>
            <Save className="w-4 h-4" />
            <span>{isSaving ? "Saving..." : "Save Media"}</span>
          </Button>
        </div>
      </form>
    </Drawer>
  );
}
