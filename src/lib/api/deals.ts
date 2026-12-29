import { apiClient, PaginationMeta } from '@/lib/api/client';
import { Deal, HistoryRecord, StageCategory } from '@/types/crm';

export interface BackendDealDto {
  _id?: string;
  id?: string;
  workspaceId: string;
  dealName: string;
  companyId: string;
  companyName?: string | null;
  companyIsArchived?: boolean;
  contactId?: string | null;
  contactName?: string | null;
  pipelineId: string;
  dealStageId: string;
  sourceLeadId?: string | null;
  serviceProduct?: string;
  dealValue: number | string;
  expectedClosingDate?: string | null;
  assignedEmployeeId?: string | null;
  createdBy: string;
  closureStatus: 'Open' | 'Won' | 'Lost';
  lostReason?: string | null;
  closedAt?: string | null;
  isArchived: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface BackendDealHistoryDto {
  _id?: string;
  id?: string;
  workspaceId: string;
  dealId: string;
  eventType: string;
  fromStageId?: string | null;
  toStageId?: string | null;
  previousValue?: unknown;
  newValue?: unknown;
  changedBy: string;
  createdAt: string;
}

export interface DealWithVersion {
  deal: Deal;
  version: number;
}

export interface DealBoardColumn {
  stage: {
    id: string;
    stageName: string;
    stageOrder: number;
    stageCategory: StageCategory;
    probability: number;
  };
  deals: BackendDealDto[];
  totals: { count: number; totalValue: number };
  hasMore?: boolean;
}

export interface DealBoardResponse {
  pipeline: {
    id: string;
    pipelineName: string;
    isDefault: boolean;
  };
  perStage?: number;
  columns: DealBoardColumn[];
}

export interface ListDealsParams {
  page?: number;
  limit?: number;
  pipelineId?: string;
  dealStageId?: string;
  closureStatus?: 'Open' | 'Won' | 'Lost';
  assignedEmployeeId?: string;
  companyId?: string;
  search?: string;
  isArchived?: boolean;
  expectedClosingDate?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface CreateDealPayload {
  dealName: string;
  companyId: string;
  contactId: string;
  pipelineId?: string;
  dealStageId?: string;
  sourceLeadId?: string | null;
  serviceProduct: string;
  dealValue: number | string;
  expectedClosingDate: string;
  assignedEmployeeId?: string | null;
  lostReason?: string;
}

export interface UpdateDealPayload {
  dealName?: string;
  companyId?: string;
  contactId?: string;
  pipelineId?: string;
  dealStageId?: string;
  serviceProduct?: string;
  dealValue?: number | string;
  expectedClosingDate?: string;
  assignedEmployeeId?: string | null;
  expectedVersion: number;
}

export function mapDealDto(dto: BackendDealDto): DealWithVersion {
  return {
    deal: {
      id: dto.id ?? dto._id ?? '',
      workspaceId: String(dto.workspaceId),
      dealName: dto.dealName,
      companyId: String(dto.companyId),
      companyName: dto.companyName ?? undefined,
      companyIsArchived: Boolean(dto.companyIsArchived),
      contactId: dto.contactId ? String(dto.contactId) : '',
      contactName: dto.contactName ?? undefined,
      pipelineId: String(dto.pipelineId),
      dealStageId: String(dto.dealStageId),
      relatedLeadId: dto.sourceLeadId ? String(dto.sourceLeadId) : undefined,
      serviceProduct: dto.serviceProduct ?? '',
      dealValue: Number(dto.dealValue ?? 0),
      expectedClosingDate: dto.expectedClosingDate ?? '',
      assignedEmployeeId: dto.assignedEmployeeId
        ? String(dto.assignedEmployeeId)
        : undefined,
      closureStatus: dto.closureStatus,
      lostReason: dto.lostReason ?? undefined,
      closedAt: dto.closedAt ?? undefined,
      isArchived: dto.isArchived,
      createdAt: dto.createdAt,
      updatedAt: dto.updatedAt,
    },
    version: dto.version ?? 0,
  };
}

export function mapDealHistoryDto(dto: BackendDealHistoryDto): HistoryRecord {
  const stringifyVal = (val: unknown): string | undefined => {
    if (val === null || val === undefined) return undefined;
    if (typeof val === 'string') return val;
    try {
      return JSON.stringify(val);
    } catch {
      return String(val);
    }
  };

  return {
    id: dto.id ?? dto._id ?? '',
    entityType: 'Deal',
    entityId: String(dto.dealId),
    actionType: dto.eventType,
    previousValue: stringifyVal(dto.previousValue),
    newValue: stringifyVal(dto.newValue),
    performedBy: String(dto.changedBy),
    createdAt: dto.createdAt,
  };
}

export const dealsApi = {
  listDeals: async (
    params: ListDealsParams = {}
  ): Promise<{ items: BackendDealDto[]; meta: PaginationMeta }> => {
    const qs = new URLSearchParams();
    if (params.page !== undefined) qs.set('page', String(params.page));
    if (params.limit !== undefined) qs.set('limit', String(params.limit));
    if (params.pipelineId) qs.set('pipelineId', params.pipelineId);
    if (params.dealStageId) qs.set('dealStageId', params.dealStageId);
    if (params.closureStatus) qs.set('closureStatus', params.closureStatus);
    if (params.assignedEmployeeId) {
      qs.set('assignedEmployeeId', params.assignedEmployeeId);
    }
    if (params.companyId) qs.set('companyId', params.companyId);
    if (params.search) qs.set('search', params.search);
    if (params.isArchived !== undefined) {
      qs.set('isArchived', String(params.isArchived));
    }
    if (params.expectedClosingDate) {
      qs.set('expectedClosingDate', params.expectedClosingDate);
    }
    if (params.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params.dateTo) qs.set('dateTo', params.dateTo);

    const query = qs.toString();
    const { data, meta } = await apiClient.getWithMeta<BackendDealDto[]>(
      `/api/deals${query ? `?${query}` : ''}`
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

  getBoard: (
    pipelineId?: string,
    perStage = 12,
    filters: {
      expectedClosingDate?: string;
      closureStatus?: 'Open' | 'Won' | 'Lost';
      assignedEmployeeId?: string;
    } = {}
  ) => {
    const qs = new URLSearchParams();
    if (pipelineId) qs.set('pipelineId', pipelineId);
    qs.set('perStage', String(perStage));
    if (filters.expectedClosingDate) {
      qs.set('expectedClosingDate', filters.expectedClosingDate);
    }
    if (filters.closureStatus) qs.set('closureStatus', filters.closureStatus);
    if (filters.assignedEmployeeId) {
      qs.set('assignedEmployeeId', filters.assignedEmployeeId);
    }
    return apiClient.get<DealBoardResponse>(`/api/deals/board?${qs.toString()}`);
  },

  getDeal: (id: string) =>
    apiClient.get<{
      deal: BackendDealDto;
      company: { _id?: string; id?: string; companyName: string; industry?: string } | null;
      contact: { _id?: string; id?: string; fullName: string; email?: string; phone?: string } | null;
      stage: {
        _id?: string;
        id?: string;
        stageName: string;
        stageOrder: number;
        stageCategory: StageCategory;
        probability: number;
      } | null;
      pipeline: { _id?: string; id?: string; pipelineName: string } | null;
      histories: BackendDealHistoryDto[];
    }>(`/api/deals/${id}`),

  createDeal: (body: CreateDealPayload) =>
    apiClient.post<BackendDealDto>('/api/deals', body),

  updateDeal: (id: string, body: UpdateDealPayload) =>
    apiClient.patch<BackendDealDto>(`/api/deals/${id}`, body),

  moveStage: (id: string, body: { dealStageId: string; lostReason?: string }) =>
    apiClient.post<{
      deal: BackendDealDto;
      columns: Record<string, { count: number; totalValue: number }>;
    }>(`/api/deals/${id}/stage`, body),

  reopenDeal: (id: string, dealStageId: string) =>
    apiClient.post<BackendDealDto>(`/api/deals/${id}/reopen`, { dealStageId }),

  archiveDeal: (id: string) =>
    apiClient.post<BackendDealDto>(`/api/deals/${id}/archive`),

  restoreDeal: (id: string) =>
    apiClient.post<BackendDealDto>(`/api/deals/${id}/restore`),
};
