import type { Branch, Tenant } from "@/types";
import {
  isPreviousSlugActive,
  RESERVED_PUBLIC_SLUGS,
  validatePublicBranchSlug,
} from "./public-branch-catalog";

/**
 * Normalizes any label (library name, city, branch name/code) into a clean
 * lowercase URL path segment containing only `[a-z0-9-]`.
 */
export function slugifyPublicSegment(
  raw: string,
  fallback = "library",
  maxLen = 32
): string {
  const clean = (raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!clean) return fallback;
  const sliced = clean.slice(0, maxLen).replace(/-+$/g, "");
  return sliced || fallback;
}

function getEffectiveTenantSlug(t: Tenant): string {
  if (t.slug && t.slug.trim()) return t.slug.trim().toLowerCase();
  return slugifyPublicSegment(t.name || t.id, "library", 32);
}

/**
 * Allocates a globally unique public library slug (`/c/<slug>` and branch slug prefix).
 * Uses `<name>`, then `<name>-<city>`, then numeric suffixes (`-2`, `-3`, ...).
 */
export function allocateUniqueTenantSlug(
  tenants: Tenant[],
  libraryName: string,
  city?: string,
  ignoreTenantId?: string
): string {
  const taken = new Set<string>(RESERVED_PUBLIC_SLUGS);
  for (const t of tenants) {
    if (ignoreTenantId && t.id === ignoreTenantId) continue;
    if (t.slug?.trim()) taken.add(t.slug.trim().toLowerCase());
    if (t.id?.trim()) taken.add(t.id.trim().toLowerCase());
  }

  let base = slugifyPublicSegment(libraryName, "library", 30);
  if (base.length < 3) base = `${base}-lib`.slice(0, 30);
  if (!taken.has(base)) return base;

  const citySeg = city ? slugifyPublicSegment(city, "", 16) : "";
  if (citySeg) {
    const withCity = `${base.slice(0, 26)}-${citySeg}`.slice(0, 40).replace(/-+$/g, "");
    if (withCity.length >= 3 && !taken.has(withCity)) return withCity;
  }

  let counter = 2;
  while (counter < 10_000) {
    const suffix = `-${counter}`;
    const candidate = `${base.slice(0, 40 - suffix.length)}${suffix}`.replace(/-+$/g, "");
    if (candidate.length >= 3 && !taken.has(candidate)) {
      return candidate;
    }
    counter += 1;
  }
  return `${base.slice(0, 28)}-${Date.now().toString(36)}`.slice(0, 40);
}

/**
 * Allocates a globally unique short Tenant Code (`APX`, `APX2`, ...) while allowing
 * multiple libraries to share readable receipt prefixes (`APX`) if desired.
 */
export function allocateUniqueTenantCode(
  tenants: Tenant[],
  basePrefix: string,
  ignoreTenantId?: string
): string {
  const cleanBase =
    basePrefix
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 6) || "LIB";

  const taken = new Set<string>();
  for (const t of tenants) {
    if (ignoreTenantId && t.id === ignoreTenantId) continue;
    if (t.code?.trim()) taken.add(t.code.trim().toUpperCase());
  }

  if (!taken.has(cleanBase)) return cleanBase;

  let counter = 2;
  while (counter < 10_000) {
    const suffix = String(counter);
    const candidate = `${cleanBase.slice(0, 8 - suffix.length)}${suffix}`;
    if (!taken.has(candidate)) return candidate;
    counter += 1;
  }
  return `${cleanBase.slice(0, 4)}${Date.now().toString(36).toUpperCase().slice(-4)}`;
}

/**
 * Checks whether a candidate branch slug collides globally with another branch's
 * active slug or active 12-month `previousSlugs` history.
 */
export function checkBranchSlugCollision(
  branches: Branch[],
  candidateSlug: string,
  ignoreBranchId?: string
): Branch | undefined {
  const lower = candidateSlug.trim().toLowerCase();
  if (!lower) return undefined;
  return branches.find((b) => {
    if (ignoreBranchId && b.id === ignoreBranchId) return false;
    if ((b.slug || "").trim().toLowerCase() === lower) return true;
    return (b.previousSlugs || []).some(
      (p) => p.slug.toLowerCase() === lower && isPreviousSlugActive(p.changedAt)
    );
  });
}

/**
 * Allocates a globally unique public branch slug (`/b/<slug>`), scoping auto-generated
 * slugs under `<tenantSlug>-<branchNameOrCode>` so two different libraries can both have
 * branch code `MAIN` or `01` without blocking each other.
 */
