'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Archive,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Download,
  Edit3,
  ExternalLink,
  Filter,
  Kanban,
  List,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  User,
  X,
  XCircle,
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
  logInteraction,
  moveDealStage,
  toggleArchiveDeal,
  updateDeal,
} from '@/store/slices/crmSlice';
import {
  CustomerInteraction,
  Deal,
  HistoryRecord,
  PipelineStage,
  SecurityAuditLog,
} from '@/types/crm';
import {
  formatCurrency,
  formatDate,
  formatRelativeTime,
} from '@/lib/formatters';
import {
  Button,
  Drawer,
  Input,
  PopoverMenu,
  PopoverMenuItem,
  RowActionsMenu,
  StatusDot,
  StatusDotTone,
  Table,
  TableColumn,
  getInitials,
  useToast,
} from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { PermissionGate } from '@/components/shared/PermissionGate';
import { ArchiveConfirmModal } from '@/components/shared/ArchiveConfirmModal';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import { ActivityTimeline } from '@/components/shared/ActivityTimeline';
import { InteractionModal } from '@/components/shared/InteractionModal';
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

type SavedView = 'all' | 'my' | 'closing_soon' | 'archived';

function getStageTone(stage: PipelineStage): StatusDotTone {
  if (stage.stageCategory === 'Won') return 'won';
  if (stage.stageCategory === 'Lost') return 'lost';
  const name = stage.stageName.toLowerCase();
  if (name.includes('negotiat')) return 'negotiation';
  if (name.includes('propos')) return 'proposal';
  if (name.includes('qualif')) return 'qualified';
  return 'new';
}

interface DealCardContentProps {
  deal: Deal;
  companyName: string;
  ownerName: string;
  currencyCode: string;
  timeZone: string;
  isOverlay?: boolean;
  canEdit: boolean;
  stages: PipelineStage[];
  onOpenDrawer: (dealId: string) => void;
  onMoveStage: (deal: Deal, stageId: string) => void;
  onEdit: (deal: Deal) => void;
  onArchiveToggle: (deal: Deal) => void;
}

