import { apiClient } from '@/lib/api/client';
import type { BackendEmployeeDto } from '@/lib/api/auth';
import { NotificationPreferences } from '@/types/crm';

export interface WorkspaceSettingsDto {
  id: string;
  companyName: string;
  slug: string;
  logo?: string;
  currencyCode: string;
  timeZone: string;
  leadSources: string[];
  serviceTypes?: string[];
  leadIntakeEmployeeId?: string;
  hasWebhookKey: boolean;
}

export interface UpdateWorkspacePayload {
  companyName: string;
  logo?: string | null;
  currencyCode: string;
  timeZone: string;
  leadSources: string[];
  serviceTypes?: string[];
  leadIntakeEmployeeId: string;
  confirmCurrencyChange?: boolean;
}

export interface UpdateProfilePayload {
  fullName?: string;
  phone?: string | null;
  notificationPreferences?: Partial<NotificationPreferences>;
}

export const settingsApi = {
  getWorkspace: () =>
    apiClient.get<WorkspaceSettingsDto>('/api/settings/workspace'),

  updateWorkspace: (body: UpdateWorkspacePayload) =>
    apiClient.patch<WorkspaceSettingsDto>('/api/settings/workspace', body),

  rotateLeadKey: () =>
    apiClient.post<{ webhookKey: string }>(
      '/api/settings/lead-intake/rotate-key'
    ),

  getProfile: () => apiClient.get<BackendEmployeeDto>('/api/settings/profile'),

  updateProfile: (body: UpdateProfilePayload) =>
    apiClient.patch<BackendEmployeeDto>('/api/settings/profile', body),
};
