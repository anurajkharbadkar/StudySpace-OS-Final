"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Legacy `/memberships` route consolidated into `/students`.
 * Preserves query params (e.g. `?filter=expiring`, `?filter=needs_action`, `?filter=dues`).
 */
export default function MembershipsRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    const query = typeof window !== "undefined" ? window.location.search : "";
    router.replace(`/students${query}`);
  }, [router]);

  return (
    <div className="min-h-[240px] flex items-center justify-center text-caption text-fg-3">
      Opening Students directory...
    </div>
  );
}
