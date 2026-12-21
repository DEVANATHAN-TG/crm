import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  AuthAccount,
  Employee,
  NotificationPreferences,
  ReportingHierarchy,
} from '@/types/crm';

export interface EmployeeState {
  employees: Employee[];
  authAccounts: AuthAccount[];
  reportingHierarchy: ReportingHierarchy[];
}

const initialState: EmployeeState = {
  employees: [],
  authAccounts: [],
  reportingHierarchy: [],
};

const employeeSlice = createSlice({
  name: 'employees',
  initialState,
  reducers: {
    updateNotificationPreferences(
      state,
      action: PayloadAction<{
        employeeId: string;
        prefs: NotificationPreferences;
      }>
    ) {
      const { employeeId, prefs } = action.payload;
      const emp = state.employees.find((e) => e.id === employeeId);
      if (emp) {
        emp.notificationPreferences = { ...prefs };
      }
    },
    upsertCurrentEmployee(state, action: PayloadAction<Employee>) {
      const incoming = action.payload;
      const idx = state.employees.findIndex((e) => e.id === incoming.id);
      if (idx >= 0) {
        state.employees[idx] = incoming;
      } else {
        state.employees.unshift(incoming);
      }

      const authIdx = state.authAccounts.findIndex(
        (a) => a.employeeId === incoming.id
      );
      if (authIdx < 0) {
        state.authAccounts.unshift({
          id: `auth_${incoming.id}`,
          workspaceId: incoming.workspaceId,
          employeeId: incoming.id,
          email: incoming.email,
          status: 'Active',
          failedLoginAttempts: 0,
          createdAt: incoming.createdAt,
        });
      }
    },
    clearEmployees(state) {
      state.employees = [];
      state.authAccounts = [];
      state.reportingHierarchy = [];
    },
  },
});

export const {
  updateNotificationPreferences,
  upsertCurrentEmployee,
  clearEmployees,
} = employeeSlice.actions;

export default employeeSlice.reducer;
