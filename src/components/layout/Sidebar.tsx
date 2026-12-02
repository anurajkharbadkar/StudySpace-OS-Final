"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Grid3X3,
  CheckSquare,
  CreditCard,
  UserPlus,
  BookOpen,
  ChevronRight,
  ShieldCheck,
  Receipt,
  Wallet,
  BarChart3,
  Settings,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";

export default function Sidebar({ isOpen, onClose }: { isOpen?: boolean; onClose?: () => void }) {
  const pathname = usePathname();
  const {
    expiringMembershipsCount,
    currentlyInsideCount,
    duesOutstandingCount,
    currentTenantId,
    currentRole,
    occupiedSeatsCount,
    totalSeatsCount,
    shifts,
    selectedShiftId,
  } = useStudySpace();

  const isZenith = currentTenantId === "tenant-zenith";
  const tenantName = isZenith ? "Zenith Reading Hall" : "Apex Study Library";
  const tenantSeats = `${totalSeatsCount} Seats`;
  const activeShift = shifts.find((s) => s.id === selectedShiftId) || shifts[0];
  const occupancyPct =
    totalSeatsCount > 0 ? Math.round((occupiedSeatsCount / totalSeatsCount) * 100) : 0;

  const navItems = [
    {
      name: "Dashboard",
      href: "/",
      icon: LayoutDashboard,
    },
    {
      name: "Attendance",
      href: "/attendance",
      icon: CheckSquare,
      badge: currentlyInsideCount > 0 ? `${currentlyInsideCount}` : undefined,
      badgeVariant: "teal",
    },
    {
      name: "Seat Map",
      href: "/seats",
      icon: Grid3X3,
    },
    {
      name: "Students",
      href: "/students",
      icon: Users,
      badge: expiringMembershipsCount > 0 ? `${expiringMembershipsCount} exp` : undefined,
      badgeVariant: "amber",
    },
    {
      name: "Memberships",
      href: "/memberships",
      icon: Receipt,
    },
    {
      name: "Payments & Ledger",
      href: "/payments",
      icon: CreditCard,
      badge: duesOutstandingCount > 0 ? `${duesOutstandingCount} dues` : undefined,
      badgeVariant: "red",
    },
    {
      name: "Expenses",
      href: "/expenses",
      icon: Wallet,
    },
    {
      name: "Reports & Exports",
      href: "/reports",
      icon: BarChart3,
    },
    {
      name: "Settings & Roles",
      href: "/settings",
      icon: Settings,
    },
    {
      name: "New Admission",
      href: "/admissions/new",
      icon: UserPlus,
      highlight: true,
    },
  ];

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-[#0D2137]/60 z-40 lg:hidden backdrop-blur-xs"
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-40 w-64 bg-[#0D2137] text-white flex flex-col transition-transform duration-200 ease-in-out lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 flex items-center px-6 gap-3 border-b border-white/10 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-[#00A896] flex items-center justify-center shadow-lg shadow-[#00A896]/20">
            <BookOpen className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-bold text-base tracking-tight flex items-center gap-1.5">
              <span>StudySpace</span>
              <span className="text-[10px] font-bold uppercase tracking-wider bg-[#00A896]/30 text-[#00A896] px-1.5 py-0.2 rounded border border-[#00A896]/40">
                OS
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-medium">Study Library Suite</p>
          </div>
        </div>

        {/* Tenant Card */}
        <div className="p-4 mx-3 my-3 rounded-xl bg-white/5 border border-white/10">
          <div className="flex items-center justify-between">
            <div className="truncate">
              <p className="text-xs font-semibold text-white truncate">{tenantName}</p>
              <p className="text-[11px] text-[#00A896] flex items-center gap-1 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                Branch #1 | Active
              </p>
            </div>
            <span className="text-[10px] text-slate-400 font-mono tabular-nums bg-white/10 px-1.5 py-0.5 rounded">
              {tenantSeats}
            </span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all group ${
                  isActive
                    ? "bg-[#00A896] text-white shadow-md shadow-[#00A896]/25 font-semibold"
                    : item.highlight
                    ? "text-[#99E2D8] bg-[#00A896]/15 hover:bg-[#00A896]/25 border border-[#00A896]/30"
                    : "text-slate-300 hover:text-white hover:bg-white/10"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 transition-transform group-hover:scale-110 ${
                      isActive ? "text-white" : item.highlight ? "text-[#00A896]" : "text-slate-400"
                    }`}
                  />
                  <span>{item.name}</span>
                </div>

                {item.badge && (
                  <span
                    className={`text-[11px] px-1.5 py-0.5 rounded-full font-bold ${
                      item.badgeVariant === "teal"
                        ? "bg-[#00A896]/20 text-[#99E2D8] border border-[#00A896]/30"
                        : item.badgeVariant === "amber"
                        ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                        : "bg-red-500/20 text-red-300 border border-red-500/30"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Shift Live Indicator */}
        <div className="p-3 mx-3 mb-3 rounded-xl bg-white/5 border border-white/5">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-slate-400">Current Shift:</span>
            <span className="font-semibold text-white truncate font-mono tabular-nums">
              {activeShift ? `${activeShift.code} (${activeShift.startTime})` : "Morning"}
            </span>
          </div>
          <div className="w-full bg-white/10 h-1.5 rounded-full mt-2 overflow-hidden">
            <div className="bg-[#00A896] h-full transition-all duration-300" style={{ width: `${occupancyPct}%` }} />
          </div>
          <div className="flex justify-between text-[10px] text-slate-400 mt-1.5">
            <span>Occupancy Rate</span>
            <span className="font-mono tabular-nums text-[#00A896]">
              {occupancyPct}% ({occupiedSeatsCount}/{totalSeatsCount})
            </span>
          </div>
        </div>

        {/* Staff / Operator Profile Footer */}
        <div className="p-4 border-t border-white/10 flex items-center justify-between shrink-0 bg-[#081625]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-[#132A45] border border-white/20 flex items-center justify-center font-bold text-xs text-[#00A896]">
              {currentRole === "RECEPTIONIST" || currentRole === "FRONT_DESK_OPERATOR" ? "OP" : "OW"}
            </div>
            <div className="truncate">
              <p className="text-xs font-semibold text-white">StudySpace Desk</p>
              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-[#00A896]" />
                {currentRole}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500" />
        </div>
      </aside>
    </>
  );
}
