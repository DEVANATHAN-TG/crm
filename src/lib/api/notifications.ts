import { apiClient, PaginationMeta } from '@/lib/api/client';

export interface BackendNotificationDto {
  _id?: string;
  id?: string;
  workspaceId: string;
  recipientEmployeeId: string;
  notificationType:
    | 'LeadAlert'
    | 'TaskReminder'
    | 'DealUpdate'
    | 'CapaUpdate'
    | 'SystemAnnouncement';
  severity: 'Standard' | 'Critical';
  title: string;
  message: string;
  linkUrl?: string | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface ListNotificationsParams {
  page?: number;
  limit?: number;
  status?: 'all' | 'unread' | 'read';
  severity?: 'all' | 'Critical' | 'Standard';
}

export interface NotificationsMeta extends PaginationMeta {
  unreadCount?: number;
}

export function normalizeNotificationId(dto: BackendNotificationDto): string {
  return dto.id ?? dto._id ?? '';
}

export const notificationsApi = {
  listNotifications: async (
    params: ListNotificationsParams = {}
  ): Promise<{ items: BackendNotificationDto[]; meta: NotificationsMeta }> => {
    const qs = new URLSearchParams();
    if (params.page !== undefined) qs.set('page', String(params.page));
    if (params.limit !== undefined) qs.set('limit', String(params.limit));
    if (params.status) qs.set('status', params.status);
    if (params.severity) qs.set('severity', params.severity);

    const query = qs.toString();
    const { data, meta } = await apiClient.getWithMeta<BackendNotificationDto[]>(
      `/api/notifications${query ? `?${query}` : ''}`
    );

    const nMeta = (meta ?? {}) as Partial<NotificationsMeta>;
    return {
      items: data,
      meta: {
        page: nMeta.page ?? params.page ?? 1,
        limit: nMeta.limit ?? params.limit ?? 10,
        total: nMeta.total ?? data.length,
        totalPages: nMeta.totalPages ?? 1,
        unreadCount: nMeta.unreadCount ?? 0,
      },
    };
  },

  getUnreadCount: (signal?: AbortSignal) =>
    apiClient.get<{ unreadCount: number }>('/api/notifications/unread-count', {
      signal,
    }),

  markRead: (id: string) =>
    apiClient.patch<BackendNotificationDto>(`/api/notifications/${id}/read`, {}),

  markAllRead: () =>
    apiClient.post<{ updatedCount: number }>('/api/notifications/read-all'),
};
