import React, { Suspense } from "react";
import { permanentRedirect } from "next/navigation";
import { getDatabase } from "@/lib/db";
import { findBranchAndRedirectBySlugOrCode } from "@/lib/domain/public-branch";

async function LegacyJoinRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ branchCode: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { branchCode } = await params;
  const sp = await searchParams;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp || {})) {
    if (typeof v === "string") qs.set(k, v);
    else if (Array.isArray(v)) v.forEach((item) => qs.append(k, item));
  }

  let targetSlug = decodeURIComponent(branchCode || "").trim().toLowerCase();
  try {
    const db = await getDatabase();
    const lookup = findBranchAndRedirectBySlugOrCode(db, branchCode);
    if (lookup.branch) {
      targetSlug = (lookup.branch.slug || lookup.branch.code).toLowerCase();
    }
  } catch {
    // Keep lowercase branchCode slug
  }

  const queryStr = qs.toString();
  permanentRedirect(`/b/${encodeURIComponent(targetSlug)}/join${queryStr ? `?${queryStr}` : ""}`);
  return null;
}

export default function PublicBranchJoinRedirectPage({
  params,
  searchParams,
}: {
  params: Promise<{ branchCode: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-page" />}>
      <LegacyJoinRedirect params={params} searchParams={searchParams} />
    </Suspense>
  );
}
