import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import React from "react";
import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { StudySpaceProvider } from "@/context/StudySpaceContext";
import SettingsPage from "@/app/settings/page";

describe("Settings Users, Roles & Security UI", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("switches via the Users, Roles & Permissions dropdown between Staff Directory, Role Matrix, and Security PIN views", async () => {
    const { container } = render(
      <ThemeProvider>
        <LanguageProvider>
          <StudySpaceProvider>
            <SettingsPage />
          </StudySpaceProvider>
        </LanguageProvider>
      </ThemeProvider>
    );

    // Click the Users & Access tab dropdown trigger
    const accessTabTrigger = screen.getByRole("tab", {
      name: /Users & Access/i,
    });
    fireEvent.click(accessTabTrigger);

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Staff Directory & Access Control/i })
      ).toBeDefined();
    });

    expect(accessTabTrigger.getAttribute("aria-expanded")).toBe("true");
    const menu = screen.getByRole("menu", {
      name: /Users & Access views/i,
    });
    expect(menu).toBeDefined();

    // Switch via dropdown menu item to Roles & Permissions
    fireEvent.click(
      screen.getByRole("menuitemradio", { name: /Roles & Permissions/i })
    );
    expect(
      screen.getByRole("heading", { name: /Role Baseline & Permission Matrix/i })
    ).toBeDefined();
    expect(screen.getByText(/Library Manager/i)).toBeDefined();
    expect(screen.getByText(/Platform Admin/i)).toBeDefined();

    // Reopen tab dropdown and select Security & PIN
    fireEvent.click(accessTabTrigger);
    fireEvent.click(
      screen.getByRole("menuitemradio", { name: /Security & PIN/i })
    );
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Owner Step-Up Security PIN/i })
      ).toBeDefined();
    });

    expect(container.textContent).not.toMatch(/[·→]/);
  });
});
