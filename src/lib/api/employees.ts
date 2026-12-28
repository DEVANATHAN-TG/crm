import { apiClient, PaginationMeta } from '@/lib/api/client';
import {
  AuthAccount,
  Employee,
  ModuleKey,
  ModulePermissionRule,
  ReportingHierarchy,
  SpecialAuthority,
  UserPermissions,
} from '@/types/crm';

export interface EmployeeListItemDto {
  id: string;
  workspaceId: string;
  fullName: string;
  email: string;
  phone?: string;
  department?: string;
  designation?: string;
  isWorkspaceOwner: boolean;
  isArchived: boolean;
  notificationPreferences: {
    leadAlerts: boolean;
    taskReminders: boolean;
    dealUpdates: boolean;
    systemAnnouncements: boolean;
    capaAlerts: boolean;
  };
  version: number;
  createdAt: string;
  updatedAt: string;
  accountStatus: 'Pending' | 'Active' | 'Deactivated' | null;
  lastLoginAt?: string | null;
  supervisorEmployeeId: string | null;
  inviteExpired: boolean;
}

export interface EmployeeDetailDto {
  employee: Omit<EmployeeListItemDto, 'accountStatus' | 'supervisorEmployeeId' | 'inviteExpired'>;
  authAccount: {
    accountStatus: 'Pending' | 'Active' | 'Deactivated' | null;
    lastLoginAt: string | null;
    activationExpiresAt: string | null;
    inviteExpired: boolean;
    failedLoginAttempts: number;
    lockedUntil: string | null;
  } | null;
  supervisorEmployeeId: string | null;
  permissions?: UserPermissions;
}

export interface HierarchyNodeDto {
  employee: Omit<EmployeeListItemDto, 'accountStatus' | 'supervisorEmployeeId' | 'inviteExpired'>;
  supervisorEmployeeId: string | null;
  children: HierarchyNodeDto[];
}

export interface ListEmployeesParams {
  page?: number;
  limit?: number;
  search?: string;
  department?: string;
  isArchived?: boolean;
  accountStatus?: 'Pending' | 'Active' | 'Deactivated';
}

export interface EmployeeRecordWithVersion {
  employee: Employee;
  authAccount: AuthAccount | null;
  supervisorEmployeeId: string | null;
  isWorkspaceOwner: boolean;
  version: number;
}

export function mapListItemToFrontend(dto: EmployeeListItemDto): EmployeeRecordWithVersion {
  const status = dto.accountStatus ?? 'Pending';
  const employee: Employee = {
    id: dto.id,
    workspaceId: dto.workspaceId,
    fullName: dto.fullName,
    email: dto.email,
    phone: dto.phone,
    department: dto.department,
    designation: dto.designation,
    accountStatus: status,
    supervisorEmployeeId: dto.supervisorEmployeeId ?? undefined,
    isArchived: dto.isArchived,
    notificationPreferences: dto.notificationPreferences,
    createdAt: dto.createdAt,
  };

  const authAccount: AuthAccount | null = dto.accountStatus
    ? {
        id: `auth_${dto.id}`,
        workspaceId: dto.workspaceId,
        employeeId: dto.id,
        email: dto.email,
        status: dto.accountStatus,
        lastLoginAt: dto.lastLoginAt ?? undefined,
        failedLoginAttempts: 0,
        activationExpiresAt: dto.inviteExpired ? new Date(0).toISOString() : undefined,
        createdAt: dto.createdAt,
      }
    : null;

  return {
    employee,
    authAccount,
    supervisorEmployeeId: dto.supervisorEmployeeId,
    isWorkspaceOwner: dto.isWorkspaceOwner,
    version: dto.version,
  };
}

export function mapDetailToFrontend(dto: EmployeeDetailDto): {
  employee: Employee;
  authAccount: AuthAccount | null;
  supervisorEmployeeId: string | null;
  isWorkspaceOwner: boolean;
  version: number;
  permissions?: UserPermissions;
} {
  const status = dto.authAccount?.accountStatus ?? 'Pending';
  const employee: Employee = {
    id: dto.employee.id,
    workspaceId: dto.employee.workspaceId,
    fullName: dto.employee.fullName,
    email: dto.employee.email,
    phone: dto.employee.phone,
    department: dto.employee.department,
    designation: dto.employee.designation,
    accountStatus: status,
    supervisorEmployeeId: dto.supervisorEmployeeId ?? undefined,
    isArchived: dto.employee.isArchived,
    notificationPreferences: dto.employee.notificationPreferences,
    createdAt: dto.employee.createdAt,
  };

  const authAccount: AuthAccount | null =
    dto.authAccount && dto.authAccount.accountStatus
      ? {
          id: `auth_${dto.employee.id}`,
          workspaceId: dto.employee.workspaceId,
          employeeId: dto.employee.id,
          email: dto.employee.email,
          status: dto.authAccount.accountStatus,
          lastLoginAt: dto.authAccount.lastLoginAt ?? undefined,
          activationExpiresAt: dto.authAccount.activationExpiresAt ?? undefined,
          failedLoginAttempts: dto.authAccount.failedLoginAttempts,
          createdAt: dto.employee.createdAt,
        }
      : null;

  return {
    employee,
    authAccount,
    supervisorEmployeeId: dto.supervisorEmployeeId,
    isWorkspaceOwner: dto.employee.isWorkspaceOwner,
    version: dto.employee.version,
    permissions: dto.permissions,
  };
}

