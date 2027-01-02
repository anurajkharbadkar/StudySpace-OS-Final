"use client";

import React from "react";
import { Languages } from "lucide-react";
import { Button } from "@/components/ui/Button";

export type SupportedMessageLocale = "en" | "hi" | "mr";

const LOCALE_ORDER: readonly SupportedMessageLocale[] = ["en", "hi", "mr"];

const LOCALE_NAMES: Record<SupportedMessageLocale, string> = {
  en: "English",
  hi: "Hindi",
  mr: "Marathi",
};

export interface LocaleToggleProps {
  value: SupportedMessageLocale;
  onChange: (next: SupportedMessageLocale) => void;
  ariaLabel?: string;
}

/**
 * Compact language selector: renders as a single cycle toggle button on mobile (<640px)
 * and a clean segmented control on tablet/desktop (>=640px).
 */
export function LocaleToggle({
  value,
  onChange,
  ariaLabel = "Message language",
}: LocaleToggleProps) {
  const nextLocale =
    LOCALE_ORDER[(LOCALE_ORDER.indexOf(value) + 1) % LOCALE_ORDER.length];

  return (
    <>
      {/* Mobile: single compact cycle toggle */}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => onChange(nextLocale)}
        aria-label={`${ariaLabel}: ${LOCALE_NAMES[value]}. Switch to ${LOCALE_NAMES[nextLocale]}`}
        title={`Switch language (${LOCALE_NAMES[value]} -> ${LOCALE_NAMES[nextLocale]})`}
        className="sm:hidden !min-h-8 !px-2.5 !py-1 !rounded-control !gap-1.5 !text-caption font-semibold uppercase border border-line bg-surface text-fg"
      >
        <Languages className="w-3.5 h-3.5 text-fg-3 shrink-0" strokeWidth={1.75} />
        <span>{value.toUpperCase()}</span>
      </Button>

      {/* Tablet / Desktop: unified segmented pill without inner box borders */}
      <div
        role="group"
        aria-label={ariaLabel}
        className="hidden sm:inline-flex items-center gap-0.5 rounded-control bg-sunken p-0.5 border border-line"
      >
        {LOCALE_ORDER.map((loc) => {
          const active = value === loc;
          return (
            <Button
              key={loc}
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={active}
              onClick={() => onChange(loc)}
              className={`!min-h-0 !h-7 !px-2.5 !py-0 !rounded-tag !text-caption font-semibold uppercase border ${
                active
                  ? "!bg-surface !text-fg !border-line-strong shadow-xs"
                  : "!bg-transparent !text-fg-3 hover:!text-fg !border-transparent"
              }`}
            >
              {loc}
            </Button>
          );
        })}
      </div>
    </>
  );
}
