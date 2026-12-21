import { apiClient, PaginationMeta } from '@/lib/api/client';
import { CustomerInteraction } from '@/types/crm';

export interface BackendInteractionDto {
  _id?: string;
  id?: string;
  workspaceId: string;
  entityType: 'Lead' | 'Company';
  entityId: string;
  contactId?: string | null;
  dealId?: string | null;
  channel: CustomerInteraction['channel'];
  direction: CustomerInteraction['direction'];
  summary: string;
  occurredAt: string;
  performedBy: string;
  createdAt: string;
}

export interface CreateInteractionPayload {
  entityType: 'Lead' | 'Company';
  entityId: string;
  contactId?: string | null;
  dealId?: string | null;
  channel: CustomerInteraction['channel'];
  direction: CustomerInteraction['direction'];
  summary: string;
  occurredAt?: string;
}

export function mapInteractionDto(
  dto: BackendInteractionDto
): CustomerInteraction {
  return {
    id: dto.id ?? dto._id ?? '',
    entityType: dto.entityType,
    entityId: String(dto.entityId),
    contactId: dto.contactId ? String(dto.contactId) : undefined,
    dealId: dto.dealId ? String(dto.dealId) : undefined,
    channel: dto.channel,
    direction: dto.direction,
    summary: dto.summary,
    occurredAt: dto.occurredAt,
    performedBy: String(dto.performedBy),
  };
}

export const interactionsApi = {
  listInteractions: async (params: {
    entityType: 'Lead' | 'Company';
    entityId: string;
    page?: number;
    limit?: number;
  }): Promise<{ items: BackendInteractionDto[]; meta: PaginationMeta }> => {
    const qs = new URLSearchParams({
      entityType: params.entityType,
      entityId: params.entityId,
    });
    if (params.page !== undefined) qs.set('page', String(params.page));
    if (params.limit !== undefined) qs.set('limit', String(params.limit));

    const { data, meta } = await apiClient.getWithMeta<BackendInteractionDto[]>(
      `/api/interactions?${qs.toString()}`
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

  createInteraction: (body: CreateInteractionPayload) =>
    apiClient.post<BackendInteractionDto>('/api/interactions', body),
};
