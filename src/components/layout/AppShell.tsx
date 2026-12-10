"use client";

import React, { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Sidebar from "./Sidebar";
import TopNavbar from "./TopNavbar";
import { MobileBottomNav } from "./MobileBottomNav";
import { ReceiptModal } from "@/components/ui/ReceiptModal";
import { CommandPalette } from "@/components/ui/CommandPalette";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { useStudySpace } from "@/context/StudySpaceContext";
import {
  TopbarActionsProvider,
  useOptionalTopbarActions,
} from "@/context/TopbarActionsContext";
import { CheckCircle2, AlertTriangle, Info, X, Plus } from "lucide-react";

function MobileFabSlot() {
  const topbarActions = useOptionalTopbarActions();
  const fab = topbarActions?.config.fab;
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        setKeyboardOpen(true);
      }
    };
    const onFocusOut = () => {
      setTimeout(() => {
        const tag = document.activeElement?.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
          setKeyboardOpen(false);
        }
      }, 80);
    };
    window.addEventListener("focusin", onFocusIn);
    window.addEventListener("focusout", onFocusOut);
    return () => {
      window.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  if (!fab || fab.hidden || keyboardOpen) return null;

  const fabClasses =
    "lg:hidden fixed right-4 bottom-[calc(74px+env(safe-area-inset-bottom))] z-30 w-12 h-12 rounded-full bg-[#00A896] hover:bg-[#008f80] active:scale-95 text-white shadow-lg shadow-[#00A896]/30 flex items-center justify-center transition-transform cursor-pointer";

  if (fab.href) {
    return (
      <Link
        href={fab.href}
        aria-label={fab.label}
        title={fab.label}
        className={fabClasses}
      >
        <Plus className="w-5 h-5" />
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={fab.onClick}
      aria-label={fab.label}
      title={fab.label}
      className={fabClasses}
    >
      <Plus className="w-5 h-5" />
    </button>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <TopbarActionsProvider>
      <Suspense fallback={<div className="min-h-dvh bg-[#F8FAFC]" />}>
        <AppShellInner>{children}</AppShellInner>
      </Suspense>
    </TopbarActionsProvider>
  );
}

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isDetailSubpage = Boolean(pathname && /^\/students\/[^/]+$/.test(pathname));
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const {
    activeReceipt,
    setActiveReceipt,
    toast,
    clearToast,
    isAuthReady,
    sessionUser,
  } = useStudySpace();
  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const isAllowedPlatformRoute =
    Boolean(pathname) &&
    (pathname.startsWith("/admin") || pathname.startsWith("/settings"));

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

  return (
    <div className="min-h-dvh flex flex-col bg-[#F8FAFC]">
      {/* Modern Sidebar */}
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Main Container offset by sidebar width on large viewports */}
      <div className="lg:pl-64 flex flex-col flex-1 min-w-0">
        {!isDetailSubpage && (
          <TopNavbar
            onMenuClick={() => setSidebarOpen(true)}
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          />
        )}

        <main
          className={`flex-1 min-w-0 px-4 pt-3 pb-4 sm:p-6 lg:p-8 lg:pb-8 max-w-[1200px] w-full mx-auto animate-in fade-in duration-200 ${
            isDetailSubpage
              ? "pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
              : "pb-[calc(8rem+env(safe-area-inset-bottom))] sm:pb-[calc(8rem+env(safe-area-inset-bottom))]"
          }`}
        >
          {!authReady ? (
            <div
              data-testid="auth-loading-skeleton"
              aria-busy="true"
              aria-label="Loading workspace"
              className="space-y-4 animate-pulse"
            >
              <div className="h-7 w-48 rounded-lg bg-slate-200/80" />
              <div className="h-24 rounded-2xl bg-slate-200/70" />
              <div className="h-48 rounded-2xl bg-slate-100/90 border border-slate-200/60" />
            </div>
          ) : isPlatformAdmin && !isAllowedPlatformRoute ? (
            <AccessRestrictedCard
              title="Platform Admin Console Scope"
              description="Platform Admin accounts manage SaaS tenants and leads from the Platform Console rather than an individual library branch."
              backHref="/admin"
              backLabel="Back to Platform Console"
            />
          ) : (
            children
          )}
        </main>
      </div>

      {/* Mobile Floating Primary Action (+) */}
      {!isDetailSubpage && <MobileFabSlot />}

      {/* Mobile 5-Tab Bottom Navigation */}
      {!isDetailSubpage && (
        <MobileBottomNav onMoreClick={() => setSidebarOpen(true)} />
      )}

      {/* Spotlight Command Palette */}
      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
      />

      {/* Enterprise Toast Notification */}
      {toast && (
        <div
          role="alert"
          className={`fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] lg:bottom-6 left-4 right-4 lg:left-auto lg:right-6 lg:max-w-md z-[60] flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl border text-sm font-medium transition-all duration-200 animate-in slide-in-from-bottom-2 ${
            toast.type === "error"
              ? "bg-red-950 text-red-100 border-red-700 shadow-red-950/20"
              : toast.type === "success"
              ? "bg-[#0D2137] text-white border-emerald-500 shadow-slate-900/20"
              : toast.type === "warning"
              ? "bg-amber-950 text-amber-100 border-amber-600 shadow-amber-950/20"
              : "bg-[#0D2137] text-slate-100 border-slate-700 shadow-slate-900/20"
          }`}
        >
          {toast.type === "error" ? (
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
          ) : toast.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : toast.type === "warning" ? (
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
          ) : (
            <Info className="w-5 h-5 text-cyan-400 shrink-0" />
          )}
          <span className="flex-1">{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action?.onClick();
                clearToast();
              }}
              className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              {toast.action.label}
            </button>
          )}
          <button
            onClick={clearToast}
            className="min-w-[44px] min-h-[44px] -my-2 -mr-2 flex items-center justify-center rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors shrink-0 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Global Receipt Modal when active */}
      <ReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
    </div>
  );
}
