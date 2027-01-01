"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Camera,
  Check,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
  Trash2,
  Upload,
  User,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  extractGoogleDriveFileId,
  normalizePublicImageUrl,
} from "@/lib/domain/public-branch-catalog";
import { optimizeUploadedMediaToDataUrl } from "@/lib/media/image-optimizer";

export interface DriveMediaDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  value: string;
  onApply: (nextUrl: string) => void;
  placeholder?: string;
  acceptLocalFile?: boolean;
  allowPdfLocalFile?: boolean;
  previewShape?: "circle" | "square" | "banner" | "none";
  driveButtonLabel?: string;
  inputId?: string;
}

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
  layout?: "row" | "profile" | "minimal";
}

const GOOGLE_DRIVE_URL = "https://drive.google.com/drive/my-drive";

/**
 * Validates size/type for a user-selected local image (or PDF) and optimizes images
 * to resized WebP data URLs before persisting.
 */
function readValidatedLocalMediaFile(
  file: File,
  allowPdfLocalFile: boolean,
  onSuccess: (dataUrl: string) => void,
  onError: (message: string) => void,
  maxDimension = 1280
) {
  const allowedTypes = allowPdfLocalFile
    ? ["image/png", "image/jpeg", "image/webp", "application/pdf"]
    : ["image/png", "image/jpeg", "image/webp"];
  if (!allowedTypes.includes(file.type)) {
    onError(
      allowPdfLocalFile
        ? "Only PNG, JPEG, WebP, or PDF files are supported."
        : "Only PNG, JPEG, or WebP images are supported."
    );
    return;
  }
  if (file.size > 1.5 * 1024 * 1024) {
    onError(
      "File must be under 1.5 MB (or attach larger files via Google Drive)."
    );
    return;
  }
  void optimizeUploadedMediaToDataUrl(file, { maxDimension })
    .then((dataUrl) => onSuccess(dataUrl))
    .catch(() => onError("Failed to process selected file."));
}

/**
 * Shared portaled modal/bottom-sheet dialog for attaching or updating a Google Drive
 * link, direct HTTPS image URL, or optional local file.
 */
