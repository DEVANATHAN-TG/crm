import { apiClient, resetLogoutState } from '@/lib/api/client';
import { AppDispatch } from '@/store';
import { loginSuccess } from '@/store/slices/authSlice';
import { upsertCurrentEmployee } from '@/store/slices/employeeSlice';
import { updateEmployeePermissions } from '@/store/slices/permissionSlice';
import { setWorkspace } from '@/store/slices/workspaceSlice';
import { Employee, UserPermissions, Workspace } from '@/types/crm';

export interface BackendEmployeeDto {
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
  createdAt: string;
}

export interface BackendWorkspaceDto {
  id: string;
  slug: string;
  companyName: string;
  logo?: string;
  currencyCode: string;
  timeZone: string;
  ownerEmployeeId?: string;
  leadIntakeEmployeeId?: string;
  leadSources: string[];
  serviceTypes?: string[];
}

export interface AuthSessionResponse {
  employee: BackendEmployeeDto;
  permissions: UserPermissions;
  workspace: BackendWorkspaceDto;
}

export function mapBackendEmployee(dto: BackendEmployeeDto): Employee {
  return {
    id: dto.id,
    workspaceId: dto.workspaceId,
    fullName: dto.fullName,
    email: dto.email,
    phone: dto.phone,
    department: dto.department,
    designation: dto.designation,
    accountStatus: 'Active',
    isArchived: dto.isArchived,
    notificationPreferences: dto.notificationPreferences,
    createdAt: dto.createdAt,
  };
}

export function mapBackendWorkspace(dto: BackendWorkspaceDto): Workspace {
  return {
    id: dto.id,
    slug: dto.slug,
    companyName: dto.companyName,
    logoUrl: dto.logo,
    currencyCode: dto.currencyCode,
    timeZone: dto.timeZone,
    ownerEmployeeId: dto.ownerEmployeeId ?? '',
    leadSources: dto.leadSources,
    serviceTypes: dto.serviceTypes ?? [],
  };
}

export const authApi = {
  login: (payload: { email: string; password: string }) => {
    resetLogoutState();
    return apiClient.post<AuthSessionResponse>('/api/auth/login', payload, {
      skipAuthRedirect: true,
    });
  },

  signup: (payload: {
    companyName: string;
    fullName: string;
    email: string;
    password: string;
  }) => {
    resetLogoutState();
    return apiClient.post<AuthSessionResponse>('/api/auth/signup', payload, {
      skipAuthRedirect: true,
    });
  },

  logout: () =>
    apiClient.post<{ loggedOut: boolean }>('/api/auth/logout', undefined, {
      skipAuthRedirect: true,
    }),

  me: (signal?: AbortSignal) => {
    return apiClient.get<AuthSessionResponse>('/api/auth/me', { signal });
  },

  activate: (payload: { token: string; password: string }) =>
    apiClient.post<{ activated: boolean }>('/api/auth/activate', payload, {
      skipAuthRedirect: true,
    }),

  forgotPassword: (payload: { email: string }) =>
    apiClient.post<{ message: string }>('/api/auth/forgot-password', payload, {
      skipAuthRedirect: true,
    }),

  resetPassword: (payload: { token: string; password: string }) =>
    apiClient.post<{ reset: boolean }>('/api/auth/reset-password', payload, {
      skipAuthRedirect: true,
    }),

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    apiClient.post<{ changed: boolean }>('/api/auth/change-password', payload),
};

export function hydrateAuthSession(
  dispatch: AppDispatch,
  session: AuthSessionResponse
): void {
  const employee = mapBackendEmployee(session.employee);
  const workspace = mapBackendWorkspace(session.workspace);

  dispatch(setWorkspace(workspace));
  dispatch(upsertCurrentEmployee(employee));
  dispatch(
    updateEmployeePermissions({
      employeeId: employee.id,
      nextPerms: session.permissions,
    })
  );
  dispatch(loginSuccess(employee.id));
}
