'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Archive,
  BellRing,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  LayoutGrid,
  List,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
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
import { StatusBadge } from '@/components/shared/StatusBadge';
import { PermissionGate } from '@/components/shared/PermissionGate';
import { ArchiveConfirmModal } from '@/components/shared/ArchiveConfirmModal';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import { TaskFormModal } from '@/components/tasks/TaskFormModal';
import {
  getRelatedEntityInfo,
  getTaskUrgencyBucket,
  isDueToday,
  TaskUrgencyBucket,
} from '@/components/tasks/taskHelpers';
import { getScopeVisibleEmployees } from '@/components/dashboard/dashboardFilters';

const FOCUS_BUCKETS: {
  key: TaskUrgencyBucket;
  title: string;
  accent: string;
}[] = [
    {
      key: 'Overdue',
      title: 'Overdue',
      accent: 'border-rose-200 bg-rose-50/50 text-rose-800',
    },
    {
      key: 'Due Today',
      title: 'Due Today',
      accent: 'border-amber-200 bg-amber-50/50 text-amber-800',
    },
    {
      key: 'Upcoming',
      title: 'Upcoming',
      accent: 'border-indigo-200 bg-indigo-50/50 text-indigo-800',
    },
    {
      key: 'Completed',
      title: 'Completed & Closed',
      accent: 'border-emerald-200 bg-emerald-50/50 text-emerald-800',
    },
  ];

