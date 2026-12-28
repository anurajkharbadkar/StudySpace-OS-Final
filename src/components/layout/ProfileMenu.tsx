"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  Check,
  Command,
  Copy,
  ExternalLink,
  HelpCircle,
  LogOut,
  Monitor,
  Moon,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  UserCog,
} from "lucide-react";
import type { StudySpaceContextType } from "@/context/StudySpaceContext";
import { useTheme, type ThemePreference } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import type { SupportedLocale } from "@/lib/i18n/translations";
import {
  CANONICAL_ROLE_META,
  hasPermission,
  toCanonicalRoleSafe,
} from "@/lib/auth/permissions";
import { normalizePublicImageUrl } from "@/lib/domain/public-branch-catalog";
import { getSaasPlanByTier } from "@/lib/domain/subscription-plans";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import type { Tenant, UserRole } from "@/types";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export interface ProfileMenuProps {
  sessionUser: StudySpaceContextType["sessionUser"];
  currentRole: UserRole;
  branchScopeLabel: string;
  publicBranchSlug?: string;
  subscriptionTier?: Tenant["subscriptionPlan"];
  isLoading: boolean;
  isPlatformAdmin: boolean;
  onOpenCommandPalette?: () => void;
  onOpenHelp?: () => void;
  onNotify?: (message: string, type?: "success" | "error" | "warning" | "info") => void;
  onLogout: () => Promise<void> | void;
}

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "Auto", icon: Monitor },
];

const LANGUAGE_OPTIONS: Array<{
  code: SupportedLocale;
  shortLabel: string;
  fullLabel: string;
}> = [
  { code: "en", shortLabel: "EN", fullLabel: "English" },
  { code: "mr", shortLabel: "मरा", fullLabel: "मराठी" },
  { code: "hi", shortLabel: "हि", fullLabel: "हिन्दी" },
];

function deriveUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SD";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

/**
 * Top-right operator avatar trigger + portaled account menu holding identity,
 * workspace shortcuts, Quick Jump, Theme/Language preferences, Help, and Sign out.
 */
