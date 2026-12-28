'use client';

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppSelector } from '@/store/hooks';
import { hasAction, selectCurrentPermissions } from '@/store/rbac';
import { useEmployeeOptions } from '@/hooks/useEmployeeOptions';
import { usePipelines } from '@/hooks/usePipelines';
import { ApiError } from '@/lib/api/client';
import {
  EmployeePerformanceRow,
  EmployeePerformanceSummary,
  ExportFormat,
  FollowUpsSummary,
  LeadConversionRow,
  LeadConversionSummary,
  reportsApi,
  ReportType,
  SalesReportSummary,
} from '@/lib/api/reports';
import { useDateRangeFilter } from '@/hooks/useDateRangeFilter';
import { formatCurrency } from '@/lib/formatters';
import { LeadStatus } from '@/types/crm';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Button,
  Input,
  PopoverMenu,
  Table,
  TableColumn,
  useToast,
} from '@/components/ui';
import { EmptyState } from '@/components/shared/EmptyState';
import { ReportsCapaTab } from '@/components/capa/ReportsCapaTab';

type ReportTabKey = 'revenue' | 'funnel' | 'employees' | 'hygiene' | 'capa';

const TABS: Array<{ key: ReportTabKey; label: string; exportType: ReportType }> = [
  { key: 'revenue', label: 'Revenue & Pipeline', exportType: 'sales' },
  { key: 'funnel', label: 'Lead Funnel', exportType: 'lead-conversion' },
  {
    key: 'employees',
    label: 'Employee Performance',
    exportType: 'employee-performance',
  },
  { key: 'hygiene', label: 'Win/Loss & Hygiene', exportType: 'follow-ups' },
];

const LEAD_STATUSES: LeadStatus[] = [
  'New',
  'Contacted',
  'Qualified',
  'Proposal Sent',
  'Negotiation',
  'Won',
  'Lost',
];

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-md)',
  boxShadow: 'var(--shadow-popover)',
  color: 'var(--text-primary)',
  fontSize: '12px',
};

const emptySubscribe = () => () => { };

