'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  Briefcase,
  Download,
  Edit3,
  Eye,
  Kanban,
  List,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  canAccessRecord,
  getDirectReportIds,
  getScope,
  getSubordinateIds,
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import {
  addDeal,
  appendAuditLog,
  appendHistory,
  moveDealStage,
  toggleArchiveDeal,
  updateDeal,
} from '@/store/slices/crmSlice';
import { Deal, HistoryRecord, SecurityAuditLog } from '@/types/crm';
import {
  formatCurrency,
  formatDate,
  formatRelativeTime,
} from '@/lib/formatters';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { PermissionGate } from '@/components/shared/PermissionGate';
import { ArchiveConfirmModal } from '@/components/shared/ArchiveConfirmModal';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import { DealFormModal } from '@/components/deals/DealFormModal';
import { DealOutcomeModal } from '@/components/deals/DealOutcomeModal';
import { getScopeVisibleEmployees } from '@/components/dashboard/dashboardFilters';

let dealHistorySeq = 1;
function createDealHistory(
  entityId: string,
  actionType: string,
  performedBy: string,
  previousValue?: string,
  newValue?: string
): HistoryRecord {
  const id = `hist_deal_${dealHistorySeq++}`;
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

let dealAuditSeq = 1;
function createDealAuditLog(
  actorId: string,
  action: string,
  targetId: string,
  previousValue?: string,
  newValue?: string
): SecurityAuditLog {
  const id = `audit_deal_${dealAuditSeq++}`;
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

export default function DealsPage() {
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
  const histories = useAppSelector((s) => s.crm.histories);
  const auditLogs = useAppSelector((s) => s.crm.auditLogs);

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const canViewDeals = hasAction(permissions, 'Deals', 'View');
  const canEditDeals = hasAction(permissions, 'Deals', 'Edit');
  const canAssignDeals = hasAction(permissions, 'Deals', 'Assign');
  const maxAllowedScope = getScope(permissions, 'Deals');

  const activePipelines = useMemo(
    () => pipelines.filter((p) => !p.isArchived),
    [pipelines]
  );

  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [selectedPipelineId, setSelectedPipelineId] = useState<string>(
    activePipelines.find((p) => p.isDefault)?.id ?? activePipelines[0]?.id ?? ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [draggedDealId, setDraggedDealId] = useState<string | null>(null);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<Deal | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Deal | null>(null);
  const [outcomePrompt, setOutcomePrompt] = useState<{
    deal: Deal;
    outcome: 'Won' | 'Lost';
    targetStageId: string;
  } | null>(null);

  const directReportIds = useMemo(
    () => getDirectReportIds(currentUser.id, reportingHierarchy, employees),
    [reportingHierarchy, employees, currentUser.id]
  );

  const subordinateIds = useMemo(
    () => getSubordinateIds(currentUser.id, reportingHierarchy, employees),
    [reportingHierarchy, employees, currentUser.id]
  );

  const accessibleEmployees = useMemo(
    () =>
      getScopeVisibleEmployees(
        employees,
        maxAllowedScope,
        currentUser.id,
        directReportIds,
        subordinateIds
      ),
    [employees, maxAllowedScope, currentUser.id, directReportIds, subordinateIds]
  );

  const effectiveOwnerFilter = useMemo(() => {
    if (ownerFilter === 'all') return 'all';
    return accessibleEmployees.some((e) => e.id === ownerFilter)
      ? ownerFilter
      : 'all';
  }, [ownerFilter, accessibleEmployees]);

  const effectivePipelineId = useMemo(() => {
    if (viewMode === 'table' && selectedPipelineId === 'all') return 'all';
    const matched = activePipelines.find((p) => p.id === selectedPipelineId);
    return (
      matched?.id ??
      activePipelines.find((p) => p.isDefault)?.id ??
      activePipelines[0]?.id ??
      ''
    );
  }, [viewMode, activePipelines, selectedPipelineId]);

  const selectedPipeline = useMemo(
    () =>
      activePipelines.find((p) => p.id === effectivePipelineId) ??
      activePipelines[0],
    [activePipelines, effectivePipelineId]
  );

  const orderedStages = useMemo(
    () =>
      selectedPipeline?.stages
        .filter((s) => !s.isArchived)
        .sort((a, b) => a.stageOrder - b.stageOrder) ?? [],
    [selectedPipeline]
  );

  const getCompanyName = (companyId: string) =>
    companies.find((c) => c.id === companyId)?.companyName ?? companyId;

  const getEmployeeName = (employeeId?: string) =>
    employees.find((e) => e.id === employeeId)?.fullName ?? 'Unassigned';

  const getStageName = (pipelineId: string, stageId: string) => {
    const pipe = activePipelines.find((p) => p.id === pipelineId);
    return pipe?.stages.find((s) => s.id === stageId)?.stageName ?? stageId;
  };

  // Filtered deals for Kanban / Table
  const filteredDeals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deals.filter((d) => {
      if (d.isArchived !== showArchived) return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Deals',
          ownerId: d.assignedEmployeeId,
          assignedToId: d.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (
        effectivePipelineId &&
        effectivePipelineId !== 'all' &&
        d.pipelineId !== effectivePipelineId
      ) {
        return false;
      }
      if (statusFilter !== 'all' && d.closureStatus !== statusFilter) {
        return false;
      }
      if (
        effectiveOwnerFilter !== 'all' &&
        d.assignedEmployeeId !== effectiveOwnerFilter
      ) {
        return false;
      }
      if (q) {
        const comp =
          companies.find((c) => c.id === d.companyId)?.companyName ??
          d.companyId;
        const hay =
          `${d.dealName} ${comp} ${d.serviceProduct}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    deals,
    companies,
    showArchived,
    permissions,
    reportingHierarchy,
    employees,
    currentUser.id,
    effectivePipelineId,
    statusFilter,
    effectiveOwnerFilter,
    searchQuery,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredDeals.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedDeals = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredDeals.slice(start, start + pageSize);
  }, [filteredDeals, safePage, pageSize]);

  const handleMoveStage = (deal: Deal, targetStageId: string) => {
    if (!canEditDeals || deal.isArchived || deal.dealStageId === targetStageId) {
      return;
    }

    const pipe = activePipelines.find((p) => p.id === deal.pipelineId);
    const targetStage = pipe?.stages.find((s) => s.id === targetStageId);
    if (!targetStage) return;

    if (targetStage.stageCategory === 'Won' || targetStage.stageCategory === 'Lost') {
      setOutcomePrompt({
        deal,
        outcome: targetStage.stageCategory,
        targetStageId,
      });
      return;
    }

    const prevStageName = getStageName(deal.pipelineId, deal.dealStageId);
    const nowIso = new Date().toISOString();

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
        createDealHistory(
          deal.id,
          'Stage Moved',
          currentUser.id,
          prevStageName,
          targetStage.stageName
        )
      )
    );
  };

  const handleConfirmOutcome = (outcome: 'Won' | 'Lost', lostReason?: string) => {
    if (!outcomePrompt) return;
    const { deal, targetStageId } = outcomePrompt;
    const pipe = activePipelines.find((p) => p.id === deal.pipelineId);
    const outcomeStage =
      pipe?.stages.find((s) => s.id === targetStageId) ??
      pipe?.stages.find((s) => s.stageCategory === outcome);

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
        createDealHistory(
          deal.id,
          outcome === 'Won' ? 'Deal Closed Won' : 'Deal Closed Lost',
          currentUser.id,
          `${getStageName(deal.pipelineId, deal.dealStageId)} (${deal.closureStatus})`,
          outcome === 'Won'
            ? `Closed Won | Value: ${formatCurrency(deal.dealValue, workspace.currencyCode)}`
            : `Closed Lost | Reason: ${lostReason}`
        )
      )
    );

    dispatch(
      appendAuditLog(
        createDealAuditLog(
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

    setOutcomePrompt(null);
  };

  const handleSaveDeal = (saved: Deal) => {
    const existing = deals.find((d) => d.id === saved.id);
    if (existing) {
      dispatch(updateDeal(saved));
      dispatch(
        appendHistory(
          createDealHistory(
            saved.id,
            'Deal Updated',
            currentUser.id,
            `${existing.dealName} (${formatCurrency(existing.dealValue, workspace.currencyCode)})`,
            `${saved.dealName} (${formatCurrency(saved.dealValue, workspace.currencyCode)})`
          )
        )
      );
    } else {
      dispatch(addDeal(saved));
      dispatch(
        appendHistory(
          createDealHistory(
            saved.id,
            'Deal Created',
            currentUser.id,
            undefined,
            `${saved.dealName} (${formatCurrency(saved.dealValue, workspace.currencyCode)})`
          )
        )
      );
    }
  };

  const handleReassignOwner = (deal: Deal, newOwnerId: string) => {
    const prevOwner = getEmployeeName(deal.assignedEmployeeId);
    const nextOwner = getEmployeeName(newOwnerId || undefined);
    dispatch(
      updateDeal({
        ...deal,
        assignedEmployeeId: newOwnerId || undefined,
        updatedAt: new Date().toISOString(),
      })
    );
    dispatch(
      appendHistory(
        createDealHistory(
          deal.id,
          'Owner Reassigned',
          currentUser.id,
          prevOwner,
          nextOwner
        )
      )
    );
  };

  const handleConfirmArchiveToggle = () => {
    if (!archiveTarget) return;
    const nextArchived = !archiveTarget.isArchived;
    dispatch(toggleArchiveDeal(archiveTarget.id));
    dispatch(
      appendHistory(
        createDealHistory(
          archiveTarget.id,
          nextArchived ? 'Deal Soft-Archived' : 'Deal Restored',
          currentUser.id,
          `isArchived: ${archiveTarget.isArchived}`,
          `isArchived: ${nextArchived}`
        )
      )
    );
    setArchiveTarget(null);
  };

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Deal Name',
      'Company',
      'Pipeline',
      'Stage',
      'Value',
      'Status',
      'Expected Close',
      'Owner',
      'Lost Reason',
    ];
    const rows = filteredDeals.map((d) => [
      d.id,
      d.dealName,
      getCompanyName(d.companyId),
      activePipelines.find((p) => p.id === d.pipelineId)?.pipelineName ??
        d.pipelineId,
      getStageName(d.pipelineId, d.dealStageId),
      String(d.dealValue),
      d.closureStatus,
      d.expectedClosingDate,
      getEmployeeName(d.assignedEmployeeId),
      d.lostReason ?? '',
    ]);
    const csv = [headers, ...rows]
      .map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${workspace.slug}-deals-export.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (!canViewDeals) {
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">Access Restricted</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          You do not have <span className="font-semibold">Deals: View</span>{' '}
          permission in {workspace.companyName}.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Deals & Revenue Pipeline
          </h1>
          <p className="text-sm text-slate-500">
            Track opportunities across stages ·{' '}
            <span className="font-medium text-slate-700">
              {histories.filter((h) => h.entityType === 'Deal').length}
            </span>{' '}
            deal history events ·{' '}
            <span className="font-medium text-slate-700">
              {auditLogs.length}
            </span>{' '}
            audit logs
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PermissionGate module="Deals" action="Export">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </PermissionGate>

          <PermissionGate module="Deals" action="Create">
            <button
              type="button"
              onClick={() => {
                setEditingDeal(null);
                setFormModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              New Deal
            </button>
          </PermissionGate>
        </div>
      </div>

      {/* Toolbar & View Switcher */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* Kanban vs Table toggle */}
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setViewMode('kanban');
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === 'kanban'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Kanban className="h-3.5 w-3.5" />
                Kanban Board
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('table');
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === 'table'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                Table List
              </button>
            </div>

            {/* Pipeline Selector */}
            <select
              aria-label="Select Pipeline"
              value={effectivePipelineId}
              onChange={(e) => {
                setSelectedPipelineId(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500"
            >
              {viewMode === 'table' && (
                <option value="all">All Pipelines</option>
              )}
              {activePipelines.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.pipelineName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-slate-500">
              <strong className="text-slate-800">{filteredDeals.length}</strong>{' '}
              {showArchived ? 'archived' : 'active'} deals
            </span>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => {
                  setShowArchived(e.target.checked);
                  setPage(1);
                }}
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
              />
              Show Archived
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search deal title, company, service..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
            />
          </div>

          <select
            aria-label="Filter by Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 focus:bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="Open">Open</option>
            <option value="Won">Won</option>
            <option value="Lost">Lost</option>
          </select>

          <select
            aria-label="Filter by Owner"
            value={effectiveOwnerFilter}
            onChange={(e) => {
              setOwnerFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 focus:bg-white"
          >
            <option value="all">Owners</option>
            {accessibleEmployees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.fullName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Kanban Board View */}
      {viewMode === 'kanban' ? (
        orderedStages.length === 0 ? (
          <EmptyState
            title="No active stages in this pipeline"
            description="Configure stages in Pipelines to view deals on the Kanban board."
          />
        ) : (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {orderedStages.map((stage) => {
            const stageDeals = filteredDeals.filter(
              (d) => d.dealStageId === stage.id
            );
            const columnTotal = stageDeals.reduce(
              (sum, d) => sum + d.dealValue,
              0
            );

            return (
              <div
                key={stage.id}
                onDragOver={(e) => {
                  if (canEditDeals) e.preventDefault();
                }}
                onDrop={() => {
                  if (!draggedDealId || !canEditDeals) return;
                  const deal = deals.find((d) => d.id === draggedDealId);
                  setDraggedDealId(null);
                  if (deal) handleMoveStage(deal, stage.id);
                }}
                className="flex w-72 shrink-0 flex-col rounded-xl border border-slate-200 bg-slate-100/70 p-3"
              >
                <div className="mb-3 flex items-start justify-between gap-2 border-b border-slate-200 pb-2.5">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-xs font-bold text-slate-900">
                        {stage.stageName}
                      </h3>
                      <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
                        {stageDeals.length}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                      {stage.probability ?? 0}% prob ·{' '}
                      <span className="text-slate-700">
                        {formatCurrency(columnTotal, workspace.currencyCode)}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex-1 space-y-2.5">
                  {stageDeals.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-300 py-8 text-center text-[11px] text-slate-400">
                      Drop deal here
                    </div>
                  ) : (
                    stageDeals.map((deal) => (
                      <div
                        key={deal.id}
                        draggable={canEditDeals && !deal.isArchived}
                        onDragStart={() => setDraggedDealId(deal.id)}
                        className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-sm transition-shadow hover:shadow-md"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/deals/${deal.id}`}
                            className="text-xs font-semibold text-indigo-700 hover:underline"
                          >
                            {deal.dealName}
                          </Link>
                          <StatusBadge status={deal.closureStatus} />
                        </div>

                        <p className="mt-1 text-[11px] font-medium text-slate-600">
                          {getCompanyName(deal.companyId)}
                        </p>

                        <div className="mt-2.5 flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-900">
                            {formatCurrency(
                              deal.dealValue,
                              workspace.currencyCode
                            )}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Close:{' '}
                            {formatDate(
                              deal.expectedClosingDate,
                              workspace.timeZone
                            )}
                          </span>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                          <span>{getEmployeeName(deal.assignedEmployeeId)}</span>
                          {canEditDeals && !deal.isArchived && (
                            <select
                              aria-label={`Move ${deal.dealName} stage`}
                              value={deal.dealStageId}
                              onChange={(e) =>
                                handleMoveStage(deal, e.target.value)
                              }
                              className="max-w-[120px] rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 outline-none"
                            >
                              {orderedStages.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.stageName}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
        )
      ) : filteredDeals.length === 0 ? (
        <EmptyState
          title={`No ${showArchived ? 'archived' : 'active'} deals found`}
          description="Try adjusting your search or filter criteria."
        />
      ) : (
        /* Table List View */
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Deal & Company</th>
                  <th className="px-4 py-3">Pipeline & Stage</th>
                  <th className="px-4 py-3">Value</th>
                  <th className="px-4 py-3">Expected Close</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedDeals.map((deal) => (
                    <tr
                      key={deal.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3.5">
                        <Link
                          href={`/deals/${deal.id}`}
                          className="inline-flex items-center gap-1.5 font-semibold text-indigo-700 hover:underline"
                        >
                          <Briefcase className="h-3.5 w-3.5 shrink-0" />
                          {deal.dealName}
                        </Link>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          <Link
                            href={`/customers/${deal.companyId}`}
                            className="hover:underline"
                          >
                            {getCompanyName(deal.companyId)}
                          </Link>
                        </p>
                      </td>

                      <td className="px-4 py-3.5 text-slate-700">
                        <p className="font-medium">
                          {getStageName(deal.pipelineId, deal.dealStageId)}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {
                            activePipelines.find(
                              (p) => p.id === deal.pipelineId
                            )?.pipelineName
                          }
                        </p>
                      </td>

                      <td className="px-4 py-3.5 font-semibold text-slate-900">
                        {formatCurrency(
                          deal.dealValue,
                          workspace.currencyCode
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-slate-600">
                        {formatDate(
                          deal.expectedClosingDate,
                          workspace.timeZone
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1">
                          <StatusBadge status={deal.closureStatus} />
                          {deal.isArchived && <StatusBadge status="Archived" />}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        {canAssignDeals && !deal.isArchived ? (
                          <select
                            aria-label={`Assign ${deal.dealName}`}
                            value={deal.assignedEmployeeId ?? ''}
                            onChange={(e) =>
                              handleReassignOwner(deal, e.target.value)
                            }
                            className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500"
                          >
                            <option value="">Unassigned</option>
                            {accessibleEmployees.map((emp) => (
                              <option key={emp.id} value={emp.id}>
                                {emp.fullName}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-slate-700">
                            {getEmployeeName(deal.assignedEmployeeId)}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-slate-500">
                        {formatRelativeTime(
                          deal.updatedAt,
                          workspace.timeZone,
                          now
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Link
                            href={`/deals/${deal.id}`}
                            title="View Deal 360°"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-700"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>

                          <PermissionGate module="Deals" action="Edit">
                            <button
                              type="button"
                              title="Edit Deal"
                              onClick={() => {
                                setEditingDeal(deal);
                                setFormModalOpen(true);
                              }}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-700"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                          </PermissionGate>

                          <PermissionGate module="Deals" action="Delete">
                            <button
                              type="button"
                              title={
                                deal.isArchived
                                  ? 'Restore Deal'
                                  : 'Archive Deal'
                              }
                              onClick={() => setArchiveTarget(deal)}
                              className={`rounded-lg p-1.5 hover:bg-slate-100 ${
                                deal.isArchived
                                  ? 'text-emerald-600 hover:text-emerald-700'
                                  : 'text-amber-600 hover:text-amber-700'
                              }`}
                            >
                              {deal.isArchived ? (
                                <RotateCcw className="h-4 w-4" />
                              ) : (
                                <Archive className="h-4 w-4" />
                              )}
                            </button>
                          </PermissionGate>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={filteredDeals.length}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* Create / Edit Deal Modal */}
      {formModalOpen && (
        <DealFormModal
          isOpen={formModalOpen}
          onClose={() => {
            setFormModalOpen(false);
            setEditingDeal(null);
          }}
          initialDeal={editingDeal}
          companies={companies}
          contacts={contacts}
          pipelines={pipelines}
          assignableEmployees={accessibleEmployees}
          onSave={handleSaveDeal}
        />
      )}

      {/* Win / Loss Outcome Modal */}
      {outcomePrompt && (
        <DealOutcomeModal
          isOpen={Boolean(outcomePrompt)}
          onClose={() => setOutcomePrompt(null)}
          deal={outcomePrompt.deal}
          initialOutcome={outcomePrompt.outcome}
          onConfirm={handleConfirmOutcome}
        />
      )}

      {/* Soft Archive / Restore Modal */}
      {archiveTarget && (
        <ArchiveConfirmModal
          isOpen={Boolean(archiveTarget)}
          onClose={() => setArchiveTarget(null)}
          onConfirm={handleConfirmArchiveToggle}
          entityType="Deal"
          entityName={archiveTarget.dealName}
          isCurrentlyArchived={archiveTarget.isArchived}
        />
      )}
    </div>
  );
}
