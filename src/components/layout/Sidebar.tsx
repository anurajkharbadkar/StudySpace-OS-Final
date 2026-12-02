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
    setSelectedShiftId,
  } = useStudySpace();

  const isZenith = currentTenantId === "tenant-zenith";
  const tenantName = isZenith ? "Zenith Reading Hall" : "Apex Study Library";
  const tenantSeats = `${totalSeatsCount} Seats`;
  const activeShift = shifts.find((s) => s.id === selectedShiftId) || shifts[0];
  const occupancyPct =
    totalSeatsCount > 0 ? Math.round((occupiedSeatsCount / totalSeatsCount) * 100) : 0;

  const navItems: Array<{
    name: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    dotVariant?: "teal" | "amber" | "red";
    dotLabel?: string;
  }> = [
    {
      name: "Dashboard",
      href: "/dashboard",
      icon: LayoutDashboard,
    },
    {
      name: "Attendance",
      href: "/attendance",
      icon: CheckSquare,
      dotVariant: currentlyInsideCount > 0 ? "teal" : undefined,
      dotLabel: currentlyInsideCount > 0 ? `${currentlyInsideCount} currently inside` : undefined,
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
      dotVariant: expiringMembershipsCount > 0 ? "amber" : undefined,
      dotLabel: expiringMembershipsCount > 0 ? `${expiringMembershipsCount} expiring` : undefined,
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
      dotVariant: duesOutstandingCount > 0 ? "red" : undefined,
      dotLabel: duesOutstandingCount > 0 ? `${duesOutstandingCount} pending dues` : undefined,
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
                    : "text-slate-300 hover:text-white hover:bg-white/10"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 transition-transform group-hover:scale-110 ${
                      isActive ? "text-white" : "text-slate-400"
                    }`}
                  />
                  <span className="relative inline-flex items-center">
                    {item.dotVariant && (
                      <span
                        title={item.dotLabel}
                        aria-label={item.dotLabel}
                        className={`absolute -top-0.5 -left-2 w-1.5 h-1.5 rounded-full ${
                          isActive
                            ? "bg-white"
                            : item.dotVariant === "teal"
                            ? "bg-[#2DD4BF]"
                            : item.dotVariant === "amber"
                            ? "bg-amber-400"
                            : "bg-rose-400"
                        }`}
                      />
                    )}
                    <span>{item.name}</span>
                  </span>
                </div>
              </Link>
            );
          })}
        </nav>

        {/* Shift Live Indicator */}
        <div className="p-3 mx-3 mb-3 rounded-xl bg-white/5 border border-white/10">
          <div className="flex items-center justify-between text-xs gap-2">
            <label htmlFor="sidebar-shift-select" className="text-slate-400 shrink-0">
              Current Shift:
            </label>
            <select
              id="sidebar-shift-select"
              aria-label="Current Shift"
              value={activeShift?.id || selectedShiftId}
              onChange={(e) => setSelectedShiftId(e.target.value)}
              className="bg-transparent text-white font-semibold font-mono tabular-nums text-xs text-right min-w-0 flex-1 cursor-pointer rounded px-1 py-0.5 hover:bg-white/10 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00A896]"
            >
              {shifts.map((s) => (
                <option key={s.id} value={s.id} className="bg-[#0D2137] text-white">
                  {s.code} ({s.startTime})
                </option>
              ))}
            </select>
          </div>
          <Link
            href="/seats"
            onClick={onClose}
            className="block group mt-2 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00A896] rounded"
            title="Open Seat Map for current shift"
          >
            <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-[#00A896] h-full transition-all duration-300 group-hover:bg-[#2DD4BF]"
                style={{ width: `${occupancyPct}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-slate-400 group-hover:text-slate-200 transition-colors mt-1.5">
              <span>Occupancy Rate</span>
              <span className="font-mono tabular-nums text-[#00A896] group-hover:text-[#2DD4BF]">
                {occupancyPct}% ({occupiedSeatsCount}/{totalSeatsCount})
              </span>
            </div>
          </Link>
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
