"use client";

import React, { useState } from "react";
import { Calendar, ChevronDown, Mail, ShieldAlert, User } from "lucide-react";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { DriveMediaInput } from "@/components/ui/DriveMediaInput";
import { Button } from "@/components/ui/Button";
import { isMinorFromDob, CURRENT_PRIVACY_NOTICE_VERSION } from "@/lib/domain/dpdp";

export interface StudentKYCData {
  fullName: string;
  phone: string;
  email: string;
  kycType: string;
  kycDocNumber?: string;
  kycDocUrl?: string;
  emergencyContact: string;
  emergencyContactName?: string;
  academicGoal?: string;
  targetExamYear?: number;
  dateOfBirth?: string;
  gender?: string;
  address?: string;
  avatarUrl?: string;
  guardianName?: string;
  guardianPhone?: string;
  guardianConsentGiven?: boolean;
  privacyNoticeAccepted?: boolean;
  notes?: string;
}

interface Step1StudentKYCProps {
  formData: StudentKYCData;
  onChange: (updates: Partial<StudentKYCData>) => void;
  errors?: Record<string, string>;
  duplicateStudent?: { id: string; fullName: string; studentCode: string } | null;
  allowSharedFamilyPhone?: boolean;
  onToggleSharedFamily?: (allowed: boolean) => void;
  variant?: "full" | "quick";
  defaultOptionalOpen?: boolean;
}

export const ACADEMIC_GOALS = [
  { value: "UPSC_CIVIL_SERVICES", label: "UPSC Civil Services (IAS / IPS / IFS)" },
  { value: "STATE_PCS", label: "State PSC / PCS (Public Service Commission)" },
  { value: "CA_CS_FINALS", label: "Chartered Accountancy (CA / CS Finals / Inter)" },
  { value: "NEET_PG_UG", label: "Medical Entrance (NEET PG / UG / FMGE)" },
  { value: "JEE_ADVANCED", label: "Engineering Entrance (JEE Advanced / Mains)" },
  { value: "BANKING_IBPS_SSC", label: "Banking & SSC (IBPS PO, SBI, SSC CGL)" },
  { value: "GATE_ESE", label: "GATE / Engineering Services Examination (ESE)" },
  { value: "JUDICIAL_SERVICES", label: "Judicial Services / CLAT PG (Civil Judge)" },
  { value: "OTHER_ACADEMIC", label: "Other Academic / Professional Research" },
];

