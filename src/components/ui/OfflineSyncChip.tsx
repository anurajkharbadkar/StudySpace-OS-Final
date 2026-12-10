"use client";

import React, { useEffect, useState } from "react";
import { WifiOff, RefreshCw } from "lucide-react";
import { flushOfflineQueue, getPendingOfflineCount } from "@/lib/offline/sync-queue";

export function OfflineSyncChip() {
  const [isOnline, setIsOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(window.navigator.onLine);
    setPendingCount(getPendingOfflineCount());

    if ("serviceWorker" in window.navigator) {
      window.navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const syncNow = async () => {
      if (!window.navigator.onLine) return;
      const count = getPendingOfflineCount();
      if (count === 0) return;
      setSyncing(true);
      const res = await flushOfflineQueue();
      setPendingCount(res.remainingCount);
      setSyncing(false);
    };

    const handleOnline = () => {
      setIsOnline(true);
      void syncNow();
    };
    const handleOffline = () => {
      setIsOnline(false);
      setPendingCount(getPendingOfflineCount());
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  if (isOnline && pendingCount === 0) return null;

  return (
    <div
      role="status"
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
        isOnline
          ? "bg-amber-50 border-amber-200 text-amber-800"
          : "bg-slate-100 border-slate-300 text-slate-700"
      }`}
    >
      {isOnline ? (
        <RefreshCw className={`w-3 h-3 ${syncing ? "animate-spin" : ""}`} />
      ) : (
        <WifiOff className="w-3 h-3" />
      )}
      <span>
        {!isOnline
          ? `Offline${pendingCount > 0 ? ` (${pendingCount} queued)` : ""}`
          : syncing
          ? "Syncing..."
          : `${pendingCount} pending sync`}
      </span>
    </div>
  );
}
