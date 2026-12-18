"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { buttonClasses } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  FinanceControlsPanel,
  type FinanceControlsTab,
} from "@/components/payments/FinanceControlsPanel";

export default function FinanceControlsPage() {
  const { sessionUser, isAuthReady, hasUserPermission } = useStudySpace();
  const [defaultTab, setDefaultTab] = useState<FinanceControlsTab>("utr");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const t = new URLSearchParams(window.location.search).get("tab");
    if (
      t === "utr" ||
      t === "settlements" ||
      t === "handover" ||
      t === "coupons" ||
      t === "lock"
    ) {
      setDefaultTab(t);
    }
  }, []);

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const canAccess =
    hasUserPermission("PAYMENT_COLLECT") ||
    hasUserPermission("SETTINGS_MODIFY");

  if (isPlatformAdmin) {
    return (
      <AccessRestrictedCard
        title="Platform Admin Console Scope"
        description="Finance controls belong to individual library tenants."
        backHref="/admin"
        backLabel="Open Platform Console"
      />
    );
  }

  if (authReady && !canAccess) {
    return (
      <AccessRestrictedCard
        title="Finance Controls Access Restricted"
        description="You need payment collection or owner settings permission to access reconciliation controls."
      />
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reconciliation & Finance Controls"
        subtitle="Verify student UPI UTR submissions, log bank settlements and cash handovers, manage promo codes, and lock accounting periods."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/payments"
              className={buttonClasses({ variant: "secondary" })}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Payments Ledger</span>
            </Link>
            <Link
              href="/payments/dues"
              className={buttonClasses({ variant: "secondary" })}
            >
              <MessageCircle className="w-4 h-4" />
              <span>Dues &amp; Reminders</span>
            </Link>
          </div>
        }
      />

      <FinanceControlsPanel defaultTab={defaultTab} collapsible={false} />
    </div>
  );
}
