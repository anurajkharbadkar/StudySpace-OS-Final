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

    // Reopen and close via Escape
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    // Reopen and close via outside click
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    fireEvent.mouseDown(screen.getByRole("button", { name: "Outside" }));
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("renders SelectDropdown with consistent accessible combobox and options", () => {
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

    const select = screen.getByLabelText("Choose branch") as HTMLSelectElement;
    expect(select.value).toBe("kth");
    fireEvent.change(select, { target: { value: "main" } });
    expect(onChange).toHaveBeenCalledWith("main");
  });
});
