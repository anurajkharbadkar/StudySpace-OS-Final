"use client";

import React, { Suspense } from "react";
import { ReportsWorkspace } from "@/components/reports/ReportsWorkspace";

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <div
          data-testid="loading-skeleton"
          aria-busy="true"
          className="space-y-4 animate-pulse"
        >
          <div className="h-7 w-44 rounded-control bg-sunken" />
          <div className="h-24 rounded-card bg-sunken" />
        </div>
      }
    >
      <ReportsWorkspace />
    </Suspense>
  );
}
