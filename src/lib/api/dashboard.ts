import { apiClient } from '@/lib/api/client';
import { VisibilityScope } from '@/types/crm';
import { BackendTaskDto } from '@/lib/api/tasks';

export interface DashboardQueryParams {
  dateFrom?: string;
  dateTo?: string;
  viewScope?: VisibilityScope;
  pipelineId?: string;
  targetEmployeeId?: string;
}

export interface DashboardLeadStatusItem {
  status: string;
  count: number;
}

export interface DashboardLeadSourceItem {
  source: string;
  count: number;
}

export interface DashboardMonthlySalesItem {
  month: string;
  openValue: number;
  wonValue: number;
  openCount: number;
  wonCount: number;
}

export interface DashboardPipelineStageItem {
  stageId: string;
  stageName: string;
  count: number;
  totalValue: number;
}

export interface DashboardActivityItem {
  kind: 'lead_history' | 'company_history' | 'deal_history' | 'interaction';
  timestamp: string;
  item: Record<string, unknown>;
}

export interface DashboardEmployeePerformanceItem {
  employeeId: string;
  fullName: string;
  leadsAssigned: number;
  dealsWon: number;
  wonRevenue: number;
  openTasks: number;
  overdueTasks: number;
}

export interface DashboardResponse {
  meta?: {
    dateFrom: string;
    dateTo: string;
    fromUtc: string;
    toExclusiveUtc: string;
    viewScope: VisibilityScope;
    timeZone: string;
    currencyCode: string;
  };
  kpis: {
    totalLeads?: number;
    openPipelineValue?: number;
    wonRevenue?: number;
    winRatePct?: number | null;
    overdueTasksCount?: number;
  };
  leadStatusSummary?: DashboardLeadStatusItem[];
  leadSourceDistribution?: DashboardLeadSourceItem[];
  pipelineOverview?: {
    pipelineId: string;
    pipelineName: string;
    stages: DashboardPipelineStageItem[];
  };
  monthlySales?: DashboardMonthlySalesItem[];
  upcomingTasks?: BackendTaskDto[];
  recentActivities?: DashboardActivityItem[];
  employeePerformance?: DashboardEmployeePerformanceItem[];
}

export interface SearchResultItem {
  id: string;
  label: string;
  subLabel: string;
}

export interface GlobalSearchResponse {
  leads: SearchResultItem[];
  companies: SearchResultItem[];
  deals: SearchResultItem[];
  issues?: SearchResultItem[];
  capas?: SearchResultItem[];
}

export interface DashboardFilterOptionsResponse {
  defaultPipelineId: string;
  pipelines: Array<{ id: string; name: string }>;
  employees: Array<{ id: string; fullName: string }>;
}

export const dashboardApi = {
  getFilterOptions: (signal?: AbortSignal) =>
    apiClient.get<DashboardFilterOptionsResponse>(
      '/api/dashboard/filter-options',
      { signal }
    ),

  getDashboard: (params: DashboardQueryParams = {}, signal?: AbortSignal) => {
    const qs = new URLSearchParams();
    if (params.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params.dateTo) qs.set('dateTo', params.dateTo);
    if (params.viewScope) qs.set('viewScope', params.viewScope);
    if (params.pipelineId) qs.set('pipelineId', params.pipelineId);
    if (params.targetEmployeeId) {
      qs.set('targetEmployeeId', params.targetEmployeeId);
    }
    const query = qs.toString();
    return apiClient.get<DashboardResponse>(
      `/api/dashboard${query ? `?${query}` : ''}`,
      { signal }
    );
  },

  globalSearch: (q: string) =>
    apiClient.get<GlobalSearchResponse>(
      `/api/search?q=${encodeURIComponent(q)}`
    ),
};
