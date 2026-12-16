'use client';

import React from 'react';

export type StatusDotTone =
  | 'new'
  | 'qualified'
  | 'proposal'
  | 'negotiation'
  | 'won'
  | 'lost'
  | 'muted';

const TONE_COLOR_MAP: Record<StatusDotTone, string> = {
  new: 'var(--status-new)',
  qualified: 'var(--status-qualified)',
  proposal: 'var(--status-proposal)',
  negotiation: 'var(--status-negotiation)',
  won: 'var(--status-won)',
  lost: 'var(--status-lost)',
  muted: 'var(--text-muted)',
};

const STATUS_TO_TONE: Record<string, StatusDotTone> = {
  new: 'new',
  contacted: 'new',
  normal: 'new',
  qualified: 'qualified',
  'in progress': 'qualified',
  open: 'qualified',
  proposal: 'proposal',
  'proposal sent': 'proposal',
  pending: 'proposal',
  high: 'proposal',
  negotiation: 'negotiation',
  won: 'won',
  active: 'won',
  completed: 'won',
  lost: 'lost',
  overdue: 'lost',
  deactivated: 'lost',
  urgent: 'lost',
  inactive: 'muted',
  archived: 'muted',
  cancelled: 'muted',
  low: 'muted',
};

export function resolveStatusTone(status: string): StatusDotTone {
  return STATUS_TO_TONE[status.trim().toLowerCase()] ?? 'muted';
}

export interface StatusDotProps {
  status: string;
  tone?: StatusDotTone;
  dotOnly?: boolean;
  className?: string;
}

export function StatusDot({
  status,
  tone,
  dotOnly = false,
  className = '',
}: StatusDotProps) {
  const resolvedTone = tone ?? resolveStatusTone(status);
  const color = TONE_COLOR_MAP[resolvedTone];

  return (
    <span
      className={`inline-flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)] whitespace-nowrap ${className}`}
    >
      <span
        className="h-[7px] w-[7px] shrink-0 rounded-full"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
      {!dotOnly && <span>{status}</span>}
    </span>
  );
}
