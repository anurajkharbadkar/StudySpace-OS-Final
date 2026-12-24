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
      const isLocalHost =
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1";
      if (process.env.NODE_ENV !== "production" || isLocalHost) {
        window.navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => undefined);
      } else {
        window.navigator.serviceWorker.register("/sw.js").catch(() => undefined);
      }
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
      className={`inline-flex items-center gap-1.5 h-[22px] px-2.5 rounded-full text-caption font-medium ${
        isOnline ? "bg-warn-tint text-warn" : "bg-neutral-tint text-neutral"
      }`}
    >
      {isOnline ? (
        <RefreshCw
          strokeWidth={1.75}
          className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`}
        />
      ) : (
        <WifiOff strokeWidth={1.75} className="w-3.5 h-3.5" />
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
