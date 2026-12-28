'use client';

import React from 'react';
import { AlertCircle } from 'lucide-react';

export interface MutationBannerProps {
  message: string | null;
  onDismiss?: () => void;
  actionLabel?: string;
  onAction?: () => void;
}

export function MutationBanner({
  message,
  onDismiss,
  actionLabel,
  onAction,
}: MutationBannerProps) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-[13px] text-[var(--status-lost)]"
    >
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{message}</span>
      </div>
      <div className="flex items-center gap-3">
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="text-[12px] font-semibold hover:underline cursor-pointer"
          >
            {actionLabel}
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="text-[12px] font-semibold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}