export function ProfileMenu({
  sessionUser,
  currentRole,
  branchScopeLabel,
  publicBranchSlug,
  subscriptionTier,
  isLoading,
  isPlatformAdmin,
  onOpenCommandPalette,
  onOpenHelp,
  onNotify,
  onLogout,
}: ProfileMenuProps) {
  const { theme, setTheme } = useTheme();
  const { locale, setLocale } = useLanguage();

  const [open, setOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<"public" | "student" | null>(null);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties | null>(null);

  const effectiveCanonicalRole =
    sessionUser?.canonicalRole ?? toCanonicalRoleSafe(currentRole);
  const canModifySettings =
    !isPlatformAdmin &&
    hasPermission(
      effectiveCanonicalRole,
      "SETTINGS_MODIFY",
      sessionUser?.permissionOverrides
    );

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === "undefined") return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const gap = 8;
    const desiredWidth = Math.min(280, vw - margin * 2);
    const left = Math.max(margin, Math.min(rect.right - desiredWidth, vw - desiredWidth - margin));
    const maxHeight = Math.max(200, vh - rect.bottom - gap - margin);

    setMenuStyle({
      position: "fixed",
      top: Math.round(rect.bottom + gap),
      left: Math.round(left),
      width: Math.round(desiredWidth),
      maxHeight: Math.round(maxHeight),
    });
  }, []);

  useIsomorphicLayoutEffect(() => {
    if (!open) {
      setMenuStyle(null);
      return;
    }
    updateMenuPosition();
  }, [open, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleViewportChange = (e: Event) => {
      if (e.target === menuRef.current) return;
      updateMenuPosition();
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [open, updateMenuPosition]);

  const handleCopyPath = async (
    key: "public" | "student",
    path: string,
    label: string
  ) => {
    const fullUrl =
      typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard?.writeText(fullUrl);
      setCopiedKey(key);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedKey(null), 1800);
      onNotify?.(`${label} link copied.`, "success");
    } catch {
      onNotify?.(`Could not copy ${label} link.`, "error");
    }
  };

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  if (isLoading) {
    return (
      <span
        aria-label="Loading profile"
        className="inline-block w-9 h-9 rounded-full bg-sunken animate-pulse shrink-0"
      />
    );
  }

  const displayName = sessionUser?.fullName || "StudySpace Desk";
  const activePlanName = getSaasPlanByTier(subscriptionTier).name;
  const roleLabel =
    (sessionUser?.canonicalRole &&
      CANONICAL_ROLE_META[sessionUser.canonicalRole]?.shortLabel) ||
    currentRole;
  const initials = deriveUserInitials(displayName);
  const resolvedAvatarUrl = normalizePublicImageUrl(sessionUser?.avatarUrl || "");
  const showAvatarImg =
    Boolean(resolvedAvatarUrl) && failedAvatarUrl !== resolvedAvatarUrl;

  const menuLinkClass = buttonClasses({
    variant: "ghost",
    size: "sm",
    className:
      "w-full !min-h-10 lg:!min-h-9 !px-2.5 !py-1 !rounded-seat-sm !border-0 !justify-start !text-fg hover:!bg-sunken",
  });

  return (
    <div ref={rootRef} className="relative inline-flex items-center shrink-0">
      <Button
        ref={triggerRef}
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Open profile menu"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title={displayName}
        className={`relative !w-9 !h-9 !p-0 !rounded-full !border !bg-sunken !text-fg-2 overflow-hidden shrink-0 after:content-[''] after:absolute after:-inset-1 lg:after:hidden ${
          open
            ? "!border-accent ring-2 ring-accent/25"
            : "!border-line hover:!border-line-strong"
        }`}
      >
        {showAvatarImg ? (
          <img
            src={resolvedAvatarUrl}
            alt={displayName}
            referrerPolicy="no-referrer"
            onError={() => setFailedAvatarUrl(resolvedAvatarUrl)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span className="text-caption font-semibold text-fg-2 leading-none">
            {initials}
          </span>
        )}
      </Button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label="Account and workspace menu"
            style={
              menuStyle ?? {
                position: "fixed",
                top: -9999,
                left: -9999,
                width: 280,
              }
            }
            className="rounded-tag border border-line bg-surface text-fg shadow-lift p-1.5 z-[65] overflow-y-auto"
          >
            {/* 1. Identity Summary */}
            <div className="px-2.5 py-2 flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-sunken border border-line flex items-center justify-center font-semibold text-caption text-fg-2 overflow-hidden shrink-0">
                {showAvatarImg ? (
                  <img
                    src={resolvedAvatarUrl}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  initials
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-secondary font-semibold text-fg truncate">
                  {displayName}
                </p>
                <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                  <Badge variant="neutral" size="sm">
                    {roleLabel}
                  </Badge>
                  {branchScopeLabel && (
                    <span className="text-caption text-fg-3 truncate">
                      {branchScopeLabel}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="my-1 border-t border-line" />

            {/* 2. Account & Workspace Navigation */}
            <div className="space-y-0.5">
              <Link
                href="/settings?section=profile"
                role="menuitem"
                onClick={() => setOpen(false)}
                className={menuLinkClass}
              >
                <UserCog className="w-4 h-4 text-fg-3 shrink-0" strokeWidth={1.75} />
                <span>My Profile &amp; Password</span>
              </Link>

              {isPlatformAdmin ? (
                <Link
                  href="/admin"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className={menuLinkClass}
                >
                  <ShieldCheck className="w-4 h-4 text-fg-3 shrink-0" strokeWidth={1.75} />
                  <span>Platform Console</span>
                </Link>
              ) : (
                <Link
                  href="/settings"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className={menuLinkClass}
                >
                  <Settings className="w-4 h-4 text-fg-3 shrink-0" strokeWidth={1.75} />
                  <span>
                    {canModifySettings ? "Library Settings" : "Settings"}
                  </span>
                </Link>
              )}

              {canModifySettings && (
                <Link
                  href="/subscription"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className={buttonClasses({
                    variant: "ghost",
                    size: "sm",
                    className:
                      "w-full !min-h-10 lg:!min-h-9 !px-2.5 !py-1 !rounded-seat-sm !border-0 !justify-between !text-fg hover:!bg-sunken",
                  })}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Sparkles
                      className="w-4 h-4 text-accent shrink-0"
                      strokeWidth={1.75}
                    />
                    <span className="truncate">Subscription &amp; Plans</span>
                  </span>
                  <Badge variant="active" size="sm">
                    {activePlanName}
                  </Badge>
                </Link>
              )}

              {!isPlatformAdmin && publicBranchSlug && (
                <div className="flex items-center gap-0.5">
                  <Link
                    href={`/b/${publicBranchSlug}`}
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className={`${menuLinkClass} flex-1 min-w-0`}
                  >
                    <ExternalLink className="w-4 h-4 text-fg-3 shrink-0" strokeWidth={1.75} />
                    <span className="truncate">Public Library Page</span>
                  </Link>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() =>
                      void handleCopyPath(
                        "public",
                        `/b/${publicBranchSlug}`,
                        "Public Library Page"
                      )
                    }
                    aria-label="Copy Public Library Page link"
                    title="Copy Public Library Page link"
                    className="!w-9 !h-9 lg:!w-8 lg:!h-8 !p-0 !border-0 !rounded-seat-sm !text-fg-3 hover:!text-fg hover:!bg-sunken shrink-0"
                  >
                    {copiedKey === "public" ? (
                      <Check className="w-3.5 h-3.5 text-ok" strokeWidth={2} />
                    ) : (
                      <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                    )}
                  </Button>
                </div>
              )}

              {!isPlatformAdmin && (
                <div className="flex items-center gap-0.5">
                  <Link
                    href="/student/login"
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className={`${menuLinkClass} flex-1 min-w-0`}
                  >
                    <Smartphone className="w-4 h-4 text-fg-3 shrink-0" strokeWidth={1.75} />
                    <span className="truncate">Student App</span>
                  </Link>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() =>
                      void handleCopyPath("student", "/student/login", "Student App")
                    }
                    aria-label="Copy Student App link"
                    title="Copy Student App link"
                    className="!w-9 !h-9 lg:!w-8 lg:!h-8 !p-0 !border-0 !rounded-seat-sm !text-fg-3 hover:!text-fg hover:!bg-sunken shrink-0"
                  >
                    {copiedKey === "student" ? (
                      <Check className="w-3.5 h-3.5 text-ok" strokeWidth={2} />
                    ) : (
                      <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                    )}
                  </Button>
                </div>
              )}
            </div>

            <div className="my-1 border-t border-line" />

            {/* 3. Quick Jump & Help */}
            <div className="space-y-0.5">
              {onOpenCommandPalette && (
                <Button
                  type="button"
                  role="menuitem"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setOpen(false);
                    onOpenCommandPalette();
                  }}
                  className="w-full !min-h-10 lg:!min-h-9 !px-2.5 !py-1 !rounded-seat-sm !border-0 !justify-between !text-fg hover:!bg-sunken"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Command
                      className="w-4 h-4 text-fg-3 shrink-0"
                      strokeWidth={1.75}
                    />
                    <span>Quick Jump</span>
                  </span>
                  <kbd className="hidden lg:inline-block px-1.5 py-0.5 rounded-seat-sm bg-sunken border border-line font-mono text-overline text-fg-3">
                    ⌘K
                  </kbd>
                </Button>
              )}

              {onOpenHelp && !isPlatformAdmin && (
                <Button
                  type="button"
                  role="menuitem"
                  variant="ghost"
                  size="sm"
                  icon={HelpCircle}
                  onClick={() => {
                    setOpen(false);
                    onOpenHelp();
                  }}
                  className="w-full !min-h-10 lg:!min-h-9 !px-2.5 !py-1 !rounded-seat-sm !border-0 !justify-start !text-fg hover:!bg-sunken"
                >
                  <span>Help &amp; Guides</span>
                </Button>
              )}
            </div>

            <div className="my-1 border-t border-line" />

            {/* 4. Theme & Language Preferences */}
            <div className="px-2.5 py-2 space-y-2.5">
              <div className="space-y-1">
                <span className="block text-overline font-semibold uppercase tracking-[0.06em] text-fg-3">
                  Theme
                </span>
                <div
                  role="group"
                  aria-label="Theme preference"
                  className="grid grid-cols-3 gap-1 rounded-tag bg-sunken p-0.5 border border-line"
                >
                  {THEME_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = (theme ?? "light") === opt.value;
                    return (
                      <Button
                        key={opt.value}
                        type="button"
                        variant={active ? "primary" : "ghost"}
                        size="sm"
                        aria-pressed={active}
                        aria-label={`Switch to ${opt.label} theme`}
                        onClick={() => setTheme(opt.value)}
                        className={`!min-h-8 !px-1.5 !py-1 !rounded-seat-sm !border-0 !text-caption !font-semibold ${
                          active
                            ? "!bg-surface !text-fg shadow-sm"
                            : "!bg-transparent !text-fg-3 hover:!text-fg"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{opt.label}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <span className="block text-overline font-semibold uppercase tracking-[0.06em] text-fg-3">
                  Language
                </span>
                <div
                  role="group"
                  aria-label="Language preference"
                  className="grid grid-cols-3 gap-1 rounded-tag bg-sunken p-0.5 border border-line"
                >
                  {LANGUAGE_OPTIONS.map((lang) => {
                    const active = (locale ?? "en") === lang.code;
                    return (
                      <Button
                        key={lang.code}
                        type="button"
                        variant={active ? "primary" : "ghost"}
                        size="sm"
                        aria-pressed={active}
                        aria-label={`Switch language to ${lang.fullLabel}`}
                        onClick={() => setLocale(lang.code)}
                        className={`!min-h-8 !px-1.5 !py-1 !rounded-seat-sm !border-0 !text-caption !font-semibold ${
                          active
                            ? "!bg-surface !text-fg shadow-sm"
                            : "!bg-transparent !text-fg-3 hover:!text-fg"
                        }`}
                      >
                        <span>{lang.shortLabel}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="my-1 border-t border-line" />

            {/* 5. Sign out */}
            <Button
              type="button"
              role="menuitem"
              variant="ghost"
              size="sm"
              icon={LogOut}
              onClick={() => {
                setOpen(false);
                void onLogout();
              }}
              className="w-full !min-h-10 lg:!min-h-9 !px-2.5 !py-1 !rounded-seat-sm !border-0 !justify-start !text-bad hover:!bg-bad-bg/60"
            >
              <span>Sign out</span>
            </Button>
          </div>,
          document.body
        )}
    </div>
  );
}
