'use client';

import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { StageCategory } from '@/types/crm';
import { PipelineStageApiDto } from '@/lib/api/pipelines';
import { ApiError } from '@/lib/api/client';
import { Button, Input, Select } from '@/components/ui';
import { Modal } from '@/components/shared/Modal';

interface PipelineStageModalProps {
  isOpen: boolean;
  onClose: () => void;
  pipelineId: string;
  initialStage?: PipelineStageApiDto | null;
  nextOrder: number;
  onSave: (payload: {
    pipelineId: string;
    stageId?: string;
    stageName: string;
    stageOrder: number;
    stageCategory: StageCategory;
    probability: number;
    expectedVersion?: number;
  }) => Promise<void>;
}

export function PipelineStageModal({
  isOpen,
  onClose,
  pipelineId,
  initialStage,
  nextOrder,
  onSave,
}: PipelineStageModalProps) {
  const [stageName, setStageName] = useState(initialStage?.stageName ?? '');
  const [stageCategory, setStageCategory] = useState<StageCategory>(
    initialStage?.stageCategory ?? 'Open'
  );
  const [probability, setProbability] = useState(
    String(initialStage?.probability ?? 50)
  );
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const isEditing = Boolean(initialStage);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stageName.trim()) return;

    const prob = Math.min(100, Math.max(0, Number(probability) || 0));
    const effectiveProb =
      stageCategory === 'Won' ? 100 : stageCategory === 'Lost' ? 0 : prob;

    setIsSaving(true);
    setError(null);
    try {
      await onSave({
        pipelineId,
        stageId: initialStage?.id,
        stageName: stageName.trim(),
        stageOrder: initialStage?.stageOrder ?? nextOrder,
        stageCategory,
        probability: effectiveProb,
        expectedVersion: initialStage?.version,
      });
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409 && err.code === 'VERSION_CONFLICT') {
          setError('This record was changed by someone else. Reload and try again.');
        } else {
          setError(err.message);
        }
      } else {
        setError('Failed to save stage.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel={isEditing ? 'Edit Pipeline Stage' : 'Add Pipeline Stage'}
      isSubmitting={isSaving}
      maxWidthClassName="max-w-md"
      panelClassName="rounded-[var(--radius-md)] shadow-[var(--shadow-popover)]"
    >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
            {isEditing ? 'Edit Pipeline Stage' : 'Add Pipeline Stage'}
          </h2>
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
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-3 py-2 text-xs text-[var(--status-lost)]"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <Input
            label="Stage Name"
            type="text"
            required
            value={stageName}
            onChange={(e) => setStageName(e.target.value)}
            placeholder="e.g., Technical Architecture Review"
          />

          <div className="grid grid-cols-2 gap-4">
            <Select
              label="Category"
              value={stageCategory}
              onChange={(e) =>
                setStageCategory(e.target.value as StageCategory)
              }
              options={[
                { value: 'Open', label: 'Open' },
                { value: 'Won', label: 'Won' },
                { value: 'Lost', label: 'Lost' },
              ]}
            />

            <Input
              label="Win Probability (%)"
              type="number"
              min={0}
              max={100}
              disabled={stageCategory !== 'Open'}
              value={
                stageCategory === 'Won'
                  ? '100'
                  : stageCategory === 'Lost'
                  ? '0'
                  : probability
              }
              onChange={(e) => setProbability(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSaving}>
              {isSaving ? 'Saving...' : isEditing ? 'Save Stage' : 'Add Stage'}
            </Button>
          </div>
        </form>
    </Modal>
  );
}
