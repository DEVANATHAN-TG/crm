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
import { StatusBadge } from '@/components/shared/StatusBadge';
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
      <div className="mx-auto mt-12 max-w-lg rounded-xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">
          {!deal ? 'Deal Not Found' : 'Access Restricted'}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          {!deal
            ? `Deal "${dealId}" could not be found in ${workspace.companyName}.`
            : 'You do not have permission or record visibility scope to view this deal.'}
        </p>
        <Link
          href="/deals"
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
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
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <Link
          href="/deals"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Deals
        </Link>

        <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold text-slate-900">
                {deal.dealName}
              </h1>
              <StatusBadge status={deal.closureStatus} />
              {deal.isArchived && <StatusBadge status="Archived" />}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span className="text-sm font-bold text-slate-900">
                {formatCurrency(deal.dealValue, workspace.currencyCode)}
              </span>
              <span>
                Probability: <strong>{stageProbability}%</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                Close: {formatDate(deal.expectedClosingDate, workspace.timeZone)}
              </span>
              {company && (
                <Link
                  href={`/customers/${company.id}`}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  {company.companyName}
                </Link>
              )}
              {contact && (
                <span className="inline-flex items-center gap-1">
                  <User className="h-3.5 w-3.5 text-slate-400" />
                  {contact.fullName}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PermissionGate module="Deals" action="Edit">
              <button
                type="button"
                onClick={() => setEditModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Deal
              </button>

              {!deal.isArchived && deal.closureStatus === 'Open' && (
                <>
                  <button
                    type="button"
                    onClick={() => setOutcomeModal('Won')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark Won
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutcomeModal('Lost')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Mark Lost
                  </button>
                </>
              )}
            </PermissionGate>
          </div>
        </div>

        {/* Interactive Pipeline Stage Progress Bar */}
        <div className="mt-6 border-t border-slate-100 pt-4">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold uppercase tracking-wider text-slate-500">
              {pipeline?.pipelineName ?? 'Pipeline'} Stage Progression
            </span>
            <span className="text-slate-500">
              Weighted Forecast:{' '}
              <strong className="text-indigo-700">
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
                  className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    isActive
                      ? stg.stageCategory === 'Won'
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : stg.stageCategory === 'Lost'
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-indigo-600 bg-indigo-600 text-white'
                      : disabled
                      ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50'
                  }`}
                >
                  <p className="truncate font-semibold">{stg.stageName}</p>
                  <p
                    className={`text-[10px] ${
                      isActive ? 'text-white/80' : 'text-slate-400'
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
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'overview'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <Info className="h-3.5 w-3.5" />
          Overview
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('tasks')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'tasks'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          Tasks ({linkedTasks.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('activity')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'activity'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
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
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-rose-800">
                Deal Closed Lost — Mandatory Lost Reason
              </p>
              <p className="mt-1 text-sm text-rose-700">{deal.lostReason}</p>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">
              Deal Attributes
            </h2>
            <dl className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="text-slate-500">Service / Product</dt>
                <dd className="mt-1 font-semibold text-slate-900">
                  {deal.serviceProduct}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Deal Value</dt>
                <dd className="mt-1 font-semibold text-slate-900">
                  {formatCurrency(deal.dealValue, workspace.currencyCode)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Weighted Forecast</dt>
                <dd className="mt-1 font-semibold text-indigo-700">
                  {formatCurrency(weightedForecast, workspace.currencyCode)} (
                  {stageProbability}%)
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Assigned Owner</dt>
                <dd className="mt-1 font-semibold text-slate-900">
                  {getEmployeeName(deal.assignedEmployeeId)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Created At</dt>
                <dd className="mt-1 font-medium text-slate-700">
                  {formatDateTime(deal.createdAt, workspace.timeZone)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Audit Trail Count</dt>
                <dd className="mt-1 font-medium text-slate-700">
                  {auditLogs.length} workspace audit logs
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {activeTab === 'tasks' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          {linkedTasks.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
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
                    className="flex items-start gap-3 rounded-lg border border-slate-100 bg-slate-50/70 p-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleTaskStatus(task.id)}
                      className="mt-0.5 text-slate-400 hover:text-indigo-600"
                    >
                      {done ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <Circle className="h-4 w-4" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p
                          className={`text-xs font-semibold ${
                            done
                              ? 'text-slate-400 line-through'
                              : 'text-slate-900'
                          }`}
                        >
                          {task.taskTitle}
                        </p>
                        <div className="flex items-center gap-1.5">
                          {overdue && (
                            <StatusBadge status="Overdue" tone="rose" />
                          )}
                          <StatusBadge status={task.priority} />
                          <StatusBadge status={task.status} />
                        </div>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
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
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}>
      <Deal360Content />
    </Suspense>
  );
}
