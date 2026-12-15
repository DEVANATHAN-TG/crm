'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  BarChart3,
  CheckCircle2,
  Download,
  Filter,
  ShieldAlert,
  TrendingUp,
  Users,
  AlertTriangle,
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
import { appendAuditLog } from '@/store/slices/crmSlice';
import { formatCurrency, isTaskOverdue } from '@/lib/formatters';
import { getScopeVisibleEmployees } from '@/components/dashboard/dashboardFilters';
import {
  buildEmployeeLeaderboard,
  buildHygieneData,
  buildLeadFunnelData,
  buildLeadSourceData,
  buildLostReasonData,
  buildReportCsv,
  buildRevenueTrendData,
  buildStageBreakdownData,
  matchesReportDateRange,
  REPORT_DATE_OPTIONS,
  ReportCsvData,
  ReportDatePreset,
  ReportTabKey,
} from '@/components/reports/reportHelpers';
import { RevenuePipelineTab } from '@/components/reports/RevenuePipelineTab';
import { LeadFunnelTab } from '@/components/reports/LeadFunnelTab';
import { EmployeePerformanceTab } from '@/components/reports/EmployeePerformanceTab';
import { WinLossHygieneTab } from '@/components/reports/WinLossHygieneTab';

const REPORT_TABS: {
  key: ReportTabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'revenue', label: 'Revenue & Pipeline', icon: TrendingUp },
  { key: 'funnel', label: 'Lead Funnel & Sources', icon: BarChart3 },
  { key: 'employees', label: 'Employee Performance', icon: Users },
  { key: 'hygiene', label: 'Win/Loss & Hygiene', icon: AlertTriangle },
];

