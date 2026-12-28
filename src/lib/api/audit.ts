import { apiClient, PaginationMeta } from '@/lib/api/client';
import type {
  AuditEntityType,
  AuditSearchEntity,
  ExplorerActor,
  ExplorerEvent,
  ExplorerResponse,
} from '@/types/audit';

export type {
  AuditEntityType,
  AuditSearchEntity,
  ExplorerActor,
  ExplorerEvent,
  ExplorerResponse,
};

export type AuditActorDto = ExplorerActor;
export type AuditSearchEntityDto = AuditSearchEntity;
export type AuditExplorerEventDto = ExplorerEvent;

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

  searchEntities: (
    entityType: AuditEntityType,
    q: string,
    signal?: AbortSignal
  ) =>
    apiClient.get<AuditSearchEntity[]>(
      `/api/audit/search?entityType=${encodeURIComponent(
        entityType
      )}&q=${encodeURIComponent(q)}`,
      { signal }
    ),

  getExplorer: (
    entityType: AuditEntityType,
    entityId: string,
    signal?: AbortSignal
  ) =>
    apiClient.get<ExplorerResponse>(
      `/api/audit/explorer?entityType=${encodeURIComponent(
        entityType
      )}&entityId=${encodeURIComponent(entityId)}`,
      { signal }
    ),
};