function ReportsPageContent() {
  const searchParams = useSearchParams();
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const { toast } = useToast();
  const workspace = useAppSelector((s) => s.workspace.workspace);
  const permissions = useAppSelector(selectCurrentPermissions);
  const canViewCapa = hasAction(permissions, 'Capa', 'View');
  const { employees } = useEmployeeOptions();
  const { pipelines } = usePipelines();

  const canViewReports = hasAction(permissions, 'Reports', 'View');
  const canExportReports = hasAction(permissions, 'Reports', 'Export');
  const currencyCode = workspace.currencyCode || 'INR';

  const initialTabParam = searchParams.get('tab');
  const resolvedInitialTab: ReportTabKey =
    initialTabParam === 'employee-performance' || initialTabParam === 'employees'
      ? 'employees'
      : initialTabParam === 'funnel' || initialTabParam === 'lead-conversion'
        ? 'funnel'
        : initialTabParam === 'hygiene' || initialTabParam === 'follow-ups'
          ? 'hygiene'
          : 'revenue';
  const [activeTab, setActiveTab] = useState<ReportTabKey>(resolvedInitialTab);
  const {
    draftFrom: dateFrom,
    draftTo: dateTo,
    appliedFrom: appliedDateFrom,
    appliedTo: appliedDateTo,
    validationError: dateRangeError,
    setFrom: setDateFrom,
    setTo: setDateTo,
    apply: applyDateRange,
    reset: resetDateRange,
  } = useDateRangeFilter(workspace.timeZone);
  const [employeeId, setEmployeeId] = useState('');
  const [leadSource, setLeadSource] = useState('');
  const [leadStatus, setLeadStatus] = useState('');
  const [dealStageId, setDealStageId] = useState('');
  const [service, setService] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(
    null
  );
  const [reloadTick, setReloadTick] = useState(0);

  // Per-tab API responses
  const [salesSummary, setSalesSummary] = useState<SalesReportSummary | null>(
    null
  );
  const [funnelSummary, setFunnelSummary] =
    useState<LeadConversionSummary | null>(null);
  const [funnelRows, setFunnelRows] = useState<LeadConversionRow[]>([]);
  const [leadsTotal, setLeadsTotal] = useState<number | null>(null);
  const [empSummary, setEmpSummary] =
    useState<EmployeePerformanceSummary | null>(null);
  const [empRows, setEmpRows] = useState<EmployeePerformanceRow[]>([]);
  const [followUpsSummary, setFollowUpsSummary] =
    useState<FollowUpsSummary | null>(null);

  const stageOptions = useMemo(
    () =>
      pipelines
        .filter((p) => p.isActive)
        .flatMap((p) =>
          p.stages.map((s) => ({
            id: s.id,
            label: `${p.pipelineName} — ${s.stageName}`,
          }))
        ),
    [pipelines]
  );

  const sharedFilters = useMemo(
    () => ({
      dateFrom: appliedDateFrom || undefined,
      dateTo: appliedDateTo || undefined,
      employeeId: employeeId || undefined,
      leadSource: leadSource || undefined,
      leadStatus: leadStatus || undefined,
      dealStageId: dealStageId || undefined,
      service: service.trim() || undefined,
    }),
    [appliedDateFrom, appliedDateTo, employeeId, leadSource, leadStatus, dealStageId, service]
  );

  useEffect(() => {
    if (!canViewReports || dateRangeError) return;
    let active = true;

    const handleErr = (err: unknown) => {
      if (!active) return;
      if (err instanceof ApiError && err.status === 403) {
        setIsForbidden(true);
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to load report data.');
      }
    };

    if (activeTab === 'revenue') {
      reportsApi
        .getReport<Record<string, unknown>, SalesReportSummary>('sales', {
          ...sharedFilters,
          limit: 50,
        })
        .then((res) => {
          if (!active) return;
          setSalesSummary(res.data.summary);
          setError(null);
          setIsForbidden(false);
        })
        .catch(handleErr)
        .finally(() => {
          if (active) setIsLoading(false);
        });
    } else if (activeTab === 'funnel') {
      Promise.all([
        reportsApi.getReport<LeadConversionRow, LeadConversionSummary>(
          'lead-conversion',
          { ...sharedFilters, limit: 100 }
        ),
        reportsApi.getReport<Record<string, unknown>, { totalLeads?: number }>(
          'leads',
          { ...sharedFilters, limit: 1 }
        ),
      ])
        .then(([convRes, leadsRes]) => {
          if (!active) return;
          setFunnelSummary(convRes.data.summary);
          setFunnelRows(convRes.data.rows);
          setLeadsTotal(
            typeof leadsRes.data.summary.totalLeads === 'number'
              ? leadsRes.data.summary.totalLeads
              : leadsRes.meta.total
          );
          setError(null);
          setIsForbidden(false);
        })
        .catch(handleErr)
        .finally(() => {
          if (active) setIsLoading(false);
        });
    } else if (activeTab === 'employees') {
      reportsApi
        .getReport<EmployeePerformanceRow, EmployeePerformanceSummary>(
          'employee-performance',
          { ...sharedFilters, limit: 100 }
        )
        .then((res) => {
          if (!active) return;
          setEmpSummary(res.data.summary);
          setEmpRows(res.data.rows);
          setError(null);
          setIsForbidden(false);
        })
        .catch(handleErr)
        .finally(() => {
          if (active) setIsLoading(false);
        });
    } else {
      Promise.all([
        reportsApi.getReport<Record<string, unknown>, SalesReportSummary>(
          'sales',
          { ...sharedFilters, limit: 1 }
        ),
        reportsApi.getReport<Record<string, unknown>, FollowUpsSummary>(
          'follow-ups',
          { ...sharedFilters, limit: 1 }
        ),
      ])
        .then(([salesRes, followRes]) => {
          if (!active) return;
          setSalesSummary(salesRes.data.summary);
          setFollowUpsSummary(followRes.data.summary);
          setError(null);
          setIsForbidden(false);
        })
        .catch(handleErr)
        .finally(() => {
          if (active) setIsLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [canViewReports, activeTab, sharedFilters, dateRangeError, reloadTick]);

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
    setEmployeeId('');
    setLeadSource('');
    setLeadStatus('');
    setDealStageId('');
    setService('');
    setIsLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  };

  const handleExport = async (format: ExportFormat) => {
    const tabMeta = TABS.find((t) => t.key === activeTab) ?? TABS[0];
    setExportingFormat(format);
    setError(null);
    try {
      const { blob, filename } = await reportsApi.exportReport(
        tabMeta.exportType,
        format,
        sharedFilters
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast({
        variant: 'success',
        title: 'Export downloaded',
        description: filename,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to export report.';
      setError(message);
      toast({
        variant: 'error',
        title: 'Export failed',
        description: message,
      });
    } finally {
      setExportingFormat(null);
    }
  };

  const employeeColumns: TableColumn<EmployeePerformanceRow>[] = useMemo(
    () => [
      {
        key: 'name',
        header: 'Employee',
        render: (row) => (
          <div>
            <p className="font-semibold text-[var(--text-primary)]">
              {row.fullName}
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              {[row.designation, row.department].filter(Boolean).join(' · ') ||
                '—'}
            </p>
          </div>
        ),
      },
      {
        key: 'leads',
        header: 'Leads',
        align: 'right',
        render: (row) => <span className="tabular-nums">{row.leadsHandled}</span>,
      },
      {
        key: 'openDeals',
        header: 'Open Pipeline',
        align: 'right',
        render: (row) => (
          <span className="tabular-nums">
            {row.openDealsCount} (
            {formatCurrency(row.openPipelineValue, currencyCode)})
          </span>
        ),
      },
      {
        key: 'won',
        header: 'Won Revenue',
        align: 'right',
        render: (row) => (
          <span className="font-semibold tabular-nums text-[var(--status-won)]">
            {formatCurrency(row.wonRevenue, currencyCode)} ({row.wonDealsCount})
          </span>
        ),
      },
      {
        key: 'winRate',
        header: 'Win Rate',
        align: 'right',
        render: (row) => <span className="tabular-nums">{row.winRatePct}%</span>,
      },
      {
        key: 'tasks',
        header: 'Tasks (Done / Overdue)',
        align: 'right',
        render: (row) => (
          <span className="tabular-nums">
            {row.tasksCompleted} /{' '}
            <span className="text-[var(--status-lost)]">
              {row.tasksOverdue}
            </span>
          </span>
        ),
      },
      {
        key: 'interactions',
        header: 'Interactions',
        align: 'right',
        render: (row) => (
          <span className="tabular-nums">{row.interactionsLogged}</span>
        ),
      },
    ],
    [currencyCode]
  );

  const funnelColumns: TableColumn<LeadConversionRow>[] = useMemo(
    () => [
      {
        key: 'source',
        header: 'Lead Source',
        render: (row) => (
          <span className="font-medium text-[var(--text-primary)]">
            {row.source}
          </span>
        ),
      },
      {
        key: 'total',
        header: 'Total Leads',
        align: 'right',
        render: (row) => <span className="tabular-nums">{row.totalLeads}</span>,
      },
      {
        key: 'qualified',
        header: 'Qualified',
        align: 'right',
        render: (row) => (
          <span className="tabular-nums">{row.qualifiedCount}</span>
        ),
      },
      {
        key: 'converted',
        header: 'Converted',
        align: 'right',
        render: (row) => (
          <span className="tabular-nums">{row.convertedCount}</span>
        ),
      },
      {
        key: 'rate',
        header: 'Conversion %',
        align: 'right',
        render: (row) => (
          <span className="font-semibold tabular-nums">
            {row.conversionPct}%
          </span>
        ),
      },
      {
        key: 'wonRevenue',
        header: 'Won Revenue',
        align: 'right',
        render: (row) => (
          <span className="tabular-nums text-[var(--status-won)]">
            {formatCurrency(row.wonRevenue, currencyCode)}
          </span>
        ),
      },
    ],
    [currencyCode]
  );

  if (!canViewReports || isForbidden) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-lost)]/10 text-[var(--status-lost)]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          Access Restricted
        </h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          You do not have permission to view Reports.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports & Analytics"
        subtitle={`Live reporting aggregations (${workspace.currencyCode}, ${workspace.timeZone}).`}
        secondarySlot={
          <div className="flex flex-wrap items-center gap-2">
            {canExportReports && (
              <PopoverMenu
                align="right"
                widthClassName="w-48"
                ariaLabel="Export format"
                items={[
                  {
                    id: 'csv',
                    label: 'CSV',
                    icon: <FileText className="h-4 w-4 text-[var(--text-muted)]" />,
                    disabled: exportingFormat !== null,
                  },
                  {
                    id: 'xlsx',
                    label: 'Excel',
                    icon: (
                      <FileSpreadsheet className="h-4 w-4 text-[var(--text-muted)]" />
                    ),
                    disabled: exportingFormat !== null,
                  },
                  {
                    id: 'pdf',
                    label: 'PDF',
                    icon: <FileText className="h-4 w-4 text-[var(--text-muted)]" />,
                    disabled: exportingFormat !== null,
                  },
                ]}
                onSelect={(item) => void handleExport(item.id as ExportFormat)}
                trigger={
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={exportingFormat !== null}
                    icon={<Download className="h-3.5 w-3.5" />}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {exportingFormat ? 'Exporting...' : 'Export'}
                      <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    </span>
                  </Button>
                }
              />
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={handleReset}
              icon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              Reset
            </Button>
          </div>
        }
        actionLabel="Refresh"
        actionIcon={<RefreshCw className="h-3.5 w-3.5" />}
        onAction={reload}
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border)] pb-2">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveTab(tab.key);
              setIsLoading(true);
              setError(null);
            }}
            className={`rounded-[var(--radius-sm)] px-3.5 py-2 text-[13px] font-medium transition-colors cursor-pointer ${activeTab === tab.key
              ? 'bg-[var(--accent-subtle)] text-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
              }`}
          >
            {tab.label}
          </button>
        ))}
        {canViewCapa && (
          <button
            type="button"
            onClick={() => setActiveTab('capa')}
            className={`rounded-[var(--radius-sm)] px-3.5 py-2 text-[13px] font-medium transition-colors cursor-pointer ${activeTab === 'capa'
              ? 'bg-[var(--accent-subtle)] text-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
              }`}
          >
            CR &amp; CAPA
          </button>
        )}
      </div>

      {activeTab === 'capa' && (
        <ReportsCapaTab
          dateFrom={dateFrom}
          dateTo={dateTo}
          isClient={isClient}
        />
      )}

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <div className="space-y-1">
          <label
            htmlFor="rep-from"
            className="block text-[11px] font-medium text-[var(--text-muted)]"
          >
            From
          </label>
          <input
            id="rep-from"
            name="dateFrom"
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              if (e.target.value <= dateTo) setIsLoading(true);
            }}
            onInput={(e) => {
              const val = e.currentTarget.value;
              setDateFrom(val);
              if (val <= dateTo) setIsLoading(true);
            }}
            className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px]"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="rep-to"
            className="block text-[11px] font-medium text-[var(--text-muted)]"
          >
            To
          </label>
          <input
            id="rep-to"
            name="dateTo"
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              if (dateFrom <= e.target.value) setIsLoading(true);
            }}
            onInput={(e) => {
              const val = e.currentTarget.value;
              setDateTo(val);
              if (dateFrom <= val) setIsLoading(true);
            }}
            className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px]"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="rep-emp"
            className="block text-[11px] font-medium text-[var(--text-muted)]"
          >
            Employee
          </label>
          <select
            id="rep-emp"
            name="employeeId"
            value={employeeId}
            onChange={(e) => {
              setEmployeeId(e.target.value);
              setIsLoading(true);
            }}
            className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px]"
          >
            <option value="">All Employees</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="rep-source"
            className="block text-[11px] font-medium text-[var(--text-muted)]"
          >
            Lead Source
          </label>
          <select
            id="rep-source"
            name="leadSource"
            value={leadSource}
            onChange={(e) => {
              setLeadSource(e.target.value);
              setIsLoading(true);
            }}
            className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px]"
          >
            <option value="">All Sources</option>
            {workspace.leadSources.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="rep-status"
            className="block text-[11px] font-medium text-[var(--text-muted)]"
          >
            Lead Status
          </label>
          <select
            id="rep-status"
            name="leadStatus"
            value={leadStatus}
            onChange={(e) => {
              setLeadStatus(e.target.value);
              setIsLoading(true);
            }}
            className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px]"
          >
            <option value="">All Statuses</option>
            {LEAD_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="rep-stage"
            className="block text-[11px] font-medium text-[var(--text-muted)]"
          >
            Deal Stage
          </label>
          <select
            id="rep-stage"
            name="dealStageId"
            value={dealStageId}
            onChange={(e) => {
              setDealStageId(e.target.value);
              setIsLoading(true);
            }}
            className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px]"
          >
            <option value="">All Stages</option>
            {stageOptions.map((st) => (
              <option key={st.id} value={st.id}>
                {st.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="rep-service"
            className="block text-[11px] font-medium text-[var(--text-muted)]"
          >
            Service
          </label>
          <Input
            id="rep-service"
            value={service}
            onChange={(e) => {
              setService(e.target.value);
              setIsLoading(true);
            }}
            placeholder="Filter service..."
          />
        </div>
      </div>

      {(dateRangeError || error) && (
        <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-4 py-3 text-[13px] text-[var(--status-lost)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{dateRangeError || error}</span>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-24 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)]"
              />
            ))}
          </div>
          <div className="h-72 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)]" />
        </div>
      ) : (
        <>
          {/* TAB 1: REVENUE & PIPELINE */}
          {activeTab === 'revenue' && salesSummary && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">
                    Total Deals
                  </p>
                  <p className="mt-1.5 text-[24px] font-semibold tabular-nums">
                    {salesSummary.totalDeals}
                  </p>
                </div>
                <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">
                    Open Pipeline
                  </p>
                  <p className="mt-1.5 text-[22px] font-semibold tabular-nums">
                    {formatCurrency(
                      salesSummary.openPipelineValue,
                      currencyCode
                    )}
                  </p>
                </div>
                <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">
                    Weighted Forecast
                  </p>
                  <p className="mt-1.5 text-[22px] font-semibold tabular-nums">
                    {formatCurrency(salesSummary.weightedForecast, currencyCode)}
                  </p>
                </div>
                <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">
                    Won Revenue
                  </p>
                  <p className="mt-1.5 text-[22px] font-semibold tabular-nums text-[var(--status-won)]">
                    {formatCurrency(salesSummary.wonRevenue, currencyCode)}
                  </p>
                </div>
                <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">
                    Win Rate
                  </p>
                  <p className="mt-1.5 text-[24px] font-semibold tabular-nums">
                    {salesSummary.winRatePct}%
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
                  <h2 className="mb-3 text-sm font-semibold">
                    Stage Breakdown (Total vs Weighted)
                  </h2>
                  {!isClient ? (
                    <div className="h-[260px] animate-pulse rounded bg-[var(--surface-subtle)]" />
                  ) : salesSummary.stageBreakdown.length === 0 ? (
                    <EmptyState
                      title="No stage data"
                      description="No deals match the current filters."
                    />
                  ) : (
                    <div className="h-[260px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={salesSummary.stageBreakdown}>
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
                              formatCurrency(Number(val ?? 0), currencyCode)
                            }
                          />
                          <Legend wrapperStyle={{ fontSize: '12px' }} />
                          <Bar
                            dataKey="totalValue"
                            name="Total Value"
                            fill="var(--chart-1)"
                            radius={[4, 4, 0, 0]}
                          />
                          <Bar
                            dataKey="weightedValue"
                            name="Weighted Forecast"
                            fill="var(--chart-2)"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
                  <h2 className="mb-3 text-sm font-semibold">Revenue Trend</h2>
                  {!isClient ? (
                    <div className="h-[260px] animate-pulse rounded bg-[var(--surface-subtle)]" />
                  ) : salesSummary.revenueTrend.length === 0 ? (
                    <EmptyState
                      title="No trend data"
                      description="No deals match the selected date range."
                    />
                  ) : (
                    <div className="h-[260px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={salesSummary.revenueTrend}>
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="var(--border)"
                          />
                          <XAxis
                            dataKey="month"
                            tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                          />
                          <YAxis
                            tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                          />
                          <Tooltip
                            contentStyle={TOOLTIP_STYLE}
                            formatter={(val) =>
                              formatCurrency(Number(val ?? 0), currencyCode)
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
              </div>
            </div>
          )}

          {/* TAB 2: LEAD FUNNEL */}
          {activeTab === 'funnel' && funnelSummary && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">
                    Total Leads
                  </p>
                  <p className="mt-1.5 text-[24px] font-semibold tabular-nums">
                    {leadsTotal ?? funnelSummary.totalLeads}
                  </p>
                </div>
                <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">
                    Converted Leads
                  </p>
                  <p className="mt-1.5 text-[24px] font-semibold tabular-nums text-[var(--status-won)]">
                    {funnelSummary.convertedCount}
                  </p>
                </div>
                <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">
                    Conversion Rate
                  </p>
                  <p className="mt-1.5 text-[24px] font-semibold tabular-nums">
                    {funnelSummary.conversionPct}%
                  </p>
                </div>
              </div>

              {funnelRows.length === 0 ? (
                <EmptyState
                  title="No lead source data"
                  description="No leads match the selected filters."
                />
              ) : (
                <Table
                  columns={funnelColumns}
                  data={funnelRows}
                  rowKey={(r) => r.source}
                />
              )}
            </div>
          )}

          {/* TAB 3: EMPLOYEE PERFORMANCE */}
          {activeTab === 'employees' && empSummary && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">
                    Employees
                  </p>
                  <p className="mt-1.5 text-[24px] font-semibold tabular-nums">
                    {empSummary.totalEmployees}
                  </p>
                </div>
                <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">
                    Total Open Pipeline
                  </p>
                  <p className="mt-1.5 text-[22px] font-semibold tabular-nums">
                    {formatCurrency(
                      empSummary.totalOpenPipelineValue,
                      currencyCode
                    )}
                  </p>
                </div>
                <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">
                    Total Won Revenue
                  </p>
                  <p className="mt-1.5 text-[22px] font-semibold tabular-nums text-[var(--status-won)]">
                    {formatCurrency(empSummary.totalWonRevenue, currencyCode)}
                  </p>
                </div>
              </div>

              {empRows.length === 0 ? (
                <EmptyState
                  title="No employee data"
                  description="No employees match the current scope and filters."
                />
              ) : (
                <Table
                  columns={employeeColumns}
                  data={empRows}
                  rowKey={(r) => r.employeeId}
                />
              )}
            </div>
          )}

          {/* TAB 4: WIN/LOSS & HYGIENE */}
          {activeTab === 'hygiene' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
                <h2 className="mb-3 text-sm font-semibold">Lost Reasons</h2>
                {!salesSummary || salesSummary.lostReasons.length === 0 ? (
                  <EmptyState
                    title="No lost deals"
                    description="No lost deal reasons recorded in this range."
                  />
                ) : (
                  <div className="divide-y divide-[var(--border)]">
                    {salesSummary.lostReasons.map((item) => (
                      <div
                        key={item.reason}
                        className="flex items-center justify-between py-2.5 text-[13px]"
                      >
                        <span className="font-medium text-[var(--text-primary)]">
                          {item.reason}
                        </span>
                        <span className="tabular-nums text-[var(--text-secondary)]">
                          {item.count} deals ·{' '}
                          {formatCurrency(item.lostValue, currencyCode)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-5">
                <h2 className="mb-3 text-sm font-semibold">Task Health</h2>
                {!followUpsSummary ? (
                  <EmptyState
                    title="No task data"
                    description="Task health data unavailable."
                  />
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-3 text-center">
                      <div className="rounded bg-[var(--surface-subtle)] p-3">
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Total
                        </p>
                        <p className="text-[18px] font-semibold tabular-nums">
                          {followUpsSummary.totalTasks}
                        </p>
                      </div>
                      <div className="rounded bg-[var(--status-lost)]/10 p-3">
                        <p className="text-[11px] text-[var(--status-lost)]">
                          Overdue
                        </p>
                        <p className="text-[18px] font-semibold tabular-nums text-[var(--status-lost)]">
                          {followUpsSummary.overdueCount}
                        </p>
                      </div>
                      <div className="rounded bg-[var(--status-won)]/10 p-3">
                        <p className="text-[11px] text-[var(--status-won)]">
                          Completed
                        </p>
                        <p className="text-[18px] font-semibold tabular-nums text-[var(--status-won)]">
                          {followUpsSummary.completedCount}
                        </p>
                      </div>
                    </div>

                    <div className="divide-y divide-[var(--border)]">
                      {followUpsSummary.taskHealth.map((row) => (
                        <div
                          key={row.status}
                          className="flex items-center justify-between py-2 text-[13px]"
                        >
                          <span className="text-[var(--text-secondary)]">
                            {row.status}
                          </span>
                          <span className="font-semibold tabular-nums">
                            {row.count}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-[var(--text-secondary)]">
          Loading reports...
        </div>
      }
    >
      <ReportsPageContent />
    </Suspense>
  );
}