export default function ReportsPage() {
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
  const tasks = useAppSelector((s) => s.crm.tasks);
  const interactions = useAppSelector((s) => s.crm.interactions);
  const pipelines = useAppSelector((s) => s.crm.pipelines);

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  const canViewReports = hasAction(permissions, 'Reports', 'View');
  const canExportReports = hasAction(permissions, 'Reports', 'Export');
  const grantedScope = getScope(permissions, 'Reports');

  const [dateRange, setDateRange] = useState<ReportDatePreset>('all');
  const [pipelineId, setPipelineId] = useState<string>('all');
  const [employeeId, setEmployeeId] = useState<string>('all');
  const [showArchived, setShowArchived] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<ReportTabKey>('revenue');
  const [exportConfirmation, setExportConfirmation] = useState<string | null>(
    null
  );

  const currencyCode = workspace.currencyCode || 'INR';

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

  const effectiveEmployeeId = useMemo(() => {
    if (employeeId === 'all') return 'all';
    return accessibleEmployees.some((e) => e.id === employeeId)
      ? employeeId
      : 'all';
  }, [employeeId, accessibleEmployees]);

  const availablePipelines = useMemo(
    () => pipelines.filter((p) => showArchived || !p.isArchived),
    [pipelines, showArchived]
  );

  // 1. Scoped & Filtered Leads
  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      if (!showArchived && lead.isArchived) return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Reports',
          ownerId: lead.createdBy,
          assignedToId: lead.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (!matchesReportDateRange(lead.createdAt, dateRange, now)) return false;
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
    showArchived,
    permissions,
    currentUser.id,
    reportingHierarchy,
    employees,
    dateRange,
    now,
    effectiveEmployeeId,
  ]);

  // 2. Scoped & Filtered Deals
  const filteredDeals = useMemo(() => {
    return deals.filter((deal) => {
      if (!showArchived && deal.isArchived) return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Reports',
          ownerId: deal.assignedEmployeeId,
          assignedToId: deal.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (!matchesReportDateRange(deal.createdAt, dateRange, now)) return false;
      if (pipelineId !== 'all' && deal.pipelineId !== pipelineId) return false;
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
    showArchived,
    permissions,
    currentUser.id,
    reportingHierarchy,
    employees,
    dateRange,
    now,
    pipelineId,
    effectiveEmployeeId,
  ]);

  // 3. Scoped & Filtered Companies
  const filteredCompanies = useMemo(() => {
    return companies.filter((company) => {
      if (!showArchived && company.isArchived) return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Reports',
          ownerId: company.createdBy,
          assignedToId: company.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (!matchesReportDateRange(company.createdAt, dateRange, now)) {
        return false;
      }
      if (
        effectiveEmployeeId !== 'all' &&
        company.assignedEmployeeId !== effectiveEmployeeId &&
        company.createdBy !== effectiveEmployeeId
      ) {
        return false;
      }
      return true;
    });
  }, [
    companies,
    showArchived,
    permissions,
    currentUser.id,
    reportingHierarchy,
    employees,
    dateRange,
    now,
    effectiveEmployeeId,
  ]);

  // 4. Scoped & Filtered Tasks
  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (!showArchived && task.isArchived) return false;
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Reports',
          ownerId: task.assignedEmployeeId,
          assignedToId: task.assignedEmployeeId,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (!matchesReportDateRange(task.dueAt, dateRange, now)) return false;
      if (
        effectiveEmployeeId !== 'all' &&
        task.assignedEmployeeId !== effectiveEmployeeId
      ) {
        return false;
      }
      return true;
    });
  }, [
    tasks,
    showArchived,
    permissions,
    currentUser.id,
    reportingHierarchy,
    employees,
    dateRange,
    now,
    effectiveEmployeeId,
  ]);

  // 5. Scoped & Filtered Interactions
  const filteredInteractions = useMemo(() => {
    return interactions.filter((interaction) => {
      if (
        !canAccessRecord({
          permissions,
          currentUserId: currentUser.id,
          module: 'Reports',
          ownerId: interaction.performedBy,
          assignedToId: interaction.performedBy,
          reportingHierarchy,
          employees,
        })
      ) {
        return false;
      }
      if (!matchesReportDateRange(interaction.occurredAt, dateRange, now)) {
        return false;
      }
      if (
        effectiveEmployeeId !== 'all' &&
        interaction.performedBy !== effectiveEmployeeId
      ) {
        return false;
      }
      return true;
    });
  }, [
    interactions,
    permissions,
    currentUser.id,
    reportingHierarchy,
    employees,
    dateRange,
    now,
    effectiveEmployeeId,
  ]);

  const stageProbabilityMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const pipeline of pipelines) {
      for (const stage of pipeline.stages) {
        if (typeof stage.probability === 'number') {
          map.set(stage.id, stage.probability);
        } else if (stage.stageCategory === 'Won') {
          map.set(stage.id, 100);
        } else if (stage.stageCategory === 'Lost') {
          map.set(stage.id, 0);
        } else {
          map.set(stage.id, 50);
        }
      }
    }
    return map;
  }, [pipelines]);

  const kpis = useMemo(() => {
    const wonDeals = filteredDeals.filter((d) => d.closureStatus === 'Won');
    const lostDeals = filteredDeals.filter((d) => d.closureStatus === 'Lost');
    const openDeals = filteredDeals.filter((d) => d.closureStatus === 'Open');

    const closedWonRevenue = wonDeals.reduce((sum, d) => sum + d.dealValue, 0);
    const openPipelineValue = openDeals.reduce(
      (sum, d) => sum + d.dealValue,
      0
    );

    const weightedPipelineForecast = openDeals.reduce((sum, d) => {
      const prob = stageProbabilityMap.get(d.dealStageId) ?? 50;
      return sum + (d.dealValue * prob) / 100;
    }, 0);

    const totalLeads = filteredLeads.length;
    const convertedLeads = filteredLeads.filter(
      (l) => l.leadStatus === 'Won' || Boolean(l.convertedDealId)
    ).length;
    const leadToDealConversionPct =
      totalLeads > 0 ? Math.round((convertedLeads / totalLeads) * 100) : 0;

    const avgWonDealValue =
      wonDeals.length > 0 ? Math.round(closedWonRevenue / wonDeals.length) : 0;

    const closedCount = wonDeals.length + lostDeals.length;
    const winRatePct =
      closedCount > 0 ? Math.round((wonDeals.length / closedCount) * 100) : 0;

    const overdueTasksCount = filteredTasks.filter((t) =>
      isTaskOverdue(t.dueAt, t.status, now)
    ).length;

    return {
      closedWonRevenue,
      openPipelineValue,
      weightedPipelineForecast,
      leadToDealConversionPct,
      convertedLeads,
      totalLeads,
      avgWonDealValue,
      winRatePct,
      wonCount: wonDeals.length,
      closedCount,
      overdueTasksCount,
    };
  }, [filteredDeals, filteredLeads, filteredTasks, stageProbabilityMap, now]);

  const revenueTrend = useMemo(
    () => buildRevenueTrendData(filteredDeals),
    [filteredDeals]
  );

  const stageBreakdown = useMemo(
    () =>
      buildStageBreakdownData(filteredDeals, availablePipelines, pipelineId),
    [filteredDeals, availablePipelines, pipelineId]
  );

  const leadFunnel = useMemo(
    () => buildLeadFunnelData(filteredLeads),
    [filteredLeads]
  );

  const leadSources = useMemo(
    () => buildLeadSourceData(filteredLeads, filteredDeals),
    [filteredLeads, filteredDeals]
  );

  const leaderboardEmployees = useMemo(() => {
    if (effectiveEmployeeId === 'all') return accessibleEmployees;
    return accessibleEmployees.filter((e) => e.id === effectiveEmployeeId);
  }, [accessibleEmployees, effectiveEmployeeId]);

  const leaderboard = useMemo(
    () =>
      buildEmployeeLeaderboard(
        leaderboardEmployees,
        filteredLeads,
        filteredDeals,
        filteredTasks,
        filteredInteractions,
        now
      ),
    [
      leaderboardEmployees,
      filteredLeads,
      filteredDeals,
      filteredTasks,
      filteredInteractions,
      now,
    ]
  );

  const lostReasons = useMemo(
    () => buildLostReasonData(filteredDeals),
    [filteredDeals]
  );

  const hygiene = useMemo(
    () => buildHygieneData(filteredInteractions, filteredTasks, now),
    [filteredInteractions, filteredTasks, now]
  );

  const handleExportCsv = () => {
    if (!canExportReports) return;

    const csvData: ReportCsvData = {
      revenueTrend,
      stageBreakdown,
      leadFunnel,
      leadSources,
      leaderboard,
      lostReasons,
      hygiene,
    };

    const csvContent = buildReportCsv(activeTab, csvData, currencyCode);
    const stamp = new Date().toISOString().slice(0, 10);
    const fileName = `crm-report-${activeTab}-${stamp}.csv`;

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    dispatch(
      appendAuditLog({
        actorId: currentUser.id,
        action: 'Exported Report CSV',
        targetCollection: 'Reports',
        targetId: `report:${activeTab}`,
        previousValue: `DateRange=${dateRange}; Pipeline=${pipelineId}; Employee=${effectiveEmployeeId}; ShowArchived=${showArchived}`,
        newValue: `Downloaded ${fileName}`,
      })
    );
    setExportConfirmation(`Downloaded ${fileName} — recorded in Security Audit Logs.`);
  };

  if (!canViewReports) {
    return (
      <div className="mx-auto max-w-2xl py-16">
        <div className="rounded-xl border border-rose-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-semibold text-slate-900">
            Access Restricted
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Your current role does not have{' '}
            <span className="font-medium text-slate-800">Reports: View</span>{' '}
            permission. Contact your workspace administrator to request access.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Reports &amp; Executive Analytics
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {filteredCompanies.length} companies · {filteredDeals.length} deals
            · {filteredLeads.length} leads ({workspace.companyName})
          </p>
        </div>

        {canExportReports && (
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 self-start rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        )}
      </div>

      {/* Audit Log Confirmation Banner */}
      {exportConfirmation && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{exportConfirmation}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportConfirmation(null)}
            className="font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
          <Filter className="h-3.5 w-3.5" />
          Filters:
        </span>

        <select
          aria-label="Report date range"
          value={dateRange}
          onChange={(e) => setDateRange(e.target.value as ReportDatePreset)}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs focus:border-indigo-500 focus:outline-none"
        >
          {REPORT_DATE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by pipeline"
          value={pipelineId}
          onChange={(e) => setPipelineId(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs focus:border-indigo-500 focus:outline-none"
        >
          <option value="all">All Pipelines</option>
          {availablePipelines.map((pipeline) => (
            <option key={pipeline.id} value={pipeline.id}>
              {pipeline.pipelineName}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by employee"
          value={effectiveEmployeeId}
          onChange={(e) => setEmployeeId(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs focus:border-indigo-500 focus:outline-none"
        >
          <option value="all">
            All ({accessibleEmployees.length})
          </option>
          {accessibleEmployees.map((emp) => (
            <option key={emp.id} value={emp.id}>
              {emp.fullName}
            </option>
          ))}
        </select>

        <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <Archive className="h-3.5 w-3.5 text-slate-500" />
          Show Archived
        </label>
      </div>

      {/* Executive KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Closed-Won Revenue vs Open Pipeline
          </p>
          <p className="mt-1.5 text-xl font-bold text-slate-900">
            {formatCurrency(kpis.closedWonRevenue, currencyCode)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Open Pipeline:{' '}
            <span className="font-semibold text-indigo-600">
              {formatCurrency(kpis.openPipelineValue, currencyCode)}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Weighted Pipeline Forecast
          </p>
          <p className="mt-1.5 text-xl font-bold text-slate-900">
            {formatCurrency(kpis.weightedPipelineForecast, currencyCode)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Probability-weighted across open deals
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Lead-to-Deal Conversion Rate
          </p>
          <p className="mt-1.5 text-xl font-bold text-slate-900">
            {kpis.leadToDealConversionPct}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {kpis.convertedLeads} converted of {kpis.totalLeads} scoped leads
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Avg Won Deal Value &amp; Win Rate
          </p>
          <p className="mt-1.5 text-xl font-bold text-slate-900">
            {formatCurrency(kpis.avgWonDealValue, currencyCode)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Win Rate:{' '}
            <span className="font-semibold text-emerald-600">
              {kpis.winRatePct}%
            </span>{' '}
            ({kpis.wonCount}/{kpis.closedCount} closed) ·{' '}
            <span
              className={
                kpis.overdueTasksCount > 0
                  ? 'font-medium text-rose-600'
                  : 'text-slate-500'
              }
            >
              {kpis.overdueTasksCount} overdue tasks
            </span>
          </p>
        </div>
      </div>

      {/* 4-Tab Switcher */}
      <div className="border-b border-slate-200">
        <nav
          className="-mb-px flex flex-wrap gap-2"
          aria-label="Report sections"
        >
          {REPORT_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Active Tab Panel */}
      <div>
        {activeTab === 'revenue' && (
          <RevenuePipelineTab
            revenueTrend={revenueTrend}
            stageBreakdown={stageBreakdown}
            currencyCode={currencyCode}
          />
        )}
        {activeTab === 'funnel' && (
          <LeadFunnelTab
            leadFunnel={leadFunnel}
            leadSources={leadSources}
            currencyCode={currencyCode}
          />
        )}
        {activeTab === 'employees' && (
          <EmployeePerformanceTab
            leaderboard={leaderboard}
            currencyCode={currencyCode}
            leads={filteredLeads}
          />
        )}
        {activeTab === 'hygiene' && (
          <WinLossHygieneTab
            lostReasons={lostReasons}
            hygiene={hygiene}
            currencyCode={currencyCode}
          />
        )}
      </div>
    </div>
  );
}
