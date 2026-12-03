"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { Section } from "./Section";

export function AccessRestrictedCard({
  title = "Access Restricted",
  description = "Your role does not currently have permission to view this module. Ask a Library Owner or Manager to enable access in Settings.",
  backHref = "/dashboard",
  backLabel = "Back to Dashboard",
}: {
  title?: string;
  description?: string;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="max-w-xl mx-auto mt-10">
      <Section variant="card" className="text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-[#0D2137] dark:text-white">
            {title}
          </h1>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {description}
          </p>
        </div>
        <Link
          href={backHref}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backLabel}</span>
        </Link>
      </Section>
    </div>
  );
}
