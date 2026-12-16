'use client';

import React from 'react';
import { Archive, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui';

interface ArchiveConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  entityType: string;
  entityName: string;
  isCurrentlyArchived: boolean;
}

export function ArchiveConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  entityType,
  entityName,
  isCurrentlyArchived,
}: ArchiveConfirmModalProps) {
  if (!isOpen) return null;

  const actionLabel = isCurrentlyArchived ? 'Restore' : 'Archive';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--backdrop)] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${actionLabel} ${entityType}`}
    >
      <div className="w-full max-w-md rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-popover)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] ${
                isCurrentlyArchived
                  ? 'bg-[var(--status-won)]/10 text-[var(--status-won)]'
                  : 'bg-[var(--status-proposal)]/10 text-[var(--status-proposal)]'
              }`}
            >
              {isCurrentlyArchived ? (
                <RotateCcw className="h-4 w-4" />
              ) : (
                <Archive className="h-4 w-4" />
              )}
            </div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {actionLabel} {entityType}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-5 text-sm text-[var(--text-secondary)]">
          <p>
            Are you sure you want to {actionLabel.toLowerCase()}{' '}
            <span className="font-semibold text-[var(--text-primary)]">
              {entityName}
            </span>
            ?
          </p>
          <p className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
            {isCurrentlyArchived
              ? 'Restoring this record will make it active again across standard CRM views while preserving its full audit and activity history.'
              : 'Records are never permanently deleted. You can restore this record anytime using the Archived filter.'}
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-4">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant={isCurrentlyArchived ? 'primary' : 'danger'}
            size="sm"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            Confirm {actionLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
