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

  it("navigates stacked WhatsApp-style settings sections between Profile, Staff Directory, Role Matrix, and Security PIN", async () => {
    const { container } = render(
      <ThemeProvider>
        <LanguageProvider>
          <StudySpaceProvider>
            <SettingsPage />
          </StudySpaceProvider>
        </LanguageProvider>
      </ThemeProvider>
    );

    // Defaults to My Profile view with Sign Out action and WhatsApp-style avatar camera button
    expect(screen.getByRole("heading", { name: /StudySpace User/i })).toBeDefined();
    expect(screen.getAllByRole("button", { name: /Sign Out/i }).length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole("button", { name: /Edit profile picture/i }));
    expect(screen.getByRole("dialog", { name: /Profile Picture/i })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /^Cancel$/i }));

    // Click Staff Directory row
    fireEvent.click(screen.getByRole("tab", { name: /Staff Directory/i }));
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Staff Directory & Access Control/i })
      ).toBeDefined();
    });

    // Click Roles & Permissions row
    fireEvent.click(screen.getByRole("tab", { name: /Roles & Permissions/i }));
    expect(
      screen.getByRole("heading", { name: /Role Baseline & Permission Matrix/i })
    ).toBeDefined();
    expect(screen.getByText(/Library Manager/i)).toBeDefined();
    expect(screen.getByText(/Platform Admin/i)).toBeDefined();

    // Click Security & PIN row
    fireEvent.click(screen.getByRole("tab", { name: /Security & PIN/i }));
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Owner Step-Up Security PIN/i })
      ).toBeDefined();
    });

    // Open Banner & Logo Google Drive media drawer from Settings Identity card
    fireEvent.click(
      screen.getByRole("button", {
        name: /Edit library banner, logo, and profile photo/i,
      })
    );
    await waitFor(() => {
      expect(screen.getByText(/Library & Profile Media/i)).toBeDefined();
    });
    fireEvent.click(
      screen.getByRole("button", { name: /(Upload|Change) Library Banner/i })
    );
    fireEvent.click(screen.getByRole("button", { name: /Upload via Drive/i }));
    expect(screen.getByText(/Anyone with the link \(Viewer\)/i)).toBeDefined();
    const bannerDialogInput = screen.getByLabelText(/Image or file link/i) as HTMLInputElement;
    fireEvent.change(bannerDialogInput, {
      target: {
        value: "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/view?usp=sharing",
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Done$/i }));
    expect(
      screen.getByRole("button", { name: /Change Library Banner/i })
    ).toBeDefined();
    expect(screen.getByText(/Linked via Google Drive/i)).toBeDefined();

    expect(container.textContent).not.toMatch(/[·→]/);
  });
});
