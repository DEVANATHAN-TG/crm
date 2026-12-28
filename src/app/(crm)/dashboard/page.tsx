'use client';

import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Clock,
  History,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { DashboardCapaWidget } from '@/components/capa/DashboardCapaWidget';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppSelector } from '@/store/hooks';
import {
  getScope,
  hasAction,
  selectCurrentPermissions,
  selectCurrentUser,
  VISIBILITY_SCOPE_LABELS,
  VISIBILITY_SCOPE_ORDER,
} from '@/store/rbac';
import { VisibilityScope } from '@/types/crm';
import { usePipelines } from '@/hooks/usePipelines';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { ApiError } from '@/lib/api/client';
import { dashboardApi, DashboardResponse } from '@/lib/api/dashboard';
import { employeesApi, flattenHierarchyNodes } from '@/lib/api/employees';
import { useDateRangeFilter } from '@/hooks/useDateRangeFilter';
import { formatChangeSummary } from '@/lib/auditSummary';
import { fromBackendTaskStatus } from '@/lib/api/tasks';
import {
  formatCurrency,
  formatDateTime,
  formatRelativeTime,
} from '@/lib/formatters';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, StatusDot } from '@/components/ui';
import { EmployeePerformanceWidget } from '@/components/dashboard/EmployeePerformanceWidget';

const PIE_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--status-lost)',
];

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-md)',
  boxShadow: 'var(--shadow-popover)',
  color: 'var(--text-primary)',
  fontSize: '12px',
};

const emptySubscribe = () => () => {};

function describeActivity(
  kind: string,
  item: Record<string, unknown>,
  currencyCode?: string,
  timeZone?: string
): {
  title: string;
  subtitle: string;
} {
  if (kind === 'interaction') {
    const channel = String(item.channel ?? 'Interaction');
    const direction = String(item.direction ?? '');
    const summary = String(item.summary ?? '');
    return {
      title: direction ? `${channel} (${direction})` : channel,
      subtitle: summary,
    };
  }
  const actionType = String(item.actionType ?? item.eventType ?? 'Updated');
  const entityLabel =
    kind === 'lead_history'
      ? 'Lead'
      : kind === 'company_history'
      ? 'Company'
      : 'Deal';
  return {
    title: `${entityLabel} · ${actionType}`,
    subtitle: formatChangeSummary({
      actionType,
      previousValue: item.previousValue,
      newValue: item.newValue,
      currencyCode,
      timeZone,
    }),
  };
}

