"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { LandingNavbar } from "@/components/landing/LandingNavbar";
import { HeroSection } from "@/components/landing/HeroSection";
import { CapabilitiesAndComparison } from "@/components/landing/CapabilitiesAndComparison";
import { ProductShowcaseSection } from "@/components/landing/ProductShowcaseSection";
import { PricingAndFaqSection } from "@/components/landing/PricingAndFaqSection";
import type { PlanInterestCode } from "@/components/landing/LeadCaptureModal";

export default function LandingPage() {
  const router = useRouter();

  const navigateToPlan = (plan: PlanInterestCode) => {
    const resolved = plan === "DEMO" ? "GROWTH_999" : plan;
    router.push(`/start-trial?plan=${resolved}`);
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