export function flattenHierarchyNodes(nodes: HierarchyNodeDto[]): {
  employees: Employee[];
  reportingHierarchy: ReportingHierarchy[];
} {
  const employees: Employee[] = [];
  const reportingHierarchy: ReportingHierarchy[] = [];

  const visit = (node: HierarchyNodeDto) => {
    employees.push({
      id: node.employee.id,
      workspaceId: node.employee.workspaceId,
      fullName: node.employee.fullName,
      email: node.employee.email,
      phone: node.employee.phone,
      department: node.employee.department,
      designation: node.employee.designation,
      accountStatus: 'Active',
      supervisorEmployeeId: node.supervisorEmployeeId ?? undefined,
      isArchived: node.employee.isArchived,
      notificationPreferences: node.employee.notificationPreferences,
      createdAt: node.employee.createdAt,
    });
    if (node.supervisorEmployeeId) {
      reportingHierarchy.push({
        id: `hier_${node.employee.id}`,
        workspaceId: node.employee.workspaceId,
        employeeId: node.employee.id,
        supervisorEmployeeId: node.supervisorEmployeeId,
        effectiveFrom: node.employee.createdAt,
        updatedBy: '',
      });
    }
    for (const child of node.children) {
      visit(child);
    }
  };

  for (const root of nodes) {
    visit(root);
  }

  return { employees, reportingHierarchy };
}

export interface EmployeeOptionApiDto {
  id: string;
  fullName: string;
  designation?: string;
}

export const employeesApi = {
  listOptions: (params: { search?: string; limit?: number; module?: ModuleKey } = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.limit !== undefined) qs.set('limit', String(params.limit));
    if (params.module) qs.set('module', params.module);
    const query = qs.toString();
    return apiClient.get<EmployeeOptionApiDto[]>(
      `/api/employees/options${query ? `?${query}` : ''}`
    );
  },

  listEmployees: async (
    params: ListEmployeesParams = {}
  ): Promise<{ items: EmployeeListItemDto[]; meta: PaginationMeta }> => {
    const qs = new URLSearchParams();
    if (params.page !== undefined) qs.set('page', String(params.page));
    if (params.limit !== undefined) qs.set('limit', String(params.limit));
    if (params.search) qs.set('search', params.search);
    if (params.department) qs.set('department', params.department);
    if (params.isArchived !== undefined) qs.set('isArchived', String(params.isArchived));
    if (params.accountStatus) qs.set('accountStatus', params.accountStatus);

    const query = qs.toString();
    const { data, meta } = await apiClient.getWithMeta<EmployeeListItemDto[]>(
      `/api/employees${query ? `?${query}` : ''}`
    );

    return {
      items: data,
      meta: meta ?? {
        page: params.page ?? 1,
        limit: params.limit ?? 10,
        total: data.length,
        totalPages: 1,
      },
    };
  },

  getEmployee: (id: string) =>
    apiClient.get<EmployeeDetailDto>(`/api/employees/${id}`),

  getHierarchy: () =>
    apiClient.get<{ nodes: HierarchyNodeDto[] }>('/api/employees/hierarchy'),

  createEmployee: (body: {
    fullName: string;
    email: string;
    phone?: string;
    department?: string;
    designation?: string;
    supervisorEmployeeId?: string | null;
  }) => apiClient.post<EmployeeListItemDto>('/api/employees', body),

  updateEmployee: (
    id: string,
    body: {
      fullName?: string;
      email?: string;
      phone?: string | null;
      department?: string | null;
      designation?: string | null;
      expectedVersion: number;
    }
  ) => apiClient.patch<EmployeeListItemDto>(`/api/employees/${id}`, body),

  archiveEmployee: (id: string) =>
    apiClient.post<EmployeeListItemDto>(`/api/employees/${id}/archive`),

  restoreEmployee: (id: string) =>
    apiClient.post<EmployeeListItemDto>(`/api/employees/${id}/restore`),

  createLoginAccount: (id: string, action: 'Create' | 'Resend' | 'Reset') =>
    apiClient.post<{ sent: boolean; expiresAt: string; activateUrl?: string }>(
      `/api/employees/${id}/login-account`,
      { action }
    ),

  updateLoginAccount: (
    id: string,
    action: 'Activate' | 'Deactivate' | 'ResetFailedAttempts'
  ) =>
    apiClient.patch<{
      accountStatus: 'Pending' | 'Active' | 'Deactivated';
      failedLoginAttempts: number;
    }>(`/api/employees/${id}/login-account`, { action }),

  setSupervisor: (id: string, supervisorEmployeeId: string | null) =>
    apiClient.put<{ employeeId: string; supervisorEmployeeId: string | null }>(
      `/api/employees/${id}/supervisor`,
      { supervisorEmployeeId }
    ),

  getPermissions: (id: string) =>
    apiClient.get<UserPermissions>(`/api/employees/${id}/permissions`),

  updatePermissions: (
    id: string,
    body: {
      modulePermissions: Record<ModuleKey, ModulePermissionRule>;
      specialAuthorities: SpecialAuthority[];
    }
  ) => apiClient.put<UserPermissions>(`/api/employees/${id}/permissions`, body),

  applyPreset: (
    id: string,
    preset: 'INSIDE_SALES' | 'SALES_MANAGER' | 'REVOKE_ALL'
  ) =>
    apiClient.post<UserPermissions>(
      `/api/employees/${id}/permissions/preset`,
      { preset }
    ),
};
