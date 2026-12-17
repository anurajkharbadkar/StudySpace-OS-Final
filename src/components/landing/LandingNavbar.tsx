"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BookOpen, Menu, X, ArrowRight } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";

interface LandingNavbarProps {
  onOpenLeadModal: () => void;
}

const NAV_LINKS = [
  { href: "#platform", label: "Platform" },
  { href: "#roles", label: "For Teams" },
  { href: "#pricing", label: "Pricing" },
  { href: "#security", label: "Security" },
  { href: "#faq", label: "FAQ" },
];

export function LandingNavbar({ onOpenLeadModal }: LandingNavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-surface border-b border-line">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="min-h-11 flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 rounded-control bg-brand text-white flex items-center justify-center">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-base tracking-tight text-fg">
              StudySpace
            </span>
            <span className="text-overline font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-tag bg-accent-soft text-accent border border-accent/25">
              OS
            </span>
          </div>
        </Link>

        <nav
          aria-label="Primary sections"
          className="hidden lg:flex items-center gap-7 text-sm font-medium text-fg-2"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="min-h-11 inline-flex items-center hover:text-fg transition-colors"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden sm:flex items-center gap-2.5">
          <Link
            href="/login"
            className={buttonClasses({ variant: "ghost", size: "lg" })}
          >
            Sign In
          </Link>
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={onOpenLeadModal}
          >
            <span>Start Free Trial</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="icon"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileMenuOpen}
          className="sm:hidden"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </Button>
      </div>

      {mobileMenuOpen && (
        <div className="sm:hidden border-t border-line bg-surface px-4 py-4 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-11 px-3 rounded-control flex items-center text-sm font-medium text-fg-2 hover:bg-sunken hover:text-fg"
              >
                {link.label}
              </a>
            ))}
          </div>
          <div className="pt-2 border-t border-line flex flex-col gap-2">
            <Link
              href="/login"
              onClick={() => setMobileMenuOpen(false)}
              className={buttonClasses({ variant: "secondary", size: "lg", className: "w-full justify-center" })}
            >
              Operator Sign In
            </Link>
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenLeadModal();
              }}
              className="w-full justify-center"
            >
              <span>Start Free Trial</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}
