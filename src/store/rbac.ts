import { createSelector } from '@reduxjs/toolkit';
import {
  ActionPermission,
  AuthAccount,
  Employee,
  ModuleKey,
  ModulePermissionRule,
  ReportingHierarchy,
  SpecialAuthority,
  UserPermissions,
  VisibilityScope,
} from '@/types/crm';

export const ALL_MODULES: ModuleKey[] = [
  'Dashboard',
  'Leads',
  'Customers',
  'Deals',
  'Pipelines',
  'Tasks',
  'Employees',
  'Reports',
  'Notifications',
  'Settings',
];

export const VISIBILITY_SCOPE_ORDER: VisibilityScope[] = [
  'OwnRecords',
  'AssignedRecords',
  'DirectReports',
  'SubordinateHierarchy',
  'AllWorkspaceRecords',
];

export const VISIBILITY_SCOPE_LABELS: Record<VisibilityScope, string> = {
  OwnRecords: 'Own Records',
  AssignedRecords: 'Assigned Records',
  DirectReports: 'Direct Reports',
  SubordinateHierarchy: 'Subordinate Hierarchy',
  AllWorkspaceRecords: 'All Workspace',
};

/**
 * Builds a zero-inheritance UserPermissions record where all 10 modules have
 * `actions: []`, `scope: 'OwnRecords'`, and `specialAuthorities: []`.
 */
export function buildEmptyZeroInheritancePermissions(
  employeeId: string
): UserPermissions {
  const modulePermissions = ALL_MODULES.reduce(
    (acc, mod) => {
      acc[mod] = { actions: [], scope: 'OwnRecords' };
      return acc;
    },
    {} as Record<ModuleKey, ModulePermissionRule>
  );

  return {
    employeeId,
    isWorkspaceOwner: false,
    modulePermissions,
    specialAuthorities: [],
  };
}

/**
 * Checks whether assigning `candidateSupervisorId` as the manager of `employeeId`
 * would introduce a cycle in the reporting hierarchy (including self-reporting).
 */
export function wouldCreateHierarchyCycle(
  employeeId: string,
  candidateSupervisorId: string | undefined,
  hierarchy: ReportingHierarchy[]
): boolean {
  if (!candidateSupervisorId) return false;
  if (candidateSupervisorId === employeeId) return true;

  const supervisorByEmployee = new Map<string, string>();
  for (const edge of hierarchy) {
    if (edge.supervisorEmployeeId) {
      supervisorByEmployee.set(edge.employeeId, edge.supervisorEmployeeId);
    }
  }

  const visited = new Set<string>();
  let current: string | undefined = candidateSupervisorId;

  while (current) {
    if (current === employeeId) return true;
    if (visited.has(current)) break;
    visited.add(current);
    current = supervisorByEmployee.get(current);
  }

  return false;
}

/**
 * Checks whether a Pending AuthAccount's 48h activation window has expired.
 * Returns `false` when `nowMs` is `null` (SSR/prerender before client mount).
 */
export function isActivationExpired(
  account: AuthAccount | null | undefined,
  nowMs: number | null
): boolean {
  if (!account) return false;
  if (account.status !== 'Pending') return false;
  if (!account.activationExpiresAt) return false;
  if (nowMs === null) return false;

  const expiresMs = Date.parse(account.activationExpiresAt);
  if (Number.isNaN(expiresMs)) return false;

  return nowMs > expiresMs;
}

export function hasAction(
  permissions: UserPermissions,
  module: ModuleKey,
  action: ActionPermission
): boolean {
  return (
    permissions.modulePermissions[module]?.actions.includes(action) ?? false
  );
}

export function hasAuthority(
  permissions: UserPermissions,
  authority: SpecialAuthority
): boolean {
  return permissions.specialAuthorities.includes(authority);
}

export function getScope(
  permissions: UserPermissions,
  module: ModuleKey
): VisibilityScope {
  return permissions.modulePermissions[module]?.scope ?? 'OwnRecords';
}

export function getDirectReportIds(
  supervisorId: string,
  reportingHierarchy: ReportingHierarchy[],
  employees: Employee[]
): string[] {
  const directIds = new Set<string>();
  for (const edge of reportingHierarchy) {
    if (edge.supervisorEmployeeId === supervisorId) {
      directIds.add(edge.employeeId);
    }
  }
  for (const emp of employees) {
    if (emp.supervisorEmployeeId === supervisorId) {
      directIds.add(emp.id);
    }
  }
  return Array.from(directIds);
}

