"use client";

import React, { Suspense } from "react";
import { usePathname } from "next/navigation";
import { StudySpaceProvider } from "@/context/StudySpaceContext";
import AppShell from "@/components/layout/AppShell";
import { PwaInstallProvider } from "@/components/pwa/PwaInstallProvider";

const STANDALONE_ROUTES = new Set(["/", "/login", "/start-trial", "/request-demo", "/privacy", "/terms"]);

function AppFrameInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isStandalone =
    STANDALONE_ROUTES.has(pathname) ||
    pathname === "/student" ||
    pathname.startsWith("/student/") ||
    pathname === "/join" ||
    pathname.startsWith("/join/") ||
    pathname === "/enquire" ||
    pathname.startsWith("/enquire/") ||
    pathname === "/b" ||
    pathname.startsWith("/b/") ||
    pathname === "/c" ||
    pathname.startsWith("/c/") ||
    pathname === "/dev/kit";

  if (isStandalone) {
    return <>{children}</>;
  }

  return (
    <StudySpaceProvider>
      <AppShell>{children}</AppShell>
    </StudySpaceProvider>
  );
}

export default function AppFrame({ children }: { children: React.ReactNode }) {
  return (
    <PwaInstallProvider>
      <Suspense fallback={<div className="min-h-dvh bg-page" />}>
        <AppFrameInner>{children}</AppFrameInner>
      </Suspense>
    </PwaInstallProvider>
  );
}
