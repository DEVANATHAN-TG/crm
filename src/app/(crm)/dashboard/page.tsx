'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpDown,
  Building2,
  CheckCircle2,
  Circle,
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
import { toggleTaskComplete } from '@/store/slices/crmSlice';
import {
  DEFAULT_DASHBOARD_CONFIG,
  DashboardSectionKey,
} from '@/store/slices/uiSlice';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatTime,
} from '@/lib/formatters';
import {
  LeadSourceChartBody,
  MonthlySalesChartBody,
  SalesPipelineOverviewBody,
  TotalRevenueChartBody,
} from '@/components/dashboard/DashboardCharts';
import { DashboardFilterBar } from '@/components/dashboard/DashboardFilterBar';
import { DashboardKpiCards } from '@/components/dashboard/DashboardKpiCards';
import { RecentActivityWidget } from '@/components/dashboard/RecentActivityWidget';
import { LeadStatus } from '@/types/crm';
import {
  CustomDateRange,
  DateRangePreset,
  getScopeVisibleEmployees,
  matchesDateRange,
} from '@/components/dashboard/dashboardFilters';

function isSameMonth(
  isoString: string | undefined,
  nowMs: number | null
): boolean {
  if (!isoString || nowMs == null) return false;
  const target = new Date(isoString);
  if (Number.isNaN(target.getTime())) return false;
  const now = new Date(nowMs);
  return (
    target.getFullYear() === now.getFullYear() &&
    target.getMonth() === now.getMonth()
  );
}

