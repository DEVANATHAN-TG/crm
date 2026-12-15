import { createSlice, PayloadAction } from '@reduxjs/toolkit';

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

export interface UiState {
  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  dashboardConfigs: Record<string, DashboardViewConfig>;
}

const initialState: UiState = {
  sidebarCollapsed: false,
  mobileSidebarOpen: false,
  dashboardConfigs: {},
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
  },
});

export const {
  toggleSidebarCollapsed,
  setSidebarCollapsed,
  setMobileSidebarOpen,
  setEmployeeDashboardConfig,
} = uiSlice.actions;

export default uiSlice.reducer;
