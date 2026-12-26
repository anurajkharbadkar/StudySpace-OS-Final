"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  Database,
  HelpCircle,
  ListChecks,
  PhoneCall,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useLanguage } from "@/context/LanguageContext";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { PageIntro } from "@/components/ui/PageIntro";
import {
  canRoleViewGuide,
  DESK_FIRST_DAY_JOBS,
  GUIDE_MODULES,
  pickLocalized,
  resolveGuideForPathname,
  type GuideModuleDefinition,
  type GuideTipItem,
} from "@/lib/domain/guides";
import type { GuideProgressRecord, SampleBatchMeta } from "@/lib/domain/tenant-meta";
import type { SupportedLocale } from "@/lib/i18n/translations";

interface GuideModuleApiEntry extends GuideModuleDefinition {
  progress: GuideProgressRecord | null;
  showIntro: boolean;
  hasNewUpdate: boolean;
}

interface GuidesApiResponse {
  success?: boolean;
  guides?: GuideModuleApiEntry[];
  sampleBatch?: SampleBatchMeta | null;
  deskFirstDay?: typeof DESK_FIRST_DAY_JOBS;
}

const LOCALE_PILLS: Array<{ code: SupportedLocale; label: string }> = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
  { code: "mr", label: "मराठी" },
];

const QUICK_HELP_FAQS: Array<{ q: string; a: string }> = [
  {
    q: "How do I pause a pass?",
    a: "Open the student's profile, select Pause Pass, and pick their break dates so validity extends automatically.",
  },
  {
    q: "Where do students pay fees?",
    a: "Directly to the library UPI ID configured in Getting Paid / Settings, with zero platform commission.",
  },
  {
    q: "Can I import my Excel or register sheet?",
    a: "Yes. Open Students -> Import CSV to preview column matches and upload members cleanly.",
  },
  {
    q: "How do I remove sample data?",
    a: "Click Remove sample data in the top sample data bar or inside Help -> Explore with sample library.",
  },
];