export default function DashboardPage() {
  const dispatch = useAppDispatch();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const employees = useAppSelector((s) => s.employees.employees);
  const reportingHierarchy = useAppSelector(
    (s) => s.employees.reportingHierarchy
  );
  const leads = useAppSelector((s) => s.crm.leads);
  const deals = useAppSelector((s) => s.crm.deals);
  const companies = useAppSelector((s) => s.crm.companies);
  const tasksState = useAppSelector((s) => s.crm.tasks);
  const pipelines = useAppSelector((s) => s.crm.pipelines);
  const interactions = useAppSelector((s) => s.crm.interactions);
  const histories = useAppSelector((s) => s.crm.histories);

  const activeConfig = useAppSelector(
    (s) => s.ui.dashboardConfigs[currentUser.id] ?? DEFAULT_DASHBOARD_CONFIG
  );

  const canViewDashboard = hasAction(permissions, 'Dashboard', 'View');
  const maxAllowedScope = getScope(permissions, 'Dashboard');

  const [dateRange, setDateRange] = useState<DateRangePreset>('all');
  const [customDateRange, setCustomDateRange] = useState<CustomDateRange>({
    startDate: '',
    endDate: '',
  });
  const [employeeId, setEmployeeId] = useState<string>('all');
  const [taskSortAsc, setTaskSortAsc] = useState(true);
  const [followUpSortAsc, setFollowUpSortAsc] = useState(true);
  const [allTaskSortAsc, setAllTaskSortAsc] = useState(true);
  const [meetingSortAsc, setMeetingSortAsc] = useState(false);
  const [dealSortAsc, setDealSortAsc] = useState(true);
  const [currentDealSortAsc, setCurrentDealSortAsc] = useState(true);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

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

  const effectiveEmployeeId = useMemo(() => {
    if (employeeId === 'all') return 'all';
    return accessibleEmployees.some((e) => e.id === employeeId)
      ? employeeId
      : 'all';
  }, [employeeId, accessibleEmployees]);

  // 1. Scoped & Filtered Leads
  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      if (lead.isArchived) return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Dashboard',
          ownerId: lead.createdBy,
          assignedToId: lead.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (!matchesDateRange(lead.createdAt, dateRange, now, customDateRange)) {
        return false;
      }
      if (
        effectiveEmployeeId !== 'all' &&
        lead.assignedEmployeeId !== effectiveEmployeeId &&
        lead.createdBy !== effectiveEmployeeId
      ) {
        return false;
      }
      return true;
    });
  }, [
    leads,
    permissions,
    reportingHierarchy,
    employees,
    currentUser.id,
    dateRange,
    customDateRange,
    effectiveEmployeeId,
    now,
  ]);

  // 2. Scoped & Filtered Deals
  const filteredDeals = useMemo(() => {
    return deals.filter((deal) => {
      if (deal.isArchived) return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Dashboard',
          ownerId: deal.assignedEmployeeId,
          assignedToId: deal.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (!matchesDateRange(deal.createdAt, dateRange, now, customDateRange)) {
        return false;
      }
      if (
        effectiveEmployeeId !== 'all' &&
        deal.assignedEmployeeId !== effectiveEmployeeId
      ) {
        return false;
      }
      return true;
    });
  }, [
    deals,
    permissions,
    reportingHierarchy,
    employees,
    currentUser.id,
    dateRange,
    customDateRange,
    effectiveEmployeeId,
    now,
  ]);

  // Current Open Deals
  const currentOpenDeals = useMemo(() => {
    const list = filteredDeals.filter((d) => d.closureStatus === 'Open');
    return list.sort((a, b) => {
      const diff =
        new Date(a.expectedClosingDate).getTime() -
        new Date(b.expectedClosingDate).getTime();
      return currentDealSortAsc ? diff : -diff;
    });
  }, [filteredDeals, currentDealSortAsc]);

  // Deals closing this month
  const dealsClosingThisMonth = useMemo(() => {
    const list = deals.filter((deal) => {
      if (deal.isArchived) return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Dashboard',
          ownerId: deal.assignedEmployeeId,
          assignedToId: deal.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (
        effectiveEmployeeId !== 'all' &&
        deal.assignedEmployeeId !== effectiveEmployeeId
      ) {
        return false;
      }
      return isSameMonth(deal.expectedClosingDate, now);
    });

    return list.sort((a, b) => {
      const diff =
        new Date(a.expectedClosingDate).getTime() -
        new Date(b.expectedClosingDate).getTime();
      return dealSortAsc ? diff : -diff;
    });
  }, [
    deals,
    permissions,
    reportingHierarchy,
    employees,
    currentUser.id,
    effectiveEmployeeId,
    now,
    dealSortAsc,
  ]);

  // 3. Scoped & Filtered Tasks (All Tasks + Today's Tasks)
  const filteredTasks = useMemo(() => {
    return tasksState.filter((task) => {
      if (task.isArchived) return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Dashboard',
          ownerId: task.assignedEmployeeId,
          assignedToId: task.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (!matchesDateRange(task.dueAt, dateRange, now, customDateRange)) {
        return false;
      }
      if (
        effectiveEmployeeId !== 'all' &&
        task.assignedEmployeeId !== effectiveEmployeeId
      ) {
        return false;
      }
      return true;
    });
  }, [
    tasksState,
    permissions,
    reportingHierarchy,
    employees,
    currentUser.id,
    dateRange,
    customDateRange,
    effectiveEmployeeId,
    now,
  ]);

  const allOpenTasks = useMemo(() => {
    const list = filteredTasks.filter(
      (t) => t.status === 'Pending' || t.status === 'In Progress'
    );
    return list.sort((a, b) => {
      const diff = new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
      return allTaskSortAsc ? diff : -diff;
    });
  }, [filteredTasks, allTaskSortAsc]);

  const todayTasks = useMemo(() => {
    const list = tasksState.filter((task) => {
      if (task.isArchived) return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Dashboard',
          ownerId: task.assignedEmployeeId,
          assignedToId: task.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (
        effectiveEmployeeId !== 'all' &&
        task.assignedEmployeeId !== effectiveEmployeeId
      ) {
        return false;
      }
      return matchesDateRange(task.dueAt, 'today', now);
    });

    return list.sort((a, b) => {
      const diff = new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
      return taskSortAsc ? diff : -diff;
    });
  }, [
    tasksState,
    permissions,
    reportingHierarchy,
    employees,
    currentUser.id,
    effectiveEmployeeId,
    now,
    taskSortAsc,
  ]);

  const todayFollowUps = useMemo(() => {
    return todayTasks
      .filter((t) => t.taskType === 'FollowUp')
      .sort((a, b) => {
        const diff = new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
        return followUpSortAsc ? diff : -diff;
      });
  }, [todayTasks, followUpSortAsc]);

  // 4. Scoped & Filtered Meetings, Interactions & Histories
  const filteredInteractions = useMemo(() => {
    return interactions.filter((item) => {
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Dashboard',
          ownerId: item.performedBy,
          assignedToId: item.performedBy,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (!matchesDateRange(item.occurredAt, dateRange, now, customDateRange)) {
        return false;
      }
      if (
        effectiveEmployeeId !== 'all' &&
        item.performedBy !== effectiveEmployeeId
      ) {
        return false;
      }
      return true;
    });
  }, [
    interactions,
    permissions,
    reportingHierarchy,
    employees,
    currentUser.id,
    dateRange,
    customDateRange,
    effectiveEmployeeId,
    now,
  ]);

  const filteredHistories = useMemo(() => {
    return histories.filter((item) => {
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Dashboard',
          ownerId: item.performedBy,
          assignedToId: item.performedBy,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (!matchesDateRange(item.createdAt, dateRange, now, customDateRange)) {
        return false;
      }
      if (
        effectiveEmployeeId !== 'all' &&
        item.performedBy !== effectiveEmployeeId
      ) {
        return false;
      }
      return true;
    });
  }, [
    histories,
    permissions,
    reportingHierarchy,
    employees,
    currentUser.id,
    dateRange,
    customDateRange,
    effectiveEmployeeId,
    now,
  ]);

  const leadStatusSummary = useMemo(() => {
    const statuses: LeadStatus[] = [
      'New',
      'Contacted',
      'Qualified',
      'Proposal Sent',
      'Negotiation',
      'Won',
      'Lost',
    ];
    const counts = new Map<LeadStatus, number>();
    filteredLeads.forEach((l) => {
      counts.set(l.leadStatus, (counts.get(l.leadStatus) ?? 0) + 1);
    });
    return statuses.map((status) => ({
      status,
      count: counts.get(status) ?? 0,
    }));
  }, [filteredLeads]);

  const leadConversionStats = useMemo(() => {
    const total = filteredLeads.length;
    const converted = filteredLeads.filter(
      (l) => Boolean(l.convertedAt) || l.leadStatus === 'Won'
    ).length;
    const ratePct = total > 0 ? Math.round((converted / total) * 100) : 0;
    const wonDealsCount = filteredDeals.filter(
      (d) => d.closureStatus === 'Won'
    ).length;
    const lostLeadsCount = filteredLeads.filter(
      (l) => l.leadStatus === 'Lost'
    ).length;
    return {
      total,
      converted,
      ratePct,
      wonDealsCount,
      lostLeadsCount,
    };
  }, [filteredLeads, filteredDeals]);

  // Scoped & Filtered Meetings
  const filteredMeetings = useMemo(() => {
    const list = interactions.filter((item) => {
      if (item.channel !== 'Meeting') return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Dashboard',
          ownerId: item.performedBy,
          assignedToId: item.performedBy,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (!matchesDateRange(item.occurredAt, dateRange, now, customDateRange)) {
        return false;
      }
      if (
        effectiveEmployeeId !== 'all' &&
        item.performedBy !== effectiveEmployeeId
      ) {
        return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      const diff =
        new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime();
      return meetingSortAsc ? diff : -diff;
    });
  }, [
    interactions,
    permissions,
    reportingHierarchy,
    employees,
    currentUser.id,
    dateRange,
    customDateRange,
    effectiveEmployeeId,
    now,
    meetingSortAsc,
  ]);

  const todayMeetingsCount = useMemo(() => {
    return interactions.filter((item) => {
      if (item.channel !== 'Meeting') return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Dashboard',
          ownerId: item.performedBy,
          assignedToId: item.performedBy,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (
        effectiveEmployeeId !== 'all' &&
        item.performedBy !== effectiveEmployeeId
      ) {
        return false;
      }
      return matchesDateRange(item.occurredAt, 'today', now);
    }).length;
  }, [
    interactions,
    permissions,
    reportingHierarchy,
    employees,
    currentUser.id,
    effectiveEmployeeId,
    now,
  ]);

  const kpiStats = useMemo(() => {
    const openDealsValue = filteredDeals
      .filter((d) => d.closureStatus === 'Open')
      .reduce((sum, d) => sum + d.dealValue, 0);

    const totalPendingTasksCount = filteredTasks.filter(
      (t) => t.status === 'Pending' || t.status === 'In Progress'
    ).length;

    const todayPendingTasksCount = todayTasks.filter(
      (t) => t.status === 'Pending' || t.status === 'In Progress'
    ).length;

    return {
      totalLeads: filteredLeads.length,
      totalDeals: filteredDeals.length,
      openDealsValue,
      totalTasksCount: filteredTasks.length,
      totalPendingTasksCount,
      todayTasksCount: todayTasks.length,
      todayPendingTasksCount,
      totalMeetingsCount: filteredMeetings.length,
      todayMeetingsCount,
    };
  }, [
    filteredLeads,
    filteredDeals,
    filteredTasks,
    todayTasks,
    filteredMeetings,
    todayMeetingsCount,
  ]);

  const companyNameById = useMemo(() => {
    const map = new Map<string, string>();
    companies.forEach((c) => map.set(c.id, c.companyName));
    return map;
  }, [companies]);

  const leadNameById = useMemo(() => {
    const map = new Map<string, string>();
    leads.forEach((l) => map.set(l.id, l.fullName));
    return map;
  }, [leads]);

  const stageNameById = useMemo(() => {
    const map = new Map<string, string>();
    pipelines.forEach((p) =>
      p.stages.forEach((st) => map.set(st.id, st.stageName))
    );
    return map;
  }, [pipelines]);

  const handleToggleTaskStatus = (taskId: string) => {
    dispatch(toggleTaskComplete({ taskId }));
  };

  const handleResetFilters = () => {
    setDateRange('all');
    setCustomDateRange({ startDate: '', endDate: '' });
    setEmployeeId('all');
  };

  if (!canViewDashboard) {
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">Access Restricted</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          You do not have <span className="font-semibold">Dashboard: View</span>{' '}
          permission in {workspace.companyName}. Contact your Workspace Owner to
          request access.
        </p>
      </div>
    );
  }

  const renderSectionWidget = (sectionKey: DashboardSectionKey) => {
    switch (sectionKey) {
      case 'todayTasksTable':
        return (
          <div
            key={sectionKey}
            className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Today&apos;s Tasks
                </h2>
                <button
                  type="button"
                  onClick={() => setTaskSortAsc((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  <ArrowUpDown className="h-3 w-3" />
                  Sort
                </button>
              </div>
              <Link
                href="/tasks"
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                View all
              </Link>
            </div>

            <div className="max-h-80 overflow-auto">
              {todayTasks.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-slate-500">
                  No tasks due today.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-100 bg-slate-50/90 text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Subject</th>
                      <th className="px-4 py-2.5 font-medium">Due Time</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {todayTasks.map((task) => {
                      const isCompleted = task.status === 'Completed';
                      return (
                        <tr key={task.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => handleToggleTaskStatus(task.id)}
                                aria-label={`Toggle ${task.taskTitle}`}
                                className="shrink-0 text-slate-400 hover:text-indigo-600"
                              >
                                {isCompleted ? (
                                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                ) : (
                                  <Circle className="h-4 w-4" />
                                )}
                              </button>
                              <span
                                className={`font-medium ${
                                  isCompleted
                                    ? 'text-slate-400 line-through'
                                    : 'text-slate-800'
                                }`}
                              >
                                {task.taskTitle}
                              </span>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                            {formatTime(task.dueAt, workspace.timeZone)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                isCompleted
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : task.status === 'In Progress'
                                    ? 'bg-sky-50 text-sky-700'
                                    : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {task.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        );

      case 'allTasksTable':
        return (
          <div
            key={sectionKey}
            className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  All Open Tasks
                </h2>
                <button
                  type="button"
                  onClick={() => setAllTaskSortAsc((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  <ArrowUpDown className="h-3 w-3" />
                  Sort
                </button>
              </div>
              <Link
                href="/tasks"
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                View all
              </Link>
            </div>

            <div className="max-h-80 overflow-auto">
              {allOpenTasks.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-slate-500">
                  No open tasks in this view.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-100 bg-slate-50/90 text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Subject</th>
                      <th className="px-4 py-2.5 font-medium">Due Date</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allOpenTasks.map((task) => (
                      <tr key={task.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => handleToggleTaskStatus(task.id)}
                              aria-label={`Toggle ${task.taskTitle}`}
                              className="shrink-0 text-slate-400 hover:text-indigo-600"
                            >
                              <Circle className="h-4 w-4" />
                            </button>
                            <span className="font-medium text-slate-800">
                              {task.taskTitle}
                            </span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                          {formatDate(task.dueAt, workspace.timeZone)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              task.status === 'In Progress'
                                ? 'bg-sky-50 text-sky-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {task.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        );

      case 'meetingsTable':
        return (
          <div
            key={sectionKey}
            className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  My Meetings
                </h2>
                <button
                  type="button"
                  onClick={() => setMeetingSortAsc((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  <ArrowUpDown className="h-3 w-3" />
                  Sort
                </button>
              </div>
              <span className="text-xs text-slate-500">
                {filteredMeetings.length} total
              </span>
            </div>

            <div className="max-h-80 overflow-auto">
              {filteredMeetings.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-slate-500">
                  No meetings scheduled in this view.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-100 bg-slate-50/90 text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Title</th>
                      <th className="px-4 py-2.5 font-medium">
                        Date &amp; Time
                      </th>
                      <th className="px-4 py-2.5 font-medium">Related To</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMeetings.map((meeting) => {
                      const relatedName =
                        meeting.entityType === 'Lead'
                          ? leadNameById.get(meeting.entityId) ?? 'Lead'
                          : companyNameById.get(meeting.entityId) ?? 'Company';
                      return (
                        <tr key={meeting.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3 font-medium text-slate-800">
                            {meeting.summary}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                            {formatDateTime(
                              meeting.occurredAt,
                              workspace.timeZone
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                            {relatedName}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        );

      case 'dealsClosingTable':
        return (
          <div
            key={sectionKey}
            className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  My Deals Closing This Month
                </h2>
                <button
                  type="button"
                  onClick={() => setDealSortAsc((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  <ArrowUpDown className="h-3 w-3" />
                  Sort
                </button>
              </div>
              <Link
                href="/deals"
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                View all
              </Link>
            </div>

            <div className="max-h-80 overflow-auto">
              {dealsClosingThisMonth.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-slate-500">
                  No deals closing this month.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-100 bg-slate-50/90 text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Deal Name</th>
                      <th className="px-4 py-2.5 font-medium">Company</th>
                      <th className="px-4 py-2.5 font-medium">Stage</th>
                      <th className="px-4 py-2.5 font-medium">Closing Date</th>
                      <th className="px-4 py-2.5 font-medium">Amount</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dealsClosingThisMonth.map((deal) => (
                      <tr key={deal.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-medium text-slate-900">
                          <Link
                            href={`/deals/${deal.id}`}
                            className="hover:text-indigo-600 hover:underline"
                          >
                            {deal.dealName}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {companyNameById.get(deal.companyId) ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {stageNameById.get(deal.dealStageId) ?? '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                          {formatDate(
                            deal.expectedClosingDate,
                            workspace.timeZone
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-800">
                          {formatCurrency(
                            deal.dealValue,
                            workspace.currencyCode
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              deal.closureStatus === 'Won'
                                ? 'bg-emerald-50 text-emerald-700'
                                : deal.closureStatus === 'Lost'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-indigo-50 text-indigo-700'
                            }`}
                          >
                            {deal.closureStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        );

      case 'currentDealsTable':
        return (
          <div
            key={sectionKey}
            className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Current Open Deals
                </h2>
                <button
                  type="button"
                  onClick={() => setCurrentDealSortAsc((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  <ArrowUpDown className="h-3 w-3" />
                  Sort
                </button>
              </div>
              <Link
                href="/deals"
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                View all
              </Link>
            </div>

            <div className="max-h-80 overflow-auto">
              {currentOpenDeals.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-slate-500">
                  No open deals in this view.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-100 bg-slate-50/90 text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Deal Name</th>
                      <th className="px-4 py-2.5 font-medium">Company</th>
                      <th className="px-4 py-2.5 font-medium">Stage</th>
                      <th className="px-4 py-2.5 font-medium">Closing Date</th>
                      <th className="px-4 py-2.5 font-medium">Amount</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {currentOpenDeals.map((deal) => (
                      <tr key={deal.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-medium text-slate-900">
                          <Link
                            href={`/deals/${deal.id}`}
                            className="hover:text-indigo-600 hover:underline"
                          >
                            {deal.dealName}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {companyNameById.get(deal.companyId) ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {stageNameById.get(deal.dealStageId) ?? '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                          {formatDate(
                            deal.expectedClosingDate,
                            workspace.timeZone
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-800">
                          {formatCurrency(
                            deal.dealValue,
                            workspace.currencyCode
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="inline-flex rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                            {deal.closureStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        );

      case 'leadSourceChart':
        return (
          <div
            key={sectionKey}
            className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Lead Source
              </h2>
            </div>
            <LeadSourceChartBody leads={filteredLeads} />
          </div>
        );

      case 'totalRevenueChart':
        return (
          <div
            key={sectionKey}
            className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Total Revenue
              </h2>
            </div>
            <TotalRevenueChartBody
              deals={filteredDeals}
              currencyCode={workspace.currencyCode}
            />
          </div>
        );

      case 'leadStatusSummary':
        return (
          <div
            key={sectionKey}
            className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Lead Status Summary
              </h2>
              <Link
                href="/leads"
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                View leads
              </Link>
            </div>
            <div className="space-y-3 p-5">
              {leadStatusSummary.map((item) => {
                const pct =
                  filteredLeads.length > 0
                    ? Math.round((item.count / filteredLeads.length) * 100)
                    : 0;
                return (
                  <div key={item.status} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">
                        {item.status}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {item.count}{' '}
                        <span className="font-normal text-slate-400">
                          ({pct}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-indigo-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );

      case 'todayFollowUpsTable':
        return (
          <div
            key={sectionKey}
            className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Today&apos;s Follow-ups
                </h2>
                <button
                  type="button"
                  onClick={() => setFollowUpSortAsc((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  <ArrowUpDown className="h-3 w-3" />
                  Sort
                </button>
              </div>
              <Link
                href="/tasks"
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                View all
              </Link>
            </div>

            <div className="max-h-80 overflow-auto">
              {todayFollowUps.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-slate-500">
                  No follow-ups scheduled for today.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-100 bg-slate-50/90 text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Subject</th>
                      <th className="px-4 py-2.5 font-medium">Due Time</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {todayFollowUps.map((task) => {
                      const isCompleted = task.status === 'Completed';
                      return (
                        <tr key={task.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => handleToggleTaskStatus(task.id)}
                                aria-label={`Toggle ${task.taskTitle}`}
                                className="shrink-0 text-slate-400 hover:text-indigo-600"
                              >
                                {isCompleted ? (
                                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                ) : (
                                  <Circle className="h-4 w-4" />
                                )}
                              </button>
                              <span
                                className={`font-medium ${
                                  isCompleted
                                    ? 'text-slate-400 line-through'
                                    : 'text-slate-800'
                                }`}
                              >
                                {task.taskTitle}
                              </span>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                            {formatTime(task.dueAt, workspace.timeZone)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                isCompleted
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : task.status === 'In Progress'
                                    ? 'bg-sky-50 text-sky-700'
                                    : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {task.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        );

      case 'recentActivities':
        return (
          <RecentActivityWidget
            key={sectionKey}
            interactions={filteredInteractions}
            histories={filteredHistories}
            employees={employees}
            timeZone={workspace.timeZone}
          />
        );

      case 'leadConversion':
        return (
          <div
            key={sectionKey}
            className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Lead Conversion
              </h2>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                {leadConversionStats.ratePct}% Rate
              </span>
            </div>
            <div className="space-y-4 p-5">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-slate-500">
                    Converted Leads ({leadConversionStats.converted} of{' '}
                    {leadConversionStats.total})
                  </span>
                  <span className="font-semibold text-slate-900">
                    {leadConversionStats.ratePct}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${leadConversionStats.ratePct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-1">
                <div className="rounded-lg bg-slate-50 p-3 text-center">
                  <p className="text-[11px] font-medium text-slate-500">
                    Total Leads
                  </p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {leadConversionStats.total}
                  </p>
                </div>
                <div className="rounded-lg bg-emerald-50/70 p-3 text-center">
                  <p className="text-[11px] font-medium text-emerald-700">
                    Converted
                  </p>
                  <p className="mt-1 text-lg font-bold text-emerald-700">
                    {leadConversionStats.converted}
                  </p>
                </div>
                <div className="rounded-lg bg-indigo-50/70 p-3 text-center">
                  <p className="text-[11px] font-medium text-indigo-700">
                    Won Deals
                  </p>
                  <p className="mt-1 text-lg font-bold text-indigo-700">
                    {leadConversionStats.wonDealsCount}
                  </p>
                </div>
              </div>
            </div>
          </div>
        );

      case 'monthlySalesChart':
        return (
          <div
            key={sectionKey}
            className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Monthly Sales
              </h2>
            </div>
            <MonthlySalesChartBody
              deals={filteredDeals}
              currencyCode={workspace.currencyCode}
            />
          </div>
        );

      case 'salesPipelineOverview':
        return (
          <div
            key={sectionKey}
            className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Sales Pipeline Overview
              </h2>
            </div>
            <SalesPipelineOverviewBody
              deals={filteredDeals}
              pipelines={pipelines}
              currencyCode={workspace.currencyCode}
            />
          </div>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Bar: Left = Name, Role & Company | Right = Icon Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Welcome, {currentUser.fullName}
            </h1>
            <p className="text-xs font-medium text-slate-500">
              {currentUser.designation || 'Employee'} · {workspace.companyName}
            </p>
          </div>
        </div>

        <DashboardFilterBar
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          customDateRange={customDateRange}
          onCustomDateRangeChange={setCustomDateRange}
          employeeId={effectiveEmployeeId}
          onEmployeeChange={setEmployeeId}
          accessibleEmployees={accessibleEmployees}
          onReset={handleResetFilters}
        />
      </div>

      {/* Configured Summary KPI Cards */}
      <DashboardKpiCards
        visibleKpis={activeConfig.kpis}
        currencyCode={workspace.currencyCode}
        totalLeads={kpiStats.totalLeads}
        totalDeals={kpiStats.totalDeals}
        openDealsValue={kpiStats.openDealsValue}
        totalTasksCount={kpiStats.totalTasksCount}
        totalPendingTasksCount={kpiStats.totalPendingTasksCount}
        todayTasksCount={kpiStats.todayTasksCount}
        todayPendingTasksCount={kpiStats.todayPendingTasksCount}
        totalMeetingsCount={kpiStats.totalMeetingsCount}
        todayMeetingsCount={kpiStats.todayMeetingsCount}
      />

      {/* Unified 2-Column Grid for Selected Tables & Charts */}
      {activeConfig.sections.length > 0 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {activeConfig.sections.map((sectionKey) =>
            renderSectionWidget(sectionKey)
          )}
        </div>
      )}
    </div>
  );
}
