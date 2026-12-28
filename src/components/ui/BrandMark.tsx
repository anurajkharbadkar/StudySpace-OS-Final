"use client";

import React from "react";

interface BrandMarkProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandMarkProps["size"]>, string> = {
  sm: "w-8 h-8",
  md: "w-9 h-9",
  lg: "w-10 h-10",
};

/**
 * StudySpace OS brand mark sourced from the official 3x3 desk-grid icon SVG.
 */
export function BrandMark({ size = "md", className = "" }: BrandMarkProps) {
  return (
    <img
      src="/icons/icon.svg"
      alt=""
      aria-hidden="true"
      className={`${SIZE_CLASSES[size]} rounded-control shrink-0 select-none ${className}`}
    />
  );
}
