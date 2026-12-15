'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { CustomerInteraction } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import { selectCurrentUser } from '@/store/rbac';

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Log Customer Interaction
            </h2>
            {entityLabel && (
              <p className="text-xs text-slate-500">
                {entityType}: {entityLabel}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Channel
              </label>
              <select
                value={channel}
                onChange={(e) =>
                  setChannel(e.target.value as CustomerInteraction['channel'])
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              >
                {CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Direction
              </label>
              <select
                value={direction}
                onChange={(e) =>
                  setDirection(
                    e.target.value as CustomerInteraction['direction']
                  )
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              >
                {DIRECTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Interaction Summary <span className="text-rose-500">*</span>
            </label>
            <textarea
              required
              rows={4}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Summarize key discussion points, client requirements, or next steps..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Save Interaction
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
