import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

export function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const libName = searchParams.get("name")?.trim();
  const branchCode = searchParams.get("lib")?.trim();

  const shortName = libName ? libName.slice(0, 12) : "Student App";
  const name = libName ? `${libName} — Student App` : "StudySpace — Student App";
  const startUrl = branchCode
    ? `/student?lib=${encodeURIComponent(branchCode)}`
    : "/student";

  const manifest = {
    id: "/student",
    name,
    short_name: shortName,
    description:
      "Student portal for library QR check-in, pass validity, fee receipts, notices, and desk requests.",
    start_url: startUrl,
    scope: "/student",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F8FAFC",
    theme_color: "#00796B",
    categories: ["education", "productivity"],
    icons: [
      {
        src: "/icons/icon-192.png?v=3",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png?v=3",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png?v=3",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
