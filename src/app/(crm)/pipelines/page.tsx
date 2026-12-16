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
import {
  Button,
  Input,
  StatusDot,
  Table,
  TableColumn,
} from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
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
      <div className="mx-auto mt-12 max-w-lg rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-lost)]/10 text-[var(--status-lost)]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-[16px] font-semibold text-[var(--text-primary)]">
          Access Restricted
        </h1>
        <p className="mt-1.5 text-[13px] text-[var(--text-secondary)]">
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
    <div className="space-y-5">
      <PageHeader
        title="Pipelines"
        subtitle={`Configure sales pipelines, stage order, and win probabilities for ${workspace.companyName}.`}
        primaryAction={
          canConfigurePipelines ? (
            <Button
              variant="primary"
              size="md"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => setCreatingPipeline((prev) => !prev)}
            >
              New Pipeline
            </Button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
              <Lock className="h-3.5 w-3.5 text-[var(--status-proposal)]" />
              Read-Only
            </span>
          )
        }
      />

      {warningMsg && (
        <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--status-proposal)]/30 bg-[var(--status-proposal)]/10 px-4 py-3 text-[13px] text-[var(--text-primary)]">
          <span>{warningMsg}</span>
          <button
            type="button"
            onClick={() => setWarningMsg(null)}
            className="text-[12px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {creatingPipeline && canConfigurePipelines && (
        <form
          onSubmit={handleCreatePipeline}
          className="flex flex-wrap items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4"
        >
          <div className="min-w-[260px] flex-1">
            <Input
              type="text"
              required
              value={newPipelineName}
              onChange={(e) => setNewPipelineName(e.target.value)}
              placeholder="New pipeline name (e.g., Cybersecurity Retainers)..."
            />
          </div>
          <Button type="submit" variant="primary" size="md">
            Create Pipeline
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => setCreatingPipeline(false)}
          >
            Cancel
          </Button>
        </form>
      )}

      <div className="space-y-6">
        {pipelines
          .filter((p) => !p.isArchived)
          .map((pipeline) => {
            const activeStages = [...pipeline.stages]
              .filter((s) => !s.isArchived)
              .sort((a, b) => a.stageOrder - b.stageOrder);

            type StageRow = PipelineStage & { index: number };
            const rows: StageRow[] = activeStages.map((s, index) => ({
              ...s,
              index,
            }));

            const columns: TableColumn<StageRow>[] = [
              {
                key: 'order',
                header: 'Order',
                width: '72px',
                render: (stage) => (
                  <span className="font-mono text-[12px] tabular-nums text-[var(--text-muted)]">
                    #{stage.index + 1}
                  </span>
                ),
              },
              {
                key: 'stageName',
                header: 'Stage Name',
                render: (stage) => (
                  <span className="font-medium text-[var(--text-primary)]">
                    {stage.stageName}
                  </span>
                ),
              },
              {
                key: 'category',
                header: 'Category',
                render: (stage) => <StatusDot status={stage.stageCategory} />,
              },
              {
                key: 'probability',
                header: 'Win Probability',
                align: 'right',
                render: (stage) => (
                  <span className="font-medium tabular-nums text-[var(--text-secondary)]">
                    {stage.probability ?? 0}%
                  </span>
                ),
              },
              {
                key: 'activeDeals',
                header: 'Active Deals',
                align: 'right',
                render: (stage) => {
                  const metrics = stageDealMetrics.get(stage.id) ?? {
                    count: 0,
                    openValue: 0,
                  };
                  return (
                    <span className="tabular-nums text-[var(--text-secondary)]">
                      {metrics.count}
                    </span>
                  );
                },
              },
              {
                key: 'openValue',
                header: 'Open Value',
                align: 'right',
                render: (stage) => {
                  const metrics = stageDealMetrics.get(stage.id) ?? {
                    count: 0,
                    openValue: 0,
                  };
                  return (
                    <span className="font-medium tabular-nums text-[var(--text-primary)]">
                      {formatCurrency(metrics.openValue, workspace.currencyCode)}
                    </span>
                  );
                },
              },
              ...(canConfigurePipelines
                ? [
                    {
                      key: 'actions',
                      header: '',
                      align: 'right' as const,
                      width: '140px',
                      render: (stage: StageRow) => {
                        const metrics = stageDealMetrics.get(stage.id) ?? {
                          count: 0,
                          openValue: 0,
                        };
                        const hasActiveDeals = metrics.count > 0;
                        return (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={stage.index === 0}
                              onClick={() =>
                                handleReorderStage(
                                  pipeline.id,
                                  stage.id,
                                  'up'
                                )
                              }
                              title="Move Up"
                              aria-label={`Move ${stage.stageName} up`}
                              className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={stage.index === activeStages.length - 1}
                              onClick={() =>
                                handleReorderStage(
                                  pipeline.id,
                                  stage.id,
                                  'down'
                                )
                              }
                              title="Move Down"
                              aria-label={`Move ${stage.stageName} down`}
                              className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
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
                              aria-label={`Edit ${stage.stageName}`}
                              className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--accent)] cursor-pointer"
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
                              aria-label={`Archive ${stage.stageName}`}
                              className={`rounded-[var(--radius-sm)] p-1.5 hover:bg-[var(--surface-subtle)] ${
                                hasActiveDeals
                                  ? 'cursor-not-allowed text-[var(--text-muted)]/40'
                                  : 'cursor-pointer text-[var(--status-proposal)] hover:text-[var(--status-lost)]'
                              }`}
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      },
                    },
                  ]
                : []),
            ];

            return (
              <div
                key={pipeline.id}
                className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-[var(--accent)]">
                      <GitBranch className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                          {pipeline.pipelineName}
                        </h2>
                        {pipeline.isDefault && (
                          <StatusDot status="Default" tone="qualified" />
                        )}
                      </div>
                      <p className="text-[12px] text-[var(--text-secondary)] tabular-nums">
                        {activeStages.length} configured stages
                      </p>
                    </div>
                  </div>

                  {canConfigurePipelines && (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Plus className="h-3.5 w-3.5" />}
                      onClick={() =>
                        setStageModal({
                          pipelineId: pipeline.id,
                          stage: null,
                          nextOrder: activeStages.length + 1,
                        })
                      }
                    >
                      Add Stage
                    </Button>
                  )}
                </div>

                <Table
                  data={rows}
                  columns={columns}
                  rowKey={(s) => s.id}
                  className="border-0 rounded-none"
                />
              </div>
            );
          })}
      </div>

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
