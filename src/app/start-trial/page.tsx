"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { TrialOnboardingWizard } from "@/components/onboarding/TrialOnboardingWizard";
import type { PlanInterestCode } from "@/components/landing/LeadCaptureModal";

const VALID_PLANS = new Set<PlanInterestCode>([
  "DEMO",
  "STARTER_499",
  "GROWTH_999",
  "SCALE_1999",
  "ENTERPRISE_CUSTOM",
]);

function StartTrialContent() {
  const searchParams = useSearchParams();
  const rawPlan = searchParams.get("plan") as PlanInterestCode | null;
  const rawMode = searchParams.get("mode");

  const initialPlan: PlanInterestCode =
    rawPlan && VALID_PLANS.has(rawPlan) ? rawPlan : "DEMO";
  const initialMode: "TRIAL" | "CALLBACK" =
    rawMode === "demo"
      ? "CALLBACK"
      : rawMode === "trial"
      ? "TRIAL"
      : initialPlan === "DEMO"
      ? "TRIAL"
      : "CALLBACK";

  return (
    <TrialOnboardingWizard initialPlan={initialPlan} initialMode={initialMode} />
  );
}

export default function StartTrialPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-sm text-[#64748B]">
          Loading workspace setup...
        </div>
      }
    >
      <StartTrialContent />
    </Suspense>
  );
}
