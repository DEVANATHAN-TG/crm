'use client';

import React from 'react';

type BadgeTone =
  | 'slate'
  | 'indigo'
  | 'sky'
  | 'amber'
  | 'emerald'
  | 'rose'
  | 'purple';

const TONE_CLASSES: Record<BadgeTone, string> = {
  slate: 'bg-slate-100 text-slate-700 ring-slate-200',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  sky: 'bg-sky-50 text-sky-700 ring-sky-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  rose: 'bg-rose-50 text-rose-700 ring-rose-200',
  purple: 'bg-purple-50 text-purple-700 ring-purple-200',
};

const STATUS_TONE_MAP: Record<string, BadgeTone> = {
  // Lead statuses
  New: 'sky',
  Contacted: 'indigo',
  Qualified: 'purple',
  'Proposal Sent': 'amber',
  Negotiation: 'amber',
  Won: 'emerald',
  Lost: 'rose',

  // Deal closure & stage categories
  Open: 'indigo',

  // Task statuses
  Pending: 'amber',
  'In Progress': 'sky',
  Completed: 'emerald',
  Cancelled: 'slate',
  Overdue: 'rose',

  // Task priorities
  Low: 'slate',
  Normal: 'sky',
  High: 'amber',
  Urgent: 'rose',

  // Employee account statuses
  Active: 'emerald',
  Deactivated: 'rose',

  // Soft archive
  Archived: 'slate',
};

interface StatusBadgeProps {
  status: string;
  tone?: BadgeTone;
  className?: string;
}

export function StatusBadge({ status, tone, className = '' }: StatusBadgeProps) {
  const resolvedTone = tone ?? STATUS_TONE_MAP[status] ?? 'slate';

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${TONE_CLASSES[resolvedTone]} ${className}`}
    >
      {status}
    </span>
  );
}
