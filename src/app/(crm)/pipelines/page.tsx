'use client';

import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Edit3,
  GitBranch,
  Lock,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  hasAction,
  hasAuthority,
  selectCurrentPermissions,
} from '@/store/rbac';
import {
  addPipeline,
  addPipelineStage,
  reorderPipelineStages,
  toggleArchivePipelineStage,
  updatePipelineStage,
} from '@/store/slices/crmSlice';
import { Pipeline, PipelineStage } from '@/types/crm';
import { formatCurrency } from '@/lib/formatters';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { PipelineStageModal } from '@/components/pipelines/PipelineStageModal';

export default function PipelinesConfigurationPage() {
  const dispatch = useAppDispatch();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);
  const pipelines = useAppSelector((s) => s.crm.pipelines);
  const deals = useAppSelector((s) => s.crm.deals);

  const canViewPipelines = hasAction(permissions, 'Pipelines', 'View');
  const canConfigurePipelines =
    hasAuthority(permissions, 'Manage Pipeline Configuration') ||
    hasAction(permissions, 'Pipelines', 'Configure') ||
    hasAction(permissions, 'Pipelines', 'Edit');

  const [newPipelineName, setNewPipelineName] = useState('');
  const [creatingPipeline, setCreatingPipeline] = useState(false);

  const [stageModal, setStageModal] = useState<{
    pipelineId: string;
    stage?: PipelineStage | null;
    nextOrder: number;
  } | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);

  const stageDealMetrics = useMemo(() => {
    const map = new Map<string, { count: number; openValue: number }>();
    for (const deal of deals) {
      if (deal.isArchived) continue;
      const cur = map.get(deal.dealStageId) ?? { count: 0, openValue: 0 };
      cur.count += 1;
      if (deal.closureStatus === 'Open') {
        cur.openValue += deal.dealValue;
      }
      map.set(deal.dealStageId, cur);
    }
    return map;
  }, [deals]);

  if (!canViewPipelines) {
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">Access Restricted</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          You do not have <span className="font-semibold">Pipelines: View</span>{' '}
          permission in {workspace.companyName}.
        </p>
      </div>
    );
  }

  const handleCreatePipeline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfigurePipelines || !newPipelineName.trim()) return;

    const pipeId = `pipe_${Date.now()}`;
    const newPipe: Pipeline = {
      id: pipeId,
      workspaceId: workspace.id,
      pipelineName: newPipelineName.trim(),
      isDefault: false,
      isArchived: false,
      stages: [
        {
          id: `stg_${Date.now()}_1`,
          workspaceId: workspace.id,
          pipelineId: pipeId,
          stageName: 'Qualification',
          stageOrder: 1,
          stageCategory: 'Open',
          probability: 25,
          isArchived: false,
        },
        {
          id: `stg_${Date.now()}_2`,
          workspaceId: workspace.id,
          pipelineId: pipeId,
          stageName: 'Closed Won',
          stageOrder: 2,
          stageCategory: 'Won',
          probability: 100,
          isArchived: false,
        },
        {
          id: `stg_${Date.now()}_3`,
          workspaceId: workspace.id,
          pipelineId: pipeId,
          stageName: 'Closed Lost',
          stageOrder: 3,
          stageCategory: 'Lost',
          probability: 0,
          isArchived: false,
        },
      ],
    };

    dispatch(addPipeline(newPipe));
    setNewPipelineName('');
    setCreatingPipeline(false);
  };

  const handleSaveStage = (saved: PipelineStage) => {
    const pipe = pipelines.find((p) => p.id === saved.pipelineId);
    const exists = pipe?.stages.some((s) => s.id === saved.id) ?? false;
    if (exists) {
      dispatch(updatePipelineStage({ pipelineId: saved.pipelineId, stage: saved }));
    } else {
      dispatch(addPipelineStage({ pipelineId: saved.pipelineId, stage: saved }));
    }
  };

  const handleReorderStage = (
    pipelineId: string,
    stageId: string,
    direction: 'up' | 'down'
  ) => {
    if (!canConfigurePipelines) return;
    const pipe = pipelines.find((p) => p.id === pipelineId);
    if (!pipe) return;
    const activeStages = [...pipe.stages]
      .filter((s) => !s.isArchived)
      .sort((a, b) => a.stageOrder - b.stageOrder);
    const idx = activeStages.findIndex((s) => s.id === stageId);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || swapIdx < 0 || swapIdx >= activeStages.length) {
      return;
    }

    const current = activeStages[idx];
    const target = activeStages[swapIdx];
    const updatedStages = pipe.stages.map((s) => {
      if (s.id === current.id) return { ...s, stageOrder: target.stageOrder };
      if (s.id === target.id) return { ...s, stageOrder: current.stageOrder };
      return s;
    });

    dispatch(reorderPipelineStages({ pipelineId, stages: updatedStages }));
  };

  const handleArchiveStage = (pipelineId: string, stage: PipelineStage) => {
    if (!canConfigurePipelines) return;
    const metrics = stageDealMetrics.get(stage.id);
    if (metrics && metrics.count > 0) {
      setWarningMsg(
        `Cannot archive stage "${stage.stageName}" because it currently contains ${metrics.count} active deal(s). Move or close those deals first.`
      );
      return;
    }
    setWarningMsg(null);
    dispatch(toggleArchivePipelineStage({ pipelineId, stageId: stage.id }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Pipelines & Stage Configuration
          </h1>
          <p className="text-sm text-slate-500">
            Configure sales pipelines, stage order, and win probabilities for{' '}
            {workspace.companyName}
          </p>
        </div>

        {canConfigurePipelines ? (
          <button
            type="button"
            onClick={() => setCreatingPipeline((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            New Pipeline
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">
            <Lock className="h-3.5 w-3.5 text-amber-600" />
            Read-Only (Requires Manage Pipeline Configuration)
          </span>
        )}
      </div>

      {warningMsg && (
        <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <span>{warningMsg}</span>
          <button
            type="button"
            onClick={() => setWarningMsg(null)}
            className="font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {creatingPipeline && canConfigurePipelines && (
        <form
          onSubmit={handleCreatePipeline}
          className="flex flex-wrap items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4"
        >
          <input
            type="text"
            required
            value={newPipelineName}
            onChange={(e) => setNewPipelineName(e.target.value)}
            placeholder="New pipeline name (e.g., Cybersecurity Retainers)..."
            className="min-w-[260px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-600"
          />
          <button
            type="submit"
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Create Pipeline
          </button>
          <button
            type="button"
            onClick={() => setCreatingPipeline(false)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Pipelines List */}
      <div className="space-y-6">
        {pipelines
          .filter((p) => !p.isArchived)
          .map((pipeline) => {
            const activeStages = [...pipeline.stages]
              .filter((s) => !s.isArchived)
              .sort((a, b) => a.stageOrder - b.stageOrder);

            return (
              <div
                key={pipeline.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
                      <GitBranch className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-bold text-slate-900">
                          {pipeline.pipelineName}
                        </h2>
                        {pipeline.isDefault && (
                          <StatusBadge status="Default" tone="indigo" />
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {activeStages.length} configured stages
                      </p>
                    </div>
                  </div>

                  {canConfigurePipelines && (
                    <button
                      type="button"
                      onClick={() =>
                        setStageModal({
                          pipelineId: pipeline.id,
                          stage: null,
                          nextOrder: activeStages.length + 1,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Stage
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Order</th>
                        <th className="px-4 py-3">Stage Name</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Win Probability</th>
                        <th className="px-4 py-3">Active Deals</th>
                        <th className="px-4 py-3">Open Value</th>
                        {canConfigurePipelines && (
                          <th className="px-4 py-3 text-right">Actions</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeStages.map((stage, idx) => {
                        const metrics = stageDealMetrics.get(stage.id) ?? {
                          count: 0,
                          openValue: 0,
                        };
                        const hasActiveDeals = metrics.count > 0;

                        return (
                          <tr key={stage.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-mono text-slate-500">
                              #{idx + 1}
                            </td>
                            <td className="px-4 py-3 font-semibold text-slate-900">
                              {stage.stageName}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge status={stage.stageCategory} />
                            </td>
                            <td className="px-4 py-3 font-semibold text-slate-700">
                              {stage.probability ?? 0}%
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              {metrics.count}
                            </td>
                            <td className="px-4 py-3 font-semibold text-slate-900">
                              {formatCurrency(
                                metrics.openValue,
                                workspace.currencyCode
                              )}
                            </td>

                            {canConfigurePipelines && (
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() =>
                                      handleReorderStage(
                                        pipeline.id,
                                        stage.id,
                                        'up'
                                      )
                                    }
                                    title="Move Up"
                                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === activeStages.length - 1}
                                    onClick={() =>
                                      handleReorderStage(
                                        pipeline.id,
                                        stage.id,
                                        'down'
                                      )
                                    }
                                    title="Move Down"
                                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStageModal({
                                        pipelineId: pipeline.id,
                                        stage,
                                        nextOrder: stage.stageOrder,
                                      })
                                    }
                                    title="Edit Stage"
                                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-700"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleArchiveStage(pipeline.id, stage)
                                    }
                                    title={
                                      hasActiveDeals
                                        ? 'Cannot archive stage with active deals'
                                        : 'Archive Stage'
                                    }
                                    className={`rounded p-1.5 hover:bg-slate-100 ${
                                      hasActiveDeals
                                        ? 'cursor-not-allowed text-slate-300'
                                        : 'text-amber-600 hover:text-amber-700'
                                    }`}
                                  >
                                    <Archive className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
      </div>

      {/* Add / Edit Stage Modal */}
      {stageModal && (
        <PipelineStageModal
          isOpen={Boolean(stageModal)}
          onClose={() => setStageModal(null)}
          pipelineId={stageModal.pipelineId}
          initialStage={stageModal.stage}
          nextOrder={stageModal.nextOrder}
          onSave={handleSaveStage}
        />
      )}
    </div>
  );
}
