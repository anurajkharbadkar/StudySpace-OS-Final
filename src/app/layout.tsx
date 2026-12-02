import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";
import { StudySpaceProvider } from "@/context/StudySpaceContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import AppShell from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "StudySpace OS — Study Library Management System",
  description: "Next-generation operating system for reading rooms and study libraries.",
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
            <StudySpaceProvider>
              <AppShell>{children}</AppShell>
            </StudySpaceProvider>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
