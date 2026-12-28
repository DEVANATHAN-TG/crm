'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  History,
  Info,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  User,
  X,
} from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import { usePipelines } from '@/hooks/usePipelines';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { apiClient, ApiError } from '@/lib/api/client';
import {
  DealWithVersion,
  dealsApi,
  mapDealDto,
  mapDealHistoryDto,
} from '@/lib/api/deals';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  isTaskOverdue,
} from '@/lib/formatters';
import { HistoryRecord, StageCategory, Task } from '@/types/crm';
import { Button, StatusDot, useToast } from '@/components/ui';
import { PermissionGate } from '@/components/shared/PermissionGate';
import { ActivityTimeline } from '@/components/shared/ActivityTimeline';
import { ArchiveConfirmModal } from '@/components/shared/ArchiveConfirmModal';
import { Modal } from '@/components/shared/Modal';
import { DealFormModal } from '@/components/deals/DealFormModal';
import { DealOutcomeModal } from '@/components/deals/DealOutcomeModal';

interface DealTaskItem {
  _id?: string;
  id?: string;
  taskTitle: string;
  status: Task['status'];
  priority: string;
  dueAt: string;
}

interface DealDetailState {
  dealWithVersion: DealWithVersion;
  company: { id: string; companyName: string; industry?: string } | null;
  contact: {
    id: string;
    fullName: string;
    email?: string;
    phone?: string;
  } | null;
  stage: {
    id: string;
    stageName: string;
    stageOrder: number;
    stageCategory: StageCategory;
    probability: number;
  } | null;
  pipeline: { id: string; pipelineName: string } | null;
  histories: HistoryRecord[];
}

