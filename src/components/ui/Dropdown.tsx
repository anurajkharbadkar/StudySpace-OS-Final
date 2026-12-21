"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "./Button";

export interface DropdownOption<T extends string = string> {
  value: T;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  disabled?: boolean;
}

export interface DropdownProps<T extends string = string> {
  options: Array<DropdownOption<T>>;
  value: T;
  onChange: (value: T) => void;
  /** Static label for the trigger (e.g. "Users & Access"). Defaults to selected option label. */
  triggerLabel?: string;
  /** Optional leading icon on the trigger button. */
  triggerIcon?: React.ComponentType<{ className?: string }>;
  /** Set "tab" when used directly inside a role="tablist". */
  triggerRole?: "button" | "tab";
  /** Highlights trigger in Brand Teal (#00A896) when active (useful for tab-dropdowns). */
  active?: boolean;
  /** Optional controlled open state (defaults to uncontrolled internal state). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Optional custom callback when clicking trigger before/while toggling menu. */
  onTriggerClick?: (currentlyOpen: boolean) => void;
  id?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  menuAriaLabel?: string;
  dataTestId?: string;
  /** "responsive" spans tablist width on <640px and anchors left at sm:w-56 above. */
  menuAlign?: "left" | "right" | "responsive";
  menuPlacement?: "bottom" | "top";
  menuWidthClassName?: string;
  triggerVariant?: "tab" | "field" | "ghost" | "dark";
  size?: "sm" | "md" | "lg";
  surface?: "light" | "dark";
  fullWidth?: boolean;
  disabled?: boolean;
  className?: string;
  wrapperClassName?: string;
  style?: React.CSSProperties;
}