export function allocateUniqueBranchSlug(params: {
  branches: Branch[];
  tenantSlug: string;
  branchNameOrCode: string;
  preferredSlug?: string;
  ignoreBranchId?: string;
}): string {
  const { branches, tenantSlug, branchNameOrCode, preferredSlug, ignoreBranchId } = params;

  const isAvailable = (candidate: string): boolean => {
    const check = validatePublicBranchSlug(candidate);
    if (!check.ok || !check.slug) return false;
    return !checkBranchSlugCollision(branches, check.slug, ignoreBranchId);
  };

  if (preferredSlug?.trim()) {
    const check = validatePublicBranchSlug(preferredSlug);
    if (check.ok && check.slug && isAvailable(check.slug)) {
      return check.slug;
    }
  }

  const tenantPart = slugifyPublicSegment(tenantSlug, "library", 24);
  let branchPart = slugifyPublicSegment(branchNameOrCode, "main", 40);
  // Avoid redundant prefix like "apex-study-library-apex-study-library" when branch name starts with library name
  if (branchPart === tenantPart) {
    branchPart = "main";
  } else if (branchPart.startsWith(`${tenantPart}-`)) {
    branchPart = branchPart.slice(tenantPart.length + 1) || "main";
  }
  branchPart = branchPart.slice(0, 18).replace(/-+$/g, "") || "main";

  const baseCandidate = `${tenantPart}-${branchPart}`
    .slice(0, 40)
    .replace(/-+$/g, "");
  if (baseCandidate.length >= 3 && isAvailable(baseCandidate)) {
    return baseCandidate;
  }

  let counter = 2;
  while (counter < 10_000) {
    const suffix = `-${counter}`;
    const candidate = `${baseCandidate.slice(0, 40 - suffix.length)}${suffix}`.replace(
      /-+$/g,
      ""
    );
    if (isAvailable(candidate)) return candidate;
    counter += 1;
  }

  return `${tenantPart.slice(0, 24)}-${Date.now().toString(36)}`.slice(0, 40);
}

/**
 * Resolves a tenant from a public hub slug (`/c/<slug>`) or staff login `Library Code`.
 * Unique identifiers (`id`, `slug`) win immediately; shared `code` / `receiptPrefix` /
 * slugified `name` only succeed when unambiguous (exactly 1 match), returning
 * `{ ambiguous: true }` rather than silently picking the wrong tenant when two
 * libraries share a name or prefix.
 */
export function resolveTenantBySlugOrCode(
  tenants: Tenant[],
  rawQuery: string,
  options?: {
    includeSuspended?: boolean;
    allowNameMatch?: boolean;
    allowReceiptPrefix?: boolean;
  }
): { tenant?: Tenant; ambiguous?: boolean } {
  const query = decodeURIComponent(rawQuery || "").trim().toLowerCase();
  if (!query) return {};

  const pool = options?.includeSuspended
    ? tenants
    : tenants.filter((t) => t.status !== "SUSPENDED");

  // 1. Exact unique primary identifiers
  const exactId = pool.find((t) => t.id.toLowerCase() === query);
  if (exactId) return { tenant: exactId };

  const exactSlug = pool.filter((t) => (t.slug || "").trim().toLowerCase() === query);
  if (exactSlug.length === 1) return { tenant: exactSlug[0] };
  if (exactSlug.length > 1) return { ambiguous: true };

  // 2. Short tenant code (now allocated uniquely on new signups)
  const codeMatches = pool.filter((t) => (t.code || "").trim().toLowerCase() === query);
  if (codeMatches.length === 1) return { tenant: codeMatches[0] };
  if (codeMatches.length > 1) return { ambiguous: true };

  // 3. Legacy/shared receipt prefix fallback (fail-closed if multiple libraries share APX)
  if (options?.allowReceiptPrefix !== false) {
    const prefixMatches = pool.filter(
      (t) => (t.receiptPrefix || "").trim().toLowerCase() === query
    );
    if (prefixMatches.length === 1) return { tenant: prefixMatches[0] };
    if (prefixMatches.length > 1) return { ambiguous: true };
  }

  // 4. Optional library name slug fallback (e.g. /c/apex-study-library)
  if (options?.allowNameMatch) {
    const nameMatches = pool.filter(
      (t) => getEffectiveTenantSlug(t) === query || slugifyPublicSegment(t.name, "", 40) === query
    );
    if (nameMatches.length === 1) return { tenant: nameMatches[0] };
    if (nameMatches.length > 1) return { ambiguous: true };
  }

  return {};
}

/**
 * Resolves tenant IDs matching a student-provided `branchCode` (or branch slug/id).
 * Unique `slug` / `id` narrows strictly to 1 tenant; shared `code` narrows to all
 * matching tenants so a student at Tenant #2 is never blocked by Tenant #1 owning
 * the same branch code (e.g. `APX-01`).
 */
export function resolveBranchTenantIdsScope(
  branches: Branch[],
  rawBranchCode?: string
): Set<string> | null {
  const q = decodeURIComponent(rawBranchCode || "").trim().toLowerCase();
  if (!q) return null;

  const exactSlugOrId = branches.filter(
    (b) =>
      b.isActive !== false &&
      ((b.slug || "").trim().toLowerCase() === q || b.id.toLowerCase() === q)
  );
  if (exactSlugOrId.length === 1) {
    return new Set([exactSlugOrId[0].tenantId]);
  }
  if (exactSlugOrId.length > 1) {
    return new Set(exactSlugOrId.map((b) => b.tenantId));
  }

  const codeMatches = branches.filter(
    (b) => b.isActive !== false && b.code.trim().toLowerCase() === q
  );
  if (codeMatches.length > 0) {
    return new Set(codeMatches.map((b) => b.tenantId));
  }
  return null;
}
