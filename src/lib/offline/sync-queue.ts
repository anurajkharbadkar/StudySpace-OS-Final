export interface OfflineQueueItem {
  id: string;
  endpoint: string;
  method: "POST" | "PATCH";
  body: Record<string, unknown>;
  idempotencyKey: string;
  createdAt: string;
  retries: number;
}

const STORAGE_KEY = "studyspace_offline_queue_v1";

function readQueue(): OfflineQueueItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueueItem[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(items: OfflineQueueItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors
  }
}

export function getPendingOfflineCount(): number {
  return readQueue().length;
}

export function enqueueOfflineAction(
  endpoint: string,
  method: "POST" | "PATCH",
  body: Record<string, unknown>
): OfflineQueueItem {
  const item: OfflineQueueItem = {
    id: `off-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    endpoint,
    method,
    body,
    idempotencyKey: `off-idem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    retries: 0,
  };
  const next = [...readQueue(), item];
  writeQueue(next);
  return item;
}

export async function flushOfflineQueue(): Promise<{
  syncedCount: number;
  remainingCount: number;
}> {
  const queue = readQueue();
  if (queue.length === 0) return { syncedCount: 0, remainingCount: 0 };

  const remaining: OfflineQueueItem[] = [];
  let syncedCount = 0;

  for (const item of queue) {
    try {
      const res = await fetch(item.endpoint, {
        method: item.method,
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": item.idempotencyKey,
        },
        body: JSON.stringify(item.body),
      });
      if (res.ok || res.status === 409) {
        syncedCount++;
      } else {
        remaining.push({ ...item, retries: item.retries + 1 });
      }
    } catch {
      remaining.push({ ...item, retries: item.retries + 1 });
    }
  }

  writeQueue(remaining);
  return { syncedCount, remainingCount: remaining.length };
}
