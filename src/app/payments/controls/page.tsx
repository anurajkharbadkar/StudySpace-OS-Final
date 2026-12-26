"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Banknote, MessageCircle } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import {
  FinanceControlsPanel,
  type FinanceControlsTab,
} from "@/components/payments/FinanceControlsPanel";

export default function FinanceControlsPage() {
  const router = useRouter();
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
    hasUserPermission("DAILY_CASH_TOTAL_VIEW") ||
    hasUserPermission("REPORTS_FINANCIAL_VIEW") ||
    hasUserPermission("SETTINGS_MODIFY");

  useRegisterMobileActions(
    {
      hideMobileSearch: true,
      menuItems: [
        {
          id: "payments-ledger",
          label: "Payments Ledger",
          icon: ArrowLeft,
          onClick: () => router.push("/payments"),
        },
        {
          id: "daily-closings",
          label: "Daily Cash Closings",
          icon: Banknote,
          onClick: () => router.push("/payments/closings"),
        },
        {
          id: "dues-reminders",
          label: "Dues & Reminders",
          icon: MessageCircle,
          onClick: () => router.push("/payments?tab=dues"),
        },
      ],
    },
    []
  );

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

  const desktopOverflowItems: PageHeaderOverflowItem[] = [
    {
      id: "payments-ledger",
      label: "Payments Ledger",
      icon: ArrowLeft,
      onClick: () => router.push("/payments"),
    },
    {
      id: "daily-closings",
      label: "Daily Cash Closings",
      icon: Banknote,
      onClick: () => router.push("/payments/closings"),
    },
    {
      id: "dues-reminders",
      label: "Dues & Reminders",
      icon: MessageCircle,
      onClick: () => router.push("/payments?tab=dues"),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Reconciliation & Finance Controls"
        subtitle="Verify student UPI UTR submissions, log bank settlements and cash handovers, manage promo codes, and lock accounting periods."
        hideOnMobile
        overflowItems={desktopOverflowItems}
      />

      <FinanceControlsPanel defaultTab={defaultTab} collapsible={false} />
    </div>
  );
}
