import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import React, { useState } from "react";
import { SearchBar } from "@/components/ui/SearchBar";
import { SearchInput } from "@/components/ui/SearchInput";
import { ControlsRow } from "@/components/ui/ControlsRow";

function ControlledMinimalSearch({
  initialValue = "",
  placeholder = "Search locker code or member...",
}: {
  initialValue?: string;
  placeholder?: string;
}) {
  const [value, setValue] = useState(initialValue);
  return (
    <SearchBar
      variant="minimal"
      value={value}
      onChange={setValue}
      placeholder={placeholder}
    />
  );
}

function ControlledMinimalControlsRow() {
  const [q, setQ] = useState("");
  return (
    <ControlsRow
      searchQuery={q}
      onSearchChange={setQ}
      searchPlaceholder="Search locker code..."
      searchVariant="minimal"
      filterValue="ALL"
      onFilterChange={vi.fn()}
      chips={[
        { value: "ALL", label: "All", count: 2 },
        { value: "AVAILABLE", label: "Available", count: 2 },
      ]}
      resultCount={2}
      resultNoun="lockers"
      sortValue="default"
      onSortChange={vi.fn()}
      sortOptions={[{ key: "default", label: "Locker #" }]}
    />
  );
}

describe("SearchBar & minimal low-frequency search behavior", () => {
  afterEach(() => {
    cleanup();
  });

  it("exports SearchInput alias cleanly and clears default SearchBar via button or Escape", () => {
    expect(SearchInput).toBe(SearchBar);

    const onChange = vi.fn();
    render(
      <SearchBar
        value="Aarav"
        onChange={onChange}
        placeholder="Search students..."
      />
    );

    const input = screen.getByRole("textbox", { name: "Search students..." });
    expect(input).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(onChange).toHaveBeenCalledWith("");

    fireEvent.keyDown(input, { key: "Escape" });
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("collapses minimal SearchBar until triggered, expands with focus, and collapses back cleanly when empty", () => {
    render(<ControlledMinimalSearch />);

    expect(
      screen.queryByRole("textbox", { name: "Search locker code or member..." })
    ).toBeNull();

    const trigger = screen.getByRole("button", {
      name: "Search locker code or member...",
    });
    fireEvent.click(trigger);

    const input = screen.getByRole("textbox", {
      name: "Search locker code or member...",
    }) as HTMLInputElement;
    expect(document.activeElement).toBe(input);

    fireEvent.change(input, { target: { value: "T-01" } });
    fireEvent.blur(input);
    // Remains open while a query is present
    expect(
      screen.getByRole("textbox", { name: "Search locker code or member..." })
    ).toBeDefined();

    // First Escape clears value, second Escape collapses back to trigger
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input.value).toBe("");
    fireEvent.keyDown(input, { key: "Escape" });
    expect(
      screen.queryByRole("textbox", { name: "Search locker code or member..." })
    ).toBeNull();
  });

  it("integrates minimal SearchBar inside ControlsRow inline with FilterChips", () => {
    render(<ControlledMinimalControlsRow />);

    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Search locker code..." }));

    const input = screen.getByRole("textbox", { name: "Search locker code..." });
    expect(input).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Close search" }));
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
