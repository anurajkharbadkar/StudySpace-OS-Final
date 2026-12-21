"use client";

import React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";

export interface EmptyStateAction {
  label: string;
  href?: string;
  onClick?: () => void;
  icon?: LucideIcon;
  variant?: "primary" | "secondary" | "link";
}

export interface EmptyStatePreview {
  title: string;
  subtitle: string;
  badgeLabel?: string;
  badgeVariant?: BadgeVariant;
}

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  examplePreview?: EmptyStatePreview;
  primaryAction?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  tertiaryAction?: EmptyStateAction;
  className?: string;
}

function renderAction(
  action: EmptyStateAction,
  defaultVariant: "primary" | "secondary" | "link"
) {
  const Icon = action.icon;
  const variant = action.variant ?? defaultVariant;
  if (action.href) {
    return (
      <Link
        href={action.href}
        className={buttonClasses({ variant, size: "md" })}
      >
        {Icon && <Icon className="w-4 h-4" strokeWidth={1.75} />}
        <span>{action.label}</span>
      </Link>
    );
  }
  return (
    <Button type="button" variant={variant} size="md" onClick={action.onClick}>
      {Icon && <Icon className="w-4 h-4" strokeWidth={1.75} />}
      <span>{action.label}</span>
    </Button>
  );
}

/**
 * Shared outcome-first empty state for zero-data and filtered-empty views,
 * optionally illustrating what a live row looks like once data is added.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  examplePreview,
  primaryAction,
  secondaryAction,
  tertiaryAction,
  className = "",
}: EmptyStateProps) {
  return (
    <div className={`py-10 px-4 text-center space-y-3 ${className}`}>
      {Icon && (
        <Icon
          className="w-7 h-7 text-fg-3 mx-auto"
          strokeWidth={1.6}
          aria-hidden="true"
        />
      )}
      <div className="space-y-1">
        <p className="text-sm font-semibold text-fg">{title}</p>
        {description && (
          <p className="text-caption text-fg-3 max-w-md mx-auto">
            {description}
          </p>
        )}
      </div>

      {examplePreview && (
        <div
          aria-hidden="true"
          className="max-w-xs mx-auto rounded-container border border-dashed border-line-strong bg-surface/70 px-3.5 py-2.5 text-left flex items-center justify-between gap-2.5 opacity-85"
        >
          <div className="min-w-0">
            <p className="text-caption font-semibold text-fg truncate">
              {examplePreview.title}
            </p>
            <p className="text-overline text-fg-3 truncate">
              {examplePreview.subtitle}
            </p>
          </div>
          {examplePreview.badgeLabel && (
            <Badge variant={examplePreview.badgeVariant ?? "neutral"}>
              {examplePreview.badgeLabel}
            </Badge>
          )}
        </div>
      )}

      {(primaryAction || secondaryAction) && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {primaryAction && renderAction(primaryAction, "primary")}
          {secondaryAction && renderAction(secondaryAction, "secondary")}
        </div>
      )}

      {tertiaryAction && (
        <div className="pt-0.5">{renderAction(tertiaryAction, "link")}</div>
      )}
    </div>
  );
}
