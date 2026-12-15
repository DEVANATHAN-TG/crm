'use client';

import React, { useState } from 'react';
import { CheckCircle2, X, XCircle } from 'lucide-react';
import { Deal } from '@/types/crm';
import { formatCurrency } from '@/lib/formatters';
import { useAppSelector } from '@/store/hooks';

interface DealOutcomeModalProps {
  isOpen: boolean;
  onClose: () => void;
  deal: Deal;
  initialOutcome: 'Won' | 'Lost';
  onConfirm: (outcome: 'Won' | 'Lost', lostReason?: string) => void;
}

export function DealOutcomeModal({
  isOpen,
  onClose,
  deal,
  initialOutcome,
  onConfirm,
}: DealOutcomeModalProps) {
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const [outcome, setOutcome] = useState<'Won' | 'Lost'>(initialOutcome);
  const [lostTitle, setLostTitle] = useState(() => {
    if (!deal.lostReason) return '';
    const [first] = deal.lostReason.split(' — ');
    return first ?? '';
  });
  const [lostDetails, setLostDetails] = useState(() => {
    if (!deal.lostReason) return '';
    const [, ...rest] = deal.lostReason.split(' — ');
    return rest.join(' — ');
  });

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (outcome === 'Lost') {
      const title = lostTitle.trim();
      if (!title) return;
      const details = lostDetails.trim();
      const finalReason = details ? `${title} — ${details}` : title;
      onConfirm('Lost', finalReason);
    } else {
      onConfirm('Won');
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                outcome === 'Won'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-rose-50 text-rose-700'
              }`}
            >
              {outcome === 'Won' ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {outcome === 'Lost' ? 'Lost Deal' : 'Won Deal'}
              </h2>
              <p className="text-xs text-slate-500">
                {deal.dealName} ·{' '}
                {formatCurrency(deal.dealValue, workspace.currencyCode)}
              </p>
            </div>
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
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setOutcome('Won')}
              className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                outcome === 'Won'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Mark Won
            </button>
            <button
              type="button"
              onClick={() => setOutcome('Lost')}
              className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                outcome === 'Lost'
                  ? 'border-rose-600 bg-rose-50 text-rose-800'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Mark Lost
            </button>
          </div>

          {outcome === 'Lost' ? (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Lost Title <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  value={lostTitle}
                  onChange={(e) => setLostTitle(e.target.value)}
                  placeholder="Enter a short title for why the deal was lost..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Detailed Lost Reason (Optional)
                </label>
                <textarea
                  rows={3}
                  value={lostDetails}
                  onChange={(e) => setLostDetails(e.target.value)}
                  placeholder="Provide specific competitor, pricing, or timeline notes..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600"
                />
              </div>
            </div>
          ) : (
            <p className="rounded-lg bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800">
              Closing this deal as <strong>Won</strong> will move it to the
              pipeline&apos;s Won stage and record both Deal History and
              Security Audit Log entries.
            </p>
          )}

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
              disabled={outcome === 'Lost' && !lostTitle.trim()}
              className={`rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${
                outcome === 'Won'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              Confirm {outcome}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
