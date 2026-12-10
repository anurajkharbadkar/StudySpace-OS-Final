"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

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

  const triggerClasses =
    triggerVariant === "tab"
      ? `min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center justify-between gap-1.5 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#00A896]/40 ${
          active
            ? "bg-[#00A896] text-white shadow-2xs"
            : "text-[#64748B] dark:text-slate-400 hover:text-[#0D2137] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
        }`
      : triggerVariant === "dark"
      ? `min-h-[34px] px-2.5 py-1 rounded-lg border border-white/15 bg-[#081625] text-xs font-semibold text-white hover:bg-white/10 inline-flex items-center justify-between gap-1.5 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#00A896]/40 ${
          active ? "border-[#00A896]" : ""
        }`
      : triggerVariant === "ghost"
      ? `min-h-[30px] px-1.5 py-0.5 rounded-md text-xs font-semibold border-b border-dashed inline-flex items-center justify-between gap-1 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#00A896]/25 ${
          surface === "dark"
            ? "text-white bg-transparent border-white/25 hover:bg-white/10"
            : "sm:text-sm font-bold text-[#0D2137] dark:text-white bg-transparent border-slate-300 dark:border-slate-700 hover:bg-slate-100/70 dark:hover:bg-slate-800/70"
        } ${active ? "border-[#00A896]" : ""}`
      : `min-h-[34px] px-2.5 py-1 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#0D2137] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-between gap-1.5 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#00A896]/30 ${
          active ? "border-[#00A896]" : ""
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
      ? "border-white/15 bg-[#0D2137] text-slate-100 shadow-2xl"
      : "border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg";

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
      <button
        ref={triggerRef}
        id={id}
        data-testid={dataTestId}
        type="button"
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
        className={`${triggerClasses} ${fullWidth ? "w-full" : ""} ${className}`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          {TriggerIcon && (
            <TriggerIcon
              className={`w-3.5 h-3.5 shrink-0 ${
                triggerVariant === "tab" && active
                  ? "text-white"
                  : "text-[#00A896]"
              }`}
            />
          )}
          <span className="truncate">{displayLabel}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          } ${
            triggerVariant === "tab" && active
              ? "text-white"
              : surface === "dark"
              ? "text-slate-300"
              : "text-[#64748B] dark:text-slate-400"
          }`}
        />
      </button>

      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={menuAriaLabel || ariaLabel || displayLabel}
          onKeyDown={handleMenuKeyDown}
          className={`absolute ${menuVerticalClasses} ${menuPositionClasses} rounded-xl border ${surfaceMenuClasses} p-1 z-50 space-y-0.5 max-h-60 overflow-y-auto`}
        >
          {options.map((opt) => {
            const OptIcon = opt.icon;
            const isSelected = opt.value === value && (triggerRole !== "tab" || active);
            return (
              <button
                key={opt.value}
                type="button"
                role="menuitemradio"
                aria-checked={isSelected}
                disabled={opt.disabled}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full min-h-[36px] px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50 ${
                  surface === "dark"
                    ? isSelected
                      ? "bg-[#00A896]/20 text-[#2DD4BF]"
                      : "text-slate-200 hover:bg-white/10"
                    : isSelected
                    ? "bg-[#E6F7F5] dark:bg-[#00A896]/15 text-[#007A6E] dark:text-[#2DD4BF]"
                    : "text-[#0D2137] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {OptIcon && (
                    <OptIcon
                      className={`w-4 h-4 shrink-0 ${
                        isSelected
                          ? "text-[#00A896]"
                          : surface === "dark"
                          ? "text-slate-300"
                          : "text-[#64748B] dark:text-slate-400"
                      }`}
                    />
                  )}
                  <span className="text-xs font-semibold truncate">
                    {opt.label}
                  </span>
                </span>
                {isSelected && (
                  <Check
                    className={`w-4 h-4 shrink-0 ${
                      surface === "dark" ? "text-[#2DD4BF]" : "text-[#00A896]"
                    }`}
                  />
                )}
              </button>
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

  const compactClass =
    variant === "compact"
      ? "min-h-[34px] border-[#E2E8F0] dark:border-slate-700"
      : "";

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
      surface={surface ?? (variant === "dark" ? "dark" : "light")}
      menuPlacement={menuPlacement}
      menuAlign={menuAlign}
      menuWidthClassName={
        menuWidthClassName ?? (fullWidth ? "w-full min-w-[200px]" : "min-w-full sm:w-56")
      }
      fullWidth={fullWidth}
      disabled={disabled}
      ariaLabel={ariaLabel}
      ariaLabelledBy={ariaLabelledBy}
      wrapperClassName={`min-w-0 ${containerClassName}`}
      className={`${compactClass} ${className}`.trim()}
      style={style}
    />
  );
}
