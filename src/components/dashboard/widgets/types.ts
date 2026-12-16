import type {
  Deal,
  Employee,
  Lead,
  Pipeline,
  ReportingHierarchy,
  TaskItem,
  UserPermissions,
} from '@/types/crm';

export const ENABLE_DASHBOARD_WIDGETS = true;

export type DashboardWidgetCategory = 'number' | 'graph';

export type WidgetPeriod = '7d' | '30d' | '6m';

export type DashboardWidgetId =
  | 'totalLeads'
  | 'totalIncome'
  | 'activeEmployees'
  | 'openPipelineValue'
  | 'conversionRate'
  | 'overdueTasks'
  | 'leadsByStatus'
  | 'leadsBySource'
  | 'revenueTrend'
  | 'dealsByStage'
  | 'employeePerformance'
  | 'tasksCompletedVsOverdue';

export type WidgetChartType =
  | 'number'
  | 'donut'
  | 'bar'
  | 'line'
  | 'horizontalBar'
  | 'stackedBar';

export interface SavedDashboardWidget {
  id: DashboardWidgetId;
  period?: WidgetPeriod;
}

export interface WidgetDataContext {
  currentUserId: string;
  permissions: UserPermissions;
  employees: Employee[];
  reportingHierarchy: ReportingHierarchy[];
  leads: Lead[];
  deals: Deal[];
  tasks: TaskItem[];
  pipelines: Pipeline[];
  currencyCode: string;
  nowMs: number | null;
}

export interface NumberWidgetData {
  value: string;
  label: string;
  comparison?: string | null;
  comparisonPositive?: boolean | null;
  isEmpty?: boolean;
}

export interface ChartDataPoint {
  name: string;
  value?: number;
  secondaryValue?: number;
  [key: string]: string | number | undefined;
}

export interface GraphWidgetData {
  points: ChartDataPoint[];
  valueFormat?: 'number' | 'currency';
  seriesLabels?: {
    primary: string;
    secondary?: string;
  };
}

export interface DashboardWidgetDefinition {
  id: DashboardWidgetId;
  title: string;
  description: string;
  category: DashboardWidgetCategory;
  chartType: WidgetChartType;
  defaultPeriod?: WidgetPeriod;
  canAccess: (permissions: UserPermissions) => boolean;
  computeNumber?: (ctx: WidgetDataContext) => NumberWidgetData;
  computeGraph?: (ctx: WidgetDataContext, period: WidgetPeriod) => GraphWidgetData;
}
