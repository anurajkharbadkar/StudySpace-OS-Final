"use client";

import React, { useId, useRef, useState } from "react";
import {
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  extractGoogleDriveFileId,
  normalizePublicImageUrl,
} from "@/lib/domain/public-branch-catalog";

interface DriveMediaInputProps {
  id?: string;
  label?: string;
  optionalTag?: string;
  value: string;
  onChange: (nextUrl: string) => void;
  placeholder?: string;
  disabled?: boolean;
  acceptLocalFile?: boolean;
  allowPdfLocalFile?: boolean;
  previewShape?: "circle" | "square" | "banner" | "none";
  driveButtonLabel?: string;
  helperText?: string;
  compact?: boolean;
}

const GOOGLE_DRIVE_URL = "https://drive.google.com/drive/my-drive";

export function DriveMediaInput({
  id,
  label,
  optionalTag,
  value,
  onChange,
  placeholder = "https://drive.google.com/file/d/.../view or direct HTTPS link",
  disabled = false,
  acceptLocalFile = false,
  allowPdfLocalFile = false,
  previewShape = "none",
  driveButtonLabel = "Upload via Drive",
  helperText,
  compact = false,
}: DriveMediaInputProps) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [failedPreviewUrl, setFailedPreviewUrl] = useState<string | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [driveTipOpen, setDriveTipOpen] = useState(false);

  const isDataUrl = value.startsWith("data:");
  const isPdfDataUrl = value.startsWith("data:application/pdf");
  const normalizedUrl = isDataUrl
    ? value
    : normalizePublicImageUrl(value);
  const driveId = !isDataUrl ? extractGoogleDriveFileId(value) : null;
  const driveViewUrl = driveId
    ? `https://drive.google.com/file/d/${driveId}/view`
    : normalizedUrl && !isDataUrl
    ? normalizedUrl
    : null;

  const handleUploadViaDrive = () => {
    setInlineError(null);
    setDriveTipOpen(true);
    if (typeof window !== "undefined") {
      window.open(GOOGLE_DRIVE_URL, "_blank", "noopener,noreferrer");
    }
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  const handleBlur = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setInlineError(null);
      if (value) onChange("");
      return;
    }
    if (trimmed.startsWith("data:")) {
      setInlineError(null);
      return;
    }
    const normalized = normalizePublicImageUrl(trimmed);
    if (!normalized) {
      setInlineError(
        "Paste a Google Drive file share link (not a folder) or direct HTTPS image link."
      );
      return;
    }
    setInlineError(null);
    setFailedPreviewUrl(null);
    if (normalized !== value) {
      onChange(normalized);
    }
  };

  const handleLocalFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInlineError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = allowPdfLocalFile
      ? ["image/png", "image/jpeg", "image/webp", "application/pdf"]
      : ["image/png", "image/jpeg", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      setInlineError(
        allowPdfLocalFile
          ? "Only PNG, JPEG, WebP, or PDF files are supported."
          : "Only PNG, JPEG, or WebP images are supported."
      );
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      setInlineError("File must be under 1.5 MB (or attach larger files via Google Drive).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setFailedPreviewUrl(null);
        onChange(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const showPreview =
    previewShape !== "none" && Boolean(normalizedUrl);
  const previewBroken =
    Boolean(normalizedUrl) && failedPreviewUrl === normalizedUrl;

  return (
    <div className="space-y-1.5 text-caption">
      {(label || value) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {label ? (
            <label
              htmlFor={inputId}
              className="font-semibold text-fg-2"
            >
              {label}
              {optionalTag && (
                <span className="ml-1 font-normal text-fg-3">{optionalTag}</span>
              )}
            </label>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-1.5">
            {driveViewUrl && (
              <a
                href={driveViewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-tag text-overline font-medium text-accent hover:underline"
              >
                <span>Open link</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {value && !disabled && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onChange("");
                  setInlineError(null);
                  setFailedPreviewUrl(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
                className="!min-h-8 !px-2 text-fg-3 hover:text-bad"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        {showPreview && (
          <div
            className={`shrink-0 border border-line bg-sunken overflow-hidden flex items-center justify-center ${
              previewShape === "circle"
                ? "w-10 h-10 rounded-full"
                : previewShape === "banner"
                ? "w-16 h-10 rounded-control"
                : "w-10 h-10 rounded-control"
            }`}
          >
            {isPdfDataUrl ? (
              <FileText className="w-4 h-4 text-accent" />
            ) : normalizedUrl && !previewBroken ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={normalizedUrl}
                alt={label ? `${label} preview` : "Uploaded media preview"}
                referrerPolicy="no-referrer"
                onError={() => setFailedPreviewUrl(normalizedUrl)}
                className="w-full h-full object-cover"
              />
            ) : (
              <ImageIcon className="w-4 h-4 text-fg-3" />
            )}
          </div>
        )}

        <input
          ref={inputRef}
          id={inputId}
          type="url"
          value={isDataUrl ? "" : value}
          disabled={disabled}
          onChange={(e) => {
            setInlineError(null);
            setFailedPreviewUrl(null);
            onChange(e.target.value);
          }}
          onBlur={(e) => handleBlur(e.target.value)}
          placeholder={
            isDataUrl
              ? "Local image attached (paste Drive link to replace)"
              : placeholder
          }
          className={`flex-1 min-w-0 ${
            compact ? "min-h-10" : "min-h-11 lg:min-h-10"
          } px-3 py-2 rounded-control border border-line-strong bg-surface font-mono text-base lg:text-sm text-fg focus:outline-none focus:border-accent disabled:opacity-60`}
        />

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={handleUploadViaDrive}
            className="w-full sm:w-auto !min-h-11 lg:!min-h-10 !px-3"
          >
            <ExternalLink className="w-3.5 h-3.5 text-accent" />
            <span>{driveButtonLabel}</span>
          </Button>

          {acceptLocalFile && !disabled && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept={
                  allowPdfLocalFile
                    ? "image/png,image/jpeg,image/webp,application/pdf"
                    : "image/png,image/jpeg,image/webp"
                }
                onChange={handleLocalFileChange}
                className="hidden"
                aria-label={label ? `Choose local file for ${label}` : "Choose local file"}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="!min-h-11 lg:!min-h-10 !px-3 border border-line"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>File</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {driveTipOpen && (
        <p className="text-overline text-fg-2 bg-sunken border border-line rounded-control px-2.5 py-1.5">
          Upload or select the file in Google Drive, set sharing to{" "}
          <strong className="font-semibold text-fg">Anyone with the link (Viewer)</strong>, and paste the link above.
        </p>
      )}

      {inlineError && (
        <p className="text-overline text-bad font-medium">{inlineError}</p>
      )}

      {previewBroken && (
        <p className="text-overline text-warn">
          Preview could not load. Set Google Drive link sharing to Anyone with the link (Viewer).
        </p>
      )}

      {helperText && !inlineError && !previewBroken && (
        <p className="text-overline text-fg-3">{helperText}</p>
      )}
    </div>
  );
}
