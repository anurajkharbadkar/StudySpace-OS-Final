import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => "/dashboard",
}));

import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { StudySpaceProvider } from "@/context/StudySpaceContext";
import { ProfileMenu } from "@/components/layout/ProfileMenu";
import Sidebar from "@/components/layout/Sidebar";
import type { StudySpaceContextType } from "@/context/StudySpaceContext";

const FORBIDDEN_GLYPHS_REGEX =
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}•·✓⚠️✕→↔]/u;

const ownerUser: NonNullable<StudySpaceContextType["sessionUser"]> = {
  id: "usr-owner-1",
  fullName: "Anuraj Kharbadkar",
  tenantId: "tenant-apex",
  role: "OWNER",
  canonicalRole: "LIBRARY_OWNER",
  defaultBranchId: null,
  branchAccessMode: "MULTI_BRANCH",
  avatarUrl: "https://example.com/broken-avatar.png",
  permissionOverrides: {},
  effectivePermissions: [],
  authenticatedByCookie: true,
};

const adminUser: NonNullable<StudySpaceContextType["sessionUser"]> = {
  ...ownerUser,
  id: "usr-admin-1",
  fullName: "Platform Admin",
  canonicalRole: "PLATFORM_ADMIN",
  avatarUrl: null,
};

describe("Header ProfileMenu & Clean Sidebar", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
    pushMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders a loading skeleton without identity leaks when isLoading is true", () => {
    render(
      <ThemeProvider>
        <LanguageProvider>
          <ProfileMenu
            sessionUser={ownerUser}
            currentRole="OWNER"
            branchScopeLabel="All Branches (2)"
            isLoading
            isPlatformAdmin={false}
            onLogout={vi.fn()}
          />
        </LanguageProvider>
      </ThemeProvider>
    );

    expect(screen.getByLabelText("Loading profile")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Open profile menu" })).toBeNull();
  });

  it("falls back to initials on broken avatar, switches Theme & Language, navigates, triggers Quick Jump/Help/Sign out, and closes on Escape", () => {
    const onOpenCommandPalette = vi.fn();
    const onOpenHelp = vi.fn();
    const onLogout = vi.fn();

    render(
      <ThemeProvider>
        <LanguageProvider>
          <ProfileMenu
            sessionUser={ownerUser}
            currentRole="OWNER"
            branchScopeLabel="All Branches (2)"
            publicBranchSlug="apex-main"
            subscriptionTier="PRO"
            isLoading={false}
            isPlatformAdmin={false}
            onOpenCommandPalette={onOpenCommandPalette}
            onOpenHelp={onOpenHelp}
            onLogout={onLogout}
          />
        </LanguageProvider>
      </ThemeProvider>
    );

    const trigger = screen.getByRole("button", { name: "Open profile menu" });
    const img = screen.getByAltText("Anuraj Kharbadkar");
    fireEvent.error(img);
    expect(trigger.textContent).toContain("AK");

    fireEvent.click(trigger);

    const menu = screen.getByRole("menu", { name: "Account and workspace menu" });
    expect(menu).toBeDefined();
    expect(FORBIDDEN_GLYPHS_REGEX.test(menu.textContent || "")).toBe(false);
    expect(screen.getByText("Anuraj Kharbadkar")).toBeDefined();
    expect(screen.getByText("All Branches (2)")).toBeDefined();

    // Theme switch inside menu
    fireEvent.click(screen.getByRole("button", { name: "Switch to Dark theme" }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("studyspace_theme")).toBe("dark");

    // Language switch inside menu
    fireEvent.click(screen.getByRole("button", { name: "Switch language to हिन्दी" }));
    expect(localStorage.getItem("studyspace_locale")).toBe("hi");

    // Escape closes menu and restores trigger focus
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu", { name: "Account and workspace menu" })).toBeNull();
    expect(document.activeElement).toBe(trigger);

    // Quick Jump + Help + Sign out actions
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("menuitem", { name: /Quick Jump/i }));
    expect(onOpenCommandPalette).toHaveBeenCalledTimes(1);

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("menuitem", { name: /Help & Guides/i }));
    expect(onOpenHelp).toHaveBeenCalledTimes(1);

    fireEvent.click(trigger);
    const subLink = screen.getByRole("menuitem", { name: /Subscription & Plans/i });
    expect(subLink.getAttribute("href")).toBe("/subscription");
    expect(subLink.textContent).toContain("Growth");
    const publicLink = screen.getByRole("menuitem", { name: /Library Website/i });
    expect(publicLink.getAttribute("href")).toBe("/b/apex-main");
    const studentAppLink = screen.getByRole("menuitem", { name: /Student App/i });
    expect(studentAppLink.getAttribute("href")).toBe("/student/login");

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });
    fireEvent.click(screen.getByRole("button", { name: /Copy Library Website link/i }));
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringMatching(/\/b\/apex-main$/));
    fireEvent.click(screen.getByRole("button", { name: /Copy Member App link/i }));
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringMatching(/\/student\/login$/));

    const profileLink = screen.getByRole("menuitem", { name: /My Profile & Password/i });
    expect(profileLink.getAttribute("href")).toBe("/settings?section=profile");

    fireEvent.click(screen.getByRole("menuitem", { name: /Sign out/i }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it("shows Settings instead of Library Settings / Public Page / Help / Platform Console for PLATFORM_ADMIN", () => {
    render(
      <ThemeProvider>
        <LanguageProvider>
          <ProfileMenu
            sessionUser={adminUser}
            currentRole="OWNER"
            branchScopeLabel="Platform Scope"
            publicBranchSlug="apex-main"
            isLoading={false}
            isPlatformAdmin
            onOpenHelp={vi.fn()}
            onLogout={vi.fn()}
          />
        </LanguageProvider>
      </ThemeProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Open profile menu" }));
    expect(screen.queryByRole("menuitem", { name: /Platform Console/i })).toBeNull();
    expect(screen.getByRole("menuitem", { name: /^Settings$/i })).toBeDefined();
    expect(screen.queryByRole("menuitem", { name: /Subscription & Plans/i })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: /Library Settings/i })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: /Library Website/i })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: /Help & Guides/i })).toBeNull();
  });

  it("keeps Sidebar navigation intact without rendering the removed bottom Sign out footer", () => {
    render(
      <ThemeProvider>
        <LanguageProvider>
          <StudySpaceProvider>
            <Sidebar />
          </StudySpaceProvider>
        </LanguageProvider>
      </ThemeProvider>
    );

    expect(screen.getByRole("link", { name: "Dashboard" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  });
});
