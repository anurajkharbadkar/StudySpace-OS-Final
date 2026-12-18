import React, { Suspense } from "react";
import { permanentRedirect } from "next/navigation";
import { getDatabase } from "@/lib/db";
import { findBranchAndRedirectBySlugOrCode } from "@/lib/domain/public-branch";
import { JoinBranchClient } from "@/components/public/JoinBranchClient";

async function CanonicalJoinLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  try {
    const db = await getDatabase();
    const lookup = findBranchAndRedirectBySlugOrCode(db, slug);
    if (lookup.redirectToSlug) {
      permanentRedirect(`/b/${encodeURIComponent(lookup.redirectToSlug)}/join`);
    }
  } catch {
    // Fall through cleanly to client render
  }
  return <JoinBranchClient branchCodeOrSlug={slug} />;
}

export default function CanonicalBranchJoinPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-page" />}>
      <CanonicalJoinLoader params={params} />
    </Suspense>
  );
}
