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
  LifeBuoy,
  X,
  ArrowRight,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { Badge } from "./Badge";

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
    hasUserPermission,
    sessionUser,
    isAuthReady,
  } = useStudySpace();
  const authReady = isAuthReady !== false;

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 30);
    return () => clearTimeout(timer);
  }, []);

  const cleanQuery = query.trim().toLowerCase();
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";

  const matchedStudents =
    authReady && !isPlatformAdmin && cleanQuery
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

  const matchedSeats =
    authReady && !isPlatformAdmin && cleanQuery
      ? seats
          .filter((seat) => seat.seatCode.toLowerCase().includes(cleanQuery))
          .slice(0, 4)
      : [];

  const navActions = (
    !authReady
      ? []
      : isPlatformAdmin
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
            label: "Student Leads & Enquiries",
            icon: UserPlus,
            href: "/leads",
            category: "Navigation",
            visible: hasUserPermission("LEAD_VIEW"),
          },
          {
            label: "Quick Add Lead (<10s)",
            icon: UserPlus,
            href: "/leads?quickAdd=1",
            category: "Actions",
            visible: hasUserPermission("LEAD_CREATE"),
          },
          {
            label: "Helpdesk Support Tickets",
            icon: LifeBuoy,
            href: "/helpdesk",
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

  const navigableHrefs = [
    ...matchedStudents.map((s) => `/students/${encodeURIComponent(s.id)}`),
    ...matchedSeats.map((seat) => `/seats?seatId=${seat.id}`),
    ...filteredNavActions.map((a) => a.href),
  ];

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onClose();
      } else if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown" && navigableHrefs.length > 0) {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % navigableHrefs.length);
      } else if (e.key === "ArrowUp" && navigableHrefs.length > 0) {
        e.preventDefault();
        setActiveIndex(
          (prev) => (prev - 1 + navigableHrefs.length) % navigableHrefs.length
        );
      } else if (e.key === "Enter" && navigableHrefs[activeIndex]) {
        e.preventDefault();
        router.push(navigableHrefs[activeIndex]);
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, router, navigableHrefs, activeIndex]);

  const handleSelectAction = (href: string) => {
    router.push(href);
    onClose();
  };

  let flatCursor = 0;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-start justify-center pt-16 sm:pt-24 px-4 bg-navy/50 backdrop-blur-xs"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick command palette"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[560px] bg-surface text-fg rounded-container elevation-2 border border-line overflow-hidden flex flex-col"
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-line bg-surface">
          <Search className="w-5 h-5 text-accent shrink-0" strokeWidth={1.75} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isPlatformAdmin
                ? "Jump to Platform Console or Settings..."
                : "Search students, seats (e.g. S-012), or pages..."
            }
            className="w-full bg-transparent text-base lg:text-sm text-fg placeholder:text-fg-3 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 inline-flex items-center justify-center rounded-control text-fg-3 hover:text-fg hover:bg-sunken transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2 space-y-3">
          {!authReady && (
            <div className="py-8 text-center text-caption text-fg-3">
              Loading workspace permissions...
            </div>
          )}

          {matchedStudents.length > 0 && (
            <div>
              <p className="text-overline uppercase tracking-[0.06em] text-fg-3 px-3 py-1">
                Students
              </p>
              <div className="space-y-0.5">
                {matchedStudents.map((s) => {
                  const idx = flatCursor++;
                  const isHighlighted = idx === activeIndex;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        router.push(`/students/${encodeURIComponent(s.id)}`);
                        onClose();
                      }}
                      className={`w-full min-h-11 flex items-center justify-between px-3 py-2 rounded-control text-left transition-colors cursor-pointer ${
                        isHighlighted
                          ? "bg-sunken text-fg"
                          : "hover:bg-sunken text-fg"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-sunken text-fg-2 flex items-center justify-center font-semibold text-caption shrink-0">
                          {s.fullName.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-secondary text-fg truncate">
                            {s.fullName}
                          </div>
                          <div className="text-caption text-fg-3 tabular-nums">
                            <span className="font-mono">{s.studentCode}</span>{" "}
                            <span>{s.phone}</span>
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-caption px-2 py-0.5 rounded-tag bg-sunken border border-line text-fg-2 shrink-0">
                        {s.activeMembership?.seatCode || "FLEX"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchedSeats.length > 0 && (
            <div>
              <p className="text-overline uppercase tracking-[0.06em] text-fg-3 px-3 py-1">
                Seats
              </p>
              <div className="space-y-0.5">
                {matchedSeats.map((seat) => {
                  const idx = flatCursor++;
                  const isHighlighted = idx === activeIndex;
                  return (
                    <button
                      key={seat.id}
                      type="button"
                      onClick={() => {
                        router.push(`/seats?seatId=${seat.id}`);
                        onClose();
                      }}
                      className={`w-full min-h-11 flex items-center justify-between px-3 py-2 rounded-control text-left transition-colors cursor-pointer ${
                        isHighlighted ? "bg-sunken" : "hover:bg-sunken"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Grid3X3
                          className="w-4 h-4 text-fg-3"
                          strokeWidth={1.75}
                        />
                        <span className="font-semibold text-secondary text-fg">
                          <span className="font-mono">{seat.seatCode}</span>{" "}
                          (Floor {seat.floor})
                        </span>
                      </div>
                      <Badge
                        variant={
                          seat.status === "AVAILABLE"
                            ? "available"
                            : seat.status === "OCCUPIED"
                            ? "occupied"
                            : "blocked"
                        }
                      >
                        {seat.status === "AVAILABLE"
                          ? "Available"
                          : seat.status === "OCCUPIED"
                          ? "Occupied"
                          : "Blocked"}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <p className="text-overline uppercase tracking-[0.06em] text-fg-3 px-3 py-1">
              Pages & Actions
            </p>
            <div className="space-y-0.5">
              {filteredNavActions.map((action) => {
                const Icon = action.icon;
                const idx = flatCursor++;
                const isHighlighted = idx === activeIndex;
                return (
                  <button
                    key={action.href}
                    type="button"
                    onClick={() => handleSelectAction(action.href)}
                    className={`w-full min-h-11 flex items-center justify-between px-3 py-2 rounded-control text-left group transition-colors cursor-pointer ${
                      isHighlighted ? "bg-sunken" : "hover:bg-sunken"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-tag bg-sunken text-fg-2 group-hover:text-accent flex items-center justify-center transition-colors">
                        <Icon className="w-4 h-4" strokeWidth={1.75} />
                      </div>
                      <span className="text-sm font-medium text-fg">
                        {action.label}
                      </span>
                    </div>
                    <ArrowRight
                      className="w-4 h-4 text-fg-3 group-hover:text-accent transition-colors"
                      strokeWidth={1.75}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-4 py-2.5 bg-sunken border-t border-line flex items-center justify-between text-caption text-fg-3">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="px-1.5 py-0.5 rounded-tag bg-surface border border-line font-mono text-overline text-fg-2">
                Esc
              </kbd>{" "}
              to close
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded-tag bg-surface border border-line font-mono text-overline text-fg-2">
                Enter
              </kbd>{" "}
              to open
            </span>
          </div>
          <span className="font-medium text-accent">StudySpace</span>
        </div>
      </div>
    </div>
  );
}
