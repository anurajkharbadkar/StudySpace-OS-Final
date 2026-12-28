import type { Metadata, Viewport } from "next";
import Script from "next/script";
import {
  Bricolage_Grotesque,
  Hanken_Grotesk,
  Noto_Sans_Devanagari,
} from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import AppFrame from "@/components/layout/AppFrame";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["500", "700", "800"],
  variable: "--font-bricolage",
  display: "swap",
});

const hanken = Hanken_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-hanken",
  display: "swap",
});

const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "600", "700"],
  variable: "--font-devanagari",
  display: "swap",
});

export const metadata: Metadata = {
  title: "StudySpace OS — Operating System for Reading Rooms & Study Libraries",
  description:
    "Manage multi-shift seat maps, UPI fee collection, daily cash closing, anti-proxy QR attendance, and multi-branch study libraries from one platform.",
  applicationName: "StudySpace OS",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "StudySpace OS",
  },
  icons: {
    icon: [
      { url: "/icons/icon.svg?v=3", type: "image/svg+xml" },
      { url: "/icons/favicon-32.png?v=3", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png?v=3", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png?v=3", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png?v=3", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "StudySpace OS — Operating System for Reading Rooms & Study Libraries",
    description:
      "Run your study library: seats, students, fees and dues in one simple app.",
    images: [
      {
        url: "/icons/og-image.png",
        width: 1200,
        height: 630,
        alt: "StudySpace OS — Your library, in order.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "StudySpace OS — Operating System for Reading Rooms & Study Libraries",
    description:
      "Run your study library: seats, students, fees and dues in one simple app.",
    images: ["/icons/og-image.png"],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#0B1120" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const THEME_INIT_SCRIPT = `(function(){try{var k="studyspace_theme";var t=localStorage.getItem(k)||"light";var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;if(d){r.classList.add("dark");r.style.colorScheme="dark";}else{r.classList.remove("dark");r.style.colorScheme="light";}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`h-full antialiased ${bricolage.variable} ${hanken.variable} ${devanagari.variable}`}
    >
      <body className="h-full flex flex-col bg-page text-fg font-sans">
        <Script id="studyspace-theme-init" strategy="beforeInteractive">
          {THEME_INIT_SCRIPT}
        </Script>
        <ThemeProvider>
          <LanguageProvider>
            <AppFrame>{children}</AppFrame>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