export function Dropdown<T extends string = string>({
  options,
  value,
  onChange,
  triggerLabel,
  triggerIcon: TriggerIcon,
  triggerRole = "button",
  active = false,
  onTriggerClick,
  id,
  ariaLabel,
  ariaLabelledBy,
  menuAriaLabel,
  dataTestId,
  menuAlign = "left",
  menuPlacement = "bottom",
  menuWidthClassName = "min-w-full sm:w-56",
  triggerVariant = triggerRole === "tab" ? "tab" : "field",
  size = "md",
  surface = triggerVariant === "dark" ? "dark" : "light",
  open: controlledOpen,
  onOpenChange,
  fullWidth = false,
  disabled = false,
  className = "",
  wrapperClassName = "",
  style,
}: DropdownProps<T>) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen !== undefined ? controlledOpen : uncontrolledOpen;
  const setOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === "function" ? next(open) : next;
    if (controlledOpen === undefined) {
      setUncontrolledOpen(resolved);
    }
    onOpenChange?.(resolved);
  };
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        if (controlledOpen === undefined) setUncontrolledOpen(false);
        onOpenChange?.(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        if (controlledOpen === undefined) setUncontrolledOpen(false);
        onOpenChange?.(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, controlledOpen, onOpenChange]);

  const selected = options.find((opt) => opt.value === value) ?? options[0];
  const displayLabel = triggerLabel ?? selected?.label ?? "";

  const isSmall = size === "sm";
  const isLarge = size === "lg";
  const iconSizeClass = isSmall ? "w-3.5 h-3.5" : "w-4 h-4";
  const fieldHeightClass = isLarge ? "min-h-[44px] lg:min-h-[40px]" : "min-h-[40px] lg:min-h-[36px]";

  const triggerClasses =
    triggerVariant === "tab"
      ? `min-h-8 px-3 py-1 rounded-control text-secondary font-semibold inline-flex items-center justify-between gap-1.5 whitespace-nowrap transition-colors duration-[120ms] cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
          active
            ? "bg-accent text-on-accent"
            : "text-fg-3 hover:text-fg hover:bg-sunken"
        }`
      : triggerVariant === "dark"
      ? `min-h-8 px-2.5 py-1 rounded-control border border-white/15 bg-navy text-secondary font-semibold text-white hover:bg-white/10 inline-flex items-center justify-between gap-1.5 whitespace-nowrap transition-colors duration-[120ms] cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          active ? "border-accent" : ""
        }`
      : triggerVariant === "ghost"
      ? `min-h-8 px-2 py-1 rounded-tag text-secondary font-semibold border-b border-dashed inline-flex items-center justify-between gap-1 whitespace-nowrap transition-colors duration-[120ms] cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          surface === "dark"
            ? "text-white bg-transparent border-white/25 hover:bg-white/10"
            : "text-secondary font-semibold text-fg bg-transparent border-line-strong hover:bg-sunken/70"
        } ${active ? "border-accent" : ""}`
      : isSmall
      ? `min-h-[34px] lg:min-h-[32px] px-2.5 py-1 rounded-control border border-line bg-surface text-caption sm:text-secondary font-semibold text-fg hover:bg-sunken inline-flex items-center justify-between gap-1 whitespace-nowrap transition-colors duration-[120ms] cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
          active ? "border-accent" : ""
        }`
      : `${fieldHeightClass} px-3.5 py-1.5 rounded-control border border-line-strong bg-surface text-sm font-semibold text-fg hover:bg-sunken inline-flex items-center justify-between gap-1.5 whitespace-nowrap transition-colors duration-[120ms] cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
          active ? "border-accent" : ""
        }`;

  const menuPositionClasses =
    menuAlign === "responsive"
      ? `left-0 right-0 sm:right-auto ${menuWidthClassName}`
      : menuAlign === "right"
      ? `right-0 ${menuWidthClassName}`
      : `left-0 ${menuWidthClassName}`;

  const menuVerticalClasses =
    menuPlacement === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5";

  const surfaceMenuClasses =
    surface === "dark"
      ? "border-white/15 bg-navy text-white elevation-2"
      : "border-line bg-surface text-fg elevation-1";

  const hasHiddenDisplay = /\bhidden\b/.test(wrapperClassName);
  const resolvedWrapperClasses =
    menuAlign === "responsive"
      ? `sm:relative ${fullWidth ? "w-full" : "shrink-0"} ${wrapperClassName}`
      : `relative ${
          hasHiddenDisplay ? "" : fullWidth ? "w-full" : "inline-block shrink-0"
        } ${wrapperClassName}`;

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Home" && event.key !== "End") {
      return;
    }
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]:not(:disabled)') ?? []
    );
    if (items.length === 0) return;
    event.preventDefault();
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "Home") {
      items[0]?.focus();
      return;
    }
    if (event.key === "End") {
      items[items.length - 1]?.focus();
      return;
    }
    const delta = event.key === "ArrowDown" ? 1 : -1;
    const nextIndex =
      currentIndex === -1
        ? event.key === "ArrowDown"
          ? 0
          : items.length - 1
        : (currentIndex + delta + items.length) % items.length;
    items[nextIndex]?.focus();
  };

  return (
    <div ref={rootRef} className={resolvedWrapperClasses}>
      <Button
        ref={triggerRef}
        id={id}
        data-testid={dataTestId}
        type="button"
        variant="ghost"
        size="sm"
        role={triggerRole}
        disabled={disabled}
        style={style}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-selected={triggerRole === "tab" ? active : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onKeyDown={(event) => {
          if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !open) {
            event.preventDefault();
            onTriggerClick?.(open);
            setOpen(true);
            requestAnimationFrame(() => {
              const first = menuRef.current?.querySelector<HTMLButtonElement>(
                '[role="menuitemradio"]:not(:disabled)'
              );
              first?.focus();
            });
          }
        }}
        onClick={() => {
          onTriggerClick?.(open);
          setOpen((prev) => !prev);
        }}
        className={`!border !font-semibold !justify-between max-w-full overflow-hidden ${triggerClasses} ${fullWidth ? "w-full" : ""} ${className}`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          {TriggerIcon && (
            <TriggerIcon
              className={`${iconSizeClass} shrink-0 ${
                triggerVariant === "tab" && active
                  ? "text-on-accent"
                  : surface === "dark"
                  ? "text-brand"
                  : "text-accent"
              }`}
            />
          )}
          <span className="truncate">{displayLabel}</span>
        </span>
        <ChevronDown
          strokeWidth={1.75}
          className={`${iconSizeClass} shrink-0 transition-transform duration-[120ms] ${
            open ? "rotate-180" : ""
          } ${
            triggerVariant === "tab" && active
              ? "text-on-accent"
              : surface === "dark"
              ? "text-white/75"
              : "text-fg-3"
          }`}
        />
      </Button>

      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={menuAriaLabel || ariaLabel || displayLabel}
          onKeyDown={handleMenuKeyDown}
          className={`absolute ${menuVerticalClasses} ${menuPositionClasses} rounded-control border ${surfaceMenuClasses} p-1.5 z-40 space-y-0.5 max-h-60 overflow-y-auto shadow-lift`}
        >
          {options.map((opt) => {
            const OptIcon = opt.icon;
            const isSelected = opt.value === value && (triggerRole !== "tab" || active);
            return (
              <Button
                key={opt.value}
                type="button"
                role="menuitemradio"
                aria-checked={isSelected}
                disabled={opt.disabled}
                variant="ghost"
                size="sm"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full !min-h-10 lg:!min-h-9 !px-2.5 !py-1 !rounded-tag !border-0 !justify-between ${
                  surface === "dark"
                    ? isSelected
                      ? "!bg-white/15 !text-brand"
                      : "!text-white/90 hover:!bg-white/10"
                    : isSelected
                    ? "!bg-accent-soft !text-accent"
                    : "!text-ink hover:!bg-sunken"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {OptIcon && (
                    <OptIcon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isSelected
                          ? surface === "dark"
                            ? "text-brand"
                            : "text-accent"
                          : surface === "dark"
                          ? "text-white/70"
                          : "text-fg-3"
                      }`}
                    />
                  )}
                  <span className="text-secondary font-medium truncate">
                    {opt.label}
                  </span>
                </span>
                {isSelected && (
                  <Check
                    strokeWidth={1.75}
                    className={`w-3.5 h-3.5 shrink-0 ${
                      surface === "dark" ? "text-brand" : "text-accent"
                    }`}
                  />
                )}
              </Button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export interface SelectDropdownProps {
  options?: Array<DropdownOption<string>>;
  children?: React.ReactNode;
  value?: string | number | readonly string[];
  defaultValue?: string | number | readonly string[];
  onChange?: (event: React.ChangeEvent<HTMLSelectElement>) => void;
  variant?: "default" | "compact" | "ghost" | "dark";
  surface?: "light" | "dark";
  menuPlacement?: "bottom" | "top";
  menuAlign?: "left" | "right" | "responsive";
  menuWidthClassName?: string;
  fullWidth?: boolean;
  containerClassName?: string;
  className?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  required?: boolean;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "data-testid"?: string;
  style?: React.CSSProperties;
}

function extractOptionText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractOptionText).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractOptionText(node.props.children);
  }
  return "";
}

function extractOptionsFromChildren(
  children: React.ReactNode
): Array<DropdownOption<string>> {
  const result: Array<DropdownOption<string>> = [];
  React.Children.forEach(children, (child) => {
    if (!child) return;
    if (Array.isArray(child)) {
      result.push(...extractOptionsFromChildren(child));
      return;
    }
    if (
      React.isValidElement<{
        value?: string | number;
        disabled?: boolean;
        children?: React.ReactNode;
      }>(child)
    ) {
      if (child.type === "option") {
        const label = extractOptionText(child.props.children);
        const val =
          child.props.value !== undefined ? String(child.props.value) : label;
        result.push({
          value: val,
          label,
          disabled: Boolean(child.props.disabled),
        });
      } else if (child.props.children) {
        result.push(...extractOptionsFromChildren(child.props.children));
      }
    }
  });
  return result;
}

export function SelectDropdown({
  options,
  children,
  variant = "default",
  surface,
  menuPlacement = "bottom",
  menuAlign = "left",
  menuWidthClassName,
  fullWidth = false,
  containerClassName = "",
  className = "",
  value,
  defaultValue,
  onChange,
  id,
  name,
  disabled = false,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "data-testid": dataTestId,
  style,
}: SelectDropdownProps) {
  const resolvedOptions = options ?? extractOptionsFromChildren(children);
  const initialDefault =
    defaultValue !== undefined
      ? String(defaultValue)
      : resolvedOptions[0]?.value ?? "";
  const [uncontrolledValue, setUncontrolledValue] = useState(initialDefault);
  const currentValue =
    value !== undefined ? String(value) : uncontrolledValue;

  const triggerVariant: DropdownProps["triggerVariant"] =
    variant === "dark"
      ? "dark"
      : variant === "ghost"
      ? "ghost"
      : "field";

  const handleSelectChange = (nextValue: string) => {
    if (value === undefined) {
      setUncontrolledValue(nextValue);
    }
    if (onChange) {
      const syntheticEvent = {
        target: { value: nextValue, name: name ?? "" },
        currentTarget: { value: nextValue, name: name ?? "" },
      } as unknown as React.ChangeEvent<HTMLSelectElement>;
      onChange(syntheticEvent);
    }
  };

  return (
    <Dropdown
      id={id}
      dataTestId={dataTestId}
      options={resolvedOptions}
      value={currentValue}
      onChange={handleSelectChange}
      triggerVariant={triggerVariant}
      size={variant === "compact" ? "sm" : "md"}
      surface={surface ?? (variant === "dark" ? "dark" : "light")}
      menuPlacement={menuPlacement}
      menuAlign={menuAlign}
      menuWidthClassName={
        menuWidthClassName ?? (fullWidth ? "w-full min-w-[200px]" : "min-w-full sm:w-52")
      }
      fullWidth={fullWidth}
      disabled={disabled}
      ariaLabel={ariaLabel}
      ariaLabelledBy={ariaLabelledBy}
      wrapperClassName={`min-w-0 ${containerClassName}`}
      className={className}
      style={style}
    />
  );
}
