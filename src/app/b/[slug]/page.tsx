import React, { Suspense } from "react";
import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { getDatabase } from "@/lib/db";
import { resolvePublicBranchShowcase } from "@/lib/domain/public-branch";
import { formatPaise } from "@/lib/money";
import { PublicBranchShowcaseClient } from "@/components/public/PublicBranchShowcaseClient";

async function safeLoadShowcase(slug: string) {
  try {
    const db = await getDatabase();
    return resolvePublicBranchShowcase({
      db,
      slugOrCode: slug,
      includeAvailability: true,
      includeSeatMapForOtp: false,
    });
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const resolved = await safeLoadShowcase(slug);
  if (!resolved || !resolved.ok) {
    return {
      title: "Study Library Showcase | StudySpace",
      description: "Study library information, plans, and enrollments.",
      robots: { index: false, follow: false },
    };
  }

  const showcase = resolved.showcase;
  const lowestPlan =
    showcase.plans.length > 0
      ? showcase.plans.reduce((min, p) => (p.feePaise < min.feePaise ? p : min), showcase.plans[0])
      : null;
  const feeText = lowestPlan ? `Plans from ${formatPaise(lowestPlan.feePaise)}` : "Flexible study plans";
  const cityLabel = showcase.branch.address
    ? showcase.branch.address.split(",").slice(-2).join(",").trim()
    : "";

  // C2 + PP-O01 + PP-O04: Never place volatile seat counts inside cached Open Graph tags.
  const title = cityLabel
    ? `Study library in ${cityLabel} — ${showcase.libraryName}`
    : `${showcase.libraryName} - ${showcase.branch.name}`;
  const description = `${feeText}${
    showcase.branch.amenities.length > 0
      ? ` | ${showcase.branch.amenities.slice(0, 3).join(", ")}`
      : ""
  }${showcase.branch.address ? ` | ${showcase.branch.address}` : ""}`;
  const firstPhoto = showcase.branch.photos[0]?.url;

  return {
    title,
    description,
    ...(showcase.branch.publicStatus !== "PUBLISHED"
      ? { robots: { index: false, follow: false } }
      : {}),
    openGraph: {
      title,
      description,
      type: "website",
      ...(firstPhoto ? { images: [{ url: firstPhoto, width: 1200, height: 630 }] } : {}),
    },
    twitter: {
      card: firstPhoto ? "summary_large_image" : "summary",
      title,
      description,
    },
  };
}

async function PublicBranchShowcaseLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const resolved = await safeLoadShowcase(slug);

  if (resolved && !resolved.ok && resolved.redirectToSlug) {
    permanentRedirect(`/b/${encodeURIComponent(resolved.redirectToSlug)}`);
  }

  const showcase = resolved && resolved.ok ? resolved.showcase : null;

  const jsonLd = showcase
    ? {
        "@context": "https://schema.org",
        "@type": "EducationalOrganization",
        name: `${showcase.libraryName} - ${showcase.branch.name}`,
        ...(showcase.branch.publicBio ? { description: showcase.branch.publicBio } : {}),
        ...(showcase.branch.address ? { address: showcase.branch.address } : {}),
        ...(showcase.branch.phone ? { telephone: showcase.branch.phone } : {}),
        openingHours: showcase.branch.openingHours,
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <PublicBranchShowcaseClient slug={slug} initialShowcase={showcase} />
    </>
  );
}

export default function PublicBranchShowcasePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-page" />}>
      <PublicBranchShowcaseLoader params={params} />
    </Suspense>
  );
}
