"use client";

import React, { useState } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";

export interface EmptyStateAction {
  label: string;
  href?: string;
  onClick?: () => void;
  icon?: LucideIcon;
  variant?: "primary" | "secondary" | "ghost" | "link";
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
  defaultVariant: "primary" | "secondary" | "ghost" | "link"
) {
  const Icon = action.icon;
  const variant = action.variant ?? defaultVariant;
  if (action.href) {
    return (
      <Link
        href={action.href}
        className={buttonClasses({ variant, size: "md" })}
      >
        {Icon && <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />}
        <span>{action.label}</span>
      </Link>
    );
  }
  return (
    <Button type="button" variant={variant} size="md" onClick={action.onClick}>
      {Icon && <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />}
      <span>{action.label}</span>
    </Button>
  );
}

/**
 * Shared outcome-first empty state for zero-data and filtered-empty views,
 * featuring a 64px emblem slot, one benefit sentence, primary CTA, and a
 * "See an example" ghost toggle when sample preview data is supplied.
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
  const [showExample, setShowExample] = useState(false);

  return (
    <div className={`py-10 px-4 text-center space-y-4 ${className}`}>
      {Icon && (
        <div
          aria-hidden="true"
          className="w-16 h-16 rounded-full bg-sunken text-ink-2 mx-auto flex items-center justify-center"
        >
          <Icon className="w-7 h-7" strokeWidth={1.6} />
        </div>
      )}

      <div className="space-y-1.5">
        <h3 className="font-display text-section font-bold text-ink">{title}</h3>
        {description && (
          <p className="text-secondary text-ink-2 max-w-md mx-auto">
            {description}
          </p>
        )}
      </div>

      {examplePreview && showExample && (
        <div
          aria-label="Example entry preview"
          className="max-w-xs mx-auto rounded-card border border-dashed border-line-strong bg-surface px-4 py-3 text-left flex items-center justify-between gap-2.5"
        >
          <div className="min-w-0">
            <p className="text-row font-semibold text-ink truncate">
              {examplePreview.title}
            </p>
            <p className="text-secondary text-ink-3 truncate">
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

      {(primaryAction || secondaryAction || examplePreview) && (
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {primaryAction && renderAction(primaryAction, "primary")}
          {secondaryAction && renderAction(secondaryAction, "secondary")}
          {examplePreview && (
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => setShowExample((prev) => !prev)}
            >
              {showExample ? "Hide example" : "See an example"}
            </Button>
          )}
        </div>
      )}

      {tertiaryAction && (
        <div className="pt-0.5">{renderAction(tertiaryAction, "link")}</div>
      )}
    </div>
  );
}
