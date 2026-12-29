"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { buttonClasses } from "./Button";
import { Section } from "./Section";

export function AccessRestrictedCard({
  title = "Access restricted",
  description = "You don’t have access to this screen. Ask the owner to change your role.",
  backHref = "/dashboard",
  backLabel = "Back to Home",
}: {
  title?: string;
  description?: string;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="max-w-xl mx-auto mt-10">
      <Section variant="card" className="text-center space-y-4">
        <AlertCircle
          aria-hidden="true"
          strokeWidth={1.75}
          className="w-6 h-6 text-warn mx-auto"
        />
        <div className="space-y-1">
          <h1 className="font-display text-section font-bold text-fg">{title}</h1>
          <p className="text-secondary text-fg-3">{description}</p>
        </div>
        <Link
          href={backHref}
          className={buttonClasses({ variant: "primary", size: "md" })}
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
          <span>{backLabel}</span>
        </Link>
      </Section>
    </div>
  );
}
