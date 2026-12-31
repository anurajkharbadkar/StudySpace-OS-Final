import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import React from "react";
import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { StudySpaceProvider } from "@/context/StudySpaceContext";
import TopNavbar from "@/components/layout/TopNavbar";
import { buttonClasses } from "@/components/ui/Button";
import SettingsPage from "@/app/settings/page";

describe("Theme & Language Switcher (in Settings) & Clean TopNavbar", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
  });

  it("switches directly between Light, Dark, and System themes in Settings and updates html.dark + localStorage", () => {
    render(
      <ThemeProvider>
        <LanguageProvider>
          <StudySpaceProvider>
            <SettingsPage />
          </StudySpaceProvider>
        </LanguageProvider>
      </ThemeProvider>
    );

    fireEvent.click(screen.getByRole("tab", { name: /Appearance & Language/i }));

    const darkBtn = screen.getByRole("button", { name: /Switch to Dark theme/i });
    const lightBtn = screen.getByRole("button", { name: /Switch to Light theme/i });
    const systemBtn = screen.getByRole("button", { name: /Switch to System theme/i });

    fireEvent.click(darkBtn);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("studyspace_theme")).toBe("dark");

    fireEvent.click(lightBtn);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(localStorage.getItem("studyspace_theme")).toBe("light");

    fireEvent.click(systemBtn);
    expect(localStorage.getItem("studyspace_theme")).toBe("system");
  });

  it("hydrates persisted dark preference from localStorage without mismatching button state", () => {
    localStorage.setItem("studyspace_theme", "dark");

    render(
      <ThemeProvider>
        <LanguageProvider>
          <StudySpaceProvider>
            <SettingsPage />
          </StudySpaceProvider>
        </LanguageProvider>
      </ThemeProvider>
    );

    fireEvent.click(screen.getByRole("tab", { name: /Appearance & Language/i }));

    const darkBtn = screen.getByRole("button", { name: /Switch to Dark theme/i });
    const lightBtn = screen.getByRole("button", { name: /Switch to Light theme/i });

    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(darkBtn.getAttribute("aria-pressed")).toBe("true");
    expect(lightBtn.getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps TopNavbar clean without Role toggle, theme toggle, language toggle, or location subtitle", () => {
    render(
      <ThemeProvider>
        <LanguageProvider>
          <StudySpaceProvider>
            <TopNavbar onMenuClick={() => {}} />
          </StudySpaceProvider>
        </LanguageProvider>
      </ThemeProvider>
    );

    expect(screen.queryByText(/Role:/i)).toBeNull();
    expect(screen.queryByText("Terminal")).toBeNull();
    expect(screen.queryByText("New Enrollment")).toBeNull();
    expect(screen.queryByTitle("Reset to fresh sample data")).toBeNull();
    expect(screen.queryByRole("group", { name: /Theme selector/i })).toBeNull();
    expect(screen.queryByRole("group", { name: /Language selector/i })).toBeNull();
    expect(screen.queryByText(/Mukherjee Nagar/i)).toBeNull();
  });

  it("omits base inline-flex in buttonClasses when caller supplies responsive display classes like hidden lg:inline-flex", () => {
    const tokens = buttonClasses({ className: "hidden lg:inline-flex" }).split(/\s+/);
    expect(tokens).toContain("hidden");
    expect(tokens).toContain("lg:inline-flex");
    expect(tokens).not.toContain("inline-flex");

    const mdTokens = buttonClasses({ className: "hidden md:inline-flex" }).split(/\s+/);
    expect(mdTokens).toContain("hidden");
    expect(mdTokens).toContain("md:inline-flex");
    expect(mdTokens).not.toContain("inline-flex");

    const defaultTokens = buttonClasses({}).split(/\s+/);
    expect(defaultTokens).toContain("inline-flex");
  });

  it("keeps TopNavbar ultra-minimal with Quick Search, Help, and Theme tucked inside the top-right ProfileMenu", async () => {
    render(
      <ThemeProvider>
        <LanguageProvider>
          <StudySpaceProvider>
            <TopNavbar
              onMenuClick={() => {}}
              onOpenCommandPalette={() => {}}
              onOpenHelp={() => {}}
            />
          </StudySpaceProvider>
        </LanguageProvider>
      </ThemeProvider>
    );

    expect(screen.queryByRole("button", { name: /Open quick search/i })).toBeNull();
    expect(screen.queryByText(/Quick Jump or Action/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /Open help & guides/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Switch to Dark theme/i })).toBeNull();

    const profileTrigger = await waitFor(() =>
      screen.getByRole("button", { name: /Open profile menu/i })
    );
    fireEvent.click(profileTrigger);

    const darkBtn = screen.getByRole("button", { name: /Switch to Dark theme/i });
    fireEvent.click(darkBtn);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("studyspace_theme")).toBe("dark");

    const lightBtn = screen.getByRole("button", { name: /Switch to Light theme/i });
    fireEvent.click(lightBtn);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(localStorage.getItem("studyspace_theme")).toBe("light");
  });
});
