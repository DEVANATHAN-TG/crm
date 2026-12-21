'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowUp,
  Edit3,
  GitBranch,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  Star,
} from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import {
  hasAction,
  hasAuthority,
  selectCurrentPermissions,
} from '@/store/rbac';
import { StageCategory } from '@/types/crm';
import {
  PipelineApiDto,
  PipelineStageApiDto,
  pipelinesApi,
} from '@/lib/api/pipelines';
import { ApiError } from '@/lib/api/client';
import { usePipelines } from '@/hooks/usePipelines';
import { formatCurrency } from '@/lib/formatters';
import {
  Button,
  Input,
  StatusDot,
  Table,
  TableColumn,
  useToast,
} from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { PipelineStageModal } from '@/components/pipelines/PipelineStageModal';

export default function PipelinesConfigurationPage() {
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);
  const { toast } = useToast();
  const { pipelines, isLoading, error, isForbidden, reload } = usePipelines();

  const canViewPipelines = hasAction(permissions, 'Pipelines', 'View');
  const canConfigurePipelines =
    hasAuthority(permissions, 'Manage Pipeline Configuration') ||
    hasAction(permissions, 'Pipelines', 'Configure') ||
    hasAction(permissions, 'Pipelines', 'Edit');

  const [newPipelineName, setNewPipelineName] = useState('');
  const [creatingPipeline, setCreatingPipeline] = useState(false);
  const [renamingPipeline, setRenamingPipeline] = useState<{
    pipeline: PipelineApiDto;
    name: string;
  } | null>(null);

  const [stageModal, setStageModal] = useState<{
    pipelineId: string;
    stage?: PipelineStageApiDto | null;
    nextOrder: number;
  } | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [versionConflict, setVersionConflict] = useState(false);
  const [isMutating, setIsMutating] = useState(false);

  const handleApiError = (err: unknown, fallback: string) => {
    if (err instanceof ApiError) {
      if (err.status === 409 && err.code === 'VERSION_CONFLICT') {
        setVersionConflict(true);
        setBannerError(
          'This record was changed by someone else. Reload and try again.'
        );
      } else {
        setBannerError(err.message);
      }
    } else {
      setBannerError(fallback);
    }
  };

  if (!canViewPipelines || isForbidden) {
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

  const handleCreatePipeline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfigurePipelines || !newPipelineName.trim()) return;

    setIsMutating(true);
    setBannerError(null);
    setVersionConflict(false);
    try {
      await pipelinesApi.createPipeline(newPipelineName.trim());
      setNewPipelineName('');
      setCreatingPipeline(false);
      toast({ title: 'Pipeline created', variant: 'success' });
      reload();
    } catch (err) {
      handleApiError(err, 'Failed to create pipeline.');
    } finally {
      setIsMutating(false);
    }
  };

  const handleRenamePipeline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingPipeline || !renamingPipeline.name.trim()) return;

    setIsMutating(true);
    setBannerError(null);
    setVersionConflict(false);
    try {
      await pipelinesApi.updatePipeline(renamingPipeline.pipeline.id, {
        pipelineName: renamingPipeline.name.trim(),
        expectedVersion: renamingPipeline.pipeline.version,
      });
      setRenamingPipeline(null);
      toast({ title: 'Pipeline renamed', variant: 'success' });
      reload();
    } catch (err) {
      handleApiError(err, 'Failed to rename pipeline.');
    } finally {
      setIsMutating(false);
    }
  };

  const handleSetDefault = async (pipeline: PipelineApiDto) => {
    if (!canConfigurePipelines || pipeline.isDefault) return;

    setIsMutating(true);
    setBannerError(null);
    setVersionConflict(false);
    try {
      await pipelinesApi.updatePipeline(pipeline.id, {
        isDefault: true,
        expectedVersion: pipeline.version,
      });
      toast({
        title: `"${pipeline.pipelineName}" set as default`,
        variant: 'success',
      });
      reload();
    } catch (err) {
      handleApiError(err, 'Failed to set default pipeline.');
    } finally {
      setIsMutating(false);
    }
  };

  const handleArchivePipeline = async (pipeline: PipelineApiDto) => {
    if (!canConfigurePipelines) return;

    setIsMutating(true);
    setBannerError(null);
    setVersionConflict(false);
    try {
      await pipelinesApi.archivePipeline(pipeline.id);
      toast({ title: `Archived "${pipeline.pipelineName}"`, variant: 'success' });
      reload();
    } catch (err) {
      handleApiError(err, 'Failed to archive pipeline.');
    } finally {
      setIsMutating(false);
    }
  };

  const handleSaveStage = async (payload: {
    pipelineId: string;
    stageId?: string;
    stageName: string;
    stageOrder: number;
    stageCategory: StageCategory;
    probability: number;
    expectedVersion?: number;
  }) => {
    if (payload.stageId) {
      await pipelinesApi.updateStage(payload.pipelineId, payload.stageId, {
        stageName: payload.stageName,
        stageOrder: payload.stageOrder,
        stageCategory: payload.stageCategory,
        probability: payload.probability,
        expectedVersion: payload.expectedVersion ?? 0,
      });
      toast({ title: 'Stage updated', variant: 'success' });
    } else {
      await pipelinesApi.createStage(payload.pipelineId, {
        stageName: payload.stageName,
        stageOrder: payload.stageOrder,
        stageCategory: payload.stageCategory,
        probability: payload.probability,
      });
      toast({ title: 'Stage added', variant: 'success' });
    }
    reload();
  };

  const handleReorderStage = async (
    pipeline: PipelineApiDto,
    stageId: string,
    direction: 'up' | 'down'
  ) => {
    if (!canConfigurePipelines) return;
    const ordered = [...pipeline.stages].sort((a, b) => a.stageOrder - b.stageOrder);
    const idx = ordered.findIndex((s) => s.id === stageId);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || swapIdx < 0 || swapIdx >= ordered.length) return;

    const nextIds = ordered.map((s) => s.id);
    const temp = nextIds[idx];
    nextIds[idx] = nextIds[swapIdx];
    nextIds[swapIdx] = temp;

    setIsMutating(true);
    setBannerError(null);
    setVersionConflict(false);
    try {
      await pipelinesApi.reorderStages(pipeline.id, nextIds);
      reload();
    } catch (err) {
      handleApiError(err, 'Failed to reorder stages.');
    } finally {
      setIsMutating(false);
    }
  };

  const handleArchiveStage = async (
    pipelineId: string,
    stage: PipelineStageApiDto
  ) => {
    if (!canConfigurePipelines) return;

    setIsMutating(true);
    setBannerError(null);
    setVersionConflict(false);
    try {
      await pipelinesApi.archiveStage(pipelineId, stage.id);
      toast({ title: `Archived stage "${stage.stageName}"`, variant: 'success' });
      reload();
    } catch (err) {
      handleApiError(err, 'Failed to archive stage.');
    } finally {
      setIsMutating(false);
    }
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

      {(error || bannerError) && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-[13px] text-[var(--status-lost)]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{bannerError ?? error}</span>
          </div>
          <div className="flex items-center gap-2">
            {(versionConflict || error) && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setBannerError(null);
                  setVersionConflict(false);
                  reload();
                }}
                icon={<RefreshCw className="h-3 w-3" />}
              >
                Reload
              </Button>
            )}
            {bannerError && !versionConflict && (
              <button
                type="button"
                onClick={() => setBannerError(null)}
                className="text-[12px] font-semibold hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            )}
          </div>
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
          <Button type="submit" variant="primary" size="md" disabled={isMutating}>
            {isMutating ? 'Creating...' : 'Create Pipeline'}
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

      {renamingPipeline && (
        <form
          onSubmit={handleRenamePipeline}
          className="flex flex-wrap items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4"
        >
          <div className="min-w-[260px] flex-1">
            <Input
              type="text"
              required
              value={renamingPipeline.name}
              onChange={(e) =>
                setRenamingPipeline((prev) =>
                  prev ? { ...prev, name: e.target.value } : null
                )
              }
              placeholder="Pipeline name"
            />
          </div>
          <Button type="submit" variant="primary" size="md" disabled={isMutating}>
            Save Name
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => setRenamingPipeline(null)}
          >
            Cancel
          </Button>
        </form>
      )}

      {isLoading ? (
        <div className="space-y-4">
          <div className="h-56 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]" />
          <div className="h-44 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]" />
        </div>
      ) : (
        <div className="space-y-6">
          {pipelines.map((pipeline) => {
            const activeStages = [...pipeline.stages].sort(
              (a, b) => a.stageOrder - b.stageOrder
            );

            type StageRow = PipelineStageApiDto & { index: number };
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
                render: (stage) => (
                  <span className="tabular-nums text-[var(--text-secondary)]">
                    {stage.activeDealCount}
                  </span>
                ),
              },
              {
                key: 'openValue',
                header: 'Open Value',
                align: 'right',
                render: (stage) => (
                  <span className="font-medium tabular-nums text-[var(--text-primary)]">
                    {formatCurrency(stage.openValue, workspace.currencyCode)}
                  </span>
                ),
              },
              ...(canConfigurePipelines
                ? [
                    {
                      key: 'actions',
                      header: '',
                      align: 'right' as const,
                      width: '140px',
                      render: (stage: StageRow) => {
                        return (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={stage.index === 0 || isMutating}
                              onClick={() =>
                                void handleReorderStage(
                                  pipeline,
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
                              disabled={
                                stage.index === activeStages.length - 1 ||
                                isMutating
                              }
                              onClick={() =>
                                void handleReorderStage(
                                  pipeline,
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
                              disabled={isMutating}
                              onClick={() =>
                                void handleArchiveStage(pipeline.id, stage)
                              }
                              title="Archive Stage"
                              aria-label={`Archive ${stage.stageName}`}
                              className="rounded-[var(--radius-sm)] p-1.5 text-[var(--status-proposal)] hover:bg-[var(--surface-subtle)] hover:text-[var(--status-lost)] cursor-pointer"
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
                    <div className="flex flex-wrap items-center gap-2">
                      {!pipeline.isDefault && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isMutating}
                          icon={<Star className="h-3.5 w-3.5" />}
                          onClick={() => void handleSetDefault(pipeline)}
                        >
                          Set Default
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isMutating}
                        icon={<Edit3 className="h-3.5 w-3.5" />}
                        onClick={() =>
                          setRenamingPipeline({
                            pipeline,
                            name: pipeline.pipelineName,
                          })
                        }
                      >
                        Rename
                      </Button>
                      {!pipeline.isDefault && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isMutating}
                          icon={<Archive className="h-3.5 w-3.5" />}
                          onClick={() => void handleArchivePipeline(pipeline)}
                        >
                          Archive
                        </Button>
                      )}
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
                    </div>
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
      )}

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