export default function TasksPage() {
  const dispatch = useAppDispatch();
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
  const canEditTasks = hasAction(permissions, 'Tasks', 'Edit');
  const canAssignTasks = hasAction(permissions, 'Tasks', 'Assign');
  const grantedScope = getScope(permissions, 'Tasks');

  const [viewMode, setViewMode] = useState<'focus' | 'table'>('focus');
  const [quickTab, setQuickTab] = useState<
    | 'all'
    | 'today'
    | 'upcoming'
    | 'overdue'
    | 'completed'
    | 'myTasks'
    | 'assignedToMe'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [entityFilter, setEntityFilter] = useState('all');
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<TaskItem | null>(null);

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

  // Scoped active tasks for compact header summary
  const summaryCounts = useMemo(() => {
    const active = tasks.filter(
      (t) =>
        !t.isArchived &&
        canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Tasks',
          ownerId: t.assignedEmployeeId,
          assignedToId: t.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
    );
    const openTasks = active.filter(
      (t) => t.status === 'Pending' || t.status === 'In Progress'
    );
    return {
      openCount: openTasks.length,
      overdueCount: openTasks.filter((t) =>
        isTaskOverdue(t.dueAt, t.status, now)
      ).length,
      dueTodayCount: openTasks.filter((t) => isDueToday(t.dueAt, now)).length,
    };
  }, [tasks, permissions, currentUser.id, reportingHierarchy, employees, now]);

  // Base scoped tasks (before quickTab) for accurate tab counts
  const baseFilteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (t.isArchived !== showArchived) return false;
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
    showArchived,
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

  const quickTabCounts = useMemo(() => {
    return {
      all: baseFilteredTasks.length,
      today: baseFilteredTasks.filter(
        (t) => getTaskUrgencyBucket(t, now) === 'Due Today'
      ).length,
      upcoming: baseFilteredTasks.filter(
        (t) => getTaskUrgencyBucket(t, now) === 'Upcoming'
      ).length,
      overdue: baseFilteredTasks.filter(
        (t) => getTaskUrgencyBucket(t, now) === 'Overdue'
      ).length,
      completed: baseFilteredTasks.filter((t) => t.status === 'Completed')
        .length,
      myTasks: baseFilteredTasks.filter(
        (t) =>
          t.assignedEmployeeId === currentUser.id && t.taskType === 'Task'
      ).length,
      assignedToMe: baseFilteredTasks.filter(
        (t) => t.assignedEmployeeId === currentUser.id
      ).length,
    };
  }, [baseFilteredTasks, now, currentUser.id]);

  // Filtered tasks for Focus Board / Table (applying quickTab)
  const filteredTasks = useMemo(() => {
    switch (quickTab) {
      case 'today':
        return baseFilteredTasks.filter(
          (t) => getTaskUrgencyBucket(t, now) === 'Due Today'
        );
      case 'upcoming':
        return baseFilteredTasks.filter(
          (t) => getTaskUrgencyBucket(t, now) === 'Upcoming'
        );
      case 'overdue':
        return baseFilteredTasks.filter(
          (t) => getTaskUrgencyBucket(t, now) === 'Overdue'
        );
      case 'completed':
        return baseFilteredTasks.filter((t) => t.status === 'Completed');
      case 'myTasks':
        return baseFilteredTasks.filter(
          (t) =>
            t.assignedEmployeeId === currentUser.id && t.taskType === 'Task'
        );
      case 'assignedToMe':
        return baseFilteredTasks.filter(
          (t) => t.assignedEmployeeId === currentUser.id
        );
      default:
        return baseFilteredTasks;
    }
  }, [baseFilteredTasks, quickTab, now, currentUser.id]);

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
  };

  const handleReassignOwner = (task: TaskItem, newOwnerId: string) => {
    if (!canAssignTasks || !newOwnerId) return;
    dispatch(updateTask({ ...task, assignedEmployeeId: newOwnerId }));
  };

  const handleSaveTask = (saved: TaskItem) => {
    const exists = tasks.some((t) => t.id === saved.id);
    if (exists) {
      dispatch(updateTask(saved));
    } else {
      dispatch(addTask(saved));
    }
  };

  const handleConfirmArchiveToggle = () => {
    if (!archiveTarget) return;
    dispatch(toggleArchiveTask(archiveTarget.id));
    dispatch(
      appendAuditLog({
        actorId: currentUser.id,
        action: archiveTarget.isArchived ? 'TASK_RESTORED' : 'TASK_ARCHIVED',
        targetCollection: 'tasks',
        targetId: archiveTarget.id,
        previousValue: String(archiveTarget.isArchived),
        newValue: String(!archiveTarget.isArchived),
      })
    );
    setArchiveTarget(null);
  };

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Title',
      'Type',
      'Priority',
      'Status',
      'Due At',
      'Linked Entity',
      'Assignee',
      'Archived',
    ];
    const rows = filteredTasks.map((t) => {
      const entity = getRelatedEntityInfo(
        t.relatedEntityType,
        t.relatedEntityId,
        entityCollections
      );
      return [
        t.id,
        t.taskTitle,
        t.taskType,
        t.priority,
        t.status,
        t.dueAt,
        entity.label,
        getEmployeeName(t.assignedEmployeeId),
        String(t.isArchived),
      ];
    });
    const csv = [headers, ...rows]
      .map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${workspace.slug}-tasks-export.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (!canViewTasks) {
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">Access Restricted</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          You do not have <span className="font-semibold">Tasks: View</span>{' '}
          permission in {workspace.companyName}.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Tasks &amp; Follow-Ups
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {summaryCounts.openCount} open ·{' '}
            <span
              className={
                summaryCounts.overdueCount > 0
                  ? 'font-medium text-rose-600'
                  : ''
              }
            >
              {summaryCounts.overdueCount} overdue
            </span>{' '}
            · {summaryCounts.dueTodayCount} due today ({workspace.timeZone})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PermissionGate module="Tasks" action="Export">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </PermissionGate>

          <PermissionGate module="Tasks" action="Create">
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setFormModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              New Task
            </button>
          </PermissionGate>
        </div>
      </div>

      {/* Toolbar */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode('focus')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${viewMode === 'focus'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Focus Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${viewMode === 'table'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              <List className="h-3.5 w-3.5" />
              Table List
            </button>
          </div>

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

        {/* Quick Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'today', label: 'Today' },
              { key: 'upcoming', label: 'Upcoming' },
              { key: 'overdue', label: 'Overdue' },
              { key: 'completed', label: 'Completed' },
              { key: 'myTasks', label: 'My Tasks' },
              { key: 'assignedToMe', label: 'Assigned to Me' },
            ] as const
          ).map((tab) => {
            const active = quickTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setQuickTab(tab.key);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                    active
                      ? 'bg-indigo-100 text-indigo-700'
                      : 'bg-slate-200/70 text-slate-600'
                  }`}
                >
                  {quickTabCounts[tab.key]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search title or notes..."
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
            <option value="Pending">Pending</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          <select
            aria-label="Filter by Priority"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 focus:bg-white"
          >
            <option value="all">All Priorities</option>
            <option value="Urgent">Urgent</option>
            <option value="High">High</option>
            <option value="Normal">Normal</option>
            <option value="Low">Low</option>
          </select>

          <select
            aria-label="Filter by Entity Type"
            value={entityFilter}
            onChange={(e) => {
              setEntityFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 focus:bg-white"
          >
            <option value="all">All Related Entities</option>
            <option value="Lead">Lead</option>
            <option value="Company">Company</option>
            <option value="Contact">Contact</option>
            <option value="Deal">Deal</option>
            <option value="Standalone">Standalone</option>
          </select>

          <select
            aria-label="Filter by Assignee"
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

      {/* Focus Board View */}
      {viewMode === 'focus' ? (
        filteredTasks.length === 0 ? (
          <EmptyState
            title={`No ${showArchived ? 'archived' : 'active'} tasks found`}
            description="Adjust your filters or create a new task or follow-up."
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {FOCUS_BUCKETS.map((bucket) => {
              const bucketTasks = filteredTasks.filter(
                (t) => getTaskUrgencyBucket(t, now) === bucket.key
              );

              return (
                <div
                  key={bucket.key}
                  className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm"
                >
                  <div
                    className={`flex items-center justify-between border-b px-5 py-3.5 ${bucket.accent}`}
                  >
                    <h2 className="text-xs font-bold uppercase tracking-wider">
                      {bucket.title}
                    </h2>
                    <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-bold">
                      {bucketTasks.length}
                    </span>
                  </div>

                  {bucketTasks.length === 0 ? (
                    <p className="px-5 py-8 text-center text-xs text-slate-400">
                      No tasks in {bucket.title.toLowerCase()}.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {bucketTasks.map((task) => {
                        const isDone = task.status === 'Completed';
                        const overdue = isTaskOverdue(
                          task.dueAt,
                          task.status,
                          now
                        );
                        const entityInfo = getRelatedEntityInfo(
                          task.relatedEntityType,
                          task.relatedEntityId,
                          entityCollections
                        );

                        return (
                          <div
                            key={task.id}
                            className="flex items-start gap-3 px-5 py-4 transition-colors hover:bg-slate-50/70"
                          >
                            <button
                              type="button"
                              disabled={!canEditTasks || task.isArchived}
                              onClick={() => handleToggleComplete(task)}
                              className="mt-0.5 shrink-0 text-slate-400 hover:text-indigo-600 disabled:cursor-not-allowed"
                            >
                              {isDone ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                              ) : (
                                <Circle className="h-4 w-4" />
                              )}
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <p
                                  className={`text-xs font-semibold ${isDone
                                      ? 'text-slate-400 line-through'
                                      : 'text-slate-900'
                                    }`}
                                >
                                  {task.taskTitle}
                                </p>
                                <div className="flex items-center gap-1.5">
                                  {overdue && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
                                      <AlertTriangle className="h-2.5 w-2.5" />
                                      Overdue
                                    </span>
                                  )}
                                  <StatusBadge status={task.priority} />
                                </div>
                              </div>

                              {task.description && (
                                <p className="mt-1 text-xs text-slate-500">
                                  {task.description}
                                </p>
                              )}

                              <div className="mt-2 flex flex-wrap items-center gap-2.5 text-[11px] text-slate-500">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {formatDateTime(
                                    task.dueAt,
                                    workspace.timeZone
                                  )}{' '}
                                  (
                                  {formatRelativeTime(
                                    task.dueAt,
                                    workspace.timeZone,
                                    now
                                  )}
                                  )
                                </span>

                                {entityInfo.href ? (
                                  <Link
                                    href={entityInfo.href}
                                    className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700 hover:bg-indigo-100"
                                  >
                                    {entityInfo.label}
                                    <ExternalLink className="h-2.5 w-2.5" />
                                  </Link>
                                ) : (
                                  <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600">
                                    {entityInfo.label}
                                  </span>
                                )}

                                {task.lastReminderSentAt && (
                                  <span
                                    title={`Reminder sent at ${formatDateTime(
                                      task.lastReminderSentAt,
                                      workspace.timeZone
                                    )}`}
                                    className="inline-flex items-center gap-1 text-emerald-700"
                                  >
                                    <BellRing className="h-3 w-3" />
                                    Reminded
                                  </span>
                                )}
                              </div>

                              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                                <span className="text-[11px] text-slate-500">
                                  Assignee:{' '}
                                  <strong className="text-slate-700">
                                    {getEmployeeName(task.assignedEmployeeId)}
                                  </strong>
                                </span>

                                <div className="flex items-center gap-1.5">
                                  {canEditTasks && !task.isArchived && (
                                    <select
                                      aria-label={`Status for ${task.taskTitle}`}
                                      value={task.status}
                                      onChange={(e) =>
                                        handleStatusChange(
                                          task,
                                          e.target.value as TaskItem['status']
                                        )
                                      }
                                      className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 outline-none"
                                    >
                                      <option value="Pending">Pending</option>
                                      <option value="In Progress">
                                        In Progress
                                      </option>
                                      <option value="Completed">
                                        Completed
                                      </option>
                                      <option value="Cancelled">
                                        Cancelled
                                      </option>
                                    </select>
                                  )}

                                  <PermissionGate module="Tasks" action="Edit">
                                    <button
                                      type="button"
                                      title="Edit Task"
                                      onClick={() => {
                                        setEditingTask(task);
                                        setFormModalOpen(true);
                                      }}
                                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-indigo-700"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </button>
                                  </PermissionGate>

                                  <PermissionGate
                                    module="Tasks"
                                    action="Delete"
                                  >
                                    <button
                                      type="button"
                                      title={
                                        task.isArchived
                                          ? 'Restore Task'
                                          : 'Archive Task'
                                      }
                                      onClick={() => setArchiveTarget(task)}
                                      className={`rounded p-1 hover:bg-slate-100 ${task.isArchived
                                          ? 'text-emerald-600'
                                          : 'text-amber-600'
                                        }`}
                                    >
                                      {task.isArchived ? (
                                        <RotateCcw className="h-3.5 w-3.5" />
                                      ) : (
                                        <Archive className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                  </PermissionGate>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* Table List View */
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Task</th>
                  <th className="px-4 py-3">Linked Record</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Assignee</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedTasks.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-10 text-center text-sm text-slate-500"
                    >
                      No {showArchived ? 'archived' : 'active'} tasks match the
                      current filters.
                    </td>
                  </tr>
                ) : (
                  paginatedTasks.map((task) => {
                    const isDone = task.status === 'Completed';
                    const overdue = isTaskOverdue(
                      task.dueAt,
                      task.status,
                      now
                    );
                    const entityInfo = getRelatedEntityInfo(
                      task.relatedEntityType,
                      task.relatedEntityId,
                      entityCollections
                    );

                    return (
                      <tr key={task.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5">
                          <div className="flex items-start gap-2.5">
                            <button
                              type="button"
                              disabled={!canEditTasks || task.isArchived}
                              onClick={() => handleToggleComplete(task)}
                              className="mt-0.5 text-slate-400 hover:text-indigo-600"
                            >
                              {isDone ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                              ) : (
                                <Circle className="h-4 w-4" />
                              )}
                            </button>
                            <div>
                              <p
                                className={`font-semibold ${isDone
                                    ? 'text-slate-400 line-through'
                                    : 'text-slate-900'
                                  }`}
                              >
                                {task.taskTitle}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {task.taskType}
                                {task.isArchived && ' · Archived'}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          {entityInfo.href ? (
                            <Link
                              href={entityInfo.href}
                              className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:underline"
                            >
                              {entityInfo.label}
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                          ) : (
                            <span className="text-slate-500">
                              {entityInfo.label}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <StatusBadge status={task.priority} />
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {canEditTasks && !task.isArchived ? (
                              <select
                                value={task.status}
                                onChange={(e) =>
                                  handleStatusChange(
                                    task,
                                    e.target.value as TaskItem['status']
                                  )
                                }
                                className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 outline-none"
                              >
                                <option value="Pending">Pending</option>
                                <option value="In Progress">In Progress</option>
                                <option value="Completed">Completed</option>
                                <option value="Cancelled">Cancelled</option>
                              </select>
                            ) : (
                              <StatusBadge status={task.status} />
                            )}
                            {overdue && (
                              <StatusBadge status="Overdue" tone="rose" />
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-slate-600">
                          <p>
                            {formatDateTime(task.dueAt, workspace.timeZone)}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {formatRelativeTime(
                              task.dueAt,
                              workspace.timeZone,
                              now
                            )}
                          </p>
                        </td>

                        <td className="px-4 py-3.5">
                          {canAssignTasks && !task.isArchived ? (
                            <select
                              aria-label={`Assign ${task.taskTitle}`}
                              value={task.assignedEmployeeId}
                              onChange={(e) =>
                                handleReassignOwner(task, e.target.value)
                              }
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 outline-none"
                            >
                              {accessibleEmployees.map((emp) => (
                                <option key={emp.id} value={emp.id}>
                                  {emp.fullName}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-slate-700">
                              {getEmployeeName(task.assignedEmployeeId)}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <PermissionGate module="Tasks" action="Edit">
                              <button
                                type="button"
                                title="Edit Task"
                                onClick={() => {
                                  setEditingTask(task);
                                  setFormModalOpen(true);
                                }}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-700"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                            </PermissionGate>

                            <PermissionGate module="Tasks" action="Delete">
                              <button
                                type="button"
                                title={
                                  task.isArchived
                                    ? 'Restore Task'
                                    : 'Archive Task'
                                }
                                onClick={() => setArchiveTarget(task)}
                                className={`rounded-lg p-1.5 hover:bg-slate-100 ${task.isArchived
                                    ? 'text-emerald-600'
                                    : 'text-amber-600'
                                  }`}
                              >
                                {task.isArchived ? (
                                  <RotateCcw className="h-4 w-4" />
                                ) : (
                                  <Archive className="h-4 w-4" />
                                )}
                              </button>
                            </PermissionGate>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={filteredTasks.length}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* Create / Edit Modal */}
      {formModalOpen && (
        <TaskFormModal
          isOpen={formModalOpen}
          onClose={() => {
            setFormModalOpen(false);
            setEditingTask(null);
          }}
          initialTask={editingTask}
          assignableEmployees={accessibleEmployees}
          onSave={handleSaveTask}
        />
      )}

      {/* Soft Archive / Restore Modal */}
      {archiveTarget && (
        <ArchiveConfirmModal
          isOpen={Boolean(archiveTarget)}
          onClose={() => setArchiveTarget(null)}
          onConfirm={handleConfirmArchiveToggle}
          entityType="Task"
          entityName={archiveTarget.taskTitle}
          isCurrentlyArchived={archiveTarget.isArchived}
        />
      )}
    </div>
  );
}
