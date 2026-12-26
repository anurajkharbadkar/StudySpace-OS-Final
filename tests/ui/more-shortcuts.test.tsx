import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import React from "react";
import {
  getAvailableMoreShortcuts,
  getDefaultPinnedShortcutIds,
  getMoreShortcutsStorageKey,
  resolvePinnedMoreShortcuts,
  MAX_PINNED_MORE_SHORTCUTS,
} from "@/lib/domain/more-shortcuts";
import { MoreShortcutsSection } from "@/components/more/MoreShortcutsSection";

describe("More Shortcuts domain & editable UI", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("filters shortcuts strictly by permissions, modules, and owner/platform admin role", () => {
    const ownerAvailable = getAvailableMoreShortcuts({
      isPlatformAdmin: false,
      isOwner: true,
      hasPermission: () => true,
      modules: { leads: false, financeControls: false, expenses: true },
    });
    const ownerIds = ownerAvailable.map((s) => s.id);
    expect(ownerIds).toContain("new_admission");
    expect(ownerIds).toContain("expenses");
    expect(ownerIds).toContain("setup_wizard");
    expect(ownerIds).not.toContain("leads");
    expect(ownerIds).not.toContain("finance_controls");
    expect(ownerIds).not.toContain("platform_hq");

    const staffAvailable = getAvailableMoreShortcuts({
      isPlatformAdmin: false,
      isOwner: false,
      hasPermission: (perm) => perm === "PAYMENT_COLLECT",
      modules: { leads: false, expenses: false },
    });
    const staffIds = staffAvailable.map((s) => s.id);
    expect(staffIds).not.toContain("new_admission");
    expect(staffIds).not.toContain("setup_wizard");
    expect(staffIds).not.toContain("expenses");
    expect(staffIds).toContain("collect_dues");
    expect(staffIds).toContain("seat_map");

    const adminAvailable = getAvailableMoreShortcuts({
      isPlatformAdmin: true,
      isOwner: false,
      hasPermission: () => true,
      modules: {},
    });
    expect(adminAvailable.map((s) => s.id)).toEqual(["platform_hq", "settings"]);
  });

  it("preserves user order, deduplicates, strips revoked shortcuts, and falls back cleanly", () => {
    const available = getAvailableMoreShortcuts({
      isPlatformAdmin: false,
      isOwner: true,
      hasPermission: () => true,
      modules: { leads: false },
    });

    const resolved = resolvePinnedMoreShortcuts({
      savedIds: ["expenses", "seat_map", "leads", "seat_map", "settings"],
      availableShortcuts: available,
      isPlatformAdmin: false,
    });
    expect(resolved.map((s) => s.id)).toEqual(["expenses", "seat_map", "settings"]);

    const fallback = resolvePinnedMoreShortcuts({
      savedIds: ["non_existent_id", "leads"],
      availableShortcuts: available,
      isPlatformAdmin: false,
    });
    expect(fallback.map((s) => s.id)).toEqual(
      getDefaultPinnedShortcutIds(available, false)
    );
  });

  it("renders app-like shortcuts grid and allows pinning, unpinning, reordering, and saving", async () => {
    const storageKey = getMoreShortcutsStorageKey("t-1", "u-1");
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("/api/dashboard/preferences") && init?.method === "POST") {
        const body = JSON.parse(String(init.body || "{}"));
        return new Response(
          JSON.stringify({
            success: true,
            preferences: { moreShortcuts: body.shortcutIds },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({ success: true, moreShortcuts: null, preferences: {} }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const showToast = vi.fn();
    render(
      <MoreShortcutsSection
        authReady={true}
        isPlatformAdmin={false}
        isOwner={true}
        tenantId="t-1"
        userId="u-1"
        hasPermission={() => true}
        modules={{ leads: false, financeControls: false, expenses: true }}
        showToast={showToast}
      />
    );

    const grid = screen.getByTestId("more-shortcuts-grid");
    const initialLinks = within(grid).getAllByRole("link");
    expect(initialLinks.length).toBe(MAX_PINNED_MORE_SHORTCUTS);
    expect(initialLinks[0].getAttribute("href")).toBe("/admissions/new");

    // Open Edit drawer
    fireEvent.click(screen.getByRole("button", { name: /Edit shortcuts/i }));
    await screen.findByText(/Pinned on More/i);

    // Move Collect Dues up to first position
    fireEvent.click(screen.getByRole("button", { name: /Move Collect Dues up/i }));

    // Remove Expenses so we can add Settings instead
    fireEvent.click(screen.getByRole("button", { name: /Remove Expenses/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Add Settings$/i }));

    // Save changes
    fireEvent.click(screen.getByRole("button", { name: /Save shortcuts/i }));

    await waitFor(() => {
      const updatedLinks = within(screen.getByTestId("more-shortcuts-grid")).getAllByRole("link");
      expect(updatedLinks[0].getAttribute("href")).toBe("/payments?tab=dues");
      expect(updatedLinks.some((el) => el.getAttribute("href") === "/settings")).toBe(true);
      expect(updatedLinks.some((el) => el.getAttribute("href") === "/expenses")).toBe(false);
    });

    expect(showToast).toHaveBeenCalledWith("Shortcuts updated", "success");
    const stored = JSON.parse(window.localStorage.getItem(storageKey) || "[]");
    expect(stored[0]).toBe("collect_dues");
    expect(stored).toContain("settings");
  });
});
