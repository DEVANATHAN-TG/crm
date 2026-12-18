import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  AuthAccount,
  Employee,
  NotificationPreferences,
  ReportingHierarchy,
} from '@/types/crm';
import {
  MOCK_AUTH_ACCOUNTS,
  MOCK_EMPLOYEES,
  MOCK_REPORTING_HIERARCHY,
  MOCK_WORKSPACE,
} from '@/lib/mock-data/core';

export type AuthAccountAction =
  | 'Activate'
  | 'Deactivate'
  | 'ResetFailedAttempts'
  | 'ResendInvite';

export interface InviteEmployeePayload {
  employee: Employee;
  authAccount: AuthAccount;
  hierarchyEdge?: ReportingHierarchy;
}

export interface UpdateEmployeeProfilePayload {
  employeeId: string;
  updates: Partial<
    Pick<Employee, 'fullName' | 'email' | 'phone' | 'department' | 'designation'>
  >;
}

export interface EmployeeState {
  employees: Employee[];
  authAccounts: AuthAccount[];
  reportingHierarchy: ReportingHierarchy[];
}

const ACTIVATION_TTL_MS = 48 * 60 * 60 * 1000;

let hierarchySeq = MOCK_REPORTING_HIERARCHY.length;

function nextHierarchyId(): string {
  hierarchySeq += 1;
  return `hier_${String(hierarchySeq).padStart(3, '0')}`;
}

const initialState: EmployeeState = {
  employees: MOCK_EMPLOYEES,
  authAccounts: MOCK_AUTH_ACCOUNTS,
  reportingHierarchy: MOCK_REPORTING_HIERARCHY,
};

const employeeSlice = createSlice({
  name: 'employees',
  initialState,
  reducers: {
    inviteEmployeeRecord(state, action: PayloadAction<InviteEmployeePayload>) {
      const { employee, authAccount, hierarchyEdge } = action.payload;
      state.employees.push(employee);
      state.authAccounts.push(authAccount);
      if (hierarchyEdge) {
        state.reportingHierarchy.push(hierarchyEdge);
      }
    },
    updateEmployeeProfile(
      state,
      action: PayloadAction<UpdateEmployeeProfilePayload>
    ) {
      const { employeeId, updates } = action.payload;
      const emp = state.employees.find((e) => e.id === employeeId);
      if (!emp) return;

      if (updates.fullName !== undefined && updates.fullName.trim()) {
        emp.fullName = updates.fullName.trim();
      }
      if (updates.email !== undefined && updates.email.trim()) {
        const normalized = updates.email.trim().toLowerCase();
        emp.email = normalized;
        const auth = state.authAccounts.find((a) => a.employeeId === employeeId);
        if (auth) auth.email = normalized;
      }
      if (updates.phone !== undefined) {
        emp.phone = updates.phone.trim() || undefined;
      }
      if (updates.department !== undefined) {
        emp.department = updates.department.trim() || undefined;
      }
      if (updates.designation !== undefined) {
        emp.designation = updates.designation.trim() || undefined;
      }
    },
    updateAuthAccount(
      state,
      action: PayloadAction<{
        employeeId: string;
        action: AuthAccountAction;
        nowIso?: string;
        nowMs?: number;
      }>
    ) {
      const { employeeId, action: accountAction } = action.payload;
      const account = state.authAccounts.find((a) => a.employeeId === employeeId);
      const employee = state.employees.find((e) => e.id === employeeId);
      if (!account) return;

      if (
        accountAction === 'Deactivate' &&
        employeeId === MOCK_WORKSPACE.ownerEmployeeId
      ) {
        return;
      }

      const nowMs = action.payload.nowMs ?? Date.now();
      const nowIso = action.payload.nowIso ?? new Date(nowMs).toISOString();

      if (accountAction === 'Activate') {
        account.status = 'Active';
        account.activationExpiresAt = undefined;
        account.failedLoginAttempts = 0;
        if (employee) employee.accountStatus = 'Active';
      } else if (accountAction === 'Deactivate') {
        account.status = 'Deactivated';
        if (employee) employee.accountStatus = 'Deactivated';
      } else if (accountAction === 'ResetFailedAttempts') {
        account.failedLoginAttempts = 0;
      } else if (accountAction === 'ResendInvite') {
        account.status = 'Pending';
        account.activationExpiresAt = new Date(
          nowMs + ACTIVATION_TTL_MS
        ).toISOString();
        account.createdAt = account.createdAt || nowIso;
        if (employee) employee.accountStatus = 'Pending';
      }
    },
    updateReportingManager(
      state,
      action: PayloadAction<{
        employeeId: string;
        newSupervisorId?: string;
        updatedBy: string;
        nowIso?: string;
      }>
    ) {
      const { employeeId, newSupervisorId, updatedBy, nowIso } = action.payload;
      const target = state.employees.find((e) => e.id === employeeId);
      if (!target) return;

      const normalizedSupervisorId = newSupervisorId?.trim() || undefined;
      target.supervisorEmployeeId = normalizedSupervisorId;

      state.reportingHierarchy = state.reportingHierarchy.filter(
        (edge) => edge.employeeId !== employeeId
      );
      if (normalizedSupervisorId) {
        state.reportingHierarchy.push({
          id: nextHierarchyId(),
          workspaceId: MOCK_WORKSPACE.id,
          employeeId,
          supervisorEmployeeId: normalizedSupervisorId,
          effectiveFrom: nowIso ?? new Date().toISOString(),
          updatedBy,
        });
      }
    },
    toggleArchiveEmployee(state, action: PayloadAction<string>) {
      const employeeId = action.payload;
      if (employeeId === MOCK_WORKSPACE.ownerEmployeeId) return;

      const target = state.employees.find((e) => e.id === employeeId);
      if (!target) return;

      const nextArchived = !target.isArchived;
      target.isArchived = nextArchived;
      if (nextArchived) {
        target.accountStatus = 'Deactivated';
        const auth = state.authAccounts.find((a) => a.employeeId === employeeId);
        if (auth) auth.status = 'Deactivated';
      }
    },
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
  },
});

export const {
  inviteEmployeeRecord,
  updateEmployeeProfile,
  updateAuthAccount,
  updateReportingManager,
  toggleArchiveEmployee,
  updateNotificationPreferences,
  upsertCurrentEmployee,
} = employeeSlice.actions;

export default employeeSlice.reducer;
