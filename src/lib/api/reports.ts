import { apiClient, PaginationMeta } from '@/lib/api/client';

export type ReportType =
  | 'leads'
  | 'customers'
  | 'sales'
  | 'employee-performance'
  | 'lead-conversion'
  | 'follow-ups';

export type ExportFormat = 'csv' | 'xlsx' | 'pdf';

export interface ReportFilterParams {
  page?: number;
  limit?: number;
  dateFrom?: string;
  dateTo?: string;
  employeeId?: string;
  leadSource?: string;
  leadStatus?: string;
  dealStageId?: string;
  service?: string;
}

export interface ReportEnvelope<TRow = Record<string, unknown>, TSummary = Record<string, unknown>> {
  type: ReportType;
  reportMeta: {
    dateFrom: string;
    dateTo: string;
    fromUtc?: string;
    toExclusiveUtc?: string;
    currencyCode: string;
  };
  summary: TSummary;
  rows: TRow[];
}

export interface SalesReportSummary {
  totalDeals: number;
  openPipelineValue: number;
  wonRevenue: number;
  weightedForecast: number;
  winRatePct: number;
  stageBreakdown: Array<{
    stageName: string;
    dealCount: number;
    totalValue: number;
    weightedValue: number;
  }>;
  lostReasons: Array<{
    reason: string;
    count: number;
    lostValue: number;
  }>;
  revenueTrend: Array<{
    month: string;
    openValue: number;
    wonValue: number;
  }>;
}

export interface LeadConversionRow {
  source: string;
  totalLeads: number;
  qualifiedCount: number;
  convertedCount: number;
  conversionPct: number;
  wonRevenue: number;
}

export interface LeadConversionSummary {
  totalLeads: number;
  convertedCount: number;
  conversionPct: number;
}

export interface EmployeePerformanceRow {
  employeeId: string;
  fullName: string;
  designation: string;
  department: string;
  leadsHandled: number;
  openDealsCount: number;
  openPipelineValue: number;
  wonDealsCount: number;
  wonRevenue: number;
  lostDealsCount: number;
  winRatePct: number;
  tasksCompleted: number;
  tasksOverdue: number;
  interactionsLogged: number;
}

export interface EmployeePerformanceSummary {
  totalEmployees: number;
  totalWonRevenue: number;
  totalOpenPipelineValue: number;
}

export interface FollowUpsSummary {
  totalTasks: number;
  overdueCount: number;
  completedCount: number;
  taskHealth: Array<{
    status: string;
    count: number;
  }>;
}

function buildQuery(params: ReportFilterParams = {}): string {
  const qs = new URLSearchParams();
  if (params.page !== undefined) qs.set('page', String(params.page));
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.dateFrom) qs.set('dateFrom', params.dateFrom);
  if (params.dateTo) qs.set('dateTo', params.dateTo);
  if (params.employeeId) qs.set('employeeId', params.employeeId);
  if (params.leadSource) qs.set('leadSource', params.leadSource);
  if (params.leadStatus) qs.set('leadStatus', params.leadStatus);
  if (params.dealStageId) qs.set('dealStageId', params.dealStageId);
  if (params.service) qs.set('service', params.service);
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export const reportsApi = {
  getReport: async <
    TRow = Record<string, unknown>,
    TSummary = Record<string, unknown>,
  >(
    type: ReportType,
    params: ReportFilterParams = {}
  ): Promise<{ data: ReportEnvelope<TRow, TSummary>; meta: PaginationMeta }> => {
    const { data, meta } = await apiClient.getWithMeta<
      ReportEnvelope<TRow, TSummary>
    >(`/api/reports/${type}${buildQuery(params)}`);

    return {
      data,
      meta: meta ?? {
        page: params.page ?? 1,
        limit: params.limit ?? 10,
        total: data.rows.length,
        totalPages: 1,
      },
    };
  },

  exportReport: async (
    type: ReportType,
    format: ExportFormat,
    params: Omit<ReportFilterParams, 'page' | 'limit'> = {}
  ): Promise<{ blob: Blob; filename: string }> => {
    const qs = new URLSearchParams();
    qs.set('format', format);
    if (params.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params.dateTo) qs.set('dateTo', params.dateTo);
    if (params.employeeId) qs.set('employeeId', params.employeeId);
    if (params.leadSource) qs.set('leadSource', params.leadSource);
    if (params.leadStatus) qs.set('leadStatus', params.leadStatus);
    if (params.dealStageId) qs.set('dealStageId', params.dealStageId);
    if (params.service) qs.set('service', params.service);

    const res = await fetch(`/api/reports/${type}/export?${qs.toString()}`, {
      method: 'GET',
      credentials: 'include',
    });

    if (!res.ok) {
      let message = `Export failed (${res.status})`;
      try {
        const json = (await res.json()) as {
          error?: { message?: string };
        };
        if (json?.error?.message) {
          message = json.error.message;
        }
      } catch {
        // Keep default message if body is not JSON
      }
      throw new Error(message);
    }

    const disposition = res.headers.get('Content-Disposition') ?? '';
    const match = /filename="?([^"]+)"?/i.exec(disposition);
    const filename = match?.[1] ?? `${type}-report.${format}`;
    const blob = await res.blob();
    return { blob, filename };
  },
};