export default function DashboardPage() {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const currentUser = useAppSelector(selectCurrentUser);
  const permissions = useAppSelector(selectCurrentPermissions);
  const canViewDashboard = hasAction(permissions, 'Dashboard', 'View');
  const canViewEmployees = hasAction(permissions, 'Employees', 'View');
  const maxAllowedScope = getScope(permissions, 'Dashboard');

  const allowedScopes = useMemo(() => {
    const maxIdx = VISIBILITY_SCOPE_ORDER.indexOf(maxAllowedScope);
    return maxIdx >= 0
      ? VISIBILITY_SCOPE_ORDER.slice(0, maxIdx + 1)
      : ([maxAllowedScope] as VisibilityScope[]);
  }, [maxAllowedScope]);

  const { pipelines } = usePipelines();
  const { employees } = useEmployeeOptions();

  const [now, setNow] = useState<number | null>(null);
  const {
    draftFrom: draftDateFrom,
    draftTo: draftDateTo,
    appliedFrom: appliedDateFrom,
    appliedTo: appliedDateTo,
    validationError: dateRangeError,
    setFrom: setDraftFrom,
    setTo: setDraftTo,
    apply: applyDateRange,
    reset: resetDateRange,
  } = useDateRangeFilter(workspace.timeZone);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setNow(Date.now());
    });
    return () => cancelAnimationFrame(id);
  }, []);
  const [viewScope, setViewScope] = useState<VisibilityScope>(maxAllowedScope);
  const [pipelineId, setPipelineId] = useState('');
  const [targetEmployeeId, setTargetEmployeeId] = useState('');
  const [leadGroupBy, setLeadGroupBy] = useState<'source' | 'status'>('source');

  const [data, setData] = useState<DashboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [directReportIds, setDirectReportIds] = useState<string[]>([]);
  const [subordinateIds, setSubordinateIds] = useState<string[]>([]);

  const effectiveScope: VisibilityScope = allowedScopes.includes(viewScope)
    ? viewScope
    : maxAllowedScope;

  useEffect(() => {
    if (
      !isAuthenticated ||
      !canViewEmployees ||
      (effectiveScope !== 'DirectReports' &&
        effectiveScope !== 'SubordinateHierarchy')
    ) {
      return;
    }
    let active = true;
    employeesApi
      .getHierarchy()
      .then((res) => {
        if (!active) return;
        const flat = flattenHierarchyNodes(res.nodes);
        const direct = flat.reportingHierarchy
          .filter((h) => h.supervisorEmployeeId === currentUser.id)
          .map((h) => h.employeeId);
        const subs: string[] = [];
        const queue = [...direct];
        const visited = new Set<string>(direct);
        while (queue.length > 0) {
          const id = queue.shift()!;
          subs.push(id);
          for (const edge of flat.reportingHierarchy) {
            if (edge.supervisorEmployeeId === id && !visited.has(edge.employeeId)) {
              visited.add(edge.employeeId);
              queue.push(edge.employeeId);
            }
          }
        }
        setDirectReportIds(direct);
        setSubordinateIds(subs);
      })
      .catch(() => {
        // Fallback silently if hierarchy cannot be loaded
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, canViewEmployees, effectiveScope, currentUser.id]);

  const isSingleUserScope =
    effectiveScope === 'OwnRecords' || effectiveScope === 'AssignedRecords';

  const validEmployees = useMemo(() => {
    if (isSingleUserScope) {
      return currentUser.id ? [currentUser] : [];
    }
    if (effectiveScope === 'DirectReports') {
      const allowed = new Set([currentUser.id, ...directReportIds]);
      const filtered = employees.filter((e) => allowed.has(e.id));
      return filtered.length > 0 ? filtered : currentUser.id ? [currentUser] : [];
    }
    if (effectiveScope === 'SubordinateHierarchy') {
      const allowed = new Set([currentUser.id, ...subordinateIds]);
      const filtered = employees.filter((e) => allowed.has(e.id));
      return filtered.length > 0 ? filtered : currentUser.id ? [currentUser] : [];
    }
    return employees;
  }, [
    isSingleUserScope,
    effectiveScope,
    currentUser,
    directReportIds,
    subordinateIds,
    employees,
  ]);

  const effectiveTargetEmployeeId = useMemo(() => {
    if (!targetEmployeeId || isSingleUserScope) return '';
    return validEmployees.some((e) => e.id === targetEmployeeId)
      ? targetEmployeeId
      : '';
  }, [targetEmployeeId, isSingleUserScope, validEmployees]);

  const activePipelineId = useMemo(() => {
    if (pipelineId && pipelines.some((p) => p.id === pipelineId && p.isActive)) {
      return pipelineId;
    }
    const def = pipelines.find((p) => p.isDefault && p.isActive);
    return def?.id ?? '';
  }, [pipelineId, pipelines]);

  useEffect(() => {
    if (!isAuthenticated || !canViewDashboard || dateRangeError) return;
    const controller = new AbortController();

    dashboardApi
      .getDashboard(
        {
          dateFrom: appliedDateFrom || undefined,
          dateTo: appliedDateTo || undefined,
          viewScope: effectiveScope,
          pipelineId: activePipelineId || undefined,
          targetEmployeeId: effectiveTargetEmployeeId || undefined,
        },
        controller.signal
      )
      .then((res) => {
        if (controller.signal.aborted) return;
        setData(res);
        setError(null);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError('Failed to load dashboard.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [
    isAuthenticated,
    canViewDashboard,
    appliedDateFrom,
    appliedDateTo,
    dateRangeError,
    effectiveScope,
    activePipelineId,
    effectiveTargetEmployeeId,
    reloadTick,
  ]);

  const reload = useCallback(() => {
    applyDateRange();
    if (!dateRangeError) {
      setIsLoading(true);
      setError(null);
      setReloadTick((t) => t + 1);
    }
  }, [applyDateRange, dateRangeError]);

  const handleReset = () => {
    resetDateRange();
    setViewScope(maxAllowedScope);
    setPipelineId('');
    setTargetEmployeeId('');
    setIsLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  };

  if (!canViewDashboard || allowedScopes.length === 0) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-lost)]/10 text-[var(--status-lost)]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          Access Restricted
        </h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          You do not have permission to view this dashboard scope.
        </p>
      </div>
    );
  }

  const kpis = data?.kpis ?? {};
  const leadDonutData =
    leadGroupBy === 'source'
      ? (data?.leadSourceDistribution ?? []).map((item) => ({
          name: item.source,
          value: item.count,
        }))
      : (data?.leadStatusSummary ?? []).map((item) => ({
          name: item.status,
          value: item.count,
        }));

  const hasLeadWidget =
    data?.leadSourceDistribution !== undefined ||
    data?.leadStatusSummary !== undefined;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dashboard"
        subtitle={`Live overview for ${workspace.companyName} (${workspace.timeZone}).`}
        secondarySlot={
          <Button
            variant="secondary"
            size="sm"
            onClick={handleReset}
          >
            Reset Filters
          </Button>
        }
        actionLabel="Refresh"
        actionIcon={<RefreshCw className="h-3.5 w-3.5" />}
        onAction={reload}
      />

      {/* Filter Bar */}
      <div className="flex flex-wrap items-end gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-3.5">
        <div className="space-y-1">
          <label
            htmlFor="dash-from"
            className="block text-[11px] font-medium text-[var(--text-muted)]"
          >
            From
          </label>
          <input
            id="dash-from"
            name="dateFrom"
            type="date"
            value={draftDateFrom}
            onChange={(e) => {
              setDraftFrom(e.target.value);
              if (e.target.value <= draftDateTo) setIsLoading(true);
            }}
            onInput={(e) => {
              const val = e.currentTarget.value;
              setDraftFrom(val);
              if (val <= draftDateTo) setIsLoading(true);
            }}
            className="h-9 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="dash-to"
            className="block text-[11px] font-medium text-[var(--text-muted)]"
          >
            To
          </label>
          <input
            id="dash-to"
            name="dateTo"
            type="date"
            value={draftDateTo}
            onChange={(e) => {
              setDraftTo(e.target.value);
              if (draftDateFrom <= e.target.value) setIsLoading(true);
            }}
            onInput={(e) => {
              const val = e.currentTarget.value;
              setDraftTo(val);
              if (draftDateFrom <= val) setIsLoading(true);
            }}
            className="h-9 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="dash-scope"
            className="block text-[11px] font-medium text-[var(--text-muted)]"
          >
            Scope
          </label>
          <select
            id="dash-scope"
            name="viewScope"
            value={effectiveScope}
            onChange={(e) => {
              const nextScope = e.target.value as VisibilityScope;
              setViewScope(nextScope);
              if (
                nextScope === 'OwnRecords' ||
                nextScope === 'AssignedRecords'
              ) {
                setTargetEmployeeId('');
              }
              setError(null);
              setIsLoading(true);
            }}
            className="h-9 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
          >
            {allowedScopes.map((scope) => (
              <option key={scope} value={scope}>
                {VISIBILITY_SCOPE_LABELS[scope]}
              </option>
            ))}
          </select>
        </div>

        {pipelines.filter((p) => p.isActive).length > 0 && (
          <div className="space-y-1">
            <label
              htmlFor="dash-pipeline"
              className="block text-[11px] font-medium text-[var(--text-muted)]"
            >
              Pipeline
            </label>
            <select
              id="dash-pipeline"
              name="pipelineId"
              value={activePipelineId}
              onChange={(e) => {
                setPipelineId(e.target.value);
                setIsLoading(true);
              }}
              className="h-9 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            >
              {pipelines
                .filter((p) => p.isActive)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.pipelineName}
                  </option>
                ))}
            </select>
          </div>
        )}

        {validEmployees.length > 0 && (
          <div className="space-y-1">
            <label
              htmlFor="dash-employee"
              className="block text-[11px] font-medium text-[var(--text-muted)]"
            >
              Employee
            </label>
            <select
              id="dash-employee"
              name="targetEmployeeId"
              value={isSingleUserScope ? currentUser.id : effectiveTargetEmployeeId}
              disabled={isSingleUserScope}
              onChange={(e) => {
                setTargetEmployeeId(e.target.value);
                setError(null);
                setIsLoading(true);
              }}
              className="h-9 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:cursor-not-allowed disabled:bg-[var(--surface-subtle)] disabled:opacity-70"
            >
              {!isSingleUserScope && <option value="">All in Scope</option>}
              {validEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName}
                </option>
              ))}
            </select>
            {isSingleUserScope && (
              <p className="text-[10px] text-[var(--text-muted)]">
                Switch scope to filter by employee
              </p>
            )}
          </div>
        )}
      </div>

      {(dateRangeError || error) && (
        <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-[13px] text-[var(--status-lost)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{dateRangeError || error}</span>
        </div>
      )}

      {/* KPI Cards */}
      {isLoading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {[1, 2, 3, 4, 5].map((n) => (
            <div
              key={n}
              className="h-28 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)]"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {kpis.totalLeads !== undefined && (
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
              <p className="text-[12px] font-medium text-[var(--text-secondary)]">
                Total Leads
              </p>
              <p className="mt-2 text-[26px] font-semibold leading-none tabular-nums text-[var(--text-primary)]">
                {kpis.totalLeads}
              </p>
            </div>
          )}
          {kpis.openPipelineValue !== undefined && (
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
              <p className="text-[12px] font-medium text-[var(--text-secondary)]">
                Open Pipeline
              </p>
              <p className="mt-2 text-[24px] font-semibold leading-none tabular-nums text-[var(--text-primary)]">
                {formatCurrency(kpis.openPipelineValue, workspace.currencyCode)}
              </p>
            </div>
          )}
          {kpis.wonRevenue !== undefined && (
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
              <p className="text-[12px] font-medium text-[var(--text-secondary)]">
                Won Revenue
              </p>
              <p className="mt-2 text-[24px] font-semibold leading-none tabular-nums text-[var(--status-won)]">
                {formatCurrency(kpis.wonRevenue, workspace.currencyCode)}
              </p>
            </div>
          )}
          {kpis.winRatePct !== undefined && (
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
              <p className="text-[12px] font-medium text-[var(--text-secondary)]">
                Win Rate
              </p>
              <p className="mt-2 text-[26px] font-semibold leading-none tabular-nums text-[var(--text-primary)]">
                {kpis.winRatePct}%
              </p>
            </div>
          )}
          {kpis.overdueTasksCount !== undefined && (
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
              <p className="text-[12px] font-medium text-[var(--text-secondary)]">
                Overdue Tasks
              </p>
              <p className="mt-2 text-[26px] font-semibold leading-none tabular-nums text-[var(--status-lost)]">
                {kpis.overdueTasksCount}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {data?.pipelineOverview !== undefined && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-4">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Pipeline Overview
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {data.pipelineOverview.pipelineName} — deal value by stage
              </p>
            </div>
            {!isClient ? (
              <div className="h-[260px] animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-subtle)]" />
            ) : data.pipelineOverview.stages.length === 0 ? (
              <p className="py-16 text-center text-xs text-[var(--text-muted)]">
                No stages found for this pipeline.
              </p>
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.pipelineOverview.stages}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border)"
                    />
                    <XAxis
                      dataKey="stageName"
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    />
                    <YAxis
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val) =>
                        formatCurrency(Number(val ?? 0), workspace.currencyCode)
                      }
                    />
                    <Bar
                      dataKey="totalValue"
                      name="Value"
                      fill="var(--chart-1)"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        )}

        {hasLeadWidget && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Lead Distribution
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Breakdown by {leadGroupBy}
                </p>
              </div>
              <div className="flex rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
                {(['source', 'status'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setLeadGroupBy(mode)}
                    className={`rounded-[var(--radius-sm)] px-2.5 py-1 text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                      leadGroupBy === mode
                        ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
            {!isClient ? (
              <div className="h-[260px] animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-subtle)]" />
            ) : leadDonutData.length === 0 ? (
              <p className="py-16 text-center text-xs text-[var(--text-muted)]">
                No lead data in this date range.
              </p>
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={leadDonutData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={90}
                      paddingAngle={2}
                    >
                      {leadDonutData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={PIE_COLORS[idx % PIE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Open vs Won Trend */}
      {data?.monthlySales !== undefined && (
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Open vs Won Value Trend
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Monthly deal value ({workspace.timeZone})
            </p>
          </div>
          {!isClient ? (
            <div className="h-[260px] animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-subtle)]" />
          ) : data.monthlySales.length === 0 ? (
            <p className="py-16 text-center text-xs text-[var(--text-muted)]">
              No monthly deal trend data available.
            </p>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.monthlySales}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                  />
                  <XAxis
                    dataKey="month"
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                  />
                  <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val) =>
                      formatCurrency(Number(val ?? 0), workspace.currencyCode)
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="openValue"
                    name="Open Value"
                    stroke="var(--chart-1)"
                    fill="var(--chart-1)"
                    fillOpacity={0.15}
                  />
                  <Area
                    type="monotone"
                    dataKey="wonValue"
                    name="Won Revenue"
                    stroke="var(--status-won)"
                    fill="var(--status-won)"
                    fillOpacity={0.15}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* Employee Performance Widget (hidden when API omits it) */}
      {data?.employeePerformance !== undefined && (
        <EmployeePerformanceWidget
          items={data.employeePerformance}
          currencyCode={workspace.currencyCode}
        />
      )}

      {/* Bottom Row: Upcoming Tasks + Recent Activity */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {data?.upcomingTasks !== undefined && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[var(--text-muted)]" />
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Upcoming &amp; Overdue Tasks
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Due today or overdue
                  </p>
                </div>
              </div>
              <Link
                href="/tasks"
                className="text-xs font-medium text-[var(--accent)] hover:underline"
              >
                View all
              </Link>
            </div>

            {data.upcomingTasks.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[var(--text-muted)]">
                No upcoming or overdue tasks.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {data.upcomingTasks.map((task) => {
                  const id = task.id ?? task._id ?? task.taskTitle;
                  const statusLabel = fromBackendTaskStatus(task.status);
                  const isOverdue =
                    now != null && new Date(task.dueAt).getTime() < now;
                  return (
                    <div
                      key={id}
                      className="flex items-center justify-between gap-3 px-5 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                          {task.taskTitle}
                        </p>
                        <p className="text-[11px] tabular-nums text-[var(--text-muted)]">
                          Due {formatDateTime(task.dueAt, workspace.timeZone)}
                        </p>
                      </div>
                      <StatusDot
                        status={isOverdue ? 'Overdue' : statusLabel}
                        tone={isOverdue ? 'lost' : 'proposal'}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {data?.recentActivities !== undefined && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
            <div className="flex items-center gap-2 border-b border-[var(--border)] px-5 py-4">
              <History className="h-4 w-4 text-[var(--text-muted)]" />
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Recent Activity
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Latest histories and interactions
                </p>
              </div>
            </div>

            {data.recentActivities.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[var(--text-muted)]">
                No recent activity.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {data.recentActivities.map((entry, idx) => {
                  const { title, subtitle } = describeActivity(
                    entry.kind,
                    entry.item,
                    workspace.currencyCode,
                    workspace.timeZone
                  );
                  return (
                    <div
                      key={`${entry.kind}-${idx}-${entry.timestamp}`}
                      className="flex items-start justify-between gap-3 px-5 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-[12px] font-semibold text-[var(--text-primary)]">
                          {title}
                        </p>
                        {subtitle && (
                          <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                            {subtitle}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                        {formatRelativeTime(
                          entry.timestamp,
                          workspace.timeZone,
                          now
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* CAPA summary widgets (hidden without Capa.View) */}
      <DashboardCapaWidget />
    </div>
  );
}
