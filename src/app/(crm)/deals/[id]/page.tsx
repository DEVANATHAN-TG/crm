'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  History,
  Info,
  ShieldAlert,
  User,
  XCircle,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  canAccessRecord,
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import {
  appendAuditLog,
  appendHistory,
  logInteraction,
  moveDealStage,
  toggleTaskComplete,
  updateDeal,
} from '@/store/slices/crmSlice';
import {
  CustomerInteraction,
  Deal,
  HistoryRecord,
  SecurityAuditLog,
} from '@/types/crm';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  isTaskOverdue,
} from '@/lib/formatters';
import { Button, StatusDot } from '@/components/ui';
import { PermissionGate } from '@/components/shared/PermissionGate';
import { ActivityTimeline } from '@/components/shared/ActivityTimeline';
import { InteractionModal } from '@/components/shared/InteractionModal';
import { DealFormModal } from '@/components/deals/DealFormModal';
import { DealOutcomeModal } from '@/components/deals/DealOutcomeModal';

let dealDetailHistSeq = 1;
function createDealDetailHistory(
  entityId: string,
  actionType: string,
  performedBy: string,
  previousValue?: string,
  newValue?: string
): HistoryRecord {
  const id = `hist_deal_det_${dealDetailHistSeq++}`;
  return {
    id,
    entityType: 'Deal',
    entityId,
    actionType,
    previousValue,
    newValue,
    performedBy,
    createdAt: new Date().toISOString(),
  };
}

let dealDetailAuditSeq = 1;
function createDealDetailAudit(
  actorId: string,
  action: string,
  targetId: string,
  previousValue?: string,
  newValue?: string
): SecurityAuditLog {
  const id = `audit_deal_det_${dealDetailAuditSeq++}`;
  return {
    id,
    actorId,
    action,
    targetCollection: 'deals',
    targetId,
    previousValue,
    newValue,
    createdAt: new Date().toISOString(),
  };
}

