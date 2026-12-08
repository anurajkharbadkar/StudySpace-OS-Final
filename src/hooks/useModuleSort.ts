"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { applyStableSnapshotOrder } from "@/lib/domain/sorting";

export interface UseModuleSortOptions<K extends string> {
  moduleKey: string;
  userId?: string | null;
  defaultKey?: K;
}

/**
 * Persists the user's chosen sort option per module and per user in localStorage,
 * and keeps a stable row-order snapshot so inline mutations (Collect, Remind, Resume)
 * do not cause rows to jump while the user is viewing the list.
 */
export function useModuleSort<K extends string>({
  moduleKey,
  userId,
  defaultKey = "default" as K,
}: UseModuleSortOptions<K>) {
  const storageKey = `studyspace_sort:${userId || "anon"}:${moduleKey}`;
  const [sortKey, setSortKeyState] = useState<K>(defaultKey);
  const snapshotRef = useRef<string[] | null>(null);
  const prevStorageKeyRef = useRef<string>(storageKey);

  useEffect(() => {
    if (prevStorageKeyRef.current !== storageKey) {
      prevStorageKeyRef.current = storageKey;
      snapshotRef.current = null;
    }
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        setSortKeyState(saved as K);
      } else {
        setSortKeyState(defaultKey);
      }
    } catch {
      // ignore storage access errors
    }
  }, [storageKey, defaultKey]);

  const setSortKey = useCallback(
    (nextKey: K) => {
      snapshotRef.current = null;
      setSortKeyState(nextKey);
      try {
        window.localStorage.setItem(storageKey, nextKey);
      } catch {
        // ignore storage access errors
      }
    },
    [storageKey]
  );

  const resetSort = useCallback(() => {
    snapshotRef.current = null;
    setSortKeyState(defaultKey);
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // ignore storage access errors
    }
  }, [storageKey, defaultKey]);

  /**
   * Captures the initial sorted order on first non-empty render and preserves
   * relative positions across inline mutations until sortKey changes or page refreshes.
   */
  const stabilizeOrder = useCallback(
    <T>(sortedItems: T[], getId: (item: T) => string): T[] => {
      if (sortedItems.length === 0) return sortedItems;
      if (!snapshotRef.current) {
        snapshotRef.current = sortedItems.map(getId);
        return sortedItems;
      }
      return applyStableSnapshotOrder(sortedItems, getId, snapshotRef.current);
    },
    []
  );

  return {
    sortKey,
    defaultKey,
    isDefault: sortKey === defaultKey,
    setSortKey,
    resetSort,
    stabilizeOrder,
  };
}
