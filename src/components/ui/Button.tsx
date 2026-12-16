import React from "react";
import { Loader2 } from "lucide-react";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "danger-outline"
  | "link";

export type ButtonSize = "sm" | "md" | "lg" | "icon";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-accent hover:bg-accent-hover text-on-accent border border-transparent",
  secondary:
    "bg-surface hover:bg-sunken text-fg border border-line-strong",
  ghost:
    "bg-transparent hover:bg-sunken text-fg-2 hover:text-fg border border-transparent",
  danger:
    "bg-danger hover:bg-danger-hover text-white border border-transparent",
  "danger-outline":
    "bg-surface hover:bg-bad-tint text-bad border border-bad/30",
  link:
    'bg-transparent hover:underline text-accent hover:text-accent-hover border border-transparent px-0 py-0 after:content-[""] after:absolute after:-inset-y-2.5 after:-inset-x-2 lg:after:hidden',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[32px] px-3 py-1 text-secondary font-semibold rounded-control after:content-[""] after:absolute after:-inset-y-1.5 after:-inset-x-1 lg:after:hidden',
  md: 'min-h-[40px] lg:min-h-[36px] px-4 lg:px-3.5 py-1.5 text-sm font-semibold rounded-control after:content-[""] after:absolute after:-inset-y-0.5 after:inset-x-0 lg:after:hidden',
  lg: "min-h-[44px] lg:min-h-[40px] px-4 py-2 text-sm font-semibold rounded-control",
  icon: 'w-10 h-10 p-0 rounded-control after:content-[""] after:absolute after:-inset-0.5 lg:after:hidden',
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
  const hasExplicitPosition = /\b(?:absolute|fixed|sticky|static)\b/.test(className);
  return [
    hasExplicitPosition ? "" : "relative",
    "inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap touch-manipulation transition-[background-color,color,border-color,transform] duration-[120ms] ease-out active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
    VARIANT_CLASSES[variant],
    variant === "link" && size !== "icon"
      ? `min-h-0 ${size === "lg" ? "text-sm" : "text-secondary"} font-semibold rounded-tag`
      : SIZE_CLASSES[size],
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  type = "button",
  loading = false,
  disabled,
  className = "",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={buttonClasses({ variant, size, className })}
      {...rest}
    >
      {loading ? (
        <span className="inline-flex items-center justify-center relative">
          <span className="invisible inline-flex items-center gap-2">
            {children}
          </span>
          <Loader2
            aria-hidden="true"
            className="w-4 h-4 animate-spin absolute"
          />
        </span>
      ) : (
        children
      )}
    </button>
  );
}
