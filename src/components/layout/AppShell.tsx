"use client";

import React, { useState, useEffect } from "react";
import Sidebar from "./Sidebar";
import TopNavbar from "./TopNavbar";
import { MobileBottomNav } from "./MobileBottomNav";
import { ReceiptModal } from "@/components/ui/ReceiptModal";
import { CommandPalette } from "@/components/ui/CommandPalette";
import { useStudySpace } from "@/context/StudySpaceContext";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const { activeReceipt, setActiveReceipt, toast, clearToast } = useStudySpace();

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
        <TopNavbar
          onMenuClick={() => setSidebarOpen(true)}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        />

        <main className="flex-1 min-w-0 p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-[calc(6rem+env(safe-area-inset-bottom))] lg:p-8 lg:pb-8 max-w-7xl w-full mx-auto animate-in fade-in duration-200">
          {children}
        </main>
      </div>

      {/* Mobile 5-Tab Bottom Navigation */}
      <MobileBottomNav onMoreClick={() => setSidebarOpen(true)} />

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