function Deal360Content() {
  const params = useParams<{ id: string }>();
  const dealId = params?.id ?? '';
  const { toast } = useToast();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);

  const canEdit = hasAction(permissions, 'Deals', 'Edit');
  const canDelete = hasAction(permissions, 'Deals', 'Delete');
  const canViewTasks = hasAction(permissions, 'Tasks', 'View');

  const { pipelines } = usePipelines();
  const { employees } = useEmployeeOptions();

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const [detail, setDetail] = useState<DealDetailState | null>(null);
  const [tasks, setTasks] = useState<DealTaskItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [isConflict, setIsConflict] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [pendingOutcome, setPendingOutcome] = useState<{
    stageId: string;
    category: 'Won' | 'Lost';
  } | null>(null);
  const [isReopenOpen, setIsReopenOpen] = useState(false);
  const [reopenStageId, setReopenStageId] = useState('');
  const [reopenSubmitting, setReopenSubmitting] = useState(false);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const employeeNames = useMemo(() => {
    const map = new Map<string, string>();
    employees.forEach((e) => map.set(e.id, e.fullName));
    return map;
  }, [employees]);

  const reload = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setActionError(null);
    setIsForbidden(false);
    setIsConflict(false);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!dealId) return;
    let active = true;

    dealsApi
      .getDeal(dealId)
      .then((res) => {
        if (!active) return;
        setDetail({
          dealWithVersion: mapDealDto(res.deal),
          company: res.company
            ? {
                id: res.company.id ?? res.company._id ?? '',
                companyName: res.company.companyName,
                industry: res.company.industry,
              }
            : null,
          contact: res.contact
            ? {
                id: res.contact.id ?? res.contact._id ?? '',
                fullName: res.contact.fullName,
                email: res.contact.email,
                phone: res.contact.phone,
              }
            : null,
          stage: res.stage
            ? {
                id: res.stage.id ?? res.stage._id ?? '',
                stageName: res.stage.stageName,
                stageOrder: res.stage.stageOrder,
                stageCategory: res.stage.stageCategory,
                probability: res.stage.probability,
              }
            : null,
          pipeline: res.pipeline
            ? {
                id: res.pipeline.id ?? res.pipeline._id ?? '',
                pipelineName: res.pipeline.pipelineName,
              }
            : null,
          histories: res.histories.map(mapDealHistoryDto),
        });
        setError(null);
        setIsForbidden(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 403) {
          setIsForbidden(true);
        } else if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError('Failed to load deal details.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [dealId, reloadTick]);

  useEffect(() => {
    if (!dealId || !canViewTasks) return;
    let active = true;
    apiClient
      .get<DealTaskItem[]>(
        `/api/tasks?relatedEntityType=Deal&relatedEntityId=${encodeURIComponent(
          dealId
        )}&limit=20`
      )
      .then((res) => {
        if (active && Array.isArray(res)) {
          setTasks(res);
        }
      })
      .catch(() => {
        // Non-fatal if tasks cannot be loaded
      });
    return () => {
      active = false;
    };
  }, [dealId, canViewTasks, reloadTick]);

  const pipelineStages = useMemo(() => {
    const pid = detail?.dealWithVersion.deal.pipelineId;
    if (!pid) return [];
    const found = pipelines.find((p) => p.id === pid);
    if (!found) return [];
    return [...found.stages].sort((a, b) => a.stageOrder - b.stageOrder);
  }, [detail, pipelines]);

  const openStages = useMemo(
    () => pipelineStages.filter((s) => s.stageCategory === 'Open'),
    [pipelineStages]
  );

  const handleStageClick = async (stageId: string, category: StageCategory) => {
    if (!detail || !canEdit || detail.dealWithVersion.deal.isArchived) return;
    if (detail.dealWithVersion.deal.dealStageId === stageId) return;

    if (category === 'Won' || category === 'Lost') {
      setPendingOutcome({ stageId, category });
      return;
    }

    if (detail.dealWithVersion.deal.closureStatus !== 'Open') {
      setReopenStageId(stageId);
      setIsReopenOpen(true);
      return;
    }

    setActionError(null);
    try {
      await dealsApi.moveStage(dealId, { dealStageId: stageId });
      toast({
        variant: 'success',
        title: 'Stage updated',
        description: 'Deal stage has been updated.',
      });
      reload();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'VERSION_CONFLICT') {
        setIsConflict(true);
      }
      const message =
        err instanceof ApiError ? err.message : 'Failed to move deal stage.';
      setActionError(message);
      toast({ variant: 'error', title: 'Move failed', description: message });
    }
  };

  const handleConfirmOutcome = async (
    outcome: 'Won' | 'Lost',
    lostReason?: string
  ) => {
    if (!pendingOutcome) return;
    setActionError(null);
    const chosenStageId =
      pipelineStages.find((s) => s.stageCategory === outcome)?.id ??
      pendingOutcome.stageId;
    setPendingOutcome(null);
    try {
      await dealsApi.moveStage(dealId, {
        dealStageId: chosenStageId,
        ...(lostReason ? { lostReason } : {}),
      });
      toast({
        variant: 'success',
        title: `Deal marked ${outcome}`,
        description: `This deal is now closed as ${outcome}.`,
      });
      reload();
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : 'Failed to update deal outcome.';
      setActionError(message);
      toast({ variant: 'error', title: 'Update failed', description: message });
    }
  };

  const handleReopen = async () => {
    const targetStageId = reopenStageId || openStages[0]?.id;
    if (!targetStageId) return;
    setReopenSubmitting(true);
    setActionError(null);
    try {
      await dealsApi.reopenDeal(dealId, targetStageId);
      setIsReopenOpen(false);
      toast({
        variant: 'success',
        title: 'Deal reopened',
        description: 'The deal is back in an Open stage.',
      });
      reload();
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : 'Failed to reopen deal.';
      setActionError(message);
      toast({ variant: 'error', title: 'Reopen failed', description: message });
    } finally {
      setReopenSubmitting(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!detail) return;
    setActionError(null);
    try {
      if (detail.dealWithVersion.deal.isArchived) {
        await dealsApi.restoreDeal(dealId);
        toast({ variant: 'success', title: 'Deal restored' });
      } else {
        await dealsApi.archiveDeal(dealId);
        toast({ variant: 'success', title: 'Deal archived' });
      }
      setIsArchiveOpen(false);
      reload();
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Failed to update archive status.';
      setActionError(message);
      setIsArchiveOpen(false);
      toast({ variant: 'error', title: 'Action failed', description: message });
    }
  };

  if (isForbidden) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-lost)]/10 text-[var(--status-lost)]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          Access Restricted
        </h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          You do not have permission to view this deal.
        </p>
        <Link href="/deals" className="mt-4 inline-block">
          <Button variant="secondary" icon={<ArrowLeft className="h-4 w-4" />}>
            Back to Deals
          </Button>
        </Link>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)]" />
        <div className="h-16 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)]" />
        <div className="h-64 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)]" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <AlertCircle className="mx-auto mb-3 h-10 w-10 text-[var(--status-lost)]" />
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          Unable to load deal
        </h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          {error ?? 'Deal not found.'}
        </p>
        <div className="mt-4 flex items-center justify-center gap-2">
          <Link href="/deals">
            <Button variant="secondary" icon={<ArrowLeft className="h-4 w-4" />}>
              Back to Deals
            </Button>
          </Link>
          <Button onClick={reload} icon={<RefreshCw className="h-4 w-4" />}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const { deal, version } = detail.dealWithVersion;
  const ownerName = deal.assignedEmployeeId
    ? (employeeNames.get(deal.assignedEmployeeId) ?? 'Assigned')
    : 'Unassigned';

  return (
    <PermissionGate module="Deals" action="View">
      <div className="space-y-5">
        {/* Top bar */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <Link
              href="/deals"
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Deals
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">
                {deal.dealName}
              </h1>
              <StatusDot
                status={deal.closureStatus}
                tone={
                  deal.closureStatus === 'Won'
                    ? 'won'
                    : deal.closureStatus === 'Lost'
                    ? 'lost'
                    : 'proposal'
                }
              />
              {deal.isArchived && (
                <StatusDot status="Archived" tone="muted" />
              )}
            </div>
            <p className="text-[13px] text-[var(--text-secondary)]">
              {detail.pipeline?.pipelineName ?? 'Pipeline'} ·{' '}
              <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                {formatCurrency(deal.dealValue, workspace.currencyCode)}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit &&
              !deal.isArchived &&
              deal.closureStatus !== 'Open' &&
              openStages.length > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setReopenStageId(openStages[0].id);
                    setIsReopenOpen(true);
                  }}
                  icon={<RotateCcw className="h-3.5 w-3.5" />}
                >
                  Reopen Deal
                </Button>
              )}
            {canEdit && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setIsFormOpen(true)}
                icon={<Edit3 className="h-3.5 w-3.5" />}
              >
                Edit
              </Button>
            )}
            {canDelete && (
              <Button
                variant={deal.isArchived ? 'secondary' : 'danger'}
                size="sm"
                onClick={() => setIsArchiveOpen(true)}
                icon={
                  deal.isArchived ? (
                    <RotateCcw className="h-3.5 w-3.5" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" />
                  )
                }
              >
                {deal.isArchived ? 'Restore' : 'Archive'}
              </Button>
            )}
          </div>
        </div>

        {(isConflict || actionError) && (
          <div className="flex items-start justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-[13px] text-[var(--status-lost)]">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {isConflict
                  ? 'This record was changed by someone else. Reload and try again.'
                  : actionError}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {isConflict && (
                <Button size="sm" variant="secondary" onClick={reload}>
                  Reload
                </Button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setIsConflict(false);
                }}
                aria-label="Dismiss alert"
                className="rounded p-0.5 hover:bg-[var(--status-lost)]/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Stage Progression Bar */}
        {pipelineStages.length > 0 && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Stage Progression
              </h2>
              {detail.stage && (
                <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                  Probability: {detail.stage.probability}%
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {pipelineStages.map((stage) => {
                const isCurrent = stage.id === deal.dealStageId;
                const isCurrentOrder = detail.stage?.stageOrder ?? 0;
                const isCompleted =
                  deal.closureStatus === 'Won'
                    ? stage.stageCategory !== 'Lost'
                    : stage.stageOrder < isCurrentOrder &&
                      stage.stageCategory === 'Open';

                return (
                  <button
                    key={stage.id}
                    type="button"
                    disabled={!canEdit || deal.isArchived}
                    onClick={() =>
                      void handleStageClick(stage.id, stage.stageCategory)
                    }
                    className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-3 py-2 text-[12px] font-medium transition-colors ${
                      isCurrent
                        ? stage.stageCategory === 'Won'
                          ? 'border-[var(--status-won)] bg-[var(--status-won)]/10 text-[var(--status-won)]'
                          : stage.stageCategory === 'Lost'
                          ? 'border-[var(--status-lost)] bg-[var(--status-lost)]/10 text-[var(--status-lost)]'
                          : 'border-[var(--accent)] bg-[var(--accent-subtle)] text-[var(--accent)]'
                        : isCompleted
                        ? 'border-[var(--status-won)]/30 bg-[var(--surface-subtle)] text-[var(--text-primary)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
                    } ${canEdit && !deal.isArchived ? 'cursor-pointer' : 'cursor-default opacity-80'}`}
                  >
                    {isCurrent || isCompleted ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <Circle className="h-3.5 w-3.5" />
                    )}
                    <span>{stage.stageName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Overview */}
          <div className="space-y-5 lg:col-span-2">
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
              <div className="mb-4 flex items-center gap-2">
                <Info className="h-4 w-4 text-[var(--text-muted)]" />
                <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Overview
                </h2>
              </div>

              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                    Company
                  </dt>
                  <dd className="mt-1 flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-primary)]">
                    <Building2 className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    {detail.company ? (
                      <Link
                        href={`/customers/${detail.company.id}`}
                        className="hover:text-[var(--accent)]"
                      >
                        {detail.company.companyName}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                    Primary Contact
                  </dt>
                  <dd className="mt-1 flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-primary)]">
                    <User className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    {detail.contact ? (
                      <span>
                        {detail.contact.fullName}
                        {detail.contact.email
                          ? ` (${detail.contact.email})`
                          : ''}
                      </span>
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                    Deal Value
                  </dt>
                  <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatCurrency(deal.dealValue, workspace.currencyCode)}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                    Expected Close Date
                  </dt>
                  <dd className="mt-1 flex items-center gap-1.5 text-[13px] text-[var(--text-primary)]">
                    <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    {deal.expectedClosingDate
                      ? formatDate(deal.expectedClosingDate, workspace.timeZone)
                      : '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                    Owner
                  </dt>
                  <dd className="mt-1 text-[13px] text-[var(--text-primary)]">
                    {ownerName}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                    Service / Product
                  </dt>
                  <dd className="mt-1 text-[13px] text-[var(--text-primary)]">
                    {deal.serviceProduct || '—'}
                  </dd>
                </div>

                {deal.closedAt && (
                  <div>
                    <dt className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                      Closed At
                    </dt>
                    <dd className="mt-1 text-[13px] text-[var(--text-primary)]">
                      {formatDateTime(deal.closedAt, workspace.timeZone)}
                    </dd>
                  </div>
                )}

                {deal.closureStatus === 'Lost' && deal.lostReason && (
                  <div className="sm:col-span-2 rounded-[var(--radius-sm)] border border-[var(--status-lost)]/25 bg-[var(--status-lost)]/5 p-3">
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--status-lost)]">
                      Lost Reason
                    </dt>
                    <dd className="mt-1 text-[13px] text-[var(--text-primary)]">
                      {deal.lostReason}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {/* Activity & Audit History */}
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
              <div className="mb-4 flex items-center gap-2">
                <History className="h-4 w-4 text-[var(--text-muted)]" />
                <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Activity &amp; Audit History
                </h2>
              </div>
              <ActivityTimeline
                histories={detail.histories}
                interactions={[]}
              />
            </div>
          </div>

          {/* Linked Tasks */}
          <div className="space-y-5">
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[var(--text-muted)]" />
                  <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                    Linked Tasks
                  </h2>
                </div>
                <span className="text-[12px] text-[var(--text-muted)]">
                  {tasks.length}
                </span>
              </div>

              {!canViewTasks ? (
                <p className="text-[12px] text-[var(--text-muted)]">
                  You do not have permission to view tasks.
                </p>
              ) : tasks.length === 0 ? (
                <p className="text-[12px] text-[var(--text-muted)]">
                  No tasks linked to this deal yet.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {tasks.map((task) => {
                    const id = task.id ?? task._id ?? task.taskTitle;
                    const overdue = isTaskOverdue(
                      task.dueAt,
                      task.status,
                      now
                    );
                    return (
                      <li
                        key={id}
                        className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[13px] font-medium text-[var(--text-primary)]">
                            {task.taskTitle}
                          </span>
                          <StatusDot
                            status={overdue ? 'Overdue' : task.status}
                            tone={
                              task.status === 'Completed'
                                ? 'won'
                                : overdue
                                ? 'lost'
                                : 'muted'
                            }
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                          Due {formatDateTime(task.dueAt, workspace.timeZone)} ·{' '}
                          {task.priority}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* Modals */}
        {isFormOpen && (
          <DealFormModal
            isOpen={isFormOpen}
            onClose={() => setIsFormOpen(false)}
            initialDeal={deal}
            expectedVersion={version}
            onSaved={() => {
              toast({
                variant: 'success',
                title: 'Deal updated',
                description: 'Your changes have been saved.',
              });
              reload();
            }}
          />
        )}

        {pendingOutcome && (
          <DealOutcomeModal
            isOpen={!!pendingOutcome}
            onClose={() => setPendingOutcome(null)}
            deal={deal}
            initialOutcome={pendingOutcome.category}
            onConfirm={(outcome, lostReason) =>
              void handleConfirmOutcome(outcome, lostReason)
            }
          />
        )}

        <Modal
          isOpen={isReopenOpen}
          onClose={() => setIsReopenOpen(false)}
          ariaLabel="Reopen Deal"
          isSubmitting={reopenSubmitting}
          maxWidthClassName="max-w-md"
          panelClassName="rounded-[var(--radius-md)] shadow-[var(--shadow-popover)]"
        >
              <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  Reopen Deal
                </h2>
                <button
                  type="button"
                  onClick={() => setIsReopenOpen(false)}
                  aria-label="Close modal"
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-4 p-5">
                <p className="text-[13px] text-[var(--text-secondary)]">
                  Select an Open stage to reopen <strong>{deal.dealName}</strong>.
                  This will clear its closed status and lost reason.
                </p>
                <div className="space-y-1.5">
                  <label
                    htmlFor="reopen-stage-select"
                    className="block text-[12px] font-medium text-[var(--text-secondary)]"
                  >
                    Target Open Stage
                  </label>
                  <select
                    id="reopen-stage-select"
                    name="reopenStageId"
                    value={reopenStageId}
                    onChange={(e) => setReopenStageId(e.target.value)}
                    className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    {openStages.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.stageName} ({s.probability}%)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
                  <Button
                    variant="secondary"
                    onClick={() => setIsReopenOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={() => void handleReopen()}
                    disabled={reopenSubmitting || !reopenStageId}
                  >
                    {reopenSubmitting ? 'Reopening...' : 'Reopen Deal'}
                  </Button>
                </div>
              </div>
        </Modal>

        {isArchiveOpen && (
          <ArchiveConfirmModal
            isOpen={isArchiveOpen}
            onClose={() => setIsArchiveOpen(false)}
            onConfirm={() => void handleConfirmArchive()}
            entityType="Deal"
            entityName={deal.dealName}
            isCurrentlyArchived={deal.isArchived}
          />
        )}
      </div>
    </PermissionGate>
  );
}

export default function Deal360Page() {
  return (
    <Suspense
      fallback={
        <div className="h-[400px] animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)]" />
      }
    >
      <Deal360Content />
    </Suspense>
  );
}
