import { apiClient, PaginationMeta } from '@/lib/api/client';

export type AuditEntityType = 'Lead' | 'Employee' | 'Company' | 'Deal';

export interface AuditActorDto {
  id: string;
  fullName?: string;
  email?: string;
}

export interface AuditLogDto {
  _id?: string;
  id?: string;
  workspaceId: string;
  actorId: string;
  actor?: AuditActorDto;
  action: string;
  targetCollection: string;
  targetId?: string | null;
  previousValue?: unknown;
  newValue?: unknown;
  createdAt: string;
}

export interface AuditSearchEntityDto {
  id: string;
  label: string;
  subLabel?: string;
}

export interface AuditExplorerEventDto {
  source: string;
  action: string;
  actor?: AuditActorDto | string;
  relatedIds?: Record<string, string>;
  previousValue?: unknown;
  newValue?: unknown;
  summary?: string;
  at: string;
}

export interface ListAuditLogsParams {
  page?: number;
  limit?: number;
  actionCategory?: string;
  actorId?: string;
  dateFrom?: string;
  dateTo?: string;
}

export const auditApi = {
  listLogs: async (
    params: ListAuditLogsParams = {}
  ): Promise<{ items: AuditLogDto[]; meta: PaginationMeta }> => {
    const qs = new URLSearchParams();
    if (params.page !== undefined) qs.set('page', String(params.page));
    if (params.limit !== undefined) qs.set('limit', String(params.limit));
    if (params.actionCategory) qs.set('actionCategory', params.actionCategory);
    if (params.actorId) qs.set('actorId', params.actorId);
    if (params.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params.dateTo) qs.set('dateTo', params.dateTo);

    const query = qs.toString();
    const { data, meta } = await apiClient.getWithMeta<AuditLogDto[]>(
      `/api/audit/logs${query ? `?${query}` : ''}`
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

  searchEntities: (entityType: AuditEntityType, q: string) =>
    apiClient.get<AuditSearchEntityDto[]>(
      `/api/audit/search?entityType=${encodeURIComponent(
        entityType
      )}&q=${encodeURIComponent(q)}`
    ),

  getExplorer: (entityType: AuditEntityType, entityId: string) =>
    apiClient.get<AuditExplorerEventDto[]>(
      `/api/audit/explorer?entityType=${encodeURIComponent(
        entityType
      )}&entityId=${encodeURIComponent(entityId)}`
    ),
};
