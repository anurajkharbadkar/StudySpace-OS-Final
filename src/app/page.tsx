"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { LandingNavbar } from "@/components/landing/LandingNavbar";
import { HeroSection } from "@/components/landing/HeroSection";
import { CapabilitiesAndComparison } from "@/components/landing/CapabilitiesAndComparison";
import { ProductShowcaseSection } from "@/components/landing/ProductShowcaseSection";
import {
  PricingAndFaqSection,
  type PricingSelectionOptions,
} from "@/components/landing/PricingAndFaqSection";
import type { PlanInterestCode } from "@/components/landing/LeadCaptureModal";

export default function LandingPage() {
  const router = useRouter();

  const navigateToPlan = (
    plan: PlanInterestCode,
    options?: PricingSelectionOptions
  ) => {
    const resolved = plan === "DEMO" ? "GROWTH_999" : plan;
    const params = new URLSearchParams({ plan: resolved });
    if (options?.billingCycle) {
      params.set("cycle", options.billingCycle);
    }
    if (options?.extraSeats && options.extraSeats >= 10) {
      params.set("extraSeats", String(options.extraSeats));
    }
    router.push(`/start-trial?${params.toString()}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-page text-fg">
      <LandingNavbar onOpenLeadModal={() => navigateToPlan("GROWTH_999")} />

      <main className="flex-1">
        <HeroSection onOpenLeadModal={() => navigateToPlan("GROWTH_999")} />
        <CapabilitiesAndComparison />
        <ProductShowcaseSection />
        <PricingAndFaqSection onSelectPlan={navigateToPlan} />
      </main>
    </div>
  );
}