export function Step1StudentKYC({
  formData,
  onChange,
  errors,
  duplicateStudent,
  allowSharedFamilyPhone,
  onToggleSharedFamily,
  variant = "full",
  defaultOptionalOpen = false,
}: Step1StudentKYCProps) {
  const isQuickWalkIn = variant === "quick";
  const hasOptionalData = Boolean(
    formData.kycDocNumber?.trim() ||
      formData.kycDocUrl?.trim() ||
      formData.dateOfBirth?.trim() ||
      formData.gender?.trim() ||
      formData.address?.trim() ||
      formData.notes?.trim()
  );

  const [optionalOpen, setOptionalOpen] = useState(
    () => defaultOptionalOpen || hasOptionalData || Boolean(errors?.guardian)
  );

  const isExpanded = optionalOpen || Boolean(errors?.guardian) || isMinorFromDob(formData.dateOfBirth);

  const filledOptionalCount = [
    formData.kycDocUrl,
    formData.kycDocNumber,
    formData.dateOfBirth,
    formData.gender,
    formData.address,
    formData.notes,
  ].filter((v) => Boolean(v && String(v).trim())).length;

  return (
    <div className="space-y-5 animate-in fade-in" data-testid="admissions-step-1">
      <div className="border-b border-line pb-3">
        <h2 className="text-section font-semibold text-fg flex items-center gap-2">
          <User className="w-4 h-4 text-accent" />
          <span>{isQuickWalkIn ? "Walk-In Essentials" : "Student Details"}</span>
        </h2>
        <p className="text-caption text-fg-3 mt-0.5">
          {isQuickWalkIn
            ? "Fast name & mobile intake — missing photo, emergency contact, and KYC details will be prompted on the student profile later."
            : "Name, mobile, and exam goal upfront. Profile photo, KYC ID, address, and notes are optional."}
        </p>
      </div>

      <div className="space-y-4 text-secondary">
        {/* Profile Photo (featured upfront on full & self-join forms) */}
        {!isQuickWalkIn && (
          <DriveMediaInput
            id="admissions-member-photo"
            layout="profile"
            label="Profile Photo"
            optionalTag="(Optional)"
            value={formData.avatarUrl || ""}
            onChange={(next) => onChange({ avatarUrl: next || undefined })}
            acceptLocalFile
            previewShape="circle"
          />
        )}

        {/* 1. Full Name */}
        <div>
          <label className="block font-semibold text-fg mb-1">
            Full Name <span className="text-bad">*</span>
          </label>
          <input
            type="text"
            data-testid="input-fullname"
            value={formData.fullName}
            onChange={(e) => onChange({ fullName: e.target.value })}
            placeholder="e.g. Arjun Kumar"
            className={`w-full px-3.5 min-h-11 lg:min-h-10 rounded-control border bg-surface text-fg ${
              errors?.fullName ? "border-bad bg-bad-bg" : "border-line-strong"
            } focus:border-accent outline-none text-base lg:text-sm font-medium`}
          />
          {errors?.fullName && (
            <p className="text-overline text-bad font-semibold mt-1">{errors.fullName}</p>
          )}
        </div>

        {/* 2. Mobile & Emergency Phone */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-semibold text-fg mb-1">
              Mobile Number <span className="text-bad">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-3 tabular-nums text-secondary">
                +91
              </span>
              <input
                type="tel"
                inputMode="tel"
                data-testid="input-phone"
                value={formData.phone.replace(/^\+91\s*/, "")}
                onChange={(e) =>
                  onChange({ phone: `+91 ${e.target.value.replace(/\D/g, "").slice(0, 10)}` })
                }
                placeholder="98765 43210"
                className={`w-full pl-12 pr-3.5 min-h-11 lg:min-h-10 rounded-control border bg-surface text-fg tabular-nums ${
                  errors?.phone ? "border-bad bg-bad-bg" : "border-line-strong"
                } focus:border-accent outline-none text-base lg:text-sm font-medium`}
              />
            </div>
            {errors?.phone && (
              <p className="text-overline text-bad font-semibold mt-1">{errors.phone}</p>
            )}
            {duplicateStudent && (
              <div className="mt-2 p-2.5 rounded-card bg-warn-bg border border-warn/30 space-y-1.5 text-overline text-warn">
                <p className="font-semibold">
                  Linked to {duplicateStudent.fullName} (
                  <span className="font-mono">{duplicateStudent.studentCode}</span>).
                </p>
                {onToggleSharedFamily && (
                  <label className="flex items-start gap-2 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      data-testid="checkbox-shared-family"
                      checked={Boolean(allowSharedFamilyPhone)}
                      onChange={(e) => onToggleSharedFamily(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-accent"
                    />
                    <span>Allow shared family number</span>
                  </label>
                )}
              </div>
            )}
          </div>

          {!isQuickWalkIn && (
            <div>
              <label className="block font-semibold text-fg mb-1">
                Emergency / Guardian Phone <span className="text-fg-3 font-normal">(Optional)</span>
              </label>
              <div className="relative">
                <ShieldAlert className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-3" />
                <input
                  type="text"
                  inputMode="tel"
                  data-testid="input-emergency-contact"
                  value={formData.emergencyContact}
                  onChange={(e) => onChange({ emergencyContact: e.target.value })}
                  placeholder="+91 98111 22334"
                  className={`w-full pl-10 pr-3.5 min-h-11 lg:min-h-10 rounded-control border bg-surface text-fg tabular-nums ${
                    errors?.emergencyContact ? "border-bad bg-bad-bg" : "border-line-strong"
                  } focus:border-accent outline-none text-base lg:text-sm font-medium`}
                />
              </div>
              {errors?.emergencyContact && (
                <p className="text-overline text-bad font-semibold mt-1">
                  {errors.emergencyContact}
                </p>
              )}
            </div>
          )}
        </div>

        {!isQuickWalkIn && (
          <>
            {/* 3. Academic Goal & Optional Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-fg mb-1">
                  Target Exam / Goal <span className="text-bad">*</span>
                </label>
                <SelectDropdown
                  fullWidth
                  data-testid="select-academic-goal"
                  aria-label="Target Exam"
                  value={formData.academicGoal || "UPSC_CIVIL_SERVICES"}
                  onChange={(e) => onChange({ academicGoal: e.target.value })}
                >
                  {ACADEMIC_GOALS.map((goal) => (
                    <option key={goal.value} value={goal.value}>
                      {goal.label}
                    </option>
                  ))}
                </SelectDropdown>
              </div>

              <div>
                <label className="block font-semibold text-fg mb-1">
                  Email <span className="text-fg-3 font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-3" />
                  <input
                    type="email"
                    inputMode="email"
                    data-testid="input-email"
                    value={formData.email}
                    onChange={(e) => onChange({ email: e.target.value })}
                    placeholder="student@example.com"
                    className={`w-full pl-10 pr-3.5 min-h-11 lg:min-h-10 rounded-control border bg-surface text-fg ${
                      errors?.email ? "border-bad bg-bad-bg" : "border-line-strong"
                    } focus:border-accent outline-none text-base lg:text-sm font-medium`}
                  />
                </div>
                {errors?.email && (
                  <p className="text-overline text-bad font-semibold mt-1">{errors.email}</p>
                )}
              </div>
            </div>

            {/* 4. Compact Optional KYC & Personal Details Disclosure */}
            <div className="pt-2 border-t border-line">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-expanded={isExpanded}
                onClick={() => setOptionalOpen((prev) => !prev)}
                className="w-full !px-1 !py-2 !justify-between !border-0 !text-fg hover:!bg-transparent"
              >
                <span className="flex items-center gap-2 text-caption font-semibold text-fg-2">
                  <span>KYC document, DOB, address &amp; notes</span>
                  {filledOptionalCount > 0 && (
                    <span className="px-2 py-0.5 rounded-pill bg-accent-soft text-accent text-overline font-semibold tabular-nums">
                      {filledOptionalCount} added
                    </span>
                  )}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-fg-3 transition-transform duration-150 ${
                    isExpanded ? "rotate-180 text-accent" : ""
                  }`}
                />
              </Button>

              {isExpanded && (
                <div className="pt-3 space-y-4">
                  {/* KYC Type, Number & ID Proof Document */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-fg mb-1">
                        KYC Document Type
                      </label>
                      <SelectDropdown
                        fullWidth
                        data-testid="select-kyc-type"
                        aria-label="KYC Document Type"
                        value={formData.kycType}
                        onChange={(e) => onChange({ kycType: e.target.value })}
                      >
                        <option value="Aadhaar Card">Aadhaar Card (UIDAI)</option>
                        <option value="PAN Card">PAN Card (Income Tax Dept)</option>
                        <option value="Voter ID">Voter ID Card (ECI)</option>
                        <option value="College ID">College / University ID</option>
                        <option value="Passport">Passport</option>
                      </SelectDropdown>
                    </div>

                    <div>
                      <label className="block font-semibold text-fg mb-1">
                        Document Number <span className="text-fg-3 font-normal">(Optional)</span>
                      </label>
                      <input
                        type="text"
                        data-testid="input-kyc-number"
                        value={formData.kycDocNumber || ""}
                        onChange={(e) => onChange({ kycDocNumber: e.target.value })}
                        placeholder="e.g. XXXX-4921"
                        className="w-full px-3.5 min-h-11 lg:min-h-10 rounded-control border border-line-strong bg-surface text-fg focus:border-accent outline-none text-base lg:text-sm font-mono font-medium"
                      />
                    </div>
                  </div>

                  <DriveMediaInput
                    id="admissions-kyc-doc-url"
                    layout="minimal"
                    label="ID Proof Document"
                    optionalTag="(Optional)"
                    value={formData.kycDocUrl || ""}
                    onChange={(next) => onChange({ kycDocUrl: next || undefined })}
                    acceptLocalFile
                    allowPdfLocalFile
                    previewShape="square"
                  />

                  {/* Date of Birth, Gender & Address */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block font-semibold text-fg mb-1">
                        Date of Birth <span className="text-fg-3 font-normal">(Optional)</span>
                      </label>
                      <div className="relative">
                        <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-3" />
                        <input
                          type="date"
                          data-testid="input-dob"
                          value={formData.dateOfBirth || ""}
                          onChange={(e) => onChange({ dateOfBirth: e.target.value })}
                          className="w-full pl-10 pr-3.5 min-h-11 lg:min-h-10 rounded-control border border-line-strong focus:border-accent outline-none text-base lg:text-sm font-medium bg-surface text-fg"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-fg mb-1">
                        Gender <span className="text-fg-3 font-normal">(Optional)</span>
                      </label>
                      <SelectDropdown
                        fullWidth
                        data-testid="select-gender"
                        aria-label="Gender"
                        value={formData.gender || ""}
                        onChange={(e) => onChange({ gender: e.target.value })}
                      >
                        <option value="">Prefer not to say</option>
                        <option value="MALE">Male</option>
                        <option value="FEMALE">Female</option>
                        <option value="OTHER">Other</option>
                      </SelectDropdown>
                    </div>

                    <div>
                      <label className="block font-semibold text-fg mb-1">
                        Address <span className="text-fg-3 font-normal">(Optional)</span>
                      </label>
                      <input
                        type="text"
                        data-testid="input-address"
                        value={formData.address || ""}
                        onChange={(e) => onChange({ address: e.target.value })}
                        placeholder="e.g. Sadashiv Peth, Pune"
                        className="w-full px-3.5 min-h-11 lg:min-h-10 rounded-control border border-line-strong bg-surface text-fg focus:border-accent outline-none text-base lg:text-sm font-medium"
                      />
                    </div>
                  </div>

                  {/* Minor Guardian Consent Gate (MEM-06, DPDP 2025) */}
                  {isMinorFromDob(formData.dateOfBirth) && (
                    <div className="p-3.5 rounded-card bg-warn-bg border border-warn/30 space-y-3">
                      <div className="flex items-center gap-2 text-warn font-semibold text-caption">
                        <ShieldAlert className="w-4 h-4 text-warn shrink-0" />
                        <span>Under-18 Minor — Guardian Consent Required (DPDP)</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold text-warn mb-1">
                            Parent / Guardian Name <span className="text-bad">*</span>
                          </label>
                          <input
                            type="text"
                            data-testid="input-guardian-name"
                            value={formData.guardianName || ""}
                            onChange={(e) => onChange({ guardianName: e.target.value })}
                            placeholder="Parent full name"
                            className="w-full px-3 min-h-11 lg:min-h-10 rounded-control border border-warn/40 bg-surface text-fg text-base lg:text-sm font-medium outline-none focus:border-accent"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-warn mb-1">
                            Guardian Mobile <span className="text-bad">*</span>
                          </label>
                          <input
                            type="tel"
                            inputMode="tel"
                            data-testid="input-guardian-phone"
                            value={formData.guardianPhone || ""}
                            onChange={(e) =>
                              onChange({
                                guardianPhone: e.target.value.replace(/\D/g, "").slice(0, 10),
                              })
                            }
                            placeholder="9876543210"
                            className="w-full px-3 min-h-11 lg:min-h-10 rounded-control border border-warn/40 bg-surface text-fg text-base lg:text-sm tabular-nums font-medium outline-none focus:border-accent"
                          />
                        </div>
                      </div>
                      <label className="flex items-start gap-2.5 cursor-pointer text-caption text-warn font-medium">
                        <input
                          type="checkbox"
                          data-testid="checkbox-guardian-consent"
                          checked={Boolean(formData.guardianConsentGiven)}
                          onChange={(e) => onChange({ guardianConsentGiven: e.target.checked })}
                          className="mt-0.5 w-4 h-4 accent-accent"
                        />
                        <span>
                          Guardian verified &amp; consented to enrollment and privacy notice (
                          {CURRENT_PRIVACY_NOTICE_VERSION}).
                        </span>
                      </label>
                      {errors?.guardian && (
                        <p className="text-overline text-bad font-semibold">{errors.guardian}</p>
                      )}
                    </div>
                  )}

                  {/* Optional Staff Notes */}
                  <div>
                    <label className="block font-semibold text-fg mb-1">
                      Staff Notes <span className="text-fg-3 font-normal">(Optional)</span>
                    </label>
                    <textarea
                      rows={2}
                      data-testid="input-notes"
                      value={formData.notes || ""}
                      onChange={(e) => onChange({ notes: e.target.value })}
                      placeholder="Optional seat preference or remark"
                      className="w-full px-3.5 py-2.5 rounded-control border border-line-strong bg-surface text-fg focus:border-accent outline-none text-base lg:text-sm"
                    />
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* 5. Privacy Notice Acceptance (clean inline row) */}
        <div className="pt-2 border-t border-line">
          <label className="flex items-start gap-2.5 py-1 cursor-pointer text-caption text-fg-2">
            <input
              type="checkbox"
              data-testid="checkbox-privacy-notice"
              checked={formData.privacyNoticeAccepted ?? true}
              onChange={(e) => onChange({ privacyNoticeAccepted: e.target.checked })}
              className="mt-0.5 w-4 h-4 accent-accent"
            />
            <span>
              Member accepts Library Rules &amp; Privacy Notice (
              <span className="font-mono">{CURRENT_PRIVACY_NOTICE_VERSION}</span>).
            </span>
          </label>
          {errors?.privacyNotice && (
            <p className="text-overline text-bad font-semibold mt-1">{errors.privacyNotice}</p>
          )}
        </div>
      </div>
    </div>
  );
}