function Deal360Content() {
  const params = useParams<{ id: string }>();
  const dealId = params?.id ?? '';
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const dispatch = useAppDispatch();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const employees = useAppSelector((s) => s.employees.employees);
  const reportingHierarchy = useAppSelector(
    (s) => s.employees.reportingHierarchy
  );
  const deals = useAppSelector((s) => s.crm.deals);
  const companies = useAppSelector((s) => s.crm.companies);
  const contacts = useAppSelector((s) => s.crm.contacts);
  const pipelines = useAppSelector((s) => s.crm.pipelines);
  const tasks = useAppSelector((s) => s.crm.tasks);
  const histories = useAppSelector((s) => s.crm.histories);
  const interactions = useAppSelector((s) => s.crm.interactions);
  const auditLogs = useAppSelector((s) => s.crm.auditLogs);

  const canViewDeals = hasAction(permissions, 'Deals', 'View');
  const canEditDeals = hasAction(permissions, 'Deals', 'Edit');

  const [activeTab, setActiveTab] = useState<'overview' | 'tasks' | 'activity'>(
    'overview'
  );
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [outcomeModal, setOutcomeModal] = useState<'Won' | 'Lost' | null>(null);
  const [interactionModalOpen, setInteractionModalOpen] = useState(false);

  const deal = useMemo(
    () => deals.find((d) => d.id === dealId),
    [deals, dealId]
  );

  const isAuthorized =
    canViewDeals &&
    Boolean(deal) &&
    canAccessRecord({
      permissions,
      currentUserId: currentUser.id,
      module: 'Deals',
      ownerId: deal?.assignedEmployeeId,
      assignedToId: deal?.assignedEmployeeId,
      reportingHierarchy,
      employees,
    });

  const pipeline = useMemo(
    () => pipelines.find((p) => p.id === deal?.pipelineId),
    [pipelines, deal?.pipelineId]
  );

  const orderedStages = useMemo(
    () =>
      pipeline?.stages
        .filter((s) => !s.isArchived)
        .sort((a, b) => a.stageOrder - b.stageOrder) ?? [],
    [pipeline]
  );

  const currentStage = useMemo(
    () => orderedStages.find((s) => s.id === deal?.dealStageId),
    [orderedStages, deal?.dealStageId]
  );

  const company = useMemo(
    () => companies.find((c) => c.id === deal?.companyId),
    [companies, deal?.companyId]
  );

  const contact = useMemo(
    () => contacts.find((c) => c.id === deal?.contactId),
    [contacts, deal?.contactId]
  );

  const linkedTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          !t.isArchived &&
          t.relatedEntityType === 'Deal' &&
          t.relatedEntityId === dealId
      ),
    [tasks, dealId]
  );

  const dealHistories = useMemo(
    () =>
      histories
        .filter((h) => h.entityType === 'Deal' && h.entityId === dealId)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        ),
    [histories, dealId]
  );

  const dealCompanyId = deal?.companyId;

  const dealInteractions = useMemo(
    () =>
      interactions
        .filter(
          (i) =>
            i.dealId === dealId ||
            (dealCompanyId &&
              i.entityType === 'Company' &&
              i.entityId === dealCompanyId)
        )
        .sort(
          (a, b) =>
            new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
        ),
    [interactions, dealId, dealCompanyId]
  );

  const getEmployeeName = (employeeId?: string) =>
    employees.find((e) => e.id === employeeId)?.fullName ?? 'Unassigned';

  if (!canViewDeals || !deal || !isAuthorized) {
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-lost)]/10 text-[var(--status-lost)]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-[16px] font-semibold text-[var(--text-primary)]">
          {!deal ? 'Deal Not Found' : 'Access Restricted'}
        </h1>
        <p className="mt-1.5 text-[13px] text-[var(--text-secondary)]">
          {!deal
            ? `Deal "${dealId}" could not be found in ${workspace.companyName}.`
            : 'You do not have permission or record visibility scope to view this deal.'}
        </p>
        <Link
          href="/deals"
          className="mt-5 inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)] px-4 py-2 text-[13px] font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Deals
        </Link>
      </div>
    );
  }

  const stageProbability = currentStage?.probability ?? 0;
  const weightedForecast = (deal.dealValue * stageProbability) / 100;

  const handleStageSelect = (targetStageId: string) => {
    if (!canEditDeals || deal.isArchived || deal.dealStageId === targetStageId) {
      return;
    }
    const targetStage = orderedStages.find((s) => s.id === targetStageId);
    if (!targetStage) return;

    if (
      targetStage.stageCategory === 'Won' ||
      targetStage.stageCategory === 'Lost'
    ) {
      setOutcomeModal(targetStage.stageCategory);
      return;
    }

    const nowIso = new Date().toISOString();
    const prevName = currentStage?.stageName ?? deal.dealStageId;
    dispatch(
      moveDealStage({
        dealId: deal.id,
        dealStageId: targetStageId,
        closureStatus: 'Open',
        closedAt: undefined,
        lostReason: undefined,
        updatedAt: nowIso,
      })
    );
    dispatch(
      appendHistory(
        createDealDetailHistory(
          deal.id,
          'Stage Moved',
          currentUser.id,
          prevName,
          targetStage.stageName
        )
      )
    );
  };

  const handleConfirmOutcome = (outcome: 'Won' | 'Lost', lostReason?: string) => {
    const outcomeStage = orderedStages.find((s) => s.stageCategory === outcome);
    const finalStageId = outcomeStage?.id ?? deal.dealStageId;
    const nowIso = new Date().toISOString();

    dispatch(
      moveDealStage({
        dealId: deal.id,
        dealStageId: finalStageId,
        closureStatus: outcome,
        lostReason: outcome === 'Lost' ? lostReason : undefined,
        closedAt: nowIso,
        updatedAt: nowIso,
      })
    );

    dispatch(
      appendHistory(
        createDealDetailHistory(
          deal.id,
          outcome === 'Won' ? 'Deal Closed Won' : 'Deal Closed Lost',
          currentUser.id,
          `${currentStage?.stageName ?? deal.dealStageId} (${deal.closureStatus})`,
          outcome === 'Won'
            ? `Closed Won | Value: ${formatCurrency(deal.dealValue, workspace.currencyCode)}`
            : `Closed Lost | Reason: ${lostReason}`
        )
      )
    );

    dispatch(
      appendAuditLog(
        createDealDetailAudit(
          currentUser.id,
          outcome === 'Won' ? 'DEAL_CLOSED_WON' : 'DEAL_CLOSED_LOST',
          deal.id,
          `closureStatus: ${deal.closureStatus}`,
          outcome === 'Won'
            ? 'closureStatus: Won'
            : `closureStatus: Lost | lostReason: ${lostReason}`
        )
      )
    );
  };

  const handleSaveEdit = (updated: Deal) => {
    dispatch(updateDeal(updated));
    dispatch(
      appendHistory(
        createDealDetailHistory(
          updated.id,
          'Deal Updated',
          currentUser.id,
          `${deal.dealName} (${formatCurrency(deal.dealValue, workspace.currencyCode)})`,
          `${updated.dealName} (${formatCurrency(updated.dealValue, workspace.currencyCode)})`
        )
      )
    );
  };

  const handleToggleTaskStatus = (taskId: string) => {
    dispatch(toggleTaskComplete({ taskId }));
  };

  const handleAddInteraction = (interaction: CustomerInteraction) => {
    dispatch(logInteraction({ ...interaction, dealId: deal.id }));
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <Link
          href="/deals"
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--accent)] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Deals
        </Link>

        <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                {deal.dealName}
              </h1>
              <StatusDot status={deal.closureStatus} />
              {deal.isArchived && <StatusDot status="Archived" />}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-4 text-[13px] text-[var(--text-secondary)]">
              <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                {formatCurrency(deal.dealValue, workspace.currencyCode)}
              </span>
              <span className="tabular-nums">
                Probability: <strong>{stageProbability}%</strong>
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                Close: {formatDate(deal.expectedClosingDate, workspace.timeZone)}
              </span>
              {company && (
                <Link
                  href={`/customers/${company.id}`}
                  className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  {company.companyName}
                </Link>
              )}
              {contact && (
                <span className="inline-flex items-center gap-1">
                  <User className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  {contact.fullName}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PermissionGate module="Deals" action="Edit">
              <Button
                variant="secondary"
                size="md"
                icon={<Edit3 className="h-3.5 w-3.5" />}
                onClick={() => setEditModalOpen(true)}
              >
                Edit Deal
              </Button>

              {!deal.isArchived && deal.closureStatus === 'Open' && (
                <>
                  <Button
                    variant="secondary"
                    size="md"
                    icon={<CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-won)]" />}
                    onClick={() => setOutcomeModal('Won')}
                  >
                    Mark Won
                  </Button>
                  <Button
                    variant="danger"
                    size="md"
                    icon={<XCircle className="h-3.5 w-3.5" />}
                    onClick={() => setOutcomeModal('Lost')}
                  >
                    Mark Lost
                  </Button>
                </>
              )}
            </PermissionGate>
          </div>
        </div>

        {/* Interactive Pipeline Stage Progress Bar */}
        <div className="mt-6 border-t border-[var(--border)] pt-4">
          <div className="mb-2 flex items-center justify-between text-[12px]">
            <span className="font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {pipeline?.pipelineName ?? 'Pipeline'} Stage Progression
            </span>
            <span className="text-[var(--text-secondary)]">
              Weighted Forecast:{' '}
              <strong className="tabular-nums text-[var(--accent)]">
                {formatCurrency(weightedForecast, workspace.currencyCode)}
              </strong>
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {orderedStages.map((stg) => {
              const isActive = deal.dealStageId === stg.id;
              const disabled = !canEditDeals || deal.isArchived;

              return (
                <button
                  key={stg.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleStageSelect(stg.id)}
                  className={`rounded-[var(--radius-sm)] border px-3 py-2 text-left text-[12px] transition-colors ${
                    isActive
                      ? stg.stageCategory === 'Won'
                        ? 'border-[var(--status-won)] bg-[var(--status-won)] text-white'
                        : stg.stageCategory === 'Lost'
                        ? 'border-[var(--status-lost)] bg-[var(--status-lost)] text-white'
                        : 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]'
                      : disabled
                      ? 'cursor-not-allowed border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)]'
                      : 'cursor-pointer border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:bg-[var(--accent-tint)]/50'
                  }`}
                >
                  <p className="truncate font-semibold">{stg.stageName}</p>
                  <p
                    className={`text-[11px] tabular-nums ${
                      isActive ? 'text-white/80' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {stg.probability ?? 0}% probability
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 360° Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--border)]">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`relative inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-medium transition-colors cursor-pointer ${
            activeTab === 'overview'
              ? 'text-[var(--text-primary)] after:absolute after:inset-x-0 after:bottom-[-1px] after:h-[2px] after:bg-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Info className="h-3.5 w-3.5" />
          Overview
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('tasks')}
          className={`relative inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-medium transition-colors cursor-pointer ${
            activeTab === 'tasks'
              ? 'text-[var(--text-primary)] after:absolute after:inset-x-0 after:bottom-[-1px] after:h-[2px] after:bg-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          Tasks ({linkedTasks.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('activity')}
          className={`relative inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-medium transition-colors cursor-pointer ${
            activeTab === 'activity'
              ? 'text-[var(--text-primary)] after:absolute after:inset-x-0 after:bottom-[-1px] after:h-[2px] after:bg-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <History className="h-3.5 w-3.5" />
          Activity & Audit History ({dealInteractions.length + dealHistories.length})
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {deal.closureStatus === 'Lost' && deal.lostReason && (
            <div className="rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/5 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--status-lost)]">
                Deal Closed Lost — Mandatory Lost Reason
              </p>
              <p className="mt-1 text-[13px] text-[var(--text-primary)]">
                {deal.lostReason}
              </p>
            </div>
          )}

          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-6">
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Deal Attributes
            </h2>
            <dl className="mt-4 grid grid-cols-1 gap-4 text-[13px] sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="text-[12px] text-[var(--text-muted)]">
                  Service / Product
                </dt>
                <dd className="mt-1 font-medium text-[var(--text-primary)]">
                  {deal.serviceProduct}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--text-muted)]">
                  Deal Value
                </dt>
                <dd className="mt-1 font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatCurrency(deal.dealValue, workspace.currencyCode)}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--text-muted)]">
                  Weighted Forecast
                </dt>
                <dd className="mt-1 font-semibold tabular-nums text-[var(--accent)]">
                  {formatCurrency(weightedForecast, workspace.currencyCode)} (
                  {stageProbability}%)
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--text-muted)]">
                  Assigned Owner
                </dt>
                <dd className="mt-1 font-medium text-[var(--text-primary)]">
                  {getEmployeeName(deal.assignedEmployeeId)}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--text-muted)]">
                  Created At
                </dt>
                <dd className="mt-1 tabular-nums text-[var(--text-secondary)]">
                  {formatDateTime(deal.createdAt, workspace.timeZone)}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--text-muted)]">
                  Audit Trail Count
                </dt>
                <dd className="mt-1 tabular-nums text-[var(--text-secondary)]">
                  {auditLogs.length} workspace audit logs
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {activeTab === 'tasks' && (
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
          {linkedTasks.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">
              No tasks linked to this deal.
            </p>
          ) : (
            <div className="space-y-3">
              {linkedTasks.map((task) => {
                const done = task.status === 'Completed';
                const overdue = isTaskOverdue(task.dueAt, task.status, now);
                return (
                  <div
                    key={task.id}
                    className="flex items-start gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleTaskStatus(task.id)}
                      className="mt-0.5 text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      {done ? (
                        <CheckCircle2 className="h-4 w-4 text-[var(--status-won)]" />
                      ) : (
                        <Circle className="h-4 w-4" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p
                          className={`text-[13px] font-medium ${
                            done
                              ? 'text-[var(--text-muted)] line-through'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {task.taskTitle}
                        </p>
                        <div className="flex items-center gap-3">
                          {overdue && <StatusDot status="Overdue" />}
                          <StatusDot status={task.priority} />
                          <StatusDot status={task.status} />
                        </div>
                      </div>
                      <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                        Due {formatDateTime(task.dueAt, workspace.timeZone)} ·{' '}
                        Assignee: {getEmployeeName(task.assignedEmployeeId)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'activity' && (
        <ActivityTimeline
          histories={dealHistories}
          interactions={dealInteractions}
          onLogInteraction={() => setInteractionModalOpen(true)}
          canLogInteraction={canEditDeals && !deal.isArchived && Boolean(company)}
        />
      )}

      {/* Edit Deal Modal */}
      {editModalOpen && (
        <DealFormModal
          isOpen={editModalOpen}
          onClose={() => setEditModalOpen(false)}
          initialDeal={deal}
          companies={companies}
          contacts={contacts}
          pipelines={pipelines}
          assignableEmployees={employees.filter((e) => !e.isArchived)}
          onSave={handleSaveEdit}
        />
      )}

      {/* Win / Loss Outcome Modal */}
      {outcomeModal && (
        <DealOutcomeModal
          isOpen={Boolean(outcomeModal)}
          onClose={() => setOutcomeModal(null)}
          deal={deal}
          initialOutcome={outcomeModal}
          onConfirm={handleConfirmOutcome}
        />
      )}

      {/* Log Interaction Modal */}
      {company && (
        <InteractionModal
          isOpen={interactionModalOpen}
          onClose={() => setInteractionModalOpen(false)}
          entityType="Company"
          entityId={company.id}
          entityLabel={`${company.companyName} (${deal.dealName})`}
          onSubmit={handleAddInteraction}
        />
      )}
    </div>
  );
}

export default function Deal360DetailPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-[13px] text-[var(--text-secondary)]">
          Loading...
        </div>
      }
    >
      <Deal360Content />
    </Suspense>
  );
}
