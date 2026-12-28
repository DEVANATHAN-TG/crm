'use client';

import React, { forwardRef, useId } from 'react';

interface FieldWrapperProps {
  id?: string;
  label?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  wrapperClassName?: string;
  children: (fieldId: string, describedBy?: string) => React.ReactNode;
}

function FieldWrapper({
  id,
  label,
  error,
  hint,
  required,
  wrapperClassName = '',
  children,
}: FieldWrapperProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const errorId = error ? `${fieldId}-error` : undefined;
  const hintId = !error && hint ? `${fieldId}-hint` : undefined;
  const describedBy = errorId ?? hintId;

  return (
    <div className={`flex flex-col gap-1.5 ${wrapperClassName}`}>
      {label && (
        <label
          htmlFor={fieldId}
          className="text-[13px] font-medium text-[var(--text-primary)]"
        >
          {label}
          {required && <span className="ml-0.5 text-[var(--status-lost)]">*</span>}
        </label>
      )}
      {children(fieldId, describedBy)}
      {error && (
        <p id={errorId} className="text-xs text-[var(--status-lost)]" role="alert">
          {error}
        </p>
      )}
      {!error && hint && (
        <p id={hintId} className="text-xs text-[var(--text-muted)]">
          {hint}
        </p>
      )}
    </div>
  );
}

const baseFieldClasses =
  'w-full rounded-[var(--radius-sm)] border bg-[var(--surface)] text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] focus:outline-none disabled:cursor-not-allowed disabled:bg-[var(--surface-subtle)] disabled:opacity-60';

function getBorderClasses(error?: string) {
  return error
    ? 'border-[var(--status-lost)] focus:border-[var(--status-lost)]'
    : 'border-[var(--border)] hover:border-[var(--border-strong)] focus:border-[var(--focus-ring)]';
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  wrapperClassName?: string;
  leftIcon?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, wrapperClassName, leftIcon, id, required, className = '', ...props }, ref) => {
    return (
      <FieldWrapper
        id={id}
        label={label}
        error={error}
        hint={hint}
        required={required}
        wrapperClassName={wrapperClassName}
      >
        {(fieldId, describedBy) => (
          <div className="relative flex items-center">
            {leftIcon && (
              <span className="pointer-events-none absolute left-3 text-[var(--text-muted)]">
                {leftIcon}
              </span>
            )}
            <input
              ref={ref}
              id={fieldId}
              name={props.name ?? fieldId}
              required={required}
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={describedBy}
              className={`${baseFieldClasses} ${getBorderClasses(error)} h-9 ${
                leftIcon ? 'pl-9 pr-3' : 'px-3'
              } ${className}`}
              {...props}
            />
          </div>
        )}
      </FieldWrapper>
    );
  }
);
Input.displayName = 'Input';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
  wrapperClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, hint, wrapperClassName, id, required, className = '', rows = 3, ...props }, ref) => {
    return (
      <FieldWrapper
        id={id}
        label={label}
        error={error}
        hint={hint}
        required={required}
        wrapperClassName={wrapperClassName}
      >
        {(fieldId, describedBy) => (
          <textarea
            ref={ref}
            id={fieldId}
            name={props.name ?? fieldId}
            rows={rows}
            required={required}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            className={`${baseFieldClasses} ${getBorderClasses(error)} px-3 py-2 resize-y ${className}`}
            {...props}
          />
        )}
      </FieldWrapper>
    );
  }
);
Textarea.displayName = 'Textarea';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  wrapperClassName?: string;
  options?: SelectOption[];
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      label,
      error,
      hint,
      wrapperClassName,
      options,
      placeholder,
      id,
      required,
      className = '',
      children,
      ...props
    },
    ref
  ) => {
    return (
      <FieldWrapper
        id={id}
        label={label}
        error={error}
        hint={hint}
        required={required}
        wrapperClassName={wrapperClassName}
      >
        {(fieldId, describedBy) => (
          <select
            ref={ref}
            id={fieldId}
            name={props.name ?? fieldId}
            required={required}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            className={`${baseFieldClasses} ${getBorderClasses(error)} h-9 px-3 pr-8 ${className}`}
            {...props}
          >
            {placeholder && (
              <option value="" disabled>
                {placeholder}
              </option>
            )}
            {options
              ? options.map((opt) => (
                  <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                    {opt.label}
                  </option>
                ))
              : children}
          </select>
        )}
      </FieldWrapper>
    );
  }
);
Select.displayName = 'Select';
