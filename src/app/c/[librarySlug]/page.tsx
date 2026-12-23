import React, { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { MapPin, ArrowRight, BookOpen } from "lucide-react";
import { getDatabase } from "@/lib/db";
import { computePlanAdmissionCharge } from "@/lib/domain/billing-rules";
import { getTodayIstDateString } from "@/lib/domain/formatters";
import { computeAvailabilityBand } from "@/lib/domain/public-branch";
import { normalizePublicImageUrl } from "@/lib/domain/public-branch-catalog";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
import { sortShiftsChronologically } from "@/lib/domain/shift-collision";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { formatWholeRupees } from "@/lib/money";

async function loadLibraryHub(librarySlug: string) {
  const query = decodeURIComponent(librarySlug || "").trim().toLowerCase();
  const db = await getDatabase();

  const tenant = (db.tenants || []).find(
    (t) =>
      t.status !== "SUSPENDED" &&
      (t.code.toLowerCase() === query ||
        t.id.toLowerCase() === query ||
        t.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") === query)
  );
  if (!tenant) return null;

  const branches = (db.branches || []).filter(
    (b) =>
      b.tenantId === tenant.id &&
      b.isActive !== false &&
      (b.publicStatus || "PUBLISHED") !== "DRAFT"
  );
  if (branches.length === 0) return null;

  const today = getTodayIstDateString();
  const shifts = sortShiftsChronologically(
    (db.shifts || []).filter((s) => !s.tenantId || s.tenantId === tenant.id)
  );

  const items = branches.map((b) => {
    const seats = (db.seats || []).filter(
      (s) =>
        s.isActive !== false &&
        (!s.tenantId || s.tenantId === tenant.id) &&
        (!s.branchId || s.branchId === b.id)
    );
    const freeCount = seats.filter(
      (s) =>
        deriveSeatStatusForShift(
          s,
          (db.students || []).filter((st) => st.tenantId === tenant.id),
          undefined,
          shifts
        ).status === "AVAILABLE"
    ).length;

    const plans = (db.plans || []).filter(
      (p) =>
        p.isActive !== false &&
        (!p.tenantId || p.tenantId === tenant.id) &&
        (!p.branchId || p.branchId === b.id)
    );
    const startingFeePaise =
      plans.length > 0
        ? Math.min(
            ...plans.map(
              (p) => computePlanAdmissionCharge({ plan: p, startDate: today }).feePaise
            )
          )
        : null;

    const band = computeAvailabilityBand(
      freeCount,
      seats.length,
      b.availabilityDisplay || "BANDS"
    );

    return {
      id: b.id,
      name: b.name,
      slug: b.slug || b.code.toLowerCase(),
      address: b.address || "",
      openingHours: b.openingHours || "06:00 AM - 11:00 PM",
      publicStatus: b.publicStatus || "PUBLISHED",
      band,
      startingFeePaise,
    };
  });

  return { tenant, branches: items };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ librarySlug: string }>;
}): Promise<Metadata> {
  const { librarySlug } = await params;
  const label = decodeURIComponent(librarySlug || "").toUpperCase() || "Study Library";
  return {
    title: `${label} — All Branches | StudySpace OS`,
    description: "Compare study library branches, availability bands, and starting fees.",
  };
}

async function LibraryHubContent({
  params,
}: {
  params: Promise<{ librarySlug: string }>;
}) {
  const { librarySlug } = await params;
  const hub = await loadLibraryHub(librarySlug);

  if (!hub) {
    return (
      <div className="min-h-screen bg-page p-4 flex items-center justify-center">
        <div className="bg-surface rounded-container border border-line p-6 max-w-md w-full text-center space-y-3">
          <p className="text-section font-semibold text-fg">
            This study library page is not available.
          </p>
          <p className="text-secondary text-fg-2">
            Check the link with your library branch desk.
          </p>
        </div>
      </div>
    );
  }

  const bandLabels: Record<
    string,
    { text: string; variant: "active" | "expiring" | "overdue" | "neutral" }
  > = {
    OPEN: { text: "Available", variant: "active" },
    LOW: { text: "Few left", variant: "expiring" },
    WAITLIST: { text: "Waitlist", variant: "overdue" },
    HIDDEN: { text: "Enquire for seats", variant: "neutral" },
  };

  const bannerUrl = hub.tenant.bannerUrl
    ? normalizePublicImageUrl(hub.tenant.bannerUrl)
    : "";
  const logoUrl = hub.tenant.logoUrl
    ? normalizePublicImageUrl(hub.tenant.logoUrl)
    : "";

  return (
    <div className="min-h-screen bg-page py-6 px-4 sm:px-6 pb-16">
      <div className="max-w-5xl mx-auto space-y-5">
        <Section className="overflow-hidden">
          {bannerUrl && (
            <div className="w-full h-32 sm:h-40 bg-sunken overflow-hidden">
              <img
                src={bannerUrl}
                alt={`${hub.tenant.name} banner`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <div className="p-5 sm:p-6 flex items-start gap-3">
            {logoUrl ? (
              <div className="w-11 h-11 rounded-control bg-surface border border-line overflow-hidden shrink-0">
                <img
                  src={logoUrl}
                  alt={`${hub.tenant.name} logo`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div className="w-11 h-11 rounded-control bg-accent flex items-center justify-center text-on-accent shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-overline text-fg-3 uppercase font-semibold">
                {hub.branches.length} Branches
              </p>
              <h1 className="font-display text-page-title font-bold text-fg">{hub.tenant.name}</h1>
              <p className="text-secondary text-fg-2 mt-1">
                Choose a branch to inspect shift fees, amenities, and seat availability.
              </p>
            </div>
          </div>
        </Section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {hub.branches.map((br) => {
            const bandInfo = bandLabels[br.band] || bandLabels.OPEN;
            return (
              <Link
                key={br.id}
                href={`/b/${encodeURIComponent(br.slug)}`}
                className="block rounded-card border border-line bg-surface p-4 hover:border-accent transition-colors"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-section font-semibold text-fg">{br.name}</h2>
                      <Badge variant={bandInfo.variant}>{bandInfo.text}</Badge>
                      {br.publicStatus === "PAUSED" && (
                        <Badge variant="expiring">Admissions Paused</Badge>
                      )}
                    </div>
                    {br.address && (
                      <p className="text-caption text-fg-2 flex items-center gap-1 mt-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0 text-fg-3" />
                        <span>{br.address}</span>
                      </p>
                    )}
                    <p className="text-caption text-fg-3 mt-1">{br.openingHours}</p>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    {br.startingFeePaise !== null && (
                      <p className="text-sm font-semibold text-fg tabular-nums">
                        From {formatWholeRupees(br.startingFeePaise)}
                      </p>
                    )}
                    <span className={buttonClasses({ variant: "secondary", size: "sm" })}>
                      View Branch
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function LibraryHubPage({
  params,
}: {
  params: Promise<{ librarySlug: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-page" />}>
      <LibraryHubContent params={params} />
    </Suspense>
  );
}
