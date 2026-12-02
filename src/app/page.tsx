"use client";

import React, { useState } from "react";
import { LandingNavbar } from "@/components/landing/LandingNavbar";
import { HeroSection } from "@/components/landing/HeroSection";
import { CapabilitiesAndComparison } from "@/components/landing/CapabilitiesAndComparison";
import { ProductShowcaseSection } from "@/components/landing/ProductShowcaseSection";
import { PricingAndFaqSection } from "@/components/landing/PricingAndFaqSection";
import {
  LeadCaptureModal,
  type PlanInterestCode,
} from "@/components/landing/LeadCaptureModal";

export default function LandingPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<PlanInterestCode>("DEMO");

  const openModalWithPlan = (plan: PlanInterestCode) => {
    setSelectedPlan(plan);
    setModalOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0D2137] dark:text-slate-100">
      <LandingNavbar onOpenLeadModal={() => openModalWithPlan("DEMO")} />

      <main className="flex-1">
        <HeroSection onOpenLeadModal={() => openModalWithPlan("DEMO")} />
        <CapabilitiesAndComparison />
        <ProductShowcaseSection />
        <PricingAndFaqSection onSelectPlan={openModalWithPlan} />
      </main>

      <LeadCaptureModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        defaultPlan={selectedPlan}
      />
    </div>
  );
}
