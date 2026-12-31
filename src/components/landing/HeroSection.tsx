"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";

interface HeroSectionProps {
  onOpenLeadModal: () => void;
}

const PROOF_METRICS = [
  {
    value: "0%",
    label: "Double-booked seats",
    detail: "Stops two students being booked on the same seat and shift",
  },
  {
    value: "100%",
    label: "Exact daily totals",
    detail: "Keep Cash, UPI, and Card amounts neatly separated",
  },
  {
    value: "15 min",
    label: "Switch from notebooks",
    detail: "Bring your student list, set up rooms, and open enrollments",
  },
  {
    value: "3 Apps",
    label: "One complete setup",
    detail: "Desk Panel, Student App, and Public Library Page",
  },
];

export function HeroSection({ onOpenLeadModal }: HeroSectionProps) {
  return (
    <>
      <section className="relative overflow-hidden bg-page border-b border-line">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-10 sm:pt-10 sm:pb-12 lg:pt-12 lg:pb-14 text-left sm:text-center">
          <div className="space-y-4 sm:space-y-5">
            <h1 className="ss-hero-stagger font-display text-welcome sm:text-4xl lg:text-5xl font-bold tracking-tight text-fg leading-[1.08] max-w-3xl sm:mx-auto">
              Run Every Shift, Seat, and Rupee From One Calm System.
            </h1>

            <p className="ss-hero-stagger-2 text-base sm:text-lg text-fg-2 max-w-2xl sm:mx-auto leading-relaxed">
              Replace paper registers, messy spreadsheets, and missed renewals.
              Manage seats, shifts, daily cash counts, Digital ID cards, and
              online enrollments in one place.
            </p>
          </div>

          <div className="ss-hero-stagger-3 flex flex-col sm:flex-row items-stretch sm:items-center sm:justify-center gap-3 pt-6">
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={onOpenLeadModal}
              className="ss-cta justify-center min-h-12 px-6"
            >
              <span>Get Started</span>
              <ArrowRight className="ss-cta-arrow w-4 h-4" />
            </Button>

            <Link
              href="/request-demo"
              className={buttonClasses({
                variant: "secondary",
                size: "lg",
                className: "justify-center min-h-12 px-6",
              })}
            >
              Book Guided Demo
            </Link>
          </div>

          <div className="ss-hero-stagger-4 flex flex-wrap items-center sm:justify-center gap-x-6 gap-y-2 pt-5 text-caption text-fg-3">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-ok shrink-0" />
              <span>Cash, UPI &amp; Card accepted</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-accent shrink-0" />
              <span>Private student phone numbers</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-accent shrink-0" />
              <span>Live in under 15 minutes</span>
            </span>
          </div>
        </div>
      </section>

      {/* Quiet Proof Bar */}
      <section className="bg-sunken/45 border-b border-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
            {PROOF_METRICS.map((item) => (
              <div key={item.label} className="space-y-1">
                <p className="font-display text-figure-lg font-bold text-fg tabular-nums">
                  {item.value}
                </p>
                <p className="text-secondary font-semibold text-fg">{item.label}</p>
                <p className="text-caption text-fg-3 leading-snug">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
