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
  ariaLabel?: string;
  menuAriaLabel?: string;
  /** "responsive" spans tablist width on <640px and anchors left at sm:w-56 above. */
  menuAlign?: "left" | "right" | "responsive";
  menuWidthClassName?: string;
  triggerVariant?: "tab" | "field";
  fullWidth?: boolean;
  disabled?: boolean;
  className?: string;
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
  ariaLabel,
  menuAriaLabel,
  menuAlign = "left",
  menuWidthClassName = "sm:w-56",
  triggerVariant = triggerRole === "tab" ? "tab" : "field",
  open: controlledOpen,
  onOpenChange,
  fullWidth = false,
  disabled = false,
  className = "",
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
        if (controlledOpen === undefined) setUncontrolledOpen(false);
        onOpenChange?.(false);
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

  const selected = options.find((opt) => opt.value === value);
  const displayLabel = triggerLabel ?? selected?.label ?? "";

  const triggerClasses =
    triggerVariant === "tab"
      ? `min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-between gap-1.5 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#00A896]/40 ${
          active
            ? "bg-[#00A896] text-white shadow-2xs"
            : "text-[#64748B] dark:text-slate-400 hover:text-[#0D2137] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
        }`
      : `min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#0D2137] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-between gap-2 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#00A896]/30 ${
          active ? "border-[#00A896]" : ""
        }`;

  const menuPositionClasses =
    menuAlign === "responsive"
      ? `left-0 right-0 sm:right-auto ${menuWidthClassName}`
      : menuAlign === "right"
      ? `right-0 min-w-[220px] ${menuWidthClassName}`
      : `left-0 min-w-[220px] ${menuWidthClassName}`;

  const wrapperClasses =
    menuAlign === "responsive"
      ? `sm:relative ${fullWidth ? "w-full" : "shrink-0"} ${className}`
      : `relative ${fullWidth ? "w-full" : "inline-block shrink-0"} ${className}`;

  return (
    <div ref={rootRef} className={wrapperClasses}>
      <button
        type="button"
        role={triggerRole}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-selected={triggerRole === "tab" ? active : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          onTriggerClick?.(open);
          setOpen((prev) => !prev);
        }}
        className={`${triggerClasses} ${fullWidth ? "w-full" : ""}`}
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
              : "text-[#64748B] dark:text-slate-400"
          }`}
        />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={menuAriaLabel || ariaLabel || displayLabel}
          className={`absolute top-full mt-2 ${menuPositionClasses} rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg p-1.5 z-40 space-y-1`}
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
                className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50 ${
                  isSelected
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
                          : "text-[#64748B] dark:text-slate-400"
                      }`}
                    />
                  )}
                  <span className="text-xs font-semibold truncate">
                    {opt.label}
                  </span>
                </span>
                {isSelected && (
                  <Check className="w-4 h-4 shrink-0 text-[#00A896]" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export interface SelectDropdownProps
  extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "children"> {
  options?: Array<DropdownOption<string>>;
  children?: React.ReactNode;
  variant?: "default" | "compact" | "ghost";
  fullWidth?: boolean;
  containerClassName?: string;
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
): Array<{ value: string; label: string }> {
  const result: Array<{ value: string; label: string }> = [];
  React.Children.forEach(children, (child) => {
    if (!child) return;
    if (Array.isArray(child)) {
      result.push(...extractOptionsFromChildren(child));
      return;
    }
    if (React.isValidElement<{ value?: string | number; children?: React.ReactNode }>(child)) {
      if (child.type === "option") {
        const label = extractOptionText(child.props.children);
        const val =
          child.props.value !== undefined ? String(child.props.value) : label;
        result.push({ value: val, label });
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
  fullWidth = false,
  containerClassName = "",
  className = "",
  style,
  ...selectProps
}: SelectDropdownProps) {
  const resolvedOptions =
    options ?? extractOptionsFromChildren(children);
  const currentValue =
    selectProps.value !== undefined
      ? String(selectProps.value)
      : selectProps.defaultValue !== undefined
      ? String(selectProps.defaultValue)
      : undefined;
  const matchedOption =
    currentValue !== undefined
      ? resolvedOptions.find((o) => o.value === currentValue)
      : resolvedOptions[0];
  const displayLabel = matchedOption?.label ?? currentValue ?? "";

  const visualClasses =
    variant === "ghost"
      ? "min-h-[40px] pl-1 pr-2 py-1 text-xs sm:text-sm font-bold text-[#0D2137] dark:text-white bg-transparent border-b border-dashed border-slate-300 dark:border-slate-700"
      : variant === "compact"
      ? "min-h-[36px] sm:min-h-[34px] px-3 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#0D2137] dark:text-white"
      : "min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-[#0D2137] dark:text-white peer-disabled:bg-slate-50 dark:peer-disabled:bg-slate-800";

  const hasHiddenDisplay = /\bhidden\b/.test(containerClassName);

  return (
    <div
      className={`relative ${hasHiddenDisplay ? "" : "inline-flex items-center"} min-w-0 ${
        fullWidth ? "w-full" : ""
      } ${containerClassName}`}
    >
      {/* Native <select> renders transparent overlay for native pickers, keyboard & tests */}
      <select
        {...selectProps}
        style={style}
        className="peer absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed text-base sm:text-xs z-10"
      >
        {options
          ? options.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            ))
          : children}
      </select>

      {/* Clean visual presentation: single crisp ChevronDown & zero native arrow collision */}
      <div
        aria-hidden="true"
        className={`${visualClasses} ${
          fullWidth ? "w-full" : "w-full sm:w-auto"
        } flex items-center justify-between gap-2 min-w-0 pointer-events-none select-none transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#00A896]/25 peer-focus-visible:border-[#00A896] peer-disabled:opacity-60 ${className}`}
      >
        <span className="truncate">{displayLabel}</span>
        <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[#64748B] dark:text-slate-400" />
      </div>
    </div>
  );
}
