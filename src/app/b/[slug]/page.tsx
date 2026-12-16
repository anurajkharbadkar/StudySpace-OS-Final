"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { buttonClasses } from "@/components/ui/Button";
import type { MembershipPlan } from "@/types";

interface ShowcasePayload {
  libraryName: string;
  branch: {
    id: string;
    name: string;
    code: string;
    address: string;
    openingHours: string;
    availableSeats: number;
    totalSeats: number;
  };
  plans: MembershipPlan[];
}

export default function PublicBranchShowcasePage() {
  const params = useParams();
  const slug = String(params?.slug || "");
  const [data, setData] = useState<ShowcasePayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch(`/api/join/${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (active && j?.success) setData(j);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-page p-4 max-w-2xl mx-auto">
        <div className="h-44 rounded-container bg-sunken animate-pulse" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-page flex items-center justify-center p-4">
        <div className="bg-surface rounded-container border border-line p-6 text-center space-y-3">
          <h1 className="text-section font-semibold text-fg">Branch Showcase Unavailable</h1>
          <Link href="/" className={buttonClasses({ variant: "link", size: "md" })}>
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-page py-8 px-4">
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="bg-surface rounded-container border border-line p-6 space-y-3">
          <span className="inline-flex items-center px-2.5 h-5.5 rounded-pill text-overline font-mono font-semibold text-accent bg-accent-soft">
            {data.branch.code}
          </span>
          <h1 className="text-page-title font-semibold text-fg">
            {data.libraryName} - {data.branch.name}
          </h1>
          {data.branch.address && <p className="text-secondary text-fg-2">{data.branch.address}</p>}
          <p className="text-secondary tabular-nums text-ok font-semibold">
            {data.branch.availableSeats} of {data.branch.totalSeats} study seats currently available
          </p>
          <div className="pt-2">
            <Link
              href={`/join/${encodeURIComponent(data.branch.code)}`}
              className={buttonClasses({ variant: "primary", size: "lg" })}
            >
              Join This Branch
            </Link>
          </div>
        </div>

        <div className="bg-surface rounded-container border border-line p-6 space-y-3">
          <h2 className="text-section font-semibold text-fg">Available Study Plans</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-secondary">
            {data.plans.map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-container border border-line bg-surface flex justify-between items-center"
              >
                <div>
                  <div className="font-semibold text-fg">{p.name}</div>
                  <div className="text-fg-2 tabular-nums">{p.durationDays} Days</div>
                </div>
                <div className="tabular-nums font-semibold text-accent">
                  {formatPaise(p.basePricePaise ?? rupeesToPaise(p.basePrice))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
