'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { PipelineStage, StageCategory } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            {isEditing ? 'Edit Pipeline Stage' : 'Add Pipeline Stage'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Stage Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={stageName}
              onChange={(e) => setStageName(e.target.value)}
              placeholder="e.g., Technical Architecture Review"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Category
              </label>
              <select
                value={stageCategory}
                onChange={(e) =>
                  setStageCategory(e.target.value as StageCategory)
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600"
              >
                <option value="Open">Open</option>
                <option value="Won">Won</option>
                <option value="Lost">Lost</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Win Probability (%)
              </label>
              <input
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
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600 disabled:bg-slate-100"
              />
            </div>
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
              {isEditing ? 'Save Stage' : 'Add Stage'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
