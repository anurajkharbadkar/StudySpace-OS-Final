"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { BrandMark } from "@/components/ui/BrandMark";
import { Button, buttonClasses } from "@/components/ui/Button";

interface LandingNavbarProps {
  onOpenLeadModal: () => void;
}

const NAV_LINKS = [
  { href: "#why-switch", label: "Why Switch" },
  { href: "#platform", label: "Features" },
  { href: "#setup", label: "How It Works" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "FAQ" },
];

export function LandingNavbar({ onOpenLeadModal }: LandingNavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen]);

  return (
    <>
      <div
        aria-hidden="true"
        data-open={mobileMenuOpen}
        onClick={() => setMobileMenuOpen(false)}
        className={`ss-nav-backdrop fixed inset-0 z-30 bg-night/75 backdrop-blur-xs sm:hidden ${
          mobileMenuOpen
            ? "opacity-100 visible"
            : "opacity-0 invisible pointer-events-none"
        }`}
      />
      <header className="sticky top-0 z-40 h-16 bg-surface/95 backdrop-blur-md border-b border-line">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="flex items-center gap-2.5 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 rounded-control"
        >
          <BrandMark size="sm" />
          <span className="font-display text-base font-bold tracking-tight text-fg whitespace-nowrap">
            StudySpace <span className="text-accent">OS</span>
          </span>
        </Link>

        <nav aria-label="Landing Sections" className="hidden lg:flex items-center gap-1">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="px-3.5 py-2 rounded-control text-secondary font-medium text-fg-2 hover:text-fg hover:bg-sunken/70 transition-[background-color,color] duration-[150ms] ease-out whitespace-nowrap"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden sm:flex items-center gap-2.5 shrink-0">
          <Link
            href="/student/login"
            className="hidden md:inline-flex items-center px-3 py-2 text-secondary font-medium text-fg-2 hover:text-fg transition-colors duration-[150ms] whitespace-nowrap"
          >
            Student Portal
          </Link>
          <Link
            href="/login"
            className={buttonClasses({
              variant: "secondary",
              size: "md",
              className: "whitespace-nowrap min-h-10",
            })}
          >
            Sign In
          </Link>
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={onOpenLeadModal}
            className="whitespace-nowrap min-h-10"
          >
            Get Started
          </Button>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-expanded={mobileMenuOpen}
          aria-label="Toggle navigation menu"
          className="sm:hidden !min-h-11 !min-w-11 !border-0 !text-fg"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </Button>
      </div>

      <div
        data-open={mobileMenuOpen}
        aria-hidden={!mobileMenuOpen}
        className={`ss-nav-sheet absolute left-0 right-0 top-full z-40 sm:hidden border-b border-line-strong bg-surface px-4 pb-5 pt-3 space-y-4 shadow-lift ${
          mobileMenuOpen
            ? "opacity-100 translate-y-0 scale-100 visible"
            : "opacity-0 -translate-y-2 scale-[0.98] invisible pointer-events-none"
        }`}
      >
        <nav aria-label="Mobile Navigation" className="grid grid-cols-2 gap-1.5">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              tabIndex={mobileMenuOpen ? undefined : -1}
              onClick={() => setMobileMenuOpen(false)}
              className="min-h-11 px-3 rounded-control flex items-center text-sm font-medium text-fg-2 hover:text-fg hover:bg-sunken"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="pt-3 border-t border-line grid grid-cols-2 gap-2">
          <Link
            href="/login"
            tabIndex={mobileMenuOpen ? undefined : -1}
            onClick={() => setMobileMenuOpen(false)}
            className={buttonClasses({
              variant: "secondary",
              size: "lg",
              className: "w-full justify-center min-h-11",
            })}
          >
            Sign In
          </Link>
          <Link
            href="/student/login"
            tabIndex={mobileMenuOpen ? undefined : -1}
            onClick={() => setMobileMenuOpen(false)}
            className={buttonClasses({
              variant: "secondary",
              size: "lg",
              className: "w-full justify-center min-h-11",
            })}
          >
            Student Portal
          </Link>
        </div>

        <Button
          type="button"
          variant="primary"
          size="lg"
          tabIndex={mobileMenuOpen ? undefined : -1}
          onClick={() => {
            setMobileMenuOpen(false);
            onOpenLeadModal();
          }}
          className="w-full justify-center min-h-11"
        >
          Get Started
        </Button>
      </div>
      </header>
    </>
  );
}
