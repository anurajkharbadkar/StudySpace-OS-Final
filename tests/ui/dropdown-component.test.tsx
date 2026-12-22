import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import { Users, ShieldCheck, Lock } from "lucide-react";
import { Dropdown, SelectDropdown } from "@/components/ui/Dropdown";

describe("Shared Dropdown & SelectDropdown components", () => {
  it("opens Dropdown menu, supports Escape/outside dismissal, and notifies on selection", () => {
    const onChange = vi.fn();

    render(
      <div>
        <Dropdown
          ariaLabel="Access views"
          options={[
            { value: "staff", label: "Staff Directory", icon: Users },
            { value: "roles", label: "Roles & Permissions", icon: ShieldCheck },
            { value: "security", label: "Security & PIN", icon: Lock },
          ]}
          value="staff"
          onChange={onChange}
        />
        <button type="button">Outside</button>
      </div>
    );

    const trigger = screen.getByRole("button", { name: "Access views" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.textContent).toContain("Staff Directory");

    // Open dropdown
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("menu", { name: "Access views" })).toBeDefined();

    // Select an option
    fireEvent.click(
      screen.getByRole("menuitemradio", { name: /Roles & Permissions/i })
    );
    expect(onChange).toHaveBeenCalledWith("roles");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    // Reopen and close via Escape without bubbling to outer window listeners (e.g. mobile drawer)
    const outerEscapeHandler = vi.fn();
    window.addEventListener("keydown", outerEscapeHandler);
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(outerEscapeHandler).not.toHaveBeenCalled();
    window.removeEventListener("keydown", outerEscapeHandler);

    // Reopen and close via outside click
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    fireEvent.mouseDown(screen.getByRole("button", { name: "Outside" }));
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("renders SelectDropdown with custom menu and synthetic change events", () => {
    const onChange = vi.fn();
    render(
      <SelectDropdown
        aria-label="Choose branch"
        value="kth"
        onChange={(e) => onChange(e.target.value)}
        options={[
          { value: "main", label: "Main Branch" },
          { value: "kth", label: "Kothrud Branch" },
        ]}
      />
    );

    const trigger = screen.getByRole("button", { name: "Choose branch" });
    expect(trigger.textContent).toContain("Kothrud Branch");

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Main Branch" }));
    expect(onChange).toHaveBeenCalledWith("main");
  });

  it("supports dark surface and upward placement for sidebar dropdowns", () => {
    const onChange = vi.fn();
    render(
      <Dropdown
        ariaLabel="Current Shift"
        triggerVariant="dark"
        surface="dark"
        menuPlacement="top"
        value="s1"
        onChange={onChange}
        options={[
          { value: "s1", label: "MORN (06:00)" },
          { value: "s2", label: "EVE (14:00)" },
        ]}
      />
    );

    const trigger = screen.getByRole("button", { name: "Current Shift" });
    fireEvent.click(trigger);
    const menu = screen.getByRole("menu", { name: "Current Shift" });
    expect(menu.getAttribute("data-placement")).toBe("top");
    expect(menu.className).toContain("bg-navy");

    fireEvent.click(screen.getByRole("menuitemradio", { name: /EVE \(14:00\)/i }));
    expect(onChange).toHaveBeenCalledWith("s2");
  });

  it("portals menus to document.body with compact rounded-tag corners so overflow-x-auto rails never clip them", () => {
    const onChange = vi.fn();
    render(
      <div className="overflow-x-auto">
        <SelectDropdown
          aria-label="Filter by status"
          variant="compact"
          value="ALL"
          onChange={(e) => onChange(e.target.value)}
          options={[
            { value: "ALL", label: "All Statuses" },
            { value: "AVAILABLE", label: "Vacant" },
          ]}
        />
      </div>
    );

    const trigger = screen.getByRole("button", { name: "Filter by status" });
    expect(trigger.className).toContain("!rounded-tag");

    fireEvent.click(trigger);
    const menu = screen.getByRole("menu", { name: "Filter by status" });
    expect(menu.parentElement).toBe(document.body);
    expect(menu.className).toContain("rounded-tag");
    expect(menu.style.position).toBe("fixed");

    fireEvent.click(screen.getByRole("menuitemradio", { name: "Vacant" }));
    expect(onChange).toHaveBeenCalledWith("AVAILABLE");
  });
});
