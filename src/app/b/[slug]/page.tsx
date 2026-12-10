"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { formatPaise, rupeesToPaise } from "@/lib/money";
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
      <div className="min-h-screen bg-[#F8FAFC] p-4 max-w-2xl mx-auto">
        <div className="h-44 rounded-2xl bg-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 text-center space-y-3">
          <h1 className="text-base font-bold text-[#0D2137]">Branch Showcase Unavailable</h1>
          <Link href="/" className="inline-block text-xs font-semibold text-[#008F80]">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] py-8 px-4">
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-3">
          <span className="inline-block text-[11px] font-mono font-bold text-[#008F80] bg-[#E6F7F5] px-2.5 py-0.5 rounded-full">
            {data.branch.code}
          </span>
          <h1 className="text-xl font-bold text-[#0D2137]">
            {data.libraryName} - {data.branch.name}
          </h1>
          {data.branch.address && <p className="text-xs text-slate-600">{data.branch.address}</p>}
          <p className="text-xs font-mono text-emerald-700 font-semibold">
            {data.branch.availableSeats} of {data.branch.totalSeats} study seats currently available
          </p>
          <div className="pt-2">
            <Link
              href={`/join/${encodeURIComponent(data.branch.code)}`}
              className="inline-flex min-h-[44px] items-center px-5 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold"
            >
              Join This Branch
            </Link>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-3">
          <h2 className="text-sm font-bold text-[#0D2137]">Available Study Plans</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {data.plans.map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-xl border border-slate-200 flex justify-between items-center"
              >
                <div>
                  <div className="font-bold text-[#0D2137]">{p.name}</div>
                  <div className="text-slate-500 font-mono">{p.durationDays} Days</div>
                </div>
                <div className="font-mono font-bold text-[#008F80]">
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
