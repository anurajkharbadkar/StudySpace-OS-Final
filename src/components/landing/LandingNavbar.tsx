"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { BookOpen, Menu, X } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";

interface LandingNavbarProps {
  onOpenLeadModal: () => void;
}

const NAV_LINKS = [
  { href: "#platform", label: "Platform" },
  { href: "#calculator", label: "ROI Estimator" },
  { href: "#roles", label: "Roles" },
  { href: "#security", label: "Security" },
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
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  return (
    <header className="sticky top-0 z-40 h-16 bg-surface/95 backdrop-blur-md border-b border-line">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        {/* Brand Identity */}
        <Link
          href="/"
          className="flex items-center gap-2.5 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 rounded-control"
        >
          <span className="w-8 h-8 rounded-control bg-brand text-white flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" />
          </span>
          <span className="text-base font-semibold tracking-tight text-fg whitespace-nowrap">
            StudySpace <span className="text-accent">OS</span>
          </span>
          <span className="hidden xl:inline-flex items-center gap-2 pl-2 border-l border-line text-caption font-medium text-fg-3 whitespace-nowrap">
            Reading Room Software
          </span>
        </Link>

        {/* Desktop Anchor Navigation */}
        <nav aria-label="Landing Sections" className="hidden lg:flex items-center gap-1">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="px-3 py-2 rounded-control text-secondary font-medium text-fg-2 hover:text-fg hover:bg-sunken/70 transition-colors whitespace-nowrap"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden sm:flex items-center gap-2.5 shrink-0">
          <Link
            href="/student/login"
            className="hidden md:inline-flex items-center px-2.5 py-2 text-secondary font-medium text-fg-2 hover:text-fg transition-colors whitespace-nowrap"
          >
            Student App
          </Link>
          <Link
            href="/login"
            className={buttonClasses({
              variant: "secondary",
              size: "md",
              className: "whitespace-nowrap min-h-10",
            })}
          >
            Operator Sign In
          </Link>
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={onOpenLeadModal}
            className="whitespace-nowrap min-h-10"
          >
            Start Free Trial
          </Button>
        </div>

        {/* Mobile Hamburger Menu Button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-expanded={mobileMenuOpen}
          aria-label="Toggle navigation menu"
          className="sm:hidden min-h-11 min-w-11 inline-flex items-center justify-center rounded-control border border-line bg-surface text-fg hover:bg-sunken transition-colors cursor-pointer"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer Sheet */}
      {mobileMenuOpen && (
        <div className="sm:hidden border-b border-line bg-surface px-4 pb-5 pt-2 space-y-3 elevation-2">
          <nav aria-label="Mobile Navigation" className="grid grid-cols-2 gap-1.5">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-11 px-3 rounded-control flex items-center text-sm font-medium text-fg-2 hover:text-fg hover:bg-sunken"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="pt-2 border-t border-line grid grid-cols-2 gap-2">
            <Link
              href="/login"
              onClick={() => setMobileMenuOpen(false)}
              className={buttonClasses({
                variant: "secondary",
                size: "lg",
                className: "w-full justify-center min-h-11",
              })}
            >
              Operator Sign In
            </Link>
            <Link
              href="/student/login"
              onClick={() => setMobileMenuOpen(false)}
              className={buttonClasses({
                variant: "secondary",
                size: "lg",
                className: "w-full justify-center min-h-11",
              })}
            >
              Student App
            </Link>
          </div>
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenLeadModal();
            }}
            className="w-full justify-center min-h-11"
          >
            Start 14-Day Free Trial
          </Button>
        </div>
      )}
    </header>
  );
}
