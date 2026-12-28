'use client';

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  Filter,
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
import {
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
} from '@/store/rbac';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { EmployeeOptionApiDto, employeesApi } from '@/lib/api/employees';
import { ApiError } from '@/lib/api/client';
import {
  mapTaskDto,
  TaskSegment,
  tasksApi,
  TaskWithMeta,
  toBackendTaskStatus,
} from '@/lib/api/tasks';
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
import { getRelatedEntityInfo } from '@/components/tasks/taskHelpers';

type ViewMode = 'board' | 'table';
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
  defaultCollapsed?: boolean;
  emptyText: string;
}> = [
  {
    key: 'overdue',
    title: 'Overdue',
    dotColor: 'red',
    emptyText: 'No tasks',
  },
  {
    key: 'today',
    title: 'Due Today',
    dotColor: 'amber',
    emptyText: 'No tasks',
  },
  {
    key: 'upcoming',
    title: 'Upcoming',
    dotColor: 'blue',
    emptyText: 'No tasks',
  },
  {
    key: 'completed',
    title: 'Completed & Closed',
    dotColor: 'gray',
    defaultCollapsed: true,
    emptyText: 'No tasks',
  },
];

const SEGMENT_TABS: Array<{ key: '' | TaskSegment; label: string }> = [
  { key: '', label: 'All' },
  { key: 'today', label: 'Today' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'completed', label: 'Completed' },
  { key: 'my', label: 'My Tasks' },
  { key: 'assignedToMe', label: 'Assigned to Me' },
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

function addDaysToYmd(ymd: string, deltaDays: number): string {
  const date = new Date(`${ymd}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return date.toISOString().slice(0, 10);
}

function getDatePresetRange(
  preset: 'today' | 'last7' | 'thisMonth',
  timeZone: string
): { from: string; to: string } {
  const today = getTodayYmdInTimeZone(timeZone);
  if (preset === 'today') {
    return { from: today, to: today };
  }
  if (preset === 'last7') {
    return { from: addDaysToYmd(today, -6), to: today };
  }
  return { from: `${today.slice(0, 7)}-01`, to: today };
}

function TasksPageContent() {
  const { toast } = useToast();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const { employees } = useEmployeeOptions();
  const [filterEmployeeOptions, setFilterEmployeeOptions] = useState<
    EmployeeOptionApiDto[]
  >([]);

  const canView = hasAction(permissions, 'Tasks', 'View');
  const canCreate = hasAction(permissions, 'Tasks', 'Create');
  const canEdit = hasAction(permissions, 'Tasks', 'Edit');
  const canDelete = hasAction(permissions, 'Tasks', 'Delete');
  const canAssign = hasAction(permissions, 'Tasks', 'Assign');
  const timeZone = workspace.timeZone || 'UTC';

  const employeeNames = useMemo(() => {
    const map = new Map<string, string>();
    employees.forEach((emp) => map.set(emp.id, emp.fullName));
    return map;
  }, [employees]);

  const [viewMode, setViewMode] = useState<ViewMode>('board');

  // Shared filters
  const [priorityFilter, setPriorityFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [dateFromFilter, setDateFromFilter] = useState('');
  const [dateToFilter, setDateToFilter] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftPriority, setDraftPriority] = useState('');
  const [draftType, setDraftType] = useState('');
  const [draftOwner, setDraftOwner] = useState('');
  const [draftStatus, setDraftStatus] = useState('');
  const [draftDateFrom, setDraftDateFrom] = useState('');
  const [draftDateTo, setDraftDateTo] = useState('');
  const [draftShowArchived, setDraftShowArchived] = useState(false);

  // Board state (uses backend segment param for timezone consistency)
  const [board, setBoard] = useState<BoardState>(EMPTY_BOARD);
  const [boardLoading, setBoardLoading] = useState(true);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [boardForbidden, setBoardForbidden] = useState(false);
  const [boardReloadTick, setBoardReloadTick] = useState(0);

  // Table state
  const [segment, setSegment] = useState<'' | TaskSegment>('');
  const [tableItems, setTableItems] = useState<TaskWithMeta[]>([]);
  const [tableTotal, setTableTotal] = useState(0);
  const [tablePage, setTablePage] = useState(1);
  const [tableLimit, setTableLimit] = useState(10);
  const [tableLoading, setTableLoading] = useState(false);
  const [tableError, setTableError] = useState<string | null>(null);
  const [tableForbidden, setTableForbidden] = useState(false);
  const [tableReloadTick, setTableReloadTick] = useState(0);

  // Modals & errors
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TaskWithMeta | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<TaskItem | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isConflict, setIsConflict] = useState(false);

  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);

  // Load scoped employee options for the Assignee filter dropdown
  useEffect(() => {
    if (!isAuthenticated || !canView) return;
    let active = true;
    employeesApi
      .listOptions({ module: 'Tasks', limit: 100 })
      .then((items) => {
        if (active) setFilterEmployeeOptions(items);
      })
      .catch(() => {
        if (active) setFilterEmployeeOptions([]);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, canView]);

  const dateRangeInvalid = Boolean(
    draftDateFrom && draftDateTo && draftDateTo < draftDateFrom
  );

  const activeFilterCount =
    (priorityFilter ? 1 : 0) +
    (typeFilter ? 1 : 0) +
    (ownerFilter ? 1 : 0) +
    (dateFromFilter || dateToFilter ? 1 : 0) +
    (viewMode === 'table' && statusFilter ? 1 : 0) +
    (viewMode === 'table' && showArchived ? 1 : 0);

  const toggleFilterPanel = () => {
    if (!filterOpen) {
      setDraftPriority(priorityFilter);
      setDraftType(typeFilter);
      setDraftOwner(ownerFilter);
      setDraftStatus(statusFilter);
      setDraftDateFrom(dateFromFilter);
      setDraftDateTo(dateToFilter);
      setDraftShowArchived(showArchived);
    }
    setFilterOpen((prev) => !prev);
  };

  const applyDraftFilters = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (dateRangeInvalid) return;
    setPriorityFilter(draftPriority);
    setTypeFilter(draftType);
    setOwnerFilter(draftOwner);
    setStatusFilter(draftStatus);
    setDateFromFilter(draftDateFrom);
    setDateToFilter(draftDateTo);
    setShowArchived(draftShowArchived);
    setTablePage(1);
    if (viewMode === 'board') setBoardLoading(true);
    else setTableLoading(true);
  };

  const clearDraftFilters = () => {
    setDraftPriority('');
    setDraftType('');
    setDraftOwner('');
    setDraftStatus('');
    setDraftDateFrom('');
    setDraftDateTo('');
    setDraftShowArchived(false);
    setPriorityFilter('');
    setTypeFilter('');
    setOwnerFilter('');
    setStatusFilter('');
    setDateFromFilter('');
    setDateToFilter('');
    setShowArchived(false);
    setTablePage(1);
    if (viewMode === 'board') setBoardLoading(true);
    else setTableLoading(true);
  };

  // Load Focus Board using 4 backend segment queries
  useEffect(() => {
    if (!isAuthenticated || !canView || viewMode !== 'board') return;
    const controller = new AbortController();

    const shared = {
      limit: 50,
      priority: (priorityFilter || undefined) as TaskItem['priority'] | undefined,
      taskType: (typeFilter || undefined) as TaskItem['taskType'] | undefined,
      assignedEmployeeId: ownerFilter || undefined,
      isArchived: false,
      dateFrom: dateFromFilter || undefined,
      dateTo: dateToFilter || undefined,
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

    return () => {
      controller.abort();
    };
  }, [
    isAuthenticated,
    canView,
    viewMode,
    priorityFilter,
    typeFilter,
    ownerFilter,
    dateFromFilter,
    dateToFilter,
    boardReloadTick,
  ]);

  // Load Table View
  useEffect(() => {
    if (!isAuthenticated || !canView || viewMode !== 'table') return;
    const controller = new AbortController();

    tasksApi
      .listTasks(
        {
          page: tablePage,
          limit: tableLimit,
          segment: segment || undefined,
          status: (statusFilter || undefined) as TaskItem['status'] | undefined,
          priority: (priorityFilter || undefined) as TaskItem['priority'] | undefined,
          taskType: (typeFilter || undefined) as TaskItem['taskType'] | undefined,
          assignedEmployeeId: ownerFilter || undefined,
          isArchived: showArchived,
          dateFrom: dateFromFilter || undefined,
          dateTo: dateToFilter || undefined,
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

    return () => {
      controller.abort();
    };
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
    dateFromFilter,
    dateToFilter,
    tableReloadTick,
  ]);

  const reloadAll = useCallback(() => {
    setActionError(null);
    setIsConflict(false);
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
      const isDone =
        task.status === 'Completed' || task.status === 'Cancelled';
      const previousBoard = board;
      const previousTable = tableItems;

      const optimisticStatus: TaskItem['status'] = isDone
        ? 'Pending'
        : 'Completed';

      // Optimistic inline update
      if (viewMode === 'table') {
        setTableItems((prev) =>
          prev.map((x) =>
            x.task.id === task.id
              ? { ...x, task: { ...x.task, status: optimisticStatus } }
              : x
          )
        );
      } else {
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
            upcoming: {
              ...prev.upcoming,
              items: updateList(prev.upcoming.items),
            },
            completed: {
              ...prev.completed,
              items: updateList(prev.completed.items),
            },
          };
        });
      }

      try {
        if (isDone) {
          await tasksApi.reopenTask(task.id);
        } else {
          await tasksApi.completeTask(task.id);
        }
        toast({
          variant: 'success',
          title: isDone ? 'Task reopened' : 'Task completed',
          description: task.taskTitle,
        });
        reloadAll();
      } catch (err) {
        if (viewMode === 'table') setTableItems(previousTable);
        else setBoard(previousBoard);
        handleMutationError(err, 'Failed to update task status.');
      }
    },
    [board, tableItems, viewMode, reloadAll, toast, handleMutationError]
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

  const tableColumns: TableColumn<TaskWithMeta>[] = useMemo(
    () => [
      {
        key: 'done',
        header: '',
        width: '40px',
        render: (item) => {
          const isDone =
            item.task.status === 'Completed' ||
            item.task.status === 'Cancelled';
          return (
            <button
              type="button"
              disabled={item.task.isArchived}
              aria-label={
                isDone
                  ? `Reopen ${item.task.taskTitle}`
                  : `Complete ${item.task.taskTitle}`
              }
              onClick={() => void handleToggleComplete(item)}
              className="text-[var(--text-muted)] hover:text-[var(--status-won)] disabled:opacity-40 cursor-pointer"
            >
              {isDone ? (
                <CheckCircle2 className="h-4 w-4 text-[var(--status-won)]" />
              ) : (
                <Circle className="h-4 w-4" />
              )}
            </button>
          );
        },
      },
      {
        key: 'task',
        header: 'Task',
        render: (item) => {
          const { task, relatedEntity } = item;
          const rel = getRelatedEntityInfo(relatedEntity);
          return (
            <div className="min-w-[200px]">
              <p
                className={`font-semibold text-[var(--text-primary)] ${
                  task.status === 'Completed'
                    ? 'line-through text-[var(--text-muted)]'
                    : ''
                }`}
              >
                {task.taskTitle}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-[var(--text-muted)]">
                <span>{task.taskType === 'FollowUp' ? 'Follow-up' : 'Task'}</span>
                <span>·</span>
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
          );
        },
      },
      {
        key: 'status',
        header: 'Status',
        render: (item) =>
          canEdit && !item.task.isArchived ? (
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
          ) : (
            <StatusDot status={item.task.status} />
          ),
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
          <span className="text-[12px] tabular-nums text-[var(--text-secondary)]">
            {formatDateTime(task.dueAt, timeZone)}
          </span>
        ),
      },
      {
        key: 'assignee',
        header: 'Assignee',
        render: (item) =>
          canAssign && !item.task.isArchived ? (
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
          ) : (
            <span className="text-[13px] text-[var(--text-secondary)]">
              {employeeNames.get(item.task.assignedEmployeeId) ?? 'Assigned'}
            </span>
          ),
      },
      {
        key: 'actions',
        header: '',
        align: 'right',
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
                setEditingItem(item);
                setIsFormOpen(true);
              } else if (action.id === 'archive') {
                setArchiveTarget(item.task);
              }
            }}
          />
        ),
      },
    ],
    [
      canEdit,
      canAssign,
      canDelete,
      employees,
      employeeNames,
      timeZone,
      handleToggleComplete,
      handleStatusChange,
      handleAssigneeChange,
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
          You do not have permission to view Tasks.
        </p>
      </div>
    );
  }

  return (
    <PermissionGate module="Tasks" action="View">
      <div className="space-y-5">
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
              </div>

              <Button
                type="button"
                variant={filterOpen ? 'primary' : 'secondary'}
                size="sm"
                aria-expanded={filterOpen}
                aria-controls="tasks-filter-panel"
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
          actionLabel={canCreate ? 'New Task' : undefined}
          actionIcon={canCreate ? <Plus className="h-3.5 w-3.5" /> : undefined}
          onAction={
            canCreate
              ? () => {
                  setEditingItem(null);
                  setIsFormOpen(true);
                }
              : undefined
          }
        />

        {/* Collapsible Horizontal Filter Panel */}
        {filterOpen && (
          <div
            id="tasks-filter-panel"
            role="region"
            aria-label="Tasks filters"
            className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5"
          >
            <form onSubmit={applyDraftFilters} className="space-y-3">
              <div
                className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
                  filterEmployeeOptions.length > 1
                    ? 'lg:grid-cols-5'
                    : 'lg:grid-cols-4'
                }`}
              >
                <div className="space-y-1">
                  <label
                    htmlFor="tasks-date-from"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    From
                  </label>
                  <input
                    id="tasks-date-from"
                    name="dateFrom"
                    type="date"
                    value={draftDateFrom}
                    onChange={(e) => setDraftDateFrom(e.target.value)}
                    onInput={(e) =>
                      setDraftDateFrom((e.target as HTMLInputElement).value)
                    }
                    className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="tasks-date-to"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    To
                  </label>
                  <input
                    id="tasks-date-to"
                    name="dateTo"
                    type="date"
                    value={draftDateTo}
                    onChange={(e) => setDraftDateTo(e.target.value)}
                    onInput={(e) =>
                      setDraftDateTo((e.target as HTMLInputElement).value)
                    }
                    className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="tasks-priority-filter"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Priority
                  </label>
                  <select
                    id="tasks-priority-filter"
                    name="priorityFilter"
                    value={draftPriority}
                    onChange={(e) => setDraftPriority(e.target.value)}
                    className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="">All Priorities</option>
                    {PRIORITY_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="tasks-type-filter"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Type
                  </label>
                  <select
                    id="tasks-type-filter"
                    name="typeFilter"
                    value={draftType}
                    onChange={(e) => setDraftType(e.target.value)}
                    className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="">All Types</option>
                    <option value="FollowUp">Follow-up</option>
                    <option value="Task">Task</option>
                  </select>
                </div>

                {filterEmployeeOptions.length > 1 && (
                  <div className="space-y-1">
                    <label
                      htmlFor="tasks-owner-filter"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Assignee
                    </label>
                    <select
                      id="tasks-owner-filter"
                      name="ownerFilter"
                      value={draftOwner}
                      onChange={(e) => setDraftOwner(e.target.value)}
                      className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    >
                      <option value="">All Assignees</option>
                      {filterEmployeeOptions.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.id === currentUser.id ? 'Me' : emp.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { key: 'today', label: 'Today' },
                      { key: 'last7', label: 'Last 7 days' },
                      { key: 'thisMonth', label: 'This month' },
                    ] as const
                  ).map((chip) => {
                    const range = getDatePresetRange(chip.key, timeZone);
                    const active =
                      draftDateFrom === range.from && draftDateTo === range.to;
                    return (
                      <button
                        key={chip.key}
                        type="button"
                        onClick={() => {
                          if (active) {
                            setDraftDateFrom('');
                            setDraftDateTo('');
                          } else {
                            setDraftDateFrom(range.from);
                            setDraftDateTo(range.to);
                          }
                        }}
                        className={`rounded-full border px-3 py-1 text-[13px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm'
                            : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 hover:bg-[var(--surface)]'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}

                  <span className="mx-1 h-4 w-px bg-[var(--border)]" />

                  {PRIORITY_OPTIONS.map((p) => {
                    const active = draftPriority === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() =>
                          setDraftPriority((prev) => (prev === p ? '' : p))
                        }
                        className={`rounded-full border px-3 py-1 text-[13px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm'
                            : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 hover:bg-[var(--surface)]'
                        }`}
                      >
                        {p}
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
                  <Button
                    variant="primary"
                    size="sm"
                    type="submit"
                    disabled={dateRangeInvalid}
                  >
                    Apply
                  </Button>
                </div>
              </div>
              {dateRangeInvalid && (
                <p
                  role="alert"
                  className="text-xs text-[var(--status-lost)]"
                >
                  To date must be on or after From date.
                </p>
              )}
            </form>
          </div>
        )}

        {/* Segment Tabs for Table View */}
        {viewMode === 'table' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
            <div className="flex flex-wrap gap-1.5">
              {SEGMENT_TABS.map((tab) => {
                const active = segment === tab.key;
                return (
                  <button
                    key={tab.key || 'all'}
                    type="button"
                    onClick={() => {
                      setSegment(tab.key);
                      setTablePage(1);
                      setTableLoading(true);
                    }}
                    className={`rounded-[var(--radius-sm)] px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-subtle)] text-[var(--accent)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {tab.label}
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
                  setStatusFilter(e.target.value);
                  setDraftStatus(e.target.value);
                  setTablePage(1);
                  setTableLoading(true);
                }}
                className="h-8 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">All Statuses</option>
                {STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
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
                    setDraftShowArchived(e.target.checked);
                    setTablePage(1);
                    setTableLoading(true);
                  }}
                  className="rounded border-[var(--border)]"
                />
                Show Archived
              </label>
            </div>
          </div>
        )}

        {(actionError || boardError || tableError) && (
          <div className="flex items-start justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-[13px] text-[var(--status-lost)]">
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

        {/* FOCUS BOARD (Horizontal Kanban, derived buckets — drag disabled) */}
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
                      defaultCollapsed: col.defaultCollapsed,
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
                    heightClassName={
                      filterOpen
                        ? 'h-[calc(100dvh-340px)] min-h-[420px]'
                        : 'h-[calc(100dvh-215px)] min-h-[420px]'
                    }
                    renderCard={(item, { columnId }) => {
                      const { task, relatedEntity } = item;
                      const isDone =
                        task.status === 'Completed' ||
                        task.status === 'Cancelled';
                      const isOverdue = columnId === 'overdue' && !isDone;
                      const rel = getRelatedEntityInfo(relatedEntity);
                      const assigneeName =
                        employeeNames.get(task.assignedEmployeeId) ?? 'Assigned';
                      const firstName = assigneeName.split(/\s+/)[0] || assigneeName;

                      return (
                        <div className="group flex h-[86px] flex-col justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 shadow-xs transition-shadow hover:border-[var(--border-strong)] hover:shadow-sm">
                          {/* Row 1: checkbox + title | priority */}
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

                          {/* Row 2: related entity */}
                          <div className="truncate pl-6 text-[11px] text-[var(--text-muted)]">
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

                          {/* Row 3: assignee initials | due date + menu */}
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
                                    ? 'font-semibold text-rose-600'
                                    : 'text-[var(--text-muted)]'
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
              <div className="h-[300px] animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)]" />
            ) : tableItems.length === 0 ? (
              <EmptyState
                icon={Clock}
                title="No tasks found"
                description="Try adjusting your segment or filters, or create a new task."
                actionLabel={canCreate ? 'New Task' : undefined}
                onAction={
                  canCreate
                    ? () => {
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

        {/* Modals */}
        {isFormOpen && (
          <TaskFormModal
            isOpen={isFormOpen}
            onClose={() => {
              setIsFormOpen(false);
              setEditingItem(null);
            }}
            initialTask={editingItem?.task ?? null}
            initialRelatedEntity={editingItem?.relatedEntity ?? null}
            expectedVersion={editingItem?.version ?? 0}
            onSaved={() => {
              toast({
                variant: 'success',
                title: editingItem ? 'Task updated' : 'Task created',
                description: 'Your changes have been saved.',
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
        <div className="h-[400px] animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)]" />
      }
    >
      <TasksPageContent />
    </Suspense>
  );
}
