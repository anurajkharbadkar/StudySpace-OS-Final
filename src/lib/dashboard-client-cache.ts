import type { DashboardPayload } from "@/lib/domain/dashboard-engine";
import type { DashboardRange } from "@/types";

interface CachedDashboardEntry {
  payload: DashboardPayload;
  fetchedAtMs: number;
}

interface PrewarmSlot {
  queryKey: string;
  startedAtMs: number;
  promise: Promise<DashboardPayload | null>;
}

const MAX_CACHE_ENTRIES = 16;
const CACHE_SOFT_TTL_MS = 5 * 60_000;
const PREWARM_DEDUPE_MS = 5_000;

const IS_TEST_ENV =
  process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);

const payloadCache = new Map<string, CachedDashboardEntry>();
let activePrewarm: PrewarmSlot | null = null;

function buildQueryString(
  branchId?: string | "ALL",
  range?: DashboardRange,
  trendMetric?: "attendance" | "collection"
): string {
  const query = new URLSearchParams();
  if (branchId && branchId !== "ALL") {
    query.set("branchId", branchId);
  }
  if (range) query.set("range", range);
  if (trendMetric) query.set("trendMetric", trendMetric);
  return query.toString();
}

export function buildDashboardClientCacheKey(params: {
  tenantId: string;
  branchId: string | "ALL";
  role: string;
  userId?: string | null;
  range?: DashboardRange;
  trendMetric?: "attendance" | "collection";
}): string {
  return [
    params.tenantId || "anon-tenant",
    params.branchId || "ALL",
    params.role || "unknown-role",
    params.userId || "anon-user",
    params.range || "default",
    params.trendMetric || "default",
  ].join("|");
}

export function getCachedDashboardPayload(
  key: string
): CachedDashboardEntry | null {
  if (IS_TEST_ENV || typeof window === "undefined") return null;
  const hit = payloadCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.fetchedAtMs > CACHE_SOFT_TTL_MS) {
    payloadCache.delete(key);
    return null;
  }
  // Refresh LRU order on read
  payloadCache.delete(key);
  payloadCache.set(key, hit);
  return hit;
}

export function setCachedDashboardPayload(
  key: string,
  payload: DashboardPayload,
  fetchedAtMs: number = Date.now()
): void {
  if (IS_TEST_ENV || typeof window === "undefined") return;
  if (payloadCache.has(key)) {
    payloadCache.delete(key);
  } else if (payloadCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = payloadCache.keys().next().value;
    if (oldestKey) payloadCache.delete(oldestKey);
  }
  payloadCache.set(key, { payload, fetchedAtMs });
}

export function invalidateDashboardClientCache(tenantId?: string): void {
  activePrewarm = null;
  if (!tenantId) {
    payloadCache.clear();
    return;
  }
  const prefix = `${tenantId}|`;
  for (const key of payloadCache.keys()) {
    if (key.startsWith(prefix)) {
      payloadCache.delete(key);
    }
  }
}

function isValidDashboardPayload(payload: unknown): payload is DashboardPayload {
  const candidate = payload as Partial<DashboardPayload> | null;
  return Boolean(
    candidate &&
      Array.isArray(candidate.focus) &&
      candidate.live &&
      Array.isArray(candidate.snoozedOrDismissedRules)
  );
}

/**
 * Starts an early browser-side `/api/dashboard` fetch in parallel with workspace
 * bootstrap (`AppShell` auth hydration or Sidebar hover intent) so `/dashboard`
 * mounts immediately without a sequential round-trip waterfall.
 */
export function prewarmDashboardFetch(branchId?: string | "ALL"): void {
  if (IS_TEST_ENV || typeof window === "undefined") return;
  const queryKey = buildQueryString(branchId);
  const now = Date.now();
  if (
    activePrewarm &&
    activePrewarm.queryKey === queryKey &&
    now - activePrewarm.startedAtMs < PREWARM_DEDUPE_MS
  ) {
    return;
  }

  const url = queryKey ? `/api/dashboard?${queryKey}` : "/api/dashboard";
  const promise = fetch(url, { cache: "no-store" })
    .then(async (res) => {
      if (!res.ok) return null;
      const json: unknown = await res.json().catch(() => null);
      return isValidDashboardPayload(json) ? json : null;
    })
    .catch(() => null);

  activePrewarm = { queryKey, startedAtMs: now, promise };
}

/**
 * Reuses an already-started or recently-resolved prewarm promise when matching
 * the initial dashboard query, avoiding a duplicate request on mount.
 */
export function consumePrewarmedDashboard(
  branchId?: string | "ALL",
  range?: DashboardRange,
  trendMetric?: "attendance" | "collection"
): Promise<DashboardPayload | null> | null {
  if (IS_TEST_ENV || typeof window === "undefined") return null;
  if (!activePrewarm) return null;
  const queryKey = buildQueryString(branchId, range, trendMetric);
  if (
    activePrewarm.queryKey !== queryKey ||
    Date.now() - activePrewarm.startedAtMs >= PREWARM_DEDUPE_MS
  ) {
    return null;
  }
  const slot = activePrewarm;
  activePrewarm = null;
  return slot.promise;
}
