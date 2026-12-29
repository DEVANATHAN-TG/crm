'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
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
  hasAction,
  selectCurrentPermissions,
} from '@/store/rbac';
import { ApiError } from '@/lib/api/client';
import {
  dashboardApi,
  DashboardFilterOptionsResponse,
  DashboardResponse,
} from '@/lib/api/dashboard';
import {
  formatDateRangeLabel,
  getWorkspaceTodayString,
} from '@/lib/dateRange';
import {
  DashboardFilterButton,
  DashboardFilterPanel,
  DashboardFilterValues,
} from '@/components/dashboard/DashboardFilterMenu';
import { formatChangeSummary } from '@/lib/auditSummary';
import { fromBackendTaskStatus } from '@/lib/api/tasks';
import {
  formatCurrency,
  formatDateTime,
  formatRelativeTime,
} from '@/lib/formatters';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusDot } from '@/components/ui';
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
  const permissions = useAppSelector(selectCurrentPermissions);
  const canViewDashboard = hasAction(permissions, 'Dashboard', 'View');

  const todayStr = useMemo(
    () => getWorkspaceTodayString(workspace.timeZone),
    [workspace.timeZone]
  );

  const [now, setNow] = useState<number | null>(null);
  const [filterOptions, setFilterOptions] =
    useState<DashboardFilterOptionsResponse>({
      defaultPipelineId: '',
      pipelines: [],
      employees: [],
    });
  const [appliedFilters, setAppliedFilters] = useState<DashboardFilterValues>({
    dateFrom: todayStr,
    dateTo: todayStr,
    pipelineId: '',
    targetEmployeeId: '',
  });
  const [leadGroupBy, setLeadGroupBy] = useState<'source' | 'status'>('source');
  const [filterOpen, setFilterOpen] = useState(false);
  const filterBtnRef = useRef<HTMLButtonElement>(null);

  const [data, setData] = useState<DashboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const id = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);

  // Load scoped filter options once (active pipelines + in-scope employees)
  useEffect(() => {
    if (!isAuthenticated || !canViewDashboard) return;
    const controller = new AbortController();
    dashboardApi
      .getFilterOptions(controller.signal)
      .then((opts) => {
        if (controller.signal.aborted) return;
        setFilterOptions(opts);
        setAppliedFilters((prev) => ({
          ...prev,
          pipelineId: prev.pipelineId || opts.defaultPipelineId,
        }));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [isAuthenticated, canViewDashboard]);

  const effectivePipelineId =
    appliedFilters.pipelineId || filterOptions.defaultPipelineId;

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (
      appliedFilters.dateFrom !== todayStr ||
      appliedFilters.dateTo !== todayStr
    ) {
      count += 1;
    }
    if (
      effectivePipelineId &&
      filterOptions.defaultPipelineId &&
      effectivePipelineId !== filterOptions.defaultPipelineId
    ) {
      count += 1;
    }
    if (appliedFilters.targetEmployeeId) {
      count += 1;
    }
    return count;
  }, [appliedFilters, todayStr, effectivePipelineId, filterOptions.defaultPipelineId]);

  const summaryLine = useMemo(() => {
    const rangeLabel = formatDateRangeLabel(
      appliedFilters.dateFrom,
      appliedFilters.dateTo,
      workspace.timeZone
    );
    const pipeName =
      filterOptions.pipelines.find((p) => p.id === effectivePipelineId)?.name ??
      'Default pipeline';
    const empName = appliedFilters.targetEmployeeId
      ? (filterOptions.employees.find(
          (e) => e.id === appliedFilters.targetEmployeeId
        )?.fullName ?? 'Selected employee')
      : 'All employees';
    return `Showing: ${rangeLabel} · ${pipeName} · ${empName}`;
  }, [appliedFilters, workspace.timeZone, filterOptions, effectivePipelineId]);

  useEffect(() => {
    if (!isAuthenticated || !canViewDashboard) return;
    const controller = new AbortController();

    dashboardApi
      .getDashboard(
        {
          dateFrom: appliedFilters.dateFrom || undefined,
          dateTo: appliedFilters.dateTo || undefined,
          pipelineId: effectivePipelineId || undefined,
          targetEmployeeId: appliedFilters.targetEmployeeId || undefined,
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
    appliedFilters.dateFrom,
    appliedFilters.dateTo,
    appliedFilters.targetEmployeeId,
    effectivePipelineId,
    reloadTick,
  ]);

  const reload = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  const handleApplyFilters = useCallback((next: DashboardFilterValues) => {
    setAppliedFilters(next);
    setError(null);
    setIsLoading(true);
  }, []);

  if (!canViewDashboard) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-lost)]/10 text-[var(--status-lost)]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          Access Restricted
        </h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          You do not have permission to view the dashboard.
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
      <div className="space-y-1">
        <PageHeader
          title="Dashboard"
          subtitle={`Live overview for ${workspace.companyName} (${workspace.timeZone}).`}
          secondarySlot={
            <DashboardFilterButton
              open={filterOpen}
              activeFilterCount={activeFilterCount}
              buttonRef={filterBtnRef}
              onToggle={() => setFilterOpen((prev) => !prev)}
            />
          }
          actionLabel="Refresh"
          actionIcon={<RefreshCw className="h-3.5 w-3.5" />}
          onAction={reload}
        />
        <p className="text-xs text-[var(--text-muted)]">{summaryLine}</p>
      </div>

      {/* Inline collapsible vertical filter panel (no floating overlay) */}
      <DashboardFilterPanel
        open={filterOpen}
        timeZone={workspace.timeZone}
        applied={{
          ...appliedFilters,
          pipelineId: effectivePipelineId,
        }}
        defaultPipelineId={filterOptions.defaultPipelineId}
        pipelines={filterOptions.pipelines}
        employees={filterOptions.employees}
        inlineError={error}
        onApply={handleApplyFilters}
        onClose={() => {
          setFilterOpen(false);
          filterBtnRef.current?.focus();
        }}
      />

      {error && (
        <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-[13px] text-[var(--status-lost)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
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
              <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                Created in range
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
              <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                As of now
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
              <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                Closed in range
              </p>
            </div>
          )}
          {kpis.winRatePct !== undefined && (
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
              <p className="text-[12px] font-medium text-[var(--text-secondary)]">
                Win Rate
              </p>
              <p className="mt-2 text-[26px] font-semibold leading-none tabular-nums text-[var(--text-primary)]">
                {kpis.winRatePct === null ? '-' : `${kpis.winRatePct}%`}
              </p>
              <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                Won / closed in range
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
              <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                As of now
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
              Last 6 months ({workspace.timeZone})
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
                    Due in selected period (open first)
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
                No activity for the selected period.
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