export function getSubordinateIds(
  supervisorId: string,
  reportingHierarchy: ReportingHierarchy[],
  employees: Employee[]
): string[] {
  const visited = new Set<string>();
  const queue = [
    ...getDirectReportIds(supervisorId, reportingHierarchy, employees),
  ];

  while (queue.length > 0) {
    const nextId = queue.shift()!;
    if (visited.has(nextId)) continue;
    visited.add(nextId);
    const children = getDirectReportIds(nextId, reportingHierarchy, employees);
    for (const childId of children) {
      if (!visited.has(childId)) {
        queue.push(childId);
      }
    }
  }

  return Array.from(visited);
}

export interface CanAccessRecordParams {
  permissions: UserPermissions;
  currentUserId: string;
  module: ModuleKey;
  ownerId?: string;
  assignedToId?: string;
  reportingHierarchy: ReportingHierarchy[];
  employees: Employee[];
}

export function canAccessRecord({
  permissions,
  currentUserId,
  module,
  ownerId,
  assignedToId,
  reportingHierarchy,
  employees,
}: CanAccessRecordParams): boolean {
  if (!hasAction(permissions, module, 'View')) return false;
  const scope = getScope(permissions, module);

  if (scope === 'AllWorkspaceRecords') return true;
  if (scope === 'OwnRecords') {
    return ownerId === currentUserId;
  }
  if (scope === 'AssignedRecords') {
    return ownerId === currentUserId || assignedToId === currentUserId;
  }
  if (scope === 'DirectReports') {
    const directReports = getDirectReportIds(
      currentUserId,
      reportingHierarchy,
      employees
    );
    return (
      ownerId === currentUserId ||
      assignedToId === currentUserId ||
      (ownerId ? directReports.includes(ownerId) : false) ||
      (assignedToId ? directReports.includes(assignedToId) : false)
    );
  }
  if (scope === 'SubordinateHierarchy') {
    const subordinates = getSubordinateIds(
      currentUserId,
      reportingHierarchy,
      employees
    );
    return (
      ownerId === currentUserId ||
      assignedToId === currentUserId ||
      (ownerId ? subordinates.includes(ownerId) : false) ||
      (assignedToId ? subordinates.includes(assignedToId) : false)
    );
  }
  return false;
}

// ==========================================
// REDUX STATE SELECTORS
// ==========================================

export interface RbacSliceRoot {
  auth: { activeEmployeeId: string; isAuthenticated: boolean };
  employees: {
    employees: Employee[];
    authAccounts: AuthAccount[];
    reportingHierarchy: ReportingHierarchy[];
  };
  permissions: {
    userPermissionsMap: Record<string, UserPermissions>;
  };
}

export function selectAvailableEmployees(state: RbacSliceRoot): Employee[] {
  return state.employees.employees.filter(
    (e) => !e.isArchived && e.accountStatus === 'Active'
  );
}

const EMPTY_EMPLOYEE: Employee = {
  id: '',
  workspaceId: '',
  fullName: '',
  email: '',
  accountStatus: 'Pending',
  isArchived: false,
  notificationPreferences: {
    leadAlerts: true,
    taskReminders: true,
    dealUpdates: true,
    systemAnnouncements: true,
    capaAlerts: true,
  },
  createdAt: '',
};

const emptyPermissionsCache = new Map<string, UserPermissions>();

function getCachedEmptyPermissions(employeeId: string): UserPermissions {
  const key = employeeId || '__anonymous__';
  const existing = emptyPermissionsCache.get(key);
  if (existing) return existing;
  const created = buildEmptyZeroInheritancePermissions(employeeId);
  emptyPermissionsCache.set(key, created);
  return created;
}

export const selectCurrentUser = createSelector(
  [
    (state: RbacSliceRoot) => state.employees.employees,
    (state: RbacSliceRoot) => state.auth.activeEmployeeId,
  ],
  (employees, activeEmployeeId): Employee =>
    employees.find((e) => e.id === activeEmployeeId) ??
    employees[0] ??
    EMPTY_EMPLOYEE
);

export const selectCurrentAuthAccount = createSelector(
  [selectCurrentUser, (state: RbacSliceRoot) => state.employees.authAccounts],
  (currentUser, authAccounts): AuthAccount | null => {
    if (!currentUser.id) return null;
    return authAccounts.find((a) => a.employeeId === currentUser.id) ?? null;
  }
);

export function selectEmployeePermissions(
  state: RbacSliceRoot,
  employeeId: string
): UserPermissions {
  return (
    state.permissions.userPermissionsMap[employeeId] ??
    getCachedEmptyPermissions(employeeId)
  );
}

export const selectCurrentPermissions = createSelector(
  [
    selectCurrentUser,
    (state: RbacSliceRoot) => state.permissions.userPermissionsMap,
  ],
  (currentUser, userPermissionsMap): UserPermissions =>
    userPermissionsMap[currentUser.id] ??
    getCachedEmptyPermissions(currentUser.id)
);

