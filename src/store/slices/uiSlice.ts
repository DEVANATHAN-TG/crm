import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { ThemeMode } from '@/components/theme/types';

export type DashboardKpiKey =
  | 'totalLeads'
  | 'totalDeals'
  | 'totalTasks'
  | 'todayTasks'
  | 'totalMeetings'
  | 'todayMeetings';

export type DashboardSectionKey =
  | 'todayTasksTable'
  | 'allTasksTable'
  | 'todayFollowUpsTable'
  | 'meetingsTable'
  | 'dealsClosingTable'
  | 'currentDealsTable'
  | 'leadStatusSummary'
  | 'recentActivities'
  | 'leadConversion'
  | 'leadSourceChart'
  | 'totalRevenueChart'
  | 'monthlySalesChart'
  | 'salesPipelineOverview';

export interface DashboardViewConfig {
  kpis: DashboardKpiKey[];
  sections: DashboardSectionKey[];
}

export const DEFAULT_DASHBOARD_CONFIG: DashboardViewConfig = {
  kpis: ['totalLeads', 'totalDeals', 'todayTasks', 'todayMeetings'],
  sections: ['todayTasksTable', 'meetingsTable', 'dealsClosingTable'],
};

export interface SavedDashboardWidgetPreference {
  id: string;
  period?: '7d' | '30d' | '6m';
}

export interface UiState {
  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  dashboardConfigs: Record<string, DashboardViewConfig>;
  dashboardWidgets: Record<string, SavedDashboardWidgetPreference[]>;
  themePreferences: Record<string, ThemeMode>;
}

const initialState: UiState = {
  sidebarCollapsed: false,
  mobileSidebarOpen: false,
  dashboardConfigs: {},
  dashboardWidgets: {},
  themePreferences: {},
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    toggleSidebarCollapsed(state) {
      state.sidebarCollapsed = !state.sidebarCollapsed;
    },
    setSidebarCollapsed(state, action: PayloadAction<boolean>) {
      state.sidebarCollapsed = action.payload;
    },
    setMobileSidebarOpen(state, action: PayloadAction<boolean>) {
      state.mobileSidebarOpen = action.payload;
    },
    setEmployeeDashboardConfig(
      state,
      action: PayloadAction<{
        employeeId: string;
        config: DashboardViewConfig;
      }>
    ) {
      state.dashboardConfigs[action.payload.employeeId] = action.payload.config;
    },
    setEmployeeDashboardWidgets(
      state,
      action: PayloadAction<{
        employeeId: string;
        widgets: SavedDashboardWidgetPreference[];
      }>
    ) {
      state.dashboardWidgets[action.payload.employeeId] = action.payload.widgets;
    },
    setEmployeeThemePreference(
      state,
      action: PayloadAction<{
        employeeId: string;
        mode: ThemeMode;
      }>
    ) {
      state.themePreferences[action.payload.employeeId] = action.payload.mode;
    },
  },
});

export const {
  toggleSidebarCollapsed,
  setSidebarCollapsed,
  setMobileSidebarOpen,
  setEmployeeDashboardConfig,
  setEmployeeDashboardWidgets,
  setEmployeeThemePreference,
} = uiSlice.actions;

export default uiSlice.reducer;
