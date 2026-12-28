"use client";

import React from "react";

interface BrandMarkProps {
  size?: "sm" | "md" | "lg";
  variant?: "adaptive" | "night" | "light" | "icon" | "mono";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandMarkProps["size"]>, string> = {
  sm: "w-8 h-8",
  md: "w-9 h-9",
  lg: "w-10 h-10",
};

const STATIC_SRC: Partial<Record<NonNullable<BrandMarkProps["variant"]>, string>> = {
  night: "/icons/mark-dark.svg",
  light: "/icons/mark-light.svg",
  icon: "/icons/icon.svg",
  mono: "/icons/mark-mono.svg",
};

/**
 * StudySpace OS brand mark (mark-1 identity):
 * - "adaptive" follows Light (--accent #0F766E) and Dark (--accent #2DD4BF) tokens
 * - "night" / "light" / "icon" / "mono" render the static SVG assets
 */
export function BrandMark({
  size = "md",
  variant = "adaptive",
  className = "",
}: BrandMarkProps) {
  const staticSrc = STATIC_SRC[variant];
  if (staticSrc) {
    return (
      <img
        src={staticSrc}
        alt=""
        aria-hidden="true"
        className={`${SIZE_CLASSES[size]} ${
          variant === "icon" ? "rounded-control" : ""
        } shrink-0 select-none ${className}`}
      />
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="102 102 308 308"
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
