'use client';

import React, { useEffect, useRef } from 'react';
import { Filter } from 'lucide-react';
import { Button } from '@/components/ui';

export interface FilterPopoverProps {
  id: string;
  label?: string;
  open: boolean;
  activeCount: number;
  onToggle: () => void;
  onClose: () => void;
  onClear: () => void;
  onApply: () => void;
  children: React.ReactNode;
}

/**
 * Compact anchored floating filter popover (desktop) / bottom sheet (mobile).
 * Never occupies document flow, so opening/closing causes zero layout shift.
 */
export function FilterPopover({
  id,
  label = 'Filter',
  open,
  activeCount,
  onToggle,
  onClose,
  onClear,
  onApply,
  children,
}: FilterPopoverProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);

  // Move focus into popover on open, return focus to button on close
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const firstControl = dialogRef.current?.querySelector<HTMLElement>(
        'select, input, textarea, button'
      );
      firstControl?.focus();
    } else if (!open && wasOpenRef.current) {
      buttonRef.current?.focus();
    }
    wasOpenRef.current = open;
  }, [open]);

  // Close on Escape and outside click
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (containerRef.current && !containerRef.current.contains(target)) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [open, onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onApply();
  };

  return (
    <div ref={containerRef} className="relative inline-block">
      <Button
        ref={buttonRef}
        type="button"
        variant={open ? 'primary' : 'secondary'}
        size="sm"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={id}
        icon={<Filter className="h-3.5 w-3.5" />}
        onClick={onToggle}
      >
        <span className="inline-flex items-center gap-1.5">
          {label}
          {activeCount > 0 && (
            <span
              className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-semibold ${
                open
                  ? 'bg-[#06210F]/20 text-[#06210F]'
                  : 'bg-[var(--accent)] text-[#06210F]'
              }`}
            >
              {activeCount}
            </span>
          )}
        </span>
      </Button>

      {open && (
        <>
          {/* Mobile backdrop */}
          <div
            aria-hidden="true"
            onClick={onClose}
            className="fixed inset-0 z-40 bg-slate-900/40 sm:hidden"
          />

          <div
            id={id}
            ref={dialogRef}
            role="dialog"
            aria-label={`${label} options`}
            className="fixed inset-x-0 bottom-0 z-50 max-h-[70dvh] overflow-y-auto rounded-t-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-lg sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-1.5 sm:w-[320px] sm:max-w-[calc(100vw-32px)] sm:rounded-lg"
          >
            <form onSubmit={handleSubmit}>
              <div className="space-y-1.5">{children}</div>
              <div className="mt-2.5 flex items-center justify-between">
                <button
                  type="button"
                  onClick={onClear}
                  className="rounded px-2 py-1 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  Clear
                </button>
                <Button
                  variant="primary"
                  size="sm"
                  type="submit"
                  className="h-8 px-3 text-sm"
                >
                  Apply
                </Button>
              </div>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
