import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { StudySpaceProvider } from "@/context/StudySpaceContext";
import TopNavbar from "@/components/layout/TopNavbar";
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
    expect(screen.queryByText("New Admission")).toBeNull();
    expect(screen.queryByTitle("Reset to fresh sample data")).toBeNull();
    expect(screen.queryByRole("group", { name: /Theme selector/i })).toBeNull();
    expect(screen.queryByRole("group", { name: /Language selector/i })).toBeNull();
    expect(screen.queryByText(/Mukherjee Nagar/i)).toBeNull();
  });
});
