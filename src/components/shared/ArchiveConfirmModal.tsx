'use client';

import React from 'react';
import { Archive, RotateCcw, X } from 'lucide-react';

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                isCurrentlyArchived
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {isCurrentlyArchived ? (
                <RotateCcw className="h-4 w-4" />
              ) : (
                <Archive className="h-4 w-4" />
              )}
            </div>
            <h2 className="text-base font-semibold text-slate-900">
              {actionLabel} {entityType}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-5 text-sm text-slate-600">
          <p>
            Are you sure you want to {actionLabel.toLowerCase()}{' '}
            <span className="font-semibold text-slate-900">{entityName}</span>?
          </p>
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
            {isCurrentlyArchived
              ? 'Restoring this record will make it active again across standard CRM views while preserving its full audit and activity history.'
              : 'Per Rev. 4 soft-delete policy, records are never permanently deleted. You can restore this record anytime using the Archived filter.'}
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={`rounded-lg px-4 py-2 text-xs font-semibold text-white ${
              isCurrentlyArchived
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-amber-600 hover:bg-amber-700'
            }`}
          >
            Confirm {actionLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
