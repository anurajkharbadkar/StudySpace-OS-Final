import React from "react";
import { Camera, Check } from "lucide-react";
import { Chip } from "./Chip";

export type ProofLevel = "checked" | "photo" | "owner";

export interface ProofBadgeProps {
  level?: ProofLevel | null;
  label?: string;
  className?: string;
}

const DEFAULT_LABELS: Record<ProofLevel, string> = {
  checked: "Checked",
  photo: "Photo shown",
  owner: "Owner says",
};

/**
 * Directive Section 7.4 Proof Badges for library public pages.
 * Renders null if no explicit verification level is provided.
 */
export function ProofBadge({ level, label, className = "" }: ProofBadgeProps) {
  if (!level) return null;
  const text = label || DEFAULT_LABELS[level];

  if (level === "checked") {
    return (
      <Chip
        tone="ok"
        icon={<Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />}
        className={className}
      >
        {text}
      </Chip>
    );
  }

  if (level === "photo") {
    return (
      <Chip
        tone="neutral"
        icon={<Camera className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />}
        className={className}
      >
        {text}
      </Chip>
    );
  }

  return (
    <Chip tone="neutral" className={className}>
      {text}
    </Chip>
  );
}
