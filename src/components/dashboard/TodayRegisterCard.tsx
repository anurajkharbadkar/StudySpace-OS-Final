"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Section } from "@/components/ui/Section";
import { formatPaise } from "@/lib/money";

export interface TodayRegisterCardProps {
  totalCollectionPaise: number;
  cashPaise: number;
  upiPaise: number;
  cardPaise: number;
  bankPaise: number;
  isRegisterClosed: boolean;
}

/**
 * Compact cash-drawer & payment-mode snapshot shown to Owners/Managers
 * with financial permissions on the dashboard right rail.
 */
export function TodayRegisterCard({
  totalCollectionPaise,
  cashPaise,
  upiPaise,
  cardPaise,
  bankPaise,
  isRegisterClosed,
}: TodayRegisterCardProps) {
  const digitalOtherPaise = cardPaise + bankPaise;

  return (
    <section aria-labelledby="today-register-heading" className="space-y-3.5 sm:space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="today-register-heading"
          className="font-display text-section font-bold text-fg tracking-tight flex items-center gap-2"
        >
          <Wallet className="w-4 h-4 text-accent" strokeWidth={1.75} />
          <span>Today&apos;s register</span>
        </h2>
        <Link
          href="/payments/closings"
          className="min-h-11 lg:min-h-9 inline-flex items-center gap-1 text-caption font-semibold text-accent hover:underline"
        >
          <span>Daily closing</span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
        </Link>
      </div>

      <Section variant="bleed" className="sm:shadow-sm">
        <div className="px-4 py-3.5 bg-sunken/35 border-b border-line flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
              Collected today
            </p>
            <p className="font-display text-figure-lg font-extrabold tabular-nums text-fg mt-0.5">
              {formatPaise(totalCollectionPaise)}
            </p>
          </div>
          <Badge variant={isRegisterClosed ? "active" : "expiring"} dot>
            {isRegisterClosed ? "Closed" : "Open"}
          </Badge>
        </div>

        <div className="grid grid-cols-3 gap-px bg-line">
          <div className="bg-surface px-3.5 py-2.5 min-w-0">
            <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 truncate">
              Cash
            </p>
            <p className="text-sm font-semibold tabular-nums text-fg mt-0.5 truncate">
              {formatPaise(cashPaise)}
            </p>
          </div>
          <div className="bg-surface px-3.5 py-2.5 min-w-0">
            <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 truncate">
              UPI
            </p>
            <p className="text-sm font-semibold tabular-nums text-fg mt-0.5 truncate">
              {formatPaise(upiPaise)}
            </p>
          </div>
          <div className="bg-surface px-3.5 py-2.5 min-w-0">
            <p className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 truncate">
              Card / Bank
            </p>
            <p className="text-sm font-semibold tabular-nums text-fg mt-0.5 truncate">
              {formatPaise(digitalOtherPaise)}
            </p>
          </div>
        </div>
      </Section>
    </section>
  );
}
