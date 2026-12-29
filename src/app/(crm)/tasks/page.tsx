'use client';

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  Archive,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { TaskItem } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { useScopedEmployeeFilterOptions } from '@/hooks/useScopedEmployeeFilterOptions';
import { ApiError } from '@/lib/api/client';
import {
  CalendarTaskItemDto,
  mapTaskDto,
  tasksApi,
  TaskWithMeta,
  toBackendTaskStatus,
} from '@/lib/api/tasks';
import {
  BackendTaskStatusKey,
  formatBackendTaskStatusLabel,
  isStatusAllowedForSegment,
  isValidTaskSegment,
  TASK_SEGMENT_LIST,
  TASK_SEGMENTS,
  TaskSegmentKey,
} from '@/lib/taskSegments';
import { formatDateTime } from '@/lib/formatters';
import {
  Button,
  RowActionsMenu,
  StatusDot,
  Table,
  TableColumn,
  getInitials,
  useToast,
} from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { PermissionGate } from '@/components/shared/PermissionGate';
import { FilterPopover } from '@/components/shared/FilterPopover';
import { ArchiveConfirmModal } from '@/components/shared/ArchiveConfirmModal';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import {
  KanbanBoard,
  KanbanBoardSkeleton,
  KanbanColumnDef,
  KanbanDotColor,
} from '@/components/shared/KanbanBoard';
import { TaskFormModal } from '@/components/tasks/TaskFormModal';
import { CalendarMode, TaskCalendar } from '@/components/tasks/TaskCalendar';
import { getRelatedEntityInfo } from '@/components/tasks/taskHelpers';

type ViewMode = 'board' | 'table' | 'calendar';
type BoardKey = 'overdue' | 'today' | 'upcoming' | 'completed';

const STATUS_OPTIONS: TaskItem['status'][] = [
  'Pending',
  'In Progress',
  'Completed',
  'Cancelled',
];

const PRIORITY_OPTIONS: TaskItem['priority'][] = [
  'Low',
  'Normal',
  'High',
  'Urgent',
];

const BOARD_COLUMNS: Array<{
  key: BoardKey;
  title: string;
  dotColor: KanbanDotColor;
  emptyText: string;
}> = [
  { key: 'overdue', title: 'Overdue', dotColor: 'red', emptyText: 'No tasks' },
  { key: 'today', title: 'Due Today', dotColor: 'amber', emptyText: 'No tasks' },
  { key: 'upcoming', title: 'Upcoming', dotColor: 'blue', emptyText: 'No tasks' },
  {
    key: 'completed',
    title: 'Completed & Closed',
    dotColor: 'gray',
    emptyText: 'No tasks',
  },
];

interface BoardState {
  overdue: { items: TaskWithMeta[]; total: number };
  today: { items: TaskWithMeta[]; total: number };
  upcoming: { items: TaskWithMeta[]; total: number };
  completed: { items: TaskWithMeta[]; total: number };
}

const EMPTY_BOARD: BoardState = {
  overdue: { items: [], total: 0 },
  today: { items: [], total: 0 },
  upcoming: { items: [], total: 0 },
  completed: { items: [], total: 0 },
};

