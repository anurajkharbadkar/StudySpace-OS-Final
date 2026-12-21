import React from "react";

export type SegmentedMeterTone = "accent" | "ok" | "warn" | "bad";

const SEGMENT_TONE_CLASSES: Record<SegmentedMeterTone, string> = {
  accent: "bg-accent",
  ok: "bg-ok-dot",
  warn: "bg-warn-dot",
  bad: "bg-bad-dot",
};

/**
 * Shared 20-bar (configurable) discrete fill meter inspired by editorial booking sheets.
 * Uses semantic surface and status tokens with zero inline hex styles.
 */
export function SegmentedMeter({
  value,
  max,
  segments = 20,
  tone = "accent",
  heightClass = "h-1.5",
  className = "",
}: {
  value: number;
  max: number;
  segments?: number;
  tone?: SegmentedMeterTone;
  heightClass?: string;
  className?: string;
}) {
  const safeMax = Math.max(1, max);
  const ratio = Math.min(1, Math.max(0, value / safeMax));
  const filledSegments =
    value > 0 ? Math.max(1, Math.round(ratio * segments)) : 0;
  const fillClass = SEGMENT_TONE_CLASSES[tone];

  return (
    <div
      aria-hidden="true"
      className={`flex items-center gap-1 ${className}`}
    >
      {Array.from({ length: segments }, (_, idx) => (
        <span
          key={idx}
          className={`flex-1 ${heightClass} rounded-tag transition-colors duration-200 motion-reduce:transition-none ${
            idx < filledSegments ? fillClass : "bg-sunken"
          }`}
        />
      ))}
    </div>
  );
}
