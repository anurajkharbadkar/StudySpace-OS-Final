import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "Student App — StudySpace OS",
  description: "Check in, view your desk pass, pay fees, and message your study library.",
  manifest: "/student/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Student App",
  },
};

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
