"use client";

import React, { useId } from "react";

export function fieldControlClasses({
  hasError = false,
  hasPrefix = false,
  className = "",
}: {
  hasError?: boolean;
  hasPrefix?: boolean;
  className?: string;
} = {}): string {
  return [
    "w-full min-h-12 bg-surface text-ink placeholder:text-ink-3 text-input font-medium rounded-control border-[1.5px] transition-[border-color,box-shadow] duration-[120ms]",
    "focus:outline-none focus:ring-2",
    hasError
      ? "border-bad focus:border-bad focus:ring-bad/25"
      : "border-line-strong focus:border-accent focus:ring-accent/25",
    hasPrefix ? "pl-14 pr-3.5 py-2.5" : "px-3.5 py-2.5",
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

export interface FieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string | null;
  prefix?: React.ReactNode;
  required?: boolean;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Canonical form field wrapper:
 * - Visible 13.5px label above the control
 * - Optional +91 / custom fixed prefix
 * - Error replaces hint in `bad` with polite live announcement
 */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  prefix,
  required = false,
  className = "",
  children,
}: FieldProps) {
  const autoId = useId();
  const fieldId = htmlFor || autoId;

  return (
    <div className={`space-y-1.5 ${className}`}>
      <label
        htmlFor={fieldId}
        className="block text-secondary font-medium text-ink-2"
      >
        <span>{label}</span>
        {required && (
          <span aria-hidden="true" className="text-bad ml-0.5">
            *
          </span>
        )}
      </label>

      {prefix ? (
        <div className="relative flex items-center">
          <span
            aria-hidden="true"
            className="absolute left-3.5 text-input font-semibold text-ink-2 select-none pointer-events-none"
          >
            {prefix}
          </span>
          {children}
        </div>
      ) : (
        children
      )}

      {error ? (
        <p role="alert" aria-live="polite" className="text-secondary font-medium text-bad">
          {error}
        </p>
      ) : hint ? (
        <p className="text-secondary text-ink-3">{hint}</p>
      ) : null}
    </div>
  );
}

export interface TextFieldProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "prefix"> {
  label: string;
  hint?: string;
  error?: string | null;
  phonePrefix?: boolean;
  prefix?: React.ReactNode;
  wrapperClassName?: string;
}

export function TextField({
  label,
  hint,
  error,
  phonePrefix = false,
  prefix,
  id,
  required,
  className = "",
  wrapperClassName = "",
  ...rest
}: TextFieldProps) {
  const autoId = useId();
  const inputId = id || autoId;
  const resolvedPrefix = phonePrefix ? "+91" : prefix;

  return (
    <Field
      label={label}
      htmlFor={inputId}
      hint={hint}
      error={error}
      prefix={resolvedPrefix}
      required={required}
      className={wrapperClassName}
    >
      <input
        id={inputId}
        required={required}
        inputMode={phonePrefix ? "numeric" : rest.inputMode}
        aria-invalid={error ? "true" : undefined}
        className={fieldControlClasses({
          hasError: Boolean(error),
          hasPrefix: Boolean(resolvedPrefix),
          className,
        })}
        {...rest}
      />
    </Field>
  );
}

export interface SelectFieldProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  hint?: string;
  error?: string | null;
  wrapperClassName?: string;
}

export function SelectField({
  label,
  hint,
  error,
  id,
  required,
  className = "",
  wrapperClassName = "",
  children,
  ...rest
}: SelectFieldProps) {
  const autoId = useId();
  const selectId = id || autoId;

  return (
    <Field
      label={label}
      htmlFor={selectId}
      hint={hint}
      error={error}
      required={required}
      className={wrapperClassName}
    >
      <select
        id={selectId}
        required={required}
        aria-invalid={error ? "true" : undefined}
        className={fieldControlClasses({
          hasError: Boolean(error),
          className,
        })}
        {...rest}
      >
        {children}
      </select>
    </Field>
  );
}

export interface TextareaFieldProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  hint?: string;
  error?: string | null;
  wrapperClassName?: string;
}

export function TextareaField({
  label,
  hint,
  error,
  id,
  required,
  className = "",
  wrapperClassName = "",
  rows = 3,
  ...rest
}: TextareaFieldProps) {
  const autoId = useId();
  const areaId = id || autoId;

  return (
    <Field
      label={label}
      htmlFor={areaId}
      hint={hint}
      error={error}
      required={required}
      className={wrapperClassName}
    >
      <textarea
        id={areaId}
        required={required}
        rows={rows}
        aria-invalid={error ? "true" : undefined}
        className={fieldControlClasses({
          hasError: Boolean(error),
          className: `min-h-24 resize-y ${className}`,
        })}
        {...rest}
      />
    </Field>
  );
}