function getTodayYmdInTimeZone(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function normalizeStatusParam(raw: string | null): BackendTaskStatusKey | '' {
  if (!raw) return '';
  if (raw === 'In Progress' || raw === 'InProgress') return 'InProgress';
  if (raw === 'Pending' || raw === 'Completed' || raw === 'Cancelled') {
    return raw;
  }
  return '';
}

function TasksPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const { employees } = useEmployeeOptions();

  const canView = hasAction(permissions, 'Tasks', 'View');
  const canCreate = hasAction(permissions, 'Tasks', 'Create');
  const canEdit = hasAction(permissions, 'Tasks', 'Edit');
  const canDelete = hasAction(permissions, 'Tasks', 'Delete');
  const canAssign = hasAction(permissions, 'Tasks', 'Assign');
  const timeZone = workspace.timeZone || 'UTC';

  const {
    options: filterEmployeeOptions,
    shouldShowFilter: showEmployeeFilter,
  } = useScopedEmployeeFilterOptions('Tasks', canView);

  const employeeNames = useMemo(() => {
    const map = new Map<string, string>();
    employees.forEach((emp) => map.set(emp.id, emp.fullName));
    return map;
  }, [employees]);

  // Initial state hydrated from URL query
  const initialView: ViewMode = (() => {
    const v = searchParams.get('view');
    if (v === 'table' || v === 'calendar' || v === 'board') return v;
    return 'board';
  })();

  const initialSegment: TaskSegmentKey = (() => {
    const t = searchParams.get('tab');
    return t && isValidTaskSegment(t) ? t : 'all';
  })();

  const initialStatus: BackendTaskStatusKey | '' = (() => {
    const s = normalizeStatusParam(searchParams.get('status'));
    if (!s) return '';
    return isStatusAllowedForSegment(initialSegment, s) ? s : '';
  })();

  const initialCalMode: CalendarMode = (() => {
    const m = searchParams.get('mode');
    if (m === 'week' || m === 'day' || m === 'month') return m;
    return 'month';
  })();

  const initialCalDate = (() => {
    const d = searchParams.get('date');
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
    if (d && /^\d{4}-\d{2}$/.test(d)) return `${d}-01`;
    return getTodayYmdInTimeZone(timeZone);
  })();

  const [viewMode, setViewMode] = useState<ViewMode>(initialView);
  const [segment, setSegment] = useState<TaskSegmentKey>(initialSegment);
  const [statusFilter, setStatusFilter] = useState<BackendTaskStatusKey | ''>(
    initialStatus
  );
  const [priorityFilter, setPriorityFilter] = useState(
    searchParams.get('priority') ?? ''
  );
  const [typeFilter, setTypeFilter] = useState(searchParams.get('type') ?? '');
  const [ownerFilter, setOwnerFilter] = useState(
    searchParams.get('employee') ?? ''
  );
  const [showArchived, setShowArchived] = useState(false);

  // Calendar state
  const [calMode, setCalMode] = useState<CalendarMode>(initialCalMode);
  const [calDate, setCalDate] = useState<string>(initialCalDate);

  // Filter popover state (draft vs applied; priority, type, employee only)
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftPriority, setDraftPriority] = useState(priorityFilter);
  const [draftType, setDraftType] = useState(typeFilter);
  const [draftOwner, setDraftOwner] = useState(ownerFilter);

  // Segment counts from /api/tasks/segment-counts
  const [segmentCounts, setSegmentCounts] = useState<
    Record<TaskSegmentKey, number> | null
  >(null);

  // Board state
  const [board, setBoard] = useState<BoardState>(EMPTY_BOARD);
  const [boardLoading, setBoardLoading] = useState(true);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [boardForbidden, setBoardForbidden] = useState(false);
  const [boardReloadTick, setBoardReloadTick] = useState(0);

  // Table state
  const [tableItems, setTableItems] = useState<TaskWithMeta[]>([]);
  const [tableTotal, setTableTotal] = useState(0);
  const [tablePage, setTablePage] = useState(1);
  const [tableLimit, setTableLimit] = useState(10);
  const [tableLoading, setTableLoading] = useState(false);
  const [tableError, setTableError] = useState<string | null>(null);
  const [tableForbidden, setTableForbidden] = useState(false);
  const [tableReloadTick, setTableReloadTick] = useState(0);

  // Calendar reload trigger
  const [calReloadTick, setCalReloadTick] = useState(0);

  // Modals & errors
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TaskWithMeta | null>(null);
  const [prefillDueAt, setPrefillDueAt] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<TaskItem | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isConflict, setIsConflict] = useState(false);

  // Sync URL query params
  useEffect(() => {
    const qs = new URLSearchParams();
    if (viewMode !== 'board') qs.set('view', viewMode);
    if (viewMode === 'table') {
      if (segment !== 'all') qs.set('tab', segment);
      if (statusFilter) qs.set('status', statusFilter);
    } else if (viewMode === 'calendar') {
      if (calMode !== 'month') qs.set('mode', calMode);
      qs.set('date', calMode === 'month' ? calDate.slice(0, 7) : calDate);
      if (statusFilter) qs.set('status', statusFilter);
    }
    if (priorityFilter) qs.set('priority', priorityFilter);
    if (typeFilter) qs.set('type', typeFilter);
    if (ownerFilter) qs.set('employee', ownerFilter);
    const query = qs.toString();
    router.replace(`/tasks${query ? `?${query}` : ''}`, { scroll: false });
  }, [
    router,
    viewMode,
    segment,
    statusFilter,
    priorityFilter,
    typeFilter,
    ownerFilter,
    calMode,
    calDate,
  ]);

  // Badge counts ONLY non-default values inside the Filter menu (never tab/status)
  const activeFilterCount =
    (priorityFilter ? 1 : 0) + (typeFilter ? 1 : 0) + (ownerFilter ? 1 : 0);

  const toggleFilterPanel = () => {
    if (!filterOpen) {
      setDraftPriority(priorityFilter);
      setDraftType(typeFilter);
      setDraftOwner(ownerFilter);
    }
    setFilterOpen((prev) => !prev);
  };

  const applyDraftFilters = () => {
    setPriorityFilter(draftPriority);
    setTypeFilter(draftType);
    setOwnerFilter(draftOwner);
    setTablePage(1);
    setFilterOpen(false);
    if (viewMode === 'board') setBoardLoading(true);
    else if (viewMode === 'table') setTableLoading(true);
    else setCalReloadTick((t) => t + 1);
  };

  const closeFilterAndDiscard = () => {
    setDraftPriority(priorityFilter);
    setDraftType(typeFilter);
    setDraftOwner(ownerFilter);
    setFilterOpen(false);
  };

  const clearDraftFilters = () => {
    setDraftPriority('');
    setDraftType('');
    setDraftOwner('');
    setPriorityFilter('');
    setTypeFilter('');
    setOwnerFilter('');
    setTablePage(1);
    if (viewMode === 'board') setBoardLoading(true);
    else if (viewMode === 'table') setTableLoading(true);
    else setCalReloadTick((t) => t + 1);
  };

  const handleSegmentChange = (nextSeg: TaskSegmentKey) => {
    setSegment(nextSeg);
    if (nextSeg !== 'all') setShowArchived(false);
    if (statusFilter && !isStatusAllowedForSegment(nextSeg, statusFilter)) {
      setStatusFilter('');
    }
    setTablePage(1);
    setTableLoading(true);
  };

  // Load segment counts (respects Filter menu filters, ignores status dropdown)
  useEffect(() => {
    if (!isAuthenticated || !canView) return;
    const controller = new AbortController();
    tasksApi
      .getSegmentCounts(
        {
          priority: (priorityFilter || undefined) as TaskItem['priority'] | undefined,
          taskType: (typeFilter || undefined) as TaskItem['taskType'] | undefined,
          assignedEmployeeId: ownerFilter || undefined,
        },
        controller.signal
      )
      .then((counts) => {
        if (controller.signal.aborted) return;
        setSegmentCounts(counts);
        if (segment === 'assignedToMe' && counts.assignedToMe === 0) {
          setSegment('all');
        }
      })
      .catch(() => {
        // Non-fatal
      });
    return () => controller.abort();
  }, [
    isAuthenticated,
    canView,
    priorityFilter,
    typeFilter,
    ownerFilter,
    boardReloadTick,
    tableReloadTick,
    calReloadTick,
    segment,
  ]);

  // Load Focus Board
  useEffect(() => {
    if (!isAuthenticated || !canView || viewMode !== 'board') return;
    const controller = new AbortController();

    const shared = {
      limit: 50,
      priority: (priorityFilter || undefined) as TaskItem['priority'] | undefined,
      taskType: (typeFilter || undefined) as TaskItem['taskType'] | undefined,
      assignedEmployeeId: ownerFilter || undefined,
      isArchived: false,
    };

    Promise.all([
      tasksApi.listTasks({ ...shared, segment: 'overdue' }, controller.signal),
      tasksApi.listTasks({ ...shared, segment: 'today' }, controller.signal),
      tasksApi.listTasks({ ...shared, segment: 'upcoming' }, controller.signal),
      tasksApi.listTasks({ ...shared, segment: 'completed' }, controller.signal),
    ])
      .then(([overdueRes, todayRes, upcomingRes, completedRes]) => {
        if (controller.signal.aborted) return;
        setBoard({
          overdue: {
            items: overdueRes.items.map(mapTaskDto),
            total: overdueRes.meta.total,
          },
          today: {
            items: todayRes.items.map(mapTaskDto),
            total: todayRes.meta.total,
          },
          upcoming: {
            items: upcomingRes.items.map(mapTaskDto),
            total: upcomingRes.meta.total,
          },
          completed: {
            items: completedRes.items.map(mapTaskDto),
            total: completedRes.meta.total,
          },
        });
        setBoardError(null);
        setBoardForbidden(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 403) {
          setBoardForbidden(true);
        } else if (err instanceof ApiError) {
          setBoardError(err.message);
        } else {
          setBoardError('Failed to load tasks board.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setBoardLoading(false);
      });

    return () => controller.abort();
  }, [
    isAuthenticated,
    canView,
    viewMode,
    priorityFilter,
    typeFilter,
    ownerFilter,
    boardReloadTick,
  ]);

  // Load Table View
  useEffect(() => {
    if (!isAuthenticated || !canView || viewMode !== 'table') return;
    const controller = new AbortController();

    const validStatus =
      statusFilter && isStatusAllowedForSegment(segment, statusFilter)
        ? statusFilter
        : undefined;

    tasksApi
      .listTasks(
        {
          page: tablePage,
          limit: tableLimit,
          segment,
          status: validStatus,
          priority: (priorityFilter || undefined) as TaskItem['priority'] | undefined,
          taskType: (typeFilter || undefined) as TaskItem['taskType'] | undefined,
          assignedEmployeeId: ownerFilter || undefined,
          isArchived: segment === 'all' ? showArchived : false,
        },
        controller.signal
      )
      .then((res) => {
        if (controller.signal.aborted) return;
        setTableItems(res.items.map(mapTaskDto));
        setTableTotal(res.meta.total);
        setTableError(null);
        setTableForbidden(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 403) {
          setTableForbidden(true);
        } else if (err instanceof ApiError) {
          setTableError(err.message);
        } else {
          setTableError('Failed to load tasks.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setTableLoading(false);
      });

    return () => controller.abort();
  }, [
    isAuthenticated,
    canView,
    viewMode,
    tablePage,
    tableLimit,
    segment,
    statusFilter,
    priorityFilter,
    typeFilter,
    ownerFilter,
    showArchived,
    tableReloadTick,
  ]);

  const reloadAll = useCallback(() => {
    setActionError(null);
    setIsConflict(false);
    if (viewMode === 'board') {
      setBoardLoading(true);
      setBoardError(null);
      setBoardReloadTick((t) => t + 1);
    } else if (viewMode === 'table') {
      setTableLoading(true);
      setTableError(null);
      setTableReloadTick((t) => t + 1);
    } else {
      setCalReloadTick((t) => t + 1);
    }
  }, [viewMode]);

  const handleMutationError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof ApiError && err.code === 'VERSION_CONFLICT') {
        setIsConflict(true);
        const message =
          'This task was changed by someone else. Reload and try again.';
        setActionError(message);
        toast({ variant: 'error', title: 'Version conflict', description: message });
        return;
      }
      const message = err instanceof ApiError ? err.message : fallback;
      setActionError(message);
      toast({ variant: 'error', title: 'Action failed', description: message });
    },
    [toast]
  );

  const handleToggleComplete = useCallback(
    async (item: TaskWithMeta) => {
      const { task } = item;
      const isDone = task.status === 'Completed' || task.status === 'Cancelled';
      const previousBoard = board;
      const previousTable = tableItems;
      const optimisticStatus: TaskItem['status'] = isDone
        ? 'Pending'
        : 'Completed';

      if (viewMode === 'table') {
        setTableItems((prev) =>
          prev.map((x) =>
            x.task.id === task.id
              ? { ...x, task: { ...x.task, status: optimisticStatus } }
              : x
          )
        );
      } else if (viewMode === 'board') {
        setBoard((prev) => {
          const updateList = (list: TaskWithMeta[]) =>
            list.map((x) =>
              x.task.id === task.id
                ? { ...x, task: { ...x.task, status: optimisticStatus } }
                : x
            );
          return {
            overdue: { ...prev.overdue, items: updateList(prev.overdue.items) },
            today: { ...prev.today, items: updateList(prev.today.items) },
            upcoming: { ...prev.upcoming, items: updateList(prev.upcoming.items) },
            completed: { ...prev.completed, items: updateList(prev.completed.items) },
          };
        });
      }

      try {
        if (isDone) await tasksApi.reopenTask(task.id);
        else await tasksApi.completeTask(task.id);
        toast({
          variant: 'success',
          title: isDone ? 'Task reopened' : 'Task completed',
          description: task.taskTitle,
        });
        reloadAll();
      } catch (err) {
        if (viewMode === 'table') setTableItems(previousTable);
        else if (viewMode === 'board') setBoard(previousBoard);
        handleMutationError(err, 'Failed to update task status.');
      }
    },
    [board, tableItems, viewMode, reloadAll, toast, handleMutationError]
  );

  const handleCalendarToggleComplete = useCallback(
    async (item: CalendarTaskItemDto) => {
      const isDone = item.status === 'Completed' || item.status === 'Cancelled';
      try {
        if (isDone) await tasksApi.reopenTask(item.id);
        else await tasksApi.completeTask(item.id);
        toast({
          variant: 'success',
          title: isDone ? 'Task reopened' : 'Task completed',
          description: item.title,
        });
        setCalReloadTick((t) => t + 1);
      } catch (err) {
        handleMutationError(err, 'Failed to update task status.');
      }
    },
    [toast, handleMutationError]
  );

  const handleCalendarSelectTask = useCallback(
    async (taskId: string) => {
      try {
        const dto = await tasksApi.getTask(taskId);
        setPrefillDueAt(null);
        setEditingItem(mapTaskDto(dto));
        setIsFormOpen(true);
      } catch (err) {
        handleMutationError(err, 'Failed to open task.');
      }
    },
    [handleMutationError]
  );

  const handleStatusChange = useCallback(
    async (item: TaskWithMeta, nextStatus: TaskItem['status']) => {
      if (item.task.status === nextStatus) return;
      const previousTable = tableItems;
      setTableItems((prev) =>
        prev.map((x) =>
          x.task.id === item.task.id
            ? { ...x, task: { ...x.task, status: nextStatus } }
            : x
        )
      );

      try {
        if (nextStatus === 'Completed') {
          await tasksApi.completeTask(item.task.id);
        } else if (nextStatus === 'Cancelled') {
          await tasksApi.cancelTask(item.task.id);
        } else if (
          item.task.status === 'Completed' ||
          item.task.status === 'Cancelled'
        ) {
          await tasksApi.reopenTask(item.task.id);
          if (nextStatus === 'In Progress') {
            const latest = await tasksApi.getTask(item.task.id);
            await tasksApi.updateTask(item.task.id, {
              status: 'InProgress',
              expectedVersion: latest.version,
            });
          }
        } else {
          await tasksApi.updateTask(item.task.id, {
            status: toBackendTaskStatus(nextStatus),
            expectedVersion: item.version,
          });
        }
        toast({
          variant: 'success',
          title: 'Status updated',
          description: `Changed to ${nextStatus}.`,
        });
        reloadAll();
      } catch (err) {
        setTableItems(previousTable);
        handleMutationError(err, 'Failed to change status.');
      }
    },
    [tableItems, toast, reloadAll, handleMutationError]
  );

  const handleAssigneeChange = useCallback(
    async (item: TaskWithMeta, nextAssigneeId: string) => {
      if (item.task.assignedEmployeeId === nextAssigneeId) return;
      const previousTable = tableItems;
      setTableItems((prev) =>
        prev.map((x) =>
          x.task.id === item.task.id
            ? { ...x, task: { ...x.task, assignedEmployeeId: nextAssigneeId } }
            : x
        )
      );

      try {
        await tasksApi.updateTask(item.task.id, {
          assignedEmployeeId: nextAssigneeId,
          expectedVersion: item.version,
        });
        toast({
          variant: 'success',
          title: 'Assignee updated',
          description: employeeNames.get(nextAssigneeId) ?? 'Updated.',
        });
        reloadAll();
      } catch (err) {
        setTableItems(previousTable);
        handleMutationError(err, 'Failed to reassign task.');
      }
    },
    [tableItems, employeeNames, toast, reloadAll, handleMutationError]
  );

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    setActionError(null);
    try {
      if (archiveTarget.isArchived) {
        await tasksApi.restoreTask(archiveTarget.id);
        toast({ variant: 'success', title: 'Task restored' });
      } else {
        await tasksApi.archiveTask(archiveTarget.id);
        toast({ variant: 'success', title: 'Task archived' });
      }
      setArchiveTarget(null);
      reloadAll();
    } catch (err) {
      setArchiveTarget(null);
      handleMutationError(err, 'Failed to update archive status.');
    }
  };

  const tableColumns: TableColumn<TaskWithMeta>[] = useMemo(() => {
    const cols: TableColumn<TaskWithMeta>[] = [
      {
        key: 'title',
        header: 'Task',
        render: (item) => {
          const { task, relatedEntity } = item;
          const isDone =
            task.status === 'Completed' || task.status === 'Cancelled';
          const rel = getRelatedEntityInfo(relatedEntity);
          return (
            <div className="flex items-start gap-2.5">
              <button
                type="button"
                aria-label={
                  isDone
                    ? `Reopen ${task.taskTitle}`
                    : `Complete ${task.taskTitle}`
                }
                onClick={() => void handleToggleComplete(item)}
                className="mt-0.5 shrink-0 text-[var(--text-muted)] hover:text-[var(--status-won)] cursor-pointer"
              >
                {isDone ? (
                  <CheckCircle2 className="h-4 w-4 text-[var(--status-won)]" />
                ) : (
                  <Circle className="h-4 w-4" />
                )}
              </button>
              <div className="min-w-0">
                <p
                  className={`truncate font-semibold ${
                    isDone
                      ? 'line-through text-[var(--text-muted)]'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  {task.taskTitle}
                </p>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {rel.href ? (
                    <Link
                      href={rel.href}
                      className="hover:text-[var(--accent)] hover:underline"
                    >
                      {rel.label}
                    </Link>
                  ) : (
                    <span>{rel.label}</span>
                  )}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'priority',
        header: 'Priority',
        render: ({ task }) => <StatusDot status={task.priority} />,
      },
      {
        key: 'dueAt',
        header: 'Due',
        render: ({ task }) => (
          <span className="inline-flex items-center gap-1 text-[12px] tabular-nums text-[var(--text-secondary)]">
            <Clock className="h-3 w-3 text-[var(--text-muted)]" />
            {formatDateTime(task.dueAt, timeZone)}
          </span>
        ),
      },
    ];

    if (segment === 'assignedToMe') {
      cols.push({
        key: 'assignedBy',
        header: 'Assigned By',
        render: ({ task, createdByUser }) => {
          const name = createdByUser?.fullName ?? 'Unknown';
          return (
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent-tint)] text-[10px] font-semibold text-[var(--accent)]">
                {getInitials(name)}
              </span>
              <div className="flex flex-col">
                <span className="text-[13px] text-[var(--text-secondary)]">
                  {name}
                </span>
                <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                  {formatDateTime(task.createdAt, timeZone)}
                </span>
              </div>
            </div>
          );
        },
      });
    } else {
      cols.push({
        key: 'assignee',
        header: 'Employee',
        render: (item) => {
          if (!canAssign || !canEdit || item.task.isArchived) {
            return (
              <span className="text-[13px] text-[var(--text-secondary)]">
                {employeeNames.get(item.task.assignedEmployeeId) ?? 'Assigned'}
              </span>
            );
          }
          return (
            <select
              id={`task-assignee-${item.task.id}`}
              name={`task-assignee-${item.task.id}`}
              aria-label={`Assignee for ${item.task.taskTitle}`}
              value={item.task.assignedEmployeeId}
              onChange={(e) => void handleAssigneeChange(item, e.target.value)}
              className="h-8 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName}
                </option>
              ))}
            </select>
          );
        },
      });
    }

    cols.push(
      {
        key: 'status',
        header: 'Status',
        render: (item) => {
          if (!canEdit || item.task.isArchived) {
            return <StatusDot status={item.task.status} />;
          }
          return (
            <select
              id={`task-status-${item.task.id}`}
              name={`task-status-${item.task.id}`}
              aria-label={`Status for ${item.task.taskTitle}`}
              value={item.task.status}
              onChange={(e) =>
                void handleStatusChange(
                  item,
                  e.target.value as TaskItem['status']
                )
              }
              className="h-8 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          );
        },
      },
      {
        key: 'actions',
        header: '',
        align: 'right',
        width: '52px',
        render: (item) => (
          <RowActionsMenu
            ariaLabel={`Actions for ${item.task.taskTitle}`}
            items={[
              ...(canEdit
                ? [
                    {
                      id: 'edit',
                      label: 'Edit Task',
                      icon: <Edit3 className="h-3.5 w-3.5" />,
                    },
                  ]
                : []),
              ...(canDelete
                ? [
                    {
                      id: 'archive',
                      label: item.task.isArchived
                        ? 'Restore Task'
                        : 'Archive Task',
                      icon: item.task.isArchived ? (
                        <RotateCcw className="h-3.5 w-3.5" />
                      ) : (
                        <Archive className="h-3.5 w-3.5" />
                      ),
                      danger: !item.task.isArchived,
                    },
                  ]
                : []),
            ]}
            onSelect={(action) => {
              if (action.id === 'edit') {
                setPrefillDueAt(null);
                setEditingItem(item);
                setIsFormOpen(true);
              } else if (action.id === 'archive') {
                setArchiveTarget(item.task);
              }
            }}
          />
        ),
      }
    );

    return cols;
  }, [
    segment,
    canEdit,
    canAssign,
    canDelete,
    employees,
    employeeNames,
    timeZone,
    handleToggleComplete,
    handleStatusChange,
    handleAssigneeChange,
  ]);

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
          You do not have permission to view Tasks.
        </p>
      </div>
    );
  }

  const visibleTabs = TASK_SEGMENT_LIST.filter(
    (tab) =>
      tab.key !== 'assignedToMe' || (segmentCounts?.assignedToMe ?? 0) > 0
  );
  const allowedStatusesForTab = TASK_SEGMENTS[segment].allowedStatuses;

  return (
    <PermissionGate module="Tasks" action="View">
      <div className="space-y-4">
        <PageHeader
          title="Tasks & Follow-ups"
          subtitle={`Deadlines evaluated in workspace timezone (${timeZone}).`}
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
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Focus Board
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
                <button
                  type="button"
                  onClick={() => setViewMode('calendar')}
                  className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                    viewMode === 'calendar'
                      ? 'bg-[var(--accent-subtle)] text-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  Calendar
                </button>
              </div>

              <FilterPopover
                id="tasks-filter-popover"
                open={filterOpen}
                activeCount={activeFilterCount}
                onToggle={toggleFilterPanel}
                onClose={closeFilterAndDiscard}
                onClear={clearDraftFilters}
                onApply={applyDraftFilters}
              >
                <div>
                  <label
                    htmlFor="tasks-priority-filter"
                    className="mb-0.5 block text-xs font-medium tasks-cal-day"
                  >
                    Priority
                  </label>
                  <select
                    id="tasks-priority-filter"
                    name="priorityFilter"
                    value={draftPriority}
                    onChange={(e) => setDraftPriority(e.target.value)}
                    className="h-[34px] w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-text)] focus:outline-none"
                  >
                    <option value="">All Priorities</option>
                    {PRIORITY_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="tasks-type-filter"
                    className="mb-0.5 block text-xs font-medium tasks-cal-day"
                  >
                    Type
                  </label>
                  <select
                    id="tasks-type-filter"
                    name="typeFilter"
                    value={draftType}
                    onChange={(e) => setDraftType(e.target.value)}
                    className="h-[34px] w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-text)] focus:outline-none"
                  >
                    <option value="">All Types</option>
                    <option value="FollowUp">Follow-up</option>
                    <option value="Task">Task</option>
                  </select>
                </div>

                {showEmployeeFilter && (
                  <div>
                    <label
                      htmlFor="tasks-owner-filter"
                      className="mb-0.5 block text-xs font-medium tasks-cal-day"
                    >
                      Employee
                    </label>
                    <select
                      id="tasks-owner-filter"
                      name="ownerFilter"
                      value={draftOwner}
                      onChange={(e) => setDraftOwner(e.target.value)}
                      className="h-[34px] w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-text)] focus:outline-none"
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
              </FilterPopover>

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
          actionLabel={canCreate ? 'New Task' : undefined}
          actionIcon={canCreate ? <Plus className="h-3.5 w-3.5" /> : undefined}
          onAction={
            canCreate
              ? () => {
                  setPrefillDueAt(null);
                  setEditingItem(null);
                  setIsFormOpen(true);
                }
              : undefined
          }
        />

        {/* Segment Tabs + Contextual Status Dropdown for Table View */}
        {viewMode === 'table' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
            <div className="flex flex-wrap gap-1.5">
              {visibleTabs.map((tab) => {
                const active = segment === tab.key;
                const count = segmentCounts?.[tab.key];
                const isOverdueTab = tab.key === 'overdue';
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => handleSegmentChange(tab.key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] transition-colors cursor-pointer border-b-2 ${
                      active
                        ? 'tasks-tab-active'
                        : 'border-transparent tasks-tab-inactive'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {count !== undefined && (
                      <span
                    className={`inline-flex h-4 min-w-[20px] items-center justify-center rounded-full px-2 text-[11px] font-semibold tabular-nums ${
                      isOverdueTab && count > 0
                        ? 'tasks-badge-overdue'
                        : active
                        ? 'tasks-badge-active'
                        : 'tasks-badge-inactive'
                    }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                id="tasks-status-filter"
                name="statusFilter"
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as BackendTaskStatusKey | '');
                  setTablePage(1);
                  setTableLoading(true);
                }}
                className="h-8 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">All statuses</option>
                {allowedStatusesForTab.map((s) => (
                  <option key={s} value={s}>
                    {formatBackendTaskStatusLabel(s)}
                  </option>
                ))}
              </select>

              {segment === 'all' && (
                <label
                  htmlFor="tasks-show-archived"
                  className="inline-flex shrink-0 items-center gap-1.5 text-[12px] text-[var(--text-secondary)] cursor-pointer"
                >
                  <input
                    id="tasks-show-archived"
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
              )}
            </div>
          </div>
        )}

        {(actionError || boardError || tableError) && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-[13px] text-[var(--status-lost)]">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{actionError || boardError || tableError}</span>
            </div>
            <div className="flex items-center gap-2">
              {isConflict && (
                <Button size="sm" variant="secondary" onClick={reloadAll}>
                  Reload
                </Button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setBoardError(null);
                  setTableError(null);
                  setIsConflict(false);
                }}
                aria-label="Dismiss error"
                className="rounded p-0.5 hover:bg-[var(--status-lost)]/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* FOCUS BOARD */}
        {viewMode === 'board' && (
          <>
            {boardLoading ? (
              <KanbanBoardSkeleton columns={4} />
            ) : (
              (() => {
                type TaskColItem = TaskWithMeta & { id: string };
                const columns: KanbanColumnDef<TaskColItem>[] = BOARD_COLUMNS.map(
                  (col) => {
                    const bucket = board[col.key];
                    return {
                      id: col.key,
                      label: col.title,
                      dotColor: col.dotColor,
                      count: bucket.total,
                      emptyText: col.emptyText,
                      items: bucket.items.map((item) => ({
                        ...item,
                        id: item.task.id,
                      })),
                    };
                  }
                );

                return (
                  <KanbanBoard<TaskColItem>
                    ariaLabel="Tasks focus board"
                    columns={columns}
                    canDrag={false}
                    heightClassName="h-[calc(100dvh-215px)] min-h-[420px]"
                    renderCard={(item, { columnId }) => {
                      const { task, relatedEntity } = item;
                      const isDone =
                        task.status === 'Completed' ||
                        task.status === 'Cancelled';
                      const isOverdue = columnId === 'overdue' && !isDone;
                      const rel = getRelatedEntityInfo(relatedEntity);
                      const assigneeName =
                        employeeNames.get(task.assignedEmployeeId) ?? 'Assigned';
                      const firstName =
                        assigneeName.split(/\s+/)[0] || assigneeName;

                      return (
                        <div className="group flex h-[86px] flex-col justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 shadow-xs transition-shadow hover:border-[var(--border-strong)] hover:shadow-sm">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              aria-label={
                                isDone
                                  ? `Reopen ${task.taskTitle}`
                                  : `Complete ${task.taskTitle}`
                              }
                              onClick={() => void handleToggleComplete(item)}
                              className="shrink-0 text-[var(--text-muted)] hover:text-[var(--status-won)] cursor-pointer"
                            >
                              {isDone ? (
                                <CheckCircle2 className="h-4 w-4 text-[var(--status-won)]" />
                              ) : (
                                <Circle className="h-4 w-4" />
                              )}
                            </button>
                            <span
                              title={task.taskTitle}
                              onClick={() => {
                                if (canEdit) {
                                  setPrefillDueAt(null);
                                  setEditingItem(item);
                                  setIsFormOpen(true);
                                }
                              }}
                              className={`min-w-0 flex-1 truncate text-[13px] font-semibold ${
                                isDone
                                  ? 'line-through text-[var(--text-muted)]'
                                  : 'text-[var(--text-primary)]'
                              } ${canEdit ? 'cursor-pointer hover:text-[var(--accent)]' : ''}`}
                            >
                              {task.taskTitle}
                            </span>
                            <div className="shrink-0">
                              <StatusDot status={task.priority} />
                            </div>
                          </div>

                          <div className="truncate pl-6 text-[11px] tasks-card-meta">
                            {rel.href ? (
                              <Link
                                href={rel.href}
                                className="hover:text-[var(--accent)] hover:underline"
                              >
                                {rel.label}
                              </Link>
                            ) : (
                              <span>{rel.label}</span>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 pl-6">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent-subtle)] text-[9px] font-semibold text-[var(--accent)]">
                                {getInitials(assigneeName)}
                              </span>
                              <span className="truncate text-[11px] text-[var(--text-secondary)]">
                                {firstName}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] tabular-nums ${
                                  isOverdue
                                    ? 'font-semibold tasks-card-overdue'
                                    : 'tasks-card-meta'
                                }`}
                              >
                                <Clock className="h-3 w-3" />
                                {formatDateTime(task.dueAt, timeZone)}
                              </span>
                              {(canEdit || canDelete) && (
                                <div className="-mr-1.5">
                                  <RowActionsMenu
                                    ariaLabel={`Actions for ${task.taskTitle}`}
                                    items={[
                                      ...(canEdit
                                        ? [
                                            {
                                              id: 'edit',
                                              label: 'Edit',
                                              icon: (
                                                <Edit3 className="h-3.5 w-3.5" />
                                              ),
                                            },
                                          ]
                                        : []),
                                      ...(canDelete
                                        ? [
                                            {
                                              id: 'archive',
                                              label: 'Archive',
                                              icon: (
                                                <Archive className="h-3.5 w-3.5" />
                                              ),
                                              danger: true,
                                            },
                                          ]
                                        : []),
                                    ]}
                                    onSelect={(action) => {
                                      if (action.id === 'edit') {
                                        setPrefillDueAt(null);
                                        setEditingItem(item);
                                        setIsFormOpen(true);
                                      } else if (action.id === 'archive') {
                                        setArchiveTarget(task);
                                      }
                                    }}
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                );
              })()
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
                icon={CheckCircle2}
                title="No tasks found"
                description="Try adjusting your tab or filters, or create a new task."
                actionLabel={canCreate ? 'New Task' : undefined}
                onAction={
                  canCreate
                    ? () => {
                        setPrefillDueAt(null);
                        setEditingItem(null);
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
                  rowKey={(row) => row.task.id}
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

        {/* CALENDAR VIEW */}
        {viewMode === 'calendar' && (
          <TaskCalendar
            timeZone={timeZone}
            mode={calMode}
            anchorDate={calDate}
            statusFilter={
              statusFilter ? formatBackendTaskStatusLabel(statusFilter) : ''
            }
            priorityFilter={priorityFilter}
            typeFilter={typeFilter}
            ownerFilter={ownerFilter}
            canCreate={canCreate}
            canEdit={canEdit}
            reloadTick={calReloadTick}
            onModeChange={setCalMode}
            onAnchorChange={setCalDate}
            onStatusChange={(next) =>
              setStatusFilter(normalizeStatusParam(next))
            }
            onCreateAtDate={(isoDueAt) => {
              setEditingItem(null);
              setPrefillDueAt(isoDueAt);
              setIsFormOpen(true);
            }}
            onSelectTask={(taskId) => void handleCalendarSelectTask(taskId)}
            onToggleComplete={handleCalendarToggleComplete}
          />
        )}

        {/* Modals */}
        {isFormOpen && (
          <TaskFormModal
            isOpen={isFormOpen}
            onClose={() => {
              setIsFormOpen(false);
              setEditingItem(null);
              setPrefillDueAt(null);
            }}
            initialTask={editingItem?.task ?? null}
            initialRelatedEntity={editingItem?.relatedEntity ?? null}
            initialDueAt={prefillDueAt}
            expectedVersion={editingItem?.version ?? 0}
            onSaved={() => {
              toast({
                variant: 'success',
                title: editingItem ? 'Task updated' : 'Task created',
              });
              reloadAll();
            }}
          />
        )}

        {archiveTarget && (
          <ArchiveConfirmModal
            isOpen={!!archiveTarget}
            onClose={() => setArchiveTarget(null)}
            onConfirm={() => void handleConfirmArchive()}
            entityType="Task"
            entityName={archiveTarget.taskTitle}
            isCurrentlyArchived={archiveTarget.isArchived}
          />
        )}
      </div>
    </PermissionGate>
  );
}

export default function TasksPage() {
  return (
    <Suspense
      fallback={
        <div className="h-[400px] animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]" />
      }
    >
      <TasksPageContent />
    </Suspense>
  );
}
