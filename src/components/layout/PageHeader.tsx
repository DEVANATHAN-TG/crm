'use client';

import React from 'react';
import { Button } from '@/components/ui';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  /** Label for the single primary action button on the right */
  actionLabel?: string;
  /** Click handler for the primary action button */
  onAction?: () => void;
  /** Optional icon for the primary action button */
  actionIcon?: React.ReactNode;
  /** Custom primary action node (used when actionLabel/onAction are not provided) */
  primaryAction?: React.ReactNode;
  /** Optional compact secondary action or view toggle slot */
  secondarySlot?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
  actionIcon,
  primaryAction,
  secondarySlot,
  className = '',
}: PageHeaderProps) {
  const renderedPrimary =
    primaryAction ??
    (actionLabel && onAction ? (
      <Button
        variant="primary"
        size="md"
        icon={actionIcon}
        onClick={onAction}
      >
        {actionLabel}
      </Button>
    ) : null);

  return (
    <div
      className={`mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${className}`}
    >
      <div className="min-w-0">
        <h1 className="truncate text-[20px] font-semibold leading-tight tracking-[-0.015em] text-[var(--text-primary)]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-0.5 truncate text-[13px] leading-snug text-[var(--text-secondary)]">
            {subtitle}
          </p>
        )}
      </div>

      {(secondarySlot || renderedPrimary) && (
        <div className="flex shrink-0 items-center gap-2">
          {secondarySlot}
          {renderedPrimary}
        </div>
      )}
    </div>
  );
}
