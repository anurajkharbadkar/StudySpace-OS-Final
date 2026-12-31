"use client";

import React, { Suspense, useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { prewarmDashboardFetch } from "@/lib/dashboard-client-cache";
import Sidebar from "./Sidebar";
import TopNavbar from "./TopNavbar";
import { MobileBottomNav } from "./MobileBottomNav";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { WorkspaceGuideKit } from "@/components/onboarding/WorkspaceGuideKit";

const CommandPalette = dynamic(
  () => import("@/components/ui/CommandPalette").then((m) => m.CommandPalette),
  { ssr: false }
);
const ReceiptModal = dynamic(
  () => import("@/components/ui/ReceiptModal").then((m) => m.ReceiptModal),
  { ssr: false }
);
const ForcePasswordChangeModal = dynamic(
  () =>
    import("@/components/auth/ForcePasswordChangeModal").then(
      (m) => m.ForcePasswordChangeModal
    ),
  { ssr: false }
);
import { Button } from "@/components/ui/Button";
import { useStudySpace } from "@/context/StudySpaceContext";
import { resolveDisabledModuleForPath } from "@/lib/domain/workspace-modules";
import {
  TopbarActionsProvider,
  useOptionalTopbarActions,
} from "@/context/TopbarActionsContext";
import { CheckCircle2, AlertTriangle, Info, ChevronUp, X } from "lucide-react";

export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <TopbarActionsProvider>
      <Suspense fallback={<div className="min-h-dvh bg-page" />}>
        <AppShellInner>{children}</AppShellInner>
      </Suspense>
    </TopbarActionsProvider>
  );
}

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const topbarActions = useOptionalTopbarActions();
  const isDetailSubpage = Boolean(
    pathname &&
      (/^\/students\/[^/]+$/.test(pathname) || /^\/leads\/[^/]+$/.test(pathname))
  );
  const chromeMode =
    topbarActions?.config.chromeMode ??
    (pathname?.startsWith("/setup")
      ? "fullscreen"
      : isDetailSubpage
        ? "focused-mobile"
        : "default");
  const isFullscreen = chromeMode === "fullscreen";
  const isFocusedMobile = chromeMode === "focused-mobile";
  const hideBottomChrome = isFullscreen || isFocusedMobile || isDetailSubpage;
  const stickyRailVisible = Boolean(topbarActions?.stickyMeta?.railVisible);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [toastExpanded, setToastExpanded] = useState(false);
  const [toastCanExpand, setToastCanExpand] = useState(false);
  const toastTextRef = useRef<HTMLSpanElement | null>(null);
  const {
    activeReceipt,
    setActiveReceipt,
    toast,
    clearToast,
    isAuthReady,
    sessionUser,
    tenantMeta,
    modules,
    refreshSessionUser,
    logout,
    showToast,
  } = useStudySpace();
  const authReady = isAuthReady !== false;
  const isTestEnv =
    process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
  const isUnauthenticatedBrowser =
    !isTestEnv && authReady && !sessionUser;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";

  // Pre-start /api/dashboard in parallel with /api/data bootstrap when reloading /dashboard
  useEffect(() => {
    if (!isTestEnv && !authReady && pathname === "/dashboard") {
      prewarmDashboardFetch("ALL");
    }
  }, [isTestEnv, authReady, pathname]);
  const disabledModule =
    authReady && !isPlatformAdmin
      ? resolveDisabledModuleForPath(pathname, modules)
      : null;

  useEffect(() => {
    setToastExpanded(false);
    if (!toast) {
      setToastCanExpand(false);
      return;
    }
    const measure = () => {
      const el = toastTextRef.current;
      if (!el) return;
      if (el.clientWidth > 0) {
        setToastCanExpand(el.scrollWidth > el.clientWidth + 1);
      } else {
        setToastCanExpand(toast.message.length > 44);
      }
    };
    const frame = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
    };
  }, [toast]);
  const isAllowedPlatformRoute =
    Boolean(pathname) &&
    (pathname.startsWith("/admin") ||
      pathname.startsWith("/settings") ||
      pathname.startsWith("/more"));
  const requiresSubscriptionPayment =
    authReady &&
    !isPlatformAdmin &&
    Boolean(tenantMeta?.requiresInitialPayment);
  const isBillingAllowedRoute =
    Boolean(pathname) &&
    (pathname.startsWith("/subscription") ||
      pathname.startsWith("/settings") ||
      pathname.startsWith("/more"));

  // Global Cmd+K / Ctrl+K keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Redirect immediately to /login if workspace shell loads unauthenticated (e.g. bfcache or expired cookie)
  useEffect(() => {
    if (isUnauthenticatedBrowser && typeof window !== "undefined") {
      window.location.replace("/login");
    }
  }, [isUnauthenticatedBrowser]);

  if (isUnauthenticatedBrowser) {
    return (
      <div className="min-h-dvh bg-page flex items-center justify-center p-4 text-secondary text-fg-2">
        Redirecting to sign in...
      </div>
    );
  }

  return (
    <div
      data-sticky-rail-open={stickyRailVisible ? "true" : "false"}
      className="min-h-dvh flex flex-col bg-page"
    >
      {/* Sidebar (256px desktop, 72px tablet landscape icon rail, slide-over drawer < lg) */}
      {!isFullscreen && (
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      )}

      {/* Main Container offset by rail/sidebar width unless fullscreen */}
      <div
        className={`flex flex-col flex-1 min-w-0 ${
          isFullscreen ? "" : "lg:pl-[72px] xl:pl-[256px]"
        }`}
      >
        {!isFullscreen && !isDetailSubpage && (
          <div
            className={`sticky top-0 z-30 ${
              isFocusedMobile ? "hidden lg:block" : ""
            }`}
          >
            <TopNavbar
              onMenuClick={() => setSidebarOpen(true)}
              onOpenCommandPalette={() => setCommandPaletteOpen(true)}
              onOpenHelp={() => setHelpOpen(true)}
            />
          </div>
        )}

        {!isFullscreen && !isPlatformAdmin && (
          <WorkspaceGuideKit
            helpOpen={helpOpen}
            onCloseHelp={() => setHelpOpen(false)}
            onOpenHelp={() => setHelpOpen(true)}
          />
        )}

        <main
          className={`flex-1 min-w-0 w-full ${
            isFullscreen
              ? "flex flex-col p-0"
              : hideBottomChrome
              ? "mx-auto px-3.5 pt-4 sm:px-6 sm:pt-6 lg:p-8 max-w-[1280px] pb-[calc(1.5rem+env(safe-area-inset-bottom))] lg:pb-8"
              : "mx-auto px-3.5 pt-4 sm:px-6 sm:pt-6 lg:p-8 max-w-[1280px] pb-[calc(100px+env(safe-area-inset-bottom))] lg:pb-8"
          }`}
        >
          {!authReady ? (
            <div
              data-testid="auth-loading-skeleton"
              aria-busy="true"
              aria-label="Loading workspace"
              className="space-y-4 animate-pulse"
            >
              <div className="h-7 w-48 rounded-control bg-sunken" />
              <div className="h-24 rounded-container bg-sunken" />
              <div className="h-48 rounded-container bg-sunken border border-line" />
            </div>
          ) : isPlatformAdmin && !isAllowedPlatformRoute ? (
            <AccessRestrictedCard
              title="Platform Admin Console Scope"
              description="Platform Admin accounts manage SaaS tenants and enquiries from the Platform Console rather than an individual library branch."
              backHref="/admin"
              backLabel="Back to Platform Console"
            />
          ) : requiresSubscriptionPayment && !isBillingAllowedRoute ? (
            <AccessRestrictedCard
              title="Complete Subscription Payment"
              description="Your library workspace is created and ready. Complete your Cashfree subscription payment to unlock daily operations."
              backHref="/subscription"
              backLabel="Complete Payment"
            />
          ) : disabledModule ? (
            <AccessRestrictedCard
              title={`${disabledModule.label} is turned off`}
              description={`Turn on ${disabledModule.label} in Settings or Guided Setup whenever your library needs it.`}
              backHref="/settings?section=modules"
              backLabel="Manage Modules"
            />
          ) : (
            children
          )}
        </main>
      </div>

      {/* Mobile 5-Tab Bottom Navigation (with center Quick actions button) */}
      {!hideBottomChrome && <MobileBottomNav />}

      {/* Spotlight Command Palette */}
      {commandPaletteOpen && (
        <CommandPalette
          isOpen={commandPaletteOpen}
          onClose={() => setCommandPaletteOpen(false)}
        />
      )}

      {/* Toast Notification (layer z-70) */}
      {toast && (
        <div
          role={toast.type === "error" ? "alert" : "status"}
          aria-live="polite"
          className={`fixed lg:bottom-6 left-4 right-4 lg:left-auto lg:right-6 lg:max-w-[400px] mx-auto lg:mx-0 z-[70] flex ${
            toastExpanded ? "items-start" : "items-center"
          } gap-2.5 px-4 py-3 rounded-control bg-night text-white border border-white/15 shadow-lift text-row font-medium transition-opacity duration-[180ms] ${
            hideBottomChrome
              ? "bottom-[calc(1rem+env(safe-area-inset-bottom))]"
              : "bottom-[calc(84px+env(safe-area-inset-bottom))]"
          }`}
        >
          <span className={toastExpanded ? "mt-0.5 shrink-0" : "shrink-0"}>
            {toast.type === "error" ? (
              <AlertTriangle
                className="w-4 h-4 text-bad-dot"
                strokeWidth={1.75}
              />
            ) : toast.type === "success" ? (
              <CheckCircle2
                className="w-4 h-4 text-ok-dot"
                strokeWidth={1.75}
              />
            ) : toast.type === "warning" ? (
              <AlertTriangle
                className="w-4 h-4 text-lamp"
                strokeWidth={1.75}
              />
            ) : (
              <Info className="w-4 h-4 text-accent" strokeWidth={1.75} />
            )}
          </span>
          <span
            ref={toastTextRef}
            className={
              toastExpanded
                ? "flex-1 min-w-0 whitespace-normal break-words leading-snug"
                : "flex-1 min-w-0 truncate"
            }
          >
            {toast.message}
          </span>
          {toast.action && (
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={() => {
                toast.action?.onClick();
                clearToast();
              }}
              className="!px-2 !py-1 !text-white !underline whitespace-nowrap shrink-0"
            >
              {toast.action.label}
            </Button>
          )}
          {(toastCanExpand || toastExpanded) && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setToastExpanded((prev) => !prev)}
              className="!w-9 !h-9 -my-1 !text-white/75 hover:!text-white hover:!bg-white/10 shrink-0"
              aria-label={toastExpanded ? "Collapse message" : "View full message"}
              aria-expanded={toastExpanded}
              title={toastExpanded ? "Collapse message" : "View full message"}
            >
              <ChevronUp
                className={`w-4 h-4 transition-transform duration-[150ms] ${
                  toastExpanded ? "rotate-180" : ""
                }`}
                strokeWidth={1.75}
              />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={clearToast}
            className="!w-9 !h-9 -my-1 -mr-1 !text-white/75 hover:!text-white hover:!bg-white/10 shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </Button>
        </div>
      )}

      {/* Mandatory first-login password change overlay */}
      {authReady &&
        sessionUser?.authenticatedByCookie &&
        sessionUser?.mustChangePassword && (
          <ForcePasswordChangeModal
            fullName={sessionUser.fullName}
            onUpdated={refreshSessionUser}
            onLogout={logout}
            onNotify={showToast}
          />
        )}

      {/* Global Receipt Modal when active */}
      {activeReceipt && (
        <ReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
      )}
    </div>
  );
}
