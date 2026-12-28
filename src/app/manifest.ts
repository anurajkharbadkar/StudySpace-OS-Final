import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "StudySpace OS — Study Library Management",
    short_name: "StudySpace OS",
    description:
      "Operating system for reading rooms and study libraries: multi-shift seat maps, UPI fee collection, daily cash closing, and QR attendance.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F5F7FA",
    theme_color: "#00796B",
    prefer_related_applications: false,
    categories: ["business", "productivity", "education"],
    icons: [
      {
        src: "/icons/icon-192.png?v=4",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png?v=4",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png?v=4",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
