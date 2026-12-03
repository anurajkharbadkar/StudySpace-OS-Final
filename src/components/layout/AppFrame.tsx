"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { StudySpaceProvider } from "@/context/StudySpaceContext";
import AppShell from "@/components/layout/AppShell";

const STANDALONE_ROUTES = new Set(["/", "/login", "/start-trial", "/request-demo", "/privacy"]);

export default function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isStandalone = STANDALONE_ROUTES.has(pathname);

  if (isStandalone) {
    return <>{children}</>;
  }

  return (
    <StudySpaceProvider>
      <AppShell>{children}</AppShell>
    </StudySpaceProvider>
  );
}