function DealCardContent({
  deal,
  companyName,
  ownerName,
  currencyCode,
  timeZone,
  isOverlay = false,
  canEdit,
  stages,
  onOpenDrawer,
  onMoveStage,
  onEdit,
  onArchiveToggle,
}: DealCardContentProps) {
  const moveMenuItems: PopoverMenuItem[] = [
    ...stages
      .filter((s) => s.id !== deal.dealStageId)
      .map((s) => ({
        id: `stage:${s.id}`,
        label: `Move to ${s.stageName}`,
        statusDot: s.stageName,
        statusTone: getStageTone(s),
      })),
    ...(canEdit
      ? [
          {
            id: 'action:edit',
            label: 'Edit deal',
            icon: <Edit3 className="h-3.5 w-3.5" />,
          },
          {
            id: 'action:archive',
            label: deal.isArchived ? 'Restore deal' : 'Archive deal',
            icon: deal.isArchived ? (
              <RotateCcw className="h-3.5 w-3.5" />
            ) : (
              <Archive className="h-3.5 w-3.5" />
            ),
            danger: !deal.isArchived,
          },
        ]
      : []),
  ];

  const handleMenuSelect = (item: PopoverMenuItem) => {
    if (item.id.startsWith('stage:')) {
      const targetStageId = item.id.slice('stage:'.length);
      onMoveStage(deal, targetStageId);
    } else if (item.id === 'action:edit') {
      onEdit(deal);
    } else if (item.id === 'action:archive') {
      onArchiveToggle(deal);
    }
  };

  return (
    <div
      className={`group rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-3.5 transition-colors ${
        isOverlay
          ? 'rotate-[1.5deg] border-[var(--accent-border)] shadow-[var(--shadow-drag)] cursor-grabbing'
          : 'hover:border-[var(--border-strong)] cursor-pointer'
      }`}
      onClick={() => {
        if (!isOverlay) onOpenDrawer(deal.id);
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
            {deal.dealName}
          </p>
          <p className="mt-0.5 truncate text-[12px] text-[var(--text-secondary)]">
            {companyName}
          </p>
        </div>

        {!isOverlay && (
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className="shrink-0"
          >
            <PopoverMenu
              align="right"
              widthClassName="w-52"
              ariaLabel={`Actions for ${deal.dealName}`}
              items={moveMenuItems}
              onSelect={handleMenuSelect}
              trigger={
                <button
                  type="button"
                  aria-label={`Move or edit ${deal.dealName}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] cursor-pointer"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              }
            />
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
          {formatCurrency(deal.dealValue, currencyCode)}
        </span>
        {deal.closureStatus !== 'Open' && (
          <StatusDot status={deal.closureStatus} />
        )}
      </div>

      <div className="mt-2.5 flex items-center justify-between border-t border-[var(--border)] pt-2.5 text-[11px] text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1 tabular-nums">
          <Calendar className="h-3 w-3" />
          {formatDate(deal.expectedClosingDate, timeZone)}
        </span>
        <span className="inline-flex items-center gap-1.5 truncate">
          <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[9px] font-semibold text-[var(--text-secondary)]">
            {getInitials(ownerName)}
          </span>
          <span className="truncate max-w-[100px]">{ownerName}</span>
        </span>
      </div>
    </div>
  );
}

interface SortableDealCardProps extends Omit<DealCardContentProps, 'isOverlay'> {
  disabled?: boolean;
}

function SortableDealCard({
  deal,
  disabled = false,
  ...rest
}: SortableDealCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: deal.id,
    disabled,
    data: { type: 'deal', stageId: deal.dealStageId, deal },
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="h-[118px] rounded-[var(--radius-md)] border-2 border-dashed border-[var(--accent-border)] bg-[var(--accent-tint)]"
      />
    );
  }

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <DealCardContent deal={deal} {...rest} />
    </div>
  );
}

interface KanbanColumnProps {
  stage: PipelineStage;
  deals: Deal[];
  totalValue: number;
  currencyCode: string;
  timeZone: string;
  isDropTarget: boolean;
  canEdit: boolean;
  allStages: PipelineStage[];
  getCompanyName: (id: string) => string;
  getEmployeeName: (id?: string) => string;
  onOpenDrawer: (dealId: string) => void;
  onMoveStage: (deal: Deal, stageId: string) => void;
  onEdit: (deal: Deal) => void;
  onArchiveToggle: (deal: Deal) => void;
}

function KanbanColumn({
  stage,
  deals,
  totalValue,
  currencyCode,
  timeZone,
  isDropTarget,
  canEdit,
  allStages,
  getCompanyName,
  getEmployeeName,
  onOpenDrawer,
  onMoveStage,
  onEdit,
  onArchiveToggle,
}: KanbanColumnProps) {
  const { setNodeRef } = useDroppable({
    id: stage.id,
    data: { type: 'stage', stageId: stage.id },
  });

  const stageTone = getStageTone(stage);

  return (
    <div
      ref={setNodeRef}
      className={`flex w-[300px] shrink-0 flex-col rounded-[var(--radius-md)] border transition-colors duration-[var(--duration-fast)] ${
        isDropTarget
          ? 'border-[var(--accent-border)] bg-[var(--accent-tint)]'
          : 'border-[var(--border)] bg-[var(--surface-subtle)]'
      }`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-3.5 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <StatusDot status={stage.stageName} tone={stageTone} dotOnly />
          <h2 className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
            {stage.stageName}
          </h2>
          <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--surface)] px-1.5 text-[11px] font-medium tabular-nums text-[var(--text-secondary)] border border-[var(--border)]">
            {deals.length}
          </span>
        </div>
        <span className="shrink-0 text-[12px] font-medium tabular-nums text-[var(--text-secondary)]">
          {formatCurrency(totalValue, currencyCode)}
        </span>
      </div>

      <SortableContext
        items={deals.map((d) => d.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex flex-1 flex-col gap-2.5 p-2.5 min-h-[200px]">
          {deals.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] px-3 py-8 text-center text-[12px] text-[var(--text-muted)]">
              No deals in this stage
            </div>
          ) : (
            deals.map((deal) => (
              <SortableDealCard
                key={deal.id}
                deal={deal}
                disabled={!canEdit || deal.isArchived}
                companyName={getCompanyName(deal.companyId)}
                ownerName={getEmployeeName(deal.assignedEmployeeId)}
                currencyCode={currencyCode}
                timeZone={timeZone}
                canEdit={canEdit}
                stages={allStages}
                onOpenDrawer={onOpenDrawer}
                onMoveStage={onMoveStage}
                onEdit={onEdit}
                onArchiveToggle={onArchiveToggle}
              />
            ))
          )}
        </div>
      </SortableContext>
    </div>
  );
}

function DealsPageContent() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { toast } = useToast();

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
  const interactions = useAppSelector((s) => s.crm.interactions);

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
  const [savedView, setSavedView] = useState<SavedView>('all');
  const [selectedPipelineId, setSelectedPipelineId] = useState<string>(
    activePipelines.find((p) => p.isDefault)?.id ?? activePipelines[0]?.id ?? ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [overStageId, setOverStageId] = useState<string | null>(null);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<Deal | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Deal | null>(null);
  const [interactionDeal, setInteractionDeal] = useState<Deal | null>(null);
  const [outcomePrompt, setOutcomePrompt] = useState<{
    deal: Deal;
    outcome: 'Won' | 'Lost';
    targetStageId: string;
  } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // URL query sync for Drawer (?deal=<id>)
  const drawerDealId = searchParams.get('deal');
  const openDrawer = useCallback(
    (dealId: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('deal', dealId);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [router, pathname, searchParams]
  );
  const closeDrawer = useCallback(() => {
    if (!searchParams.has('deal')) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete('deal');
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [router, pathname, searchParams]);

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

  const getCompanyName = useCallback(
    (companyId: string) =>
      companies.find((c) => c.id === companyId)?.companyName ?? companyId,
    [companies]
  );

  const getEmployeeName = useCallback(
    (employeeId?: string) =>
      employees.find((e) => e.id === employeeId)?.fullName ?? 'Unassigned',
    [employees]
  );

  const getStageName = useCallback(
    (pipelineId: string, stageId: string) => {
      const pipe = activePipelines.find((p) => p.id === pipelineId);
      return pipe?.stages.find((s) => s.id === stageId)?.stageName ?? stageId;
    },
    [activePipelines]
  );

  const getStageObj = useCallback(
    (pipelineId: string, stageId: string) => {
      const pipe = activePipelines.find((p) => p.id === pipelineId);
      return pipe?.stages.find((s) => s.id === stageId);
    },
    [activePipelines]
  );

  const filteredDeals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

    return deals.filter((d) => {
      if (savedView === 'archived') {
        if (!d.isArchived) return false;
      } else {
        if (d.isArchived) return false;
      }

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

      if (savedView === 'my' && d.assignedEmployeeId !== currentUser.id) {
        return false;
      }

      if (savedView === 'closing_soon') {
        if (d.closureStatus !== 'Open') return false;
        if (now !== null && d.expectedClosingDate) {
          const closeMs = new Date(d.expectedClosingDate).getTime();
          if (Number.isNaN(closeMs) || closeMs - now > thirtyDaysMs) {
            return false;
          }
        }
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
    savedView,
    now,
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

  const handleMoveStage = useCallback(
    (deal: Deal, targetStageId: string) => {
      if (!canEditDeals || deal.isArchived || deal.dealStageId === targetStageId) {
        return;
      }

      const pipe = activePipelines.find((p) => p.id === deal.pipelineId);
      const targetStage = pipe?.stages.find((s) => s.id === targetStageId);
      if (!targetStage) return;

      if (
        targetStage.stageCategory === 'Won' ||
        targetStage.stageCategory === 'Lost'
      ) {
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
    },
    [activePipelines, canEditDeals, currentUser.id, dispatch, getStageName]
  );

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
    const target = archiveTarget;
    const nextArchived = !target.isArchived;
    dispatch(toggleArchiveDeal(target.id));
    dispatch(
      appendHistory(
        createDealHistory(
          target.id,
          nextArchived ? 'Deal Soft-Archived' : 'Deal Restored',
          currentUser.id,
          `isArchived: ${target.isArchived}`,
          `isArchived: ${nextArchived}`
        )
      )
    );
    setArchiveTarget(null);

    toast({
      title: nextArchived ? 'Deal archived' : 'Deal restored',
      description: target.dealName,
      variant: 'default',
      actionLabel: 'Undo',
      onAction: () => {
        dispatch(toggleArchiveDeal(target.id));
        dispatch(
          appendHistory(
            createDealHistory(
              target.id,
              nextArchived ? 'Deal Restored (Undo)' : 'Deal Soft-Archived (Undo)',
              currentUser.id,
              `isArchived: ${nextArchived}`,
              `isArchived: ${!nextArchived}`
            )
          )
        );
      },
    });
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

  // DnD handlers
  const resolveStageFromOverId = (overId: string): string | null => {
    if (orderedStages.some((s) => s.id === overId)) return overId;
    const overDeal = filteredDeals.find((d) => d.id === overId);
    return overDeal ? overDeal.dealStageId : null;
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragOver = (event: DragOverEvent) => {
    const overId = event.over ? String(event.over.id) : null;
    setOverStageId(overId ? resolveStageFromOverId(overId) : null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const draggedId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : null;
    setActiveDragId(null);
    setOverStageId(null);

    if (!overId) return;
    const targetStageId = resolveStageFromOverId(overId);
    const deal = filteredDeals.find((d) => d.id === draggedId);
    if (!deal || !targetStageId) return;
    handleMoveStage(deal, targetStageId);
  };

  const activeDragDeal = useMemo(
    () => (activeDragId ? filteredDeals.find((d) => d.id === activeDragId) ?? null : null),
    [activeDragId, filteredDeals]
  );

  // Drawer deal
  const drawerDeal = useMemo(() => {
    if (!drawerDealId) return null;
    const found = deals.find((d) => d.id === drawerDealId);
    if (!found) return null;
    const allowed = canAccessRecord({
      permissions,
      currentUserId: currentUser.id,
      module: 'Deals',
      ownerId: found.assignedEmployeeId,
      assignedToId: found.assignedEmployeeId,
      reportingHierarchy,
      employees,
    });
    return allowed ? found : null;
  }, [drawerDealId, deals, permissions, currentUser.id, reportingHierarchy, employees]);

  const drawerPipelineStages = useMemo(() => {
    if (!drawerDeal) return [];
    const pipe = activePipelines.find((p) => p.id === drawerDeal.pipelineId);
    return (
      pipe?.stages
        .filter((s) => !s.isArchived)
        .sort((a, b) => a.stageOrder - b.stageOrder) ?? []
    );
  }, [drawerDeal, activePipelines]);

  const drawerHistories = useMemo(() => {
    if (!drawerDeal) return [];
    return histories
      .filter((h) => h.entityType === 'Deal' && h.entityId === drawerDeal.id)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }, [histories, drawerDeal]);

  const drawerInteractions = useMemo(() => {
    if (!drawerDeal) return [];
    return interactions
      .filter(
        (i) =>
          i.dealId === drawerDeal.id ||
          (i.entityType === 'Company' && i.entityId === drawerDeal.companyId)
      )
      .sort(
        (a, b) =>
          new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
      );
  }, [interactions, drawerDeal]);

  if (!canViewDeals) {
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-lost)]/10 text-[var(--status-lost)]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-[16px] font-semibold text-[var(--text-primary)]">
          Access Restricted
        </h1>
        <p className="mt-1.5 text-[13px] text-[var(--text-secondary)]">
          You do not have <span className="font-semibold">Deals: View</span>{' '}
          permission in {workspace.companyName}.
        </p>
      </div>
    );
  }

  // Filter Popover items
  const filterMenuItems: PopoverMenuItem[] = [
    { id: 'status:all', label: 'All statuses', selected: statusFilter === 'all' },
    { id: 'status:Open', label: 'Status: Open', statusDot: 'Open', statusTone: 'qualified', selected: statusFilter === 'Open' },
    { id: 'status:Won', label: 'Status: Won', statusDot: 'Won', statusTone: 'won', selected: statusFilter === 'Won' },
    { id: 'status:Lost', label: 'Status: Lost', statusDot: 'Lost', statusTone: 'lost', selected: statusFilter === 'Lost' },
    ...accessibleEmployees.map((emp) => ({
      id: `owner:${emp.id}`,
      label: `Owner: ${emp.fullName}`,
      avatarInitials: getInitials(emp.fullName),
      selected: effectiveOwnerFilter === emp.id,
    })),
  ];

  const handleFilterSelect = (item: PopoverMenuItem) => {
    if (item.id.startsWith('status:')) {
      setStatusFilter(item.id.slice('status:'.length));
      setPage(1);
    } else if (item.id.startsWith('owner:')) {
      const id = item.id.slice('owner:'.length);
      setOwnerFilter((prev) => (prev === id ? 'all' : id));
      setPage(1);
    }
  };

  const activeFilterChips: { key: string; label: string; onRemove: () => void }[] = [];
  if (statusFilter !== 'all') {
    activeFilterChips.push({
      key: 'status',
      label: `Status: ${statusFilter}`,
      onRemove: () => {
        setStatusFilter('all');
        setPage(1);
      },
    });
  }
  if (effectiveOwnerFilter !== 'all') {
    activeFilterChips.push({
      key: 'owner',
      label: `Owner: ${getEmployeeName(effectiveOwnerFilter)}`,
      onRemove: () => {
        setOwnerFilter('all');
        setPage(1);
      },
    });
  }

  const pipelineMenuItems: PopoverMenuItem[] = [
    ...(viewMode === 'table'
      ? [
          {
            id: 'all',
            label: 'All Pipelines',
            selected: effectivePipelineId === 'all',
          },
        ]
      : []),
    ...activePipelines.map((p) => ({
      id: p.id,
      label: p.pipelineName,
      selected: effectivePipelineId === p.id,
    })),
  ];

  // Table columns
  const tableColumns: TableColumn<Deal>[] = [
    {
      key: 'dealName',
      header: 'Deal',
      render: (deal) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-[var(--text-primary)]">
            {deal.dealName}
          </p>
          <p className="truncate text-[12px] text-[var(--text-muted)]">
            {getCompanyName(deal.companyId)} · {deal.serviceProduct}
          </p>
        </div>
      ),
    },
    {
      key: 'stage',
      header: 'Stage',
      render: (deal) => {
        const pipe = activePipelines.find((p) => p.id === deal.pipelineId);
        const stages =
          pipe?.stages
            .filter((s) => !s.isArchived)
            .sort((a, b) => a.stageOrder - b.stageOrder) ?? [];
        const currentStage = stages.find((s) => s.id === deal.dealStageId);
        const stageName = currentStage?.stageName ?? deal.dealStageId;
        const tone = currentStage ? getStageTone(currentStage) : 'muted';

        if (!canEditDeals || deal.isArchived) {
          return <StatusDot status={stageName} tone={tone} />;
        }

        return (
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <PopoverMenu
              align="left"
              widthClassName="w-52"
              ariaLabel={`Change stage for ${deal.dealName}`}
              selectedId={deal.dealStageId}
              items={stages.map((s) => ({
                id: s.id,
                label: s.stageName,
                description: `${s.probability ?? 0}%`,
                statusDot: s.stageName,
                statusTone: getStageTone(s),
              }))}
              onSelect={(item) => handleMoveStage(deal, item.id)}
              trigger={
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2 py-1 text-[13px] transition-colors hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <StatusDot status={stageName} tone={tone} />
                  <ChevronDown className="h-3 w-3 text-[var(--text-muted)]" />
                </button>
              }
            />
          </div>
        );
      },
    },
    {
      key: 'value',
      header: 'Value',
      align: 'right',
      render: (deal) => (
        <span className="font-medium tabular-nums text-[var(--text-primary)]">
          {formatCurrency(deal.dealValue, workspace.currencyCode)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (deal) => (
        <StatusDot status={deal.isArchived ? 'Archived' : deal.closureStatus} />
      ),
    },
    {
      key: 'closeDate',
      header: 'Expected Close',
      hideOnMobile: true,
      render: (deal) => (
        <span className="tabular-nums text-[var(--text-secondary)]">
          {formatDate(deal.expectedClosingDate, workspace.timeZone)}
        </span>
      ),
    },
    {
      key: 'owner',
      header: 'Owner',
      hideOnMobile: true,
      render: (deal) => {
        const ownerName = getEmployeeName(deal.assignedEmployeeId);
        if (!canAssignDeals || deal.isArchived) {
          return (
            <span className="text-[var(--text-secondary)]">{ownerName}</span>
          );
        }
        return (
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <PopoverMenu
              align="left"
              widthClassName="w-56"
              searchable
              searchPlaceholder="Search owner..."
              ariaLabel={`Assign owner for ${deal.dealName}`}
              selectedId={deal.assignedEmployeeId ?? ''}
              items={[
                { id: '', label: 'Unassigned' },
                ...accessibleEmployees.map((emp) => ({
                  id: emp.id,
                  label: emp.fullName,
                  description: emp.designation,
                  avatarInitials: getInitials(emp.fullName),
                })),
              ]}
              onSelect={(item) => handleReassignOwner(deal, item.id)}
              trigger={
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2 py-1 text-[13px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[10px] font-semibold text-[var(--text-secondary)]">
                    {getInitials(ownerName)}
                  </span>
                  <span className="truncate max-w-[120px]">{ownerName}</span>
                  <ChevronDown className="h-3 w-3 text-[var(--text-muted)]" />
                </button>
              }
            />
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: '',
      width: '48px',
      align: 'right',
      render: (deal) => {
        const items: PopoverMenuItem[] = [
          {
            id: 'view_drawer',
            label: 'Quick preview',
            icon: <ExternalLink className="h-3.5 w-3.5" />,
          },
          {
            id: 'view_360',
            label: 'Open 360° page',
            icon: <Briefcase className="h-3.5 w-3.5" />,
          },
          ...(canEditDeals
            ? [
                {
                  id: 'edit',
                  label: 'Edit deal',
                  icon: <Edit3 className="h-3.5 w-3.5" />,
                },
                {
                  id: 'archive',
                  label: deal.isArchived ? 'Restore deal' : 'Archive deal',
                  icon: deal.isArchived ? (
                    <RotateCcw className="h-3.5 w-3.5" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" />
                  ),
                  danger: !deal.isArchived,
                },
              ]
            : []),
        ];
        return (
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <RowActionsMenu
              items={items}
              ariaLabel={`Actions for ${deal.dealName}`}
              onSelect={(item) => {
                if (item.id === 'view_drawer') {
                  openDrawer(deal.id);
                } else if (item.id === 'view_360') {
                  router.push(`/deals/${deal.id}`);
                } else if (item.id === 'edit') {
                  setEditingDeal(deal);
                  setFormModalOpen(true);
                } else if (item.id === 'archive') {
                  setArchiveTarget(deal);
                }
              }}
            />
          </div>
        );
      },
    },
  ];

  const savedViews: { id: SavedView; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'my', label: 'My deals' },
    { id: 'closing_soon', label: 'Closing soon' },
    { id: 'archived', label: 'Archived' },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Deals"
        subtitle="Move opportunities through your pipeline from qualification to close."
        secondarySlot={
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
              <button
                type="button"
                onClick={() => {
                  setViewMode('kanban');
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer ${
                  viewMode === 'kanban'
                    ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Kanban className="h-3.5 w-3.5" />
                Board
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('table');
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                Table
              </button>
            </div>

            <PermissionGate module="Deals" action="Export">
              <Button
                variant="secondary"
                size="md"
                icon={<Download className="h-3.5 w-3.5" />}
                onClick={handleExportCsv}
              >
                Export
              </Button>
            </PermissionGate>
          </div>
        }
        primaryAction={
          <PermissionGate module="Deals" action="Create">
            <Button
              variant="primary"
              size="md"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditingDeal(null);
                setFormModalOpen(true);
              }}
            >
              New Deal
            </Button>
          </PermissionGate>
        }
      />

      {/* Saved Views + Search + Filter Bar */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 border-b border-[var(--border)]">
            {savedViews.map((v) => {
              const active = savedView === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setSavedView(v.id);
                    setPage(1);
                  }}
                  className={`relative px-3 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'text-[var(--text-primary)] after:absolute after:inset-x-0 after:bottom-[-1px] after:h-[2px] after:bg-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {v.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activePipelines.length > 0 && (
              <PopoverMenu
                align="right"
                widthClassName="w-56"
                ariaLabel="Select pipeline"
                selectedId={effectivePipelineId}
                items={pipelineMenuItems}
                onSelect={(item) => {
                  setSelectedPipelineId(item.id);
                  setPage(1);
                }}
                trigger={
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<ChevronDown className="h-3.5 w-3.5" />}
                  >
                    {effectivePipelineId === 'all'
                      ? 'All Pipelines'
                      : selectedPipeline?.pipelineName ?? 'Pipeline'}
                  </Button>
                }
              />
            )}

            <div className="w-56 sm:w-64">
              <Input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search deals, companies..."
                leftIcon={<Search className="h-3.5 w-3.5" />}
                className="h-8 text-[13px]"
              />
            </div>

            <PopoverMenu
              align="right"
              widthClassName="w-60"
              searchable
              searchPlaceholder="Filter by status or owner..."
              ariaLabel="Filter deals"
              items={filterMenuItems}
              onSelect={handleFilterSelect}
              trigger={
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Filter className="h-3.5 w-3.5" />}
                >
                  Filter
                  {activeFilterChips.length > 0 && (
                    <span className="ml-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent-tint)] px-1 text-[10px] font-semibold text-[var(--accent-text)]">
                      {activeFilterChips.length}
                    </span>
                  )}
                </Button>
              }
            />
          </div>
        </div>

        {activeFilterChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {activeFilterChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[12px] text-[var(--text-secondary)]"
              >
                {chip.label}
                <button
                  type="button"
                  aria-label={`Remove ${chip.label}`}
                  onClick={chip.onRemove}
                  className="rounded-full p-0.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setOwnerFilter('all');
                setPage(1);
              }}
              className="text-[12px] font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Kanban Board View */}
      {viewMode === 'kanban' ? (
        orderedStages.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No pipeline stages configured"
            description="Configure stages in Pipelines to start tracking deals on the board."
          />
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
            onDragCancel={() => {
              setActiveDragId(null);
              setOverStageId(null);
            }}
          >
            <div className="flex gap-4 overflow-x-auto pb-4">
              {orderedStages.map((stage) => {
                const stageDeals = filteredDeals.filter(
                  (d) => d.dealStageId === stage.id
                );
                const totalValue = stageDeals.reduce(
                  (sum, d) => sum + d.dealValue,
                  0
                );

                return (
                  <KanbanColumn
                    key={stage.id}
                    stage={stage}
                    deals={stageDeals}
                    totalValue={totalValue}
                    currencyCode={workspace.currencyCode}
                    timeZone={workspace.timeZone}
                    isDropTarget={
                      overStageId === stage.id &&
                      activeDragDeal?.dealStageId !== stage.id
                    }
                    canEdit={canEditDeals}
                    allStages={orderedStages}
                    getCompanyName={getCompanyName}
                    getEmployeeName={getEmployeeName}
                    onOpenDrawer={openDrawer}
                    onMoveStage={handleMoveStage}
                    onEdit={(deal) => {
                      setEditingDeal(deal);
                      setFormModalOpen(true);
                    }}
                    onArchiveToggle={(deal) => setArchiveTarget(deal)}
                  />
                );
              })}
            </div>

            <DragOverlay>
              {activeDragDeal ? (
                <div className="w-[280px]">
                  <DealCardContent
                    deal={activeDragDeal}
                    companyName={getCompanyName(activeDragDeal.companyId)}
                    ownerName={getEmployeeName(activeDragDeal.assignedEmployeeId)}
                    currencyCode={workspace.currencyCode}
                    timeZone={workspace.timeZone}
                    isOverlay
                    canEdit={canEditDeals}
                    stages={orderedStages}
                    onOpenDrawer={() => {}}
                    onMoveStage={() => {}}
                    onEdit={() => {}}
                    onArchiveToggle={() => {}}
                  />
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        )
      ) : (
        /* Table View */
        <div className="space-y-4">
          <Table
            data={paginatedDeals}
            columns={tableColumns}
            rowKey={(d) => d.id}
            selectedRowId={drawerDealId}
            onRowClick={(deal) => openDrawer(deal.id)}
            stickyHeader
            emptyState={
              <EmptyState
                icon={Briefcase}
                title="No deals match your filters"
                description="Try adjusting your search or filter criteria, or create a new deal."
              />
            }
          />
          {filteredDeals.length > 0 && (
            <Pagination
              page={safePage}
              totalItems={filteredDeals.length}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          )}
        </div>
      )}

      {/* Right-Side 480px Drawer with URL sync */}
      <Drawer
        open={Boolean(drawerDeal)}
        onClose={closeDrawer}
        title={drawerDeal?.dealName ?? ''}
        subtitle={
          drawerDeal
            ? `${getCompanyName(drawerDeal.companyId)} · ${formatCurrency(
                drawerDeal.dealValue,
                workspace.currencyCode
              )}`
            : undefined
        }
        headerActions={
          drawerDeal ? (
            <div className="flex items-center gap-1.5">
              <Link
                href={`/deals/${drawerDeal.id}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                360°
              </Link>
              {canEditDeals && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Edit3 className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setEditingDeal(drawerDeal);
                    setFormModalOpen(true);
                  }}
                >
                  Edit
                </Button>
              )}
            </div>
          ) : null
        }
      >
        {drawerDeal && (
          <div className="space-y-5">
            {/* Inline Stage & Owner Editing */}
            <div className="grid grid-cols-1 gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 sm:grid-cols-2">
              <div>
                <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Pipeline Stage
                </p>
                {canEditDeals && !drawerDeal.isArchived ? (
                  <PopoverMenu
                    align="left"
                    widthClassName="w-56"
                    selectedId={drawerDeal.dealStageId}
                    items={drawerPipelineStages.map((s) => ({
                      id: s.id,
                      label: s.stageName,
                      description: `${s.probability ?? 0}%`,
                      statusDot: s.stageName,
                      statusTone: getStageTone(s),
                    }))}
                    onSelect={(item) => handleMoveStage(drawerDeal, item.id)}
                    trigger={
                      <button
                        type="button"
                        className="inline-flex w-full items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[13px] text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
                      >
                        <StatusDot
                          status={getStageName(
                            drawerDeal.pipelineId,
                            drawerDeal.dealStageId
                          )}
                          tone={(() => {
                            const stg = getStageObj(
                              drawerDeal.pipelineId,
                              drawerDeal.dealStageId
                            );
                            return stg ? getStageTone(stg) : 'muted';
                          })()}
                        />
                        <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      </button>
                    }
                  />
                ) : (
                  <StatusDot
                    status={getStageName(
                      drawerDeal.pipelineId,
                      drawerDeal.dealStageId
                    )}
                  />
                )}
              </div>

              <div>
                <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Deal Owner
                </p>
                {canAssignDeals && !drawerDeal.isArchived ? (
                  <PopoverMenu
                    align="right"
                    widthClassName="w-56"
                    searchable
                    searchPlaceholder="Search owner..."
                    selectedId={drawerDeal.assignedEmployeeId ?? ''}
                    items={[
                      { id: '', label: 'Unassigned' },
                      ...accessibleEmployees.map((emp) => ({
                        id: emp.id,
                        label: emp.fullName,
                        description: emp.designation,
                        avatarInitials: getInitials(emp.fullName),
                      })),
                    ]}
                    onSelect={(item) => handleReassignOwner(drawerDeal, item.id)}
                    trigger={
                      <button
                        type="button"
                        className="inline-flex w-full items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[13px] text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
                      >
                        <span className="truncate">
                          {getEmployeeName(drawerDeal.assignedEmployeeId)}
                        </span>
                        <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      </button>
                    }
                  />
                ) : (
                  <p className="text-[13px] font-medium text-[var(--text-primary)]">
                    {getEmployeeName(drawerDeal.assignedEmployeeId)}
                  </p>
                )}
              </div>
            </div>

            {/* Quick Win / Loss */}
            {canEditDeals &&
              !drawerDeal.isArchived &&
              drawerDeal.closureStatus === 'Open' && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-won)]" />}
                    onClick={() => {
                      const wonStage = drawerPipelineStages.find(
                        (s) => s.stageCategory === 'Won'
                      );
                      setOutcomePrompt({
                        deal: drawerDeal,
                        outcome: 'Won',
                        targetStageId: wonStage?.id ?? drawerDeal.dealStageId,
                      });
                    }}
                  >
                    Mark Won
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<XCircle className="h-3.5 w-3.5 text-[var(--status-lost)]" />}
                    onClick={() => {
                      const lostStage = drawerPipelineStages.find(
                        (s) => s.stageCategory === 'Lost'
                      );
                      setOutcomePrompt({
                        deal: drawerDeal,
                        outcome: 'Lost',
                        targetStageId: lostStage?.id ?? drawerDeal.dealStageId,
                      });
                    }}
                  >
                    Mark Lost
                  </Button>
                </div>
              )}

            {/* Deal Details */}
            <dl className="grid grid-cols-2 gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4 text-[13px]">
              <div>
                <dt className="text-[11px] font-medium text-[var(--text-muted)]">
                  Value
                </dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatCurrency(drawerDeal.dealValue, workspace.currencyCode)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium text-[var(--text-muted)]">
                  Status
                </dt>
                <dd className="mt-0.5">
                  <StatusDot
                    status={
                      drawerDeal.isArchived
                        ? 'Archived'
                        : drawerDeal.closureStatus
                    }
                  />
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium text-[var(--text-muted)]">
                  Expected Close
                </dt>
                <dd className="mt-0.5 tabular-nums text-[var(--text-primary)]">
                  {formatDate(drawerDeal.expectedClosingDate, workspace.timeZone)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium text-[var(--text-muted)]">
                  Updated
                </dt>
                <dd className="mt-0.5 text-[var(--text-secondary)]">
                  {formatRelativeTime(drawerDeal.updatedAt, workspace.timeZone)}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[11px] font-medium text-[var(--text-muted)]">
                  Service / Product
                </dt>
                <dd className="mt-0.5 text-[var(--text-primary)]">
                  {drawerDeal.serviceProduct}
                </dd>
              </div>
              <div className="col-span-2 flex items-center gap-4 border-t border-[var(--border)] pt-2.5">
                <Link
                  href={`/customers/${drawerDeal.companyId}`}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--accent-text)] hover:underline"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  {getCompanyName(drawerDeal.companyId)}
                </Link>
                {drawerDeal.contactId && (
                  <span className="inline-flex items-center gap-1 text-[12px] text-[var(--text-secondary)]">
                    <User className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    {contacts.find((c) => c.id === drawerDeal.contactId)
                      ?.fullName ?? drawerDeal.contactId}
                  </span>
                )}
              </div>
            </dl>

            {drawerDeal.closureStatus === 'Lost' && drawerDeal.lostReason && (
              <div className="rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/5 p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--status-lost)]">
                  Lost Reason
                </p>
                <p className="mt-1 text-[13px] text-[var(--text-primary)]">
                  {drawerDeal.lostReason}
                </p>
              </div>
            )}

            {/* Activity Timeline */}
            <ActivityTimeline
              histories={drawerHistories}
              interactions={drawerInteractions}
              onLogInteraction={() => setInteractionDeal(drawerDeal)}
              canLogInteraction={
                canEditDeals &&
                !drawerDeal.isArchived &&
                Boolean(companies.find((c) => c.id === drawerDeal.companyId))
              }
            />
          </div>
        )}
      </Drawer>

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
          assignableEmployees={employees.filter((e) => !e.isArchived)}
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

      {/* Archive Confirmation Modal */}
      <ArchiveConfirmModal
        isOpen={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleConfirmArchiveToggle}
        entityType="Deal"
        entityName={archiveTarget?.dealName ?? ''}
        isCurrentlyArchived={Boolean(archiveTarget?.isArchived)}
      />

      {/* Log Interaction Modal */}
      {interactionDeal && (
        <InteractionModal
          isOpen={Boolean(interactionDeal)}
          onClose={() => setInteractionDeal(null)}
          entityType="Company"
          entityId={interactionDeal.companyId}
          entityLabel={`${getCompanyName(interactionDeal.companyId)} (${
            interactionDeal.dealName
          })`}
          onSubmit={(interaction: CustomerInteraction) => {
            dispatch(
              logInteraction({ ...interaction, dealId: interactionDeal.id })
            );
          }}
        />
      )}
    </div>
  );
}

export default function DealsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-[13px] text-[var(--text-secondary)]">
          Loading deals...
        </div>
      }
    >
      <DealsPageContent />
    </Suspense>
  );
}
