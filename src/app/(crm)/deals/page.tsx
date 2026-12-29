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
  AlertCircle,
  Archive,
  Briefcase,
  ExternalLink,
  Filter,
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
import {
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { usePipelines } from '@/hooks/usePipelines';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { useScopedEmployeeFilterOptions } from '@/hooks/useScopedEmployeeFilterOptions';
import {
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
  Table,
  TableColumn,
  useToast,
} from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { PermissionGate } from '@/components/shared/PermissionGate';
import { ArchiveConfirmModal } from '@/components/shared/ArchiveConfirmModal';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import {
  KanbanBoard,
  KanbanBoardSkeleton,
  KanbanColumnDef,
  KanbanDotColor,
} from '@/components/shared/KanbanBoard';
import {
  CompactDealCard,
  formatDealCompanyLabel,
} from '@/components/deals/CompactDealCard';
import { DealFormModal } from '@/components/deals/DealFormModal';
import { DealOutcomeModal } from '@/components/deals/DealOutcomeModal';

type ViewMode = 'board' | 'table';

interface PendingOutcomeMove {
  deal: Deal;
  targetStageId: string;
  targetCategory: 'Won' | 'Lost';
  fromStageId: string;
}

const BOARD_PER_STAGE = 12;

function getLaneDotColor(category: StageCategory): KanbanDotColor {
  if (category === 'Won') return 'green';
  if (category === 'Lost') return 'red';
  return 'indigo';
}

function toYmdInTimeZone(isoDate: string, timeZone: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function getTodayYmdInTimeZone(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function formatShortDate(ymd: string): string {
  if (!ymd) return '';
  const d = new Date(`${ymd}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return ymd;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

function DealsPageContent() {
  const router = useRouter();
  const { toast } = useToast();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);

  const canView = hasAction(permissions, 'Deals', 'View');
  const canCreate = hasAction(permissions, 'Deals', 'Create');
  const canEdit = hasAction(permissions, 'Deals', 'Edit');
  const canDelete = hasAction(permissions, 'Deals', 'Delete');

  const todayYmd = useMemo(
    () => getTodayYmdInTimeZone(workspace.timeZone || 'UTC'),
    [workspace.timeZone]
  );

  const {
    pipelines,
    isLoading: pipelinesLoading,
    error: pipelinesError,
  } = usePipelines();
  const { employees } = useEmployeeOptions();
  const {
    options: filterEmployeeOptions,
    shouldShowFilter: showEmployeeFilter,
  } = useScopedEmployeeFilterOptions('Deals', canView);

  const [viewMode, setViewMode] = useState<ViewMode>('board');
  const [selectedPipelineId, setSelectedPipelineId] = useState<string>('');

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
  const [stagePageMap, setStagePageMap] = useState<Record<string, number>>({});
  const [stageLoadingMore, setStageLoadingMore] = useState<Record<string, boolean>>({});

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
  const [closeDateFilter, setCloseDateFilter] = useState(() =>
    getTodayYmdInTimeZone(workspace.timeZone || 'UTC')
  );
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftPipelineId, setDraftPipelineId] = useState('');
  const [draftStatus, setDraftStatus] = useState<'' | 'Open' | 'Won' | 'Lost'>('');
  const [draftOwner, setDraftOwner] = useState('');
  const [draftCloseDate, setDraftCloseDate] = useState(() =>
    getTodayYmdInTimeZone(workspace.timeZone || 'UTC')
  );
  const [draftShowArchived, setDraftShowArchived] = useState(false);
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

  // Load swimlane board (first 12 per stage, server-aggregated totals with active filters)
  useEffect(() => {
    if (!canView || viewMode !== 'board') return;
    let active = true;

    dealsApi
      .getBoard(activePipelineId || undefined, BOARD_PER_STAGE, {
        expectedClosingDate: closeDateFilter || undefined,
        closureStatus: statusFilter || undefined,
        assignedEmployeeId: ownerFilter || undefined,
      })
      .then((data) => {
        if (!active) return;
        setBoard(data);
        setStagePageMap({});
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
  }, [
    canView,
    viewMode,
    activePipelineId,
    closeDateFilter,
    statusFilter,
    ownerFilter,
    boardReloadTick,
  ]);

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
        expectedClosingDate: closeDateFilter || undefined,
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
    closeDateFilter,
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

  const handleLoadMoreStage = useCallback(
    async (stageId: string) => {
      const nextPage = (stagePageMap[stageId] ?? 1) + 1;
      setStageLoadingMore((prev) => ({ ...prev, [stageId]: true }));
      try {
        const res = await dealsApi.listDeals({
          dealStageId: stageId,
          pipelineId: activePipelineId || undefined,
          page: nextPage,
          limit: BOARD_PER_STAGE,
          isArchived: false,
        });
        setStagePageMap((prev) => ({ ...prev, [stageId]: nextPage }));
        setBoard((current) => {
          if (!current) return current;
          return {
            ...current,
            columns: current.columns.map((col) => {
              if (col.stage.id !== stageId) return col;
              const existingIds = new Set(
                col.deals.map((d) => String(d.id ?? d._id ?? ''))
              );
              const merged = [
                ...col.deals,
                ...res.items.filter(
                  (d) => !existingIds.has(String(d.id ?? d._id ?? ''))
                ),
              ];
              return {
                ...col,
                deals: merged,
                hasMore: merged.length < col.totals.count,
              };
            }),
          };
        });
      } catch (err) {
        toast({
          variant: 'error',
          title: 'Could not load more deals',
          description:
            err instanceof ApiError ? err.message : 'Please try again.',
        });
      } finally {
        setStageLoadingMore((prev) => ({ ...prev, [stageId]: false }));
      }
    },
    [stagePageMap, activePipelineId, toast]
  );

  const defaultPipelineId = useMemo(() => {
    const def = pipelines.find((p) => p.isDefault && p.isActive);
    const first = pipelines.find((p) => p.isActive);
    return def?.id ?? first?.id ?? '';
  }, [pipelines]);

  const activeFilterCount =
    (activePipelineId && defaultPipelineId && activePipelineId !== defaultPipelineId
      ? 1
      : 0) +
    (statusFilter ? 1 : 0) +
    (ownerFilter ? 1 : 0) +
    (closeDateFilter !== todayYmd ? 1 : 0) +
    (viewMode === 'table' && showArchived ? 1 : 0);

  const toggleFilterPanel = () => {
    if (!filterOpen) {
      setDraftPipelineId(activePipelineId);
      setDraftStatus(statusFilter);
      setDraftOwner(ownerFilter);
      setDraftCloseDate(closeDateFilter);
      setDraftShowArchived(showArchived);
    }
    setFilterOpen((prev) => !prev);
  };

  const applyDraftFilters = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (draftPipelineId && draftPipelineId !== selectedPipelineId) {
      setSelectedPipelineId(draftPipelineId);
    }
    setStatusFilter(draftStatus);
    setOwnerFilter(draftOwner);
    setCloseDateFilter(draftCloseDate);
    setShowArchived(draftShowArchived);
    setTablePage(1);
    if (viewMode === 'board') setBoardLoading(true);
    else setTableLoading(true);
  };

  const clearDraftFilters = () => {
    setDraftPipelineId(defaultPipelineId);
    setDraftStatus('');
    setDraftOwner('');
    setDraftCloseDate(todayYmd);
    setDraftShowArchived(false);
    setSelectedPipelineId('');
    setStatusFilter('');
    setOwnerFilter('');
    setCloseDateFilter(todayYmd);
    setShowArchived(false);
    setTablePage(1);
    if (viewMode === 'board') setBoardLoading(true);
    else setTableLoading(true);
  };

  const mappedBoardDeals = useMemo(() => {
    const byStage = new Map<string, DealWithVersion[]>();
    const byId = new Map<string, DealWithVersion>();
    if (!board) return { byStage, byId };
    board.columns.forEach((col) => {
      const mapped = col.deals.map(mapDealDto);
      mapped.forEach((item) => byId.set(item.deal.id, item));
      const filtered = mapped.filter(({ deal }) => {
        if (statusFilter && deal.closureStatus !== statusFilter) return false;
        if (ownerFilter && deal.assignedEmployeeId !== ownerFilter) return false;
        if (closeDateFilter) {
          if (!deal.expectedClosingDate) return false;
          const ymd = toYmdInTimeZone(
            deal.expectedClosingDate,
            workspace.timeZone || 'UTC'
          );
          if (ymd !== closeDateFilter) return false;
        }
        return true;
      });
      byStage.set(col.stage.id, filtered);
    });
    return { byStage, byId };
  }, [board, statusFilter, ownerFilter, closeDateFilter, workspace.timeZone]);

  const executeMoveStage = useCallback(
    async (
      dealId: string,
      fromStageId: string,
      toStageId: string,
      lostReason?: string
    ) => {
      setActionError(null);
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

  const columns: KanbanColumnDef<Deal>[] = useMemo(() => {
    if (!board) return [];
    return board.columns.map((col) => {
      const dealsInLane = (mappedBoardDeals.byStage.get(col.stage.id) ?? []).map(
        (x) => x.deal
      );
      return {
        id: col.stage.id,
        label: col.stage.stageName,
        dotColor: getLaneDotColor(col.stage.stageCategory),
        count: col.totals.count,
        totalLabel: formatCurrency(col.totals.totalValue, workspace.currencyCode),
        subtitle: `${col.stage.probability}%`,
        items: dealsInLane,
        emptyText: 'Drop a deal here',
        hasMore: Boolean(col.hasMore),
        isLoadingMore: Boolean(stageLoadingMore[col.stage.id]),
        onLoadMore: () => void handleLoadMoreStage(col.stage.id),
      };
    });
  }, [
    board,
    mappedBoardDeals.byStage,
    workspace.currencyCode,
    stageLoadingMore,
    handleLoadMoreStage,
  ]);

  const totalPipelineDealCount = useMemo(
    () => (board ? board.columns.reduce((sum, c) => sum + c.totals.count, 0) : 0),
    [board]
  );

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
              {formatDealCompanyLabel(deal)}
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
        header: 'Employee',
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
      <div className="space-y-4">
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
                type="button"
                variant={filterOpen ? 'primary' : 'secondary'}
                size="sm"
                aria-expanded={filterOpen}
                aria-controls="deals-filter-panel"
                icon={<Filter className="h-3.5 w-3.5" />}
                onClick={toggleFilterPanel}
              >
                <span className="inline-flex items-center gap-1.5">
                  Filter
                  {activeFilterCount > 0 && (
                    <span
                      className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-semibold ${
                        filterOpen
                          ? 'bg-white/25 text-white'
                          : 'bg-[var(--accent)] text-white'
                      }`}
                    >
                      {activeFilterCount}
                    </span>
                  )}
                </span>
              </Button>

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

        {/* Collapsible Horizontal Filter Panel (identical in Board & Table views) */}
        {filterOpen && (
          <div
            id="deals-filter-panel"
            role="region"
            aria-label="Deals filters"
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5"
          >
            <form onSubmit={applyDraftFilters} className="space-y-3">
              <div
                className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
                  showEmployeeFilter ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
                }`}
              >
                <div className="space-y-1">
                  <label
                    htmlFor="deals-close-date"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Expected Close Date
                  </label>
                  <input
                    id="deals-close-date"
                    name="expectedCloseDate"
                    type="date"
                    value={draftCloseDate}
                    onChange={(e) => setDraftCloseDate(e.target.value)}
                    onInput={(e) =>
                      setDraftCloseDate((e.target as HTMLInputElement).value)
                    }
                    className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="pipeline-switcher"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Pipeline
                  </label>
                  <select
                    id="pipeline-switcher"
                    name="pipelineId"
                    value={draftPipelineId || activePipelineId}
                    disabled={pipelinesLoading || pipelines.length === 0}
                    onChange={(e) => setDraftPipelineId(e.target.value)}
                    className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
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

                <div className="space-y-1">
                  <label
                    htmlFor="deals-status-filter"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Status
                  </label>
                  <select
                    id="deals-status-filter"
                    name="statusFilter"
                    value={draftStatus}
                    onChange={(e) =>
                      setDraftStatus(
                        e.target.value as '' | 'Open' | 'Won' | 'Lost'
                      )
                    }
                    className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="">All Statuses</option>
                    <option value="Open">Open</option>
                    <option value="Won">Won</option>
                    <option value="Lost">Lost</option>
                  </select>
                </div>

                {showEmployeeFilter && (
                  <div className="space-y-1">
                    <label
                      htmlFor="deals-owner-filter"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Employee
                    </label>
                    <select
                      id="deals-owner-filter"
                      name="ownerFilter"
                      value={draftOwner}
                      onChange={(e) => setDraftOwner(e.target.value)}
                      className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    >
                      <option value="">All</option>
                      {filterEmployeeOptions.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.isMe ? 'Me' : emp.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {(['Open', 'Won', 'Lost'] as const).map((st) => {
                    const active = draftStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          setDraftStatus((prev) => (prev === st ? '' : st))
                        }
                        className={`rounded-full border px-3 py-1 text-[13px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm'
                            : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 hover:bg-[var(--surface)]'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    type="button"
                    onClick={clearDraftFilters}
                  >
                    Clear
                  </Button>
                  <Button variant="primary" size="sm" type="submit">
                    Apply
                  </Button>
                </div>
              </div>
            </form>
          </div>
        )}

        {/* Active filter chips row */}
        {(closeDateFilter || statusFilter || ownerFilter) && (
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            {closeDateFilter && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[var(--text-primary)]">
                <span>
                  Expected close:{' '}
                  <strong>
                    {closeDateFilter === todayYmd
                      ? 'Today'
                      : formatShortDate(closeDateFilter)}
                  </strong>
                </span>
                <button
                  type="button"
                  aria-label="Clear expected close date filter"
                  onClick={() => {
                    setCloseDateFilter('');
                    setDraftCloseDate('');
                    setTablePage(1);
                    if (viewMode === 'board') setBoardLoading(true);
                    else setTableLoading(true);
                  }}
                  className="rounded-full p-0.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {statusFilter && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[var(--text-primary)]">
                <span>
                  Status: <strong>{statusFilter}</strong>
                </span>
                <button
                  type="button"
                  aria-label="Clear status filter"
                  onClick={() => {
                    setStatusFilter('');
                    setDraftStatus('');
                    setTablePage(1);
                    if (viewMode === 'board') setBoardLoading(true);
                    else setTableLoading(true);
                  }}
                  className="rounded-full p-0.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {ownerFilter && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[var(--text-primary)]">
                <span>
                  Employee:{' '}
                  <strong>
                    {ownerFilter === currentUser.id
                      ? 'Me'
                      : filterEmployeeOptions.find((e) => e.id === ownerFilter)
                          ?.fullName ??
                        employeeNames.get(ownerFilter) ??
                        'Selected'}
                  </strong>
                </span>
                <button
                  type="button"
                  aria-label="Clear employee filter"
                  onClick={() => {
                    setOwnerFilter('');
                    setDraftOwner('');
                    setTablePage(1);
                    if (viewMode === 'board') setBoardLoading(true);
                    else setTableLoading(true);
                  }}
                  className="rounded-full p-0.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
          </div>
        )}

        {/* Search bar for Table View */}
        {viewMode === 'table' && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search deals..."
                className="pl-8"
              />
            </div>
            <label
              htmlFor="deals-show-archived"
              className="inline-flex shrink-0 items-center gap-1.5 text-[13px] text-[var(--text-secondary)] cursor-pointer"
            >
              <input
                id="deals-show-archived"
                name="showArchived"
                type="checkbox"
                checked={showArchived}
                onChange={(e) => {
                  setShowArchived(e.target.checked);
                  setDraftShowArchived(e.target.checked);
                  setTablePage(1);
                  setTableLoading(true);
                }}
                className="rounded border-[var(--border)]"
              />
              Show Archived
            </label>
          </div>
        )}

        {(actionError || boardError || tableError || pipelinesError) && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-[13px] text-[var(--status-lost)]">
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

        {/* HORIZONTAL KANBAN BOARD VIEW */}
        {viewMode === 'board' && (
          <>
            {boardLoading && !board ? (
              <KanbanBoardSkeleton columns={4} />
            ) : !board || board.columns.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="No pipeline stages found"
                description="Create a pipeline and stages in Pipelines before tracking deals."
              />
            ) : (
              <KanbanBoard<Deal>
                ariaLabel="Deals pipeline board"
                columns={columns}
                canDrag={canEdit}
                onMove={(dealId, _fromStageId, toStageId) => {
                  const found = mappedBoardDeals.byId.get(dealId);
                  if (found) requestStageMove(found.deal, toStageId);
                }}
                heightClassName={
                  filterOpen
                    ? 'h-[calc(100dvh-340px)] min-h-[420px]'
                    : 'h-[calc(100dvh-215px)] min-h-[420px]'
                }
                emptyState={
                  totalPipelineDealCount === 0 ? (
                    <EmptyState
                      icon={Briefcase}
                      title={
                        closeDateFilter
                          ? `No deals expected to close on ${formatShortDate(closeDateFilter)}`
                          : 'No deals in this pipeline'
                      }
                      description={
                        closeDateFilter
                          ? 'Try viewing all dates or create a new deal.'
                          : 'Create your first deal to start tracking opportunities.'
                      }
                      actionLabel={
                        closeDateFilter
                          ? 'Show all dates'
                          : canCreate
                          ? 'New Deal'
                          : undefined
                      }
                      onAction={
                        closeDateFilter
                          ? () => {
                              setCloseDateFilter('');
                              setDraftCloseDate('');
                              setBoardLoading(true);
                            }
                          : canCreate
                          ? () => {
                              setEditingDeal(null);
                              setIsFormOpen(true);
                            }
                          : undefined
                      }
                    />
                  ) : undefined
                }
                renderCard={(deal) => {
                  const stage = allStagesMap.get(deal.dealStageId);
                  return (
                    <CompactDealCard
                      deal={deal}
                      stageCategory={stage?.stageCategory ?? deal.closureStatus}
                      stages={activePipelineStages}
                      ownerName={
                        deal.assignedEmployeeId
                          ? (employeeNames.get(deal.assignedEmployeeId) ??
                            'Assigned')
                          : 'Unassigned'
                      }
                      currencyCode={workspace.currencyCode}
                      timeZone={workspace.timeZone}
                      canEdit={canEdit}
                      canDelete={canDelete}
                      onMoveToStage={requestStageMove}
                      onEdit={handleEditDeal}
                      onArchiveToggle={(d) => setArchiveTarget(d)}
                    />
                  );
                }}
                renderDragPreview={(deal) => {
                  const stage = allStagesMap.get(deal.dealStageId);
                  return (
                    <CompactDealCard
                      deal={deal}
                      stageCategory={stage?.stageCategory ?? deal.closureStatus}
                      stages={activePipelineStages}
                      ownerName={
                        deal.assignedEmployeeId
                          ? (employeeNames.get(deal.assignedEmployeeId) ??
                            'Assigned')
                          : 'Unassigned'
                      }
                      currencyCode={workspace.currencyCode}
                      timeZone={workspace.timeZone}
                      canEdit={false}
                      canDelete={false}
                      isPreview
                      onMoveToStage={() => {}}
                      onEdit={() => {}}
                      onArchiveToggle={() => {}}
                    />
                  );
                }}
              />
            )}
          </>
        )}

        {/* TABLE VIEW */}
        {viewMode === 'table' && (
          <div className="space-y-3">
            {tableLoading ? (
              <div className="h-[300px] animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]" />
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
        <div className="h-[400px] animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]" />
      }
    >
      <DealsPageContent />
    </Suspense>
  );
}
