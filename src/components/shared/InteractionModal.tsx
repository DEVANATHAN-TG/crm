'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { CustomerInteraction } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import { selectCurrentUser } from '@/store/rbac';
import { Button, Select, Textarea } from '@/components/ui';

interface InteractionModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityType: 'Lead' | 'Company';
  entityId: string;
  entityLabel?: string;
  onSubmit: (interaction: CustomerInteraction) => void;
}

const CHANNELS: CustomerInteraction['channel'][] = [
  'Call',
  'Email',
  'Meeting',
  'WhatsApp',
  'Note',
];

const DIRECTIONS: CustomerInteraction['direction'][] = [
  'Outbound',
  'Inbound',
  'Internal',
];

export function InteractionModal({
  isOpen,
  onClose,
  entityType,
  entityId,
  entityLabel,
  onSubmit,
}: InteractionModalProps) {
  const currentUser = useAppSelector(selectCurrentUser);
  const [channel, setChannel] =
    useState<CustomerInteraction['channel']>('Call');
  const [direction, setDirection] =
    useState<CustomerInteraction['direction']>('Outbound');
  const [summary, setSummary] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim()) return;

    const newInteraction: CustomerInteraction = {
      id: `int_${Date.now()}`,
      entityType,
      entityId,
      channel,
      direction,
      summary: summary.trim(),
      occurredAt: new Date().toISOString(),
      performedBy: currentUser.id,
    };

    onSubmit(newInteraction);
    setSummary('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--backdrop)] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Log Customer Interaction"
    >
      <div className="w-full max-w-lg rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-popover)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Log Customer Interaction
            </h2>
            {entityLabel && (
              <p className="text-xs text-[var(--text-secondary)]">
                {entityType}: {entityLabel}
              </p>
            )}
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

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-4">
            <Select
              label="Channel"
              value={channel}
              onChange={(e) =>
                setChannel(e.target.value as CustomerInteraction['channel'])
              }
              options={CHANNELS.map((c) => ({ value: c, label: c }))}
            />

            <Select
              label="Direction"
              value={direction}
              onChange={(e) =>
                setDirection(
                  e.target.value as CustomerInteraction['direction']
                )
              }
              options={DIRECTIONS.map((d) => ({ value: d, label: d }))}
            />
          </div>

          <Textarea
            label="Interaction Summary"
            required
            rows={4}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Summarize key discussion points, client requirements, or next steps..."
          />

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Save Interaction
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
