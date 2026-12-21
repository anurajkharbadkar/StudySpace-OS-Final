import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react";
import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { StudySpaceProvider } from "@/context/StudySpaceContext";
import {
  TopbarActionsProvider,
  useRegisterMobileActions,
} from "@/context/TopbarActionsContext";
import TopNavbar from "@/components/layout/TopNavbar";
import { ControlsRow } from "@/components/ui/ControlsRow";
import { SubpageHeader } from "@/components/ui/SubpageHeader";
import { useElementScrolledPast } from "@/components/ui/StickyScrollRail";

vi.mock("next/navigation", () => ({
  usePathname: () => "/students",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

type ObserverCb = (entries: Array<Partial<IntersectionObserverEntry>>) => void;

function TestPageWithStickyControls() {
  const [q, setQ] = React.useState("");
  useRegisterMobileActions({ hideMobileSearch: true }, []);

  return (
    <>
      <TopNavbar
        onMenuClick={() => {}}
        onOpenCommandPalette={() => {}}
        onOpenHelp={() => {}}
      />
      <ControlsRow
        searchQuery={q}
        onSearchChange={setQ}
        searchPlaceholder="Search members..."
        searchVariant="minimal"
        filterValue="ALL"
        onFilterChange={vi.fn()}
        chips={[
          { value: "ALL", label: "All", count: 12 },
          { value: "ACTIVE", label: "Active", count: 5 },
        ]}
        resultCount={12}
        resultNoun="students"
        sortValue="default"
        onSortChange={vi.fn()}
        sortOptions={[{ key: "default", label: "Urgency" }]}
      />
    </>
  );
}

describe("Always-Pinned Quick Chips Rail, Smooth Search Reveal & SubpageHeader Morph", () => {
  let callbacks: ObserverCb[] = [];

  beforeEach(() => {
    callbacks = [];
    Object.defineProperty(window, "innerWidth", {
      value: 390,
      configurable: true,
    });
    globalThis.IntersectionObserver = class MockIntersectionObserver {
      constructor(cb: ObserverCb) {
        callbacks.push(cb);
      }
      observe() {}
      disconnect() {}
      unobserve() {}
      takeRecords() {
        return [];
      }
      root = null;
      rootMargin = "";
      thresholds = [];
    } as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    cleanup();
  });

  it("keeps quick chips pinned cleanly without cluttering TopNavbar and animates SearchBar inline on trigger", () => {
    const { container } = render(
      <ThemeProvider>
        <LanguageProvider>
          <StudySpaceProvider>
            <TopbarActionsProvider>
              <TestPageWithStickyControls />
            </TopbarActionsProvider>
          </StudySpaceProvider>
        </LanguageProvider>
      </ThemeProvider>
    );

    const railEl = container.querySelector("[data-sticky-rail]") as HTMLElement;
    expect(railEl.getAttribute("data-sticky-rail")).toBe("inline");
    expect(screen.queryByRole("button", { name: "Open quick search" })).toBeNull();

    // Scroll past header sentinel -> rail becomes stuck while TopNavbar stays clean
    act(() => {
      callbacks.forEach((cb) =>
        cb([
          {
            isIntersecting: false,
            boundingClientRect: { top: 20 } as DOMRectReadOnly,
          },
        ])
      );
    });

    expect(railEl.getAttribute("data-sticky-rail")).toBe("stuck");
    expect(screen.queryByRole("button", { name: "Open quick search" })).toBeNull();

    // Trigger inline search right beside quick chips -> smoothly expands SearchBar above chips
    fireEvent.click(screen.getByRole("button", { name: "Search members..." }));
    const input = screen.getByRole("textbox", { name: "Search members..." });
    expect(input).toBeDefined();
    expect(document.activeElement).toBe(input);
    expect(container.querySelector(".animate-search-reveal")).not.toBeNull();
  });

  it("morphs SubpageHeader title and badge smoothly once hero scrolls off-screen", () => {
    const { rerender } = render(
      <SubpageHeader
        title="Student"
        compactTitle="Aditi Sharma"
        compactBadge={<span>Active</span>}
        isScrolledPastHero={false}
        backHref="/students"
      />
    );

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Student");
    expect(screen.queryByText("Active")).toBeNull();

    rerender(
      <SubpageHeader
        title="Student"
        compactTitle="Aditi Sharma"
        compactBadge={<span>Active</span>}
        isScrolledPastHero={true}
        backHref="/students"
      />
    );

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Aditi Sharma");
    expect(screen.getByText("Active")).toBeDefined();
  });

  it("attaches IntersectionObserver when useElementScrolledPast sentinel mounts after async loading", () => {
    function AsyncHeroProbe({ ready }: { ready: boolean }) {
      const { sentinelRef, isPast } = useElementScrolledPast();
      if (!ready) return <div>Loading</div>;
      return (
        <div>
          <div ref={sentinelRef} data-testid="async-sentinel" />
          <span data-testid="past-flag">{isPast ? "past" : "top"}</span>
        </div>
      );
    }

    const { rerender } = render(<AsyncHeroProbe ready={false} />);
    expect(callbacks.length).toBe(0);

    rerender(<AsyncHeroProbe ready={true} />);
    expect(callbacks.length).toBe(1);

    act(() => {
      callbacks[0]([
        {
          isIntersecting: false,
          boundingClientRect: { top: -100 } as DOMRectReadOnly,
        },
      ]);
    });
    expect(screen.getByTestId("past-flag").textContent).toBe("past");
  });
});
