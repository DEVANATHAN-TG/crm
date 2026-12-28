'use client';

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  DndContext,
  DragEndEvent,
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
  AlertCircle,
  Archive,
  Briefcase,
  Building2,
  Calendar,
  ExternalLink,
  Kanban,
  List,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  User,
  X,
} from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import { usePipelines } from '@/hooks/usePipelines';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { companiesApi } from '@/lib/api/companies';
import {
  DealBoardColumn,
  DealBoardResponse,
  DealWithVersion,
  dealsApi,
  mapDealDto,
} from '@/lib/api/deals';
import { ApiError } from '@/lib/api/client';
import { Deal, StageCategory } from '@/types/crm';
import { formatCurrency, formatDate } from '@/lib/formatters';
import {
  Button,
  Input,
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
import { DealFormModal } from '@/components/deals/DealFormModal';
import { DealOutcomeModal } from '@/components/deals/DealOutcomeModal';

type ViewMode = 'board' | 'table';

interface PendingOutcomeMove {
  deal: Deal;
  targetStageId: string;
  targetCategory: 'Won' | 'Lost';
  fromStageId: string;
}

function getStageTone(category: StageCategory): StatusDotTone {
  if (category === 'Won') return 'won';
  if (category === 'Lost') return 'lost';
  return 'proposal';
}

function formatCompactMoney(amount: number, currencyCode: string): string {
  return formatCurrency(amount, currencyCode);
}

interface SortableDealCardProps {
  deal: Deal;
  companyName: string;
  ownerName: string;
  currencyCode: string;
  timeZone: string;
  canDrag: boolean;
  onEdit: (deal: Deal) => void;
  onArchiveToggle: (deal: Deal) => void;
  canEdit: boolean;
  canDelete: boolean;
}

function DealCardBody({
  deal,
  companyName,
  ownerName,
  currencyCode,
  timeZone,
  isDraggingOverlay = false,
  onEdit,
  onArchiveToggle,
  canEdit,
  canDelete,
}: Omit<SortableDealCardProps, 'canDrag'> & { isDraggingOverlay?: boolean }) {
  const router = useRouter();
  return (
    <div
      className={`rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-3.5 transition-shadow ${
        isDraggingOverlay
          ? 'shadow-[var(--shadow-popover)] ring-2 ring-[var(--accent)]/40 rotate-1'
          : 'shadow-[var(--shadow-xs)] hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-sm)]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <Link
          href={`/deals/${deal.id}`}
          onClick={(e) => e.stopPropagation()}
          className="line-clamp-2 text-[13px] font-semibold leading-snug text-[var(--text-primary)] hover:text-[var(--accent)]"
        >
          {deal.dealName}
        </Link>
        {!isDraggingOverlay && (canEdit || canDelete) && (
          <div onClick={(e) => e.stopPropagation()}>
            <RowActionsMenu
              ariaLabel={`Actions for ${deal.dealName}`}
              items={[
                {
                  id: 'view',
                  label: 'View Deal 360°',
                  icon: <ExternalLink className="h-3.5 w-3.5" />,
                },
                ...(canEdit
                  ? [
                      {
                        id: 'edit',
                        label: 'Edit Deal',
                        icon: <User className="h-3.5 w-3.5" />,
                      },
                    ]
                  : []),
                ...(canDelete
                  ? [
                      {
                        id: 'archive',
                        label: deal.isArchived ? 'Restore Deal' : 'Archive Deal',
                        icon: deal.isArchived ? (
                          <RotateCcw className="h-3.5 w-3.5" />
                        ) : (
                          <Archive className="h-3.5 w-3.5" />
                        ),
                        danger: !deal.isArchived,
                      },
                    ]
                  : []),
              ]}
              onSelect={(item) => {
                if (item.id === 'view') router.push(`/deals/${deal.id}`);
                else if (item.id === 'edit') onEdit(deal);
                else if (item.id === 'archive') onArchiveToggle(deal);
              }}
            />
          </div>
        )}
      </div>

      <div className="mt-2 flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)]">
        <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
        <span className="truncate">{companyName}</span>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-[14px] font-semibold tabular-nums text-[var(--text-primary)]">
          {formatCompactMoney(deal.dealValue, currencyCode)}
        </span>
        {deal.expectedClosingDate && (
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
            <Calendar className="h-3 w-3" />
            {formatDate(deal.expectedClosingDate, timeZone)}
          </span>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-subtle)] text-[9px] font-semibold text-[var(--accent)]">
            {getInitials(ownerName)}
          </span>
          <span className="truncate text-[11px] text-[var(--text-secondary)]">
            {ownerName}
          </span>
        </div>
        <StatusDot
          status={deal.closureStatus}
          tone={
            deal.closureStatus === 'Won'
              ? 'won'
              : deal.closureStatus === 'Lost'
              ? 'lost'
              : 'muted'
          }
        />
      </div>
    </div>
  );
}

function SortableDealCard(props: SortableDealCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: props.deal.id,
    disabled: !props.canDrag,
    data: { deal: props.deal, stageId: props.deal.dealStageId },
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={props.canDrag ? 'cursor-grab active:cursor-grabbing' : ''}
    >
      <DealCardBody {...props} />
    </div>
  );
}

interface BoardColumnProps {
  column: DealBoardColumn;
  deals: Deal[];
  companyNames: Map<string, string>;
  employeeNames: Map<string, string>;
  currencyCode: string;
  timeZone: string;
  canDrag: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (deal: Deal) => void;
  onArchiveToggle: (deal: Deal) => void;
}

function BoardColumn({
  column,
  deals,
  companyNames,
  employeeNames,
  currencyCode,
  timeZone,
  canDrag,
  canEdit,
  canDelete,
  onEdit,
  onArchiveToggle,
}: BoardColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `stage:${column.stage.id}`,
    data: { stageId: column.stage.id },
  });

  return (
    <div
      ref={setNodeRef}
      className={`flex w-[300px] shrink-0 flex-col rounded-[var(--radius-md)] border transition-colors ${
        isOver
          ? 'border-[var(--accent)] bg-[var(--accent-subtle)]/30'
          : 'border-[var(--border)] bg-[var(--surface-subtle)]/60'
      }`}
    >
      <div className="border-b border-[var(--border)] px-3.5 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <StatusDot
              status={column.stage.stageName}
              tone={getStageTone(column.stage.stageCategory)}
              dotOnly
            />
            <h3 className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
              {column.stage.stageName}
            </h3>
            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--surface)] px-1.5 text-[11px] font-semibold tabular-nums text-[var(--text-secondary)] border border-[var(--border)]">
              {column.totals.count}
            </span>
          </div>
          <span className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
            {column.stage.probability}%
          </span>
        </div>
        <p className="mt-1 text-[12px] font-semibold tabular-nums text-[var(--text-secondary)]">
          {formatCompactMoney(column.totals.totalValue, currencyCode)}
        </p>
      </div>

      <SortableContext
        items={deals.map((d) => d.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex min-h-[260px] flex-1 flex-col gap-2.5 p-2.5">
          {deals.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] p-4 text-center text-[12px] text-[var(--text-muted)]">
              Drop deals here
            </div>
          ) : (
            deals.map((deal) => (
              <SortableDealCard
                key={deal.id}
                deal={deal}
                companyName={companyNames.get(deal.companyId) ?? 'Unknown Company'}
                ownerName={
                  deal.assignedEmployeeId
                    ? (employeeNames.get(deal.assignedEmployeeId) ?? 'Assigned')
                    : 'Unassigned'
                }
                currencyCode={currencyCode}
                timeZone={timeZone}
                canDrag={canDrag}
                canEdit={canEdit}
                canDelete={canDelete}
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
  const router = useRouter();
  const { toast } = useToast();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);

  const canView = hasAction(permissions, 'Deals', 'View');
  const canCreate = hasAction(permissions, 'Deals', 'Create');
  const canEdit = hasAction(permissions, 'Deals', 'Edit');
  const canDelete = hasAction(permissions, 'Deals', 'Delete');

  const {
    pipelines,
    isLoading: pipelinesLoading,
    error: pipelinesError,
  } = usePipelines();
  const { employees } = useEmployeeOptions();

  const [viewMode, setViewMode] = useState<ViewMode>('board');
  const [selectedPipelineId, setSelectedPipelineId] = useState<string>('');

  // Lookup maps
  const [companyNames, setCompanyNames] = useState<Map<string, string>>(
    () => new Map()
  );
  const employeeNames = useMemo(() => {
    const map = new Map<string, string>();
    employees.forEach((emp) => map.set(emp.id, emp.fullName));
    return map;
  }, [employees]);

  // Board state
  const [board, setBoard] = useState<DealBoardResponse | null>(null);
  const [boardLoading, setBoardLoading] = useState(true);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [boardForbidden, setBoardForbidden] = useState(false);
  const [boardReloadTick, setBoardReloadTick] = useState(0);
  const [activeDragDealId, setActiveDragDealId] = useState<string | null>(null);

  // Table state
  const [tableItems, setTableItems] = useState<DealWithVersion[]>([]);
  const [tableTotal, setTableTotal] = useState(0);
  const [tablePage, setTablePage] = useState(1);
  const [tableLimit, setTableLimit] = useState(10);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | 'Open' | 'Won' | 'Lost'>(
    ''
  );
  const [ownerFilter, setOwnerFilter] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [tableLoading, setTableLoading] = useState(false);
  const [tableError, setTableError] = useState<string | null>(null);
  const [tableForbidden, setTableForbidden] = useState(false);
  const [tableReloadTick, setTableReloadTick] = useState(0);

  // Modals & action feedback
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<DealWithVersion | null>(null);
  const [pendingOutcome, setPendingOutcome] = useState<PendingOutcomeMove | null>(
    null
  );
  const [archiveTarget, setArchiveTarget] = useState<Deal | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const activePipelineId = useMemo(() => {
    if (
      selectedPipelineId &&
      pipelines.some((p) => p.id === selectedPipelineId && p.isActive)
    ) {
      return selectedPipelineId;
    }
    const def = pipelines.find((p) => p.isDefault && p.isActive);
    const first = pipelines.find((p) => p.isActive);
    return def?.id ?? first?.id ?? '';
  }, [pipelines, selectedPipelineId]);

  const activePipelineStages = useMemo(() => {
    const p = pipelines.find((item) => item.id === activePipelineId);
    if (!p) return [];
    return [...p.stages].sort((a, b) => a.stageOrder - b.stageOrder);
  }, [pipelines, activePipelineId]);

  const allStagesMap = useMemo(() => {
    const map = new Map<
      string,
      { id: string; stageName: string; stageCategory: StageCategory; pipelineId: string }
    >();
    pipelines.forEach((p) => {
      p.stages.forEach((s) => {
        map.set(s.id, {
          id: s.id,
          stageName: s.stageName,
          stageCategory: s.stageCategory,
          pipelineId: p.id,
        });
      });
    });
    return map;
  }, [pipelines]);

  // Debounce table search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setTablePage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Load company lookup map for displaying company names
  useEffect(() => {
    if (!canView) return;
    let active = true;
    companiesApi
      .listCompanies({ limit: 100, isArchived: false })
      .then((res) => {
        if (!active) return;
        const map = new Map<string, string>();
        res.items.forEach((c) => {
          map.set(c.id ?? c._id ?? '', c.companyName);
        });
        setCompanyNames(map);
      })
      .catch(() => {
        // Non-fatal: company names fall back to "Unknown Company"
      });
    return () => {
      active = false;
    };
  }, [canView, boardReloadTick, tableReloadTick]);

  // Load Kanban board
  useEffect(() => {
    if (!canView || viewMode !== 'board') return;
    let active = true;

    dealsApi
      .getBoard(activePipelineId || undefined)
      .then((data) => {
        if (!active) return;
        setBoard(data);
        setBoardError(null);
        setBoardForbidden(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 403) {
          setBoardForbidden(true);
        } else if (err instanceof ApiError) {
          setBoardError(err.message);
        } else {
          setBoardError('Failed to load deals board.');
        }
      })
      .finally(() => {
        if (active) setBoardLoading(false);
      });

    return () => {
      active = false;
    };
  }, [canView, viewMode, activePipelineId, boardReloadTick]);

  // Load Table view
  useEffect(() => {
    if (!canView || viewMode !== 'table') return;
    let active = true;

    dealsApi
      .listDeals({
        page: tablePage,
        limit: tableLimit,
        pipelineId: activePipelineId || undefined,
        closureStatus: statusFilter || undefined,
        assignedEmployeeId: ownerFilter || undefined,
        search: debouncedSearch || undefined,
        isArchived: showArchived,
      })
      .then((res) => {
        if (!active) return;
        setTableItems(res.items.map(mapDealDto));
        setTableTotal(res.meta.total);
        setTableError(null);
        setTableForbidden(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 403) {
          setTableForbidden(true);
        } else if (err instanceof ApiError) {
          setTableError(err.message);
        } else {
          setTableError('Failed to load deals.');
        }
      })
      .finally(() => {
        if (active) setTableLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    canView,
    viewMode,
    tablePage,
    tableLimit,
    activePipelineId,
    statusFilter,
    ownerFilter,
    debouncedSearch,
    showArchived,
    tableReloadTick,
  ]);

  const reloadAll = useCallback(() => {
    setActionError(null);
    if (viewMode === 'board') {
      setBoardLoading(true);
      setBoardError(null);
      setBoardReloadTick((t) => t + 1);
    } else {
      setTableLoading(true);
      setTableError(null);
      setTableReloadTick((t) => t + 1);
    }
  }, [viewMode]);

  const mappedBoardDeals = useMemo(() => {
    const byStage = new Map<string, DealWithVersion[]>();
    const byId = new Map<string, DealWithVersion>();
    if (!board) return { byStage, byId };
    board.columns.forEach((col) => {
      const mapped = col.deals.map(mapDealDto);
      byStage.set(col.stage.id, mapped);
      mapped.forEach((item) => byId.set(item.deal.id, item));
    });
    return { byStage, byId };
  }, [board]);

  const executeMoveStage = useCallback(
    async (
      dealId: string,
      fromStageId: string,
      toStageId: string,
      lostReason?: string
    ) => {
      setActionError(null);

      // Snapshot board for revert on any error
      const previousBoard = board;
      const previousTable = tableItems;

      if (viewMode === 'board' && board) {
        const nextColumns = board.columns.map((col) => ({
          ...col,
          deals: [...col.deals],
          totals: { ...col.totals },
        }));
        const fromCol = nextColumns.find((c) => c.stage.id === fromStageId);
        const toCol = nextColumns.find((c) => c.stage.id === toStageId);
        if (fromCol && toCol) {
          const idx = fromCol.deals.findIndex(
            (d) => (d.id ?? d._id ?? '') === dealId
          );
          if (idx !== -1) {
            const [moved] = fromCol.deals.splice(idx, 1);
            const movedVal = Number(moved.dealValue ?? 0);
            fromCol.totals.count = Math.max(0, fromCol.totals.count - 1);
            fromCol.totals.totalValue = Math.max(
              0,
              fromCol.totals.totalValue - movedVal
            );
            toCol.deals.unshift({
              ...moved,
              dealStageId: toStageId,
              closureStatus: toCol.stage.stageCategory,
              lostReason: lostReason ?? moved.lostReason,
            });
            toCol.totals.count += 1;
            toCol.totals.totalValue += movedVal;
          }
        }
        setBoard({ ...board, columns: nextColumns });
      } else if (viewMode === 'table') {
        const targetStage = allStagesMap.get(toStageId);
        setTableItems((prev) =>
          prev.map((item) =>
            item.deal.id === dealId
              ? {
                  ...item,
                  deal: {
                    ...item.deal,
                    dealStageId: toStageId,
                    closureStatus:
                      targetStage?.stageCategory ?? item.deal.closureStatus,
                  },
                }
              : item
          )
        );
      }

      try {
        const res = await dealsApi.moveStage(dealId, {
          dealStageId: toStageId,
          ...(lostReason ? { lostReason } : {}),
        });
        const updatedMapped = mapDealDto(res.deal);

        if (viewMode === 'board') {
          setBoard((current) => {
            if (!current) return current;
            return {
              ...current,
              columns: current.columns.map((col) => {
                const apiTotals = res.columns[col.stage.id];
                const updatedDeals = col.deals.map((d) =>
                  (d.id ?? d._id ?? '') === dealId ? res.deal : d
                );
                return {
                  ...col,
                  deals: updatedDeals,
                  totals: apiTotals ?? col.totals,
                };
              }),
            };
          });
        } else {
          setTableItems((prev) =>
            prev.map((item) =>
              item.deal.id === dealId ? updatedMapped : item
            )
          );
        }

        const stageLabel =
          allStagesMap.get(toStageId)?.stageName ?? 'new stage';
        toast({
          variant: 'success',
          title: 'Stage updated',
          description: `Moved to ${stageLabel}.`,
        });
      } catch (err) {
        // Revert UI immediately on failure
        if (viewMode === 'board' && previousBoard) {
          setBoard(previousBoard);
        } else if (viewMode === 'table') {
          setTableItems(previousTable);
        }
        const message =
          err instanceof ApiError
            ? err.message
            : 'Failed to move deal stage. Reverted.';
        setActionError(message);
        toast({
          variant: 'error',
          title: 'Could not move deal',
          description: message,
        });
      }
    },
    [board, tableItems, viewMode, allStagesMap, toast]
  );

  const requestStageMove = useCallback(
    (deal: Deal, toStageId: string) => {
      if (!canEdit || deal.isArchived) return;
      if (deal.dealStageId === toStageId) return;
      const targetStage = allStagesMap.get(toStageId);
      if (!targetStage) return;

      if (
        targetStage.stageCategory === 'Won' ||
        targetStage.stageCategory === 'Lost'
      ) {
        setPendingOutcome({
          deal,
          targetStageId: toStageId,
          targetCategory: targetStage.stageCategory,
          fromStageId: deal.dealStageId,
        });
        return;
      }

      void executeMoveStage(deal.id, deal.dealStageId, toStageId);
    },
    [canEdit, allStagesMap, executeMoveStage]
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragDealId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragDealId(null);
    const { active, over } = event;
    if (!over || !board) return;

    const dealId = String(active.id);
    const activeItem = mappedBoardDeals.byId.get(dealId);
    if (!activeItem) return;

    const overId = String(over.id);
    let targetStageId: string | null = null;

    if (overId.startsWith('stage:')) {
      targetStageId = overId.replace('stage:', '');
    } else {
      const overItem = mappedBoardDeals.byId.get(overId);
      if (overItem) {
        targetStageId = overItem.deal.dealStageId;
      }
    }

    if (!targetStageId || targetStageId === activeItem.deal.dealStageId) {
      return;
    }

    requestStageMove(activeItem.deal, targetStageId);
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    setActionError(null);
    try {
      if (archiveTarget.isArchived) {
        await dealsApi.restoreDeal(archiveTarget.id);
        toast({
          variant: 'success',
          title: 'Deal restored',
          description: `${archiveTarget.dealName} has been restored.`,
        });
      } else {
        await dealsApi.archiveDeal(archiveTarget.id);
        toast({
          variant: 'success',
          title: 'Deal archived',
          description: `${archiveTarget.dealName} has been archived.`,
        });
      }
      setArchiveTarget(null);
      reloadAll();
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Failed to update deal archive status.';
      setActionError(message);
      setArchiveTarget(null);
      toast({
        variant: 'error',
        title: 'Action failed',
        description: message,
      });
    }
  };

  const handleEditDeal = useCallback(
    (deal: Deal) => {
      const found =
        viewMode === 'board'
          ? mappedBoardDeals.byId.get(deal.id)
          : tableItems.find((item) => item.deal.id === deal.id);
      setEditingDeal(found ?? { deal, version: 0 });
      setIsFormOpen(true);
    },
    [viewMode, mappedBoardDeals.byId, tableItems]
  );

  const activeDragDeal = activeDragDealId
    ? mappedBoardDeals.byId.get(activeDragDealId)?.deal ?? null
    : null;

  const tableColumns: TableColumn<DealWithVersion>[] = useMemo(
    () => [
      {
        key: 'dealName',
        header: 'Deal',
        render: ({ deal }) => (
          <div className="min-w-[180px]">
            <Link
              href={`/deals/${deal.id}`}
              className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]"
            >
              {deal.dealName}
            </Link>
            <p className="text-[12px] text-[var(--text-muted)]">
              {companyNames.get(deal.companyId) ?? 'Unknown Company'}
            </p>
          </div>
        ),
      },
      {
        key: 'stage',
        header: 'Stage',
        render: ({ deal }) => {
          const stages =
            pipelines
              .find((p) => p.id === deal.pipelineId)
              ?.stages.slice()
              .sort((a, b) => a.stageOrder - b.stageOrder) ?? [];
          if (!canEdit || deal.isArchived || stages.length === 0) {
            return (
              <StatusDot
                status={
                  allStagesMap.get(deal.dealStageId)?.stageName ?? 'Unknown'
                }
                tone={
                  deal.closureStatus === 'Won'
                    ? 'won'
                    : deal.closureStatus === 'Lost'
                    ? 'lost'
                    : 'proposal'
                }
              />
            );
          }
          return (
            <select
              id={`deal-stage-${deal.id}`}
              name={`deal-stage-${deal.id}`}
              aria-label={`Stage for ${deal.dealName}`}
              value={deal.dealStageId}
              onChange={(e) => requestStageMove(deal, e.target.value)}
              className="h-8 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            >
              {stages.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.stageName}
                </option>
              ))}
            </select>
          );
        },
      },
      {
        key: 'value',
        header: 'Value',
        align: 'right',
        render: ({ deal }) => (
          <span className="font-semibold tabular-nums text-[var(--text-primary)]">
            {formatCurrency(deal.dealValue, workspace.currencyCode)}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: ({ deal }) => (
          <StatusDot
            status={deal.closureStatus}
            tone={
              deal.closureStatus === 'Won'
                ? 'won'
                : deal.closureStatus === 'Lost'
                ? 'lost'
                : 'muted'
            }
          />
        ),
      },
      {
        key: 'owner',
        header: 'Owner',
        render: ({ deal }) => (
          <span className="text-[13px] text-[var(--text-secondary)]">
            {deal.assignedEmployeeId
              ? (employeeNames.get(deal.assignedEmployeeId) ?? 'Assigned')
              : 'Unassigned'}
          </span>
        ),
      },
      {
        key: 'closingDate',
        header: 'Expected Close',
        render: ({ deal }) => (
          <span className="text-[12px] tabular-nums text-[var(--text-secondary)]">
            {deal.expectedClosingDate
              ? formatDate(deal.expectedClosingDate, workspace.timeZone)
              : '—'}
          </span>
        ),
      },
      {
        key: 'actions',
        header: '',
        align: 'right',
        render: ({ deal }) => (
          <RowActionsMenu
            ariaLabel={`Actions for ${deal.dealName}`}
            items={[
              {
                id: 'view',
                label: 'View Deal 360°',
                icon: <ExternalLink className="h-3.5 w-3.5" />,
              },
              ...(canEdit
                ? [
                    {
                      id: 'edit',
                      label: 'Edit Deal',
                      icon: <User className="h-3.5 w-3.5" />,
                    },
                  ]
                : []),
              ...(canDelete
                ? [
                    {
                      id: 'archive',
                      label: deal.isArchived ? 'Restore Deal' : 'Archive Deal',
                      icon: deal.isArchived ? (
                        <RotateCcw className="h-3.5 w-3.5" />
                      ) : (
                        <Archive className="h-3.5 w-3.5" />
                      ),
                      danger: !deal.isArchived,
                    },
                  ]
                : []),
            ]}
            onSelect={(item) => {
              if (item.id === 'view') router.push(`/deals/${deal.id}`);
              else if (item.id === 'edit') handleEditDeal(deal);
              else if (item.id === 'archive') setArchiveTarget(deal);
            }}
          />
        ),
      },
    ],
    [
      companyNames,
      pipelines,
      allStagesMap,
      canEdit,
      canDelete,
      workspace.currencyCode,
      workspace.timeZone,
      employeeNames,
      requestStageMove,
      handleEditDeal,
      router,
    ]
  );

  if (boardForbidden || tableForbidden) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-lost)]/10 text-[var(--status-lost)]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          Access Restricted
        </h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          You do not have permission to view Deals.
        </p>
      </div>
    );
  }

  return (
    <PermissionGate module="Deals" action="View">
      <div className="space-y-5">
        <PageHeader
          title="Deals"
          subtitle="Track opportunities across pipeline stages and close revenue."
          secondarySlot={
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('board');
                    setBoardLoading(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                    viewMode === 'board'
                      ? 'bg-[var(--accent-subtle)] text-[var(--accent)]'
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
                    setTableLoading(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                    viewMode === 'table'
                      ? 'bg-[var(--accent-subtle)] text-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  Table
                </button>
              </div>

              <Button
                variant="secondary"
                size="sm"
                onClick={reloadAll}
                icon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Refresh
              </Button>
            </div>
          }
          actionLabel={canCreate ? 'New Deal' : undefined}
          actionIcon={canCreate ? <Plus className="h-3.5 w-3.5" /> : undefined}
          onAction={
            canCreate
              ? () => {
                  setEditingDeal(null);
                  setIsFormOpen(true);
                }
              : undefined
          }
        />

        {/* Filters / Pipeline Switcher */}
        <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="pipeline-switcher"
              className="text-[12px] font-medium text-[var(--text-secondary)]"
            >
              Pipeline
            </label>
            <select
              id="pipeline-switcher"
              name="pipelineId"
              value={activePipelineId}
              disabled={pipelinesLoading || pipelines.length === 0}
              onChange={(e) => {
                setSelectedPipelineId(e.target.value);
                setTablePage(1);
                if (viewMode === 'board') setBoardLoading(true);
                else setTableLoading(true);
              }}
              className="h-9 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            >
              {pipelines
                .filter((p) => p.isActive)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.pipelineName}
                    {p.isDefault ? ' (Default)' : ''}
                  </option>
                ))}
            </select>
          </div>

          {viewMode === 'table' && (
            <>
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search deals..."
                  className="pl-8"
                />
              </div>

              <select
                id="deals-status-filter"
                name="statusFilter"
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(
                    e.target.value as '' | 'Open' | 'Won' | 'Lost'
                  );
                  setTablePage(1);
                  setTableLoading(true);
                }}
                className="h-9 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">All Statuses</option>
                <option value="Open">Open</option>
                <option value="Won">Won</option>
                <option value="Lost">Lost</option>
              </select>

              <select
                id="deals-owner-filter"
                name="ownerFilter"
                aria-label="Filter by owner"
                value={ownerFilter}
                onChange={(e) => {
                  setOwnerFilter(e.target.value);
                  setTablePage(1);
                  setTableLoading(true);
                }}
                className="h-9 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">All Owners</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>

              <label
                htmlFor="deals-show-archived"
                className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)] cursor-pointer"
              >
                <input
                  id="deals-show-archived"
                  name="showArchived"
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => {
                    setShowArchived(e.target.checked);
                    setTablePage(1);
                    setTableLoading(true);
                  }}
                  className="rounded border-[var(--border)]"
                />
                Show Archived
              </label>
            </>
          )}
        </div>

        {(actionError || boardError || tableError || pipelinesError) && (
          <div className="flex items-start justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-[13px] text-[var(--status-lost)]">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {actionError || boardError || tableError || pipelinesError}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setBoardError(null);
                setTableError(null);
              }}
              aria-label="Dismiss error"
              className="rounded p-0.5 hover:bg-[var(--status-lost)]/10 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* BOARD VIEW */}
        {viewMode === 'board' && (
          <>
            {boardLoading && !board ? (
              <div className="flex gap-4 overflow-x-auto pb-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-[380px] w-[300px] shrink-0 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)]"
                  />
                ))}
              </div>
            ) : !board || board.columns.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="No pipeline stages found"
                description="Create a pipeline and stages in Pipelines before tracking deals."
              />
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCorners}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
              >
                <div className="flex gap-4 overflow-x-auto pb-4">
                  {board.columns.map((column) => (
                    <BoardColumn
                      key={column.stage.id}
                      column={column}
                      deals={(
                        mappedBoardDeals.byStage.get(column.stage.id) ?? []
                      ).map((x) => x.deal)}
                      companyNames={companyNames}
                      employeeNames={employeeNames}
                      currencyCode={workspace.currencyCode}
                      timeZone={workspace.timeZone}
                      canDrag={canEdit}
                      canEdit={canEdit}
                      canDelete={canDelete}
                      onEdit={handleEditDeal}
                      onArchiveToggle={(d) => setArchiveTarget(d)}
                    />
                  ))}
                </div>

                <DragOverlay>
                  {activeDragDeal ? (
                    <div className="w-[280px]">
                      <DealCardBody
                        deal={activeDragDeal}
                        companyName={
                          companyNames.get(activeDragDeal.companyId) ??
                          'Unknown Company'
                        }
                        ownerName={
                          activeDragDeal.assignedEmployeeId
                            ? (employeeNames.get(
                                activeDragDeal.assignedEmployeeId
                              ) ?? 'Assigned')
                            : 'Unassigned'
                        }
                        currencyCode={workspace.currencyCode}
                        timeZone={workspace.timeZone}
                        isDraggingOverlay
                        onEdit={() => {}}
                        onArchiveToggle={() => {}}
                        canEdit={false}
                        canDelete={false}
                      />
                    </div>
                  ) : null}
                </DragOverlay>
              </DndContext>
            )}
          </>
        )}

        {/* TABLE VIEW */}
        {viewMode === 'table' && (
          <div className="space-y-3">
            {tableLoading ? (
              <div className="h-[300px] animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)]" />
            ) : tableItems.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="No deals found"
                description="Try adjusting your filters or create a new deal."
                actionLabel={canCreate ? 'New Deal' : undefined}
                onAction={
                  canCreate
                    ? () => {
                        setEditingDeal(null);
                        setIsFormOpen(true);
                      }
                    : undefined
                }
              />
            ) : (
              <>
                <Table
                  columns={tableColumns}
                  data={tableItems}
                  rowKey={(row) => row.deal.id}
                />
                <Pagination
                  page={tablePage}
                  pageSize={tableLimit}
                  totalItems={tableTotal}
                  onPageChange={(p) => {
                    setTablePage(p);
                    setTableLoading(true);
                  }}
                  onPageSizeChange={(limit) => {
                    setTableLimit(limit);
                    setTablePage(1);
                    setTableLoading(true);
                  }}
                />
              </>
            )}
          </div>
        )}

        {/* Modals */}
        {isFormOpen && (
          <DealFormModal
            isOpen={isFormOpen}
            onClose={() => {
              setIsFormOpen(false);
              setEditingDeal(null);
            }}
            initialDeal={editingDeal?.deal ?? null}
            expectedVersion={editingDeal?.version ?? 0}
            defaultPipelineId={activePipelineId || undefined}
            onSaved={() => {
              toast({
                variant: 'success',
                title: editingDeal ? 'Deal updated' : 'Deal created',
                description: 'Your changes have been saved.',
              });
              reloadAll();
            }}
          />
        )}

        {pendingOutcome && (
          <DealOutcomeModal
            isOpen={!!pendingOutcome}
            onClose={() => setPendingOutcome(null)}
            deal={pendingOutcome.deal}
            initialOutcome={pendingOutcome.targetCategory}
            onConfirm={(_outcome, lostReason) => {
              const { deal, fromStageId, targetStageId } = pendingOutcome;
              // If user toggled outcome inside modal, pick matching category stage if available
              const chosenStage =
                activePipelineStages.find(
                  (s) => s.stageCategory === _outcome
                )?.id ?? targetStageId;
              setPendingOutcome(null);
              void executeMoveStage(deal.id, fromStageId, chosenStage, lostReason);
            }}
          />
        )}

        {archiveTarget && (
          <ArchiveConfirmModal
            isOpen={!!archiveTarget}
            onClose={() => setArchiveTarget(null)}
            onConfirm={() => void handleConfirmArchive()}
            entityType="Deal"
            entityName={archiveTarget.dealName}
            isCurrentlyArchived={archiveTarget.isArchived}
          />
        )}
      </div>
    </PermissionGate>
  );
}

export default function DealsPage() {
  return (
    <Suspense
      fallback={
        <div className="h-[400px] animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)]" />
      }
    >
      <DealsPageContent />
    </Suspense>
  );
}
