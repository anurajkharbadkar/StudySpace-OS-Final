"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ExternalLink, MessageCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { LocaleToggle } from "@/components/communication/LocaleToggle";
import { useStudySpace } from "@/context/StudySpaceContext";
import {
  buildStudentTemplateContext,
  interpolateCommunicationTemplate,
  pickDefaultTemplateIdForStudent,
  type CommunicationTemplate,
} from "@/lib/domain/communication";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import type { Student } from "@/types";

export interface WhatsAppQuickPopoverProps {
  student: Student;
  templates: CommunicationTemplate[];
  libraryName: string;
  upiId?: string;
  wifiDetails?: string;
  hasWhatsAppPack?: boolean;
  gatewayConfigured?: boolean;
  onLogged?: () => void;
}

export function WhatsAppQuickPopover({
  student,
  templates,
  libraryName,
  upiId,
  wifiDetails,
  hasWhatsAppPack = false,
  gatewayConfigured = false,
  onLogged,
}: WhatsAppQuickPopoverProps) {
  const { showToast } = useStudySpace();
  const [open, setOpen] = useState(false);
  const [locale, setLocale] = useState<"en" | "hi" | "mr">(
    student.preferredLocale || "en"
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(() =>
    pickDefaultTemplateIdForStudent(student, templates)
  );
  const [draftText, setDraftText] = useState("");
  const [sending, setSending] = useState(false);

  const studentContext = useMemo(() => {
    const portalLink =
      typeof window !== "undefined" && window.location?.origin
        ? `${window.location.origin}/student/login`
        : "/student/login";
    return buildStudentTemplateContext({
      student,
      libraryName,
      upiId,
      wifiDetails,
      portalLink,
    });
  }, [student, libraryName, upiId, wifiDetails]);

  const selectedTemplate = useMemo(
    () =>
      templates.find((t) => t.id === selectedTemplateId) ||
      templates[0] ||
      null,
    [templates, selectedTemplateId]
  );

  const refreshDraft = useCallback(
    (tplId: string, nextLocale: "en" | "hi" | "mr") => {
      const tpl = templates.find((t) => t.id === tplId) || templates[0];
      if (!tpl) return;
      const raw = tpl.bodies[nextLocale] || tpl.bodies.en;
      setDraftText(interpolateCommunicationTemplate(raw, studentContext));
    },
    [templates, studentContext]
  );

  useEffect(() => {
    if (!open) return;
    const defaultId = pickDefaultTemplateIdForStudent(student, templates);
    const defaultLoc = student.preferredLocale || "en";
    setSelectedTemplateId(defaultId);
    setLocale(defaultLoc);
    refreshDraft(defaultId, defaultLoc);
  }, [open, student, templates, refreshDraft]);

  const hasValidPhone = Boolean(
    student.phone && student.phone.replace(/\D/g, "").length >= 10
  );

  const handleSelectTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    refreshDraft(tplId, locale);
  };

  const handleLocaleChange = (nextLocale: "en" | "hi" | "mr") => {
    setLocale(nextLocale);
    refreshDraft(selectedTemplateId, nextLocale);
  };

  const handleSend = async (channel: "WA_ME" | "WHATSAPP_API") => {
    if (!draftText.trim()) return;
    if (channel === "WA_ME") {
      const waUrl = buildWhatsAppUrl(student.phone, draftText);
      if (waUrl) {
        window.open(waUrl, "_blank", "noopener,noreferrer");
      }
    }

    setSending(true);
    try {
      const res = await fetch("/api/communication/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentIds: [student.id],
          channel,
          templateId: selectedTemplate?.id,
          locale,
          customText: draftText.trim(),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        waUrl?: string | null;
        skippedConsentCount?: number;
      } | null;

      if (!res.ok || !json?.success) {
        showToast(json?.error || "Could not send WhatsApp message.", "error");
        return;
      }

      if (
        channel === "WA_ME" &&
        json.waUrl &&
        !buildWhatsAppUrl(student.phone, draftText)
      ) {
        window.open(json.waUrl, "_blank", "noopener,noreferrer");
      }

      if ((json.skippedConsentCount ?? 0) > 0) {
        showToast(
          `${student.fullName} has opted out of WhatsApp messages.`,
          "warning"
        );
      } else {
        showToast(
          channel === "WHATSAPP_API"
            ? `Sent official WhatsApp message to ${student.fullName}.`
            : `Opened WhatsApp for ${student.fullName} and logged reminder.`,
          "success"
        );
      }
      setOpen(false);
      onLogged?.();
    } catch {
      showToast("Failed to log WhatsApp message.", "error");
    } finally {
      setSending(false);
    }
  };

  const subtitle = [
    student.activeMembership?.seatCode || "FLEX",
    student.activeMembership?.shiftName,
  ]
    .filter(Boolean)
    .join(" | ");

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`WhatsApp ${student.fullName}`}
        aria-expanded={open}
        title={`Quick WhatsApp (${student.fullName})`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className="relative !min-h-8 !w-8 !h-8 !p-0 !rounded-full !text-accent bg-accent-soft/60 hover:bg-accent-soft shrink-0 after:content-[''] after:absolute after:-inset-1.5 lg:after:hidden"
      >
        <MessageCircle className="w-4 h-4" strokeWidth={2} />
      </Button>

      <div
        className="contents"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <Drawer
          isOpen={open}
          onClose={() => setOpen(false)}
          title={student.fullName}
          subtitle={subtitle}
          width="max-w-[440px]"
          mobileMode="sheet"
          footer={
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              {hasWhatsAppPack && gatewayConfigured && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={sending || !draftText.trim()}
                  onClick={() => void handleSend("WHATSAPP_API")}
                >
                  <Send className="w-4 h-4" />
                  <span>Send API</span>
                </Button>
              )}
              <Button
                type="button"
                variant="primary"
                disabled={sending || !draftText.trim()}
                onClick={() => void handleSend("WA_ME")}
              >
                <ExternalLink className="w-4 h-4" />
                <span>{sending ? "Sending..." : "Open WhatsApp"}</span>
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
                  Choose Template
                </p>
                <LocaleToggle
                  value={locale}
                  onChange={handleLocaleChange}
                  ariaLabel="Quick message language"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {templates.slice(0, 10).map((tpl) => {
                  const active = tpl.id === selectedTemplate?.id;
                  return (
                    <Button
                      key={tpl.id}
                      type="button"
                      variant={active ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => handleSelectTemplate(tpl.id)}
                      className={`!min-h-8 !px-2.5 !py-1 !rounded-tag !text-caption border ${
                        active
                          ? "!bg-accent-soft !text-accent !border-accent/40 font-semibold"
                          : "bg-page !text-fg-2 border-line hover:border-line-strong"
                      }`}
                    >
                      {tpl.name}
                    </Button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-overline uppercase tracking-wider font-semibold text-fg-3 mb-1.5">
                Message Preview
              </label>
              <textarea
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                rows={6}
                aria-label="WhatsApp message preview"
                className="w-full rounded-control border border-line-strong bg-page p-3 text-base sm:text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent resize-y"
              />
            </div>

            {!hasValidPhone && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-caption text-warn bg-warn-tint px-3 py-2 rounded-control">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Number needs updating for WhatsApp outreach.</span>
                </div>
                <Link
                  href={`/students/${encodeURIComponent(student.id)}`}
                  onClick={() => setOpen(false)}
                  className="font-semibold text-accent hover:underline shrink-0"
                >
                  Open Profile
                </Link>
              </div>
            )}
          </div>
        </Drawer>
      </div>
    </>
  );
}
