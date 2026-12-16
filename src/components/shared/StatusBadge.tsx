'use client';

import React from 'react';
import { StatusDot, StatusDotTone, resolveStatusTone } from '@/components/ui/StatusDot';

type BadgeTone =
  | 'slate'
  | 'indigo'
  | 'sky'
  | 'amber'
  | 'emerald'
  | 'rose'
  | 'purple';

const BADGE_TO_DOT_TONE: Record<BadgeTone, StatusDotTone> = {
  slate: 'muted',
  indigo: 'qualified',
  sky: 'new',
  amber: 'proposal',
  emerald: 'won',
  rose: 'lost',
  purple: 'qualified',
};

const PILL_TONE_CLASSES: Record<StatusDotTone, string> = {
  new: 'bg-[var(--status-new)]/10 text-[var(--status-new)] border-[var(--status-new)]/25',
  qualified:
    'bg-[var(--status-qualified)]/10 text-[var(--status-qualified)] border-[var(--status-qualified)]/25',
  proposal:
    'bg-[var(--status-proposal)]/10 text-[var(--status-proposal)] border-[var(--status-proposal)]/25',
  negotiation:
    'bg-[var(--status-negotiation)]/10 text-[var(--status-negotiation)] border-[var(--status-negotiation)]/25',
  won: 'bg-[var(--status-won)]/10 text-[var(--status-won)] border-[var(--status-won)]/25',
  lost: 'bg-[var(--status-lost)]/10 text-[var(--status-lost)] border-[var(--status-lost)]/25',
  muted:
    'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border)]',
};

interface StatusBadgeProps {
  status: string;
  tone?: BadgeTone;
  variant?: 'dot' | 'pill';
  className?: string;
}

export function StatusBadge({
  status,
  tone,
  variant = 'dot',
  className = '',
}: StatusBadgeProps) {
  const dotTone = tone ? BADGE_TO_DOT_TONE[tone] : resolveStatusTone(status);

  if (variant === 'pill') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${PILL_TONE_CLASSES[dotTone]} ${className}`}
      >
        <StatusDot status={status} tone={dotTone} dotOnly />
        <span>{status}</span>
      </span>
    );
  }

  return <StatusDot status={status} tone={dotTone} className={className} />;
}
