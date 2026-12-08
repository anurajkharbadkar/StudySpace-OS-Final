import React from "react";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "danger-outline";

export type ButtonSize = "sm" | "md" | "lg";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[#00A896] hover:bg-[#008f80] text-white border border-transparent",
  secondary:
    "bg-white hover:bg-[#F8FAFC] text-[#0D2137] border border-[#CBD5E1] dark:bg-slate-900 dark:hover:bg-slate-800 dark:text-slate-100 dark:border-slate-700",
  ghost:
    "bg-transparent hover:bg-[#F8FAFC] text-[#475569] hover:text-[#0D2137] border border-transparent dark:text-slate-300 dark:hover:bg-slate-800",
  danger:
    "bg-[#B91C1C] hover:bg-[#991B1B] text-white border border-transparent",
  "danger-outline":
    "bg-white hover:bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] dark:bg-slate-900 dark:border-rose-800 dark:text-rose-300",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[30px] px-2.5 py-1 text-xs rounded-md after:content-[""] after:absolute after:-inset-y-1.5 after:-inset-x-1 sm:after:hidden',
  md: 'min-h-[34px] px-3 py-1.5 text-xs rounded-lg after:content-[""] after:absolute after:-inset-y-1 after:-inset-x-0.5 sm:after:hidden',
  lg: "min-h-[38px] px-3.5 py-2 text-sm rounded-lg",
};

export function buttonClasses({
  variant = "primary",
  size = "md",
  className = "",
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return [
    "relative inline-flex items-center justify-center gap-1.5 font-semibold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A896]",
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "primary",
  size = "md",
  type = "button",
  className = "",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, className })}
      {...rest}
    >
      {children}
    </button>
  );
}
