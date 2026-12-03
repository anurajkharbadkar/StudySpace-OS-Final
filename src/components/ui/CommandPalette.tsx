"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  LayoutDashboard,
  UserPlus,
  Grid3X3,
  CheckSquare,
  CreditCard,
  Receipt,
  Wallet,
  BarChart3,
  Settings,
  ShieldCheck,
  Users,
  Building2,
  X,
  ArrowRight,
  ArrowLeftRight,
  Sparkles,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
  if (!isOpen) return null;
  return <CommandPaletteInner onClose={onClose} />;
}

function CommandPaletteInner({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const {
    students,
    seats,
    currentTenantId,
    setCurrentTenantId,
    currentRole,
    setCurrentRole,
    hasUserPermission,
    sessionUser,
    showToast,
  } = useStudySpace();

  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, []);

  // Global keydown listener for Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onClose();
      } else if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const cleanQuery = query.trim().toLowerCase();
  const isPlatformAdmin = sessionUser?.canonicalRole === "PLATFORM_ADMIN";

  // Search matched students (tenant operators only)
  const matchedStudents =
    !isPlatformAdmin && cleanQuery
      ? students
          .filter(
            (s) =>
              s.fullName.toLowerCase().includes(cleanQuery) ||
              s.phone.includes(cleanQuery) ||
              s.studentCode.toLowerCase().includes(cleanQuery) ||
              (s.activeMembership?.seatCode &&
                s.activeMembership.seatCode.toLowerCase().includes(cleanQuery))
          )
          .slice(0, 4)
      : [];

  // Search matched seats (tenant operators only)
  const matchedSeats =
    !isPlatformAdmin && cleanQuery
      ? seats
          .filter((seat) => seat.seatCode.toLowerCase().includes(cleanQuery))
          .slice(0, 4)
      : [];

  // Navigation actions gated by active user permissions
  const navActions = (
    isPlatformAdmin
      ? [
          {
            label: "Platform Console (Tenants & Leads)",
            icon: ShieldCheck,
            href: "/admin",
            category: "Navigation",
            visible: true,
          },
          {
            label: "Account & Preferences (Settings)",
            icon: Settings,
            href: "/settings",
            category: "Navigation",
            visible: true,
          },
        ]
      : [
          {
            label: "Operations Dashboard",
            icon: LayoutDashboard,
            href: "/dashboard",
            category: "Navigation",
            visible: true,
          },
          {
            label: "New Student Admission",
            icon: UserPlus,
            href: "/admissions/new",
            category: "Actions",
            visible: hasUserPermission("ADMISSION_CREATE"),
          },
          {
            label: "Attendance Terminal (Fast Check-in/out)",
            icon: CheckSquare,
            href: "/attendance",
            category: "Actions",
            visible: true,
          },
          {
            label: "Interactive Seat Map",
            icon: Grid3X3,
            href: "/seats",
            category: "Navigation",
            visible: true,
          },
          {
            label: "Students Registry",
            icon: Users,
            href: "/students",
            category: "Navigation",
            visible: true,
          },
          {
            label: "Membership Lifecycles & Pause",
            icon: Receipt,
            href: "/memberships",
            category: "Navigation",
            visible: true,
          },
          {
            label: "Payments Ledger & Dues",
            icon: CreditCard,
            href: "/payments",
            category: "Navigation",
            visible: true,
          },
          {
            label: "Operating Expenses",
            icon: Wallet,
            href: "/expenses",
            category: "Navigation",
            visible:
              hasUserPermission("EXPENSE_CREATE") ||
              hasUserPermission("REPORTS_FINANCIAL_VIEW"),
          },
          {
            label: "Reports & CSV Exports",
            icon: BarChart3,
            href: "/reports",
            category: "Navigation",
            visible:
              hasUserPermission("REPORTS_FINANCIAL_VIEW") ||
              hasUserPermission("CSV_EXPORT"),
          },
          {
            label: "Settings & Profile",
            icon: Settings,
            href: "/settings",
            category: "Navigation",
            visible: true,
          },
        ]
  ).filter((a) => a.visible);

  const filteredNavActions = cleanQuery
    ? navActions.filter((a) => a.label.toLowerCase().includes(cleanQuery))
    : navActions.slice(0, 6);

  const handleSelectAction = (href: string) => {
    router.push(href);
    onClose();
  };

  const handleToggleTenant = () => {
    const next = currentTenantId === "tenant-apex" ? "tenant-zenith" : "tenant-apex";
    setCurrentTenantId(next);
    showToast(`Switched active tenant to: ${next === "tenant-zenith" ? "Zenith Reading Hall" : "Apex Study Library"}`, "info");
    onClose();
  };

  const handleToggleRole = () => {
    const next = currentRole === "OWNER" ? "RECEPTIONIST" : "OWNER";
    setCurrentRole(next);
    showToast(`Switched active role to: ${next}`, "info");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-[#090D16]/60 backdrop-blur-md animate-in fade-in duration-150">
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100 bg-slate-50/50">
          <Search className="w-5 h-5 text-[#00A896] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isPlatformAdmin
                ? "Jump to Platform Console or Settings..."
                : "Type a command, student name, seat (e.g. S-012), or page..."
            }
            className="w-full bg-transparent text-sm sm:text-base text-slate-800 placeholder-slate-400 focus:outline-hidden"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results Container */}
        <div className="max-h-[380px] overflow-y-auto p-2 space-y-3">
          {/* Matched Students */}
          {matchedStudents.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-3 py-1">
                Students
              </p>
              <div className="space-y-0.5">
                {matchedStudents.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      router.push(`/students?search=${encodeURIComponent(s.fullName)}`);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-[#E6F7F5]/60 hover:text-[#00877A] group transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-[#E6F7F5] text-[#00A896] flex items-center justify-center font-bold text-xs">
                        {s.fullName.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-semibold text-xs sm:text-sm text-slate-800 group-hover:text-[#00877A]">
                          {s.fullName}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {s.studentCode} | {s.phone}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600 group-hover:bg-[#00A896]/10 group-hover:text-[#00A896]">
                      {s.activeMembership?.seatCode || "FLEX"}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Matched Seats */}
          {matchedSeats.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-3 py-1">
                Seats & Desks
              </p>
              <div className="space-y-0.5">
                {matchedSeats.map((seat) => (
                  <button
                    key={seat.id}
                    onClick={() => {
                      router.push(`/seats?seatId=${seat.id}`);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <Grid3X3 className="w-4 h-4 text-slate-400" />
                      <span className="font-bold text-xs sm:text-sm text-slate-800">
                        {seat.seatCode} (Floor {seat.floor})
                      </span>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                        seat.status === "AVAILABLE"
                          ? "bg-emerald-50 text-emerald-700"
                          : seat.status === "OCCUPIED"
                          ? "bg-blue-50 text-blue-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {seat.status}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quick Actions & Navigation */}
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-3 py-1">
              Quick Actions & Shortcuts
            </p>
            <div className="space-y-0.5">
              {filteredNavActions.map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.href}
                    onClick={() => handleSelectAction(action.href)}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-slate-100/80 group transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-slate-100 group-hover:bg-[#00A896]/10 text-slate-500 group-hover:text-[#00A896] flex items-center justify-center transition-colors">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-xs sm:text-sm font-medium text-slate-700 group-hover:text-slate-900">
                        {action.label}
                      </span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#00A896] transition-colors" />
                  </button>
                );
              })}

              {/* Instant Controls (Unauthenticated local demo only) */}
              {!sessionUser?.authenticatedByCookie && (
                <button
                  onClick={handleToggleTenant}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-purple-50 group transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <span className="text-xs sm:text-sm font-medium text-slate-700 group-hover:text-purple-900 flex items-center gap-1.5">
                      <span>Switch Active Library (Apex</span>
                      <ArrowLeftRight className="w-3.5 h-3.5 text-purple-600" />
                      <span>Zenith)</span>
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-purple-600 font-semibold">
                    {currentTenantId === "tenant-apex" ? "Apex" : "Zenith"}
                  </span>
                </button>
              )}

              {!sessionUser?.authenticatedByCookie && (
                <button
                  onClick={handleToggleRole}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-blue-50 group transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <span className="text-xs sm:text-sm font-medium text-slate-700 group-hover:text-blue-900 flex items-center gap-1.5">
                      <span>Toggle Role (Owner</span>
                      <ArrowLeftRight className="w-3.5 h-3.5 text-blue-600" />
                      <span>Receptionist)</span>
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-blue-600 font-semibold">
                    {currentRole}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Footer Shortcut Hints */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
          <div className="flex items-center gap-3">
            <span><kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-slate-600 text-[10px]">ESC</kbd> to close</span>
            <span><kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-slate-600 text-[10px]">↵</kbd> to select</span>
          </div>
          <span className="font-medium text-[#00A896]">StudySpace Spotlight</span>
        </div>
      </div>
    </div>
  );
}

