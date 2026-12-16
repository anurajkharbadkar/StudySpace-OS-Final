"use client";

import React from "react";
import { User, Mail, ShieldAlert, Calendar } from "lucide-react";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { Button } from "@/components/ui/Button";
import { isMinorFromDob, CURRENT_PRIVACY_NOTICE_VERSION } from "@/lib/domain/dpdp";

export interface StudentKYCData {
  fullName: string;
  phone: string;
  email: string;
  kycType: string;
  kycDocNumber?: string;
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
}: Step1StudentKYCProps) {
  const [photoError, setPhotoError] = React.useState<string | null>(null);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setPhotoError("Only PNG, JPEG, or WebP images are supported.");
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      setPhotoError("Photo must be under 1.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onChange({ avatarUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };
  return (
    <div className="space-y-5 animate-in fade-in" data-testid="admissions-step-1">
      <div className="border-b border-line pb-3">
        <h2 className="text-section font-semibold text-fg flex items-center gap-2">
          <User className="w-5 h-5 text-brand" />
          Student Contact, KYC &amp; Academic Target
        </h2>
        <p className="text-secondary text-fg-2 mt-0.5">
          Step 1: Enter identity KYC verification and emergency guardian credentials.
        </p>
      </div>

      <div className="space-y-4 text-secondary">
        {/* Full Name */}
        <div>
          <label className="block font-semibold text-fg mb-1">
            Student Full Name <span className="text-bad">*</span>
          </label>
          <div className="relative">
            <input
              type="text"
              data-testid="input-fullname"
              value={formData.fullName}
              onChange={(e) => onChange({ fullName: e.target.value })}
              placeholder="e.g. Arjun Kumar"
              className={`w-full px-3.5 min-h-11 lg:min-h-10 rounded-control border bg-surface text-fg ${
                errors?.fullName ? "border-bad bg-bad-tint" : "border-line-strong"
              } focus:border-accent outline-none text-base lg:text-sm font-medium`}
            />
          </div>
          {errors?.fullName && (
            <p className="text-overline text-bad font-semibold mt-1">{errors.fullName}</p>
          )}
        </div>

        {/* Phone & Email */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-semibold text-fg mb-1">
              Mobile Number (10 Digits) <span className="text-bad">*</span>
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
                onChange={(e) => onChange({ phone: `+91 ${e.target.value.replace(/\D/g, "").slice(0, 10)}` })}
                placeholder="98765 43210"
                className={`w-full pl-12 pr-3.5 min-h-11 lg:min-h-10 rounded-control border bg-surface text-fg tabular-nums ${
                  errors?.phone ? "border-bad bg-bad-tint" : "border-line-strong"
                } focus:border-accent outline-none text-base lg:text-sm font-medium`}
              />
            </div>
            {errors?.phone && (
              <p className="text-overline text-bad font-semibold mt-1">{errors.phone}</p>
            )}
            {duplicateStudent && (
              <div className="mt-2 p-2.5 rounded-container bg-warn-tint border border-warn/30 space-y-1.5 text-overline text-warn">
                <p className="font-semibold">
                  Mobile already linked to {duplicateStudent.fullName} (<span className="font-mono">{duplicateStudent.studentCode}</span>).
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
                    <span>Confirm shared family number (allow sibling/parent number)</span>
                  </label>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="block font-semibold text-fg mb-1">
              Email Address <span className="text-fg-3 font-normal">(Optional)</span>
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
                  errors?.email ? "border-bad bg-bad-tint" : "border-line-strong"
                } focus:border-accent outline-none text-base lg:text-sm font-medium`}
              />
            </div>
            {errors?.email && (
              <p className="text-overline text-bad font-semibold mt-1">{errors.email}</p>
            )}
          </div>
        </div>

        {/* KYC Document Type and Masked Number */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-semibold text-fg mb-1">
              KYC Document Verification
            </label>
            <SelectDropdown
              fullWidth
              data-testid="select-kyc-type"
              aria-label="KYC Document Verification"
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
              Document ID / Number <span className="text-fg-3 font-normal">(Optional)</span>
            </label>
            <input
              type="text"
              data-testid="input-kyc-number"
              value={formData.kycDocNumber || ""}
              onChange={(e) => onChange({ kycDocNumber: e.target.value })}
              placeholder="e.g. XXXX-4921 or ABCDE1234F"
              className="w-full px-3.5 min-h-11 lg:min-h-10 rounded-control border border-line-strong bg-surface text-fg focus:border-accent outline-none text-base lg:text-sm font-mono font-medium"
            />
          </div>
        </div>

        {/* Emergency Guardian Contact */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-semibold text-fg mb-1">
              Emergency Contact / Guardian Phone <span className="text-bad">*</span>
            </label>
            <div className="relative">
              <ShieldAlert className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-3" />
              <input
                type="text"
                inputMode="tel"
                data-testid="input-emergency-contact"
                value={formData.emergencyContact}
                onChange={(e) => onChange({ emergencyContact: e.target.value })}
                placeholder="+91 98111 22334 (Father/Mother)"
                className={`w-full pl-10 pr-3.5 min-h-11 lg:min-h-10 rounded-control border bg-surface text-fg tabular-nums ${
                  errors?.emergencyContact ? "border-bad bg-bad-tint" : "border-line-strong"
                } focus:border-accent outline-none text-base lg:text-sm font-medium`}
              />
            </div>
            {errors?.emergencyContact && (
              <p className="text-overline text-bad font-semibold mt-1">{errors.emergencyContact}</p>
            )}
          </div>

          {/* Academic Goal Dropdown */}
          <div>
            <label className="block font-semibold text-fg mb-1">
              Academic Goal / Target Exam <span className="text-bad">*</span>
            </label>
            <SelectDropdown
              fullWidth
              data-testid="select-academic-goal"
              aria-label="Academic Goal / Target Exam"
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
        </div>

        {/* Date of Birth, Gender & Address (MEM-04, MEM-06) */}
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
              Local / Home Address <span className="text-fg-3 font-normal">(Optional)</span>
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

        {/* Optional Member Photo (MEM-04) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <div>
            <label className="block font-semibold text-fg mb-1">
              Member Photo <span className="text-fg-3 font-normal">(Optional, PNG/JPG/WebP)</span>
            </label>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handlePhotoUpload}
              className="block w-full text-secondary text-fg-2 file:mr-3 file:py-2 file:px-3 file:rounded-control file:border-0 file:bg-sunken file:text-fg file:font-semibold cursor-pointer"
            />
            {photoError && <p className="text-overline text-bad mt-1">{photoError}</p>}
          </div>
          {formData.avatarUrl && (
            <div className="flex items-center gap-3">
              <img
                src={formData.avatarUrl}
                alt="Member preview"
                className="w-11 h-11 rounded-full object-cover border border-line"
              />
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => onChange({ avatarUrl: undefined })}
                className="text-bad hover:text-bad"
              >
                Remove photo
              </Button>
            </div>
          )}
        </div>

        {/* Minor Guardian Consent Gate (MEM-06, DPDP 2025) */}
        {isMinorFromDob(formData.dateOfBirth) && (
          <div className="p-4 rounded-container bg-warn-tint border border-warn/30 space-y-3">
            <div className="flex items-center gap-2 text-warn font-semibold text-secondary">
              <ShieldAlert className="w-4 h-4 text-warn shrink-0" />
              <span>Under-18 Minor Detected — Guardian Consent Required (DPDP)</span>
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
                  Guardian Mobile (10 Digits) <span className="text-bad">*</span>
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  data-testid="input-guardian-phone"
                  value={formData.guardianPhone || ""}
                  onChange={(e) => onChange({ guardianPhone: e.target.value.replace(/\D/g, "").slice(0, 10) })}
                  placeholder="9876543210"
                  className="w-full px-3 min-h-11 lg:min-h-10 rounded-control border border-warn/40 bg-surface text-fg text-base lg:text-sm tabular-nums font-medium outline-none focus:border-accent"
                />
              </div>
            </div>
            <label className="flex items-start gap-2.5 cursor-pointer text-secondary text-warn font-medium">
              <input
                type="checkbox"
                data-testid="checkbox-guardian-consent"
                checked={Boolean(formData.guardianConsentGiven)}
                onChange={(e) => onChange({ guardianConsentGiven: e.target.checked })}
                className="mt-0.5 w-4 h-4 accent-accent"
              />
              <span>
                Guardian verified &amp; consented to admission, attendance logs, and privacy notice ({CURRENT_PRIVACY_NOTICE_VERSION}).
              </span>
            </label>
            {errors?.guardian && (
              <p className="text-overline text-bad font-semibold">{errors.guardian}</p>
            )}
          </div>
        )}

        {/* Privacy Notice & Rules Acceptance (MEM-07) */}
        <div>
          <label className="flex items-start gap-2.5 p-3 rounded-container bg-sunken border border-line cursor-pointer text-secondary text-fg-2">
            <input
              type="checkbox"
              data-testid="checkbox-privacy-notice"
              checked={formData.privacyNoticeAccepted ?? true}
              onChange={(e) => onChange({ privacyNoticeAccepted: e.target.checked })}
              className="mt-0.5 w-4 h-4 accent-accent"
            />
            <span>
              Member accepts Library Rules &amp; Privacy Notice (<span className="font-mono">{CURRENT_PRIVACY_NOTICE_VERSION}</span>).
            </span>
          </label>
          {errors?.privacyNotice && (
            <p className="text-overline text-bad font-semibold mt-1">{errors.privacyNotice}</p>
          )}
        </div>

        {/* Optional Notes */}
        <div>
          <label className="block font-semibold text-fg mb-1">
            Internal Staff Notes / Student Preferences
          </label>
          <textarea
            rows={2}
            data-testid="input-notes"
            value={formData.notes || ""}
            onChange={(e) => onChange({ notes: e.target.value })}
            placeholder="e.g. UPSC Aspirant with History optional. Prefers quiet corner station near electrical socket."
            className="w-full px-3.5 py-2.5 rounded-control border border-line-strong bg-surface text-fg focus:border-accent outline-none text-base lg:text-sm"
          />
        </div>
      </div>
    </div>
  );
}
