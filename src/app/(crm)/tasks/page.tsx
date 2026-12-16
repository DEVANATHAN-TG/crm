'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Archive,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  Filter,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { TaskItem } from '@/types/crm';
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
  addTask,
  appendAuditLog,
  toggleArchiveTask,
  toggleTaskComplete,
  updateTask,
} from '@/store/slices/crmSlice';
import {
  formatDateTime,
  formatRelativeTime,
  isTaskOverdue,
} from '@/lib/formatters';
import {
  Button,
  Drawer,
  Input,
  PopoverMenu,
  RowActionsMenu,
  Select,
  StatusDot,
  Table,
  TableColumn,
  getInitials,
  useToast,
} from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import { TaskFormModal } from '@/components/tasks/TaskFormModal';
import {
  getRelatedEntityInfo,
  getTaskUrgencyBucket,
} from '@/components/tasks/taskHelpers';
import { getScopeVisibleEmployees } from '@/components/dashboard/dashboardFilters';

type TaskSavedView = 'all' | 'myTasks' | 'overdue' | 'completed' | 'archived';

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

function TasksPageContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();
  const { toast } = useToast();

  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const employees = useAppSelector((s) => s.employees.employees);
  const reportingHierarchy = useAppSelector(
    (s) => s.employees.reportingHierarchy
  );
  const tasks = useAppSelector((s) => s.crm.tasks);
  const leads = useAppSelector((s) => s.crm.leads);
  const companies = useAppSelector((s) => s.crm.companies);
  const contacts = useAppSelector((s) => s.crm.contacts);
  const deals = useAppSelector((s) => s.crm.deals);

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const canViewTasks = hasAction(permissions, 'Tasks', 'View');
  const canCreateTasks = hasAction(permissions, 'Tasks', 'Create');
  const canEditTasks = hasAction(permissions, 'Tasks', 'Edit');
  const canDeleteTasks = hasAction(permissions, 'Tasks', 'Delete');
  const canAssignTasks = hasAction(permissions, 'Tasks', 'Assign');
  const canExportTasks = hasAction(permissions, 'Tasks', 'Export');
  const grantedScope = getScope(permissions, 'Tasks');

  const [savedView, setSavedView] = useState<TaskSavedView>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [entityFilter, setEntityFilter] = useState('all');
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [formModalOpen, setFormModalOpen] = useState(
    searchParams.get('new') === '1'
  );
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);

  // URL-synced drawer state
  const openTaskId = searchParams.get('task');
  const setOpenTaskId = (id: string | null) => {
    const next = new URLSearchParams(searchParams.toString());
    if (id) {
      next.set('task', id);
    } else {
      next.delete('task');
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const selectedTask = useMemo(
    () => (openTaskId ? tasks.find((t) => t.id === openTaskId) ?? null : null),
    [tasks, openTaskId]
  );

  const directReportIds = useMemo(
    () => getDirectReportIds(currentUser.id, reportingHierarchy, employees),
    [currentUser.id, reportingHierarchy, employees]
  );

  const subordinateIds = useMemo(
    () => getSubordinateIds(currentUser.id, reportingHierarchy, employees),
    [currentUser.id, reportingHierarchy, employees]
  );

  const accessibleEmployees = useMemo(
    () =>
      getScopeVisibleEmployees(
        employees,
        grantedScope,
        currentUser.id,
        directReportIds,
        subordinateIds
      ),
    [employees, grantedScope, currentUser.id, directReportIds, subordinateIds]
  );

  const effectiveOwnerFilter = useMemo(() => {
    if (ownerFilter === 'all') return 'all';
    return accessibleEmployees.some((e) => e.id === ownerFilter)
      ? ownerFilter
      : 'all';
  }, [ownerFilter, accessibleEmployees]);

  const baseScopedTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (savedView === 'archived') {
          if (!t.isArchived) return false;
        } else {
          if (t.isArchived) return false;
        }
        if (
          !canAccessRecord({
            permissions,
            currentUserId: currentUser.id,
            module: 'Tasks',
            ownerId: t.assignedEmployeeId,
            assignedToId: t.assignedEmployeeId,
            reportingHierarchy,
            employees,
          })
        ) {
          return false;
        }
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) {
          return false;
        }
        if (entityFilter === 'Standalone' && t.relatedEntityType) return false;
        if (
          entityFilter !== 'all' &&
          entityFilter !== 'Standalone' &&
          t.relatedEntityType !== entityFilter
        ) {
          return false;
        }
        if (
          effectiveOwnerFilter !== 'all' &&
          t.assignedEmployeeId !== effectiveOwnerFilter
        ) {
          return false;
        }
        if (q) {
          const hay = `${t.taskTitle} ${t.description ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()
      );
  }, [
    tasks,
    savedView,
    permissions,
    currentUser.id,
    reportingHierarchy,
    employees,
    statusFilter,
    priorityFilter,
    entityFilter,
    effectiveOwnerFilter,
    searchQuery,
  ]);

  const filteredTasks = useMemo(() => {
    switch (savedView) {
      case 'myTasks':
        return baseScopedTasks.filter(
          (t) => t.assignedEmployeeId === currentUser.id
        );
      case 'overdue':
        return baseScopedTasks.filter(
          (t) => getTaskUrgencyBucket(t, now) === 'Overdue'
        );
      case 'completed':
        return baseScopedTasks.filter((t) => t.status === 'Completed');
      default:
        return baseScopedTasks;
    }
  }, [baseScopedTasks, savedView, now, currentUser.id]);

  const totalPages = Math.max(1, Math.ceil(filteredTasks.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedTasks = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredTasks.slice(start, start + pageSize);
  }, [filteredTasks, safePage, pageSize]);

  const entityCollections = useMemo(
    () => ({ leads, companies, contacts, deals }),
    [leads, companies, contacts, deals]
  );

  const getEmployeeName = (employeeId: string) =>
    employees.find((e) => e.id === employeeId)?.fullName ?? employeeId;

  const handleToggleComplete = (task: TaskItem) => {
    if (!canEditTasks || task.isArchived) return;
    dispatch(
      toggleTaskComplete({
        taskId: task.id,
        nowIso: new Date().toISOString(),
      })
    );
    toast({
      title:
        task.status === 'Completed' ? 'Task reopened' : 'Task marked complete',
      description: task.taskTitle,
    });
  };

  const handleStatusChange = (task: TaskItem, nextStatus: TaskItem['status']) => {
    if (!canEditTasks) return;
    dispatch(
      updateTask({
        ...task,
        status: nextStatus,
        completedAt:
          nextStatus === 'Completed' ? new Date().toISOString() : undefined,
      })
    );
    toast({ title: 'Status updated', description: `${task.taskTitle} → ${nextStatus}` });
  };

  const handlePriorityChange = (
    task: TaskItem,
    nextPriority: TaskItem['priority']
  ) => {
    if (!canEditTasks) return;
    dispatch(updateTask({ ...task, priority: nextPriority }));
    toast({
      title: 'Priority updated',
      description: `${task.taskTitle} → ${nextPriority}`,
    });
  };

  const handleReassignOwner = (task: TaskItem, newOwnerId: string) => {
    if (!canAssignTasks || !newOwnerId) return;
    dispatch(updateTask({ ...task, assignedEmployeeId: newOwnerId }));
    toast({
      title: 'Owner updated',
      description: `${task.taskTitle} assigned to ${getEmployeeName(newOwnerId)}`,
    });
  };

  const handleSaveTask = (saved: TaskItem) => {
    const exists = tasks.some((t) => t.id === saved.id);
    if (exists) {
      dispatch(updateTask(saved));
      toast({ title: 'Task updated', description: saved.taskTitle, variant: 'success' });
    } else {
      dispatch(addTask(saved));
      toast({ title: 'Task created', description: saved.taskTitle, variant: 'success' });
    }
  };

  const handleToggleArchive = (task: TaskItem) => {
    const nextArchived = !task.isArchived;
    dispatch(toggleArchiveTask(task.id));
    dispatch(
      appendAuditLog({
        id: `audit_task_${Date.now()}`,
        actorId: currentUser.id,
        action: nextArchived ? 'Task Archived' : 'Task Restored',
        targetCollection: 'tasks',
        targetId: task.id,
        previousValue: String(task.isArchived),
        newValue: String(nextArchived),
        createdAt: new Date().toISOString(),
      })
    );
    toast({
      title: nextArchived ? 'Task archived' : 'Task restored',
      description: task.taskTitle,
      actionLabel: 'Undo',
      onAction: () => {
        dispatch(toggleArchiveTask(task.id));
      },
    });
  };

  const handleExportCsv = () => {
    const headers = ['Title', 'Type', 'Status', 'Priority', 'Due', 'Owner'];
    const rows = filteredTasks.map((t) => [
      t.taskTitle,
      t.taskType,
      t.status,
      t.priority,
      formatDateTime(t.dueAt, workspace.timeZone),
      getEmployeeName(t.assignedEmployeeId),
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tasks.csv';
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Exported tasks CSV', variant: 'success' });
  };

  const ownerItems = useMemo(
    () =>
      accessibleEmployees.map((emp) => ({
        id: emp.id,
        label: emp.fullName,
        description: emp.designation,
        avatarInitials: getInitials(emp.fullName),
      })),
    [accessibleEmployees]
  );

  const statusMenuItems = STATUS_OPTIONS.map((st) => ({
    id: st,
    label: st,
    statusDot: st,
  }));

  const priorityMenuItems = PRIORITY_OPTIONS.map((pr) => ({
    id: pr,
    label: pr,
    statusDot: pr,
  }));

  const columns: TableColumn<TaskItem>[] = [
    {
      key: 'title',
      header: 'Task',
      render: (t) => {
        const isDone = t.status === 'Completed';
        const linked = getRelatedEntityInfo(
          t.relatedEntityType,
          t.relatedEntityId,
          entityCollections
        );
        return (
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              disabled={!canEditTasks || t.isArchived}
              onClick={(e) => {
                e.stopPropagation();
                handleToggleComplete(t);
              }}
              aria-label={isDone ? 'Reopen task' : 'Complete task'}
              className="shrink-0 text-[var(--text-muted)] transition-colors hover:text-[var(--accent)] disabled:opacity-40 cursor-pointer"
            >
              {isDone ? (
                <CheckCircle2 className="h-4 w-4 text-[var(--status-won)]" />
              ) : (
                <Circle className="h-4 w-4" />
              )}
            </button>
            <div className="min-w-0">
              <span
                className={`block truncate font-semibold ${
                  isDone
                    ? 'line-through text-[var(--text-muted)]'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                {t.taskTitle}
              </span>
              {linked.href && (
                <span className="block truncate text-xs text-[var(--text-muted)]">
                  {linked.label}
                </span>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (t) => {
        const overdue = isTaskOverdue(t.dueAt, t.status, now);
        const displayStatus = overdue ? 'Overdue' : t.status;
        if (!canEditTasks || t.isArchived) {
          return <StatusDot status={displayStatus} />;
        }
        return (
          <PopoverMenu
            items={statusMenuItems}
            selectedId={t.status}
            onSelect={(item) =>
              handleStatusChange(t, item.id as TaskItem['status'])
            }
            trigger={
              <button
                type="button"
                className="inline-flex items-center rounded-[var(--radius-sm)] px-1.5 py-1 transition-colors hover:bg-[var(--border)]/50 cursor-pointer"
              >
                <StatusDot status={displayStatus} />
              </button>
            }
          />
        );
      },
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (t) => {
        if (!canEditTasks || t.isArchived) {
          return <StatusDot status={t.priority} />;
        }
        return (
          <PopoverMenu
            items={priorityMenuItems}
            selectedId={t.priority}
            onSelect={(item) =>
              handlePriorityChange(t, item.id as TaskItem['priority'])
            }
            trigger={
              <button
                type="button"
                className="inline-flex items-center rounded-[var(--radius-sm)] px-1.5 py-1 transition-colors hover:bg-[var(--border)]/50 cursor-pointer"
              >
                <StatusDot status={t.priority} />
              </button>
            }
          />
        );
      },
    },
    {
      key: 'due',
      header: 'Due',
      render: (t) => {
        const overdue = isTaskOverdue(t.dueAt, t.status, now);
        return (
          <span
            className={`text-xs tabular-nums ${
              overdue
                ? 'font-medium text-[var(--status-lost)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {formatRelativeTime(t.dueAt, workspace.timeZone)}
          </span>
        );
      },
    },
    {
      key: 'owner',
      header: 'Owner',
      render: (t) => {
        const ownerName = getEmployeeName(t.assignedEmployeeId);
        if (!canAssignTasks || t.isArchived) {
          return <span className="text-[var(--text-secondary)]">{ownerName}</span>;
        }
        return (
          <PopoverMenu
            searchable
            searchPlaceholder="Assign owner..."
            items={ownerItems}
            selectedId={t.assignedEmployeeId}
            onSelect={(item) => handleReassignOwner(t, item.id)}
            trigger={
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-1.5 py-1 text-[13px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--border)]/50 hover:text-[var(--text-primary)] cursor-pointer"
              >
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent-tint)] text-[10px] font-semibold text-[var(--accent)]">
                  {getInitials(ownerName)}
                </span>
                <span className="truncate max-w-[120px]">{ownerName}</span>
              </button>
            }
          />
        );
      },
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      width: '48px',
      hideOnMobile: true,
      render: (t) => {
        const items = [
          ...(canEditTasks && !t.isArchived
            ? [
                {
                  id: 'toggle',
                  label:
                    t.status === 'Completed' ? 'Reopen task' : 'Mark complete',
                  icon: <CheckCircle2 className="h-3.5 w-3.5" />,
                },
                {
                  id: 'edit',
                  label: 'Edit task',
                  icon: <Edit3 className="h-3.5 w-3.5" />,
                },
              ]
            : []),
          ...(canDeleteTasks
            ? [
                {
                  id: 'archive',
                  label: t.isArchived ? 'Restore task' : 'Archive task',
                  icon: t.isArchived ? (
                    <RotateCcw className="h-3.5 w-3.5" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" />
                  ),
                  danger: !t.isArchived,
                },
              ]
            : []),
        ];
        return (
          <RowActionsMenu
            items={items}
            onSelect={(item) => {
              if (item.id === 'toggle') {
                handleToggleComplete(t);
              } else if (item.id === 'edit') {
                setEditingTask(t);
                setFormModalOpen(true);
              } else if (item.id === 'archive') {
                handleToggleArchive(t);
              }
            }}
          />
        );
      },
    },
  ];

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setPriorityFilter('all');
    setEntityFilter('all');
    setOwnerFilter('all');
    setSavedView('all');
    setPage(1);
  };

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (priorityFilter !== 'all' ? 1 : 0) +
    (entityFilter !== 'all' ? 1 : 0) +
    (effectiveOwnerFilter !== 'all' ? 1 : 0);

  if (!canViewTasks) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Access Restricted"
        description="You do not have permission to view Tasks."
      />
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tasks"
        subtitle="Stay on top of follow-ups, calls, and due dates."
        actionLabel={canCreateTasks ? 'New Task' : undefined}
        actionIcon={<Plus className="h-4 w-4" />}
        onAction={
          canCreateTasks
            ? () => {
                setEditingTask(null);
                setFormModalOpen(true);
              }
            : undefined
        }
        secondarySlot={
          canExportTasks ? (
            <Button
              variant="secondary"
              size="md"
              icon={<Download className="h-3.5 w-3.5" />}
              onClick={handleExportCsv}
            >
              Export
            </Button>
          ) : undefined
        }
      />

      {/* Saved Views */}
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--border)] pb-2">
        {(
          [
            { key: 'all', label: 'All' },
            { key: 'myTasks', label: 'My tasks' },
            { key: 'overdue', label: 'Overdue' },
            { key: 'completed', label: 'Completed' },
            { key: 'archived', label: 'Archived' },
          ] as { key: TaskSavedView; label: string }[]
        ).map((view) => (
          <button
            key={view.key}
            type="button"
            onClick={() => {
              setSavedView(view.key);
              setPage(1);
            }}
            className={`rounded-[var(--radius-sm)] px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
              savedView === view.key
                ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
            }`}
          >
            {view.label}
          </button>
        ))}
      </div>

      {/* Single Search + Filter Popover */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full sm:w-72">
          <Input
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search tasks or notes..."
            leftIcon={<Search className="h-3.5 w-3.5" />}
          />
        </div>

        <PopoverMenu
          align="left"
          widthClassName="w-72"
          trigger={
            <Button
              variant="secondary"
              size="md"
              icon={<Filter className="h-3.5 w-3.5" />}
            >
              Filter
              {activeFilterCount > 0 && (
                <span className="ml-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-semibold text-[var(--accent-foreground)]">
                  {activeFilterCount}
                </span>
              )}
            </Button>
          }
        >
          <div className="space-y-3 p-1">
            <Select
              label="Status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All statuses</option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </Select>

            <Select
              label="Priority"
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All priorities</option>
              {PRIORITY_OPTIONS.map((pr) => (
                <option key={pr} value={pr}>
                  {pr}
                </option>
              ))}
            </Select>

            <Select
              label="Linked Record"
              value={entityFilter}
              onChange={(e) => {
                setEntityFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All records</option>
              <option value="Lead">Lead</option>
              <option value="Company">Company</option>
              <option value="Contact">Contact</option>
              <option value="Deal">Deal</option>
              <option value="Standalone">Standalone</option>
            </Select>

            <Select
              label="Owner"
              value={effectiveOwnerFilter}
              onChange={(e) => {
                setOwnerFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All owners</option>
              {accessibleEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName}
                </option>
              ))}
            </Select>

            {activeFilterCount > 0 && (
              <div className="flex justify-end pt-1">
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Reset filters
                </Button>
              </div>
            )}
          </div>
        </PopoverMenu>

        {/* Active Filter Chips */}
        {statusFilter !== 'all' && (
          <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text-primary)]">
            Status: {statusFilter}
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              aria-label="Remove status filter"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        )}
        {priorityFilter !== 'all' && (
          <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text-primary)]">
            Priority: {priorityFilter}
            <button
              type="button"
              onClick={() => setPriorityFilter('all')}
              aria-label="Remove priority filter"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        )}
        {entityFilter !== 'all' && (
          <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text-primary)]">
            Linked: {entityFilter}
            <button
              type="button"
              onClick={() => setEntityFilter('all')}
              aria-label="Remove linked record filter"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        )}
        {effectiveOwnerFilter !== 'all' && (
          <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text-primary)]">
            Owner: {getEmployeeName(effectiveOwnerFilter)}
            <button
              type="button"
              onClick={() => setOwnerFilter('all')}
              aria-label="Remove owner filter"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        )}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-[var(--radius-md)]">
        <Table
          data={paginatedTasks}
          columns={columns}
          rowKey={(t) => t.id}
          selectedRowId={openTaskId}
          onRowClick={(t) => setOpenTaskId(t.id)}
          emptyState={
            savedView === 'overdue' && activeFilterCount === 0 && !searchQuery ? (
              <EmptyState
                icon={CheckCircle2}
                title="No overdue tasks. Nice work."
                description="Everything due has been handled or rescheduled."
              />
            ) : (
              <EmptyState
                icon={Clock}
                title="No tasks match these filters."
                description="Try clearing your search or filters, or create a new task."
                actionLabel="Clear filters"
                onAction={clearFilters}
              />
            )
          }
        />
        {filteredTasks.length > 0 && (
          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={filteredTasks.length}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        )}
      </div>

      {/* Right-side Task Drawer (480px, URL synced) */}
      <Drawer
        open={Boolean(selectedTask)}
        onClose={() => setOpenTaskId(null)}
        title={selectedTask?.taskTitle ?? ''}
        subtitle={
          selectedTask
            ? `${selectedTask.taskType === 'FollowUp' ? 'Follow-Up' : 'Task'} · Due ${formatDateTime(
                selectedTask.dueAt,
                workspace.timeZone
              )}`
            : undefined
        }
        footer={
          selectedTask && (
            <>
              {canEditTasks && !selectedTask.isArchived && (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setEditingTask(selectedTask);
                      setFormModalOpen(true);
                    }}
                  >
                    Edit Task
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleToggleComplete(selectedTask)}
                  >
                    {selectedTask.status === 'Completed'
                      ? 'Reopen Task'
                      : 'Mark Complete'}
                  </Button>
                </>
              )}
            </>
          )
        }
      >
        {selectedTask && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 text-[13px]">
              <div>
                <p className="text-xs text-[var(--text-muted)]">Status</p>
                <div className="mt-1">
                  <StatusDot
                    status={
                      isTaskOverdue(selectedTask.dueAt, selectedTask.status, now)
                        ? 'Overdue'
                        : selectedTask.status
                    }
                  />
                </div>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">Priority</p>
                <div className="mt-1">
                  <StatusDot status={selectedTask.priority} />
                </div>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">Owner</p>
                <p className="mt-1 font-medium text-[var(--text-primary)]">
                  {getEmployeeName(selectedTask.assignedEmployeeId)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">Due</p>
                <p className="mt-1 font-medium text-[var(--text-primary)] tabular-nums">
                  {formatDateTime(selectedTask.dueAt, workspace.timeZone)}
                </p>
              </div>
            </div>

            {(() => {
              const linked = getRelatedEntityInfo(
                selectedTask.relatedEntityType,
                selectedTask.relatedEntityId,
                entityCollections
              );
              if (!linked.href) return null;
              return (
                <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border)] px-3.5 py-2.5 text-[13px]">
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">
                      Linked Record
                    </p>
                    <p className="font-medium text-[var(--text-primary)]">
                      {linked.label}
                    </p>
                  </div>
                  <Link
                    href={linked.href}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                  >
                    Open
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              );
            })()}

            {selectedTask.description && (
              <div>
                <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Notes
                </h3>
                <p className="whitespace-pre-wrap rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-3 text-[13px] text-[var(--text-secondary)]">
                  {selectedTask.description}
                </p>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Task Form Modal */}
      {formModalOpen && (
        <TaskFormModal
          isOpen={formModalOpen}
          onClose={() => setFormModalOpen(false)}
          initialTask={editingTask}
          assignableEmployees={accessibleEmployees}
          onSave={handleSaveTask}
        />
      )}
    </div>
  );
}

export default function TasksPage() {
  return (
    <Suspense
      fallback={
        <div className="p-4 text-sm text-[var(--text-muted)]">
          Loading tasks...
        </div>
      }
    >
      <TasksPageContent />
    </Suspense>
  );
}
