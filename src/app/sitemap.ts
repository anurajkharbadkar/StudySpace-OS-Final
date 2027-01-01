import type { MetadataRoute } from "next";
import { getDatabase } from "@/lib/db";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "https://studyspace.os";

  try {
    const db = await getDatabase();
    const activeTenants = new Set(
      (db.tenants || [])
        .filter((t) => t.status !== "SUSPENDED")
        .map((t) => t.id)
    );

    const publishedBranches = (db.branches || []).filter(
      (b) =>
        b.isActive !== false &&
        activeTenants.has(b.tenantId) &&
        (b.publicStatus || "PUBLISHED") === "PUBLISHED"
    );

    const entries: MetadataRoute.Sitemap = [
      {
        url: `${baseUrl}/`,
        changeFrequency: "weekly",
        priority: 1,
      },
    ];

    const branchesByTenant = new Map<string, number>();
    for (const b of publishedBranches) {
      const slug = (b.slug || b.code).toLowerCase();
      entries.push({
        url: `${baseUrl}/b/${encodeURIComponent(slug)}`,
        changeFrequency: "daily",
        priority: 0.9,
      });
      branchesByTenant.set(b.tenantId, (branchesByTenant.get(b.tenantId) || 0) + 1);
    }

    for (const tenant of db.tenants || []) {
      if ((branchesByTenant.get(tenant.id) || 0) >= 2) {
        const libSlug = (tenant.slug || tenant.code || tenant.id).toLowerCase();
        entries.push({
          url: `${baseUrl}/c/${encodeURIComponent(libSlug)}`,
          changeFrequency: "daily",
          priority: 0.8,
        });
      }
    }

    return entries;
  } catch {
    return [{ url: `${baseUrl}/`, changeFrequency: "weekly", priority: 1 }];
  }
}
