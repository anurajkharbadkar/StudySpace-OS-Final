import React, { Suspense } from "react";
import { permanentRedirect } from "next/navigation";
import { getDatabase } from "@/lib/db";
import { findBranchAndRedirectBySlugOrCode } from "@/lib/domain/public-branch";
import { EnquireBranchClient } from "@/components/public/EnquireBranchClient";

async function CanonicalEnquireLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  try {
    const db = await getDatabase();
    const lookup = findBranchAndRedirectBySlugOrCode(db, slug);
    if (lookup.redirectToSlug) {
      permanentRedirect(`/b/${encodeURIComponent(lookup.redirectToSlug)}/enquire`);
    }
  } catch {
    // Fall through cleanly
  }
  return <EnquireBranchClient branchCodeOrSlug={slug} />;
}

export default function CanonicalBranchEnquirePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-page" />}>
      <CanonicalEnquireLoader params={params} />
    </Suspense>
  );
}
