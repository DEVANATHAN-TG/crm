import {
  ActionPermission,
  AuthAccount,
  ModuleKey,
  ModulePermissionRule,
  ReportingHierarchy,
  UserPermissions,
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

export const ALL_PERMISSION_ACTIONS: ActionPermission[] = [
  'View',
  'Create',
  'Edit',
  'Delete',
  'Assign',
  'Export',
  'Configure',
  'Filter',
  'Log',
];

export const MODULE_APPLICABLE_ACTIONS: Record<ModuleKey, ActionPermission[]> = {
  Dashboard: ['View', 'Filter'],
  Leads: ['View', 'Create', 'Edit', 'Delete', 'Configure'],
  Customers: ['View', 'Create', 'Edit', 'Delete', 'Assign', 'Configure'],
  Deals: ['View', 'Create', 'Edit', 'Delete', 'Assign', 'Configure'],
  Pipelines: ['View', 'Create', 'Edit', 'Delete', 'Configure'],
  Tasks: ['View', 'Filter'],
  Employees: ['View', 'Create', 'Edit', 'Delete', 'Assign', 'Configure'],
  Reports: ['View', 'Export', 'Filter'],
  Notifications: ['View'],
  Settings: ['View', 'Log', 'Configure'],
};

/**
 * Strips any non-applicable actions from a UserPermissions object according to
 * `MODULE_APPLICABLE_ACTIONS`.
 */
export function sanitizeModulePermissions(
  perms: UserPermissions
): UserPermissions {
  const sanitizedModules = ALL_MODULES.reduce(
    (acc, mod) => {
      const existing = perms.modulePermissions[mod] ?? {
        actions: [],
        scope: 'OwnRecords',
      };
      const allowed = MODULE_APPLICABLE_ACTIONS[mod];
      acc[mod] = {
        actions: Array.from(
          new Set(existing.actions.filter((a) => allowed.includes(a)))
        ),
        scope: existing.scope ?? 'OwnRecords',
      };
      return acc;
    },
    {} as Record<ModuleKey, ModulePermissionRule>
  );

  return {
    ...perms,
    modulePermissions: sanitizedModules,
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

export function buildFullCustomPermissions(
  employeeId: string
): UserPermissions {
  const modulePermissions = ALL_MODULES.reduce(
    (acc, mod) => {
      acc[mod] = {
        actions: [...MODULE_APPLICABLE_ACTIONS[mod]],
        scope: 'AllWorkspaceRecords',
      };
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
