"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { TrialOnboardingWizard } from "@/components/onboarding/TrialOnboardingWizard";
import type { PlanInterestCode } from "@/components/landing/LeadCaptureModal";
import {
  normalizeBillingCycle,
  normalizeExtraSeatsCount,
} from "@/lib/domain/subscription-plans";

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
  const initialPlan: PlanInterestCode =
    rawPlan && VALID_PLANS.has(rawPlan) && rawPlan !== "DEMO"
      ? rawPlan
      : "GROWTH_999";
  const initialCycle = normalizeBillingCycle(searchParams.get("cycle"), "MONTHLY");
  const parsedSeats = Number(searchParams.get("extraSeats") || 0);
  const seatsCheck = normalizeExtraSeatsCount(parsedSeats);
  const initialExtraSeats = seatsCheck.ok ? seatsCheck.value : 0;

  return (
    <TrialOnboardingWizard
      initialPlan={initialPlan}
      initialCycle={initialCycle}
      initialExtraSeats={initialExtraSeats}
    />
  );
}

export default function StartTrialPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-page flex items-center justify-center text-sm text-fg-2">
          Loading workspace setup...
        </div>
      }
    >
      <StartTrialContent />
    </Suspense>
  );
}
