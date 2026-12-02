"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BookOpen, Menu, X, ArrowRight } from "lucide-react";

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
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0D2137]/95 backdrop-blur-md border-b border-[#E2E8F0] dark:border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-[#00A896] text-white flex items-center justify-center shadow-sm">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-base tracking-tight text-[#0D2137] dark:text-white">
              StudySpace
            </span>
            <span className="text-[11px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#E6F7F5] dark:bg-[#00A896]/25 text-[#007A6E] dark:text-[#2DD4BF] border border-[#99E2D8] dark:border-[#00A896]/40">
              OS
            </span>
          </div>
        </Link>

        <nav
          aria-label="Primary sections"
          className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#475569] dark:text-slate-300"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="hover:text-[#0D2137] dark:hover:text-white transition-colors"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden sm:flex items-center gap-2.5">
          <Link
            href="/login"
            className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-xl text-sm font-semibold text-[#0D2137] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Sign In
          </Link>
          <button
            type="button"
            onClick={onOpenLeadModal}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
          >
            <span>Start Free Trial</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileMenuOpen}
          className="sm:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-slate-700 text-[#0D2137] dark:text-white cursor-pointer"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="sm:hidden border-t border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#0D2137] px-4 py-4 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] px-3 rounded-xl flex items-center text-sm font-medium text-[#334155] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {link.label}
              </a>
            ))}
          </div>
          <div className="pt-2 border-t border-[#E2E8F0] dark:border-slate-800 flex flex-col gap-2">
            <Link
              href="/login"
              onClick={() => setMobileMenuOpen(false)}
              className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-slate-700 text-sm font-semibold text-[#0D2137] dark:text-white"
            >
              Operator Sign In
            </Link>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenLeadModal();
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#00A896] text-white text-sm font-semibold cursor-pointer"
            >
              <span>Start Free Trial</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
