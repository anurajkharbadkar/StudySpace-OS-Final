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
import { Button } from "./Button";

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
    modules,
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
            visible: modules?.attendance !== false,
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
            visible: modules?.leads !== false && hasUserPermission("LEAD_VIEW"),
          },
          {
            label: "Quick Add Lead (<10s)",
            icon: UserPlus,
            href: "/leads?quickAdd=1",
            category: "Actions",
            visible: modules?.leads !== false && hasUserPermission("LEAD_CREATE"),
          },
          {
            label: "Helpdesk Support Tickets",
            icon: LifeBuoy,
            href: "/helpdesk",
            category: "Navigation",
            visible: modules?.helpdesk !== false,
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
              modules?.expenses !== false &&
              (hasUserPermission("EXPENSE_CREATE") ||
                hasUserPermission("REPORTS_FINANCIAL_VIEW")),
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
      className="fixed inset-0 z-[70] flex items-start justify-center pt-16 sm:pt-24 px-4 bg-night/50 backdrop-blur-xs"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick command palette"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[560px] bg-surface text-ink rounded-card shadow-lift border border-line overflow-hidden flex flex-col"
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
            className="w-full bg-transparent text-input text-ink placeholder:text-ink-3 focus:outline-none"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </Button>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2 space-y-3">
          {!authReady && (
            <div className="py-8 text-center text-caption text-ink-3">
              Loading workspace permissions...
            </div>
          )}

          {matchedStudents.length > 0 && (
            <div>
              <p className="text-overline uppercase tracking-[0.07em] text-ink-3 px-3 py-1 font-bold">
                Students
              </p>
              <div className="space-y-0.5">
                {matchedStudents.map((s) => {
                  const idx = flatCursor++;
                  const isHighlighted = idx === activeIndex;
                  return (
                    <Button
                      key={s.id}
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        router.push(`/students/${encodeURIComponent(s.id)}`);
                        onClose();
                      }}
                      className={`w-full !min-h-12 !justify-between !px-3 !py-2 !border-0 ${
                        isHighlighted
                          ? "!bg-sunken !text-ink"
                          : "hover:!bg-sunken !text-ink"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-accent-soft text-accent flex items-center justify-center font-semibold text-caption shrink-0">
                          {s.fullName.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0 text-left">
                          <div className="font-semibold text-row text-ink truncate">
                            {s.fullName}
                          </div>
                          <div className="text-caption text-ink-3 tabular-nums">
                            <span className="font-mono">{s.studentCode}</span>{" "}
                            <span>{s.phone}</span>
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-caption px-2 py-0.5 rounded-tag bg-sunken border border-line text-ink-2 shrink-0">
                        {s.activeMembership?.seatCode || "FLEX"}
                      </span>
                    </Button>
                  );
                })}
              </div>
            </div>
          )}

          {matchedSeats.length > 0 && (
            <div>
              <p className="text-overline uppercase tracking-[0.07em] text-ink-3 px-3 py-1 font-bold">
                Seats
              </p>
              <div className="space-y-0.5">
                {matchedSeats.map((seat) => {
                  const idx = flatCursor++;
                  const isHighlighted = idx === activeIndex;
                  return (
                    <Button
                      key={seat.id}
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        router.push(`/seats?seatId=${seat.id}`);
                        onClose();
                      }}
                      className={`w-full !min-h-11 !justify-between !px-3 !py-2 !border-0 ${
                        isHighlighted ? "!bg-sunken" : "hover:!bg-sunken"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Grid3X3
                          className="w-4 h-4 text-ink-3"
                          strokeWidth={1.75}
                        />
                        <span className="font-semibold text-secondary text-ink">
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
                    </Button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <p className="text-overline uppercase tracking-[0.07em] text-ink-3 px-3 py-1 font-bold">
              Pages & Actions
            </p>
            <div className="space-y-0.5">
              {filteredNavActions.map((action) => {
                const Icon = action.icon;
                const idx = flatCursor++;
                const isHighlighted = idx === activeIndex;
                return (
                  <Button
                    key={action.href}
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleSelectAction(action.href)}
                    className={`w-full !min-h-11 !justify-between !px-3 !py-2 !border-0 group ${
                      isHighlighted ? "!bg-sunken" : "hover:!bg-sunken"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-tag bg-sunken text-ink-2 group-hover:text-accent flex items-center justify-center transition-colors">
                        <Icon className="w-4 h-4" strokeWidth={1.75} />
                      </div>
                      <span className="text-row font-medium text-ink">
                        {action.label}
                      </span>
                    </div>
                    <ArrowRight
                      className="w-4 h-4 text-ink-3 group-hover:text-accent transition-colors"
                      strokeWidth={1.75}
                    />
                  </Button>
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
