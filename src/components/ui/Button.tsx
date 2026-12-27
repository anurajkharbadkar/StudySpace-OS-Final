import React from "react";
import { Loader2, type LucideIcon } from "lucide-react";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "danger-outline"
  | "link";

export type ButtonSize = "sm" | "md" | "lg" | "icon";

interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-accent hover:bg-accent-hover text-on-accent border border-transparent active:brightness-95",
  secondary:
    "bg-sunken hover:bg-line text-fg border border-transparent active:brightness-95",
  ghost:
    "bg-transparent hover:bg-sunken text-accent border-[1.5px] border-line-strong",
  danger:
    "bg-bad-bg hover:opacity-90 text-bad border border-bad/25",
  "danger-outline":
    "bg-surface hover:bg-bad-bg text-bad border-[1.5px] border-bad",
  link:
    "bg-transparent text-accent hover:text-accent-hover hover:underline focus-visible:underline px-0 border border-transparent",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-8 sm:min-h-9 px-2.5 sm:px-3 py-1 text-caption font-semibold rounded-control after:content-[""] after:absolute after:-inset-y-1.5 after:-inset-x-1 lg:after:hidden',
  md: 'min-h-9 sm:min-h-10 px-3 sm:px-3.5 py-1.5 text-secondary font-semibold rounded-control after:content-[""] after:absolute after:-inset-y-1 after:-inset-x-0.5 lg:after:hidden',
  lg: "min-h-10 sm:min-h-11 px-4 py-2 text-row font-semibold rounded-control",
  icon: 'w-9 h-9 sm:w-10 sm:h-10 p-0 rounded-control shrink-0 after:content-[""] after:absolute after:-inset-1 lg:after:hidden',
};

export function buttonClasses({
  variant = "primary",
  size = "md",
  className = "",
}: ButtonStyleOptions = {}): string {
  const effectiveVariant =
    variant === "ghost" && size === "icon"
      ? "bg-transparent hover:bg-sunken text-fg-2 hover:text-fg border border-transparent"
      : VARIANT_CLASSES[variant];

  const effectiveSize =
    variant === "link"
      ? 'min-h-8 px-1 py-0.5 text-secondary font-semibold rounded-tag after:content-[""] after:absolute after:-inset-y-2 after:-inset-x-2 lg:after:hidden'
      : SIZE_CLASSES[size];

  const disabledClasses =
    variant === "link"
      ? "disabled:text-fg-3 disabled:no-underline disabled:cursor-not-allowed"
      : "disabled:bg-sunken disabled:text-fg-3 disabled:border-line disabled:cursor-not-allowed disabled:active:scale-100";

  const positionClass = /(?:^|\s)(?:absolute|fixed|sticky|static|relative)(?:\s|$)/.test(
    className
  )
    ? ""
    : "relative";
  const displayClass = /(?:^|\s)(?:hidden|block|flex|inline-flex|grid|inline-block)(?:\s|$)/.test(
    className
  )
    ? ""
    : "inline-flex";

  return [
    `${positionClass} ${displayClass} items-center justify-center gap-2 text-center leading-tight transition-[background-color,color,border-color,transform,filter,opacity] duration-[120ms] ease-out active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-page`,
    effectiveVariant,
    effectiveSize,
    disabledClasses,
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

export type ButtonIconType =
  | LucideIcon
  | React.ComponentType<{ className?: string; strokeWidth?: number }>
  | React.ReactNode;

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ButtonIconType;
  disabledReason?: string;
  ref?: React.Ref<HTMLButtonElement>;
}

function renderIcon(icon?: ButtonIconType) {
  if (!icon) return null;
  if (React.isValidElement(icon)) return icon;
  if (typeof icon === "function" || typeof icon === "object") {
    const Icon = icon as React.ComponentType<{
      className?: string;
      strokeWidth?: number;
    }>;
    return <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />;
  }
  return null;
}

export function Button({
  variant = "primary",
  size = "md",
  type = "button",
  loading = false,
  icon,
  disabled,
  disabledReason,
  className = "",
  children,
  ref,
  ...rest
}: ButtonProps) {
  const iconNode = renderIcon(icon);
  const buttonEl = (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={buttonClasses({ variant, size, className })}
      {...rest}
    >
      {loading ? (
        <span className="inline-flex items-center justify-center relative">
          <span className="invisible inline-flex items-center gap-2">
            {iconNode}
            {children}
          </span>
          <Loader2
            aria-hidden="true"
            className="w-4 h-4 animate-spin absolute"
          />
        </span>
      ) : (
        <>
          {iconNode}
          {children}
        </>
      )}
    </button>
  );

  if (disabled && disabledReason) {
    return (
      <div className={className.includes("w-full") ? "w-full space-y-1" : "inline-flex flex-col space-y-1"}>
        {buttonEl}
        <p className="text-secondary text-fg-3">{disabledReason}</p>
      </div>
    );
  }

  return buttonEl;
}