export function WorkspaceGuideKit({
  helpOpen,
  onCloseHelp,
  onOpenHelp,
}: {
  helpOpen: boolean;
  onCloseHelp: () => void;
  onOpenHelp: () => void;
}) {
  const pathname = usePathname();
  const { locale, setLocale } = useLanguage();
  const {
    currentTenantId,
    currentRole,
    sessionUser,
    tenantMeta,
    isAuthReady,
    modules,
    retryHydration,
    showToast,
  } = useStudySpace();

  const authReady = isAuthReady !== false && Boolean(sessionUser);
  const isOwnerOrAdmin =
    sessionUser?.canonicalRole === "LIBRARY_OWNER" ||
    sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const currentUserKey = `${currentTenantId}:${sessionUser?.id ?? ""}:${currentRole}`;

  const [guides, setGuides] = useState<GuideModuleApiEntry[]>([]);
  const [loadedScopeKey, setLoadedScopeKey] = useState<string>("");
  const [sampleBatch, setSampleBatch] = useState<SampleBatchMeta | null>(null);
  const [deskJobs, setDeskJobs] = useState<typeof DESK_FIRST_DAY_JOBS>([]);
  const [hiddenIntroIds, setHiddenIntroIds] = useState<Record<string, boolean>>({});
  const [tourGuide, setTourGuide] = useState<GuideModuleApiEntry | null>(null);
  const [tourStepIdx, setTourStepIdx] = useState(0);
  const [activeTips, setActiveTips] = useState<GuideTipItem[]>([]);
  const [helpQuery, setHelpQuery] = useState("");
  const [busySample, setBusySample] = useState(false);
  const [busyResetTours, setBusyResetTours] = useState(false);
  const [spotRect, setSpotRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);
  const autoTriggeredRef = useRef<Set<string>>(new Set());
  const spotElRef = useRef<HTMLDivElement | null>(null);

  const loadGuides = useCallback(async () => {
    if (!authReady || !currentTenantId) return;
    const scopeAtRequest = `${currentTenantId}:${sessionUser?.id ?? ""}:${currentRole}`;
    try {
      const res = await fetch("/api/guides", {
        headers: {
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as GuidesApiResponse;
      if (json.success && Array.isArray(json.guides)) {
        setGuides(json.guides);
        setSampleBatch(json.sampleBatch ?? null);
        setDeskJobs(json.deskFirstDay ?? []);
        setLoadedScopeKey(scopeAtRequest);
      }
    } catch {
      // Non-blocking guide metadata fetch
    }
  }, [authReady, currentTenantId, currentRole, sessionUser?.id]);

  useEffect(() => {
    void loadGuides();
  }, [loadGuides]);

  useEffect(() => {
    if (!helpOpen) {
      setHelpQuery("");
    }
  }, [helpOpen]);

  const resolvedGuides = useMemo<GuideModuleApiEntry[]>(() => {
    const role =
      sessionUser?.canonicalRole ??
      (currentRole === "RECEPTIONIST"
        ? "FRONT_DESK_OPERATOR"
        : "LIBRARY_OWNER");
    const list =
      guides.length > 0
        ? guides
        : GUIDE_MODULES.map((g) => ({
            ...g,
            progress: null,
            showIntro: false,
            hasNewUpdate: false,
          }));
    return list.filter((g) => {
      if (!canRoleViewGuide(role, g.access)) return false;
      if (g.moduleKey && modules && modules[g.moduleKey] === false) {
        return false;
      }
      return true;
    });
  }, [guides, sessionUser?.canonicalRole, currentRole, modules]);

  const resolvedDeskJobs = useMemo(() => {
    if (deskJobs.length > 0) return deskJobs;
    return sessionUser?.canonicalRole === "FRONT_DESK_OPERATOR"
      ? DESK_FIRST_DAY_JOBS
      : [];
  }, [deskJobs, sessionUser?.canonicalRole]);

  const currentGuideMeta = useMemo(
    () => resolveGuideForPathname(pathname),
    [pathname]
  );

  const findVisibleGuideTarget = useCallback((targetKey: string): HTMLElement | null => {
    if (typeof document === "undefined") return null;
    const candidates = document.querySelectorAll(`[data-guide="${targetKey}"]`);
    if (candidates.length === 0) return null;
    const hasRealLayout = Array.from(document.querySelectorAll("[data-guide]")).some(
      (node) => {
        const r = node.getBoundingClientRect();
        return r.width > 0 || r.height > 0;
      }
    );
    if (!hasRealLayout) {
      const first = candidates[0];
      return first instanceof HTMLElement ? first : null;
    }
    const vw = typeof window !== "undefined" ? window.innerWidth : 1440;
    for (const el of candidates) {
      if (!(el instanceof HTMLElement)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.left < vw) {
        return el;
      }
    }
    return null;
  }, []);

  const currentGuide = useMemo(
    () =>
      currentGuideMeta
        ? resolvedGuides.find((g) => g.id === currentGuideMeta.id) ?? null
        : null,
    [resolvedGuides, currentGuideMeta]
  );

  const recordGuideStatus = useCallback(
    async (
      guide: GuideModuleApiEntry,
      status: "seen" | "completed" | "skipped"
    ) => {
      setHiddenIntroIds((prev) => ({ ...prev, [guide.id]: true }));
      setGuides((prev) =>
        prev.map((item) =>
          item.id === guide.id
            ? {
                ...item,
                showIntro: false,
                hasNewUpdate: false,
                progress: {
                  guideId: guide.id,
                  version: guide.version,
                  status,
                  updatedAt: new Date().toISOString(),
                },
              }
            : item
        )
      );
      try {
        await fetch(`/api/guides/${encodeURIComponent(guide.id)}/progress`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-tenant-id": currentTenantId,
            "x-user-role": currentRole,
          },
          body: JSON.stringify({ status, version: guide.version }),
        });
      } catch {
        // Best-effort persistence
      }
    },
    [currentTenantId, currentRole]
  );

  const startTourForGuide = useCallback(
    (guide: GuideModuleApiEntry, opts?: { fromHelpDrawer?: boolean }) => {
      if (opts?.fromHelpDrawer || helpOpen) {
        onCloseHelp();
      }
      // ON-G11: Only show tips whose target element is actually visible on screen
      const finalTips = guide.tips
        .filter((tip) =>
          typeof document === "undefined"
            ? true
            : Boolean(findVisibleGuideTarget(tip.targetKey))
        )
        .slice(0, 4);
      if (finalTips.length === 0) {
        if (opts?.fromHelpDrawer) {
          showToast(
            "Open the active section to preview its on-screen tips.",
            "info"
          );
        }
        return false;
      }

      setActiveTips(finalTips);
      setTourGuide(guide);
      setTourStepIdx(0);
      return true;
    },
    [helpOpen, onCloseHelp, findVisibleGuideTarget, showToast]
  );

  // Close an open page tour cleanly when navigating to a different module
  useEffect(() => {
    if (tourGuide && currentGuideMeta?.id !== tourGuide.id) {
      setTourGuide(null);
      setTourStepIdx(0);
    }
  }, [currentGuideMeta?.id, tourGuide]);

  // Automatically pop up the non-blocking page tour on a user's first visit to a module
  useEffect(() => {
    const subscriptionLocked =
      Boolean(tenantMeta?.requiresInitialPayment) &&
      currentGuide?.id !== "subscription";
    if (
      !authReady ||
      subscriptionLocked ||
      loadedScopeKey !== currentUserKey ||
      !currentGuide ||
      !currentGuide.showIntro ||
      hiddenIntroIds[currentGuide.id] ||
      currentGuide.tips.length === 0 ||
      tourGuide ||
      helpOpen
    ) {
      return;
    }

    const triggerKey = `${currentUserKey}:${currentGuide.id}:${currentGuide.version}`;
    if (autoTriggeredRef.current.has(triggerKey)) return;

    let cancelled = false;
    let attempts = 0;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const tryAutoLaunch = () => {
      if (cancelled) return;
      const skeletonVisible =
        typeof document !== "undefined" &&
        Boolean(document.querySelector('[data-testid="loading-skeleton"]'));
      if (skeletonVisible && attempts < 6) {
        attempts += 1;
        timerId = setTimeout(tryAutoLaunch, 300);
        return;
      }

      const modalOpen =
        typeof document !== "undefined" &&
        Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'));
      if (modalOpen) return;

      autoTriggeredRef.current.add(triggerKey);
      const started = startTourForGuide(currentGuide);
      if (started) {
        void recordGuideStatus(currentGuide, "seen");
      }
    };

    timerId = setTimeout(tryAutoLaunch, 420);
    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
    };
  }, [
    authReady,
    loadedScopeKey,
    currentUserKey,
    currentGuide,
    hiddenIntroIds,
    tourGuide,
    helpOpen,
    startTourForGuide,
    recordGuideStatus,
  ]);

  // Highlight active [data-guide] element cleanly with positioned non-blocking spotlight
  useEffect(() => {
    if (!tourGuide || activeTips.length === 0 || typeof document === "undefined") {
      setSpotRect(null);
      return;
    }
    const activeTip = activeTips[tourStepIdx];
    if (!activeTip) {
      setSpotRect(null);
      return;
    }
    const targetEl = findVisibleGuideTarget(activeTip.targetKey);
    if (!targetEl) {
      setSpotRect(null);
      return;
    }

    let frameId = 0;
    const syncRect = () => {
      const r = targetEl.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const top = Math.max(4, r.top - 4);
      const left = Math.max(4, r.left - 4);
      const width = r.width + 8;
      const height = r.height + 8;
      if (spotElRef.current) {
        spotElRef.current.style.top = `${top}px`;
        spotElRef.current.style.left = `${left}px`;
        spotElRef.current.style.width = `${width}px`;
        spotElRef.current.style.height = `${height}px`;
      }
      setSpotRect({ top, left, width, height });
    };

    const scheduleSync = () => {
      if (frameId) return;
      frameId = window.requestAnimationFrame(() => {
        frameId = 0;
        const r = targetEl.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return;
        const top = Math.max(4, r.top - 4);
        const left = Math.max(4, r.left - 4);
        const width = r.width + 8;
        const height = r.height + 8;
        if (spotElRef.current) {
          spotElRef.current.style.top = `${top}px`;
          spotElRef.current.style.left = `${left}px`;
          spotElRef.current.style.width = `${width}px`;
          spotElRef.current.style.height = `${height}px`;
        } else {
          setSpotRect({ top, left, width, height });
        }
      });
    };

    targetEl.scrollIntoView({ behavior: "auto", block: "nearest" });
    targetEl.classList.add("ring-2", "ring-accent");
    syncRect();
    const timerSync = window.setTimeout(syncRect, 60);
    window.addEventListener("resize", scheduleSync, { passive: true });
    window.addEventListener("scroll", scheduleSync, { capture: true, passive: true });

    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      window.clearTimeout(timerSync);
      window.removeEventListener("resize", scheduleSync);
      window.removeEventListener("scroll", scheduleSync, true);
      targetEl.classList.remove("ring-2", "ring-accent");
    };
  }, [tourGuide, activeTips, tourStepIdx, findVisibleGuideTarget]);

  // ON-G04 + ON-G05: Close tour on Escape or typing in an input; Enter advances per Directive 9.3
  useEffect(() => {
    if (!tourGuide) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void recordGuideStatus(tourGuide, "skipped");
        setTourGuide(null);
      } else if (
        e.key === "Enter" &&
        !(e.target instanceof HTMLElement && e.target.closest("button, a"))
      ) {
        e.preventDefault();
        if (tourStepIdx + 1 < activeTips.length) {
          setTourStepIdx((i) => i + 1);
        } else {
          void recordGuideStatus(tourGuide, "completed");
          setTourGuide(null);
        }
      }
    };
    const handleInput = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        void recordGuideStatus(tourGuide, "skipped");
        setTourGuide(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("input", handleInput, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("input", handleInput, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourGuide, tourStepIdx, activeTips.length]);

  const handleLoadSampleData = async () => {
    setBusySample(true);
    try {
      const res = await fetch("/api/onboarding/sample", {
        method: "POST",
        headers: {
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
      });
      const json = (await res.json().catch(() => null)) as {
        error?: string;
        sampleBatch?: SampleBatchMeta;
      } | null;
      if (!res.ok) {
        showToast(json?.error || "Could not load sample data.", "error");
        return;
      }
      if (json?.sampleBatch) {
        setSampleBatch(json.sampleBatch);
      }
      onCloseHelp();
      await retryHydration();
      showToast("Loaded 12 sample students for safe exploration.", "success");
    } finally {
      setBusySample(false);
    }
  };

  const handleRemoveSampleData = async () => {
    setBusySample(true);
    try {
      const res = await fetch("/api/onboarding/sample", {
        method: "DELETE",
        headers: {
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
      });
      const json = (await res.json().catch(() => null)) as {
        error?: string;
        removed?: { students: number };
      } | null;
      if (!res.ok) {
        showToast(json?.error || "Could not remove sample data.", "error");
        return;
      }
      setSampleBatch(null);
      await retryHydration();
      showToast(
        `Removed ${json?.removed?.students ?? 0} sample students cleanly.`,
        "success"
      );
    } finally {
      setBusySample(false);
    }
  };

  const handleResetAllTours = async () => {
    setBusyResetTours(true);
    try {
      const res = await fetch("/api/guides", {
        method: "DELETE",
        headers: {
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
      });
      if (!res.ok) {
        showToast("Could not reset page tours.", "error");
        return;
      }
      autoTriggeredRef.current.clear();
      setHiddenIntroIds({});
      onCloseHelp();
      await loadGuides();
      showToast("All page tours will auto-open again on your next visit.", "success");
    } finally {
      setBusyResetTours(false);
    }
  };

  const filteredHelpGuides = resolvedGuides.filter((g) => {
    if (!helpQuery.trim()) return true;
    const q = helpQuery.toLowerCase();
    return (
      g.title.en.toLowerCase().includes(q) ||
      g.intro.en.toLowerCase().includes(q) ||
      g.title[locale].toLowerCase().includes(q)
    );
  });

  const matchingFaqs = helpQuery.trim()
    ? QUICK_HELP_FAQS.filter(
        (faq) =>
          faq.q.toLowerCase().includes(helpQuery.toLowerCase()) ||
          faq.a.toLowerCase().includes(helpQuery.toLowerCase())
      )
    : [];

  const showIntroStrip = Boolean(
    authReady &&
      loadedScopeKey === currentUserKey &&
      currentGuide &&
      currentGuide.showIntro &&
      currentGuide.tips.length === 0 &&
      !hiddenIntroIds[currentGuide.id] &&
      !tourGuide &&
      !helpOpen
  );

  const activeTip = tourGuide ? activeTips[tourStepIdx] : null;

  return (
    <>
      {/* Persistent Sample Library Indicator (accent-soft rounded card) */}
      {authReady && sampleBatch && (
        <div className="mx-auto w-full max-w-[1280px] px-3.5 sm:px-6 lg:px-8 pt-2.5 sm:pt-3">
          <div
            role="status"
            className="rounded-card bg-accent-soft border border-line px-3.5 py-2.5 sm:px-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-caption"
          >
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <span
                aria-hidden="true"
                className="w-7 h-7 rounded-control bg-surface text-accent inline-flex items-center justify-center shrink-0"
              >
                <Database className="w-3.5 h-3.5" strokeWidth={1.75} />
              </span>
              <span className="leading-snug text-ink-2">
                <strong className="font-semibold text-ink">You are looking at sample data:</strong>{" "}
                {sampleBatch.recordCounts.students} sample students &amp;{" "}
                {sampleBatch.recordCounts.payments} sample receipts (excluded from real closings).
              </span>
            </div>
            {isOwnerOrAdmin && (
              <Button
                size="sm"
                variant="primary"
                icon={Trash2}
                disabled={busySample}
                onClick={() => void handleRemoveSampleData()}
              >
                {busySample
                  ? "Removing..."
                  : `Remove sample data (${sampleBatch.recordCounts.students})`}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* First-Visit Page Intro Card (Directive 6.4) */}
      {showIntroStrip && currentGuide && (
        <div className="mx-auto w-full max-w-[1280px] px-3.5 sm:px-6 lg:px-8 pt-2.5 sm:pt-3">
          <PageIntro
            title={pickLocalized(currentGuide.title, locale)}
            body={pickLocalized(currentGuide.intro, locale)}
            onStartTour={
              currentGuide.tips.length > 0
                ? () => startTourForGuide(currentGuide)
                : undefined
            }
            showTourLabel="Show me around"
            dismissLabel="Got it"
            onDismiss={() => void recordGuideStatus(currentGuide, "seen")}
          />
        </div>
      )}

      {/* Tour Backdrop & Cutout Spotlight (keeps highlighted element bright and legible) */}
      {tourGuide && activeTip && !spotRect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[55] bg-night/55 transition-opacity duration-200"
        />
      )}
      {tourGuide && activeTip && spotRect && (
        <div
          ref={spotElRef}
          aria-hidden="true"
          style={{
            top: `${spotRect.top}px`,
            left: `${spotRect.left}px`,
            width: `${spotRect.width}px`,
            height: `${spotRect.height}px`,
            boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.56)",
          }}
          className="pointer-events-none fixed z-[58] rounded-tag border-2 border-lamp will-change-[top,left,width,height]"
        />
      )}

      {/* Tour Tip Sheet Card (z-60; shifts to top if target sits in bottom half) */}
      {tourGuide && activeTip && (
        <div
          role="dialog"
          aria-label={pickLocalized(activeTip.title, locale)}
          className={`fixed inset-x-4 lg:left-auto lg:right-6 lg:w-[380px] z-[60] rounded-t-sheet sm:rounded-card bg-surface border border-line shadow-lift p-4 space-y-3 ${
            spotRect &&
            typeof window !== "undefined" &&
            spotRect.top > window.innerHeight * 0.52
              ? "top-16 lg:top-20"
              : "bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-6"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-overline uppercase tracking-[0.07em] font-bold text-accent tabular-nums">
                Tip {tourStepIdx + 1} of {activeTips.length}
              </p>
              <h3 className="font-display text-section font-bold text-ink mt-0.5">
                {pickLocalized(activeTip.title, locale)}
              </h3>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close guide"
              onClick={() => {
                void recordGuideStatus(tourGuide, "skipped");
                setTourGuide(null);
              }}
              className="-mr-1.5 -mt-1.5"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>

          <p className="text-secondary text-ink-2">
            {pickLocalized(activeTip.body, locale)}
          </p>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              {activeTips.length > 1 && (
                <div className="flex items-center gap-1" aria-hidden="true">
                  {activeTips.map((t, i) => (
                    <span
                      key={t.id}
                      className={`h-1.5 rounded-full transition-all duration-150 ${
                        i === tourStepIdx ? "w-4 bg-accent" : "w-1.5 bg-line-strong"
                      }`}
                    />
                  ))}
                </div>
              )}
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => {
                  void recordGuideStatus(tourGuide, "skipped");
                  setTourGuide(null);
                }}
                className="!text-ink-3 hover:!text-ink !no-underline"
              >
                Skip
              </Button>
            </div>
            <div className="flex items-center gap-2">
              {tourStepIdx > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={ArrowLeft}
                  onClick={() => setTourStepIdx((i) => Math.max(0, i - 1))}
                >
                  Back
                </Button>
              )}
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  if (tourStepIdx + 1 < activeTips.length) {
                    setTourStepIdx((i) => i + 1);
                  } else {
                    void recordGuideStatus(tourGuide, "completed");
                    setTourGuide(null);
                  }
                }}
              >
                <span>{tourStepIdx + 1 < activeTips.length ? "Next" : "Done"}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Top-Bar Help & Guides Drawer */}
      <Drawer
        isOpen={helpOpen}
        onClose={onCloseHelp}
        title="Help & First-Use Guides"
        subtitle={
          currentGuide
            ? pickLocalized(currentGuide.title, locale)
            : "StudySpace OS Workspace Help"
        }
        width="max-w-[460px]"
      >
        <div className="space-y-5 text-caption">
          {/* Language selector for guides & workspace */}
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-control bg-sunken border border-line">
            <span className="font-semibold text-fg-2">Guide language</span>
            <div className="inline-flex items-center gap-1">
              {LOCALE_PILLS.map((opt) => {
                const active = locale === opt.code;
                return (
                  <Button
                    key={opt.code}
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setLocale(opt.code)}
                    className={`!min-h-9 !px-3 !rounded-tag !text-caption !font-semibold ${
                      active
                        ? "!bg-surface !border !border-line-strong !text-ink"
                        : "!border !border-transparent !text-ink-2 hover:!text-ink"
                    }`}
                  >
                    {opt.label}
                  </Button>
                );
              })}
            </div>
          </div>

          {/* Replay current page tour */}
          {currentGuide && (
            <div className="p-3.5 rounded-container bg-surface border border-line space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-overline uppercase tracking-wider font-semibold text-accent">
                    This page
                  </p>
                  <p className="text-sm font-semibold text-fg mt-0.5">
                    {pickLocalized(currentGuide.title, locale)}
                  </p>
                </div>
                <HelpCircle className="w-4 h-4 text-accent shrink-0 mt-0.5" />
              </div>
              <p className="text-fg-2 leading-relaxed">
                {pickLocalized(currentGuide.intro, locale)}
              </p>
              {currentGuide.tips.length > 0 && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => startTourForGuide(currentGuide, { fromHelpDrawer: true })}
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Replay this page&apos;s tips ({currentGuide.tips.length})</span>
                </Button>
              )}
            </div>
          )}

          {/* Front Desk "Your first day at the desk" 5 jobs */}
          {resolvedDeskJobs.length > 0 && (
            <div className="space-y-2">
              <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
                Your first day at the desk
              </p>
              <div className="divide-y divide-line border border-line rounded-container bg-surface overflow-hidden">
                {resolvedDeskJobs.map((job) => (
                  <Link
                    key={job.id}
                    href={job.href}
                    onClick={onCloseHelp}
                    className="min-h-11 px-3.5 py-2.5 flex items-center justify-between gap-2 text-fg hover:bg-sunken"
                  >
                    <span className="font-medium">{pickLocalized(job.label, locale)}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-fg-3" />
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Explore Safely with Sample Data (Owner Only) */}
          {isOwnerOrAdmin && (
            <div className="p-3.5 rounded-container bg-sunken border border-line space-y-2">
              <p className="text-sm font-semibold text-fg flex items-center gap-1.5">
                <Database className="w-4 h-4 text-accent" />
                <span>Explore with sample library</span>
              </p>
              <p className="text-fg-3 leading-relaxed">
                Adds 12 sample students, receipts, and check-ins so you can test workflows safely without affecting real cash closings or reports.
              </p>
              {sampleBatch ? (
                <Button
                  size="sm"
                  variant="danger"
                  disabled={busySample}
                  onClick={() => void handleRemoveSampleData()}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove sample data ({sampleBatch.recordCounts.students})</span>
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busySample}
                  onClick={() => void handleLoadSampleData()}
                >
                  <Sparkles className="w-3.5 h-3.5 text-accent" />
                  <span>{busySample ? "Loading..." : "Load 12 sample students"}</span>
                </Button>
              )}
            </div>
          )}

          {/* Search Guides */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={helpQuery}
                onChange={(e) => setHelpQuery(e.target.value)}
                placeholder="Search module guides..."
                className="w-full min-h-10 pl-9 pr-3 rounded-control border border-line-strong bg-surface text-base sm:text-sm text-fg focus:outline-none focus:border-accent"
              />
            </div>

            {matchingFaqs.length > 0 && (
              <div className="divide-y divide-line border border-line rounded-container bg-surface overflow-hidden">
                {matchingFaqs.map((faq) => (
                  <div key={faq.q} className="p-3 space-y-1">
                    <p className="font-semibold text-fg">{faq.q}</p>
                    <p className="text-fg-3">{faq.a}</p>
                  </div>
                ))}
              </div>
            )}

            {filteredHelpGuides.length > 0 ? (
              <div className="divide-y divide-line border border-line rounded-container bg-surface overflow-hidden sm:max-h-56 sm:overflow-y-auto">
                {filteredHelpGuides.map((g) => (
                  <div key={g.id} className="p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-fg">
                        {pickLocalized(g.title, locale)}
                      </span>
                      {g.tips.length > 0 && (
                        <Button
                          type="button"
                          variant="link"
                          size="sm"
                          onClick={() => startTourForGuide(g, { fromHelpDrawer: true })}
                        >
                          View tips
                        </Button>
                      )}
                    </div>
                    <p className="text-fg-3">{pickLocalized(g.intro, locale)}</p>
                  </div>
                ))}
              </div>
            ) : matchingFaqs.length === 0 ? (
              <p className="text-fg-3 px-1 py-2">
                No module guides match that search.
              </p>
            ) : null}
          </div>

          {/* Setup Wizard, Replay All Tours & Support CTA */}
          <div className="pt-3 border-t border-line space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {isOwnerOrAdmin && (
                <Link
                  href="/setup"
                  onClick={onCloseHelp}
                  className={buttonClasses({ variant: "secondary", size: "sm" })}
                >
                  <ListChecks className="w-3.5 h-3.5 text-accent" />
                  <span>Guided setup wizard</span>
                </Link>
              )}
              <Button
                size="sm"
                variant="ghost"
                disabled={busyResetTours}
                onClick={() => void handleResetAllTours()}
              >
                <RotateCcw className="w-3.5 h-3.5 text-fg-2" />
                <span>
                  {busyResetTours ? "Resetting..." : "Replay all tours"}
                </span>
              </Button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <Link
                href="/request-demo"
                onClick={onCloseHelp}
                className={buttonClasses({ variant: "secondary", size: "sm" })}
              >
                <PhoneCall className="w-3.5 h-3.5 text-accent" />
                <span>Book a 20-min setup call</span>
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onOpenHelp}
                className="sr-only"
              >
                Open help
              </Button>
            </div>
          </div>
        </div>
      </Drawer>
    </>
  );
}
