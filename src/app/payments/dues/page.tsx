"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Banknote, CreditCard, MessageCircle, ShieldCheck } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { useLanguage } from "@/context/LanguageContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Button, buttonClasses } from "@/components/ui/Button";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { RecordRow } from "@/components/ui/RecordRow";
import { Section } from "@/components/ui/Section";
import { SortControl } from "@/components/ui/SortControl";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { useModuleSort } from "@/hooks/useModuleSort";
import {
  buildDuesReminderWhatsAppUrl,
  computeDuesAgeing,
} from "@/lib/domain/dues-ageing";
import { getTodayIstDateString } from "@/lib/domain/formatters";
import {
  compareNames,
  compareNullableNumber,
  type DuesReportSortKey,
} from "@/lib/domain/sorting";
import { formatPaise, formatWholeRupees } from "@/lib/money";

export default function DuesAndRemindersPage() {
  const router = useRouter();
  const {
    students,
    currentTenantId,
    sessionUser,
    isAuthReady,
    isHydrating,
    hasUserPermission,
    showToast,
  } = useStudySpace();
  const { locale } = useLanguage();
  const [todayIso, setTodayIso] = useState("2026-12-02");
  const [isQueuingReminders, setIsQueuingReminders] = useState(false);

  useEffect(() => {
    setTodayIso(getTodayIstDateString());
  }, []);

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const canViewFinance =
    hasUserPermission("PAYMENT_COLLECT") ||
    hasUserPermission("REPORTS_FINANCIAL_VIEW") ||
    hasUserPermission("STUDENT_APP_VIEW");

  const {
    sortKey: duesSortKey,
    defaultKey: duesDefaultKey,
    setSortKey: setDuesSortKey,
    resetSort: resetDuesSort,
    stabilizeOrder: stabilizeDuesOrder,
  } = useModuleSort<DuesReportSortKey | "highest_amount">({
    moduleKey: "reports_dues",
    userId: sessionUser?.id || currentTenantId,
  });

  if (isPlatformAdmin) {
    return (
      <AccessRestrictedCard
        title="Platform Admin Console Scope"
        description="Pending dues and member reminders belong to individual library tenants."
        backHref="/admin"
        backLabel="Open Platform Console"
      />
    );
  }

  if (authReady && !canViewFinance) {
    return (
      <AccessRestrictedCard
        title="Dues & Reminders Access Restricted"
        description="You need payment collection or reporting permission to manage overdue fees."
      />
    );
  }

  const duesAgeing = computeDuesAgeing(students, todayIso);
  const sortedDuesItems = stabilizeDuesOrder(
    [...duesAgeing.items].sort((a, b) => {
      let cmp = 0;
      if (duesSortKey === "name_asc") {
        cmp = compareNames(a.studentName, b.studentName);
      } else if (duesSortKey === "highest_amount") {
        cmp = compareNullableNumber(a.balanceDuePaise, b.balanceDuePaise, "desc");
      } else {
        cmp = compareNullableNumber(a.daysOverdue, b.daysOverdue, "desc");
        if (cmp === 0) {
          cmp = compareNullableNumber(a.balanceDuePaise, b.balanceDuePaise, "desc");
        }
      }
      if (cmp !== 0) return cmp;
      return (
        compareNames(a.studentName, b.studentName) ||
        a.studentId.localeCompare(b.studentId)
      );
    }),
    (item) => item.studentId
  );

  const handleBulkQueueReminders = async () => {
    if (sortedDuesItems.length === 0) return;
    setIsQueuingReminders(true);
    try {
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entries: sortedDuesItems.slice(0, 25).map((item) => ({
            studentId: item.studentId,
            studentName: item.studentName,
            kind: "DUES" as const,
            locale,
          })),
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        count?: number;
        skippedOptOutCount?: number;
        error?: string;
      };
      if (!res.ok || !data.success) {
        showToast(data.error || "Failed to log bulk reminders.", "error");
        return;
      }
      const skipNote =
        data.skippedOptOutCount && data.skippedOptOutCount > 0
          ? ` (${data.skippedOptOutCount} opted out)`
          : "";
      showToast(`Logged ${data.count ?? 0} dues reminders${skipNote}.`, "success");
    } catch {
      showToast("Network error while logging reminders.", "error");
    } finally {
      setIsQueuingReminders(false);
    }
  };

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
          id: "verify-utr",
          label: "Verify UPI UTR",
          icon: ShieldCheck,
          onClick: () => router.push("/payments/controls?tab=utr"),
        },
      ],
    },
    []
  );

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
      id: "verify-utr",
      label: "Verify UPI UTR",
      icon: ShieldCheck,
      onClick: () => router.push("/payments/controls?tab=utr"),
    },
  ];

  return (
    <div className="space-y-2.5 lg:space-y-4">
      <PageHeader
        title="Dues & Reminders"
        subtitle="Track overdue balances by ageing bucket and send localized one-tap WhatsApp reminders."
        hideOnMobile
        overflowItems={desktopOverflowItems}
        actions={
          sortedDuesItems.length > 0 ? (
            <Button
              variant="primary"
              disabled={isQueuingReminders}
              onClick={() => void handleBulkQueueReminders()}
            >
              <MessageCircle className="w-4 h-4" />
              <span>{isQueuingReminders ? "Logging..." : "Log Bulk Queue"}</span>
            </Button>
          ) : undefined
        }
      />

      <SummaryStrip
        mainValue={formatWholeRupees(duesAgeing.totalDuesPaise)}
        mainLabel="Total outstanding dues"
        secondary={[
          {
            label: "accounts",
            value: duesAgeing.items.length,
            tone: duesAgeing.items.length > 0 ? "warn" : "default",
          },
          {
            label: "30+d overdue",
            value: formatWholeRupees(duesAgeing.buckets["30+d"].totalPaise),
            tone: duesAgeing.buckets["30+d"].count > 0 ? "bad" : "default",
          },
        ]}
        desktopItems={[
          {
            label: "Total Dues",
            value: formatWholeRupees(duesAgeing.totalDuesPaise),
            tone: duesAgeing.totalDuesPaise > 0 ? "bad" : "default",
          },
          {
            label: "Members With Dues",
            value: duesAgeing.items.length,
            tone: duesAgeing.items.length > 0 ? "warn" : "default",
          },
          {
            label: "30+ Days Overdue",
            value: formatWholeRupees(duesAgeing.buckets["30+d"].totalPaise),
            tone: duesAgeing.buckets["30+d"].count > 0 ? "bad" : "default",
          },
        ]}
      />

      {/* Ageing Buckets */}
      <Section variant="bleed">
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-line bg-sunken">
          {(["0-7d", "8-15d", "16-30d", "30+d"] as const).map((bucket) => (
            <div key={bucket} className="px-4 sm:px-6 py-3.5 flex flex-col gap-0.5">
              <span className="text-overline font-semibold text-fg-3 uppercase tracking-wider">
                {bucket}
              </span>
              <span className="tabular-nums text-sm font-semibold text-fg">
                {formatPaise(duesAgeing.buckets[bucket].totalPaise)}
              </span>
              <span className="text-overline text-fg-3 tabular-nums">
                {duesAgeing.buckets[bucket].count} member(s)
              </span>
            </div>
          ))}
        </div>
      </Section>

      {/* Queue Controls & List */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-caption text-fg-3 tabular-nums">
          {sortedDuesItems.length} overdue {sortedDuesItems.length === 1 ? "account" : "accounts"} | Reminder language: {locale.toUpperCase()}
        </p>
        <SortControl
          value={duesSortKey}
          defaultValue={duesDefaultKey}
          onChange={setDuesSortKey}
          onReset={resetDuesSort}
          options={[
            {
              key: "default",
              label: "Oldest & largest",
              description: "90+ days first, then amount high to low",
            },
            { key: "highest_amount", label: "Highest amount" },
            { key: "name_asc", label: "Student name" },
          ]}
        />
      </div>

      {isHydrating ? (
        <div className="space-y-2 animate-pulse">
          <div className="h-16 bg-sunken rounded-control" />
          <div className="h-16 bg-sunken rounded-control" />
        </div>
      ) : sortedDuesItems.length === 0 ? (
        <Section variant="card" className="text-center py-10 space-y-2">
          <p className="text-sm font-semibold text-fg">No pending dues right now</p>
          <p className="text-caption text-fg-3">
            All active and expiring accounts have zero outstanding balance.
          </p>
        </Section>
      ) : (
        <Section variant="list">
          <div className="lg:hidden">
            {sortedDuesItems.map((item, idx) => (
              <RecordRow
                key={item.studentId}
                title={item.studentName}
                avatarText=""
                status={{ tone: "bad", label: `Overdue ${item.bucket}` }}
                context={[item.seatCode]}
                keyMetric={formatPaise(item.balanceDuePaise)}
                keyUnit="due"
                keyTone="bad"
                primaryAction={{
                  label: `Remind (${locale.toUpperCase()})`,
                  tone: "soft",
                  onClick: () =>
                    window.open(
                      buildDuesReminderWhatsAppUrl(item, locale),
                      "_blank",
                      "noopener,noreferrer"
                    ),
                }}
                showDivider={idx > 0}
              />
            ))}
          </div>

          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="h-10 bg-page sticky top-0 z-10 text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 border-b border-line">
                  <th className="py-2 px-4">Student</th>
                  <th className="py-2 px-4">Seat</th>
                  <th className="py-2 px-4">Ageing</th>
                  <th className="py-2 px-4 text-right">Balance Due</th>
                  <th className="py-2 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sortedDuesItems.map((item) => (
                  <tr key={item.studentId} className="h-[52px] hover:bg-sunken transition-colors">
                    <td className="py-2 px-4 font-semibold text-fg">
                      <Link
                        href={`/students/${encodeURIComponent(item.studentId)}`}
                        className="hover:text-accent hover:underline"
                      >
                        {item.studentName}
                      </Link>
                    </td>
                    <td className="py-2 px-4 font-mono text-caption text-fg-3">
                      {item.seatCode}
                    </td>
                    <td className="py-2 px-4 text-caption font-semibold text-bad">
                      Overdue {item.bucket}
                    </td>
                    <td className="py-2 px-4 text-right tabular-nums font-semibold text-bad">
                      {formatPaise(item.balanceDuePaise)}
                    </td>
                    <td className="py-2 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          href={`/students/${encodeURIComponent(item.studentId)}?action=collect`}
                          className={buttonClasses({ variant: "secondary", size: "sm" })}
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Collect</span>
                        </Link>
                        <a
                          href={buildDuesReminderWhatsAppUrl(item, locale)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={buttonClasses({
                            variant: "secondary",
                            size: "sm",
                            className: "bg-ok-tint text-ok border-transparent hover:brightness-95",
                          })}
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Remind ({locale.toUpperCase()})</span>
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}
    </div>
  );
}
