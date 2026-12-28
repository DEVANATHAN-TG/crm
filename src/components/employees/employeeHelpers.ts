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
  'Capa',
];

export const ALL_PERMISSION_ACTIONS: ActionPermission[] = [
  'View',
  'Create',
  'Edit',
  'Delete',
  'Assign',
  'Export',
  'Configure',
];

export const MODULE_APPLICABLE_ACTIONS: Record<ModuleKey, ActionPermission[]> = {
  Dashboard: ['View'],
  Leads: ['View', 'Create', 'Edit', 'Delete', 'Assign', 'Export'],
  Customers: ['View', 'Create', 'Edit', 'Delete', 'Assign', 'Export'],
  Deals: ['View', 'Create', 'Edit', 'Delete', 'Assign', 'Export'],
  Pipelines: ['View', 'Edit', 'Configure'],
  Tasks: ['View', 'Create', 'Edit', 'Delete', 'Assign'],
  Employees: ['View', 'Create', 'Edit', 'Delete'],
  Reports: ['View', 'Export'],
  Notifications: ['View'],
  Settings: ['View'],
  Capa: ['View', 'Create', 'Edit', 'Delete', 'Assign', 'Export', 'Configure'],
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

export type PermissionPresetName =
  | 'INSIDE_SALES'
  | 'SALES_MANAGER'
  | 'REVOKE_ALL';

export function buildPresetPermissions(
  employeeId: string,
  preset: PermissionPresetName
): UserPermissions {
  if (preset === 'REVOKE_ALL') {
    return buildEmptyZeroInheritancePermissions(employeeId);
  }

  if (preset === 'INSIDE_SALES') {
    return {
      employeeId,
      isWorkspaceOwner: false,
      modulePermissions: {
        Dashboard: { actions: ['View'], scope: 'OwnRecords' },
        Leads: { actions: ['View', 'Create', 'Edit'], scope: 'AssignedRecords' },
        Customers: { actions: ['View', 'Create', 'Edit'], scope: 'AssignedRecords' },
        Deals: { actions: ['View', 'Create', 'Edit'], scope: 'AssignedRecords' },
        Pipelines: { actions: ['View'], scope: 'AllWorkspaceRecords' },
        Tasks: { actions: ['View', 'Create', 'Edit'], scope: 'AssignedRecords' },
        Employees: { actions: ['View'], scope: 'OwnRecords' },
        Reports: { actions: ['View'], scope: 'OwnRecords' },
        Notifications: { actions: ['View'], scope: 'OwnRecords' },
        Settings: { actions: [], scope: 'OwnRecords' },
        Capa: { actions: [], scope: 'OwnRecords' },
      },
      specialAuthorities: [],
    };
  }

  return {
    employeeId,
    isWorkspaceOwner: false,
    modulePermissions: {
      Dashboard: { actions: ['View'], scope: 'SubordinateHierarchy' },
      Leads: {
        actions: ['View', 'Create', 'Edit', 'Delete', 'Assign', 'Export'],
        scope: 'SubordinateHierarchy',
      },
      Customers: {
        actions: ['View', 'Create', 'Edit', 'Delete', 'Assign', 'Export'],
        scope: 'SubordinateHierarchy',
      },
      Deals: {
        actions: ['View', 'Create', 'Edit', 'Delete', 'Assign', 'Export'],
        scope: 'SubordinateHierarchy',
      },
      Pipelines: { actions: ['View'], scope: 'AllWorkspaceRecords' },
      Tasks: {
        actions: ['View', 'Create', 'Edit', 'Delete', 'Assign'],
        scope: 'SubordinateHierarchy',
      },
      Employees: { actions: ['View'], scope: 'SubordinateHierarchy' },
      Reports: { actions: ['View', 'Export'], scope: 'SubordinateHierarchy' },
      Notifications: { actions: ['View'], scope: 'OwnRecords' },
      Settings: { actions: ['View'], scope: 'OwnRecords' },
      Capa: { actions: ['View', 'Create', 'Edit'], scope: 'AssignedRecords' },
    },
    specialAuthorities: ['Manage Reporting Hierarchy'],
  };
}
