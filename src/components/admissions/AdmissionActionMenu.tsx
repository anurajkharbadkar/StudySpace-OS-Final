"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ChevronDown, Plus, Send, UserPlus, Zap } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";

interface AdmissionActionMenuProps {
  onSendSelfJoinLink: () => void;
  preselectSeatId?: string;
  preselectShiftId?: string;
  label?: string;
  variant?: "primary" | "secondary";
  size?: "sm" | "md" | "lg";
  className?: string;
  dataGuide?: string;
}

/**
 * Unified '+' / Admission action chooser giving operators 3 focused paths
 * without crowding the intake form: New Admission, Quick Walk-In, or Send Self-Join Link.
 */
export function AdmissionActionMenu({
  onSendSelfJoinLink,
  preselectSeatId,
  preselectShiftId,
  label = "New Enrollment",
  variant = "primary",
  size = "md",
  className = "",
  dataGuide,
}: AdmissionActionMenuProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 248,
  });

  const buildHref = (mode?: "quick") => {
    const qs = new URLSearchParams();
    if (mode === "quick") qs.set("mode", "quick");
    if (preselectSeatId) qs.set("preselectSeat", preselectSeatId);
    if (preselectShiftId) qs.set("preselectShift", preselectShiftId);
    const query = qs.toString();
    return `/admissions/new${query ? `?${query}` : ""}`;
  };

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const menuWidth = 252;
      const left = Math.max(
        8,
        Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8)
      );
      setCoords({
        top: rect.bottom + 6,
        left,
        width: menuWidth,
      });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  return (
    <div ref={triggerRef} className="inline-block">
      <Button
        type="button"
        variant={variant}
        size={size}
        data-guide={dataGuide}
        className={className}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Plus className="w-4 h-4" />
        <span>{label}</span>
        <ChevronDown className="w-3.5 h-3.5 opacity-80" />
      </Button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ top: coords.top, left: coords.left, width: coords.width }}
            className="fixed z-[65] rounded-tag border border-line bg-surface elevation-2 p-1.5 space-y-0.5"
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                router.push(buildHref());
              }}
              className="w-full !justify-start !px-2.5 !py-2 !h-auto !min-h-10 !rounded-seat-sm !border-0 text-left hover:!bg-sunken"
            >
              <UserPlus className="w-4 h-4 text-accent shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-caption font-semibold text-fg">
                  New Enrollment
                </span>
                <span className="block text-overline text-fg-3 font-normal">
                  Full guided intake &amp; KYC
                </span>
              </span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                router.push(buildHref("quick"));
              }}
              className="w-full !justify-start !px-2.5 !py-2 !h-auto !min-h-10 !rounded-seat-sm !border-0 text-left hover:!bg-sunken"
            >
              <Zap className="w-4 h-4 text-warn shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-caption font-semibold text-fg">
                  Quick Walk-In
                </span>
                <span className="block text-overline text-fg-3 font-normal">
                  Minimal essentials; complete KYC later
                </span>
              </span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onSendSelfJoinLink();
              }}
              className="w-full !justify-start !px-2.5 !py-2 !h-auto !min-h-10 !rounded-seat-sm !border-0 text-left hover:!bg-sunken"
            >
              <Send className="w-4 h-4 text-ok shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-caption font-semibold text-fg">
                  Send Self-Join Link
                </span>
                <span className="block text-overline text-fg-3 font-normal">
                  Student fills form &amp; picks seat
                </span>
              </span>
            </Button>
          </div>,
          document.body
        )}
    </div>
  );
}

/**
 * Mobile action sheet counterpart for '+' floating buttons so touch users get
 * the exact same 3 intake choices in clean 48px+ rows.
 */
export function AdmissionOptionsSheet({
  isOpen,
  onClose,
  onSendSelfJoinLink,
  preselectSeatId,
  preselectShiftId,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSendSelfJoinLink: () => void;
  preselectSeatId?: string;
  preselectShiftId?: string;
}) {
  const router = useRouter();

  const buildHref = (mode?: "quick") => {
    const qs = new URLSearchParams();
    if (mode === "quick") qs.set("mode", "quick");
    if (preselectSeatId) qs.set("preselectSeat", preselectSeatId);
    if (preselectShiftId) qs.set("preselectShift", preselectShiftId);
    const query = qs.toString();
    return `/admissions/new${query ? `?${query}` : ""}`;
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Start Enrollment"
      subtitle="Choose how you want to onboard this student"
      mobileMode="sheet"
    >
      <div className="divide-y divide-line border border-line rounded-control overflow-hidden bg-surface">
        <Button
          type="button"
          variant="ghost"
          size="lg"
          onClick={() => {
            onClose();
            router.push(buildHref());
          }}
          className="w-full !justify-start !px-4 !py-3.5 !h-auto !min-h-[60px] !rounded-none !border-0 text-left hover:!bg-sunken"
        >
          <span className="w-9 h-9 rounded-control bg-accent-soft text-accent flex items-center justify-center shrink-0">
            <UserPlus className="w-4 h-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-fg">
              New Enrollment
            </span>
            <span className="block text-caption text-fg-3 font-normal">
              Full intake wizard with photo, KYC &amp; receipt
            </span>
          </span>
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="lg"
          onClick={() => {
            onClose();
            router.push(buildHref("quick"));
          }}
          className="w-full !justify-start !px-4 !py-3.5 !h-auto !min-h-[60px] !rounded-none !border-0 text-left hover:!bg-sunken"
        >
          <span className="w-9 h-9 rounded-control bg-warn-bg text-warn flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-fg">
              Quick Walk-In
            </span>
            <span className="block text-caption text-fg-3 font-normal">
              Name, mobile, seat &amp; fee only; complete KYC later
            </span>
          </span>
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="lg"
          onClick={() => {
            onClose();
            onSendSelfJoinLink();
          }}
          className="w-full !justify-start !px-4 !py-3.5 !h-auto !min-h-[60px] !rounded-none !border-0 text-left hover:!bg-sunken"
        >
          <span className="w-9 h-9 rounded-control bg-ok-bg text-ok flex items-center justify-center shrink-0">
            <Send className="w-4 h-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-fg">
              Send Self-Join Link
            </span>
            <span className="block text-caption text-fg-3 font-normal">
              Copy or WhatsApp the self-registration form to the student
            </span>
          </span>
        </Button>
      </div>
    </Drawer>
  );
}
