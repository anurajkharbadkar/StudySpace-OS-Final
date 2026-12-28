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
  icons: {
    icon: [
      { url: "/icons/icon.svg?v=3", type: "image/svg+xml" },
      { url: "/icons/icon-192.png?v=3", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png?v=3", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png?v=3", sizes: "180x180", type: "image/png" }],
  },
};

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
