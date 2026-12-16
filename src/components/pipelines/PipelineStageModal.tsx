'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { PipelineStage, StageCategory } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import { Button, Input, Select } from '@/components/ui';

interface PipelineStageModalProps {
  isOpen: boolean;
  onClose: () => void;
  pipelineId: string;
  initialStage?: PipelineStage | null;
  nextOrder: number;
  onSave: (stage: PipelineStage) => void;
}

export function PipelineStageModal({
  isOpen,
  onClose,
  pipelineId,
  initialStage,
  nextOrder,
  onSave,
}: PipelineStageModalProps) {
  const workspace = useAppSelector((s) => s.workspace.workspace);

  const [stageName, setStageName] = useState(initialStage?.stageName ?? '');
  const [stageCategory, setStageCategory] = useState<StageCategory>(
    initialStage?.stageCategory ?? 'Open'
  );
  const [probability, setProbability] = useState(
    String(initialStage?.probability ?? 50)
  );

  if (!isOpen) return null;

  const isEditing = Boolean(initialStage);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stageName.trim()) return;

    const prob = Math.min(100, Math.max(0, Number(probability) || 0));
    const saved: PipelineStage = {
      id: initialStage?.id ?? `stg_${Date.now()}`,
      workspaceId: workspace.id,
      pipelineId,
      stageName: stageName.trim(),
      stageOrder: initialStage?.stageOrder ?? nextOrder,
      stageCategory,
      probability:
        stageCategory === 'Won' ? 100 : stageCategory === 'Lost' ? 0 : prob,
      isArchived: initialStage?.isArchived ?? false,
    };

    onSave(saved);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--backdrop)] p-4">
      <div className="w-full max-w-md rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-popover)]">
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
          <Input
            label="Stage Name *"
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
            <Button type="submit" variant="primary">
              {isEditing ? 'Save Stage' : 'Add Stage'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
