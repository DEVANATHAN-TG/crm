'use client';

import React, { useState } from 'react';
import { CheckCircle2, X, XCircle } from 'lucide-react';
import { Deal } from '@/types/crm';
import { formatCurrency } from '@/lib/formatters';
import { useAppSelector } from '@/store/hooks';
import { Button, Textarea } from '@/components/ui';
import { Modal } from '@/components/shared/Modal';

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
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel={outcome === 'Lost' ? 'Lost Deal' : 'Won Deal'}
      maxWidthClassName="max-w-md"
      panelClassName="rounded-[var(--radius-md)] shadow-[var(--shadow-popover)]"
    >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] ${
                outcome === 'Won'
                  ? 'bg-[var(--status-won)]/10 text-[var(--status-won)]'
                  : 'bg-[var(--status-lost)]/10 text-[var(--status-lost)]'
              }`}
            >
              {outcome === 'Won' ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
            </div>
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                {outcome === 'Lost' ? 'Lost Deal' : 'Won Deal'}
              </h2>
              <p className="text-[12px] tabular-nums text-[var(--text-secondary)]">
                {deal.dealName} ·{' '}
                {formatCurrency(deal.dealValue, workspace.currencyCode)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setOutcome('Won')}
              className={`rounded-[var(--radius-sm)] border px-3 py-2 text-[12px] font-semibold transition-colors cursor-pointer ${
                outcome === 'Won'
                  ? 'border-[var(--status-won)] bg-[var(--status-won)]/10 text-[var(--status-won)]'
                  : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              Mark Won
            </button>
            <button
              type="button"
              onClick={() => setOutcome('Lost')}
              className={`rounded-[var(--radius-sm)] border px-3 py-2 text-[12px] font-semibold transition-colors cursor-pointer ${
                outcome === 'Lost'
                  ? 'border-[var(--status-lost)] bg-[var(--status-lost)]/10 text-[var(--status-lost)]'
                  : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              Mark Lost
            </button>
          </div>

          {outcome === 'Lost' ? (
            <div className="space-y-3">
              <Textarea
                label="Lost Title"
                required
                rows={2}
                value={lostTitle}
                onChange={(e) => setLostTitle(e.target.value)}
                placeholder="Enter a short title for why the deal was lost..."
              />
              <Textarea
                label="Detailed Lost Reason (Optional)"
                rows={3}
                value={lostDetails}
                onChange={(e) => setLostDetails(e.target.value)}
                placeholder="Provide specific competitor, pricing, or timeline notes..."
              />
            </div>
          ) : (
            <p className="rounded-[var(--radius-sm)] border border-[var(--status-won)]/25 bg-[var(--status-won)]/10 px-3 py-2.5 text-[12px] text-[var(--text-primary)]">
              Closing this deal as <strong>Won</strong> will move it to the
              pipeline&apos;s Won stage and record both Deal History and
              Security Audit Log entries.
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={outcome === 'Lost' ? 'danger' : 'primary'}
              disabled={outcome === 'Lost' && !lostTitle.trim()}
            >
              Confirm {outcome}
            </Button>
          </div>
        </form>
    </Modal>
  );
}
