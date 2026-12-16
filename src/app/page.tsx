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

  const navigateToTrial = (plan: PlanInterestCode) => {
    const mode = plan === "DEMO" ? "trial" : "demo";
    router.push(`/start-trial?plan=${plan}&mode=${mode}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-page text-fg">
      <LandingNavbar onOpenLeadModal={() => navigateToTrial("DEMO")} />

      <main className="flex-1">
        <HeroSection onOpenLeadModal={() => navigateToTrial("DEMO")} />
        <CapabilitiesAndComparison />
        <ProductShowcaseSection />
        <PricingAndFaqSection onSelectPlan={navigateToTrial} />
      </main>
    </div>
  );
}
