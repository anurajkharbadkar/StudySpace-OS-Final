import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";
import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import AppFrame from "@/components/layout/AppFrame";

export const metadata: Metadata = {
  title: "StudySpace OS — Operating System for Reading Rooms & Study Libraries",
  description:
    "Manage multi-shift seat maps, UPI fee collection, daily cash closing, anti-proxy QR attendance, and multi-branch study libraries from one platform.",
  applicationName: "StudySpace OS",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "StudySpace OS",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#00A896",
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
    <html lang="en" suppressHydrationWarning className="h-full antialiased">
      <body className="h-full flex flex-col bg-[#F5F7FA] dark:bg-[#0B1120] text-[#1E293B] dark:text-[#E2E8F0]">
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