export function DriveMediaDialog({
  open,
  onClose,
  title,
  value,
  onApply,
  placeholder = "https://drive.google.com/file/d/.../view or direct HTTPS link",
  acceptLocalFile = false,
  allowPdfLocalFile = false,
  previewShape = "none",
  driveButtonLabel = "Upload via Drive",
  inputId: explicitInputId,
}: DriveMediaDialogProps) {
  const fallbackId = useId();
  const inputId = explicitInputId || `${fallbackId}-dialog-url`;
  const dialogInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [draftUrl, setDraftUrl] = useState(value);
  const [failedPreviewUrl, setFailedPreviewUrl] = useState<string | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [driveTipOpen, setDriveTipOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraftUrl(value);
    setInlineError(null);
    setFailedPreviewUrl(null);
    setDriveTipOpen(false);

    const focusTimer = requestAnimationFrame(() => {
      dialogInputRef.current?.focus();
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      cancelAnimationFrame(focusTimer);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open, value, onClose]);

  if (!open || typeof document === "undefined") {
    return null;
  }

  const draftIsDataUrl = draftUrl.startsWith("data:");
  const draftIsPdfDataUrl = draftUrl.startsWith("data:application/pdf");
  const draftNormalizedUrl = draftIsDataUrl
    ? draftUrl
    : normalizePublicImageUrl(draftUrl);
  const draftDriveId = !draftIsDataUrl
    ? extractGoogleDriveFileId(draftUrl)
    : null;
  const draftViewUrl = draftDriveId
    ? `https://drive.google.com/file/d/${draftDriveId}/view`
    : draftNormalizedUrl && !draftIsDataUrl
    ? draftNormalizedUrl
    : null;
  const draftPreviewBroken =
    Boolean(draftNormalizedUrl) && failedPreviewUrl === draftNormalizedUrl;

  const handleUploadViaDrive = () => {
    setInlineError(null);
    setDriveTipOpen(true);
    if (typeof window !== "undefined") {
      window.open(GOOGLE_DRIVE_URL, "_blank", "noopener,noreferrer");
    }
    requestAnimationFrame(() => {
      dialogInputRef.current?.focus();
    });
  };

  const handleApplyDraft = () => {
    const trimmed = draftUrl.trim();
    if (!trimmed) {
      setInlineError(null);
      onApply("");
      onClose();
      return;
    }
    if (trimmed.startsWith("data:")) {
      setInlineError(null);
      onApply(trimmed);
      onClose();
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
    onApply(normalized);
    onClose();
  };

  const handleLocalFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInlineError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const maxEdge = previewShape === "circle" || previewShape === "square" ? 512 : 1280;
    readValidatedLocalMediaFile(
      file,
      allowPdfLocalFile,
      (dataUrl) => {
        setFailedPreviewUrl(null);
        setDraftUrl(dataUrl);
      },
      (msg) => setInlineError(msg),
      maxEdge
    );
  };

  const handleRemove = () => {
    setDraftUrl("");
    setInlineError(null);
    setFailedPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    onApply("");
    onClose();
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-night/50 backdrop-blur-xs p-0 sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[460px] bg-surface text-ink rounded-t-sheet sm:rounded-card border-t sm:border border-line shadow-lift max-h-[88dvh] flex flex-col overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-line flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-sans text-row font-semibold text-fg truncate">
              {title}
            </h3>
            <p className="text-caption text-fg-3 mt-0.5">
              {acceptLocalFile
                ? "Paste a Google Drive link, HTTPS URL, or choose a file."
                : "Paste a Google Drive share link or direct HTTPS image URL."}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close"
            onClick={onClose}
            className="-mt-1 -mr-1.5 shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </Button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          {previewShape !== "none" && (
            <div className="flex items-center justify-between gap-3 rounded-control border border-line bg-sunken/60 p-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`shrink-0 border border-line bg-surface overflow-hidden flex items-center justify-center text-fg-3 ${
                    previewShape === "circle"
                      ? "w-14 h-14 rounded-full"
                      : previewShape === "banner"
                      ? "w-24 h-14 rounded-tag"
                      : "w-14 h-14 rounded-tag"
                  }`}
                >
                  {draftIsPdfDataUrl ? (
                    <FileText className="w-5 h-5 text-accent" strokeWidth={1.75} />
                  ) : draftNormalizedUrl && !draftPreviewBroken ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={draftNormalizedUrl}
                      alt={`${title} preview`}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedPreviewUrl(draftNormalizedUrl)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-5 h-5" strokeWidth={1.75} />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-caption font-medium text-fg">
                    {draftNormalizedUrl
                      ? draftPreviewBroken
                        ? "Preview unavailable"
                        : "Ready to save"
                      : "No preview yet"}
                  </p>
                  {draftPreviewBroken ? (
                    <p className="text-overline text-warn">
                      Set Google Drive link to Anyone with the link (Viewer).
                    </p>
                  ) : (
                    <p className="text-overline text-fg-3 truncate">
                      {draftDriveId
                        ? "Google Drive image"
                        : draftIsDataUrl
                        ? "Local file"
                        : draftNormalizedUrl
                        ? "Direct HTTPS link"
                        : "Preview updates automatically"}
                    </p>
                  )}
                </div>
              </div>

              {draftViewUrl && (
                <a
                  href={draftViewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-tag text-overline font-medium text-accent hover:underline shrink-0"
                >
                  <span>Open</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor={inputId}
              className="block text-caption font-medium text-fg-2"
            >
              Image or file link
            </label>
            <div className="relative">
              <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-3 pointer-events-none" />
              <input
                ref={dialogInputRef}
                id={inputId}
                type="url"
                value={draftIsDataUrl ? "" : draftUrl}
                onChange={(e) => {
                  setInlineError(null);
                  setFailedPreviewUrl(null);
                  setDraftUrl(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleApplyDraft();
                  }
                }}
                placeholder={
                  draftIsDataUrl
                    ? "Local file attached (paste link to replace)"
                    : placeholder
                }
                className="w-full min-h-11 lg:min-h-10 pl-9 pr-3 py-2 rounded-control border border-line-strong bg-surface font-mono text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
              />
            </div>
            {inlineError && (
              <p className="text-overline text-bad font-medium">{inlineError}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleUploadViaDrive}
              className="flex-1 min-w-[160px]"
            >
              <ExternalLink className="w-3.5 h-3.5 text-accent" />
              <span>{driveButtonLabel}</span>
            </Button>

            {acceptLocalFile && (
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
                  aria-label={`Choose local file for ${title}`}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choose file</span>
                </Button>
              </>
            )}
          </div>

          {driveTipOpen && (
            <p className="text-overline text-fg-2 bg-sunken border border-line rounded-control px-3 py-2">
              Upload or select the file in Google Drive, set sharing to{" "}
              <strong className="font-semibold text-fg">
                Anyone with the link (Viewer)
              </strong>
              , then paste the link above.
            </p>
          )}
        </div>

        <div className="px-4 sm:px-5 py-3 border-t border-line bg-surface flex items-center justify-between gap-2">
          {value || draftUrl ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleRemove}
              className="!text-bad"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </Button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleApplyDraft}
            >
              Done
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * Compact media field that displays a quiet preview + camera/upload trigger upfront
 * and opens a modal dialog for pasting Google Drive / HTTPS links or picking local files.
 */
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
  layout = "row",
}: DriveMediaInputProps) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const profileFileInputRef = useRef<HTMLInputElement | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [failedPreviewUrl, setFailedPreviewUrl] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const isDataUrl = value.startsWith("data:");
  const isPdfDataUrl = value.startsWith("data:application/pdf");
  const normalizedUrl = isDataUrl ? value : normalizePublicImageUrl(value);
  const driveId = !isDataUrl ? extractGoogleDriveFileId(value) : null;

  const cleanDialogTitle =
    label?.replace(/\s*\([^)]*\)\s*/g, "").trim() ||
    (allowPdfLocalFile ? "Attach Document" : "Upload Image");

  const previewBroken =
    Boolean(normalizedUrl) && failedPreviewUrl === normalizedUrl;

  const hasAttachedMedia = Boolean(normalizedUrl);
  const statusHeadline = hasAttachedMedia
    ? isPdfDataUrl
      ? "Document attached"
      : allowPdfLocalFile
      ? "File attached"
      : "Image uploaded"
    : allowPdfLocalFile
    ? "No document attached"
    : "No image uploaded";

  const statusMeta = hasAttachedMedia
    ? driveId
      ? "Linked via Google Drive"
      : isDataUrl
      ? "Attached from device"
      : "Linked via HTTPS URL"
    : acceptLocalFile
    ? "Google Drive link or local file"
    : "Google Drive or HTTPS image link";

  const thumbClass =
    previewShape === "circle"
      ? "w-10 h-10 rounded-full"
      : previewShape === "banner"
      ? "w-14 h-9 rounded-tag"
      : "w-10 h-10 rounded-tag";

  const handleProfileFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setLocalError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const maxEdge = previewShape === "circle" || previewShape === "square" ? 512 : 1280;
    readValidatedLocalMediaFile(
      file,
      allowPdfLocalFile,
      (dataUrl) => {
        setFailedPreviewUrl(null);
        onChange(dataUrl);
      },
      (msg) => setLocalError(msg),
      maxEdge
    );
  };

  const handleClearMedia = () => {
    setLocalError(null);
    setFailedPreviewUrl(null);
    if (profileFileInputRef.current) {
      profileFileInputRef.current.value = "";
    }
    onChange("");
  };

  if (layout === "profile" || layout === "minimal") {
    const isCircle = previewShape === "circle";
    const minimalThumbClass = isCircle
      ? "w-16 h-16 rounded-full"
      : previewShape === "banner"
      ? "w-20 h-14 rounded-tag"
      : "w-14 h-14 rounded-tag";
    const chooseLabel = allowPdfLocalFile
      ? hasAttachedMedia
        ? "Change File"
        : "Choose File"
      : hasAttachedMedia
      ? "Change Image"
      : "Choose Image";

    return (
      <div className="space-y-1.5 text-caption">
        <div className="rounded-control border border-line bg-surface p-3.5 sm:p-4 flex items-center gap-4">
          <div className="relative shrink-0">
            <div
              className={`${minimalThumbClass} border border-line bg-accent-soft/55 overflow-hidden flex items-center justify-center`}
            >
              {isPdfDataUrl ? (
                <div className="flex flex-col items-center justify-center text-accent">
                  <FileText className="w-5 h-5" strokeWidth={1.75} />
                  <span className="text-overline font-semibold leading-none mt-0.5">
                    PDF
                  </span>
                </div>
              ) : normalizedUrl && !previewBroken ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={normalizedUrl}
                  alt={label ? `${label} preview` : "Uploaded media preview"}
                  referrerPolicy="no-referrer"
                  onError={() => setFailedPreviewUrl(normalizedUrl)}
                  className="w-full h-full object-cover"
                />
              ) : allowPdfLocalFile ? (
                <FileText className="w-6 h-6 text-accent" strokeWidth={1.6} />
              ) : (
                <User className="w-8 h-8 text-accent" strokeWidth={1.6} />
              )}
            </div>

            {hasAttachedMedia && !disabled && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClearMedia}
                aria-label={
                  allowPdfLocalFile ? "Remove document" : "Remove profile photo"
                }
                data-testid={`${inputId}-remove`}
                className="!absolute -top-1 -right-1 !w-6 !h-6 !min-h-0 !p-0 !rounded-full !border !border-line bg-surface !text-bad hover:!bg-bad-bg shadow-sm"
              >
                <X className="w-3.5 h-3.5" strokeWidth={2.25} />
              </Button>
            )}
          </div>

          <div className="min-w-0 space-y-2">
            <div>
              <label htmlFor={inputId} className="block text-secondary font-semibold text-fg">
                {label || (allowPdfLocalFile ? "ID Proof Document" : "Profile Photo")}
                {optionalTag && (
                  <span className="ml-1 font-normal text-fg-3">{optionalTag}</span>
                )}
              </label>
              {previewBroken && (
                <p className="text-overline text-warn mt-0.5">
                  Preview unavailable. Ensure the link is set to Anyone with the link (Viewer).
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {acceptLocalFile && (
                <input
                  ref={profileFileInputRef}
                  type="file"
                  accept={
                    allowPdfLocalFile
                      ? "image/png,image/jpeg,image/webp,application/pdf"
                      : "image/png,image/jpeg,image/webp"
                  }
                  onChange={handleProfileFileChange}
                  className="hidden"
                  aria-label={`Choose file for ${cleanDialogTitle}`}
                  data-testid={`${inputId}-file-input`}
                />
              )}

              <Button
                id={inputId}
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() =>
                  acceptLocalFile
                    ? profileFileInputRef.current?.click()
                    : setDialogOpen(true)
                }
                data-testid={`${inputId}-choose`}
                className="!bg-surface hover:!bg-sunken !border-line-strong !text-accent"
              >
                <Upload className="w-3.5 h-3.5" strokeWidth={2} />
                <span>{chooseLabel}</span>
              </Button>

              <Button
                type="button"
                variant="link"
                size="sm"
                disabled={disabled}
                onClick={() => setDialogOpen(true)}
                data-testid={`${inputId}-drive-trigger`}
                className="!text-caption !font-medium !text-fg-3 hover:!text-accent"
              >
                {hasAttachedMedia ? "Edit link" : "Or paste Drive link"}
              </Button>
            </div>

            {localError && (
              <p className="text-overline text-bad font-medium">{localError}</p>
            )}
          </div>
        </div>

        {helperText && (
          <p className="text-overline text-fg-3">{helperText}</p>
        )}

        <DriveMediaDialog
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
          title={cleanDialogTitle}
          value={value}
          onApply={(next) => {
            setLocalError(null);
            setFailedPreviewUrl(null);
            onChange(next);
          }}
          placeholder={placeholder}
          acceptLocalFile={acceptLocalFile}
          allowPdfLocalFile={allowPdfLocalFile}
          previewShape={previewShape}
          driveButtonLabel={driveButtonLabel}
          inputId={`${inputId}-dialog-url`}
        />
      </div>
    );
  }

  return (
    <div className="space-y-1.5 text-caption">
      {label && (
        <label htmlFor={inputId} className="block font-semibold text-fg-2">
          {label}
          {optionalTag && (
            <span className="ml-1 font-normal text-fg-3">{optionalTag}</span>
          )}
        </label>
      )}

      <div
        className={`flex items-center justify-between gap-3 rounded-control border border-line bg-surface ${
          compact ? "px-2.5 py-2" : "px-3 py-2"
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`shrink-0 border border-line bg-sunken overflow-hidden flex items-center justify-center text-fg-2 ${thumbClass}`}
          >
            {isPdfDataUrl ? (
              <FileText className="w-4 h-4 text-accent" strokeWidth={1.75} />
            ) : normalizedUrl && !previewBroken ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={normalizedUrl}
                alt={label ? `${label} preview` : "Uploaded media preview"}
                referrerPolicy="no-referrer"
                onError={() => setFailedPreviewUrl(normalizedUrl)}
                className="w-full h-full object-cover"
              />
            ) : allowPdfLocalFile ? (
              <FileText className="w-4 h-4 text-fg-3" strokeWidth={1.75} />
            ) : (
              <Camera className="w-4 h-4 text-fg-3" strokeWidth={1.75} />
            )}
          </div>

          <div className="min-w-0">
            <p className="text-secondary font-medium text-fg truncate flex items-center gap-1.5">
              {hasAttachedMedia && (
                <Check className="w-3.5 h-3.5 text-ok shrink-0" strokeWidth={2} />
              )}
              <span className="truncate">{statusHeadline}</span>
            </p>
            <p className="text-overline text-fg-3 truncate">{statusMeta}</p>
          </div>
        </div>

        <Button
          id={inputId}
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => setDialogOpen(true)}
          aria-label={
            label
              ? `${hasAttachedMedia ? "Change" : "Upload"} ${label}`
              : hasAttachedMedia
              ? "Change uploaded image"
              : "Upload image"
          }
          className="shrink-0"
        >
          <Camera className="w-3.5 h-3.5 text-fg-2" strokeWidth={1.75} />
          <span>{hasAttachedMedia ? "Change" : "Upload"}</span>
        </Button>
      </div>

      {helperText && (
        <p className="text-overline text-fg-3">{helperText}</p>
      )}

      <DriveMediaDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={cleanDialogTitle}
        value={value}
        onApply={(next) => {
          setFailedPreviewUrl(null);
          onChange(next);
        }}
        placeholder={placeholder}
        acceptLocalFile={acceptLocalFile}
        allowPdfLocalFile={allowPdfLocalFile}
        previewShape={previewShape}
        driveButtonLabel={driveButtonLabel}
        inputId={`${inputId}-dialog-url`}
      />
    </div>
  );
}
