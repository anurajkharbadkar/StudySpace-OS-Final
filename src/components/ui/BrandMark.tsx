"use client";

import React from "react";

interface BrandMarkProps {
  size?: "sm" | "md" | "lg";
  /** "night" renders mark-1 dark-surface SVG directly without border or outer box; "adaptive" follows Light/Dark tokens. */
  variant?: "adaptive" | "night";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandMarkProps["size"]>, string> = {
  sm: "w-8 h-8",
  md: "w-9 h-9",
  lg: "w-10 h-10",
};

/**
 * StudySpace OS mark-1 logo without outer border or excess padding:
 * tightly framed (`viewBox="120 120 272 272"`) and themed via semantic CSS tokens.
 */
export function BrandMark({
  size = "md",
  variant = "adaptive",
  className = "",
}: BrandMarkProps) {
  if (variant === "night") {
    return (
      <img
        src="/icons/mark-dark.svg"
        alt=""
        aria-hidden="true"
        className={`${SIZE_CLASSES[size]} shrink-0 select-none ${className}`}
      />
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="120 120 272 272"
      aria-hidden="true"
      className={`${SIZE_CLASSES[size]} shrink-0 select-none ${className}`}
    >
      <rect x="122" y="122" width="120" height="120" rx="34" className="fill-accent" />
      <rect x="270" y="122" width="120" height="120" rx="34" className="fill-accent" />
      <rect
        x="122"
        y="270"
        width="120"
        height="120"
        rx="34"
        fillOpacity={0.38}
        className="fill-accent"
      />
      <circle cx="330" cy="330" r="60" className="fill-lamp" />
    </svg>
  );
}
