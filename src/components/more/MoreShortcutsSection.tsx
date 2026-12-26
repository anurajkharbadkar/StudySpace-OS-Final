"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronUp,
  Minus,
  Pencil,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { Section } from "@/components/ui/Section";
import type { PermissionAction } from "@/lib/auth/permissions";
import {
  MAX_PINNED_MORE_SHORTCUTS,
  MIN_PINNED_MORE_SHORTCUTS,
  getAvailableMoreShortcuts,
  getDefaultPinnedShortcutIds,
  getMoreShortcutsStorageKey,
  resolvePinnedMoreShortcuts,
  type MoreShortcutDefinition,
} from "@/lib/domain/more-shortcuts";
import type { TenantModulesConfig } from "@/lib/domain/workspace-modules";

const SHORTCUT_ICON_CLASS = "bg-accent-soft text-accent";

export interface MoreShortcutsSectionProps {
  authReady: boolean;
  isPlatformAdmin: boolean;
  isOwner: boolean;
  tenantId?: string | null;
  userId?: string | null;
  hasPermission: (perm: PermissionAction) => boolean;
  modules?: Partial<TenantModulesConfig>;
  showToast?: (message: string, tone?: "success" | "error" | "info") => void;
}

export function MoreShortcutsSection({
  authReady,
  isPlatformAdmin,
  isOwner,
  tenantId,
  userId,
  hasPermission,
  modules,
  showToast,
}: MoreShortcutsSectionProps) {
  const storageKey = useMemo(
    () => getMoreShortcutsStorageKey(tenantId, userId),
    [tenantId, userId]
  );

  const availableShortcuts = useMemo(
    () =>
      authReady
        ? getAvailableMoreShortcuts({
            isPlatformAdmin,
            isOwner,
            hasPermission,
            modules,
          })
        : [],
    [authReady, isPlatformAdmin, isOwner, hasPermission, modules]
  );

  const [savedIds, setSavedIds] = useState<string[] | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [draftIds, setDraftIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const hasSyncedServerRef = useRef<string | null>(null);

  // Instant local cache hydration + one-shot server sync per tenant:user key
  useEffect(() => {
    if (!authReady) return;
    if (typeof window !== "undefined") {
      try {
        const cached = window.localStorage.getItem(storageKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            setSavedIds(
              parsed.filter((id): id is string => typeof id === "string")
            );
          }
        }
      } catch {
        // Ignore malformed cache
      }
    }

    if (hasSyncedServerRef.current === storageKey) return;
    hasSyncedServerRef.current = storageKey;

    let cancelled = false;
    fetch("/api/dashboard/preferences", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (Array.isArray(data.moreShortcuts)) {
          const cleanIds = data.moreShortcuts.filter(
            (id: unknown): id is string => typeof id === "string"
          );
          setSavedIds(cleanIds);
          if (typeof window !== "undefined") {
            try {
              window.localStorage.setItem(storageKey, JSON.stringify(cleanIds));
            } catch {
              // Ignore quota errors
            }
          }
        }
      })
      .catch(() => {
        // Keep local/default shortcuts if offline
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, storageKey]);

  const pinnedShortcuts = useMemo(
    () =>
      resolvePinnedMoreShortcuts({
        savedIds,
        availableShortcuts,
        isPlatformAdmin,
      }),
    [savedIds, availableShortcuts, isPlatformAdmin]
  );

  const byId = useMemo(
    () => new Map(availableShortcuts.map((item) => [item.id, item])),
    [availableShortcuts]
  );

  const draftItems = useMemo(
    () =>
      draftIds
        .map((id) => byId.get(id))
        .filter((item): item is MoreShortcutDefinition => Boolean(item)),
    [draftIds, byId]
  );

  const unpinnedItems = useMemo(() => {
    const pinnedSet = new Set(draftIds);
    return availableShortcuts.filter((item) => !pinnedSet.has(item.id));
  }, [availableShortcuts, draftIds]);

  const openEditor = () => {
    setSaveError(null);
    setDraftIds(pinnedShortcuts.map((item) => item.id));
    setIsEditing(true);
  };

  const addShortcut = (id: string) => {
    setSaveError(null);
    setDraftIds((prev) => {
      if (prev.includes(id) || prev.length >= MAX_PINNED_MORE_SHORTCUTS) {
        return prev;
      }
      return [...prev, id];
    });
  };

  const removeShortcut = (id: string) => {
    setSaveError(null);
    setDraftIds((prev) => {
      if (prev.length <= MIN_PINNED_MORE_SHORTCUTS) return prev;
      return prev.filter((item) => item !== id);
    });
  };

  const moveShortcut = (id: string, delta: -1 | 1) => {
    setSaveError(null);
    setDraftIds((prev) => {
      const idx = prev.indexOf(id);
      if (idx === -1) return prev;
      const nextIdx = idx + delta;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const handleResetDefaults = () => {
    setSaveError(null);
    setDraftIds(getDefaultPinnedShortcutIds(availableShortcuts, isPlatformAdmin));
  };

  const handleSave = async () => {
    if (draftIds.length < MIN_PINNED_MORE_SHORTCUTS) {
      setSaveError(
        `Keep at least ${MIN_PINNED_MORE_SHORTCUTS} shortcut pinned.`
      );
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    try {
      const res = await fetch("/api/dashboard/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_more_shortcuts",
          shortcutIds: draftIds,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Failed to save shortcuts.");
      }
      const nextIds = Array.isArray(data?.preferences?.moreShortcuts)
        ? (data.preferences.moreShortcuts as string[])
        : draftIds;
      setSavedIds(nextIds);
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(nextIds));
        } catch {
          // Ignore storage error
        }
      }
      setIsEditing(false);
      showToast?.("Shortcuts updated", "success");
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Could not save shortcuts."
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (!authReady) {
    return (
      <Section variant="card" className="p-4 sm:p-5 space-y-3 animate-pulse">
        <div className="flex items-center justify-between gap-2">
          <div className="h-5 w-28 rounded-control bg-sunken" />
          <div className="h-8 w-16 rounded-control bg-sunken" />
        </div>
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="flex flex-col items-center gap-2 py-2">
              <div className="w-12 h-12 rounded-tile bg-sunken" />
              <div className="h-3 w-12 rounded-tag bg-sunken" />
            </div>
          ))}
        </div>
      </Section>
    );
  }

  if (pinnedShortcuts.length === 0) {
    return null;
  }

  return (
    <>
      <Section variant="card" className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-row font-semibold text-fg">Shortcuts</h2>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={openEditor}
            aria-label="Edit shortcuts"
          >
            <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Edit</span>
          </Button>
        </div>

        <div
          className="grid grid-cols-4 gap-1 sm:gap-3 pt-1"
          data-testid="more-shortcuts-grid"
        >
          {pinnedShortcuts.map((shortcut) => {
            const Icon = shortcut.icon;
            return (
              <Link
                key={shortcut.id}
                href={shortcut.href}
                className="group min-h-[76px] sm:min-h-[84px] px-0.5 sm:px-1.5 py-2 rounded-control flex flex-col items-center justify-start gap-1.5 text-center hover:bg-sunken active:bg-sunken active:scale-[0.98] transition-all duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-page"
              >
                <div
                  className={`w-12 h-12 rounded-tile flex items-center justify-center shrink-0 transition-transform duration-[120ms] group-hover:-translate-y-0.5 ${SHORTCUT_ICON_CLASS}`}
                >
                  <Icon className="w-5 h-5" strokeWidth={1.85} />
                </div>
                <span className="text-overline sm:text-caption font-medium text-fg leading-tight break-words line-clamp-2 w-full">
                  {shortcut.label}
                </span>
              </Link>
            );
          })}
        </div>
      </Section>

      <Drawer
        isOpen={isEditing}
        onClose={() => {
          if (!isSaving) setIsEditing(false);
        }}
        title="Edit shortcuts"
        subtitle={`Pin up to ${MAX_PINNED_MORE_SHORTCUTS} quick actions and arrange their order`}
        width="max-w-[520px]"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => setIsEditing(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={handleSave}
              loading={isSaving}
            >
              Save shortcuts
            </Button>
          </div>
        }
      >
        <div className="space-y-5">
          {saveError && (
            <div
              role="alert"
              className="rounded-control bg-bad-bg text-bad border border-bad/25 px-3 py-2.5 text-caption font-medium"
            >
              {saveError}
            </div>
          )}

          {/* Pinned & ordered shortcuts */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-overline uppercase font-semibold tracking-wider text-fg-3">
                Pinned on More ({draftItems.length}/{MAX_PINNED_MORE_SHORTCUTS})
              </p>
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={handleResetDefaults}
                disabled={isSaving}
              >
                Reset defaults
              </Button>
            </div>

            <Section variant="list" className="divide-y divide-line overflow-hidden">
              {draftItems.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.id}
                    className="min-h-[56px] px-3 sm:px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-control flex items-center justify-center shrink-0 ${SHORTCUT_ICON_CLASS}`}
                      >
                        <Icon className="w-4 h-4" strokeWidth={1.85} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-secondary font-semibold text-fg truncate">
                          {item.label}
                        </p>
                        <p className="text-caption text-fg-3 truncate">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => moveShortcut(item.id, -1)}
                        disabled={idx === 0 || isSaving}
                        aria-label={`Move ${item.label} up`}
                      >
                        <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => moveShortcut(item.id, 1)}
                        disabled={idx === draftItems.length - 1 || isSaving}
                        aria-label={`Move ${item.label} down`}
                      >
                        <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeShortcut(item.id)}
                        disabled={
                          draftItems.length <= MIN_PINNED_MORE_SHORTCUTS ||
                          isSaving
                        }
                        aria-label={`Remove ${item.label}`}
                        className="text-bad"
                      >
                        <Minus className="w-4 h-4" strokeWidth={1.75} />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </Section>
          </div>

          {/* Unpinned available tools */}
          {unpinnedItems.length > 0 && (
            <div className="space-y-2">
              <p className="text-overline uppercase font-semibold tracking-wider text-fg-3">
                Add more tools
              </p>
              <Section variant="list" className="divide-y divide-line overflow-hidden">
                {unpinnedItems.map((item) => {
                  const Icon = item.icon;
                  const atLimit = draftItems.length >= MAX_PINNED_MORE_SHORTCUTS;
                  return (
                    <div
                      key={item.id}
                      className="min-h-[56px] px-3 sm:px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-control flex items-center justify-center shrink-0 ${SHORTCUT_ICON_CLASS}`}
                        >
                          <Icon className="w-4 h-4" strokeWidth={1.85} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-secondary font-semibold text-fg truncate">
                            {item.label}
                          </p>
                          <p className="text-caption text-fg-3 truncate">
                            {item.description}
                          </p>
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => addShortcut(item.id)}
                        disabled={atLimit || isSaving}
                        aria-label={`Add ${item.label}`}
                        className="shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>Add</span>
                      </Button>
                    </div>
                  );
                })}
              </Section>
            </div>
          )}

        </div>
      </Drawer>
    </>
  );
}
