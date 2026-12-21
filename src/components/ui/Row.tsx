"use client";

import React from "react";
import { RecordRow } from "./RecordRow";

export interface RowProps {
  title: string;
  meta?: Array<string | null | undefined | false> | string;
  lead?: string;
  trail?: React.ReactNode;
  trailUnit?: string;
  trailTone?: "default" | "ok" | "warn" | "bad";
  status?: { tone: "ok" | "warn" | "bad" | "neutral"; label: string } | null;
  action?: { label: string; onClick: () => void; ariaLabel?: string } | null;
  onOpen?: () => void;
  showDivider?: boolean;
}

/**
 * Directive Row primitive backed cleanly by RecordRow (`60px` min height,
 * `16px` padding, `1px line` hairline, text-led, single action or detail open).
 */
export function Row({
  title,
  meta,
  lead,
  trail,
  trailUnit,
  trailTone = "default",
  status,
  action,
  onOpen,
  showDivider = true,
}: RowProps) {
  const contextList = Array.isArray(meta) ? meta : meta ? [meta] : [];
  return (
    <RecordRow
      title={title}
      avatarText={lead}
      status={status}
      context={contextList}
      keyMetric={trail ?? ""}
      keyUnit={trailUnit}
      keyTone={trailTone}
      primaryAction={
        action
          ? { label: action.label, onClick: action.onClick, tone: "link", ariaLabel: action.ariaLabel }
          : null
      }
      onPress={onOpen}
      showDivider={showDivider}
    />
  );
}
