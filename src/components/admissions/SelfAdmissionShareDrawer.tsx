"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, Copy, ExternalLink, MessageCircle, Phone, User } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { Drawer } from "@/components/ui/Drawer";
import { Button, buttonClasses } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { buildWhatsAppUrl, normalizeWhatsAppPhone } from "@/lib/whatsapp";

interface SelfAdmissionShareDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialStudentName?: string;
  initialStudentPhone?: string;
  initialPlanId?: string;
  initialShiftId?: string;
}

/**
 * Allows operators to copy or send a student's self-admission link (`/b/[slug]/join`) via WhatsApp
 * so prospective members can fill KYC details, select a seat, and submit payment proof directly.
 */
export function SelfAdmissionShareDrawer({
  isOpen,
  onClose,
  initialStudentName = "",
  initialStudentPhone = "",
  initialPlanId = "",
  initialShiftId = "",
}: SelfAdmissionShareDrawerProps) {
  const { branches, plans, shifts, shiftsEnabled, currentBranchId, tenantMeta, showToast } =
    useStudySpace();

  const activeBranches = useMemo(
    () => branches.filter((b) => b.isActive !== false),
    [branches]
  );

  const defaultBranchId =
    (currentBranchId &&
    currentBranchId !== "ALL" &&
    activeBranches.some((b) => b.id === currentBranchId)
      ? currentBranchId
      : activeBranches.find((b) => b.isDefault)?.id || activeBranches[0]?.id) || "";

  const [selectedBranchId, setSelectedBranchId] = useState(defaultBranchId);
  const [studentName, setStudentName] = useState(initialStudentName);
  const [studentPhone, setStudentPhone] = useState(initialStudentPhone);
  const [planId, setPlanId] = useState(initialPlanId);
  const [shiftId, setShiftId] = useState(initialShiftId);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedBranchId(defaultBranchId);
    setStudentName(initialStudentName);
    setStudentPhone(initialStudentPhone);
    setPlanId(initialPlanId);
    setShiftId(initialShiftId);
    setCopied(false);
  }, [
    isOpen,
    defaultBranchId,
    initialStudentName,
    initialStudentPhone,
    initialPlanId,
    initialShiftId,
  ]);

  const branch =
    activeBranches.find((b) => b.id === selectedBranchId) || activeBranches[0];
  const branchSlug = (branch?.slug || branch?.code || tenantMeta?.code || "main")
    .trim()
    .toLowerCase();

  const joinPath = useMemo(() => {
    const qs = new URLSearchParams();
    if (planId) qs.set("planId", planId);
    if (shiftId) qs.set("shiftId", shiftId);
    qs.set("source", "desk_share");
    const query = qs.toString();
    return `/b/${encodeURIComponent(branchSlug)}/join${query ? `?${query}` : ""}`;
  }, [branchSlug, planId, shiftId]);

  const fullUrl =
    typeof window !== "undefined" ? `${window.location.origin}${joinPath}` : joinPath;

  const libraryLabel = tenantMeta?.name || branch?.name || "our study library";
  const branchSuffix =
    branch?.name && tenantMeta?.name && branch.name !== tenantMeta.name
      ? ` (${branch.name})`
      : "";

  const messageText = [
    studentName.trim() ? `Hello ${studentName.trim()},` : "Hello,",
    `Please fill your enrollment form, select your ${shiftsEnabled ? "seat & shift" : "seat"}, and submit KYC using this link for ${libraryLabel}${branchSuffix}:`,
    fullUrl,
  ].join("\n\n");

  const normalizedPhone = normalizeWhatsAppPhone(studentPhone);
  const whatsappUrl = normalizedPhone
    ? buildWhatsAppUrl(normalizedPhone, messageText)
    : `https://wa.me/?text=${encodeURIComponent(messageText)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      showToast("Self-enrollment link copied.", "success");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast("Could not copy link automatically.", "error");
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Send Self-Enrollment Link"
      subtitle="Let the student fill their own KYC, select a seat, and submit enrollment."
    >
      <div className="space-y-4 text-caption">
        {branch?.publicStatus && branch.publicStatus !== "PUBLISHED" && (
          <div className="p-3 rounded-control bg-warn-bg border border-warn/30 text-warn leading-relaxed">
            This branch showcase is currently <strong>{branch.publicStatus}</strong>. Publish it in Settings before sharing with students.
          </div>
        )}

        {activeBranches.length > 1 && (
          <div>
            <label className="block font-semibold text-fg mb-1">Branch</label>
            <SelectDropdown
              fullWidth
              aria-label="Branch for self-enrollment link"
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
            >
              {activeBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </SelectDropdown>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-fg mb-1">
              Student Name <span className="text-fg-3 font-normal">(Optional)</span>
            </label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-3" />
              <input
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="e.g. Arjun Kumar"
                className="w-full pl-9 pr-3 min-h-11 lg:min-h-10 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-fg mb-1">
              WhatsApp Mobile <span className="text-fg-3 font-normal">(Optional)</span>
            </label>
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-3" />
              <input
                type="tel"
                inputMode="numeric"
                value={studentPhone}
                onChange={(e) => setStudentPhone(e.target.value)}
                placeholder="9876543210"
                className="w-full pl-9 pr-3 min-h-11 lg:min-h-10 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm tabular-nums outline-none focus:border-accent"
              />
            </div>
          </div>
        </div>

        <div className={`grid grid-cols-1 ${shiftsEnabled ? "sm:grid-cols-2" : ""} gap-3`}>
          <div>
            <label className="block font-semibold text-fg mb-1">
              Preselect Plan <span className="text-fg-3 font-normal">(Optional)</span>
            </label>
            <SelectDropdown
              fullWidth
              aria-label="Preselect plan"
              value={planId}
              onChange={(e) => setPlanId(e.target.value)}
            >
              <option value="">Any active plan</option>
              {plans
                .filter((p) => p.isActive !== false)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </SelectDropdown>
          </div>

          {shiftsEnabled && (
            <div>
              <label className="block font-semibold text-fg mb-1">
                Preselect Shift <span className="text-fg-3 font-normal">(Optional)</span>
              </label>
              <SelectDropdown
                fullWidth
                aria-label="Preselect shift"
                value={shiftId}
                onChange={(e) => setShiftId(e.target.value)}
              >
                <option value="">Any shift</option>
                {shifts
                  .filter((s) => s.isActive !== false)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </SelectDropdown>
            </div>
          )}
        </div>

        {/* Shareable Link Box */}
        <div className="p-3.5 rounded-control bg-sunken border border-line space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-overline uppercase tracking-wider font-semibold text-fg-3">
              Student Self-Enrollment Link
            </span>
            <a
              href={joinPath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-caption font-medium text-accent hover:underline"
            >
              <span>Preview form</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
          <p className="font-mono text-caption text-fg break-all bg-surface px-3 py-2 rounded-tag border border-line">
            {fullUrl}
          </p>
        </div>

        <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => void handleCopy()}
            className="w-full"
          >
            {copied ? (
              <Check className="w-4 h-4 text-ok" />
            ) : (
              <Copy className="w-4 h-4 text-accent" />
            )}
            <span>{copied ? "Link Copied" : "Copy Enrollment Link"}</span>
          </Button>

          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses({
                variant: "primary",
                size: "md",
                className: "w-full justify-center",
              })}
            >
              <MessageCircle className="w-4 h-4" />
              <span>
                {normalizedPhone ? "Send via WhatsApp" : "Share on WhatsApp"}
              </span>
            </a>
          )}
        </div>
      </div>
    </Drawer>
  );
}
