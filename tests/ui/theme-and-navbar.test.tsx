import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import { ThemeProvider } from "@/context/ThemeContext";
import { StudySpaceProvider } from "@/context/StudySpaceContext";
import TopNavbar from "@/components/layout/TopNavbar";

describe("Theme Switcher (Light / Dark / System) & Clean TopNavbar", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
  });

  it("switches directly between Light, Dark, and System themes and updates html.dark + localStorage", () => {
    render(
      <ThemeProvider>
        <StudySpaceProvider>
          <TopNavbar onMenuClick={() => {}} />
        </StudySpaceProvider>
      </ThemeProvider>
    );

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
        <StudySpaceProvider>
          <TopNavbar onMenuClick={() => {}} />
        </StudySpaceProvider>
      </ThemeProvider>
    );

    const darkBtn = screen.getByRole("button", { name: /Switch to Dark theme/i });
    const lightBtn = screen.getByRole("button", { name: /Switch to Light theme/i });

    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(darkBtn.getAttribute("aria-pressed")).toBe("true");
    expect(lightBtn.getAttribute("aria-pressed")).toBe("false");
  });

  it("omits Role toggle, Terminal, New Admission, and Reset buttons from TopNavbar", () => {
    render(
      <ThemeProvider>
        <StudySpaceProvider>
          <TopNavbar onMenuClick={() => {}} />
        </StudySpaceProvider>
      </ThemeProvider>
    );

    expect(screen.queryByText(/Role:/i)).toBeNull();
    expect(screen.queryByText("Terminal")).toBeNull();
    expect(screen.queryByText("New Admission")).toBeNull();
    expect(screen.queryByTitle("Reset to fresh sample data")).toBeNull();
  });
});
